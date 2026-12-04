import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { fieldYear, rangeBounds, resolveOrdenFecha } from './dates.ts'
import { formatOrdenes, ordenHref, type OrdenVista } from './formatOrdenes.ts'
import { interpretSystemPrompt, parseInterpretJson } from './interpret.ts'
import {
  codigosCandidatos,
  fincaStoredValues,
  ordenCoincideNumero,
  parseNumeroOrden,
  productoCoincide,
} from './ordenMatch.ts'
import { ORDEN_LIST_LIMIT, ORDEN_PRODUCT_LIMIT, ORDEN_RANGE_LIMIT } from './types.ts'

const AHORA = new Date('2026-12-04T15:00:00Z')

function orden(partial: Partial<OrdenVista> & Pick<OrdenVista, 'id' | 'tipo' | 'numero'>): OrdenVista {
  return {
    finca: 'FOA',
    cuartel: '18',
    fecha: '2026-12-03',
    items: [],
    ...partial,
  }
}

describe('resolveOrdenFecha', () => {
  it('resuelve hoy, ayer, este mes y este año en Mendoza', () => {
    assert.deepEqual(resolveOrdenFecha('hoy', AHORA), { desde: '2026-12-04', hasta: '2026-12-04' })
    assert.deepEqual(resolveOrdenFecha('ayer', AHORA), { desde: '2026-12-03', hasta: '2026-12-03' })
    assert.deepEqual(resolveOrdenFecha('este_mes', AHORA), { desde: '2026-12-01', hasta: '2026-12-31' })
    assert.deepEqual(resolveOrdenFecha('este_ano', AHORA), { desde: '2026-01-01', hasta: '2026-12-31' })
    assert.equal(fieldYear(AHORA), 2026)
  })

  it('acepta un día concreto y deja null sin fecha', () => {
    assert.deepEqual(resolveOrdenFecha('2026-06-02', AHORA), { desde: '2026-06-02', hasta: '2026-06-02' })
    assert.equal(resolveOrdenFecha(null, AHORA), null)
    assert.equal(resolveOrdenFecha('la semana', AHORA), null)
  })

  it('cubre el día de campo de punta a punta en UTC−3', () => {
    const bounds = rangeBounds({ desde: '2026-12-04', hasta: '2026-12-04' })
    assert.equal(bounds.start.toISOString(), '2026-12-04T03:00:00.000Z')
    assert.equal(bounds.end.toISOString(), '2026-12-05T02:59:59.999Z')
  })
})

describe('parseInterpretJson de órdenes', () => {
  it('sigue aceptando la consulta de labores', () => {
    const outcome = parseInterpretJson(JSON.stringify({
      intent: 'consultar_tareas',
      filters: {
        fecha: 'hoy',
        finca: 'FOA',
        cuartel: '18',
        estado: 'abierto',
        responsable: null,
        tipo_tarea: 'manual',
      },
    }))
    assert.equal(outcome.kind, 'consulta')
    if (outcome.kind !== 'consulta') return
    assert.deepEqual(outcome.filters, {
      fecha: 'hoy',
      finca: 'FOA',
      cuartel: '18',
      estado: 'abierto',
      responsable: null,
      tipo_tarea: 'manual',
    })
  })

  it('no mete este mes en el filtro de labores', () => {
    const outcome = parseInterpretJson(JSON.stringify({
      intent: 'consultar_tareas',
      filters: { fecha: 'este_mes', finca: null, cuartel: null, estado: null, responsable: null, tipo_tarea: null },
    }))
    assert.equal(outcome.kind, 'invalid')
  })

  it('clasifica OC, OF y OP', () => {
    const outcome = parseInterpretJson(JSON.stringify({
      intent: 'consultar_ordenes',
      filters: { tipo: 'op', finca: 'Oasis', fecha: 'este año', numero: '12', producto: null },
    }))
    assert.equal(outcome.kind, 'ordenes')
    if (outcome.kind !== 'ordenes') return
    assert.equal(outcome.filters.tipo, 'of')
    assert.equal(outcome.filters.finca, 'Oasis')
    assert.equal(outcome.filters.fecha, 'este_ano')
    assert.equal(outcome.filters.numero, '12')
    assert.equal(outcome.filters.producto, null)
  })

  it('rechaza un tipo de orden desconocido', () => {
    const outcome = parseInterpretJson(JSON.stringify({
      intent: 'consultar_ordenes',
      filters: { tipo: 'pulverizado', finca: null, fecha: null, numero: null, producto: null },
    }))
    assert.equal(outcome.kind, 'invalid')
  })

  it('mantiene no_soportado y nombra las dos consultas en el prompt', () => {
    assert.equal(parseInterpretJson('{"intent":"no_soportado","filters":null}').kind, 'no_soportado')
    const prompt = interpretSystemPrompt()
    assert.match(prompt, /consultar_tareas/)
    assert.match(prompt, /consultar_ordenes/)
  })
})

describe('coincidencia de producto y número', () => {
  it('compara el producto sin acentos y exige un nombre usable', () => {
    assert.equal(productoCoincide('Ridomil Gold', 'ridomil'), true)
    assert.equal(productoCoincide('Óxido de cobre', 'oxido'), true)
    assert.equal(productoCoincide('Ridomil', 'Ridomil Gold MZ'), true)
    assert.equal(productoCoincide('Cobre', 'cu'), false)
    assert.equal(productoCoincide('Oro', 'Ridomil Gold'), false)
  })

  it('arma el código con la finca guardada, incluida SC2', () => {
    assert.deepEqual(fincaStoredValues('FC2'), ['FC2', 'SC2'])
    assert.deepEqual(
      codigosCandidatos({ tipo: 'oc', finca: 'FOA', year: 2026, seq: 12 }),
      ['OC-FOA-2026-0012'],
    )
    const parsed = parseNumeroOrden('OC-FOA-2026-0012')
    assert.deepEqual(parsed, { tipo: 'oc', finca: 'FOA', year: 2026, seq: 12 })
    assert.deepEqual(parseNumeroOrden('la 12'), { tipo: null, finca: null, year: null, seq: 12 })
    assert.equal(
      ordenCoincideNumero('OC-SC2-2026-0012', 'oc', 'SC2', { tipo: 'oc', finca: 'FC2', year: 2026, seq: 12 }),
      true,
    )
    assert.equal(
      ordenCoincideNumero('OC-FOA-2025-0012', 'oc', 'FOA', { tipo: 'oc', finca: 'FOA', year: 2026, seq: 12 }),
      false,
    )
  })
})

describe('formatOrdenes', () => {
  it('lista con tope y deja los links fuera del texto', () => {
    const formatted = formatOrdenes({
      mode: 'listado',
      tipo: 'oc',
      finca: 'FOA',
      conRango: false,
      truncated: true,
      ordenes: [orden({ id: 'abc123', tipo: 'oc', numero: 'OC-FOA-2026-0012' })],
    })
    assert.match(formatted.answer, /Órdenes de cura en FOA/)
    assert.match(formatted.answer, /OC-FOA-2026-0012/)
    assert.match(formatted.answer, /03\/12\/2026/)
    assert.match(formatted.answer, /cuartel 18/)
    assert.match(formatted.answer, new RegExp(`mostré las ${ORDEN_LIST_LIMIT} más recientes`))
    assert.doesNotMatch(formatted.answer, /https?:|\/ordenes-de-|\?orden=/)
    assert.deepEqual(formatted.links, [{ label: 'OC-FOA-2026-0012', href: '/ordenes-de-cura?orden=abc123' }])
  })

  it('avisa el tope del período', () => {
    const formatted = formatOrdenes({
      mode: 'listado',
      tipo: 'ambas',
      finca: 'FLP',
      conRango: true,
      truncated: true,
      ordenes: [orden({ id: 'of1', tipo: 'of', numero: 'OF-FLP-2026-0003', finca: 'FLP' })],
    })
    assert.match(formatted.answer, new RegExp(`primeras ${ORDEN_RANGE_LIMIT}`))
    assert.equal(formatted.links[0]?.href, '/ordenes-de-fertilizacion?orden=of1')
  })

  it('muestra dosis de cura y de fertilización sin URL', () => {
    const cura = formatOrdenes({
      mode: 'detalle',
      orden: orden({
        id: 'abc123',
        tipo: 'oc',
        numero: 'OC-FOA-2026-0012',
        items: [{ producto: 'Ridomil Gold', dosisHa: '2,5 L/ha', dosisSecundaria: '350 cc' }],
      }),
    })
    assert.match(cura.answer, /Ridomil Gold — 2,5 L\/ha — maquinada 350 cc/)
    assert.doesNotMatch(cura.answer, /https?:|\/ordenes-de-|\?orden=/)

    const fert = formatOrdenes({
      mode: 'detalle',
      orden: orden({
        id: 'of9',
        tipo: 'of',
        numero: 'OF-FOA-2026-0004',
        items: [{ producto: 'Nitrato', dosisHa: '10 kg/ha', dosisSecundaria: '' }],
      }),
    })
    assert.match(fert.answer, /Nitrato — 10 kg\/ha — sin dosis de aplicación/)
    assert.equal(ordenHref('of', 'of9'), '/ordenes-de-fertilizacion?orden=of9')
    assert.equal(ordenHref('oc', 'javascript:alert(1)'), null)
  })

  it('dice en qué orden se usó el producto y avisa si la lectura se cortó', () => {
    const formatted = formatOrdenes({
      mode: 'producto',
      producto: 'Ridomil',
      tipo: 'oc',
      truncated: true,
      scanTruncated: true,
      ordenes: [orden({
        id: 'abc123',
        tipo: 'oc',
        numero: 'OC-FOA-2026-0012',
        items: [{ producto: 'Ridomil Gold', dosisHa: '2,5 L/ha', dosisSecundaria: '350 cc' }],
      })],
    })
    assert.match(formatted.answer, /Ridomil en órdenes de cura/)
    assert.match(formatted.answer, /OC-FOA-2026-0012 — FOA — 03\/12\/2026 — Ridomil Gold — 2,5 L\/ha — maquinada 350 cc/)
    assert.match(formatted.answer, new RegExp(`primeras ${ORDEN_PRODUCT_LIMIT}`))
    assert.match(formatted.answer, /Puede haber coincidencias más viejas/)
    assert.doesNotMatch(formatted.answer, /https?:|\/ordenes-de-|\?orden=/)
    assert.equal(formatted.links.length, 1)
  })

  it('pide la finca cuando el listado no la trae', () => {
    const formatted = formatOrdenes({ mode: 'pedir_finca' })
    assert.match(formatted.answer, /Decime la finca/)
    assert.deepEqual(formatted.links, [])
  })
})
