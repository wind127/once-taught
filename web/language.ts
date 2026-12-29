import { useSyncExternalStore } from 'react'

const preference = 'once-taught.ui-language'
let english = false
try {
  english = localStorage.getItem(preference) === 'en'
} catch {
  // This session can still switch languages when storage is blocked.
}
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function toggleLanguage() {
  english = !english
  try {
    localStorage.setItem(preference, english ? 'en' : 'zh')
  } catch {
    // Keep the choice in memory.
  }
  listeners.forEach((notify) => notify())
}
export function useEnglish() {
  return useSyncExternalStore(subscribe, () => english)
}
