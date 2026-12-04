/**
 * Día de campo en Mendoza. America/Argentina/Buenos_Aires es UTC−3 todo el año,
 * igual que America/Argentina/Mendoza (el que usa el clima del escritorio).
 * "Hoy" y "ayer" se resuelven acá, no con el reloj UTC del servidor.
 */
export const FIELD_TIME_ZONE = 'America/Argentina/Buenos_Aires'

export function formatDayKey(date: Date, timeZone = FIELD_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [year, month, day] = dayKey.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays, 15, 0, 0))
  return formatDayKey(utc)
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
}

/** `hoy` / `ayer` / `YYYY-MM-DD` → clave de día, o null si no hay filtro de fecha. */
export function resolveFechaToken(token: 'hoy' | 'ayer' | string | null, now = new Date()): string | null {
  if (token == null) return null
  if (token === 'hoy') return formatDayKey(now)
  if (token === 'ayer') return shiftDayKey(formatDayKey(now), -1)
  if (isIsoDate(token)) return token
  return null
}

/** Rango inclusive de días de campo (YYYY-MM-DD). */
export interface DayRange {
  desde: string
  hasta: string
}

export type OrdenFechaToken = 'hoy' | 'ayer' | 'este_mes' | 'este_ano' | string

/**
 * Fechas de órdenes. `este_mes` y `este_ano` cubren el mes o el año calendario
 * en curso en Mendoza, no solo lo transcurrido.
 */
export function resolveOrdenFecha(token: OrdenFechaToken | null, now = new Date()): DayRange | null {
  if (token == null) return null
  const today = formatDayKey(now)
  if (token === 'hoy') return { desde: today, hasta: today }
  if (token === 'ayer') {
    const day = shiftDayKey(today, -1)
    return { desde: day, hasta: day }
  }
  if (token === 'este_mes') return monthRange(today)
  if (token === 'este_ano') return yearRange(today)
  if (isIsoDate(token)) return { desde: token, hasta: token }
  return null
}

export function fieldYear(now = new Date()): number {
  return Number(formatDayKey(now).slice(0, 4))
}

/** Inicio inclusive y fin inclusive del rango, en instantes UTC (medianoche de Mendoza, UTC−3). */
export function rangeBounds(range: DayRange): { start: Date; end: Date } {
  const start = zonedMidnight(range.desde)
  const endExclusive = zonedMidnight(shiftDayKey(range.hasta, 1))
  return { start, end: new Date(endExclusive.getTime() - 1) }
}

function monthRange(today: string): DayRange {
  const [year, month] = today.split('-')
  const last = lastDayOfMonth(Number(year), Number(month))
  return {
    desde: `${year}-${month}-01`,
    hasta: `${year}-${month}-${String(last).padStart(2, '0')}`,
  }
}

function yearRange(today: string): DayRange {
  const year = today.slice(0, 4)
  return { desde: `${year}-01-01`, hasta: `${year}-12-31` }
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function zonedMidnight(dayKey: string): Date {
  const [year, month, day] = dayKey.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day, 3, 0, 0, 0))
}

export function lookbackStart(now = new Date(), days = 60): Date {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
}
