import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api, nroTicket, useSesion, verDiaHora } from '../api';
import { useFiltros } from '../filtros';
import { BotonEtiqueta, SIN_IMPRESORA, type DatosEtiqueta } from '../EtiquetaPalet';
import { Muestra } from '../MapleVista';
import { Cabecera, Cargando, Vacio } from '../ui';

export interface EtiquetaFila extends DatosEtiqueta { pendiente: boolean; impresaAt: string | null; impresaPor: string | null }

/** El iPad de la plastificadora no llega a la impresora: cada pallet deja su etiqueta acá y el encargado la imprime. */
export function Etiquetas() {
  const { puede } = useSesion();
  const [f, setF] = useFiltros({ estado: 'pendientes' });
  const { data, isLoading } = useQuery({ queryKey: ['etiquetas', f.estado], queryFn: () => api<EtiquetaFila[]>(`/etiquetas?estado=${f.estado}`), refetchInterval: 5000, placeholderData: undefined });
  const impresas = f.estado === 'impresas';
  return (
    <div className="ancho" style={{ display: 'grid', gap: 18 }}>
      <Cabecera titulo="Etiquetas" bajada="Cada pallet terminado deja su etiqueta acá. La lista se actualiza sola." />
      {SIN_IMPRESORA && <div className="aviso alerta" role="note">Las etiquetas se imprimen desde la computadora conectada a la impresora. Desde acá solo podés ver la lista.</div>}
      <div className="pestanas" role="group" aria-label="Estado">
        {([['pendientes', 'Por imprimir'], ['impresas', 'Impresas']] as const).map(([v, t]) => <button key={v} aria-pressed={f.estado === v} onClick={() => setF({ estado: v })}>{t}</button>)}
      </div>
      {isLoading ? <Cargando /> : !data?.length ? (
        <div className="hoja">{impresas
          ? <Vacio titulo="Todavía no se imprimió ninguna etiqueta">Las que imprimas quedan acá, con quién y cuándo, por si hay que volver a imprimir alguna.</Vacio>
          : <Vacio titulo="No hay etiquetas por imprimir">Cuando en la plastificadora terminan un pallet, su etiqueta aparece acá sola, lista para imprimir.</Vacio>}
        </div>
      ) : (
        <div className="hoja filas">
          {data.map((p) => (
            <div key={p.id} className="fila fila-accion">
              <Link to={`/palets/${p.numero}`} className="fila-enlace">
                <div className="con-muestra">
                  <Muestra color={p.colorHex} />
                  <div>
                    <div className="principal">{p.codigo} de {p.alto}</div>
                    <div className="chico tenue">N.º {nroTicket(p.numero)} · {p.pendiente && p.impresaAt ? `la pidieron de nuevo (impresa el ${verDiaHora(p.impresaAt)})` : p.impresaAt ? `impresa el ${verDiaHora(p.impresaAt)} por ${p.impresaPor}` : `cargado el ${verDiaHora(p.armadoAt)}`}</div>
                  </div>
                </div>
              </Link>
              {puede('etiquetas', 2) && !SIN_IMPRESORA && <BotonEtiqueta p={p} texto={impresas ? 'Reimprimir' : 'Imprimir'} className={`boton ${impresas ? 'secundario' : 'primario'}`} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
