import { Timestamp } from 'firebase/firestore'
import { formatOwnerLabel } from './ownerLabel'

/** Una entrada del historial: quién guardó un cambio y cuándo. */
export interface OrdenModificacion {
  email: string
  at: Timestamp
}

export function mapModificaciones(value: unknown): OrdenModificacion[] {
  if (!Array.isArray(value)) return []
  const items: OrdenModificacion[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const email = typeof (entry as { email?: unknown }).email === 'string'
      ? (entry as { email: string }).email.trim()
      : ''
    const at = (entry as { at?: unknown }).at
    if (!email || !esFecha(at)) continue
    items.push({ email, at })
  }
  items.sort((a, b) => a.at.toMillis() - b.at.toMillis())
  return items
}

function esFecha(value: unknown): value is Timestamp {
  if (!value || typeof value !== 'object') return false
  const fecha = value as { toMillis?: unknown; toDate?: unknown }
  return typeof fecha.toMillis === 'function' && typeof fecha.toDate === 'function'
}

export function formatModificacion(mod: OrdenModificacion): string {
  const cuando = mod.at.toDate().toLocaleString('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
  return `${formatOwnerLabel(mod.email)} · ${cuando}`
}
