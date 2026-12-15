import { claveProducto, claveUnidad } from './productoCatalogoAlias'

const MASA_EN_TEXTO = /\b(kg|kilo|kilos|kilogramo|kilogramos)\b/gi

export interface UnidadSolmixInput {
  producto: string
  presentacion: string
  dosisMaquinada?: string
}

export interface UnidadSolmixResult {
  presentacion: string
  dosisMaquinada?: string
  changed: boolean
}

/** SolMix y SolKS se cargan en litros. El número no se convierte: solo estaba mal etiquetado. */
export function esSolmixOSolks(producto: string): boolean {
  const clave = claveProducto(producto)
  return clave.startsWith('solmix') || clave.startsWith('solks') || clave.startsWith('sol ks')
}

export function corregirUnidadSolmix(input: UnidadSolmixInput): UnidadSolmixResult {
  const presentacion = input.presentacion.trim()
  const dosisMaquinada = input.dosisMaquinada
  if (!esSolmixOSolks(input.producto) || claveUnidad(presentacion) !== 'kg') {
    return { presentacion, dosisMaquinada, changed: false }
  }
  const dosisCorregida = dosisMaquinada?.replace(MASA_EN_TEXTO, 'L')
  return {
    presentacion: 'L',
    dosisMaquinada: dosisCorregida,
    changed: true,
  }
}
