// Ziua de serviciu a autobuzelor, la București (AAAA-LL-ZZ): începe la 6 dimineața, ca în orar. Cursele de
// întoarcere de după miezul nopții (01:30) țin de ziua de dinainte, deci la 01:00 „azi” e încă ieri.
export const serviceDay = (d: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(d.getTime() - 6 * 3600_000))
