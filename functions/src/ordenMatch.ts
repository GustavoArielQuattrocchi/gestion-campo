import { canonicalFinca } from './fincas'
import { norm } from './text'

export interface NumeroConsulta {
  tipo: 'oc' | 'of' | null
  finca: string | null
  year: number | null
  seq: number | null
}

const NUMERO_VACIO = /^(la|el|de|n|nro|nro\.|numero|número|orden)$/i

/** Valores que pueden estar guardados en `finca` para el mismo predio. */
export function fincaStoredValues(finca: string): string[] {
  const canonical = canonicalFinca(finca) ?? finca.trim()
  if (canonical === 'FC2') return ['FC2', 'SC2']
  if (canonical === 'FC3') return ['FC3', 'SC3']
  return [canonical]
}

export function parseCodigoOrden(codigo: string): (NumeroConsulta & { tipo: 'oc' | 'of'; finca: string }) | null {
  const match = /^(OC|OF)-(.+?)-(\d{4})-(\d+)$/i.exec(codigo.trim())
  if (!match) return null
  const year = Number(match[3])
  const seq = Number(match[4])
  if (!Number.isFinite(year) || !Number.isFinite(seq)) return null
  const fincaRaw = match[2].trim()
  return {
    tipo: match[1].toLowerCase() === 'of' ? 'of' : 'oc',
    finca: canonicalFinca(fincaRaw) ?? fincaRaw,
    year,
    seq,
  }
}

/** Lee "OC-FOA-2026-0012", "OC FOA 2026 12" o "12". */
export function parseNumeroOrden(raw: string): NumeroConsulta | null {
  const cleaned = raw.trim().replace(/^la\s+/i, '').trim()
  if (!cleaned) return null
  const full = parseCodigoOrden(cleaned)
  if (full) return full

  let tipo: 'oc' | 'of' | null = null
  let finca: string | null = null
  let year: number | null = null
  let seq: number | null = null
  const tokens = cleaned.split(/[\s\-_/]+/).filter(Boolean)
  for (const token of tokens) {
    if (NUMERO_VACIO.test(token)) continue
    const upper = token.toUpperCase()
    if (upper === 'OC') {
      tipo = 'oc'
      continue
    }
    if (upper === 'OF' || upper === 'OP') {
      tipo = 'of'
      continue
    }
    const asFinca = canonicalFinca(token)
    if (asFinca) {
      finca = asFinca
      continue
    }
    if (/^\d{4}$/.test(token)) {
      const value = Number(token)
      if (value >= 2000 && value <= 2100) {
        year = value
        continue
      }
    }
    if (/^\d{1,4}$/.test(token)) {
      seq = Number(token)
    }
  }
  if (!tipo && !finca && year == null && seq == null) return null
  return { tipo, finca, year, seq }
}

export function codigosCandidatos(consulta: NumeroConsulta): string[] {
  if (!consulta.tipo || consulta.year == null || consulta.seq == null || !consulta.finca) return []
  const prefix = consulta.tipo === 'of' ? 'OF' : 'OC'
  const seq = String(consulta.seq).padStart(4, '0')
  return fincaStoredValues(consulta.finca).map(finca => `${prefix}-${finca}-${consulta.year}-${seq}`)
}

export function ordenCoincideNumero(
  codigo: string,
  docTipo: 'oc' | 'of',
  docFinca: string,
  consulta: NumeroConsulta,
): boolean {
  if (consulta.tipo && docTipo !== consulta.tipo) return false
  if (consulta.seq == null) return false
  const parsed = parseCodigoOrden(codigo)
  if (!parsed || parsed.tipo !== docTipo || parsed.seq !== consulta.seq) return false
  if (consulta.year != null && parsed.year !== consulta.year) return false
  if (!consulta.finca) return true
  const wanted = new Set(fincaStoredValues(consulta.finca).map(value => norm(value)))
  wanted.add(norm(consulta.finca))
  return wanted.has(norm(parsed.finca)) || wanted.has(norm(docFinca))
}

/** Coincidencia de nombre de producto, sin acentos ni mayúsculas. */
export function productoCoincide(producto: string, consulta: string): boolean {
  const needle = norm(consulta)
  const hay = norm(producto)
  if (needle.length < 3 || hay.length < 3) return false
  if (hay.includes(needle)) return true
  return hay.length >= 5 && needle.includes(hay)
}
