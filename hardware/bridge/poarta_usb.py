"""Puntea USB a porții: UNO (prin cablul USB) -> backend-ul WAVEZ, fără ESP32 și fără WiFi.

UNO scrie pe serial (9600) „-> trimis: OK:Andrei” și „-> trimis: ALERT”. Scriptul le transformă
în același POST pe care îl face ESP32 (/rest/v1/gate_events, contractul din hardware/README.md).

    python poarta_usb.py                      # UNO pe primul port găsit, backend local, cheia poarta-local
    python poarta_usb.py --port COM5
    python poarta_usb.py --simulate           # fără placă: scrii OK:Andrei sau ALERT de la tastatură

Altă țintă: --url https://... și cheia în variabila de mediu GATE_API_KEY (niciodată în cod).
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

GATE = "Poarta 1"


def post(url: str, key: str, fan_name: str, event: str) -> None:
    body = json.dumps({"fan_name": fan_name, "event": event, "gate": GATE}).encode()
    req = urllib.request.Request(url.rstrip("/") + "/rest/v1/gate_events", data=body, method="POST",
                                 headers={"Content-Type": "application/json", "apikey": key})
    for attempt in (1, 2):  # a doua încercare: serverul gratuit se trezește greu
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                print(f"   server -> {r.status}")
                return
        except urllib.error.HTTPError as e:
            print(f"   server -> {e.code} {e.read().decode(errors='replace')[:120]}")
            return
        except OSError as e:
            print(f"   server indisponibil ({e}){', reîncerc' if attempt == 1 else ''}")
            time.sleep(1)


def handle(line: str, url: str, key: str) -> None:
    line = line.strip()
    if line.startswith("-> trimis: "):
        line = line[len("-> trimis: "):]
    if line.startswith("OK:"):
        name = line[3:].strip()
        print(f">> {name} a intrat ({GATE})")
        post(url, key, name, "intrat")
    elif line == "ALERT":
        print(f">> trecere fără scanare ({GATE})")
        post(url, key, "necunoscut", "trecere_fara_scanare")


def find_port() -> str:
    from serial.tools import list_ports
    ports = list(list_ports.comports())
    for p in ports:
        if "arduino" in (p.description or "").lower() or p.vid == 0x2341:
            return p.device
    if not ports:
        sys.exit("Nu găsesc nicio placă pe USB. Dă --port COMx sau --simulate.")
    return ports[0].device


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # consola Windows (cp1252) nu are ț, ș
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", help="portul UNO, ex. COM5 (implicit: îl caută)")
    ap.add_argument("--url", default="http://localhost:8000", help="backend-ul (implicit: local)")
    ap.add_argument("--simulate", action="store_true", help="fără placă: mesajele vin de la tastatură")
    args = ap.parse_args()
    key = os.environ.get("GATE_API_KEY", "poarta-local")
    print(f"Puntea porții -> {args.url}")

    if args.simulate:
        print("Scrie OK:Andrei sau ALERT, apoi Enter (Ctrl+C iese).")
        for line in sys.stdin:
            handle(line, args.url, key)
        return

    import serial
    port = args.port or find_port()
    while True:  # cablul scos sau placa resetată: se reconectează singur
        try:
            # DTR jos: deschiderea portului nu resetează UNO-ul
            ser = serial.Serial()
            ser.port, ser.baudrate, ser.timeout, ser.dtr = port, 9600, 1, False
            ser.open()
            print(f"Ascult UNO pe {port}. Ctrl+C iese.")
            while True:
                raw = ser.readline()
                if raw:
                    text = raw.decode(errors="replace").strip()
                    if text:
                        print(f"<- UNO: {text}")
                        handle(text, args.url, key)
        except serial.SerialException as e:
            print(f"UNO deconectat ({e}). Reîncerc în 2 s...")
            time.sleep(2)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
