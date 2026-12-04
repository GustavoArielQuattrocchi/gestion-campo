import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useOrdenCuraEditor } from './hooks/useOrdenCuraEditor'
import OrdenCuraForm from './components/OrdenCuraForm'
import ListadoModal from './components/ListadoModal'
import CatalogoModal from './components/CatalogoModal'
import PdfPreviewModal from './components/PdfPreviewModal'
import './ordenesCura.css'

export default function OrdenesCuraPage() {
  const editor = useOrdenCuraEditor()
  const [searchParams] = useSearchParams()
  const ordenParam = searchParams.get('orden')
  const openedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!editor.listo || !ordenParam || !/^[A-Za-z0-9_-]{1,128}$/.test(ordenParam)) return
    if (openedRef.current === ordenParam) return
    openedRef.current = ordenParam
    void editor.abrirOrden(ordenParam)
  }, [editor.listo, editor.abrirOrden, ordenParam])

  return (
    <div className="oc-app">
      <header className="oc-header">
        <div className="oc-header-title">
          <Link to="/escritorio" className="oc-back" aria-label="Volver al escritorio">
            <ChevronLeft size={18} />
          </Link>
          <div>
            <h1>Orden de Cura</h1>
            <p className="oc-subtitle">Agroquímicos</p>
          </div>
        </div>
        <div className="oc-btns">
          <button type="button" className="oc-btn oc-btn--primary" onClick={editor.nueva}>
            Nueva
          </button>
          <button
            type="button"
            className="oc-btn oc-btn--light"
            onClick={editor.guardar}
            disabled={editor.saving || editor.readOnly}
          >
            {editor.saving ? 'Guardando…' : 'Guardar'}
          </button>
          <button
            type="button"
            className="oc-btn oc-btn--light"
            onClick={() => editor.setListadoOpen(true)}
          >
            Órdenes
          </button>
          <button type="button" className="oc-btn oc-btn--warning" onClick={editor.exportarPdf}>
            Vista PDF
          </button>
          <button type="button" className="oc-btn oc-btn--excel" onClick={editor.exportarExcel}>
            Excel 💾
          </button>
          <Link to="/aplicaciones-fitosanitarias" className="oc-btn oc-btn--light" style={{ textDecoration: 'none' }}>
            Aplicaciones
          </Link>
          <Link to="/stock-admin" className="oc-btn oc-btn--light" style={{ textDecoration: 'none' }}>
            Stock
          </Link>
        </div>
      </header>

      {editor.banner ? (
        <div className={`oc-banner oc-banner--${editor.banner.type}`}>{editor.banner.text}</div>
      ) : null}

      <OrdenCuraForm
        form={editor.form}
        items={editor.items}
        factor={editor.factor}
        catalogo={editor.catalogo}
        readOnly={editor.readOnly}
        onField={editor.setField}
        onItemChange={editor.updateItem}
        onAddItem={editor.addItem}
        onRemoveItem={editor.removeItem}
        onClearItems={editor.clearItems}
        onOpenCatalogo={() => editor.setCatalogoOpen(true)}
      />

      {editor.listadoOpen ? (
        <ListadoModal
          ordenes={editor.ordenes}
          busyPdfId={editor.busyPdfId}
          onVer={editor.abrirOrden}
          onPdf={ordenId => void editor.vistaPdfOrden(ordenId)}
          onEliminar={ordenId => void editor.eliminarOrden(ordenId)}
          onClose={() => editor.setListadoOpen(false)}
        />
      ) : null}

      {editor.catalogoOpen ? (
        <CatalogoModal
          catalogo={editor.catalogo}
          onAlta={editor.agregarProducto}
          onEliminar={id => void editor.eliminarProducto(id)}
          onClose={() => editor.setCatalogoOpen(false)}
        />
      ) : null}

      {editor.pdfPreview ? (
        <PdfPreviewModal
          url={editor.pdfPreview.url}
          oc={editor.pdfPreview.oc}
          onClose={editor.cerrarVistaPdf}
          onDownload={editor.descargarPdf}
        />
      ) : null}
    </div>
  )
}
