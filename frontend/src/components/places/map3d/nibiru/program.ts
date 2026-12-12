// Owner: Onete. Programul anunțat pentru 2027, pe scurt, după paginile publice nibiru.net. Apare pe card și pe ecranele scenelor.
export interface Show { when: string; what: string }
export const PROGRAM = {
  arena: [
    { when: '29 iun', what: 'Leo de la Roșiori @ Balkan Fire' }, { when: '7–11 iul', what: 'BEACH, PLEASE! Festival' }, { when: '15–18 iul', what: 'Galaxia Festival: Becky G, Lucenzo' },
    { when: '22–25 iul', what: 'Nebula X Festival' }, { when: '31 iul – 2 aug', what: 'Rock Days' }, { when: '6–8 aug', what: 'K-Pop Days' },
    { when: '13–16 aug', what: 'STARDUST' }, { when: '24–26 aug', what: 'Popcorn Days' }, { when: '27–30 aug', what: 'RETROGRADE' },
  ],
  central: [{ when: '24 iun, 22:00', what: 'Irina Rimes' }, { when: '27 iun, 22:00', what: 'Alex Velea' }, { when: '28 iun, 22:00', what: 'Smiley' }, { when: '30 iun, 22:00', what: 'Theo Rose' }],
  berarie: [{ when: '24 iun, 22:00', what: 'BDLP' }, { when: '25 iun, 22:00', what: 'Luis Gabriel' }, { when: '26 iun, 22:00', what: 'Iuly Neamțu' }, { when: '27 iun, 22:00', what: 'Tzancă Uraganu' }],
} satisfies Record<string, Show[]>
/** Ce scrie pe ecranele LED. */
export const ON_SCREEN = {
  arena: ['BECKY G', 'LUCENZO', 'BEACH, PLEASE!', 'NEBULA X', 'STARDUST', 'RETROGRADE'],
  central: PROGRAM.central.map((s) => s.what.toUpperCase()),
  berarie: PROGRAM.berarie.map((s) => s.what.toUpperCase()),
}
