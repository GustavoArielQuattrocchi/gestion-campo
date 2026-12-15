import type { Timestamp } from 'firebase/firestore'
import type { OrdenModificacion } from '../../ordenesCura/utils/modificaciones'

/** Item de producto dentro de una orden de fertilización (subcolección `items`). */
export interface OrdenFertilizacionItem {
  id: string
  /** Índice 0..n-1 en el array filtrado al guardar. Órdenes viejas pueden no tenerlo. */
  orden?: number
  producto: string
  grupo: string
  ia: string
  presentacion: string
  dosis_ha: string
  superficie: string
  dosis_aplicacion: string
  obs: string
}

/** Documento principal (`/ordenesFertilizacion/{ordenId}`). */
export interface OrdenFertilizacion {
  id: string
  owner_id: string
  owner_email: string
  /** Cada guardado posterior al alta. Vacío si nadie la editó. */
  modificaciones: OrdenModificacion[]
  of: string
  fecha: Timestamp
  finca: string
  cultivo: string
  manejo: string
  tecnico: string
  responsable: string
  cuartel: string
  indicaciones: string
  created_at: Timestamp
  updated_at: Timestamp
}

export type OrdenFertilizacionCreate = Omit<
  OrdenFertilizacion,
  'id' | 'created_at' | 'updated_at' | 'modificaciones'
>

export interface OrdenFertilizacionWithItems extends OrdenFertilizacion {
  items: OrdenFertilizacionItem[]
}
