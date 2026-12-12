/*
  WAVEZ - ESP32 = MANAGERUL (notificari in aplicatie + iesire prin Bluetooth)
  ----------------------------------------------------------------------------
  Asculta (doar asculta) mesajele trimise de UNO:
     "OK:Nume" -> notificare parinti: "Nume a intrat in festival"
     "ALERT"   -> alerta organizatori: "trecere fara scanare"
  Scaneaza Bluetooth: cand telefonul unui fan care e INAUNTRU ajunge
  langa ESP32 -> notificare parinti: "Nume a iesit din festival"

  Placa:        ESP32 Dev Module
  Partition:    Huge APP (3MB No OTA)   <- obligatoriu
  Biblioteca:   NimBLE-Arduino de h2zero, versiunea 2.x

  CONEXIUNI:
    GPIO16 <- divizor <- A1 de la UNO
              (1k intre A1 si GPIO16, 2k intre GPIO16 si GND)
    GND    <-> GND de la UNO (OBLIGATORIU)
*/

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <time.h>
#include <NimBLEDevice.h>

// ================== DE MODIFICAT ==================
// Valorile reale (WiFi, ntfy, URL-ul serverului, cheia portii) se pun in secrets_local.h,
// langa sketch, ignorat de git. Model: secrets_local.example.h. Fara el raman valorile de exemplu.
#if __has_include("secrets_local.h")
#include "secrets_local.h"
#else
const char* WIFI_SSID         = "NumeHotspot";
const char* WIFI_PASS         = "ParolaHotspot";
const char* NTFY_PARINTI      = "fanwave-parinti-schimba-8371";
const char* NTFY_ORGANIZATORI = "fanwave-organizatori-schimba-8371";
const char* SUPABASE_URL      = "";   // optional
const char* SUPABASE_KEY      = "";
#endif
const char* POARTA_INTRARE    = "Poarta 1";
const char* POARTA_IESIRE     = "Iesirea principala";
// Gol = placa e iesirea (ca pana acum). Cu id-ul unei zone (din backend/app/data/zones.json, ex. "scena-plajei"),
// placa devine punct de zona: cand vede bratara trimite /rest/v1/zone_sightings, nu "iesit" (WAVEZ 2).
const char* ZONA              = "";

// Numele TREBUIE sa fie identice cu cele din codul UNO.
// bleId = ID-ul din nRF Connect (Manufacturer data: 0xFFFF + ID)
struct Fan { const char* name; uint8_t bleId; };
Fan FANS[] = {
  {"Andrei", 1},
  {"Maria",  2},
  {"Ioana",  3},
};
// ==================================================

const int      EXIT_RSSI       = -65;    // mai mare (ex. -55) = trebuie sa vina mai aproape
const uint32_t EXIT_CONFIRM_MS = 1500;
const uint32_t MIN_INSIDE_MS   = 10000;
const uint32_t ZONE_REPEAT_MS  = 60000;  // punct de zona: acelasi fan cel mult o data pe minut
const uint32_t ZONE_RETRY_MS   = 10000;  // punct de zona: trimiterea a esuat -> mai incercam peste 10 s
const uint16_t HTTP_TIMEOUT_MS = 12000;  // serverul gratuit (Render) se trezeste greu: 5 s implicit nu ajung
const uint32_t KEEPALIVE_MS    = 600000; // la 10 minute un GET /api/health, ca serverul sa nu adoarma (doarme dupa 15)
const uint16_t COMPANY_ID      = 0xFFFF;
const int      LED_PIN         = 2;

const int N_FANS = sizeof(FANS) / sizeof(FANS[0]);
enum State : uint8_t { S_UNKNOWN, S_INSIDE, S_OUTSIDE };
struct Track { State state; uint32_t enteredAt; float rssi; uint32_t lastSeen; uint32_t strongSince; uint32_t zoneSentAt; };
Track tracks[sizeof(FANS) / sizeof(FANS[0])];

int8_t bestRssi[256];
portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
String rxLine = "";

String ora() {
  time_t t = time(nullptr);
  struct tm tmv;
  localtime_r(&t, &tmv);
  if (tmv.tm_year < 120) return String("--:--");
  char b[6];
  strftime(b, sizeof(b), "%H:%M", &tmv);
  return String(b);
}

int fanByName(const String& n) {
  for (int i = 0; i < N_FANS; i++) if (n.equalsIgnoreCase(FANS[i].name)) return i;
  return -1;
}

int fanByBle(uint8_t id) {
  for (int i = 0; i < N_FANS; i++) if (FANS[i].bleId == id) return i;
  return -1;
}

bool ntfy(const char* topic, const String& msg, const char* tags, const char* prio) {
  if (strlen(topic) == 0 || WiFi.status() != WL_CONNECTED) return false;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.begin(client, String("https://ntfy.sh/") + topic);
  http.addHeader("Title", "WAVEZ");
  http.addHeader("Tags", tags);
  http.addHeader("Priority", prio);
  int code = http.POST(msg);
  http.end();
  Serial.printf("   ntfy -> %d\n", code);
  return code > 0 && code < 300;
}

void supabase(const String& fanName, const char* ev, const char* gate) {
  if (strlen(SUPABASE_URL) == 0 || WiFi.status() != WL_CONNECTED) return;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.begin(client, String(SUPABASE_URL) + "/rest/v1/gate_events");
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("apikey", SUPABASE_KEY);
  if (strncmp(SUPABASE_KEY, "eyJ", 3) == 0) http.addHeader("Authorization", String("Bearer ") + SUPABASE_KEY);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Prefer", "return=minimal");
  String body = String("{\"fan_name\":\"") + fanName + "\",\"event\":\"" + ev +
                "\",\"gate\":\"" + gate + "\"}";
  int code = http.POST(body);
  if (code <= 0) {  // n-a raspuns deloc (server adormit, retea): inca o incercare, ca intrarea sa nu se piarda
    delay(500);
    code = http.POST(body);
  }
  http.end();
  Serial.printf("   supabase -> %d\n", code);
}

// Tine serverul treaz: pe planul gratuit Render adoarme dupa 15 minute, iar prima intrare dupa aceea s-ar pierde.
void keepAlive() {
  if (strlen(SUPABASE_URL) == 0 || WiFi.status() != WL_CONNECTED) return;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.begin(client, String(SUPABASE_URL) + "/api/health");
  http.setTimeout(HTTP_TIMEOUT_MS);
  int code = http.GET();
  http.end();
  Serial.printf("   health -> %d\n", code);
}

// Punct de zona (WAVEZ 2): POST /rest/v1/zone_sightings {"fan_name","zone"}, aceeasi cheie ca la poarta. Raspuns 201.
bool zoneSighting(const String& fanName) {
  if (strlen(SUPABASE_URL) == 0 || WiFi.status() != WL_CONNECTED) return false;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.begin(client, String(SUPABASE_URL) + "/rest/v1/zone_sightings");
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("apikey", SUPABASE_KEY);
  http.addHeader("Content-Type", "application/json");
  String body = String("{\"fan_name\":\"") + fanName + "\",\"zone\":\"" + ZONA + "\"}";
  int code = http.POST(body);
  http.end();
  Serial.printf("   zona %s -> %d\n", ZONA, code);
  return code == 201;
}

void handleLine(String line) {
  line.trim();
  if (line.length() == 0) return;
  Serial.println("<- de la UNO: " + line);

  if (line.startsWith("OK:")) {
    String name = line.substring(3);
    int f = fanByName(name);
    if (f >= 0) {
      tracks[f].state = S_INSIDE;
      tracks[f].enteredAt = millis();
    } else {
      Serial.println("   (numele nu e in lista FANS de pe ESP32 - iesirea lui nu va fi urmarita)");
    }
    String msg = name + " a intrat în festival (" + POARTA_INTRARE + ") la ora " + ora() + ".";
    digitalWrite(LED_PIN, HIGH);
    ntfy(NTFY_PARINTI, msg, "white_check_mark", "high");
    supabase(name, "intrat", POARTA_INTRARE);
    digitalWrite(LED_PIN, LOW);
  } else if (line == "ALERT") {
    String msg = String("Atenție: cineva a trecut prin ") + POARTA_INTRARE +
                 " fără să scaneze brățara (ora " + ora() + ").";
    ntfy(NTFY_ORGANIZATORI, msg, "rotating_light", "urgent");
    supabase("necunoscut", "trecere_fara_scanare", POARTA_INTRARE);
  }
  // "WAIT" si "NO" sunt doar pentru LED-uri, ESP32 le ignora
}

class ScanCallbacks : public NimBLEScanCallbacks {
  void onResult(const NimBLEAdvertisedDevice* d) override {
    if (!d->haveManufacturerData()) return;
    std::string md = d->getManufacturerData();
    if (md.size() < 3) return;
    uint16_t cid = (uint8_t)md[0] | ((uint16_t)(uint8_t)md[1] << 8);
    if (cid != COMPANY_ID) return;
    uint8_t id = (uint8_t)md[2];
    int r = d->getRSSI();
    if (r < -127) r = -127;
    portENTER_CRITICAL(&mux);
    if (r > bestRssi[id]) bestRssi[id] = (int8_t)r;
    portEXIT_CRITICAL(&mux);
  }
} scanCallbacks;

void fanExited(int f) {
  tracks[f].state = S_OUTSIDE;
  String msg = String(FANS[f].name) + " a ieșit din festival (" + POARTA_IESIRE + ") la ora " + ora() + ".";
  Serial.println(">> " + msg);
  digitalWrite(LED_PIN, HIGH);
  ntfy(NTFY_PARINTI, msg, "door", "high");
  supabase(FANS[f].name, "iesit", POARTA_IESIRE);
  digitalWrite(LED_PIN, LOW);
}

void processBluetooth() {
  int8_t local[256];
  portENTER_CRITICAL(&mux);
  memcpy(local, bestRssi, sizeof(local));
  for (int i = 0; i < 256; i++) bestRssi[i] = -128;
  portEXIT_CRITICAL(&mux);

  uint32_t now = millis();
  for (int id = 0; id < 256; id++) {
    if (local[id] == -128) continue;
    int f = fanByBle(id);
    if (f < 0) continue;
    Track& t = tracks[f];
    bool recent = t.lastSeen && now - t.lastSeen < 2000;
    t.rssi = recent ? t.rssi * 0.6f + local[id] * 0.4f : (float)local[id];
    t.lastSeen = now;
  }

  for (int f = 0; f < N_FANS; f++) {
    Track& t = tracks[f];
    bool strong = t.lastSeen && now - t.lastSeen < 2000 && t.rssi > EXIT_RSSI;
    if (!strong) { t.strongSince = 0; continue; }
    if (t.strongSince == 0) { t.strongSince = now; continue; }
    if (now - t.strongSince < EXIT_CONFIRM_MS) continue;
    if (strlen(ZONA) > 0) {  // punct de zona: fara iesire, doar „vazut aici”
      if (t.zoneSentAt == 0 || now - t.zoneSentAt > ZONE_REPEAT_MS) {
        Serial.printf(">> %s vazut in zona %s\n", FANS[f].name, ZONA);
        digitalWrite(LED_PIN, HIGH);
        bool ok = zoneSighting(FANS[f].name);
        digitalWrite(LED_PIN, LOW);
        // doar un 201 conteaza ca trimis; altfel reincercam peste ZONE_RETRY_MS, nu peste un minut
        t.zoneSentAt = ok ? now : now - ZONE_REPEAT_MS + ZONE_RETRY_MS;
        if (t.zoneSentAt == 0) t.zoneSentAt = 1;
      }
      continue;
    }
    if (t.state == S_INSIDE && now - t.enteredAt > MIN_INSIDE_MS) fanExited(f);
  }
}

void printStatus() {
  uint32_t now = millis();
  for (int f = 0; f < N_FANS; f++) {
    const Track& t = tracks[f];
    const char* st = t.state == S_INSIDE ? "INAUNTRU" : (t.state == S_OUTSIDE ? "afara" : "-");
    if (t.lastSeen && now - t.lastSeen < 3000)
      Serial.printf("%-8s BT: %4d dBm   stare: %s\n", FANS[f].name, (int)t.rssi, st);
    else
      Serial.printf("%-8s BT:   -        stare: %s\n", FANS[f].name, st);
  }
  Serial.println("---------------------------");
}

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, 16, 17);   // RX=16 (de la UNO)
  pinMode(LED_PIN, OUTPUT);
  memset(tracks, 0, sizeof(tracks));
  for (int i = 0; i < 256; i++) bestRssi[i] = -128;
  delay(500);
  Serial.println("\n=== WAVEZ ESP32 - Manager ===");
  if (strlen(ZONA) > 0) Serial.printf("Mod: punct de zona \"%s\" (fara iesire)\n", ZONA);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Ma conectez la hotspot");
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) {
    delay(500); Serial.print("."); digitalWrite(LED_PIN, !digitalRead(LED_PIN));
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? " OK" : " ESUAT - verifica numele/parola");
  configTzTime("EET-2EEST,M3.5.0/3,M10.5.0/4", "pool.ntp.org", "time.google.com");

  NimBLEDevice::init("");
  NimBLEScan* scan = NimBLEDevice::getScan();
  scan->setScanCallbacks(&scanCallbacks, true);
  scan->setActiveScan(false);
  scan->setInterval(100);
  scan->setWindow(80);
  scan->setMaxResults(0);
  scan->start(0, false, true);

  digitalWrite(LED_PIN, LOW);
  ntfy(NTFY_PARINTI, "WAVEZ este online. Porțile sunt monitorizate.", "rocket", "default");
  Serial.println("Gata.");
}

void loop() {
  static uint32_t lastBt = 0, lastStatus = 0, lastReconnect = 0, lastAlive = 0;
  uint32_t now = millis();

  while (Serial2.available()) {
    char c = Serial2.read();
    if (c == '\n') { handleLine(rxLine); rxLine = ""; }
    else if (c != '\r' && rxLine.length() < 40) rxLine += c;
  }

  // TEST fara UNO: scrie in Serial Monitor "OK:Andrei" sau "ALERT" si apasa Enter
  static String usbLine = "";
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n') { handleLine(usbLine); usbLine = ""; }
    else if (c != '\r' && usbLine.length() < 40) usbLine += c;
  }

  if (now - lastBt >= 300)      { lastBt = now; processBluetooth(); }
  if (now - lastStatus >= 3000) { lastStatus = now; printStatus(); }
  if (lastAlive == 0 || now - lastAlive >= KEEPALIVE_MS) { lastAlive = now ? now : 1; keepAlive(); }

  if (WiFi.status() != WL_CONNECTED && now - lastReconnect > 15000) {
    lastReconnect = now;
    WiFi.reconnect();
  }
  delay(5);
}
