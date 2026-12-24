import { describe, expect, it } from 'vitest';
import { etiquetasNuevas } from '@moldeados/shared';

describe('qué etiquetas se avisan', () => {
  interface E { id: string; impresaAt: string | null }
  const e = (id: string, impresaAt: string | null = null): E => ({ id, impresaAt });
  const ids = (l: { id: string }[]) => l.map((x) => x.id);

  it('la carga inicial no avisa; una nueva sí, y una sola vez', () => {
    let r = etiquetasNuevas(null, [e('a'), e('b')]);
    expect(r.nuevas).toEqual([]);
    r = etiquetasNuevas(r.vistas, [e('a'), e('b'), e('c')]);
    expect(ids(r.nuevas)).toEqual(['c']);
    expect(etiquetasNuevas(r.vistas, [e('a'), e('b'), e('c')]).nuevas).toEqual([]);
  });

  it('si no había ninguna al entrar, la primera avisa; varias juntas salen en un solo aviso', () => {
    const r = etiquetasNuevas<E>(null, []);
    expect(ids(etiquetasNuevas(r.vistas, [e('a'), e('b'), e('c')]).nuevas)).toEqual(['a', 'b', 'c']);
  });

  it('pedida de nuevo vuelve a avisar, aunque entre dos consultas se haya impreso y pedido', () => {
    let r = etiquetasNuevas<E>(null, []);
    r = etiquetasNuevas(r.vistas, [e('a')]);
    r = etiquetasNuevas(r.vistas, [e('a', '2026-12-24T14:00:00.000Z')]);
    expect(ids(r.nuevas)).toEqual(['a']);
    r = etiquetasNuevas(r.vistas, []); // impresa otra vez
    expect(ids(etiquetasNuevas(r.vistas, [e('a', '2026-12-24T15:00:00.000Z')]).nuevas)).toEqual(['a']);
  });
});
