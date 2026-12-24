import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { tareasDe } from '../navegacion';
import { ALTOS_PALET, formatPesos } from '@moldeados/shared/base';
import { api, hoy, nroTicket, useSesion, verFecha, verMomento } from '../api';
import { Muestra } from '../MapleVista';
import { QueEs, Vacio } from '../ui';
import { PENDIENTES, useImprime } from '../AvisoEtiquetas';
import { porMaple, type StockPallet } from './Plastificar';
import { EN_PRUEBA } from '../prueba';

// Hoy (el inicio): todo lo del día en una pantalla. Las órdenes para cargar, lo que hay en la fábrica por tipo y alto,
// los pallets que salieron de la plastificadora y lo vendido. Lo que entra de materia prima está en su bloque (Inicio).

interface Dia {
  fecha: string;
  pallets: { id: string; numero: number; alto: number; cargadoAt: string; codigo: string; colorHex: string | null; maples: number }[];
  ventas: { id: string; numero: number; cliente: string; total: number; cuenta1: boolean; ordenId: string | null; palets: number; codigos: string | null; maples: number }[];
  carton: { id: string; numero: number; proveedor: string; gramos: number; total: number }[];
  stock: StockPallet[];
  cobrado: number;
}
interface PedidoAbierto { id: string; numero: number; cliente: string; resumen: string; pallets: number | null; cargados: number; cargando: boolean }
interface OrdenAbierta { id: string; numero: number; cliente: string; detalle: string; pedidos: number; cargados: number; chofer: string | null }

const hora = (iso: string) => new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso));
const pallets = (n: number) => `${n} ${n === 1 ? 'pallet' : 'pallets'}`;

/** El día en el inicio ("Hoy"). */
export function PlanillaDia({ fecha }: { fecha: string }) {
  const [todos, setTodos] = useState(false); // los pallets del día: 3 y "Ver los N" los despliega acá mismo
  const { puede } = useSesion();
  const { data: dia } = useQuery({ queryKey: ['planilla', fecha], queryFn: () => api<Dia>(`/planilla?fecha=${fecha}`), refetchInterval: 30_000 });
  const verOrdenes = puede('ventas') || puede('carga');
  const { data: ordenes } = useQuery({ queryKey: ['ordenes', 'abierta'], queryFn: () => api<OrdenAbierta[]>('/ordenes?estado=abierta'), enabled: verOrdenes && !EN_PRUEBA, refetchInterval: 15_000 });
  // Período de prueba: lo que espera camión son los pedidos (se cargan desde el pedido, sin orden de venta).
  const { data: pedidos } = useQuery({ queryKey: ['pedidos', 'abierto', ''], queryFn: () => api<PedidoAbierto[]>('/pedidos?estado=abierto&q='), enabled: verOrdenes && EN_PRUEBA, refetchInterval: 15_000 });
  const imprime = useImprime();
  const { data: etiquetas } = useQuery({ ...PENDIENTES, enabled: puede('etiquetas', 2), refetchInterval: imprime ? false : 15_000 }); // si imprime, la repite AvisoEtiquetas
  if (!dia) return null;
  const vendido = dia.ventas.reduce((a, v) => a + v.total, 0);
  // Una orden Mixta son dos ventas con los mismos pallets: se cuentan una vez.
  const salieron = dia.ventas.filter((v, i) => !v.ordenId || dia.ventas.findIndex((x) => x.ordenId === v.ordenId) === i).reduce((a, v) => a + v.palets, 0);
  const esHoy = fecha === hoy();
  const abiertas = ordenes ?? [];
  // Los botones grandes, en el orden de su puesto (el primero, en azul).
  const grandes = tareasDe(puede).filter((t) => ['/plastificar', '/etiquetas', '/ordenes', '/ordenes/nueva', ...(EN_PRUEBA ? ['/pedidos'] : [])].includes(t.a));
  const porEntregar = pedidos ?? [];
  return (
    <div className="planilla" style={{ display: 'grid', gap: 16 }}>
      {/* Lo que hace cada uno (pedido 01): pallet que sale de la plastificadora, camión para cargar, orden de venta. */}
      {esHoy && grandes.length > 0 && (
        <nav className="accesos-grandes" aria-label="Lo de todos los días">
          {grandes.map((t) => (
            <Link key={t.a} to={t.a === '/ordenes' && abiertas.length === 1 ? `/ordenes/${abiertas[0]!.numero}` : t.a} className="acceso-grande">
              <t.icono size={30} aria-hidden /><b>{t.titulo}</b>
              <small>{t.a === '/pedidos' ? (porEntregar.length ? `${porEntregar.length === 1 ? '1 pedido' : `${porEntregar.length} pedidos`} por entregar` : 'No hay pedidos por entregar') : t.a === '/ordenes' ? (abiertas.length ? `${abiertas.length === 1 ? '1 orden para cargar' : `${abiertas.length} órdenes para cargar`}` : 'No hay órdenes para cargar') : t.a === '/etiquetas' ? (etiquetas?.length ? `${etiquetas.length} por imprimir` : 'No hay etiquetas por imprimir') : t.a === '/plastificar' ? 'Tamaño, color, alto y listo' : 'Cliente, chofer y qué se lleva'}</small>
            </Link>
          ))}
        </nav>
      )}
      {/* Plata del día, solo para quien la ve. Los pallets no van en tarjetas: ya están abajo, en su bloque y en la tabla
          (antes "Pallets de hoy" y "En la fábrica" se repetían arriba y abajo). */}
      {((!EN_PRUEBA && puede('ventas')) || puede('cuentas')) && (
        <div className="cifras resumen-dia">
          {!EN_PRUEBA && puede('ventas') && <Tarjeta a={`/ventas?desde=${fecha}&hasta=${fecha}`} titulo="Vendido" numero={formatPesos(vendido)} detalle={`${pallets(salieron)} salieron`} />}
          {puede('cuentas') && <Tarjeta a="/cuentas" titulo="Cobrado" numero={formatPesos(dia.cobrado)} detalle="lo que entró de plata" />}
        </div>
      )}

      {EN_PRUEBA && verOrdenes && porEntregar.length > 0 && (
        <section className="hoja">
          <div className="fila"><h3 className="con-que-es">Pedidos por entregar<QueEs titulo="Pedidos por entregar" guias={['carga', 'pedidos']} texto="Lo que encargaron los clientes y todavía no se cargó. Cuando llega el camión, tocá el pedido y después Cargar camión: escaneá cada pallet al subirlo; con el último queda entregado." /></h3></div>
          {porEntregar.map((p) => (
            <Link key={p.id} to={`/pedidos/${p.numero}`} className="fila">
              <span><span className="principal">{p.cliente}</span><br /><span className="chico tenue">{p.resumen}</span></span>
              <span className="cifra">{p.cargando ? `${p.cargados} de ${p.pallets}` : p.pallets ? `${p.pallets} pallets` : ''}</span>
            </Link>
          ))}
        </section>
      )}

      {!EN_PRUEBA && verOrdenes && abiertas.length > 0 && (
        <section className="hoja">
          <div className="fila"><h3 className="con-que-es">Para cargar<QueEs titulo="Para cargar" guias={['carga', 'orden']} texto="Las órdenes de venta que esperan su camión. Tocá una para abrir la pantalla de carga y escanear cada pallet al subirlo; con el último, la orden se cierra sola y queda la venta." /></h3></div>
          {(ordenes ?? []).map((o) => (
            <Link key={o.id} to={`/ordenes/${o.numero}`} className="fila">
              <span><span className="principal">{o.cliente}</span><br /><span className="chico tenue">{o.detalle}{o.chofer ? ` · ${o.chofer}` : ''}</span></span>
              <span className="cifra">{o.cargados} de {o.pedidos}</span>
            </Link>
          ))}
        </section>
      )}

      <EnLaFabrica stock={dia.stock} />

      {puede('produccion') && (
        <section className="hoja">
          <div className="fila"><div><h3 className="con-que-es">{esHoy ? 'Pallets de hoy' : `Pallets del ${verFecha(fecha)}`}<QueEs titulo="Pallets de hoy" guias={['palet']} texto="Cada pallet que se termina de plastificar se anota en la Plastificadora (Pallet terminado): entra al stock y su etiqueta con QR sale por la impresora de plastificado. Acá ves los que se anotaron hoy." /></h3><span className="chico tenue">{dia.pallets.length ? `${pallets(dia.pallets.length)} · ${dia.pallets.reduce((a, p) => a + p.maples, 0).toLocaleString('es-AR')} maples` : 'Cada pallet que se termina de plastificar se anota acá'}</span></div></div>
          {dia.pallets.slice(0, todos ? undefined : 3).map((p) => (
            <Link key={p.id} to={`/palets/${p.numero}`} className="fila">
              <span className="con-muestra"><Muestra color={p.colorHex} /> <span><span className="principal">{p.codigo} de {p.alto}</span><br /><span className="chico tenue">N.º {nroTicket(p.numero)} · {hora(p.cargadoAt)}</span></span></span>
            </Link>
          ))}
          {dia.pallets.length > 3 && !todos && <button type="button" className="fila mostrar-mas" onClick={() => setTodos(true)}>Ver los {dia.pallets.length} de hoy</button>}
          {!dia.pallets.length && (
            <Vacio titulo={`Todavía no se anotó ningún pallet${esHoy ? ' hoy' : ''}`} accion={esHoy && puede('produccion', 2) && { a: '/plastificar', texto: 'Anotar un pallet' }} recorrido="palet">
              Cuando un pallet sale de la plastificadora, se anota con "Pallet terminado": tamaño, color y alto. Entra al stock y sale la etiqueta con el QR para pegar en el film.
            </Vacio>
          )}
        </section>
      )}

      {puede('ventas') && dia.ventas.length > 0 && (
        <section className="hoja">
          <div className="fila"><h3 className="con-que-es">Lo que se vendió<QueEs titulo="Lo que se vendió" guias={['orden', 'cuenta2']} texto="Las ventas del día. Se registran solas cuando se carga el último pallet del camión." /></h3></div>
          {dia.ventas.map((v) => (
            <Link key={v.id} to={`/ventas/${v.numero}`} className="fila">
              <span><span className="principal">{v.cliente}</span><br /><span className="chico tenue">{EN_PRUEBA ? '' : `${v.cuenta1 ? 'Cuenta 1' : 'Cuenta 2'} · `}{v.codigos ?? ''} · {v.maples.toLocaleString('es-AR')} maples</span></span>
              <span className="cifra">{formatPesos(v.total)}</span>
            </Link>
          ))}
        </section>
      )}


    </div>
  );
}

/** Stock por tipo y alto (pedido 01): una fila por maple y una columna por alto, como lo cuentan en la planta. */
export function EnLaFabrica({ stock }: { stock: StockPallet[] }) {
  // ponytail: sin botón acá; el de "Anotar un pallet" ya está en Pallets de hoy (inicio) y en el listado (Stock).
  const grupos = porMaple(stock);
  const altos = [...new Set([...ALTOS_PALET, ...stock.map((s) => s.alto)])].sort((x, y) => y - x);
  const enCarga = stock.reduce((n, s) => n + s.enCarga, 0);
  const total = stock.reduce((n, s) => n + s.pallets, 0);
  return (
    <section className="hoja">
      <div className="fila"><div><h3 className="con-que-es">En la fábrica<QueEs titulo="En la fábrica" guias={['palet', 'qr']} texto="Los pallets listos para vender, contados por maple (fila) y por alto (columna). Suma cada pallet que se anota en la Plastificadora y resta cada uno que se escanea al cargar un camión." /></h3><span className="chico tenue">{total ? `${pallets(total)} listos para vender, ` : ''}por tipo y alto{enCarga ? ` · ${enCarga} ya en un camión cargando` : ''}</span></div></div>
      {grupos.length ? (
        <div className="tabla-scroll">
          <table className="tabla-stock">
            <thead><tr><th>Maple</th>{altos.map((a) => <th key={a}>de {a}</th>)}<th>Pallets</th><th>Maples</th></tr></thead>
            <tbody>
              {grupos.map((g) => {
                const v = g[0]!;
                const suma = g.reduce((n, x) => n + x.pallets, 0);
                return (
                  <tr key={v.varianteId}>
                    <th><Link to={`/palets?q=${v.codigo}`} className="con-muestra"><Muestra color={v.colorHex} /> {v.codigo}</Link></th>
                    {altos.map((a) => { const n = g.find((x) => x.alto === a)?.pallets ?? 0; return <td key={a} className={n ? '' : 'cero'}>{n || '·'}</td>; })}
                    <td><b>{suma}</b></td>
                    <td className="tenue">{g.reduce((n, x) => n + x.paquetes * x.maplesPorPaquete, 0).toLocaleString('es-AR')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Vacio titulo="No hay pallets en la fábrica">
          El stock se arma solo: cada pallet que se anota en la Plastificadora suma acá, y cada uno que se escanea al cargar un camión se descuenta.
        </Vacio>
      )}
    </section>
  );
}

/** Tarjeta del resumen: se toca y lleva al detalle. */
function Tarjeta({ a, titulo, numero, detalle }: { a: string; titulo: string; numero: string; detalle: string }) {
  return <Link to={a}><small>{titulo}</small><span className="cifra">{numero}</span><small>{detalle}</small></Link>;
}

/** Cuenta 1 / Cuenta 2 (con o sin factura, sin decirlo). */
export function Cuenta({ valor, onChange }: { valor: boolean; onChange: (cuenta1: boolean) => void }) {
  return (
    <div className="pestanas" role="group" aria-label="Cuenta">
      <button type="button" aria-pressed={valor} onClick={() => onChange(true)}>Cuenta 1</button>
      <button type="button" aria-pressed={!valor} onClick={() => onChange(false)}>Cuenta 2</button>
    </div>
  );
}
