import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Modulo, Nivel, Rol } from '@moldeados/shared/base';

const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:4800') + '/api';
const CLAVE = 'moldeados_sesion';

export interface Usuario { id: string; nombre: string; usuario: string; rol: Rol; activo: boolean; email?: string | null }
type Permisos = Record<Modulo, Nivel>;
interface Sesion { token: string; usuario: Usuario; permisos: Permisos }

let token: string | null = null;
let alExpirar: () => void = () => {};

/** sinConexion: no hubo respuesta del servidor (sin señal). Es la única falla que se puede reintentar más tarde. */
export class ErrorApi extends Error {
  constructor(message: string, readonly sinConexion = false, readonly status = 0) { super(message); }
}

/** fetch a la API con el token. Devuelve `data`; si falla lanza ErrorApi con el mensaje ya pensado para el usuario. */
/** Usuario con sesión en este teléfono (para que las cargas guardadas sin señal se suban a nombre de quien las hizo). */
export const usuarioActual = () => { try { return (JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Sesion | null)?.usuario.id ?? null; } catch { return null; } };

export async function api<T>(ruta: string, opciones: { method?: string; body?: unknown; clave?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + ruta, {
      method: opciones.method ?? 'GET',
      headers: { ...(opciones.body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }), ...(opciones.clave && { 'Idempotency-Key': opciones.clave }) },
      body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
    });
  } catch {
    throw new ErrorApi('No hay conexión con el sistema. Revisá internet y probá de nuevo.', true);
  }
  const json = await res.json().catch(() => null);
  if (res.status === 401 && token) alExpirar();
  if (!res.ok) throw new ErrorApi(json?.error?.message ?? 'Algo falló. Probá de nuevo en un momento.', false, res.status);
  return json.data as T;
}

interface Ctx {
  sesion: Sesion | null;
  entrar: (usuario: string, password: string) => Promise<void>;
  salir: () => void;
  puede: (modulo: Modulo, nivel?: Nivel) => boolean;
}
const SesionCtx = createContext<Ctx | null>(null);

function leer(): Sesion | null {
  try {
    const s = localStorage.getItem(CLAVE);
    return s ? (JSON.parse(s) as Sesion) : null;
  } catch {
    return null;
  }
}

export function SesionProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(() => {
    const s = leer();
    token = s?.token ?? null;
    return s;
  });

  const guardar = (s: Sesion | null) => {
    token = s?.token ?? null;
    setSesion(s);
    try {
      if (s) localStorage.setItem(CLAVE, JSON.stringify(s));
      else localStorage.removeItem(CLAVE);
    } catch {
      /* navegador sin storage: la sesión vive mientras la pestaña esté abierta */
    }
  };

  useEffect(() => {
    alExpirar = () => guardar(null);
    // Al abrir y cada 6 h: refresca rol y permisos (si el dueño los cambió) y renueva el token de 7 días.
    const renovar = () => {
      if (token) api<Sesion>('/auth/yo').then((r) => { if (token) guardar(r); }).catch(() => {});
    };
    renovar();
    const id = setInterval(renovar, 6 * 3600_000);
    return () => clearInterval(id);
  }, []);

  const valor = useMemo<Ctx>(
    () => ({
      sesion,
      entrar: async (usuario, password) => guardar(await api<Sesion>('/auth/login', { method: 'POST', body: { usuario, password } })),
      salir: () => guardar(null),
      puede: (modulo, nivel = 1) => (sesion?.permisos[modulo] ?? 0) >= nivel,
    }),
    [sesion],
  );
  return createElement(SesionCtx.Provider, { value: valor }, children);
}

export function useSesion(): Ctx {
  const c = useContext(SesionCtx);
  if (!c) throw new Error('useSesion fuera de SesionProvider');
  return c;
}

/** Fecha de hoy en Argentina, 'YYYY-MM-DD'. */
export const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());

const fmtFecha = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmtHora = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' });
/** 'YYYY-MM-DD' (columna date) → "3 nov 2026". */
export const verFecha = (d: string) => fmtFecha.format(new Date(d + 'T00:00:00Z'));
/** timestamp → "3 nov, 14:05" en hora Argentina. */
export const verMomento = (iso: string) => fmtHora.format(new Date(iso));
const fmtDiaHora = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' });
/** timestamp → "03/11/2026 14:05" en hora Argentina. */
export const verDiaHora = (iso: string) => fmtDiaHora.format(new Date(iso)).replace(',', '');
export const nroTicket = (n: number) => String(n).padStart(6, '0');

/** Archivo protegido (comprobante) como URL local para un <img>: el navegador no manda el token en un src. */
export async function apiBlobUrl(ruta: string): Promise<string> {
  const res = await fetch(BASE + ruta, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (res.status === 401 && token) alExpirar();
  if (!res.ok) throw new ErrorApi('No pudimos abrir el comprobante.');
  return URL.createObjectURL(await res.blob());
}

/**
 * Foto del celular → JPEG de hasta 1600 px, en base64. Las fotos del iPhone pesan 3–5 MB; así quedan en ~300 KB
 * y suben rápido con el 4G de la planta.
 */
export async function comprimirFoto(archivo: File): Promise<{ mime: 'image/jpeg'; base64: string; vista: string }> {
  const img = await createImageBitmap(archivo);
  const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * escala);
  canvas.height = Math.round(img.height * escala);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const vista = canvas.toDataURL('image/jpeg', 0.8);
  return { mime: 'image/jpeg', base64: vista.split(',')[1]!, vista };
}

/** Descarga un archivo de la API con la sesión (un <a href> no manda el token). En iPhone abre "Guardar en Archivos". */
export async function descargar(ruta: string): Promise<void> {
  const res = await fetch(BASE + ruta, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (res.status === 401 && token) alExpirar();
  if (!res.ok) {
    const j = await res.json().catch(() => null);
    throw new ErrorApi(j?.error?.message ?? 'No se pudo descargar.');
  }
  const nombre = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'moldeados.csv';
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Para el stream de avisos en vivo (fetch con el token en la cabecera). */
export const apiBase = BASE;
export const tokenActual = () => token;
