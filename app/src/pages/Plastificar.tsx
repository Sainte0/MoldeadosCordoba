import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { ALTOS_PALET, PALET_DEFAULT } from '@moldeados/shared/base';
import { api, nroTicket, verDiaHora } from '../api';
import { Estado } from '../Estado';
import { BotonPedirEtiqueta } from '../EtiquetaPalet';
import type { EtiquetaFila } from './Etiquetas';
import { useVariantes } from '../datos';
import { Muestra } from '../MapleVista';
import { Aviso, Cabecera, Cargando, Confirmar } from '../ui';

// Tablet de la plastificadora: terminó un pallet → tamaño, color, alto, Confirmar. Botones grandes, nada para tipear.
// Al confirmar entra al stock y su etiqueta queda pendiente: la imprime la computadora (el iPad no llega a la impresora). La elección queda puesta para el pallet siguiente.

const POR_CAMADA = PALET_DEFAULT.ancho * PALET_DEFAULT.largo;

export interface StockPallet { varianteId: string; codigo: string; nombre: string; colorHex: string | null; maplesPorPaquete: number; alto: number; pallets: number; paquetes: number; enCarga: number }
export const useStockPallets = (enabled = true) => useQuery({ queryKey: ['stock-palets'], queryFn: () => api<StockPallet[]>('/stock-palets'), enabled });

/** soloPallet: pantalla del operario, sin salida a otras pantallas. */
export function Plastificar({ soloPallet = false }: { soloPallet?: boolean }) {
  const qc = useQueryClient();
  const { data: variantes, isLoading } = useVariantes();
  const { data: etiquetas } = useQuery({ queryKey: ['etiquetas', 'ultimas'], queryFn: () => api<EtiquetaFila[]>('/etiquetas/ultimas'), refetchInterval: 5000 });
  // La última elección queda puesta (también si se recarga la tablet): el pallet siguiente suele ser igual.
  const previa = (() => { try { return JSON.parse(localStorage.getItem('moldeados:plastificar') ?? 'null') as { tamano: 'chico' | 'grande'; color: string; alto: number } | null; } catch { return null; } })();
  const [tamano, setTamano] = useState<'chico' | 'grande' | null>(previa?.tamano ?? null);
  const [color, setColor] = useState<string | null>(previa?.color ?? null); // clave del color: '' = natural
  const [alto, setAlto] = useState<number | null>(previa?.alto ?? null);
  const [guardando, setGuardando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ultimo, setUltimo] = useState<{ numero: number; codigo: string; alto: number } | null>(null);

  if (isLoading) return <Cargando />;
  const activas = (variantes ?? []).filter((v) => v.activo);
  const colores = [...new Map(activas.filter((v) => v.tamano === tamano).map((v) => [v.color ?? '', v])).values()];
  const variante = activas.find((v) => v.tamano === tamano && (v.color ?? '') === color);
  const paquetes = alto ? POR_CAMADA * alto : 0;

  const confirmar = async () => {
    if (!variante || !alto) return;
    setError(null); setGuardando(true); setConfirmando(false);
    try {
      const p = await api<{ id: string; numero: number }>('/palets/plastificado', { method: 'POST', body: { varianteId: variante.id, alto } });
      try { localStorage.setItem('moldeados:plastificar', JSON.stringify({ tamano, color, alto })); } catch { /* sin almacenamiento */ }
      setUltimo({ numero: p.numero, codigo: variante.codigo, alto });
      void qc.invalidateQueries({ queryKey: ['stock-palets'] });
      void qc.invalidateQueries({ queryKey: ['palets'] });
      void qc.invalidateQueries({ queryKey: ['etiquetas'] });
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar el pallet'); }
    setGuardando(false);
  };

  return (
    <div className="ancho plastificar">
      <Cabecera titulo="Pallet terminado" bajada="Tocá tamaño, color y alto, y confirmá. Entra al stock y la etiqueta sale por la impresora de acá." />

      <section className="tecla-grupo" aria-label="Tamaño">
        <h3>1 · Tamaño</h3>
        <div className="teclas">
          {(['chico', 'grande'] as const).map((t) => (
            <button key={t} type="button" className="tecla" aria-pressed={tamano === t} onClick={() => { setTamano(t); setColor(null); }}>{t === 'chico' ? 'Chico' : 'Grande'}</button>
          ))}
        </div>
      </section>

      <section className="tecla-grupo" aria-label="Color">
        <h3>2 · Color</h3>
        <div className="teclas">
          {tamano ? colores.map((v) => (
            <button key={v.color ?? ''} type="button" className="tecla" aria-pressed={color === (v.color ?? '')} onClick={() => setColor(v.color ?? '')}>
              <Muestra color={v.colorHex} grande /> {v.color ?? 'Natural'}
            </button>
          )) : <p className="tenue">Primero el tamaño.</p>}
        </div>
      </section>

      <section className="tecla-grupo" aria-label="Alto">
        <h3>3 · Alto</h3>
        <div className="teclas cuatro">
          {ALTOS_PALET.map((a) => <button key={a} type="button" className="tecla numero" aria-pressed={alto === a} onClick={() => setAlto(a)}>{a}</button>)}
        </div>
      </section>

      <Aviso>{error}</Aviso>
      <button type="button" className="boton primario tecla-confirmar" disabled={!variante || !alto || guardando} onClick={() => setConfirmando(true)}>
        {guardando ? 'Cargando…' : variante && alto ? `4 · Confirmar ${variante.codigo} de ${alto} (${(paquetes * variante.maplesPorPaquete).toLocaleString('es-AR')} maples)` : '4 · Confirmar'}
      </button>

      {/* Doble seguridad: lo que se va a cargar, en grande, antes de que entre al stock. */}
      {confirmando && variante && alto && (
        <Confirmar titulo="¿Cargar este pallet?" texto="Sí, cargar" onSi={confirmar} onNo={() => setConfirmando(false)}>
          <div className="confirmar-pallet">
            <Muestra color={variante.colorHex} grande />
            <div><b>{variante.codigo} de {alto}</b><span>{variante.nombre} · {paquetes} paquetes · {(paquetes * variante.maplesPorPaquete).toLocaleString('es-AR')} maples</span></div>
          </div>
        </Confirmar>
      )}
      {ultimo && (
        <section className="hoja relleno ultimo-pallet">
          <div className="aviso ok" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <CheckCircle2 size={22} aria-hidden /> Pallet {nroTicket(ultimo.numero)} en stock: {ultimo.codigo} de {ultimo.alto}.
          </div>
          <p>La etiqueta sale por la impresora de acá. Fijate que diga <b>{nroTicket(ultimo.numero)}</b> y pegala en el film.</p>
          {!soloPallet && <div className="acciones"><Link to={`/palets/${ultimo.numero}`} className="boton fantasma">Ver pallet</Link></div>}
        </section>
      )}
      {/* Quien carga está al lado de la impresora: ve cómo va cada etiqueta y, si no salió bien, la pide de nuevo. */}
      {!!etiquetas?.length && (
        <section className="hoja" aria-label="Etiquetas de los últimos pallets">
          <div className="fila"><div><h3>Etiquetas de los últimos pallets</h3><span className="chico tenue">¿No salió o salió mal? Pedila de nuevo.</span></div></div>
          {etiquetas.some((e) => e.demorada) && <div className="aviso alerta demoradas" role="status">Hay etiquetas que todavía no salieron. Fijate que la computadora esté prendida, con el sistema abierto. Cuando vuelva, salen solas.</div>}
          {etiquetas.map((e) => (
            <div key={e.id} className="fila">
              <div className="con-muestra">
                <Muestra color={e.colorHex} />
                <div>
                  <div className="principal">N.º {nroTicket(e.numero)} · {e.codigo} de {e.alto}</div>
                  <div className="chico tenue">{e.pendiente ? (e.demorada ? 'Hace más de un minuto que espera' : e.impresaAt ? 'Pedida de nuevo: sale por la impresora de acá' : 'Sale por la impresora de acá') : `Impresa el ${verDiaHora(e.impresaAt!)}`}</div>
                </div>
              </div>
              {e.pendiente ? <Estado nivel="atencion">Pendiente</Estado> : <div className="etiqueta-acciones"><Estado nivel="ok">Impresa</Estado><BotonPedirEtiqueta id={e.id} texto="Pedir de nuevo" /></div>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export function porMaple(stock: StockPallet[]) {
  const m = new Map<string, StockPallet[]>();
  for (const s of stock) m.set(s.varianteId, [...(m.get(s.varianteId) ?? []), s]);
  return [...m.values()];
}
