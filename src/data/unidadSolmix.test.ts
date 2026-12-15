import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { catalogoDesdeArchivo } from './agroQuimicos.ts'
import { canonicalizarProducto } from './productoCatalogoAlias.ts'
import { corregirUnidadSolmix } from './unidadSolmix.ts'

describe('unidad de SolMix y SolKS', () => {
  it('precarga litros en el catálogo', () => {
    const catalogo = catalogoDesdeArchivo()
    assert.equal(catalogo.find(p => p.nombre.startsWith('SolMix'))?.presentacion, 'L')
    assert.equal(catalogo.find(p => p.nombre.startsWith('SolKS'))?.presentacion, 'L')
  })

  it('cambia kg a L sin tocar la cantidad', () => {
    const solmix = corregirUnidadSolmix({
      producto: 'SolMix (NPK 28-0-0-5,2S)',
      presentacion: 'kg',
      dosisMaquinada: '12.5 kg',
    })
    assert.equal(solmix.presentacion, 'L')
    assert.equal(solmix.dosisMaquinada, '12.5 L')
    assert.equal(solmix.changed, true)

    const solks = corregirUnidadSolmix({
      producto: 'solks',
      presentacion: 'KG',
      dosisMaquinada: '3 kilogramos',
    })
    assert.equal(solks.presentacion, 'L')
    assert.equal(solks.dosisMaquinada, '3 L')
  })

  it('deja igual un producto que no es SolMix ni una unidad que ya es litros', () => {
    const nordox = corregirUnidadSolmix({
      producto: 'Nordox 75 (WP)',
      presentacion: 'kg',
      dosisMaquinada: '4.0 kg',
    })
    assert.equal(nordox.changed, false)
    assert.equal(nordox.presentacion, 'kg')

    const yaLitros = corregirUnidadSolmix({
      producto: 'SolKS (NPK 0-0-25-17S)',
      presentacion: 'L',
      dosisMaquinada: '2.0 L',
    })
    assert.equal(yaLitros.changed, false)
    assert.equal(yaLitros.dosisMaquinada, '2.0 L')
  })

  it('al reabrir una orden guardada en kg no convierte la dosis, solo la etiqueta', () => {
    const catalogo = catalogoDesdeArchivo()
    const canon = canonicalizarProducto(
      {
        nombre: 'SolMix (NPK 28-0-0-5,2S)',
        presentacion: 'kg',
        dosisHa: 12.5,
        dosisMaquinada: '12.5 kg',
      },
      catalogo,
    )
    const fixed = corregirUnidadSolmix({
      producto: canon.nombre,
      presentacion: canon.presentacion,
      dosisMaquinada: canon.dosisMaquinada,
    })
    assert.equal(canon.factor, 1)
    assert.equal(canon.dosisHa, 12.5)
    assert.equal(fixed.presentacion, 'L')
    assert.equal(fixed.dosisMaquinada, '12.5 L')
  })
})
