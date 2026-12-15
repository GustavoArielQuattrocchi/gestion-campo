import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Timestamp } from 'firebase/firestore'
import { formatModificacion, mapModificaciones } from './modificaciones.ts'

function fecha(iso: string): Timestamp {
  const date = new Date(iso)
  return { toDate: () => date, toMillis: () => date.getTime() } as Timestamp
}

describe('historial de modificaciones', () => {
  it('ignora entradas vacías o sin fecha y ordena de la más vieja a la más nueva', () => {
    const vieja = fecha('2026-12-01T12:00:00')
    const nueva = fecha('2026-12-10T15:30:00')
    const mods = mapModificaciones([
      { email: '  ferrer@salentein.com  ', at: nueva },
      { email: '', at: vieja },
      { email: 'mateu@salentein.com' },
      null,
      'texto',
      { email: 'mateu@salentein.com', at: vieja },
    ])
    assert.deepEqual(
      mods.map(mod => mod.email),
      ['mateu@salentein.com', 'ferrer@salentein.com'],
    )
    assert.equal(mods[0]?.at.toMillis(), vieja.toMillis())
    assert.equal(mods[1]?.at.toMillis(), nueva.toMillis())
  })

  it('devuelve una lista vacía si la orden nunca se editó', () => {
    assert.deepEqual(mapModificaciones(undefined), [])
    assert.deepEqual(mapModificaciones([]), [])
  })

  it('muestra el usuario y la fecha', () => {
    const cuando = new Date('2026-12-15T13:05:00')
    const texto = formatModificacion({
      email: 'ferrer@salentein.com',
      at: fecha('2026-12-15T13:05:00'),
    })
    const esperado = cuando.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
    assert.equal(texto, `ferrer · ${esperado}`)
  })
})
