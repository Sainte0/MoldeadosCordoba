import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { Printer, RotateCcw } from 'lucide-react';
import { COLOR_CARTON } from '@moldeados/shared/base';
import { api, nroTicket, verDiaHora } from './api';
import { useEmpresa } from './datos';
import { Aviso, Dialogo } from './ui';

/**
 * Medida del rollo de etiquetas, en milímetros. Es el ÚNICO lugar donde se cambia: la hoja, el texto y el QR se
 * acomodan solos. Tiene que coincidir con el papel elegido en el driver de la impresora.
 */
export const ETIQUETA_MM = { ancho: 100, alto: 150 };

export interface DatosEtiqueta {
  id: string; numero: number; codigo: string; variante: string; colorHex: string | null; alto: number; paquetes: number; maplesPorPaquete: number;
  armadoAt: string; destino?: string | null; producido?: string[] | null;
}

const verDia = (iso: string) => iso.split('-').reverse().join('/');

/**
 * La etiqueta que se pega en el film: maple, alto, maples, fecha y hora de carga, número de pallet y un QR único
 * (lleva a la ficha del pallet; la pistola de la zona de carga lee el número de ahí).
 */
export function EtiquetaPalet({ p, onLista, onError }: { p: Omit<DatosEtiqueta, 'id'>; onLista?: () => void; onError?: (e: unknown) => void }) {
  const { data: empresa, isLoading } = useEmpresa();
  const [qr, setQr] = useState('');
  useEffect(() => {
    // margin 4: el borde blanco que pide la norma del QR para que la pistola lo lea.
    // Se baja recién al mostrar una etiqueta: la pantalla de inicio importa este archivo y no la usa.
    import('qrcode').then((m) => m.default.toString(`${window.location.origin}/palets/${p.numero}`, { type: 'svg', margin: 4, errorCorrectionLevel: 'M' })).then(setQr).catch((e) => { setQr(''); onError?.(e); });
  }, [p.numero]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (qr && !isLoading) onLista?.(); }, [qr, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps
  const fechas = p.producido ?? [];
  const desde = fechas[0], hasta = fechas[fechas.length - 1];
  return (
    <article className="etiqueta" aria-label="Etiqueta del pallet" style={{ aspectRatio: `${ETIQUETA_MM.ancho} / ${ETIQUETA_MM.alto}` }}>
      <div className="etiqueta-cuerpo">
        <div className="franja" style={{ background: p.colorHex ?? COLOR_CARTON }} />
        <div className="etiqueta-cabeza">
          <div>
            <div className={`codigo${p.codigo.length > 8 ? ' largo' : ''}`}>{p.codigo}</div>
            <div className="nombre">{p.variante} · {p.alto} de alto</div>
          </div>
          <img src="/logo.webp" alt={empresa?.razonSocial ?? ''} />
        </div>
        <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="datos">
          <div>Pallet<b>{nroTicket(p.numero)}</b></div>
          <div>Alto<b>{p.alto}</b></div>
          <div>Maples<b>{(p.paquetes * p.maplesPorPaquete).toLocaleString('es-AR')}</b></div>
          <div>Cargado<b>{verDiaHora(p.armadoAt)}</b></div>
          {desde && hasta && <div className="entero">Producido<b>{verDia(desde)}{desde !== hasta ? ` al ${verDia(hasta)}` : ''}</b></div>}
          {p.destino && <div className="entero">Para<b>{p.destino}</b></div>}
        </div>
        {empresa && <div className="empresa">{empresa.razonSocial} · {[empresa.direccion, empresa.telefono].filter(Boolean).join(' · ')}</div>}
      </div>
    </article>
  );
}

/** Hay una etiqueta camino a la impresora: con dos a la vez saldrían juntas en la misma impresión. */
export const imprimiendoEtiqueta = () => !!document.querySelector('.hoja-etiqueta');

/** Cómo terminó: `tomada` false = la imprimió otra computadora. `ms` = cuánto estuvo abierta la impresión. */
export interface FinEtiqueta { tomada: boolean; ms: number; error?: unknown }

/**
 * Lo único que sale al imprimir: una hoja del tamaño exacto de la etiqueta. Cuelga del body, fuera de la app.
 * `tomar` se llama con la etiqueta ya armada, justo antes de imprimir: si contesta false, no se imprime.
 */
export function HojaEtiqueta({ p, tomar, onFin }: { p: DatosEtiqueta; tomar?: () => Promise<boolean>; onFin: (r: FinEtiqueta) => void }) {
  const hoja = useRef<HTMLDivElement>(null);
  const [lista, setLista] = useState(false);
  useEffect(() => {
    if (!lista) return;
    let vigente = true;
    void (async () => {
      // No se usa decode(): con la ventana minimizada puede no contestar nunca.
      await Promise.all([...hoja.current!.querySelectorAll('img')].map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r; })));
      if (!vigente) return;
      try {
        if (tomar && !(await tomar())) return onFin({ tomada: false, ms: 0 });
      } catch (error) { return onFin({ tomada: false, ms: 0, error }); }
      const inicio = Date.now();
      if (hoja.current) window.print(); // si se fueron de la pantalla justo acá, ya no hay hoja: saldría la app entera
      onFin({ tomada: true, ms: Date.now() - inicio });
    })();
    return () => { vigente = false; };
  }, [lista]); // eslint-disable-line react-hooks/exhaustive-deps
  const { ancho, alto } = ETIQUETA_MM;
  return createPortal(
    <div className="hoja-etiqueta" ref={hoja}>
      {/* 1 mm menos de alto que la hoja: el redondeo del driver no llega a abrir una segunda etiqueta. */}
      <style>{`@media print { @page { size: ${ancho}mm ${alto}mm; margin: 0; } .hoja-etiqueta .etiqueta { width: ${ancho}mm; height: ${alto - 1}mm; } }`}</style>
      <EtiquetaPalet p={p} onLista={() => setLista(true)} onError={(error) => onFin({ tomada: false, ms: 0, error })} />
    </div>,
    document.body,
  );
}

const refrescar = (qc: QueryClient) => Promise.all([qc.invalidateQueries({ queryKey: ['etiquetas'] }), qc.invalidateQueries({ queryKey: ['palet'] })]);

/** Pide la etiqueta para esta computadora. `clave`: al reintentar sin señal, el servidor contesta lo mismo que la primera vez. */
export const tomarEtiqueta = (id: string, clave?: string) => api<{ tomada: boolean }>(`/palets/${id}/tomar-etiqueta`, { method: 'POST', clave }).then((r) => r.tomada);

/**
 * La manda a la impresora y queda como impresa. El navegador no avisa si salió, y la impresora está lejos de quien imprime:
 * si salió mal, la pide de nuevo quien está al lado (BotonPedirEtiqueta).
 */
export function BotonEtiqueta({ p, pendiente, texto, className }: { p: DatosEtiqueta; pendiente: boolean; texto: string; className: string }) {
  const qc = useQueryClient();
  const [imprimiendo, setImprimiendo] = useState(false);
  const [error, setError] = useState<{ titulo: string; texto: string } | null>(null);
  const imprimir = () => (imprimiendoEtiqueta() ? setError({ titulo: 'Esperá unos segundos', texto: 'Se está imprimiendo otra etiqueta. Probá de nuevo en un momento.' }) : setImprimiendo(true));
  const fin = async (r: FinEtiqueta) => {
    const motivo = (e: unknown) => (e instanceof Error ? e.message : 'Probá de nuevo.');
    if (r.error) setError({ titulo: 'No se imprimió', texto: motivo(r.error) });
    else if (!r.tomada) setError({ titulo: 'Ya la mandaron a imprimir', texto: `La etiqueta del pallet ${nroTicket(p.numero)} salió desde otra computadora. Si no está en plastificado, buscala en Impresas y tocá "Reimprimir".` });
    else if (!pendiente) {
      try { await api(`/palets/${p.id}/etiqueta-impresa`, { method: 'POST' }); } catch (e) { setError({ titulo: 'No quedó anotada la reimpresión', texto: motivo(e) }); }
    }
    setImprimiendo(false);
    await refrescar(qc);
  };
  return (
    <>
      <button type="button" className={className} disabled={imprimiendo} onClick={imprimir}><Printer size={18} aria-hidden /> {texto}</button>
      {imprimiendo && <HojaEtiqueta p={p} tomar={pendiente ? () => tomarEtiqueta(p.id) : undefined} onFin={fin} />}
      {error && (
        <Dialogo titulo={error.titulo} onCerrar={() => setError(null)}>
          <p>{error.texto}</p>
          <div className="acciones"><button type="button" className="boton primario" onClick={() => setError(null)}>Entendido</button></div>
        </Dialogo>
      )}
    </>
  );
}

/** Desde el iPad, al lado de la impresora: no salió o salió mal → vuelve a la lista de pendientes. */
export function BotonPedirEtiqueta({ id, texto }: { id: string; texto: string }) {
  const qc = useQueryClient();
  const [pidiendo, setPidiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pedir = async () => {
    setPidiendo(true); setError(null);
    try { await api(`/palets/${id}/pedir-etiqueta`, { method: 'POST' }); await refrescar(qc); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo pedir'); }
    setPidiendo(false);
  };
  return <div><button type="button" className="boton secundario" disabled={pidiendo} onClick={pedir}><RotateCcw size={18} aria-hidden /> {texto}</button><Aviso>{error}</Aviso></div>;
}
