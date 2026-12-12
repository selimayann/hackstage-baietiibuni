// Owner: Petru. Task: docs/team/petru.md, „WAVEZ” P1.2 și P1.3. Contract: docs/API_CONTRACT.md,
// „Familie, brățară, poartă și notificări”. Formatul cererii: hardware/README.md, 7.1.
import GateAdvice from './GateAdvice'
import GateSimulator from './GateSimulator'
import MyGateHistory from './MyGateHistory'
import MyWristband from './MyWristband'
import StandPanel from './StandPanel'
import TicketScanner from './TicketScanner'

export default function Gate() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl text-ink">Poarta</h1>
        <p className="text-muted">
          Simulatorul trimite exact ce trimite placa de la poartă. Îl folosești când montajul sau WiFi-ul nu merg, sau ca să
          testezi notificările fără hardware.
        </p>
      </header>
      {/* #210: pe ce poartă să intre oamenii când la cealaltă e coadă */}
      <GateAdvice />
      <GateSimulator />
      {/* #225 (Alex): scanerul de bilete, cu QR-ul viu de pe telefon */}
      <TicketScanner />
      <StandPanel />
      <MyWristband />
      <MyGateHistory />
    </div>
  )
}
