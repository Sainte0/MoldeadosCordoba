import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { db } from '../src/db.js';
import { firmar, invalidarPermisos } from '../src/lib/auth.js';

describe('etiquetas por imprimir (moldeados_test)', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let enc: string, op: string, v: string;
  const pedir = (quien: string, method: 'GET' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url: `/api${url}`, headers: { authorization: `Bearer ${firmar({ usuarioId: quien, rol: 'operario' })}` }, payload })
      .then((r) => ({ status: r.statusCode, data: r.json().data }));
  const numeros = async (estado: string) => (await pedir(enc, 'GET', `/etiquetas?estado=${estado}`)).data.map((x: { numero: number }) => Number(x.numero));
  const pallet = async (alto = 7) => (await pedir(op, 'POST', '/palets/plastificado', { varianteId: v, alto })).data as { id: string; numero: number };

  beforeEach(async () => {
    app ??= await buildApp();
    await db.raw('truncate palet_lotes, palets, variantes, maquinas, auditoria, rol_permisos, usuarios cascade');
    invalidarPermisos();
    [{ id: enc }] = await db('usuarios').insert({ nombre: 'Lorena', usuario: 'lorena', password_hash: 'x', rol: 'encargado' }).returning('id');
    [{ id: op }] = await db('usuarios').insert({ nombre: 'Operario', usuario: 'operario', password_hash: 'x', rol: 'operario' }).returning('id');
    const [{ id: maq }] = await db('maquinas').insert({ codigo: 'MP-1', nombre: 'Chica' }).returning('id');
    [{ id: v }] = await db('variantes').insert({ codigo: 'MCH-ROJ', nombre: 'Chico rojo', tamano: 'chico', color: 'Rojo', maquina_id: maq }).returning('id');
  });
  afterAll(async () => { await app?.close(); await db.destroy(); });

  it('el pallet del operario queda pendiente; el encargado la imprime (quién y cuándo) y la puede reimprimir', async () => {
    const a = await pallet(), b = await pallet(6);
    expect(await numeros('pendientes')).toEqual([a.numero, b.numero]);
    expect((await pedir(enc, 'POST', `/palets/${a.id}/etiqueta-impresa`)).status).toBe(200);
    expect(await numeros('pendientes')).toEqual([b.numero]);
    const [impresa] = (await pedir(enc, 'GET', '/etiquetas?estado=impresas')).data;
    expect(impresa).toMatchObject({ numero: a.numero, impresaPor: 'Lorena' });
    expect(Date.now() - new Date(impresa.impresaAt).getTime()).toBeLessThan(60_000);
    expect((await pedir(enc, 'POST', `/palets/${a.id}/etiqueta-impresa`)).status).toBe(200);
    expect(await db('auditoria').where({ entidad_id: a.id }).whereNotNull('motivo').orderBy('created_at').pluck('motivo')).toEqual(['Etiqueta impresa', 'Etiqueta reimpresa']);
  });

  it('el operario no ve la lista ni marca etiquetas, aunque cargue pallets', async () => {
    const a = await pallet();
    expect((await pedir(op, 'GET', '/etiquetas')).status).toBe(403);
    expect((await pedir(op, 'POST', `/palets/${a.id}/etiqueta-impresa`)).status).toBe(403);
    expect(await numeros('pendientes')).toEqual([a.numero]);
  });

  it('el operario ve cómo va su etiqueta y la pide de nuevo: vuelve a pendiente para el encargado', async () => {
    const a = await pallet();
    const ultimas = async () => (await pedir(op, 'GET', '/etiquetas/ultimas')).data.map((x: { pendiente: boolean }) => x.pendiente);
    expect(await ultimas()).toEqual([true]);
    await pedir(enc, 'POST', `/palets/${a.id}/etiqueta-impresa`);
    expect(await ultimas()).toEqual([false]);
    for (let i = 0; i < 2; i++) expect((await pedir(op, 'POST', `/palets/${a.id}/pedir-etiqueta`)).status).toBe(200); // dos toques = un pedido
    expect(await numeros('pendientes')).toEqual([a.numero]);
    expect(await numeros('impresas')).toEqual([]);
    expect(await db('auditoria').where({ entidad_id: a.id, motivo: 'Etiqueta pedida de nuevo' })).toHaveLength(1);
    await db('usuarios').where({ id: op }).update({ rol: 'administracion' }); // solo mira producción
    expect((await pedir(op, 'POST', `/palets/${a.id}/pedir-etiqueta`)).status).toBe(403);
  });

  it('dos computadoras la toman a la vez: solo una la imprime, y pedida de nuevo se vuelve a tomar', async () => {
    const a = await pallet();
    const tomar = () => Promise.all(Array.from({ length: 6 }, () => pedir(enc, 'POST', `/palets/${a.id}/tomar-etiqueta`)));
    const tomadas = (rs: { data: { tomada: boolean } }[]) => rs.filter((r) => r.data.tomada).length;
    expect((await pedir(op, 'POST', `/palets/${a.id}/tomar-etiqueta`)).status).toBe(403);
    expect(tomadas(await tomar())).toBe(1);
    expect(await numeros('pendientes')).toEqual([]);
    await pedir(op, 'POST', `/palets/${a.id}/pedir-etiqueta`);
    expect(tomadas(await tomar())).toBe(1);
    expect(await db('auditoria').where({ entidad_id: a.id }).whereIn('motivo', ['Etiqueta impresa', 'Etiqueta reimpresa'])).toHaveLength(2);
  });

  it('el iPad sabe si la etiqueta espera hace más de un minuto', async () => {
    const a = await pallet();
    const demorada = async () => (await pedir(op, 'GET', '/etiquetas/ultimas')).data[0].demorada;
    expect(await demorada()).toBe(false);
    await db('palets').where({ id: a.id }).update({ updated_at: db.raw("now() - interval '61 seconds'") });
    expect(await demorada()).toBe(true);
    await pedir(enc, 'POST', `/palets/${a.id}/tomar-etiqueta`);
    expect(await demorada()).toBe(false);
  });

  it('los pallets de antes no aparecen, y un anulado sale de la lista y no se marca', async () => {
    await db('palets').insert({ variante_id: v, ancho: 3, largo: 2, alto: 7, paquetes: 42, usuario_id: op }); // como quedan los existentes al migrar
    const a = await pallet();
    await db('palets').where({ id: a.id }).update({ anulado_at: db.fn.now(), anulado_por: enc, motivo_anulacion: 'mal cargado' });
    expect(await numeros('pendientes')).toEqual([]);
    expect((await pedir(enc, 'POST', `/palets/${a.id}/etiqueta-impresa`)).status).toBe(409);
    expect((await pedir(op, 'POST', `/palets/${a.id}/pedir-etiqueta`)).status).toBe(409);
    expect((await pedir(op, 'GET', '/etiquetas/ultimas')).data).toEqual([]);
  });
});
