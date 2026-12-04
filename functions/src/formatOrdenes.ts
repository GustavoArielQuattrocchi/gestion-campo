import {
  ORDEN_LIST_LIMIT,
  ORDEN_PRODUCT_LIMIT,
  ORDEN_RANGE_LIMIT,
  type OrdenTipoFiltro,
} from './types'

export interface OrdenLink {
  label: string
  href: string
}

export interface OrdenItemVista {
  producto: string
  dosisHa: string
  dosisSecundaria: string
}

export interface OrdenVista {
  id: string
  tipo: 'oc' | 'of'
  numero: string
  finca: string
  cuartel: string
  fecha: string
  items: OrdenItemVista[]
}

export type OrdenConsultaVista =
  | { mode: 'pedir_finca' }
  | { mode: 'vacio' }
  | { mode: 'no_encontrada' }
  | { mode: 'producto_corto' }
  | {
      mode: 'listado'
      tipo: OrdenTipoFiltro
      finca: string
      ordenes: OrdenVista[]
      truncated: boolean
      conRango: boolean
    }
  | { mode: 'detalle'; orden: OrdenVista }
  | { mode: 'varias'; ordenes: OrdenVista[]; truncated: boolean }
  | {
      mode: 'producto'
      producto: string
      tipo: OrdenTipoFiltro
      ordenes: OrdenVista[]
      truncated: boolean
      scanTruncated: boolean
    }

const PEDIR_FINCA = 'Decime la finca para buscar las órdenes. Puedo usar FOA, FLP, FSP, FET, FC2 o FC3.'
const VACIO = 'No encuentro órdenes que coincidan con esa consulta.'
const NO_ENCONTRADA = 'No encuentro esa orden.'
const PRODUCTO_CORTO = 'Necesito un nombre de producto más claro para buscarlo en las órdenes.'

export function ordenHref(tipo: 'oc' | 'of', id: string): string | null {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) return null
  const path = tipo === 'oc' ? '/ordenes-de-cura' : '/ordenes-de-fertilizacion'
  return `${path}?orden=${id}`
}

function formatHumanDate(iso: string): string {
  const [year, month, day] = iso.split('-')
  if (!year || !month || !day) return iso
  return `${day}/${month}/${year}`
}

function linksDe(ordenes: OrdenVista[]): OrdenLink[] {
  const links: OrdenLink[] = []
  const seen = new Set<string>()
  for (const orden of ordenes) {
    const href = ordenHref(orden.tipo, orden.id)
    if (!href || seen.has(href)) continue
    seen.add(href)
    links.push({ label: orden.numero || 'Orden', href })
  }
  return links
}

function tituloLista(tipo: OrdenTipoFiltro, finca: string): string {
  if (tipo === 'oc') return `Órdenes de cura en ${finca}`
  if (tipo === 'of') return `Órdenes de fertilización en ${finca}`
  return `Órdenes en ${finca}`
}

function tituloProducto(producto: string, tipo: OrdenTipoFiltro): string {
  if (tipo === 'oc') return `${producto} en órdenes de cura`
  if (tipo === 'of') return `${producto} en órdenes de fertilización`
  return `${producto} en órdenes de cura y de fertilización`
}

function bulletOrden(orden: OrdenVista): string {
  const cuartel = orden.cuartel.trim() ? `cuartel ${orden.cuartel.trim()}` : 'sin cuartel'
  const fecha = orden.fecha ? formatHumanDate(orden.fecha) : 'sin fecha'
  return `• ${orden.numero || 'Sin número'} — ${orden.finca || 'Sin finca'} — ${fecha} — ${cuartel}`
}

function dosisLinea(tipo: 'oc' | 'of', item: OrdenItemVista): { ha: string; extra: string } {
  const ha = item.dosisHa.trim() || 'sin dosis/ha'
  const secundaria = item.dosisSecundaria.trim()
  const extra = secundaria
    ? `${tipo === 'oc' ? 'maquinada' : 'aplicación'} ${secundaria}`
    : (tipo === 'oc' ? 'sin dosis maquinada' : 'sin dosis de aplicación')
  return { ha, extra }
}

function bulletProducto(tipo: 'oc' | 'of', item: OrdenItemVista): string {
  const dosis = dosisLinea(tipo, item)
  return `• ${item.producto} — ${dosis.ha} — ${dosis.extra}`
}

function bulletUso(orden: OrdenVista, item: OrdenItemVista): string {
  const fecha = orden.fecha ? formatHumanDate(orden.fecha) : 'sin fecha'
  const dosis = dosisLinea(orden.tipo, item)
  return `• ${orden.numero || 'Sin número'} — ${orden.finca || 'Sin finca'} — ${fecha} — ${item.producto} — ${dosis.ha} — ${dosis.extra}`
}

function tituloDetalle(orden: OrdenVista): string {
  const fecha = orden.fecha ? formatHumanDate(orden.fecha) : 'sin fecha'
  const cuartel = orden.cuartel.trim() ? `cuartel ${orden.cuartel.trim()}` : 'sin cuartel'
  return `${orden.numero || 'Sin número'} — ${orden.finca || 'Sin finca'} — ${fecha} — ${cuartel}`
}

/** Texto para leer en voz y links internos. El texto no incluye URLs. */
export function formatOrdenes(vista: OrdenConsultaVista): { answer: string; links: OrdenLink[] } {
  if (vista.mode === 'pedir_finca') return { answer: PEDIR_FINCA, links: [] }
  if (vista.mode === 'vacio') return { answer: VACIO, links: [] }
  if (vista.mode === 'no_encontrada') return { answer: NO_ENCONTRADA, links: [] }
  if (vista.mode === 'producto_corto') return { answer: PRODUCTO_CORTO, links: [] }

  if (vista.mode === 'listado') {
    if (vista.ordenes.length === 0) return { answer: VACIO, links: [] }
    const lines = [tituloLista(vista.tipo, vista.finca), ...vista.ordenes.map(bulletOrden)]
    if (vista.truncated) {
      lines.push(vista.conRango
        ? `Hay más órdenes en ese período; mostré las primeras ${ORDEN_RANGE_LIMIT}.`
        : `Hay más resultados; mostré las ${ORDEN_LIST_LIMIT} más recientes.`)
    }
    return { answer: lines.join('\n'), links: linksDe(vista.ordenes) }
  }

  if (vista.mode === 'detalle') {
    const lines = [tituloDetalle(vista.orden)]
    if (vista.orden.items.length === 0) lines.push('Esta orden no tiene productos cargados.')
    else lines.push(...vista.orden.items.map(item => bulletProducto(vista.orden.tipo, item)))
    return { answer: lines.join('\n'), links: linksDe([vista.orden]) }
  }

  if (vista.mode === 'varias') {
    const lines = ['Encontré varias órdenes con ese número.', ...vista.ordenes.map(bulletOrden)]
    if (vista.truncated) lines.push(`Hay más resultados; mostré las ${ORDEN_LIST_LIMIT} más recientes.`)
    return { answer: lines.join('\n'), links: linksDe(vista.ordenes) }
  }

  if (vista.ordenes.length === 0) {
    const lines = [`No encuentro ${vista.producto} en las órdenes consultadas.`]
    if (vista.scanTruncated) lines.push('Revisé las órdenes más recientes. Puede haber coincidencias más viejas.')
    return { answer: lines.join('\n'), links: [] }
  }

  const lines = [tituloProducto(vista.producto, vista.tipo)]
  for (const orden of vista.ordenes) {
    const items = orden.items.length > 0 ? orden.items : [{ producto: vista.producto, dosisHa: '', dosisSecundaria: '' }]
    for (const item of items) lines.push(bulletUso(orden, item))
  }
  if (vista.truncated) lines.push(`Hay más coincidencias; mostré las primeras ${ORDEN_PRODUCT_LIMIT}.`)
  if (vista.scanTruncated) lines.push('Revisé las órdenes más recientes. Puede haber coincidencias más viejas.')
  return { answer: lines.join('\n'), links: linksDe(vista.ordenes) }
}
