/*
  WAVEZ - ESP32 = CITITORUL DE LA STAND (plata cu bratara)
  ---------------------------------------------------------
  Vanzatorul alege produsul (butonul BOOT sau Serial Monitor), fanul apropie bratara de RC522,
  iar placa trimite plata la server:

     POST {SERVER_URL}/api/wallet/band-pay
     apikey: {GATE_KEY}                       (aceeasi cheie ca la poarta)
     {"rfid_uid":"A1B2C3D4","sku":"limonada","qty":1,"stand":"Barul Dunelor"}

  Raspunsul vine mereu cu 200 (si la refuz):
     {"ok":true,"name":"Andrei","balance":32.0,"total":18.0,"reason":null}
     {"ok":false,"name":null,"balance":null,"total":null,"reason":"Doar 18+"}
  Verde + bip scurt = platit. Rosu + bip lung = refuzat (motivul pe LCD / Serial).
  Serverul decide tot (sold, 18+, cine e omul); placa doar citeste cipul si afiseaza.

  Placa:        ESP32 Dev Module (fara Bluetooth aici, partitia implicita e buna)
  Biblioteci:   "MFRC522" by GithubCommunity
                "LiquidCrystal I2C" by Frank de Brabander   (doar daca USE_LCD = 1)

  CONEXIUNI (RC522 merge la 3.3V, NU la 5V):
    RC522 SDA(SS) -> GPIO5      RC522 SCK  -> GPIO18
    RC522 MOSI    -> GPIO23     RC522 MISO -> GPIO19
    RC522 RST     -> GPIO4      RC522 3.3V -> 3V3, GND -> GND
    LCD 1602 I2C (optional): SDA -> GPIO21, SCL -> GPIO22, VCC -> 5V (VIN), GND -> GND
    LED verde (optional) -> GPIO25 prin 220 ohm     LED rosu (optional) -> GPIO26 prin 220 ohm
    Buzzer (optional) -> GPIO27. Cel din montaj e PASIV (suna doar cu ton): BUZZER_PASSIVE = true.
    Butonul BOOT (GPIO0, e pe placa) = urmatorul produs

  SERIAL MONITOR (115200, Newline), pentru test fara carduri:
    lista            produsele standului
    p 2              alege produsul 2
    uid A1B2C3D4     plateste ca si cum s-ar fi scanat cardul cu UID-ul asta
    nume Andrei      plateste dupa numele de pe bratara (merge DOAR daca serverul are DEMO_SEED=1)

  Cipul trebuie sa fie legat de un cont pe server (wristbands.rfid_uid), altfel raspunsul e "Bratara necunoscuta".
  Bratarile demo au deja cipurile A1B2C3D4 (Andrei), 11223344 (Maria), 55667788 (Ioana).
  Un card real se leaga in aplicatie: /poarta, "Bratara mea" -> "Cipul bratarii", cu UID-ul afisat aici in Serial.
*/

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <MFRC522.h>

#define USE_LCD 0   // 1 = ai LCD 1602 cu modul I2C (adresa de obicei 0x27, uneori 0x3F)
#if USE_LCD
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27, 16, 2);
#endif

// ================== DE MODIFICAT (doar local, NU in repo) ==================
const char* WIFI_SSID  = "NumeHotspot";
const char* WIFI_PASS  = "ParolaHotspot";
const char* SERVER_URL = "";          // adresa aplicatiei, fara "/" la final; local: "http://<IP-laptop>:8000"
const char* GATE_KEY   = "";          // cheia portii (GATE_API_KEY); local cu docker compose: poarta-local
const char* STAND      = "Barul Dunelor";
const bool  BUZZER_PASSIVE = true;   // false = buzzer activ (suna doar cu tensiune)

// Produsele standului: sku-ul TREBUIE sa existe in backend/app/data/wallet_menu.json.
// Eticheta e doar pentru LCD (max 16 caractere, fara diacritice); pretul il stie serverul.
struct Product { const char* sku; const char* label; };
const Product PRODUCTS[] = {
  {"limonada",      "Limonada 18 lei"},
  {"apa-plata",     "Apa plata 8 lei"},
  {"bere-draft",    "Bere 16 lei 18+"},
  {"cocktail-apus", "Cocktail 32 18+"},
  {"burger",        "Burger 38 lei"},
};
// ===========================================================================

const byte     SS_PIN = 5, RST_PIN = 4;
const int      LED_OK = 25, LED_NO = 26, BUZZER = 27, BUTTON = 0, LED_BOARD = 2;
const uint16_t HTTP_TIMEOUT_MS = 12000;   // serverul gratuit se trezeste greu
const uint32_t SAME_CARD_MS    = 4000;    // acelasi card tinut langa cititor nu plateste de doua ori
const uint32_t RESULT_MS       = 4000;    // cat sta rezultatul pe ecran
const uint32_t KEEPALIVE_MS    = 600000;  // GET /api/health la 10 minute, ca serverul sa nu adoarma

const int N_PRODUCTS = sizeof(PRODUCTS) / sizeof(PRODUCTS[0]);
MFRC522 rfid(SS_PIN, RST_PIN);
int current = 0;
String lastUid;
uint32_t lastUidAt = 0, resultUntil = 0;

// ---------- afisare ----------
// LCD-ul nu are diacritice: "Brățară necunoscută" -> "Bratara necunoscuta".
String ascii(const String& s) {
  String out;
  for (size_t i = 0; i < s.length(); i++) {
    uint8_t c = s[i];
    if (c < 0x80) { out += (char)c; continue; }
    uint16_t cp = 0; int extra = 0;
    if ((c & 0xE0) == 0xC0) { cp = c & 0x1F; extra = 1; }
    else if ((c & 0xF0) == 0xE0) { cp = c & 0x0F; extra = 2; }
    else { extra = 3; }
    for (int k = 0; k < extra && i + 1 < s.length(); k++) cp = (cp << 6) | (s[++i] & 0x3F);
    switch (cp) {
      case 0x103: case 0xE2: out += 'a'; break;  case 0x102: case 0xC2: out += 'A'; break;
      case 0xEE: out += 'i'; break;              case 0xCE: out += 'I'; break;
      case 0x219: case 0x15F: out += 's'; break; case 0x218: case 0x15E: out += 'S'; break;
      case 0x21B: case 0x163: out += 't'; break; case 0x21A: case 0x162: out += 'T'; break;
      default: out += '?';
    }
  }
  return out;
}

void show(const String& l1, const String& l2) {
  Serial.println("[ecran] " + l1 + " | " + l2);
#if USE_LCD
  lcd.clear();
  lcd.setCursor(0, 0); lcd.print(ascii(l1).substring(0, 16));
  lcd.setCursor(0, 1); lcd.print(ascii(l2).substring(0, 16));
#endif
}

void showIdle() {
  show(String(current + 1) + ". " + PRODUCTS[current].label, "Apropie bratara");
  digitalWrite(LED_OK, LOW);
  digitalWrite(LED_NO, LOW);
}

void beep(bool ok) {
  digitalWrite(ok ? LED_OK : LED_NO, HIGH);
  uint32_t ms = ok ? 120 : 700;
  if (BUZZER_PASSIVE) { tone(BUZZER, ok ? 2000 : 600, ms); delay(ms); }
  else { digitalWrite(BUZZER, HIGH); delay(ms); digitalWrite(BUZZER, LOW); }
  resultUntil = millis() + RESULT_MS;
}

// ---------- JSON-ul scurt de la server (fara biblioteca: raspunsul are 5 campuri fixe) ----------
int valueAt(const String& body, const char* key) {
  int i = body.indexOf(String("\"") + key + "\"");
  if (i < 0) return -1;
  i = body.indexOf(':', i);
  if (i < 0) return -1;
  i++;
  while (i < (int)body.length() && body[i] == ' ') i++;
  return i;
}

bool jsonTrue(const String& body, const char* key) {
  int i = valueAt(body, key);
  return i >= 0 && body.startsWith("true", i);
}

String jsonString(const String& body, const char* key) {   // "" pentru null sau lipsa
  int i = valueAt(body, key);
  if (i < 0 || body[i] != '"') return "";
  int j = body.indexOf('"', i + 1);
  return j < 0 ? "" : body.substring(i + 1, j);
}

String jsonNumber(const String& body, const char* key) {
  int i = valueAt(body, key);
  if (i < 0 || body.startsWith("null", i)) return "";
  int j = i;
  while (j < (int)body.length() && (isDigit(body[j]) || body[j] == '.' || body[j] == '-')) j++;
  String n = body.substring(i, j);
  if (n.endsWith(".0")) n.remove(n.length() - 2);
  return n;
}

String clean(const String& s) {   // ce ajunge in JSON-ul trimis: fara ghilimele si backslash
  String out;
  for (size_t i = 0; i < s.length(); i++) if (s[i] != '"' && s[i] != '\\') out += s[i];
  out.trim();
  return out;
}

// https (site-ul public) sau http (docker compose pe laptop, in aceeasi retea): clientul potrivit
WiFiClient plainClient;
WiFiClientSecure tlsClient;
void httpOpen(HTTPClient& http, const char* path) {
  String url = String(SERVER_URL) + path;
  if (url.startsWith("https://")) { tlsClient.setInsecure(); http.begin(tlsClient, url); }
  else http.begin(plainClient, url);
  http.setTimeout(HTTP_TIMEOUT_MS);
}

// ---------- plata ----------
// field = "rfid_uid" (cititorul) sau "fan_name" (rezerva de demo, doar cu DEMO_SEED=1 pe server)
void pay(const char* field, const String& value) {
  const Product& p = PRODUCTS[current];
  Serial.printf("-> plata %s=%s, %s, la %s\n", field, value.c_str(), p.sku, STAND);
  if (strlen(SERVER_URL) == 0 || strlen(GATE_KEY) == 0) { show("Lipseste", "SERVER_URL/KEY"); beep(false); return; }
  if (WiFi.status() != WL_CONNECTED) { show("Fara WiFi", "Incearca iar"); beep(false); return; }
  show("Se plateste...", p.label);
  digitalWrite(LED_BOARD, HIGH);

  HTTPClient http;
  httpOpen(http, "/api/wallet/band-pay");
  http.addHeader("apikey", GATE_KEY);
  http.addHeader("Content-Type", "application/json");
  String body = String("{\"") + field + "\":\"" + clean(value) + "\",\"sku\":\"" + p.sku +
                "\",\"qty\":1,\"stand\":\"" + clean(STAND) + "\"}";
  // Fara a doua incercare: daca serverul a primit prima cerere dar raspunsul s-a pierdut, a doua ar plati de doua ori.
  int code = http.POST(body);
  String resp = code > 0 ? http.getString() : "";
  http.end();
  digitalWrite(LED_BOARD, LOW);
  Serial.printf("   band-pay -> %d %s\n", code, resp.c_str());

  if (code == 401) { show("Cheie gresita", "Verifica GATE_KEY"); beep(false); return; }
  if (code != 200) { show("Eroare server", String("Cod ") + code); beep(false); return; }
  if (jsonTrue(resp, "ok")) {
    String bal = jsonNumber(resp, "balance");
    show("Platit! " + jsonString(resp, "name"), bal.length() ? "Ramas " + bal + " lei" : p.label);
    beep(true);
  } else {
    String reason = jsonString(resp, "reason");
    show("Refuzat", reason.length() ? reason : "Plata refuzata");
    beep(false);
  }
}

String readUid() {
  String uid;
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uid += "0";
    uid += String(rfid.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();
  return uid;
}

void nextProduct() {
  current = (current + 1) % N_PRODUCTS;
  resultUntil = 0;
  showIdle();
}

void listProducts() {
  Serial.printf("Standul \"%s\":\n", STAND);
  for (int i = 0; i < N_PRODUCTS; i++)
    Serial.printf("  %s%d. %s (%s)\n", i == current ? ">" : " ", i + 1, PRODUCTS[i].label, PRODUCTS[i].sku);
}

void handleSerial(String line) {
  line.trim();
  if (line.length() == 0) return;
  if (line == "lista") { listProducts(); return; }
  if (line.startsWith("p ")) {
    int n = line.substring(2).toInt();
    if (n >= 1 && n <= N_PRODUCTS) { current = n - 1; resultUntil = 0; showIdle(); }
    else Serial.println("Produs inexistent. Scrie: lista");
    return;
  }
  if (line.startsWith("uid ")) { pay("rfid_uid", line.substring(4)); return; }
  if (line.startsWith("nume ")) { pay("fan_name", line.substring(5)); return; }
  Serial.println("Comenzi: lista | p <nr> | uid <UID> | nume <Nume>");
}

void keepAlive() {
  if (strlen(SERVER_URL) == 0 || WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  httpOpen(http, "/api/health");
  int code = http.GET();
  http.end();
  Serial.printf("   health -> %d\n", code);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_OK, OUTPUT); pinMode(LED_NO, OUTPUT); pinMode(BUZZER, OUTPUT); pinMode(LED_BOARD, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
#if USE_LCD
  Wire.begin(21, 22);
  lcd.init();
  lcd.backlight();
#endif
  SPI.begin();          // SCK 18, MISO 19, MOSI 23
  rfid.PCD_Init();
  delay(300);
  Serial.println("\n=== WAVEZ ESP32 - Stand ===");
  show("WAVEZ Stand", STAND);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Ma conectez la hotspot");
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) {
    delay(500); Serial.print("."); digitalWrite(LED_BOARD, !digitalRead(LED_BOARD));
  }
  digitalWrite(LED_BOARD, LOW);
  Serial.println(WiFi.status() == WL_CONNECTED ? " OK" : " ESUAT - verifica numele/parola");
  keepAlive();          // trezeste serverul inainte de prima plata
  listProducts();
  showIdle();
}

void loop() {
  static uint32_t lastReconnect = 0, lastAlive = 0, lastPress = 0;
  uint32_t now = millis();

  if (Serial.available()) handleSerial(Serial.readStringUntil('\n'));

  if (digitalRead(BUTTON) == LOW && now - lastPress > 300) { lastPress = now; nextProduct(); }

  if (resultUntil && now > resultUntil) { resultUntil = 0; showIdle(); }

  if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
    String uid = readUid();
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    Serial.println("Card scanat, UID = " + uid);
    if (uid == lastUid && now - lastUidAt < SAME_CARD_MS) {
      Serial.println("   acelasi card, ignorat");
    } else {
      lastUid = uid;
      lastUidAt = now;
      pay("rfid_uid", uid);
      lastUidAt = millis();   // plata poate dura cateva secunde: pauza se numara de la raspuns
    }
  }

  if (WiFi.status() != WL_CONNECTED && now - lastReconnect > 10000) {
    lastReconnect = now;
    WiFi.reconnect();
  }
  if (now - lastAlive > KEEPALIVE_MS) { lastAlive = now; keepAlive(); }
}
