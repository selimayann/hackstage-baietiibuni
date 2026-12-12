// Owner: Onete. Task: docs/team/onete.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getTrips } from '../../api/client'
import TripCard from '../../components/festival/TripCard'
import { addDays, SEASON } from '../../components/places/season'
import { useLoad } from '../../components/places/useLoad'
import { ErrorState, Input, PageHeader, PageSpinner, QuantityStepper, Tabs } from '../../components/ui'

const CITIES = [
  { id: 'constanta', label: 'Constanța' },
  { id: 'mangalia', label: 'Mangalia' },
] as const

/** Ultima zi de dus, ca întoarcerea de a doua zi să fie tot în sezon. */
const LAST_DAY = addDays(SEASON.end, -1)
const MAX_SEATS = 10

const longDay = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const formatDay = (day: string) => longDay.format(new Date(day))

export default function Transport() {
  const [params, setParams] = useSearchParams()
  const city = CITIES.find((c) => c.id === params.get('din')) ?? CITIES[0]
  const [date, setDate] = useState('2027-07-16')
  const [seats, setSeats] = useState(1)
  const valid = date >= SEASON.start && date <= LAST_DAY
  // Concertele se termină după miezul nopții, deci cursele de întoarcere sunt cele de a doua zi
  const next = valid ? addDays(date, 1) : ''
  const { data, error, loading, reload } = useLoad(valid ? date : null, () =>
    Promise.all([getTrips({ date }), getTrips({ date: next })]),
  )
  const there = data?.[0].filter((t) => t.from === city.label) ?? []
  const back = data?.[1].filter((t) => t.to === city.label) ?? []

  return (
    <section className="mx-auto max-w-5xl p-4 sm:p-6">
      <PageHeader
        eyebrow="Festival"
        title="Autobuz spre festival"
        description={
          <>
            Locul intră în același coș cu biletele. Autobuzul oprește la{' '}
            <Link to="/harta?place=statia-de-autocar" className="link">Stația de autocar</Link>, lângă Scena Dunelor.
          </>
        }
      />
      <Tabs
        label="De unde pleci"
        tabs={[...CITIES]}
        value={city.id}
        onChange={(id) => setParams(id === CITIES[0].id ? {} : { din: id }, { replace: true })}
        className="mt-5 [&>[role=tablist]]:overflow-y-hidden"
      >
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <Input label="Ziua în care mergi" type="date" value={date} min={SEASON.start} max={LAST_DAY} onChange={(e) => setDate(e.target.value)} />
          <div>
            <p className="mb-1.5 text-sm font-medium">Câte locuri</p>
            <QuantityStepper value={seats} onChange={setSeats} min={1} max={MAX_SEATS} label="locuri în autobuz" />
          </div>
        </div>
        {!valid && (
          <p role="alert" className="mt-4 rounded-2xl bg-warning-soft p-3 text-warning">
            Alege o zi între 1 iulie și 30 august 2027.
          </p>
        )}
        {error !== undefined && <ErrorState className="mt-4" error={error} onRetry={reload} />}
        {loading && <PageSpinner label="Se caută cursele…" />}
        {data && (
          <div className="mt-6 grid gap-4">
            <TripCard key={`dus-${city.id}-${date}`} title="Dus" day={formatDay(date)} trips={there} seats={seats} onAdded={reload} />
            <TripCard key={`intors-${city.id}-${date}`} title="Întors" day={formatDay(next)} trips={back} seats={seats} onAdded={reload} />
          </div>
        )}
      </Tabs>
    </section>
  )
}
