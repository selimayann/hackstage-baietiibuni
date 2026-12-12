/*
  WAVEZ - ARDUINO UNO = stalpul cu CITITORUL (RC522 + LCD + fotorezistor)
  -------------------------------------------------------------------------
  Flux:
    1. Cineva intrerupe raza laser  -> LCD: "Scaneaza bratara"   -> trimite "WAIT"
    2a. Scaneaza un card cunoscut   -> LCD: "Acces permis"       -> trimite "OK:Nume"
    2b. Card necunoscut             -> LCD: "Bratara invalida"   -> trimite "NO"
    2c. Nu scaneaza in 8 secunde    -> LCD: "Acces refuzat"      -> trimite "ALERT"
  Mesajele pleaca pe pinul A1 si ajung SIMULTAN la ATmega (LED-uri, buzzer)
  si la ESP32 (notificari in aplicatie).

  Placa:      Arduino Uno
  Biblioteci: "MFRC522" by GithubCommunity, "LiquidCrystal" (inclusa in IDE)

  CONEXIUNI:
    RC522:  SDA->D10 SCK->D13 MOSI->D11 MISO->D12 RST->D9 3.3V->3.3V GND->GND
    LCD:    RS->D7 E->D6 D4->D5 D5->D4 D6->D3 D7->D2 (RW->GND, V0->potentiometru)
    Fotorezistor: VCC->5V GND->GND DO->A0
    Mesaje: A1 -> D2 la ATmega si -> divizor -> GPIO16 la ESP32 (+ GND comun)
*/

#include <SPI.h>
#include <MFRC522.h>
#include <LiquidCrystal.h>
#include <SoftwareSerial.h>

// ================== DE MODIFICAT ==================
// UID-urile le vezi in Serial Monitor (9600) cand scanezi un card
struct Fan { const char* uid; const char* name; };
const Fan FANS[] = {
  {"A1B2C3D4", "Andrei"},
  {"11223344", "Maria"},
  {"55667788", "Ioana"},
  // Cardurile reale (cartele personale, brelocuri cumparate) stau in fans_local.h,
  // langa sketch, ignorat de git: UID-ul unui card personal nu ajunge in repo.
  // Un rand pe card, de ex.:  {"0A1B2C3D", "Andrei"},   Model: fans_local.example.h
#if __has_include("fans_local.h")
#include "fans_local.h"
#endif
};
const unsigned long SCAN_TIMEOUT_MS = 8000;   // cat timp are omul sa scaneze
const unsigned long RESULT_SHOW_MS  = 3000;   // cat sta mesajul pe ecran
const unsigned long PASS_GRACE_MS   = 10000;  // dupa un "Acces permis", omul are atata timp sa treaca prin laser fara alarma
// La majoritatea modulelor: lumina pe senzor = LOW, raza intrerupta = HIGH.
// Daca LCD-ul cere scanarea cand NU e nimeni in fata, schimba in LOW.
const int BEAM_BROKEN_LEVEL = HIGH;
// ==================================================

const byte SS_PIN = 10, RST_PIN = 9, BEAM_PIN = A0;
const int N_FANS = sizeof(FANS) / sizeof(FANS[0]);

MFRC522 rfid(SS_PIN, RST_PIN);
LiquidCrystal lcd(7, 6, 5, 4, 3, 2);
SoftwareSerial link(A2, A1);   // RX = A2 (nefolosit), TX = A1

enum State { IDLE, WAITING, RESULT };
State state = IDLE;
unsigned long stateSince = 0;
int prevBeam = -1;
int lastSecondsShown = -1;
unsigned long lastOkAt = 0;   // cand s-a scanat ultima bratara buna (0 = niciodata)

void lcdShow(const char* l1, const char* l2) {
  lcd.clear();
  lcd.setCursor(0, 0); lcd.print(l1);
  lcd.setCursor(0, 1); lcd.print(l2);
}

void goIdle() {
  state = IDLE;
  lcdShow("WAVEZ Poarta 1", "Apropie-te...");
}

void send(const String& msg) {
  link.println(msg);
  Serial.print(F("-> trimis: "));
  Serial.println(msg);
}

String readUid() {
  String uid = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uid += "0";
    uid += String(rfid.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();
  return uid;
}

int findFan(const String& uid) {
  for (int i = 0; i < N_FANS; i++) if (uid.equalsIgnoreCase(FANS[i].uid)) return i;
  return -1;
}

void setup() {
  Serial.begin(9600);
  link.begin(9600);
  SPI.begin();
  rfid.PCD_Init();
  lcd.begin(16, 2);
  pinMode(BEAM_PIN, INPUT);

  Serial.println(F("=== WAVEZ UNO - stalpul cu cititorul ==="));
  rfid.PCD_DumpVersionToSerial();   // "0x00" sau "0xFF" = RC522 legat gresit
  lcdShow("WAVEZ", "Pornire...");
  delay(1000);
  goIdle();
}

void loop() {
  unsigned long now = millis();

  // ---------- 1. Laser: cineva a ajuns la poarta ----------
  int beam = digitalRead(BEAM_PIN);
  if (beam != prevBeam) {
    // Omul care tocmai a scanat si trece acum prin laser nu e un intrus: fara WAIT si fara ALERT
    bool justScanned = lastOkAt != 0 && now - lastOkAt < PASS_GRACE_MS;
    if (prevBeam != -1 && beam == BEAM_BROKEN_LEVEL && state == IDLE && justScanned) {
      Serial.println(F("Raza intrerupta de cine tocmai a scanat - ok"));
      lastOkAt = 0;  // un singur om per scanare
    } else if (prevBeam != -1 && beam == BEAM_BROKEN_LEVEL && state == IDLE) {
      state = WAITING;
      stateSince = now;
      lastSecondsShown = -1;
      Serial.println(F("Raza intrerupta - cer scanarea"));
      send("WAIT");
    }
    prevBeam = beam;
  }

  // ---------- 2. Card RFID ----------
  if (state != RESULT && rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
    String uid = readUid();
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    Serial.print(F("Card scanat, UID = "));
    Serial.println(uid);

    int f = findFan(uid);
    if (f >= 0) {
      lcdShow("Acces permis", FANS[f].name);
      send(String("OK:") + FANS[f].name);
      // scanat inainte de laser: trecerea care urmeaza e a lui; scanat in WAITING: a trecut deja
      lastOkAt = state == IDLE ? now : 0;
    } else {
      lcdShow("Bratara invalida", uid.c_str());
      send("NO");
    }
    state = RESULT;
    stateSince = now;
  }

  // ---------- 3. Asteptare scanare (cu numaratoare inversa) ----------
  if (state == WAITING) {
    unsigned long elapsed = now - stateSince;
    if (elapsed >= SCAN_TIMEOUT_MS) {
      lcdShow("Acces refuzat", "Nu ai scanat!");
      send("ALERT");
      state = RESULT;
      stateSince = now;
    } else {
      int secLeft = (SCAN_TIMEOUT_MS - elapsed + 999) / 1000;
      if (secLeft != lastSecondsShown) {
        lastSecondsShown = secLeft;
        char l2[17];
        snprintf(l2, sizeof(l2), "Ai %d secunde", secLeft);
        lcdShow("Scaneaza bratara", l2);
      }
    }
  }

  // ---------- 4. Revenire la ecranul de start ----------
  if (state == RESULT && now - stateSince >= RESULT_SHOW_MS) {
    goIdle();
  }
}
