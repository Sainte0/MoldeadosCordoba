import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, BellRing, Printer, TriangleAlert, X } from 'lucide-react';
import { claveEtiqueta, etiquetasNuevas } from '@moldeados/shared/base';
import { api, ErrorApi, nroTicket, useSesion, verDiaHora } from './api';
import { HojaEtiqueta, imprimiendoEtiqueta, tomarEtiqueta, type FinEtiqueta } from './EtiquetaPalet';
import type { EtiquetaFila } from './pages/Etiquetas';
import { Confirmar } from './ui';

// Las etiquetas por imprimir, en cualquier pantalla de la computadora que tiene la impresora:
// - "Imprimir solas" prendido: salen sin que nadie toque nada (ver docs/impresion-automatica.md).
// - Apagado: avisa que entró una con sonido y cartel, y con un aviso de Windows si el navegador está minimizado.

/** iPad, iPhone y Android no llegan a la impresora de etiquetas (el iPad se presenta como Mac, pero es táctil). */
export const SIN_IMPRESORA = /iPhone|iPad|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Quien puede imprimir etiquetas en este equipo: ve el botón y recibe los avisos. */
export const useImprime = () => useSesion().puede('etiquetas', 2) && !SIN_IMPRESORA;

/**
 * Una sola consulta para todas las pantallas. Donde se imprime la repite AvisoEtiquetas; el resto solo la lee.
 * Sin reintentos ni pausa sin red: con la ventana tapada, react-query los deja esperando hasta que alguien la mire.
 */
export const PENDIENTES = { retry: false, networkMode: 'always' as const, queryKey: ['etiquetas', 'pendientes'], queryFn: () => api<EtiquetaFila[]>('/etiquetas?estado=pendientes') };

const leer = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento: vale hasta recargar */ } };

// ---------- Imprimir solas: apagado de entrada, y se recuerda en esta computadora ----------
const SOLAS = 'moldeados:etiquetas-solas';
const alCambiar = (f: () => void) => {
  window.addEventListener('storage', f); window.addEventListener(SOLAS, f);
  return () => { window.removeEventListener('storage', f); window.removeEventListener(SOLAS, f); };
};
export const useSolas = () => useSyncExternalStore(alCambiar, () => leer(SOLAS) === '1');
const ponerSolas = (v: boolean) => { guardar(SOLAS, v ? '1' : ''); window.dispatchEvent(new Event(SOLAS)); };

const ENTRE_ETIQUETAS = 1500; // que la impresión anterior termine de cerrarse
const DIALOGO_ABIERTO = 8000; // directo a la impresora deberían ser pocos segundos (falta medirlo en la PC de la planta): si tardó más, había una ventana esperando
const PAUSA = 60_000;

/** Imprime de a una y en orden, y muestra siempre si está andando. Cada etiqueta se toma en el servidor antes de imprimirla: no sale dos veces. */
function ImprimirSolas({ data, dataUpdatedAt, caida }: { data?: EtiquetaFila[]; dataUpdatedAt: number; caida: boolean }) {
  const qc = useQueryClient();
  const [turno, setTurno] = useState<{ e: EtiquetaFila; clave: string } | null>(null);
  const aMedias = useRef<typeof turno>(null); // se cortó internet al tomarla: hay que insistir con la misma, quizás ya quedó tomada
  const [ultima, setUltima] = useState<{ numero: number; hora: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pausa, setPausa] = useState<number | null>(null); // n.º de pallet que abrió la ventana de impresión
  useEffect(() => { void import('qrcode').catch(() => {}); }, []); // queda bajado, por si después se corta internet
  useEffect(() => {
    if (turno || pausa !== null || imprimiendoEtiqueta()) return;
    const e = data?.[0];
    const sigue = aMedias.current ?? (e && { e, clave: crypto.randomUUID() });
    if (sigue) setTurno(sigue); else setError(null);
  }, [data, dataUpdatedAt, turno, pausa]);
  useEffect(() => {
    if (pausa === null) return;
    const t = setTimeout(() => setPausa(null), PAUSA);
    return () => clearTimeout(t);
  }, [pausa]);
  const fin = (r: FinEtiqueta) => {
    aMedias.current = r.error instanceof ErrorApi && r.error.sinConexion ? turno : null;
    setError(r.error ? (r.error instanceof ErrorApi ? r.error.message : 'No se pudo armar la etiqueta.') : null);
    if (r.tomada) setUltima({ numero: turno!.e.numero, hora: verDiaHora(new Date().toISOString()) });
    if (r.ms > DIALOGO_ABIERTO) setPausa(turno!.e.numero);
    // Con error se espera a la próxima consulta (5 s) para insistir.
    void qc.invalidateQueries({ queryKey: ['palet'] });
    setTimeout(() => { void qc.invalidateQueries({ queryKey: ['etiquetas'] }).finally(() => setTurno(null)); }, r.error ? 5000 : ENTRE_ETIQUETAS);
  };
  const ayuda = <Link to="/ayuda?desde=/etiquetas">Ver qué hacer</Link>;
  return (
    <>
      {turno && <HojaEtiqueta p={turno.e} tomar={() => tomarEtiqueta(turno.e.id, turno.clave)} onFin={fin} />}
      {pausa !== null ? (
        <div className="estado-etiquetas mal">
          <TriangleAlert size={20} aria-hidden />
          <span><b>Impresión en pausa</b><small>Se abrió la ventana de impresión: así las etiquetas no salen solas. Fijate si salió la del pallet {nroTicket(pausa)}. {ayuda}</small></span>
          <button type="button" className="boton" onClick={() => setPausa(null)}>Seguir ahora</button>
        </div>
      ) : caida || error ? (
        <div className="estado-etiquetas mal">
          <TriangleAlert size={20} aria-hidden />
          <span><b>Las etiquetas no están saliendo</b><small>{caida ? 'No hay conexión con el sistema. Revisá internet.' : error} Se reintenta solo.</small></span>
        </div>
      ) : (
        <div className="estado-etiquetas">
          <Printer size={20} aria-hidden />
          <span><b>Etiquetas: se imprimen solas</b><small>{turno && turno.e.numero !== ultima?.numero ? <>Imprimiendo la del pallet {nroTicket(turno.e.numero)}. ¿Te pide elegir la impresora? {ayuda}</> : ultima ? `Última: pallet ${nroTicket(ultima.numero)}, ${ultima.hora}` : 'Esperando el próximo pallet'}</small></span>
        </div>
      )}
    </>
  );
}

/** Donde las etiquetas salen solas pero ahora no pueden (nadie entró, o entró alguien sin permiso): que no se corte en silencio. */
export function EtiquetasDetenidas({ children }: { children: ReactNode }) {
  return useSolas() ? <div className="estado-etiquetas mal no-imprimir" role="alert"><TriangleAlert size={20} aria-hidden /><span><b>Las etiquetas no están saliendo</b><small>{children}</small></span></div> : null;
}

/** En Planta › Etiquetas: el interruptor. Si ya hay esperando, avisa cuántas van a salir. */
export function InterruptorSolas({ pendientes }: { pendientes: number }) {
  const solas = useSolas();
  const [confirmando, setConfirmando] = useState(false);
  return (
    <div className="hoja">
      <label className="fila interruptor">
        <span><b>Imprimir solas en esta computadora</b><small>Cada etiqueta sale apenas cargan el pallet, sin tocar nada. Prendelo solo en la computadora que tiene la impresora de etiquetas.</small></span>
        <input type="checkbox" role="switch" checked={solas} onChange={() => (!solas && pendientes ? setConfirmando(true) : ponerSolas(!solas))} />
      </label>
      {confirmando && (
        <Confirmar titulo={pendientes === 1 ? 'Va a salir 1 etiqueta ahora' : `Van a salir ${pendientes} etiquetas ahora`} texto="Sí, imprimir solas" onSi={() => { ponerSolas(true); setConfirmando(false); }} onNo={() => setConfirmando(false)}>
          <p>{pendientes === 1 ? 'Es la que está esperando.' : 'Son las que están esperando, una atrás de otra.'} Las próximas van a salir solas.</p>
        </Confirmar>
      )}
    </div>
  );
}

// ---------- Sonido ----------
const SILENCIO = 'moldeados:etiquetas-silencio';

let audio: AudioContext | null = null;
let habilitado = false;
/** El navegador no deja sonar hasta que la persona toca algo en la página: se habilita con el primer clic o tecla. */
function prepararSonido(): () => void {
  if (!('AudioContext' in window)) return () => {};
  const a = (audio ??= new AudioContext());
  const quitar = () => { window.removeEventListener('click', probar); window.removeEventListener('keydown', probar); };
  const probar = () => void a.resume().then(() => { if (!habilitado) { habilitado = true; void a.suspend(); } quitar(); }).catch(() => {});
  window.addEventListener('click', probar);
  window.addEventListener('keydown', probar);
  probar();
  return quitar;
}

/** Campanita de dos notas, repetida: agudas y con cuerpo para que se escuche con ruido de planta. Dura un segundo. */
async function sonar(): Promise<void> {
  const a = audio;
  if (!a) return;
  await a.resume();
  const notas = [[880, 0], [1319, 0.16], [880, 0.5], [1319, 0.66]] as const;
  notas.forEach(([hz, cuando], i) => {
    const t = a.currentTime + 0.05 + cuando;
    const o = a.createOscillator(), v = a.createGain();
    o.type = 'triangle';
    o.frequency.value = hz;
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
    v.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(v).connect(a.destination);
    o.start(t);
    o.stop(t + 0.36);
    if (i === notas.length - 1) o.onended = () => void a.suspend(); // no deja tomada la placa de sonido
  });
}

// ---------- Con dos pestañas abiertas avisa la primera que se entera; la otra solo muestra el cartel ----------
const AVISADAS = 'moldeados:etiquetas-avisadas';
function yaAvisadas(claves: string[]): boolean {
  let antes: string[] = [];
  try { antes = JSON.parse(leer(AVISADAS) ?? '[]') as string[]; } catch { /* ilegible: se empieza de nuevo */ }
  if (claves.every((c) => antes.includes(c))) return true;
  guardar(AVISADAS, JSON.stringify([...antes, ...claves].slice(-200)));
  return false;
}

const titulo = (l: EtiquetaFila[]) => (l.length > 1 ? `${l.length} etiquetas por imprimir` : l[0]?.impresaAt ? 'Pidieron de nuevo una etiqueta' : 'Etiqueta por imprimir');
const detalle = (l: EtiquetaFila[]) => (l.length === 1 ? `Pallet ${nroTicket(l[0]!.numero)} · ${l[0]!.codigo} de ${l[0]!.alto}` : `Pallets ${l.slice(0, 3).map((e) => nroTicket(e.numero)).join(', ')}${l.length > 3 ? ` y ${l.length - 3} más` : ''}`);

/** Va una sola vez, en el menú de la app, y solo para quien imprime (useImprime). */
export function AvisoEtiquetas() {
  const ir = useNavigate();
  const enLaLista = useLocation().pathname === '/etiquetas';
  const desde = useRef(Date.now());
  const vistas = useRef<Set<string> | null>(null);
  const [sinVer, setSinVer] = useState<string[]>([]);
  const solas = useSolas();
  // En segundo plano también: es cuando más hace falta. Chrome la puede espaciar hasta una por minuto en ventanas ocultas.
  const { data, dataUpdatedAt, isError } = useQuery({ ...PENDIENTES, refetchInterval: 5000, refetchIntervalInBackground: true });
  useEffect(prepararSonido, []);
  useEffect(() => {
    if (!data || dataUpdatedAt < desde.current) return; // lo guardado de antes de entrar no sirve como punto de partida
    const r = etiquetasNuevas(vistas.current, data);
    vistas.current = r.vistas;
    if (!r.nuevas.length || solas) return; // si salen solas, no hay nada que avisar
    const claves = r.nuevas.map(claveEtiqueta);
    setSinVer((s) => [...s, ...claves]);
    const suena = habilitado && !leer(SILENCIO);
    const porWindows = document.hidden && 'Notification' in window && Notification.permission === 'granted';
    if (!(suena || porWindows) || yaAvisadas(claves)) return; // una pestaña que no puede avisar no calla a la otra
    if (suena) void sonar().catch(() => {});
    if (porWindows) {
      try {
        // Si la página no pudo sonar, que suene Windows (salvo que esté silenciado).
        const n = new Notification(titulo(r.nuevas), { body: detalle(r.nuevas), icon: '/icono-512.png', silent: suena || !!leer(SILENCIO) });
        n.onclick = () => { window.focus(); ir('/etiquetas'); n.close(); };
      } catch { /* sin avisos del sistema: quedan el cartel y el sonido */ }
    }
  }, [data, dataUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (enLaLista) setSinVer([]); }, [enLaLista, data]);

  // Queda hasta que lo cierran, van a la lista o alguien las imprime.
  const lista = enLaLista || solas ? [] : (data ?? []).filter((e) => sinVer.includes(claveEtiqueta(e)));
  const cartel = (
    <div role="status" className="aviso-etiquetas no-imprimir">
      {solas && <ImprimirSolas data={data} dataUpdatedAt={dataUpdatedAt} caida={isError} />}
      {lista.length > 0 && (
        <div className="estado-etiquetas nueva">
          <Printer size={20} aria-hidden />
          <span><b>{titulo(lista)}</b><small>{detalle(lista)}</small></span>
          <button type="button" className="boton icono" onClick={() => setSinVer([])} aria-label="Cerrar aviso"><X size={18} aria-hidden /></button>
          <button type="button" className="boton" onClick={() => ir('/etiquetas')}>Ver etiquetas</button>
        </div>
      )}
    </div>
  );
  // En el menú no tapa nada. En una ventana angosta el menú está escondido: va flotando abajo.
  return window.innerWidth > 760 ? cartel : createPortal(cartel, document.body);
}

/** En Planta › Etiquetas: silenciar (se recuerda en esta computadora) y dar permiso para los avisos de Windows. */
export function ControlAvisos() {
  const [silencio, setSilencio] = useState(!!leer(SILENCIO));
  const [permiso, setPermiso] = useState(() => ('Notification' in window ? Notification.permission : 'denied'));
  const cambiar = () => { guardar(SILENCIO, silencio ? '' : '1'); setSilencio(!silencio); if (silencio) void sonar().catch(() => {}); };
  const activar = async () => {
    if (!silencio) void sonar().catch(() => {}); // el mismo clic habilita el sonido, y se escucha cómo es
    setPermiso(await Notification.requestPermission());
  };
  return (
    <div className="acciones-titulo">
      {permiso === 'default' && <button type="button" className="boton primario" onClick={activar}><BellRing size={18} aria-hidden /> Activar avisos en esta computadora</button>}
      <button type="button" className="boton secundario" onClick={cambiar}>{silencio ? <><Bell size={18} aria-hidden /> Activar el sonido</> : <><BellOff size={18} aria-hidden /> Silenciar</>}</button>
    </div>
  );
}
