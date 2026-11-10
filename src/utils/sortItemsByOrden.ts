/** Item con posición opcional (órdenes viejas pueden no tener `orden`). */
export type WithOrden = { orden?: number }

/**
 * Ordena items por el campo `orden` ascendente.
 * Los que no tienen `orden` (undefined) van al final, preservando su orden relativo.
 */
export function sortItemsByOrden<T extends WithOrden>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => (a.orden ?? Number.MAX_SAFE_INTEGER) - (b.orden ?? Number.MAX_SAFE_INTEGER),
  )
}
