import type { OrdenModificacion } from '../utils/modificaciones'
import { formatModificacion } from '../utils/modificaciones'

interface Props {
  modificaciones: OrdenModificacion[]
}

export default function HistorialModificaciones({ modificaciones }: Props) {
  return (
    <div className="oc-historial">
      <div className="oc-historial-title">Modificaciones</div>
      {modificaciones.length === 0 ? (
        <p className="oc-muted">Todavía no se modificó.</p>
      ) : (
        <ul className="oc-mod-list">
          {modificaciones.map((mod, index) => (
            <li key={`${mod.email}-${mod.at.toMillis()}-${index}`}>{formatModificacion(mod)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
