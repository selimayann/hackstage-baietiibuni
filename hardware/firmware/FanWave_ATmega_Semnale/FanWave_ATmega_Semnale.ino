/*
  WAVEZ - ATmega328P = stalpul din fata (LASER + LED-uri + BUZZER)
  -----------------------------------------------------------------
  Asculta mesajele trimise de UNO pe fir si da semnalele:
    "WAIT"      -> LED verde clipeste (asteapta scanarea)
    "OK:Nume"   -> LED verde aprins + bip scurt
    "NO"        -> LED rosu aprins + bip lung
    "ALERT"     -> LED rosu clipeste + alarma
  Laserul sta aprins tot timpul (legat direct la 5V).

  Placa: Arduino Uno / Nano (ATmega328P)  - aceeasi setare ca la UNO

  CONEXIUNI:
    D2  <- A1 de la UNO (firul de mesaje)
    GND <-> GND de la UNO (OBLIGATORIU)
    Laser: S->5V  - ->GND
    LED verde: D5 -> 220 ohm -> piciorul lung; piciorul scurt -> GND
    LED rosu:  D4 -> 220 ohm -> piciorul lung; piciorul scurt -> GND
    Buzzer: + (sau I/O) -> D8, - -> GND (modul cu 3 pini: VCC->5V)
    Buzzer PASIV (suna doar cu ton): BUZZER_PASSIVE = true (implicit). Buzzer ACTIV: false.
*/

#include <SoftwareSerial.h>

const byte LED_GREEN = 5, LED_RED = 4, BUZZER = 8;
// Buzzer PASIV (fara oscilator, suna doar cu tone()): true. Buzzer ACTIV (suna singur pe HIGH): false.
const bool BUZZER_PASSIVE = true;
const unsigned int BUZZER_HZ = 2000;   // tonul buzzer-ului pasiv
// Doar pentru buzzer ACTIV: unele module suna cand pinul e LOW. Daca suna continuu, schimba in false.
const bool BUZZER_ACTIVE_HIGH = true;

SoftwareSerial link(2, 3);   // RX = D2 (de la UNO), TX = D3 (nefolosit)

enum Mode { OFF, WAIT_BLINK, GREEN_ON, RED_ON, ALARM };
Mode mode = OFF;
unsigned long modeSince = 0;
String rx = "";

bool buzzerOn = true;   // pornim "aprins", ca primul buzzer(false) sa opreasca sigur pinul

void buzzer(bool on) {
  if (on == buzzerOn) return;   // loop() o cheama continuu: tone() se porneste o singura data
  buzzerOn = on;
  if (BUZZER_PASSIVE) {
    if (on) tone(BUZZER, BUZZER_HZ);
    else { noTone(BUZZER); digitalWrite(BUZZER, LOW); }
  } else {
    digitalWrite(BUZZER, (on == BUZZER_ACTIVE_HIGH) ? HIGH : LOW);
  }
}

void setMode(Mode m) {
  mode = m;
  modeSince = millis();
  digitalWrite(LED_GREEN, LOW);
  digitalWrite(LED_RED, LOW);
  buzzer(false);
}

void handle(String msg) {
  msg.trim();
  Serial.print(F("<- primit: "));
  Serial.println(msg);
  if (msg == "WAIT")             setMode(WAIT_BLINK);
  else if (msg.startsWith("OK")) setMode(GREEN_ON);
  else if (msg == "NO")          setMode(RED_ON);
  else if (msg == "ALERT")       setMode(ALARM);
}

void setup() {
  Serial.begin(9600);
  link.begin(9600);
  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  setMode(OFF);

  // test la pornire: verde, rosu, bip
  digitalWrite(LED_GREEN, HIGH); delay(300); digitalWrite(LED_GREEN, LOW);
  digitalWrite(LED_RED, HIGH);   delay(300); digitalWrite(LED_RED, LOW);
  buzzer(true); delay(100); buzzer(false);
  Serial.println(F("=== WAVEZ ATmega - semnale. Astept mesaje de la UNO ==="));
}

void loop() {
  while (link.available()) {
    char c = link.read();
    if (c == '\n') { handle(rx); rx = ""; }
    else if (c != '\r' && rx.length() < 30) rx += c;
  }

  unsigned long t = millis() - modeSince;
  switch (mode) {
    case WAIT_BLINK:   // clipeste verde pana vine raspunsul (max 9 s)
      digitalWrite(LED_GREEN, (t / 300) % 2);
      if (t > 9000) setMode(OFF);
      break;
    case GREEN_ON:
      digitalWrite(LED_GREEN, HIGH);
      buzzer(t < 150);
      if (t > 3000) setMode(OFF);
      break;
    case RED_ON:
      digitalWrite(LED_RED, HIGH);
      buzzer(t < 800);
      if (t > 3000) setMode(OFF);
      break;
    case ALARM: {
      bool on = (t / 200) % 2;
      digitalWrite(LED_RED, on);
      buzzer(on);
      if (t > 3000) setMode(OFF);
      break;
    }
    default:
      break;
  }
}
