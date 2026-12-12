# Aplicația de Android a WAVEZ

Owner: Ayan. Povestea e în `docs/WAVEZ2.md`.

Aplicația deschide WAVEZ într-un WebView și îi dă trei lucruri pe care browserul nu le are:

1. **Găsește-ți oamenii fără internet.** Telefonul emite prin Bluetooth un cod anonim (8 octeți, altul în fiecare zi) și ascultă codurile altor telefoane cu WAVEZ. Un telefon cu internet spune serverului „am auzit codul X aici”, iar prietenii omului îl văd pe hartă. Cine aude codul nu află al cui e.
2. **Locația în fundal.** Cu telefonul în buzunar, locul pleacă în continuare la server. Fără internet, ultimul loc e ținut minte și pleacă la revenirea rețelei.
3. **Vocea pentru Helios.** WebView-ul nu are recunoaștere vocală, așa că aplicația o dă prin punte.

Totul pornește doar după ce omul apasă „Împarte locația mea” în pagină și rulează cu o notificare permanentă, din care se poate opri.

## Puntea către pagină

Pagina vede `window.WavezNative` (tipul `NativeBridge` din `frontend/src/api/location.ts`):

| Funcție | Ce face |
|---|---|
| `startBeacon(json)` | Pornește Bluetooth-ul și locația în fundal. `json` e lista `beacons` de la server. O cheamă singur `startLocationSharing()`. |
| `stopBeacon()` | Le oprește. |
| `listen(lang)` | Ascultă o propoziție. Rezultatul vine ca eveniment `wavez:speech`, cu `{text, final, error}`. |
| `stopListening()` | Oprește ascultarea. |
| `speak(text, lang)` | Rostește textul. La final vine evenimentul `wavez:spoken`. |
| `speakAs(text, lang, gender)` | Ca `speak`, cu vocea aleasă de om în aplicație: `m` (masculină) sau `f` (feminină), ritm 0,95. Dacă telefonul n-are vocea de genul cerut, aceeași voce cu tonul schimbat. |
| `stopSpeaking()` | Oprește rostirea. |
| `info()` | JSON cu `{version, ble, speech, beacon}`. |

Evenimentul `wavez:nearby` (la 15 secunde) aduce codurile auzite acum. În pagină se folosește `onNearby()` din `location.ts`, care le potrivește cu prietenii ținuți minte pe telefon.

## Cum se construiește

Ai nevoie de JDK 17 sau mai nou și de Android SDK (platforma 35, build-tools 35.0.0).

```
cd mobile
echo sdk.dir=C:/calea/catre/android-sdk > local.properties
gradlew assembleDebug
```

APK-ul apare în `app/build/outputs/apk/debug/app-debug.apk`. Se instalează cu `adb install -r app-debug.apk` sau copiat pe telefon.

Pentru alt server decât cel public: `gradlew assembleDebug -PappUrl=https://adresa-ta`. Adresa trebuie să fie `https`.

## Cum se încearcă, cu două telefoane

1. Instalează aplicația pe amândouă și intră cu două conturi din același grup (de exemplu `ioana` și `lena`).
2. Pe amândouă: Prieteni, „Împarte locația mea”. Acceptă locația, Bluetooth-ul și notificările.
3. Pune primul telefon în mod avion și pornește-i înapoi doar Bluetooth-ul.
4. Pe al doilea, sau pe un laptop cu al treilea cont din grup, primul telefon apare în zona celui de-al doilea, cu sursa „auzit de un telefon din apropiere”.

## Limite

- Doar Android (8.0 sau mai nou). Pe iPhone rămâne varianta din browser, fără Bluetooth.
- Aplicația trebuie să fi fost deschisă și locația pornită; nu merge cu telefonul închis.
- Precizia e cea a telefonului care aude: câteva zeci de metri.
- Unele telefoane nu pot emite prin Bluetooth. Ele doar ascultă.
