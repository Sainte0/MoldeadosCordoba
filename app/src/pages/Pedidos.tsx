import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, Plus, RotateCcw, ScanLine, Trash2 } from 'lucide-react';
import { ALTOS_PALET } from '@moldeados/shared/base';
import { api, nroTicket, useSesion, verFecha, verMomento } from '../api';
import { useVariantes, type Cliente } from '../datos';
import { useDemorado, useFiltros, useUrlConNumero } from '../filtros';
import { Muestra } from '../MapleVista';
import { Asistente, Aviso, Buscador, Cabecera, Campo, Cargando, Dialogo, EntradaNumero, Opciones, Volver, type Paso, Vacio } from '../ui';
import { ElegirCliente, asegurarCliente } from './ElegirCliente';
import { useStockPallets } from './Plastificar';
import { EN_PRUEBA } from '../prueba';

// Período de prueba (desde el 4/1/2027): el pedido se anota en pallets de un alto (ej. 20 MCH-ROJ de 7), sin fecha de
// entrega. Cuando llega el camión, la encargada abre el pedido y toca "Cargar camión": se escanea cada pallet y con
// el último queda entregado. Si entran menos, "Cerrar con menos pallets" (en la pantalla de carga).

interface PedidoFila { id: string; numero: number; estado: 'abierto' | 'entregado' | 'cancelado'; fechaEntrega: string | null; clienteId: string; cliente: string; paquetes: number; despachado: number; resumen: string; pallets: number | null; cargados: number; cargando: boolean }
interface Carga { id: string; numero: number; estado: 'abierta' | 'cerrada'; motivo: string | null; cerradaAt: string | null; cerradaPor: string | null; pedidos: number; cargados: number }
export interface PedidoDetalle {
  id: string; numero: number; estado: PedidoFila['estado']; fechaEntrega: string | null; clienteId: string; cliente: string; notas: string | null; cargadoAt: string; cargadoPor: string;
  items: { varianteId: string; codigo: string; nombre: string; colorHex: string | null; maplesPorPaquete: number; paquetes: number; despachado: number; alto: number | null; pallets: number | null; cargados: number }[];
  ventas: { id: string; numero: number; fecha: string; retira: string | null; total: number; anuladoAt: string | null }[];
  cargas: Carga[];
}

const ESTADO = { abierto: 'Por entregar', entregado: 'Entregado', cancelado: 'Cancelado' } as const;
const pallets = (n: number) => `${n.toLocaleString('es-AR')} ${n === 1 ? 'pallet' : 'pallets'}`;

export function Pedidos() {
  const { puede } = useSesion();
  const [f, setF] = useFiltros({ estado: 'abierto', q: '' });
  const q = useDemorado(f.q);
  const { data, isLoading } = useQuery({ queryKey: ['pedidos', f.estado, q], queryFn: () => api<PedidoFila[]>(`/pedidos?estado=${f.estado}&q=${encodeURIComponent(q)}`), refetchInterval: f.estado === 'abierto' ? 15_000 : false });
  return (
    <div className="ancho" style={{ display: 'grid', gap: 16 }}>
      <Cabecera titulo="Pedidos" bajada="Lo que encarga cada cliente. Cuando llega el camión, abrí el pedido y tocá Cargar camión.">
        {puede('ventas', 2) && <Link to="/pedidos/nuevo" className="boton primario"><Plus size={18} aria-hidden /> Nuevo pedido</Link>}
      </Cabecera>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="pestanas" role="group" aria-label="Estado">
          {([['abierto', 'Por entregar'], ['entregado', 'Entregados'], ['cancelado', 'Cancelados'], ['todos', 'Todos']] as const).map(([v, t]) => (
            <button key={v} aria-pressed={f.estado === v} onClick={() => setF({ estado: v })}>{t}</button>
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 220 }}><Buscador placeholder="Buscar cliente o n.º de pedido" value={f.q} onChange={(e) => setF({ q: e.target.value })} aria-label="Buscar pedidos" /></div>
      </div>
      {isLoading ? <Cargando /> : !data?.length ? f.estado === 'abierto' ? <div className="hoja"><Vacio titulo="No hay pedidos por entregar" accion={puede('ventas', 2) && { a: '/pedidos/nuevo', texto: 'Nuevo pedido' }} recorrido="pedidos">Un pedido es lo que encarga un cliente: qué maple, de qué alto y cuántos pallets. Cuando llega su camión, se abre el pedido y se escanea cada pallet al subirlo.</Vacio></div> : <div className="hoja vacio"><p>No hay pedidos con estos filtros.</p></div> : (
        <div className="hoja filas">
          {data.map((p) => (
            <Link key={p.id} to={`/pedidos/${p.numero}`} className="fila">
              <div>
                <div className="principal">{p.cliente} <span className="tenue" style={{ fontWeight: 400 }}>· Pedido {nroTicket(p.numero)}</span></div>
                <div className="chico tenue">{p.resumen}</div>
                {p.estado === 'abierto' && p.cargando && p.pallets ? <div className="nivel" style={{ marginTop: 6, maxWidth: 260 }} aria-label={`${p.cargados} de ${p.pallets} pallets cargados`}><i style={{ width: `${Math.min(100, (p.cargados / p.pallets) * 100)}%` }} /></div> : null}
              </div>
              <div className="derecha">
                {p.estado !== 'abierto' ? <span className={`marca-texto ${p.estado === 'entregado' ? 'ok' : ''}`}>{ESTADO[p.estado]}</span>
                  : p.cargando ? <><div style={{ fontWeight: 600 }}>Cargando</div><div className="chico tenue">{p.cargados} de {p.pallets}</div></>
                  : <div style={{ fontWeight: 600 }}>{p.pallets ? pallets(p.pallets) : `${p.paquetes.toLocaleString('es-AR')} paq.`}</div>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

interface Renglon { varianteId: string; alto: number; pallets: number }

export function NuevoPedido() {
  const navegar = useNavigate();
  const qc = useQueryClient();
  const { data: variantes } = useVariantes();
  const { data: stock } = useStockPallets();
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [items, setItems] = useState<Renglon[]>([]);
  const [form, setForm] = useState<{ varianteId: string | null; alto: number | null; cantidad: string }>({ varianteId: null, alto: null, cantidad: '' });
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const variante = (id: string) => variantes?.find((v) => v.id === id);
  const enStock = (varianteId: string, alto: number) => ((s) => (s ? s.pallets - s.enCarga : 0))(stock?.find((s) => s.varianteId === varianteId && s.alto === alto));
  const igual = (a: Renglon, b: { varianteId: string; alto: number }) => a.varianteId === b.varianteId && a.alto === b.alto;
  const agregar = () => {
    const n = Number(form.cantidad);
    if (!form.varianteId || !form.alto || !n) return;
    const nuevo = { varianteId: form.varianteId, alto: form.alto };
    // El mismo maple y alto otra vez: se suma al renglón que ya estaba.
    setItems((x) => [...x.filter((i) => !igual(i, nuevo)), { ...nuevo, pallets: (x.find((i) => igual(i, nuevo))?.pallets ?? 0) + n }]);
    setForm({ varianteId: null, alto: null, cantidad: '' });
  };
  const lista = items.length > 0 && (
    <div className="hoja filas">
      {items.map((i) => {
        const v = variante(i.varianteId);
        const hay = enStock(i.varianteId, i.alto);
        return (
          <div className="fila" key={`${i.varianteId}:${i.alto}`} style={{ gridTemplateColumns: 'auto 1fr auto' }}>
            <Muestra color={v?.colorHex ?? null} />
            <div><div className="principal">{pallets(i.pallets)} {v?.codigo} de {i.alto}</div>
              <div className="chico tenue">{hay >= i.pallets ? `Hay ${pallets(hay)} en stock` : `En stock hay ${pallets(Math.max(0, hay))}: faltan ${Math.max(0, i.pallets - hay)}`}</div></div>
            <button type="button" className="boton icono" aria-label={`Quitar ${v?.codigo} de ${i.alto}`} onClick={() => setItems(items.filter((x) => !igual(x, i)))}><Trash2 size={18} /></button>
          </div>
        );
      })}
    </div>
  );

  const pasos: Paso[] = [
    { titulo: '¿Quién pide?', ayuda: 'El cliente que hace el pedido. Si es nuevo, agregalo con el nombre.', contenido: <ElegirCliente valor={cliente} onChange={setCliente} />, listo: cliente ? true : 'Elegí el cliente', rapido: true },
    {
      titulo: '¿Qué pide?',
      ayuda: 'Elegí el maple, el alto del pallet y cuántos pallets. Si lleva dos maples o dos altos, agregá un renglón por cada uno.',
      contenido: (
        <>
          {lista}
          <div className="hoja relleno" style={{ display: 'grid', gap: 12 }}>
            <Campo etiqueta="Maple">
              <Opciones columnas valor={form.varianteId} onChange={(varianteId) => setForm({ ...form, varianteId })} opciones={(variantes ?? []).filter((v) => v.activo).map((v) => ({ valor: v.id, titulo: v.codigo, detalle: v.nombre }))} />
            </Campo>
            {form.varianteId && (
              <Campo etiqueta="Alto del pallet">
                <div className="teclas cuatro">
                  {ALTOS_PALET.map((a) => <button key={a} type="button" className="tecla numero" aria-pressed={form.alto === a} onClick={() => setForm({ ...form, alto: a })}>{a}</button>)}
                </div>
              </Campo>
            )}
            {form.varianteId && form.alto && (
              <>
                <Campo etiqueta="¿Cuántos pallets?" ayuda={`En stock: ${pallets(Math.max(0, enStock(form.varianteId, form.alto)))}`}>
                  <EntradaNumero unidad="pallets" value={form.cantidad} onChange={(e) => setForm({ ...form, cantidad: e.target.value.replace(/\D/g, '').slice(0, 3) })} aria-label="Cantidad de pallets" autoFocus />
                </Campo>
                <button type="button" className="boton secundario" onClick={agregar} disabled={!Number(form.cantidad)}><Plus size={18} aria-hidden /> Agregar al pedido</button>
              </>
            )}
          </div>
        </>
      ),
      listo: items.length ? true : 'Agregá al menos un maple',
    },
    {
      titulo: 'Revisá y guardá',
      ayuda: 'Al guardar, el pedido aparece en Pedidos (y en Hoy) hasta que se cargue su camión.',
      contenido: (
        <>
          <p><b>{cliente?.nombre}</b></p>
          {lista}
          <Campo etiqueta="Observaciones" ayuda="Opcional"><textarea className="entrada" value={notas} onChange={(e) => setNotas(e.target.value)} /></Campo>
        </>
      ),
      listo: true,
    },
  ];

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const cli = await asegurarCliente(cliente!);
      setCliente(cli);
      const r = await api<{ id: string }>('/pedidos', { method: 'POST', body: { clienteId: cli.id, notas: notas || undefined, items } });
      await qc.invalidateQueries();
      navegar(`/pedidos/${r.id}?nuevo=1`, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
      setGuardando(false);
    }
  };
  return <Asistente proceso="pedido" pasos={pasos} onTerminar={guardar} textoTerminar="Guardar pedido" guardando={guardando} error={error} onCancelar={() => navegar('/pedidos')} />;
}

export function PedidoDetalleVista() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { puede } = useSesion();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const { data: p, isLoading } = useQuery({ queryKey: ['pedido', id], queryFn: () => api<PedidoDetalle>(`/pedidos/${id}`) });
  useUrlConNumero('/pedidos', id, p?.numero);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  if (isLoading || !p) return <Cargando />;
  const estado = async (cancelar: boolean) => {
    setError(null);
    try {
      await api(`/pedidos/${p.id}/estado`, { method: 'POST', body: { cancelar, motivo: motivo || undefined } });
      await qc.invalidateQueries();
      setCancelando(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo'); }
  };
  const cargar = async () => {
    setError(null); setAbriendo(true);
    try {
      const o = await api<{ numero: number }>(`/pedidos/${p.numero}/cargar`, { method: 'POST' });
      await qc.invalidateQueries({ queryKey: ['pedidos'] });
      navegar(`/ordenes/${o.numero}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo abrir la carga'); setAbriendo(false); }
  };
  const abierta = p.cargas.find((c) => c.estado === 'abierta');
  const cerrada = p.cargas.find((c) => c.estado === 'cerrada');
  const total = p.items.reduce((n, i) => n + (i.pallets ?? 0), 0);
  return (
    <div className="columna" style={{ display: 'grid', gap: 20 }}>
      <Volver a="/pedidos" texto="Pedidos" />
      {params.get('nuevo') && <div className="aviso ok" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><CheckCircle2 size={22} aria-hidden /> Pedido guardado.</div>}
      <header>
        <h1>{p.cliente}</h1>
        <p className="tenue" style={{ marginTop: 6 }}>Pedido {nroTicket(p.numero)} · {ESTADO[p.estado]}{total ? ` · ${pallets(total)}` : ''}{p.fechaEntrega ? ` · para el ${verFecha(p.fechaEntrega)}` : ''}</p>
      </header>
      {cerrada && (
        <div className={`aviso ${cerrada.cargados >= cerrada.pedidos ? 'ok' : 'alerta'}`} role="status">
          {cerrada.cargados >= cerrada.pedidos ? `Entregado completo: ${cerrada.cargados} de ${cerrada.pedidos} pallets.` : `Se entregaron ${cerrada.cargados} de ${cerrada.pedidos} pallets.${cerrada.motivo ? ` Motivo: ${cerrada.motivo.replace(/\.$/, '')}.` : ''}`}
          {cerrada.cerradaAt ? ` Cerró ${cerrada.cerradaPor ?? '—'}, ${verMomento(cerrada.cerradaAt)}.` : ''}
        </div>
      )}
      <section className="hoja">
        {p.items.map((i) => (
          <div className="fila" key={`${i.varianteId}:${i.alto ?? 0}`}>
            <span className="con-muestra"><Muestra color={i.colorHex} /><span><span className="principal">{i.codigo}{i.alto ? ` de ${i.alto}` : ''}</span><br /><span className="chico tenue">{i.nombre}</span></span></span>
            {i.pallets
              ? <span className="derecha"><span className="cifra">{i.cargados} / {i.pallets}</span><br /><span className="chico tenue">pallets cargados</span></span>
              : <span className="derecha"><span className="cifra">{i.despachado} / {i.paquetes}</span><br /><span className="chico tenue">paquetes entregados</span></span>}
            <div className="nivel"><i style={{ width: `${Math.min(100, i.pallets ? (i.cargados / i.pallets) * 100 : (i.despachado / i.paquetes) * 100)}%` }} /></div>
          </div>
        ))}
      </section>
      {p.notas && <p><b>Observaciones:</b> {p.notas}</p>}
      {!EN_PRUEBA && p.ventas.length > 0 && (
        <section className="hoja">
          <div className="fila"><h3>Entregas</h3></div>
          {p.ventas.map((v) => <Link key={v.id} to={`/ventas/${v.numero}`} className={`fila${v.anuladoAt ? ' anulada' : ''}`}><span>Remito {nroTicket(v.numero)} · {verFecha(v.fecha)}{v.retira ? ` · ${v.retira}` : ''}</span></Link>)}
        </section>
      )}
      <p className="chico tenue">Registrado por {p.cargadoPor}</p>
      <Aviso>{error}</Aviso>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {/* Período de prueba: el camión se carga directo desde el pedido, sin orden de venta (prueba.ts). */}
        {p.estado === 'abierto' && puede('carga', 2) && (EN_PRUEBA || abierta) && (
          <button type="button" className="boton primario grande" onClick={cargar} disabled={abriendo}>
            <ScanLine size={20} aria-hidden /> {abierta ? `Seguir cargando (${abierta.cargados} de ${abierta.pedidos})` : 'Cargar camión'}
          </button>
        )}
        {!EN_PRUEBA && p.estado === 'abierto' && !abierta && puede('ventas', 3) && <Link to={`/ordenes/nueva?pedido=${p.numero}`} className="boton primario grande">Hacer orden de venta</Link>}
        {p.estado === 'abierto' && puede('ventas', 3) && <button className="boton secundario" onClick={() => setCancelando(true)}><Ban size={18} aria-hidden /> Cancelar pedido</button>}
        {p.estado === 'cancelado' && puede('ventas', 3) && <button className="boton secundario" onClick={() => estado(false)}><RotateCcw size={18} aria-hidden /> Reabrir</button>}
      </div>
      {cancelando && (
        <Dialogo titulo={`Cancelar pedido ${nroTicket(p.numero)}`} onCerrar={() => setCancelando(false)}>
          <p className="tenue">El pedido deja de aparecer como pendiente.{abierta ? ' Se estaba cargando: los pallets escaneados vuelven al stock.' : ''}</p>
          <Campo etiqueta="Motivo" ayuda="Opcional"><textarea className="entrada" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
          <Aviso>{error}</Aviso>
          <div className="acciones"><button className="boton secundario" onClick={() => setCancelando(false)}>Volver</button><button className="boton peligro" onClick={() => estado(true)}>Cancelar pedido</button></div>
        </Dialogo>
      )}
    </div>
  );
}
