// Owner: Denis. Unește clase CSS, ignorând valorile goale.
export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}
