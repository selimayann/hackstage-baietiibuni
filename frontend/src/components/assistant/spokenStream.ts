// Răspunsul lui Helios citit cât vine, când întrebarea a fost pusă cu vocea:
// - la prima căutare spune scurt „O clipă.” (sau altă formulă scurtă), în loc de câteva secunde de liniște;
// - citește fiecare propoziție terminată imediat ce ajunge, nu după tot răspunsul;
// - la final citește ce a rămas. Dacă textul s-a rescris între timp (serverul a scos umplutura), citește tot.
type Speaker = { speak: (text: string, append?: boolean) => void }

// aceleași fraze sunt pregătite din timp pe server (WARM din app/assistant/voice.py), deci se aud imediat
const FILLERS = ['O clipă.', 'Verific imediat.', 'Mă uit acum.']
let nextFiller = 0
// sfârșit de propoziție urmat de spațiu sau rând nou: propoziția e sigur terminată
const SENTENCE_END = /[.!?…:](?=\s)/g

export function spokenStream(voice: Speaker) {
  let said = ''
  let filler = false
  let broken = false

  return {
    onStatus() {
      if (filler || said) return
      filler = true
      voice.speak(FILLERS[nextFiller++ % FILLERS.length])
    },
    onText(text: string) {
      if (broken) return
      if (!text.startsWith(said)) {
        broken = true
        return
      }
      const fresh = text.slice(said.length)
      let cut = -1
      for (const m of fresh.matchAll(SENTENCE_END)) cut = (m.index ?? 0) + 1
      if (cut <= 0) return
      const part = fresh.slice(0, cut)
      said += part
      voice.speak(part, true)
    },
    finish(reply: string) {
      if (broken || !reply.startsWith(said)) return voice.speak(reply)
      const rest = reply.slice(said.length)
      if (rest.trim()) voice.speak(rest, true)
    },
  }
}
