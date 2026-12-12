// Owner: Robert. Stările sferei lui Aphelios (separat de componentă, pentru fast refresh).
export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking'

export const ORB_LABEL: Record<OrbState, string> = {
  idle: 'Te ascult când apeși',
  listening: 'Ascultă…',
  thinking: 'Se gândește…',
  speaking: 'Vorbește · apasă ca să-i răspunzi',
}

