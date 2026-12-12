// Owner: Alex. Comenzile plasate din acest browser (fără cont): ținem doar numerele lor.
const KEY = 'valuri_orders'

export function savedOrders(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function saveOrder(number: string): void {
  const list = savedOrders().filter((n) => n !== number)
  localStorage.setItem(KEY, JSON.stringify([number, ...list]))
}

export function forgetOrder(number: string): void {
  localStorage.setItem(KEY, JSON.stringify(savedOrders().filter((n) => n !== number)))
}
