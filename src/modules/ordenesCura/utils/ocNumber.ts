export interface OrdenNumeroRef {
  codigo: string
  finca: string
}

export type OrdenNumeroPrefix = 'OC' | 'OF'

export interface OrdenOcRef {
  oc: string
  finca: string
}

/** Entero final de un código del prefijo dado para esa finca y año, o null si no corresponde. */
function secuenciaDelPrefijo(
  codigo: string,
  prefix: OrdenNumeroPrefix,
  fincaKey: string,
  year: number,
): number | null {
  const trimmed = codigo.trim()
  const head = `${prefix}-`
  if (!trimmed.startsWith(head)) return null
  const body = trimmed.slice(head.length)
  const tail = `${fincaKey}-${year}-`
  if (!body.startsWith(tail)) return null
  const n = Number.parseInt(body.slice(tail.length), 10)
  return Number.isFinite(n) ? n : null
}

/**
 * Próximo número `{prefijo}-{FINCA}-{AAAA}-{NNNN}`.
 * El entero es independiente por prefijo (OC u OF), finca y año:
 * solo cuenta códigos del mismo prefijo; el siguiente es max + 1.
 */
export function generateOrdenNumber(
  existing: OrdenNumeroRef[],
  finca: string,
  prefix: OrdenNumeroPrefix,
  now: Date = new Date(),
): string {
  const fincaKey = finca.trim()
  if (!fincaKey) return ''

  const year = now.getFullYear()
  let max = 0

  for (const orden of existing) {
    if (orden.finca.trim() !== fincaKey) continue
    const n = secuenciaDelPrefijo(orden.codigo, prefix, fincaKey, year)
    if (n !== null && n > max) max = n
  }

  return `${prefix}-${fincaKey}-${year}-${String(max + 1).padStart(4, '0')}`
}

/**
 * Próximo N° de OC. Solo considera códigos OC de la misma finca y año.
 */
export function generateOcNumber(
  existing: OrdenOcRef[],
  finca: string,
  now: Date = new Date(),
): string {
  return generateOrdenNumber(
    existing.map(orden => ({ codigo: orden.oc, finca: orden.finca })),
    finca,
    'OC',
    now,
  )
}
