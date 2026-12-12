// Owner: Denis. Cheia biletului din telefon (anti-copiere). Serverul: backend/app/core/ticketkeys.py.
// Perechea ECDSA P-256 se face cu WebCrypto, cu extractable=false: cheia privată nu poate fi citită sau exportată,
// nici de pagină, nici de om. Stă în IndexedDB (structured clone păstrează CryptoKey-ul neexportabil).
// La poartă, telefonul semnează pe loc `VALURI2.<COD>.<secunde>`; o captură de ecran expiră în câteva secunde.

const DB = 'wavez-bilete'
const STORE = 'chei'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error)
  })
}

const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** Browserul știe chei neexportabile? (orice browser modern, pe HTTPS sau localhost) */
export const deviceKeysSupported = () => typeof indexedDB !== 'undefined' && !!globalThis.crypto?.subtle

export async function hasDeviceKey(code: string): Promise<boolean> {
  try {
    return !!(await idb<CryptoKeyPair | undefined>('readonly', (s) => s.get(code.toUpperCase())))
  } catch {
    return false
  }
}

/** Face o pereche nouă pentru bilet (înlocuiește una veche) și întoarce cheia publică, raw, base64url. */
export async function createDeviceKey(code: string): Promise<string> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  await idb('readwrite', (s) => s.put(pair, code.toUpperCase()))
  return b64url(await crypto.subtle.exportKey('raw', pair.publicKey)) // doar cheia PUBLICĂ se poate exporta
}

/** QR-ul viu: `VALURI2.<COD>.<secunde>.<semnătura r||s, base64url>`. */
export async function signLivePayload(code: string): Promise<string | null> {
  const c = code.toUpperCase()
  const pair = await idb<CryptoKeyPair | undefined>('readonly', (s) => s.get(c))
  if (!pair) return null
  const msg = `VALURI2.${c}.${Math.floor(Date.now() / 1000)}`
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(msg))
  return `${msg}.${b64url(sig)}`
}
