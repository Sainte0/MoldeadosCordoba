import { Suspense, useEffect, useState } from 'react';
import { cargar, Recuperar } from './Recuperar';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { BellRing, CircleHelp, Home, LogOut, Menu, QrCode, Search, X } from 'lucide-react';
import { AJUSTES, AREAS, enArea, registrarRuta, tareasDe, type Area } from './navegacion';
import { Reloj } from './Reloj';
import { ColaPendiente } from './ColaPendiente';
import { useCola } from './cola';
import { Dialogo } from './ui';
import { precargar } from './persistencia';
import { useQueryClient } from '@tanstack/react-query';
import { LABEL_ROL, type Modulo } from '@moldeados/shared/base';
import { useSesion } from './api';
import { Login } from './pages/Login';
import { Campana } from './Campana';
import { Recorrido } from './Recorrido';
import { AvisoEtiquetas, EtiquetasDetenidas, useImprime } from './AvisoEtiquetas';
import { useAvisosEnVivo, type AvisoVivo } from './vivo';
import { desactivarPush, reafirmarPush } from './push';
import { Inicio } from './pages/Inicio';
import { EN_PRUEBA } from './prueba';

// El buscador (con el texto de todas las guías) se baja recién la primera vez que se abre.
const BuscadorGlobal = cargar(() => import('./BuscadorGlobal').then((m) => ({ default: m.BuscadorGlobal })));
// Cada pantalla baja su código recién cuando se abre: el primer ingreso (login + inicio) queda liviano.
const Pesaje = cargar(() => import('./pages/Pesaje').then((m) => ({ default: m.Pesaje })));
const NuevaCompra = cargar(() => import('./pages/NuevaCompra').then((m) => ({ default: m.NuevaCompra })));
const Compras = cargar(() => import('./pages/Compras').then((m) => ({ default: m.Compras })));
const CompraDetalle = cargar(() => import('./pages/CompraDetalle').then((m) => ({ default: m.CompraDetalle })));
const Proveedores = cargar(() => import('./pages/Proveedores').then((m) => ({ default: m.Proveedores })));
const Materias = cargar(() => import('./pages/Materias').then((m) => ({ default: m.Materias })));
const Equipo = cargar(() => import('./pages/Equipo').then((m) => ({ default: m.Equipo })));
const Registro = cargar(() => import('./pages/Registro').then((m) => ({ default: m.Registro })));
const Produccion = cargar(() => import('./pages/Produccion').then((m) => ({ default: m.Produccion })));
const NuevoParte = cargar(() => import('./pages/NuevoParte').then((m) => ({ default: m.NuevoParte })));
const ParteDetalle = cargar(() => import('./pages/ParteDetalle').then((m) => ({ default: m.ParteDetalle })));
const Palets = cargar(() => import('./pages/Palets').then((m) => ({ default: m.Palets })));
const NuevoPalet = cargar(() => import('./pages/NuevoPalet').then((m) => ({ default: m.NuevoPalet })));
const Escanear = cargar(() => import('./pages/Escanear').then((m) => ({ default: m.Escanear })));
const PaletDetalle = cargar(() => import('./pages/PaletDetalle').then((m) => ({ default: m.PaletDetalle })));
const Etiquetas = cargar(() => import('./pages/Etiquetas').then((m) => ({ default: m.Etiquetas })));
const Maples = cargar(() => import('./pages/Maples').then((m) => ({ default: m.Maples })));
const Ventas = cargar(() => import('./pages/Ventas').then((m) => ({ default: m.Ventas })));
const VentaDetalle = cargar(() => import('./pages/VentaDetalle').then((m) => ({ default: m.VentaDetalle })));
const Clientes = cargar(() => import('./pages/Clientes').then((m) => ({ default: m.Clientes })));
const Precios = cargar(() => import('./pages/Precios').then((m) => ({ default: m.Precios })));
const Cuentas = cargar(() => import('./pages/Cuentas').then((m) => ({ default: m.Cuentas })));
const CuentaDetalle = cargar(() => import('./pages/CuentaDetalle').then((m) => ({ default: m.CuentaDetalle })));
const NuevoMovimiento = cargar(() => import('./pages/NuevoMovimiento').then((m) => ({ default: m.NuevoMovimiento })));
const Tablero = cargar(() => import('./pages/Tablero').then((m) => ({ default: m.Tablero })));
const Gastos = cargar(() => import('./pages/Gastos').then((m) => ({ default: m.Gastos })));
const NuevoGasto = cargar(() => import('./pages/NuevoGasto').then((m) => ({ default: m.NuevoGasto })));
const Caja = cargar(() => import('./pages/Caja').then((m) => ({ default: m.Caja })));
const Ayuda = cargar(() => import('./pages/Ayuda').then((m) => ({ default: m.Ayuda })));
const Pedidos = cargar(() => import('./pages/Pedidos').then((m) => ({ default: m.Pedidos })));
const NuevoPedido = cargar(() => import('./pages/Pedidos').then((m) => ({ default: m.NuevoPedido })));
const PedidoDetalleVista = cargar(() => import('./pages/Pedidos').then((m) => ({ default: m.PedidoDetalleVista })));
const Importar = cargar(() => import('./pages/Importar').then((m) => ({ default: m.Importar })));
const Agenda = cargar(() => import('./pages/Agenda').then((m) => ({ default: m.Agenda })));
const NuevoRecordatorio = cargar(() => import('./pages/Agenda').then((m) => ({ default: m.NuevoRecordatorio })));
const Plastificar = cargar(() => import('./pages/Plastificar').then((m) => ({ default: m.Plastificar })));
const Ordenes = cargar(() => import('./pages/Ordenes').then((m) => ({ default: m.Ordenes })));
const NuevaOrden = cargar(() => import('./pages/Ordenes').then((m) => ({ default: m.NuevaOrden })));
const OrdenCarga = cargar(() => import('./pages/Ordenes').then((m) => ({ default: m.OrdenCarga })));
const Choferes = cargar(() => import('./pages/Choferes').then((m) => ({ default: m.Choferes })));
const Exportar = cargar(() => import('./pages/Exportar').then((m) => ({ default: m.Exportar })));

function Marca() {
  return (
    <div className="marca">
      <img className="marca-logo" src="/logo.webp" width={34} height={33} alt="" style={{ borderRadius: 7 }} />
      {/* Sobre el navy del iPhone, la marca en blanco sin el cuadrado (redibujada del logo de su web). */}
      <img className="marca-trazo" src="/marca-blanca.svg" width={38} height={31} alt="" />
      <div><b>Moldeados Córdoba</b><small>Planta y administración</small></div>
    </div>
  );
}

export function App() {
  const { sesion, salir, puede } = useSesion();
  const imprime = useImprime();
  const [abierto, setAbierto] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [confirmarSalir, setConfirmarSalir] = useState(false);
  const pendientes = useCola().filter((x) => !x.error && x.usuarioId === sesion?.usuario.id).length;
  const qc = useQueryClient();
  // Al entrar (y al recuperar la señal): dejar guardado lo necesario para cargar sin conexión.
  useEffect(() => {
    if (!sesion) return;
    // Un poco después de entrar: que primero cargue lo que se ve en pantalla.
    const ya = () => precargar(qc, puede);
    const t = setTimeout(ya, 1500);
    window.addEventListener('online', ya);
    return () => { clearTimeout(t); window.removeEventListener('online', ya); };
  }, [sesion?.usuario.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // ⌘K / Ctrl+K abren el buscador desde cualquier pantalla (y "/" si no se está escribiendo en un campo).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const escribiendo = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !escribiendo)) { e.preventDefault(); setBuscando(true); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  const location = useLocation();
  // Para que "Volver" sepa de qué pantalla se vino (ver Volver en ui.tsx).
  useEffect(() => registrarRuta(location.pathname + location.search), [location.pathname, location.search]);
  const { pathname } = location;
  useEffect(() => setAbierto(false), [pathname]);
  const ir = useNavigate();

  // Avisos en vivo: cada aviso nuevo actualiza la campana y la agenda, y asoma abajo unos segundos.
  const [asoma, setAsoma] = useState<AvisoVivo | null>(null);
  useAvisosEnVivo(!!sesion, (a) => {
    void qc.invalidateQueries({ queryKey: ['notificaciones'] });
    void qc.invalidateQueries({ queryKey: ['agenda'] });
    if (a.tipo === 'pedido') void qc.invalidateQueries({ queryKey: ['pedidos'] });
    setAsoma(a);
  }, () => void qc.invalidateQueries({ queryKey: ['notificaciones'] }));
  useEffect(() => {
    if (!asoma) return;
    const t = setTimeout(() => setAsoma(null), 7000);
    return () => clearTimeout(t);
  }, [asoma]);
  useEffect(() => { if (sesion) void reafirmarPush().catch(() => {}); }, [sesion?.usuario.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const cerrarSesion = () => { void desactivarPush().finally(salir); };

  if (!sesion) return <Login />;
  const areaActual = [...AREAS, AJUSTES].find((a) => enArea(a, pathname)) ?? null;
  const p = (m: Modulo, n: 1 | 2 | 3 = 1) => puede(m, n);
  const dialogoSalir = (
    confirmarSalir && (
      <Dialogo titulo="Tenés cargas sin subir" onCerrar={() => setConfirmarSalir(false)}>
        <p>{pendientes === 1 ? 'Hay 1 carga' : `Hay ${pendientes} cargas`} guardadas en este teléfono que todavía no se subieron. Si salís, quedan guardadas y se suben la próxima vez que entres vos.</p>
        <div className="acciones">
          <button className="boton secundario" onClick={() => setConfirmarSalir(false)}>Quedarme</button>
          <button className="boton primario" onClick={() => { setConfirmarSalir(false); cerrarSesion(); }}>Salir igual</button>
        </div>
      </Dialogo>
    )
  );
  const salirOConfirmar = () => (pendientes ? setConfirmarSalir(true) : cerrarSesion());

  // Pedido del cliente (2026-12-18): el operario solo termina pallets. Sin menú ni otras pantallas: la plastificadora
  // a pantalla completa, con su nombre y Salir arriba. Lo que cargue sin señal se sigue subiendo (ColaPendiente).
  if (sesion.usuario.rol === 'operario') return (
    <div className="marco solo-pallet">
      <header className="barra-solo">
        <Marca />
        <div className="barra-solo-der">
          <Reloj />
          <span className="solo-escritorio">{sesion.usuario.nombre}</span>
          <button type="button" className="boton fantasma" onClick={salirOConfirmar}><LogOut size={18} aria-hidden /> Salir</button>
        </div>
      </header>
      {dialogoSalir}
      <Recorrido />
      <main className="contenido">
        <ColaPendiente />
        <Recuperar clave="plastificar"><Suspense fallback={<p className="tenue" role="status">Cargando…</p>}><Plastificar soloPallet /></Suspense></Recuperar>
      </main>
    </div>
  );

  return (
    // Cada sección con su color (como las apps de Apple): botones, pestañas, menú e ícono del título.
    <div className="marco" data-area={areaActual?.texto ?? 'Inicio'}>
      <div className="barra-movil">
        <Marca />
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <Reloj />
          <button type="button" className="boton icono buscar-movil" onClick={() => setBuscando(true)} aria-label="Buscar"><Search size={22} aria-hidden /></button>
          <Campana alAbrir={() => setAsoma(null)} />
          {/* En el teléfono, arriba solo lo que avisa; navegar es abajo, al alcance del pulgar (BarraInferior). */}
        </div>
      </div>
      <nav className={`lateral${abierto ? ' abierto' : ''}`} aria-label="Secciones">
        <div className="cabeza-lateral">
          <Marca />
          {abierto && <button className="boton icono" onClick={() => setAbierto(false)} aria-label="Cerrar menú"><X size={24} /></button>}
        </div>
        <div className="fila-buscar">
          <button className="abrir-buscador" onClick={() => { setAbierto(false); setBuscando(true); }}>
            <Search size={18} aria-hidden /> <span>Buscar</span> <kbd>{/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
        </div>
        <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' activo' : ''}`}><Home size={20} aria-hidden /> Hoy</NavLink>
        {[...AREAS, AJUSTES].map((area) => {
          const visibles = area.pestanas.filter((x) => p(x.modulo));
          if (!visibles.length) return null;
          return (
            <NavLink key={area.texto} to={visibles[0]!.a} data-area={area.texto} className={`nav-link${enArea(area, pathname) ? ' activo' : ''}${area === AJUSTES ? ' nav-ajustes' : ''}`}>
              <area.icono size={20} aria-hidden /> {area.texto}
            </NavLink>
          );
        })}
        <NavLink to={`/ayuda?desde=${encodeURIComponent(pathname === '/ayuda' ? '' : pathname)}`} className={() => `nav-link${pathname === '/ayuda' ? ' activo' : ''}`}><CircleHelp size={20} aria-hidden /> Ayuda</NavLink>
        {imprime ? <AvisoEtiquetas /> : <EtiquetasDetenidas>Tu usuario no imprime etiquetas. Tiene que entrar quien las imprime.</EtiquetasDetenidas>}
        <div className="nav-pie">
          <Reloj conFecha />
          <div>{sesion.usuario.nombre}</div>
          <div>{LABEL_ROL[sesion.usuario.rol]}</div>
          <button onClick={salirOConfirmar}><LogOut size={16} aria-hidden /> Salir</button>
        </div>
      </nav>
      {buscando && <Recuperar clave="buscar"><Suspense fallback={null}><BuscadorGlobal abierto onCerrar={() => setBuscando(false)} /></Suspense></Recuperar>}
      {dialogoSalir}
      <Recorrido />
      {asoma && (
        <button className="toast" role="status" onClick={() => { setAsoma(null); if (asoma.ruta) ir(asoma.ruta); }}>
          <BellRing size={22} aria-hidden />
          <span><b>{asoma.titulo}</b>{asoma.detalle && <small>{asoma.detalle}</small>}</span>
          <X size={18} aria-hidden />
        </button>
      )}
      <main className="contenido">
        <div className="barra-arriba" aria-label="Avisos">
          <Campana alAbrir={() => setAsoma(null)} />
        </div>
        <ColaPendiente />
        <Pestanas path={pathname} puede={p} />
        <Recuperar clave={pathname}>
        <Suspense fallback={<p className="tenue" role="status">Cargando…</p>}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          {p('compras', 2) && <Route path="/pesaje" element={<Pesaje />} />}
          {p('compras', 2) && <Route path="/compras/nueva" element={<NuevaCompra />} />}
          {p('compras') && <Route path="/compras" element={<Compras />} />}
          {p('compras') && <Route path="/compras/:id" element={<CompraDetalle />} />}
          {p('tablero') && <Route path="/tablero" element={<Tablero />} />}
          {p('gastos') && <Route path="/egresos" element={<Gastos />} />}
          {p('gastos', 2) && <Route path="/egresos/nuevo" element={<NuevoGasto />} />}
          {/* Direcciones viejas (antes se llamaban gastos): siguen andando. */}
          <Route path="/gastos" element={<Navigate to={`/egresos${location.search}`} replace />} />
          <Route path="/gastos/nuevo" element={<Navigate to="/egresos/nuevo" replace />} />
          {p('gastos') && <Route path="/caja" element={<Caja />} />}
          {/* La venta sale de la orden de venta (pedido 01): el link viejo de "Vender palets" lleva ahí. */}
          <Route path="/ventas/nueva" element={<Navigate to={EN_PRUEBA ? '/pedidos' : '/ordenes/nueva'} replace />} />
          {p('ventas') && <Route path="/ventas" element={<Ventas />} />}
          {(p('ventas') || p('carga')) && <Route path="/pedidos" element={<Pedidos />} />}
          {p('ventas', 2) && <Route path="/pedidos/nuevo" element={<NuevoPedido />} />}
          {(p('ventas') || p('carga')) && <Route path="/pedidos/:id" element={<PedidoDetalleVista />} />}
          {p('ventas') && <Route path="/ventas/:id" element={<VentaDetalle />} />}
          {p('ventas') && <Route path="/clientes" element={<Clientes />} />}
          {p('ventas') && <Route path="/precios" element={<Precios />} />}
          {p('cuentas') && <Route path="/cuentas" element={<Cuentas />} />}
          {p('cuentas') && <Route path="/cuentas/:de/:id" element={<CuentaDetalle />} />}
          {p('cuentas', 2) && <Route path="/dinero/nuevo" element={<NuevoMovimiento />} />}
          {p('produccion') && <Route path="/produccion" element={<Produccion />} />}
          {p('produccion', 2) && <Route path="/produccion/nuevo" element={<NuevoParte />} />}
          {p('produccion') && <Route path="/produccion/:id" element={<ParteDetalle />} />}
          {p('produccion') && <Route path="/palets" element={<Palets />} />}
          {p('produccion', 2) && <Route path="/palets/nuevo" element={<NuevoPalet />} />}
          {p('produccion', 2) && <Route path="/plastificar" element={<Plastificar />} />}
          {p('etiquetas') && <Route path="/etiquetas" element={<Etiquetas />} />}
          {/* Período de prueba: sin orden de venta; las cargas se abren desde el pedido (prueba.ts). */}
          {(p('ventas') || p('carga')) && <Route path="/ordenes" element={EN_PRUEBA ? <Navigate to="/pedidos" replace /> : <Ordenes />} />}
          {!EN_PRUEBA && p('ventas', 3) && <Route path="/ordenes/nueva" element={<NuevaOrden />} />}
          {(EN_PRUEBA || !p('ventas', 3)) && <Route path="/ordenes/nueva" element={<Navigate to={EN_PRUEBA ? '/pedidos' : '/ordenes'} replace />} />}
          {(p('ventas') || p('carga')) && <Route path="/ordenes/:id" element={<OrdenCarga />} />}
          {!EN_PRUEBA && p('ventas') && <Route path="/choferes" element={<Choferes />} />}
          {/* El QR del palet: cualquiera con usuario lo abre; lo que ve depende de sus permisos. */}
          {/* Sin permiso para cargar, "…/nuevo" no tiene que caer en la ficha de detalle (pediría el registro "nuevo"). */}
          {([['/compras/nueva', 'compras'], ['/pedidos/nuevo', 'ventas'], ['/produccion/nuevo', 'produccion'], ['/palets/nuevo', 'produccion']] as const)
            .filter(([, m]) => !p(m, 2)).map(([r]) => <Route key={r} path={r} element={<Navigate to="/" replace />} />)}
          <Route path="/escanear" element={<Escanear />} />
          {/* La planilla del día es el inicio ("Hoy"); el link viejo lleva ahí, con su fecha. */}
          <Route path="/planilla" element={<Navigate to={`/${location.search}`} replace />} />
          <Route path="/palets/:id" element={<PaletDetalle />} />
          {p('productos') && <Route path="/maples" element={<Maples />} />}
          {p('materias') && <Route path="/materia-prima" element={<Materias />} />}
          {p('proveedores') && <Route path="/proveedores" element={<Proveedores />} />}
          {p('usuarios') && <Route path="/equipo" element={<Equipo />} />}
          {p('auditoria') && <Route path="/registro" element={<Registro />} />}
          <Route path="/ayuda" element={<Ayuda />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/agenda/nuevo" element={<NuevoRecordatorio />} />
          <Route path="/agenda/:id" element={<NuevoRecordatorio />} />
          {p('tablero') && <Route path="/exportar" element={<Exportar />} />}
          {p('tablero') && <Route path="/importar" element={<Importar />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </Recuperar>
      </main>
      <BarraInferior pathname={pathname} puede={p} onMas={() => setAbierto(true)} />
    </div>
  );
}

/** Pestañas del área, solo en las pantallas de listado (en los asistentes y detalles no distraen). */
function Pestanas({ path, puede }: { path: string; puede: (m: Modulo) => boolean }) {
  const area = [...AREAS, AJUSTES].find((x) => x.pestanas.some((t) => t.a === path));
  const visibles = area?.pestanas.filter((t) => puede(t.modulo)) ?? [];
  if (visibles.length < 2) return null;
  return (
    <nav className="pestanas subnav" aria-label={area!.texto}>
      {visibles.map((t) => <NavLink key={t.a} to={t.a} className={({ isActive }) => (isActive ? 'activa' : '')}>{t.texto}</NavLink>)}
    </nav>
  );
}

/**
 * iPhone: la navegación abajo, al alcance del pulgar (en planta se usa con una mano). Inicio, la tarea principal del
 * rol, escanear un palet, buscar y "Más" (el menú completo). En iPad y computadora no aparece: ahí está el menú lateral.
 * Se esconde dentro de los asistentes, que tienen sus propios botones abajo.
 */
function BarraInferior({ pathname, puede, onMas }: { pathname: string; puede: (m: Modulo, n?: 1 | 2 | 3) => boolean; onMas: () => void }) {
  if (/\/(nuevo|nueva)$|^\/pesaje|^\/dinero\/nuevo/.test(pathname)) return null;
  // Las dos tareas más importantes de su puesto, a los costados del escáner (al alcance del pulgar).
  const [t1, t2] = tareasDe(puede);
  const tab = (t: typeof t1) => t && <NavLink to={t.a} end className={pathname === t.a.split('?')[0] ? 'activo' : ''}><t.icono size={22} aria-hidden /><span>{t.corto}</span></NavLink>;
  return (
    <nav className="barra-inferior" aria-label="Accesos rápidos">
      <NavLink to="/" end className={({ isActive }) => (isActive ? 'activo' : '')}><Home size={22} aria-hidden /><span>Hoy</span></NavLink>
      {tab(t1)}
      <NavLink to="/escanear" className={({ isActive }) => `central${isActive ? ' activo' : ''}`}><span className="disco"><QrCode size={22} aria-hidden /></span><span>Escanear</span></NavLink>
      {tab(t2)}
      <button type="button" onClick={onMas}><Menu size={22} aria-hidden /><span>Más</span></button>
    </nav>
  );
}
