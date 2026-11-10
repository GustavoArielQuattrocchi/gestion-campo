import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sortItemsByOrden } from './sortItemsByOrden.ts'

describe('sortItemsByOrden', () => {
  it('ordena por orden 2,0,1 → 0,1,2', () => {
    const items = [
      { id: 'c', orden: 2 },
      { id: 'a', orden: 0 },
      { id: 'b', orden: 1 },
    ]
    assert.deepEqual(
      sortItemsByOrden(items).map(i => i.id),
      ['a', 'b', 'c'],
    )
  })

  it('items sin orden van al final', () => {
    const items = [
      { id: 'sin', orden: undefined },
      { id: 'con', orden: 0 },
    ]
    assert.deepEqual(
      sortItemsByOrden(items).map(i => i.id),
      ['con', 'sin'],
    )
  })

  it('mezcla: con orden primero, sin orden después', () => {
    const items = [
      { id: 'z' },
      { id: 'b', orden: 1 },
      { id: 'y' },
      { id: 'a', orden: 0 },
    ]
    assert.deepEqual(
      sortItemsByOrden(items).map(i => i.id),
      ['a', 'b', 'z', 'y'],
    )
  })
})
