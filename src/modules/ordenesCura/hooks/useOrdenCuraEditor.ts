import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Timestamp } from 'firebase/firestore'
import { useAuth } from '../../../providers/AuthProvider'
import {
  createOrden,
  deleteOrden,
  getOrdenById,
  getOrdenes,
  updateOrdenConItems,
} from '../services/ordenesCuraService'
import {
  createProductoExtra,
  deleteProducto,
  ensureExtrasEnCatalogo,
  getCatalogo,
  type ProductoCatalogo,
  type ProductoCatalogoAlta,
} from '../services/catalogoService'
import { findProductoCatalogo, catalogoDesdeArchivo } from '../../../data/agroQuimicos'
import { canonicalizarProducto, formatDosisHaCanon } from '../../../data/productoCatalogoAlias'
import { corregirUnidadSolmix, esSolmixOSolks } from '../../../data/unidadSolmix'
import type { OrdenCura, OrdenCuraCreate, OrderItem } from '../types'
import type { OrdenModificacion } from '../utils/modificaciones'
import { corregirUnidadesSolmixGuardadas } from '../services/corregirUnidadSolmix'
import { generateOrdenNumber } from '../utils/ocNumber'
import { computeDosisMaquinada, computeFactor, parseLeadingNumber } from '../utils/factor'
import { createOrdenPdfBlob, downloadPdfBlob, exportOrdenCsv, ordenGuardadaToExport, type ItemExport, type OrdenExport } from '../utils/export'

export interface OrdenFormState {
  id: string | null
  oc: string
  fecha: string
  finca: string
  cultivo: string
  manejo: string
  tecnico: string
  tractorista: string
  tractor: string
  maquinaria: string
  vol_maquinaria: string
  vol_aplicacion: string
  cuartel: string
  indicaciones: string
  modificaciones: OrdenModificacion[]
}

export interface ItemRow {
  localId: string
  producto: string
  categoria: string
  ia: string
  presentacion: string
  dosis_ha: string
  dosis_maquinada: string
  obs: string
}

export type ItemField = Exclude<keyof ItemRow, 'localId'>

type Banner = { type: 'success' | 'error'; text: string } | null

function todayInput(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${mm}-${dd}`
}

function tsToInput(ts: Timestamp): string {
  const d = ts.toDate()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

function inputToTs(value: string): Timestamp {
  if (!value) return Timestamp.now()
  const d = new Date(`${value}T00:00:00`)
  return Number.isNaN(d.getTime()) ? Timestamp.now() : Timestamp.fromDate(d)
}

function newLocalId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `row-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function emptyRow(): ItemRow {
  return {
    localId: newLocalId(),
    producto: '',
    categoria: '',
    ia: '',
    presentacion: '',
    dosis_ha: '',
    dosis_maquinada: '',
    obs: '',
  }
}

function emptyForm(): OrdenFormState {
  return {
    id: null,
    oc: '',
    fecha: todayInput(),
    finca: '',
    cultivo: '',
    manejo: '',
    tecnico: '',
    tractorista: '',
    tractor: '',
    maquinaria: '',
    vol_maquinaria: '',
    vol_aplicacion: '',
    cuartel: '',
    indicaciones: '',
    modificaciones: [],
  }
}

export function useOrdenCuraEditor() {
  const { user, ready } = useAuth()
  const userId = user?.uid ?? ''

  const [form, setForm] = useState<OrdenFormState>(emptyForm)
  const [items, setItems] = useState<ItemRow[]>(() => [emptyRow()])
  const [ordenes, setOrdenes] = useState<OrdenCura[]>([])
  const [catalogo, setCatalogo] = useState<ProductoCatalogo[]>(() => catalogoDesdeArchivo())
  const [listadoOpen, setListadoOpen] = useState(false)
  const [catalogoOpen, setCatalogoOpen] = useState(false)
  const [pdfPreview, setPdfPreview] = useState<{ url: string; oc: string; blob: Blob } | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [readOnly, setReadOnly] = useState(false)
  const [busyPdfId, setBusyPdfId] = useState<string | null>(null)
  const [banner, setBanner] = useState<Banner>(null)

  const codigosNumero = useMemo(
    () => ordenes.map(orden => ({ codigo: orden.oc, finca: orden.finca })),
    [ordenes],
  )

  const factor = useMemo(
    () => computeFactor(Number(form.vol_maquinaria), Number(form.vol_aplicacion)),
    [form.vol_maquinaria, form.vol_aplicacion],
  )

  const refreshOrdenes = useCallback(async () => {
    if (!userId) return [] as OrdenCura[]
    const data = await getOrdenes()
    setOrdenes(data)
    return data
  }, [userId])

  const refreshCatalogo = useCallback(async () => {
    const data = await getCatalogo()
    setCatalogo(data)
    return data
  }, [])

  useEffect(() => {
    if (!ready || !userId) return
    refreshOrdenes().catch(err => {
      console.error('[OrdenesCura] No se pudieron cargar las órdenes:', err)
      setBanner({
        type: 'error',
        text: 'No se pudieron cargar las órdenes. Verificá la conexión y que las reglas de Firestore estén desplegadas.',
      })
    })
    refreshCatalogo().catch(err => {
      console.error('[OrdenesCura] No se pudo cargar el catálogo:', err)
      setBanner({
        type: 'error',
        text: 'No se pudo cargar el catálogo de productos. Verificá las reglas de Firestore.',
      })
    })
    corregirUnidadesSolmixGuardadas()
      .then(changed => {
        if (changed > 0) return refreshOrdenes()
      })
      .catch(err => {
        console.error('[OrdenesCura] No se pudo corregir la unidad de SolMix/SolKS:', err)
      })
  }, [ready, userId, refreshOrdenes, refreshCatalogo])

  const setField = useCallback(
    (field: keyof Omit<OrdenFormState, 'id' | 'modificaciones'>, value: string) => {
      setForm(prev => {
        const next = { ...prev, [field]: value }
        if (field === 'finca' && !prev.id) {
          next.oc = value.trim() ? generateOrdenNumber(codigosNumero, value.trim(), 'OC') : ''
        }
        if (field === 'vol_maquinaria' || field === 'vol_aplicacion') {
          const nextFactor = computeFactor(Number(next.vol_maquinaria), Number(next.vol_aplicacion))
          setItems(rows =>
            rows.map(row => ({
              ...row,
              dosis_maquinada: computeDosisMaquinada(row.dosis_ha, nextFactor, row.presentacion),
            })),
          )
        }
        return next
      })
    },
    [codigosNumero],
  )

  const updateItem = useCallback(
    (localId: string, field: ItemField, value: string) => {
      setItems(prev =>
        prev.map(row => {
          if (row.localId !== localId) return row
          const next = { ...row, [field]: value }
          if (field === 'producto') {
            const match = findProductoCatalogo(catalogo, value)
            if (match) {
              const canon = canonicalizarProducto(
                {
                  nombre: value,
                  presentacion: next.presentacion,
                  ia: next.ia,
                  dosisHa: parseLeadingNumber(next.dosis_ha),
                  dosisMaquinada: next.dosis_maquinada,
                },
                catalogo,
              )
              next.producto = match.nombre
              next.ia = match.ia
              next.categoria = match.categoria
              next.presentacion = esSolmixOSolks(match.nombre) ? 'L' : canon.presentacion
              next.dosis_ha = formatDosisHaCanon(next.dosis_ha, canon)
              if (match.dosis_ha && !next.dosis_ha.trim()) next.dosis_ha = match.dosis_ha
              if (canon.dosisMaquinada) next.dosis_maquinada = canon.dosisMaquinada
            } else if (!value.trim()) {
              next.categoria = ''
            }
          }
          if (field === 'dosis_ha' || field === 'presentacion' || field === 'producto') {
            next.dosis_maquinada = computeDosisMaquinada(next.dosis_ha, factor, next.presentacion)
          }
          return next
        }),
      )
    },
    [factor, catalogo],
  )

  const addItem = useCallback(() => {
    setItems(prev => [...prev, emptyRow()])
  }, [])

  const removeItem = useCallback((localId: string) => {
    setItems(prev => {
      const next = prev.filter(row => row.localId !== localId)
      return next.length > 0 ? next : [emptyRow()]
    })
  }, [])

  const clearItems = useCallback(() => {
    setItems([emptyRow()])
  }, [])

  const nueva = useCallback(() => {
    setReadOnly(false)
    setForm(emptyForm())
    setItems([emptyRow()])
    setBanner(null)
  }, [])

  // Recalcula el N° OC cuando cargan las órdenes y ya hay finca elegida (orden nueva).
  useEffect(() => {
    setForm(prev => {
      if (prev.id || !prev.finca.trim()) return prev
      const nextOc = generateOrdenNumber(codigosNumero, prev.finca, 'OC')
      return prev.oc === nextOc ? prev : { ...prev, oc: nextOc }
    })
  }, [codigosNumero])

  const buildExport = useCallback((): { orden: OrdenExport; items: ItemExport[] } => {
    const orden: OrdenExport = {
      oc: form.oc,
      fecha: form.fecha,
      finca: form.finca,
      cultivo: form.cultivo,
      manejo: form.manejo,
      tecnico: form.tecnico,
      tractorista: form.tractorista,
      tractor: form.tractor,
      maquinaria: form.maquinaria,
      volMaquinaria: form.vol_maquinaria,
      volAplicacion: form.vol_aplicacion,
      cuartel: form.cuartel,
      indicaciones: form.indicaciones,
    }
    const exportItems: ItemExport[] = items
      .filter(row => row.producto.trim() || row.ia.trim())
      .map(row => ({
        producto: row.producto,
        ia: row.ia,
        presentacion: row.presentacion,
        dosis_ha: row.dosis_ha,
        dosis_maquinada: row.dosis_maquinada,
        obs: row.obs,
      }))
    return { orden, items: exportItems }
  }, [form, items])

  const guardar = useCallback(async () => {
    if (readOnly || savingRef.current) return
    if (!userId) {
      setBanner({ type: 'error', text: 'No hay sesión activa de Firebase.' })
      return
    }
    if (!form.finca) {
      setBanner({ type: 'error', text: 'Seleccioná una finca antes de guardar.' })
      return
    }

    savingRef.current = true
    setSaving(true)
    try {
      const data: OrdenCuraCreate = {
        owner_id: userId,
        owner_email: user?.email ?? '',
        oc: form.oc,
        fecha: inputToTs(form.fecha),
        finca: form.finca,
        cultivo: form.cultivo,
        manejo: form.manejo,
        tecnico: form.tecnico,
        tractorista: form.tractorista,
        tractor: form.tractor,
        maquinaria: form.maquinaria,
        vol_maquinaria: Number(form.vol_maquinaria) || 0,
        vol_aplicacion: Number(form.vol_aplicacion) || 0,
        cuartel: form.cuartel,
        indicaciones: form.indicaciones,
      }

      const itemPayload: OrderItem[] = items
        .filter(row => row.producto.trim() || row.ia.trim())
        .map((row, index) => ({
          id: '',
          orden: index,
          producto: row.producto.trim(),
          ia: row.ia.trim(),
          presentacion: row.presentacion.trim(),
          dosis_ha: row.dosis_ha.trim(),
          dosis_maquinada: row.dosis_maquinada.trim(),
          obs: row.obs.trim(),
        }))

      const nuevos = items.filter(row => {
        const nombre = row.producto.trim()
        if (!nombre) return false
        return !findProductoCatalogo(catalogo, nombre)
      })
      if (nuevos.some(row => !row.categoria.trim())) {
        setBanner({
          type: 'error',
          text: 'Hay productos nuevos: elegí el grupo (Fungicida, Herbicida, etc.) antes de guardar.',
        })
        return
      }

      const email = user?.email ?? ''
      if (form.id) {
        await updateOrdenConItems(form.id, data, itemPayload, email)
        if (email) {
          setForm(prev => ({
            ...prev,
            modificaciones: [...prev.modificaciones, { email, at: Timestamp.now() }],
          }))
        }
      } else {
        const newId = await createOrden(data, itemPayload)
        setForm(prev => ({ ...prev, id: newId }))
      }

      await ensureExtrasEnCatalogo(
        nuevos.map(row => ({
          categoria: row.categoria.trim(),
          nombre: row.producto.trim(),
          ia: row.ia.trim(),
          presentacion: row.presentacion.trim(),
          dosis_ha: row.dosis_ha.trim(),
          description: '',
          management: '',
        })),
        catalogo,
      )

      await Promise.all([refreshOrdenes(), refreshCatalogo()])
      setBanner({ type: 'success', text: `Orden ${form.oc} guardada.` })
    } catch (err) {
      console.error('[OrdenesCura] Error al guardar:', err)
      setBanner({ type: 'error', text: 'No se pudo guardar la orden. Revisá la conexión y las reglas de Firestore.' })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [readOnly, userId, user?.email, form, items, catalogo, refreshOrdenes, refreshCatalogo])

  const abrirOrden = useCallback(async (ordenId: string) => {
    try {
      const orden = await getOrdenById(ordenId)
      setReadOnly(false)
      setForm({
        id: orden.id,
        oc: orden.oc,
        fecha: tsToInput(orden.fecha),
        finca: orden.finca,
        cultivo: orden.cultivo,
        manejo: orden.manejo,
        tecnico: orden.tecnico,
        tractorista: orden.tractorista,
        tractor: orden.tractor,
        maquinaria: orden.maquinaria,
        vol_maquinaria: orden.vol_maquinaria ? String(orden.vol_maquinaria) : '',
        vol_aplicacion: orden.vol_aplicacion ? String(orden.vol_aplicacion) : '',
        cuartel: orden.cuartel,
        indicaciones: orden.indicaciones,
        modificaciones: orden.modificaciones,
      })
      setItems(
        orden.items.length > 0
          ? orden.items.map(item => ({ localId: newLocalId(), ...itemToRow(item, catalogo) }))
          : [emptyRow()],
      )
      setListadoOpen(false)
      setBanner({
        type: 'success',
        text: `Estás editando ${orden.oc}. El número no cambia.`,
      })
    } catch (err) {
      console.error('[OrdenesCura] Error al abrir la orden:', err)
      setBanner({ type: 'error', text: 'No se pudo abrir la orden.' })
    }
  }, [catalogo])

  const eliminarOrden = useCallback(
    async (ordenId: string) => {
      const objetivo = ordenes.find(o => o.id === ordenId)
      const ok = window.confirm(
        `¿Eliminar la orden ${objetivo?.oc ?? ''}? Esta acción no se puede deshacer.`,
      )
      if (!ok) return
      try {
        await deleteOrden(ordenId)
        await refreshOrdenes()
        if (form.id === ordenId) {
          setReadOnly(false)
          setForm(emptyForm())
          setItems([emptyRow()])
        }
        setBanner({ type: 'success', text: 'Orden eliminada.' })
      } catch (err) {
        console.error('[OrdenesCura] Error al eliminar:', err)
        setBanner({ type: 'error', text: 'No se pudo eliminar la orden.' })
      }
    },
    [refreshOrdenes, form.id, ordenes],
  )

  const eliminarProducto = useCallback(
    async (productoId: string) => {
      try {
        await deleteProducto(productoId)
        await refreshCatalogo()
      } catch (err) {
        console.error('[OrdenesCura] Error al eliminar producto:', err)
      }
    },
    [refreshCatalogo],
  )

  const agregarProducto = useCallback(
    async (input: ProductoCatalogoAlta) => {
      await createProductoExtra(input, catalogo)
      await refreshCatalogo()
    },
    [catalogo, refreshCatalogo],
  )

  const mostrarPdf = useCallback((blob: Blob, oc: string) => {
    const url = URL.createObjectURL(blob)
    setPdfPreview(prev => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return { url, oc, blob }
    })
  }, [])

  const exportarPdf = useCallback(async () => {
    const data = buildExport()
    mostrarPdf(await createOrdenPdfBlob(data.orden, data.items), data.orden.oc)
  }, [buildExport, mostrarPdf])

  const vistaPdfOrden = useCallback(async (ordenId: string) => {
    setBusyPdfId(ordenId)
    try {
      const orden = await getOrdenById(ordenId)
      const data = ordenGuardadaToExport(orden)
      mostrarPdf(await createOrdenPdfBlob(data.orden, data.items), data.orden.oc)
    } catch (err) {
      console.error('[OrdenesCura] Error al generar PDF:', err)
      setBanner({ type: 'error', text: 'No se pudo generar el PDF de esa orden.' })
    } finally {
      setBusyPdfId(null)
    }
  }, [mostrarPdf])

  const cerrarVistaPdf = useCallback(() => {
    setPdfPreview(prev => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })
  }, [])

  const descargarPdf = useCallback(async () => {
    if (pdfPreview) {
      downloadPdfBlob(pdfPreview.blob, pdfPreview.oc)
      return
    }
    const data = buildExport()
    downloadPdfBlob(await createOrdenPdfBlob(data.orden, data.items), data.orden.oc)
  }, [pdfPreview, buildExport])

  useEffect(() => {
    return () => {
      if (pdfPreview?.url) URL.revokeObjectURL(pdfPreview.url)
    }
  }, [pdfPreview?.url])

  const exportarExcel = useCallback(() => {
    const data = buildExport()
    exportOrdenCsv(data.orden, data.items)
  }, [buildExport])

  const listo = ready && Boolean(userId)

  return {
    listo,
    form,
    items,
    ordenes,
    catalogo,
    factor,
    saving,
    readOnly,
    busyPdfId,
    banner,
    listadoOpen,
    catalogoOpen,
    pdfPreview,
    setListadoOpen,
    setCatalogoOpen,
    cerrarVistaPdf,
    descargarPdf,
    setField,
    updateItem,
    addItem,
    removeItem,
    clearItems,
    nueva,
    guardar,
    abrirOrden,
    vistaPdfOrden,
    eliminarOrden,
    eliminarProducto,
    agregarProducto,
    exportarPdf,
    exportarExcel,
  }
}

function itemToRow(item: OrderItem, catalogo: ProductoCatalogo[]): Omit<ItemRow, 'localId'> {
  const canon = canonicalizarProducto(
    {
      nombre: item.producto,
      presentacion: item.presentacion,
      ia: item.ia,
      dosisHa: parseLeadingNumber(item.dosis_ha),
      dosisMaquinada: item.dosis_maquinada,
    },
    catalogo,
  )
  const unidad = corregirUnidadSolmix({
    producto: canon.nombre,
    presentacion: canon.presentacion,
    dosisMaquinada: canon.dosisMaquinada || item.dosis_maquinada,
  })
  return {
    producto: canon.nombre,
    categoria: findProductoCatalogo(catalogo, canon.nombre)?.categoria ?? '',
    ia: canon.ia || item.ia,
    presentacion: unidad.presentacion,
    dosis_ha: formatDosisHaCanon(item.dosis_ha, canon),
    dosis_maquinada: unidad.dosisMaquinada || item.dosis_maquinada,
    obs: item.obs,
  }
}
