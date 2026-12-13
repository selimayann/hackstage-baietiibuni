Componentele lui Onete stau în folderul ăsta.

## `ZoneMap`, harta pe zone (și pentru `/prieteni`)

```tsx
const ZoneMap = lazy(() => import('../../components/places/ZoneMap'))

<ZoneMap
  zones={zones}                          // din GET /zones?planet=
  people={people.map((p) => ({ id: p.user_id, name: p.first_name, zone: p.place?.zone, live: p.place?.live }))}
  meetingPoint={group.meeting_point?.zone}
  selected={zone}                        // zona apăsată, din starea paginii
  onPickZone={setZone}                   // „Sunt aici”; fără el, zonele nu se pot apăsa
  route={{ from: zonaMea, to: zonaLui }} // drumul până la un prieten; opțional
/>
```

- Oamenii fără zonă nu apar pe hartă: arată-i în listă. `live: false` (ultimul loc cunoscut) e desenat cu contur întrerupt.
- VALURI are desenul ei și drumul merge pe alei. Planetele din celelalte orașe au planul lor real (`map3d/plans.ts`), iar drumul e drept.
- Componenta nu cere date. `routeBetween` din `route.ts` dă și minutele, dacă vrei să le scrii în pagină.
- **„Du-mă la Andrei”:** un link spre `/harta?spre=<zona lui>` arată drumul pe harta VALURI, din locul pe care omul îl împarte sau dintr-unul ales. Nu pune numele omului în link.
