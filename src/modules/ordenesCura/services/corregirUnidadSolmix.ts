import { collection, getDocs, writeBatch, type DocumentData } from 'firebase/firestore'
import { corregirUnidadSolmix } from '../../../data/unidadSolmix'
import { db } from '../../../firebase'

const COLECCIONES = ['ordenesCura', 'ordenesFertilizacion'] as const

let pendiente: Promise<number> | null = null

/**
 * Pasa a litros los ítems ya guardados de SolMix y SolKS que quedaron en kg.
 * No anota una modificación: es una corrección de unidad, no un cambio de receta.
 * Corre una sola vez por sesión.
 */
export function corregirUnidadesSolmixGuardadas(): Promise<number> {
  if (!pendiente) {
    pendiente = ejecutar().catch(err => {
      pendiente = null
      throw err
    })
  }
  return pendiente
}

async function ejecutar(): Promise<number> {
  let changed = 0
  for (const nombre of COLECCIONES) {
    changed += await corregirColeccion(nombre)
  }
  return changed
}

async function corregirColeccion(nombre: (typeof COLECCIONES)[number]): Promise<number> {
  const padres = await getDocs(collection(db, nombre))
  let batch = writeBatch(db)
  let ops = 0
  let changed = 0

  const commit = async () => {
    if (ops === 0) return
    await batch.commit()
    batch = writeBatch(db)
    ops = 0
  }

  for (const padre of padres.docs) {
    const items = await getDocs(collection(db, nombre, padre.id, 'items'))
    for (const item of items.docs) {
      const data = item.data()
      const producto = typeof data.producto === 'string' ? data.producto : ''
      const presentacion = typeof data.presentacion === 'string' ? data.presentacion : ''
      const dosis = typeof data.dosis_maquinada === 'string' ? data.dosis_maquinada : undefined
      const fixed = corregirUnidadSolmix({ producto, presentacion, dosisMaquinada: dosis })
      if (!fixed.changed) continue
      const patch: DocumentData = { presentacion: fixed.presentacion }
      if (dosis !== undefined && fixed.dosisMaquinada !== dosis) {
        patch.dosis_maquinada = fixed.dosisMaquinada ?? dosis
      }
      batch.update(item.ref, patch)
      ops += 1
      changed += 1
      if (ops >= 400) await commit()
    }
  }
  await commit()
  return changed
}
