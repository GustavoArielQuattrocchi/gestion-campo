import { resolveOrdenFecha, type DayRange } from './dates'
import { canonicalFinca } from './fincas'
import type { OrdenTipoFiltro, RawOrdenFilters } from './types'

export interface ResolvedOrdenFilters {
  tipo: OrdenTipoFiltro
  finca: string | null
  rango: DayRange | null
  numero: string | null
  producto: string | null
}

export function resolveOrdenFilters(raw: RawOrdenFilters, now = new Date()): ResolvedOrdenFilters {
  const fincaRaw = raw.finca?.trim() ?? ''
  const finca = fincaRaw ? (canonicalFinca(fincaRaw) ?? fincaRaw) : null
  return {
    tipo: raw.tipo ?? 'ambas',
    finca,
    rango: resolveOrdenFecha(raw.fecha, now),
    numero: raw.numero?.trim() || null,
    producto: raw.producto?.trim() || null,
  }
}
