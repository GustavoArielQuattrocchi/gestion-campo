import { Timestamp, type DocumentData, type Firestore, type Query } from 'firebase-admin/firestore'
import { fieldYear, formatDayKey, rangeBounds, type DayRange } from './dates'
import {
  type OrdenConsultaVista,
  type OrdenItemVista,
  type OrdenVista,
} from './formatOrdenes'
import { type ResolvedOrdenFilters } from './ordenFilters'
import {
  codigosCandidatos,
  fincaStoredValues,
  ordenCoincideNumero,
  parseNumeroOrden,
  productoCoincide,
  type NumeroConsulta,
} from './ordenMatch'
import { norm } from './text'
import {
  ORDEN_LIST_LIMIT,
  ORDEN_PRODUCT_LIMIT,
  ORDEN_RANGE_LIMIT,
  ORDEN_SCAN_LIMIT,
  type OrdenTipoFiltro,
} from './types'

type OrdenTipoDoc = 'oc' | 'of'

interface OrdenDoc {
  id: string
  tipo: OrdenTipoDoc
  numero: string
  finca: string
  cuartel: string
  fecha: string | null
}

const COLECCION: Record<OrdenTipoDoc, string> = {
  oc: 'ordenesCura',
  of: 'ordenesFertilizacion',
}

const CAMPO_NUMERO: Record<OrdenTipoDoc, string> = {
  oc: 'oc',
  of: 'of',
}

function tiposDe(tipo: OrdenTipoFiltro): OrdenTipoDoc[] {
  if (tipo === 'oc') return ['oc']
  if (tipo === 'of') return ['of']
  return ['oc', 'of']
}

function readString(data: DocumentData, key: string): string {
  const value = data[key]
  return typeof value === 'string' ? value.trim() : ''
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (
    value
    && typeof value === 'object'
    && 'toDate' in value
    && typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    const date = (value as { toDate: () => Date }).toDate()
    if (date instanceof Date && !Number.isNaN(date.getTime())) return date
  }
  return null
}

function dentroDeRango(fecha: string | null, rango: DayRange | null): boolean {
  if (!rango) return true
  if (!fecha) return false
  return fecha >= rango.desde && fecha <= rango.hasta
}

function mapOrden(tipo: OrdenTipoDoc, id: string, data: DocumentData): OrdenDoc {
  const fechaDate = toDate(data.fecha)
  return {
    id,
    tipo,
    numero: readString(data, CAMPO_NUMERO[tipo]),
    finca: readString(data, 'finca'),
    cuartel: readString(data, 'cuartel'),
    fecha: fechaDate ? formatDayKey(fechaDate) : null,
  }
}

function toVista(doc: OrdenDoc, items: OrdenItemVista[]): OrdenVista {
  return {
    id: doc.id,
    tipo: doc.tipo,
    numero: doc.numero,
    finca: doc.finca,
    cuartel: doc.cuartel,
    fecha: doc.fecha ?? '',
    items,
  }
}

function porFechaDesc(a: OrdenDoc, b: OrdenDoc): number {
  return (b.fecha ?? '').localeCompare(a.fecha ?? '') || a.numero.localeCompare(b.numero, 'es')
}

function dedupe(docs: OrdenDoc[]): OrdenDoc[] {
  const seen = new Set<string>()
  const out: OrdenDoc[] = []
  for (const doc of docs) {
    const key = `${doc.tipo}:${doc.id}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(doc)
  }
  return out
}

function parentQuery(
  db: Firestore,
  tipo: OrdenTipoDoc,
  finca: string | null,
  rango: DayRange | null,
  limit: number,
): Query {
  let q: Query = db.collection(COLECCION[tipo])
  if (finca) {
    const values = fincaStoredValues(finca)
    q = values.length === 1 ? q.where('finca', '==', values[0]) : q.where('finca', 'in', values)
  }
  if (rango) {
    const bounds = rangeBounds(rango)
    q = q.where('fecha', '>=', Timestamp.fromDate(bounds.start)).where('fecha', '<=', Timestamp.fromDate(bounds.end))
  }
  return q.orderBy('fecha', 'desc').limit(limit)
}

async function loadParents(
  db: Firestore,
  tipo: OrdenTipoDoc,
  finca: string | null,
  rango: DayRange | null,
  limit: number,
): Promise<{ docs: OrdenDoc[]; truncated: boolean }> {
  const snap = await parentQuery(db, tipo, finca, rango, limit + 1).get()
  const truncated = snap.size > limit
  const docs = snap.docs
    .slice(0, limit)
    .map(doc => mapOrden(tipo, doc.id, doc.data()))
    .filter(doc => dentroDeRango(doc.fecha, rango))
  return { docs, truncated }
}

async function loadByCodes(db: Firestore, tipos: OrdenTipoDoc[], codes: string[]): Promise<OrdenDoc[]> {
  const found: OrdenDoc[] = []
  for (const tipo of tipos) {
    const prefix = tipo === 'oc' ? 'OC-' : 'OF-'
    const mine = codes.filter(code => code.startsWith(prefix))
    if (mine.length === 0) continue
    const col = db.collection(COLECCION[tipo])
    const field = CAMPO_NUMERO[tipo]
    for (let index = 0; index < mine.length; index += 10) {
      const chunk = mine.slice(index, index + 10)
      const snap = chunk.length === 1
        ? await col.where(field, '==', chunk[0]).limit(5).get()
        : await col.where(field, 'in', chunk).limit(20).get()
      for (const doc of snap.docs) found.push(mapOrden(tipo, doc.id, doc.data()))
    }
  }
  return dedupe(found)
}

async function mapPool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let index = 0; index < items.length; index += size) {
    const chunk = items.slice(index, index + size)
    out.push(...await Promise.all(chunk.map(fn)))
  }
  return out
}

async function withItems(db: Firestore, doc: OrdenDoc): Promise<OrdenVista> {
  const snap = await db.collection(COLECCION[doc.tipo]).doc(doc.id).collection('items').get()
  const items = snap.docs
    .map(item => {
      const data = item.data()
      const orden = typeof data.orden === 'number' && Number.isFinite(data.orden) ? data.orden : 0
      return {
        orden,
        producto: readString(data, 'producto'),
        dosisHa: readString(data, 'dosis_ha'),
        dosisSecundaria: readString(data, doc.tipo === 'oc' ? 'dosis_maquinada' : 'dosis_aplicacion'),
      }
    })
    .filter(item => item.producto)
    .sort((a, b) => a.orden - b.orden)
    .map(({ producto, dosisHa, dosisSecundaria }) => ({ producto, dosisHa, dosisSecundaria }))
  return toVista(doc, items)
}

function textoIgual(codigo: string, texto: string): boolean {
  const needle = norm(texto).replace(/\s+/g, '')
  if (needle.length < 4) return false
  return norm(codigo).replace(/\s+/g, '') === needle
}

async function buscarNumero(
  db: Firestore,
  filters: ResolvedOrdenFilters,
  now: Date,
): Promise<OrdenConsultaVista> {
  const texto = filters.numero ?? ''
  const parsed = parseNumeroOrden(texto)
  if (!parsed) return { mode: 'no_encontrada' }

  const tipoConsulta = parsed.tipo ?? (filters.tipo === 'ambas' ? null : filters.tipo)
  const finca = parsed.finca ?? filters.finca
  const tipos = tipoConsulta ? [tipoConsulta] : tiposDe('ambas')
  const years = parsed.year != null ? [parsed.year] : [fieldYear(now), fieldYear(now) - 1]

  for (const year of years) {
    const consulta: NumeroConsulta = {
      tipo: tipoConsulta,
      finca,
      year,
      seq: parsed.seq,
    }
    let found = parsed.seq != null ? await loadByCodes(db, tipos, codigosCandidatos(consulta)) : []
    found = found.filter(doc => dentroDeRango(doc.fecha, filters.rango))
    if (found.length === 0) {
      const parts = await Promise.all(tipos.map(tipo => loadParents(db, tipo, finca, filters.rango, ORDEN_SCAN_LIMIT)))
      found = dedupe(parts.flatMap(part => part.docs)).filter(doc => (
        parsed.seq != null
          ? ordenCoincideNumero(doc.numero, doc.tipo, doc.finca, consulta)
          : textoIgual(doc.numero, texto)
      ))
    }
    if (found.length === 0) {
      if (parsed.year != null) break
      continue
    }
    found.sort(porFechaDesc)
    if (found.length > 1) {
      return {
        mode: 'varias',
        ordenes: found.slice(0, ORDEN_LIST_LIMIT).map(doc => toVista(doc, [])),
        truncated: found.length > ORDEN_LIST_LIMIT,
      }
    }
    return { mode: 'detalle', orden: await withItems(db, found[0]) }
  }

  return { mode: 'no_encontrada' }
}

async function buscarProducto(
  db: Firestore,
  filters: ResolvedOrdenFilters,
): Promise<OrdenConsultaVista> {
  const producto = filters.producto ?? ''
  if (norm(producto).length < 3) return { mode: 'producto_corto' }

  const tipos = tiposDe(filters.tipo)
  const limite = filters.rango ? ORDEN_RANGE_LIMIT : ORDEN_SCAN_LIMIT
  const parts = await Promise.all(tipos.map(tipo => loadParents(db, tipo, filters.finca, filters.rango, limite)))
  const scanTruncated = parts.some(part => part.truncated)
  const candidates = dedupe(parts.flatMap(part => part.docs)).sort(porFechaDesc)
  const detailed = await mapPool(candidates, 20, doc => withItems(db, doc))
  const matched = detailed
    .map(orden => ({
      ...orden,
      items: orden.items.filter(item => productoCoincide(item.producto, producto)),
    }))
    .filter(orden => orden.items.length > 0)

  if (matched.length === 0) {
    return {
      mode: 'producto',
      producto,
      tipo: filters.tipo,
      ordenes: [],
      truncated: false,
      scanTruncated,
    }
  }

  return {
    mode: 'producto',
    producto,
    tipo: filters.tipo,
    ordenes: matched.slice(0, ORDEN_PRODUCT_LIMIT),
    truncated: matched.length > ORDEN_PRODUCT_LIMIT,
    scanTruncated,
  }
}

async function listar(
  db: Firestore,
  filters: ResolvedOrdenFilters,
): Promise<OrdenConsultaVista> {
  if (!filters.finca) return { mode: 'pedir_finca' }
  const tipos = tiposDe(filters.tipo)
  const limite = filters.rango ? ORDEN_RANGE_LIMIT : ORDEN_LIST_LIMIT
  const parts = await Promise.all(tipos.map(tipo => loadParents(db, tipo, filters.finca, filters.rango, limite)))
  const merged = dedupe(parts.flatMap(part => part.docs)).sort(porFechaDesc)
  const truncated = parts.some(part => part.truncated) || merged.length > limite
  const ordenes = merged.slice(0, limite).map(doc => toVista(doc, []))
  if (ordenes.length === 0) return { mode: 'vacio' }
  return {
    mode: 'listado',
    tipo: filters.tipo,
    finca: filters.finca,
    ordenes,
    truncated,
    conRango: filters.rango != null,
  }
}

export async function queryOrdenes(
  db: Firestore,
  filters: ResolvedOrdenFilters,
  now = new Date(),
): Promise<OrdenConsultaVista> {
  if (filters.numero) return buscarNumero(db, filters, now)
  if (filters.producto) return buscarProducto(db, filters)
  return listar(db, filters)
}
