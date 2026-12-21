import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { repartirCuentas } from '@moldeados/shared';
import { buildApp } from '../src/app.js';
import { db } from '../src/db.js';
import { firmar, invalidarPermisos } from '../src/lib/auth.js';
import { cancelarOrden, cargarDesdePedido, cargarPalletPlastificado, cerrarCorta, crearOrden, escanear, numeroDeEscaneo, stockPorAlto } from '../src/features/ordenes.js';
import { anularVenta, guardarPedido } from '../src/features/ventas.service.js';

describe('pedido 01: pallet de plastificadora y orden de venta con QR (moldeados_test)', () => {
  let u: string, roj: string, nat: string, cliente: string;

  beforeEach(async () => {
    await db.raw('truncate orden_palets, orden_items, ordenes, pedido_items, pedidos, chofer_clientes, choferes, movimientos_dinero, venta_items, ventas, precios_cliente, clientes, palet_lotes, palets, variantes, maquinas, auditoria, rol_permisos, usuarios cascade');
    [{ id: u }] = await db('usuarios').insert({ nombre: 'Gerente', usuario: 'gerente', password_hash: 'x', rol: 'gerente' }).returning('id');
    const [{ id: maq }] = await db('maquinas').insert({ codigo: 'MP-1', nombre: 'Chica' }).returning('id');
    [{ id: roj }] = await db('variantes').insert({ codigo: 'MCH-ROJ', nombre: 'Chico rojo', tamano: 'chico', color: 'Rojo', maquina_id: maq, precio_maple_centavos: 10000 }).returning('id');
    [{ id: nat }] = await db('variantes').insert({ codigo: 'MCH-NAT', nombre: 'Chico natural', tamano: 'chico', maquina_id: maq, precio_maple_centavos: 9000 }).returning('id');
    [{ id: cliente }] = await db('clientes').insert({ nombre: 'Granja Las Flores', condicion_pago: 'mixta', porcentaje_cuenta1: 10 }).returning('id');
  });
  let app: Awaited<ReturnType<typeof buildApp>> | undefined;
  afterAll(async () => { await app?.close(); await db.destroy(); });

  const pallet = async (varianteId: string, alto: number) => (await cargarPalletPlastificado(db, u, { varianteId, alto })).numero;
  const orden = (items: { varianteId: string; alto: number; cantidad: number }[], condicionPago: 'cuenta1' | 'cuenta2' | 'mixta' = 'mixta') =>
    crearOrden(db, u, { clienteId: cliente, choferId: null, pedidoId: null, condicionPago, porcentajeCuenta1: condicionPago === 'mixta' ? 10 : null, items, notas: null });

  it('el pallet entra al stock sin producción: 7 de alto = 42 paquetes = 2.520 maples, visto por tipo y alto', async () => {
    await pallet(roj, 7); await pallet(roj, 7); await pallet(roj, 6);
    const p = await db('palets').first('paquetes', 'ancho', 'largo');
    expect(p).toMatchObject({ paquetes: 42, ancho: 3, largo: 2 });
    expect(await db('palet_lotes').count('* as c').first()).toMatchObject({ c: 0 });
    const s = await stockPorAlto(db);
    expect(s.map((x) => [x.codigo, x.alto, x.pallets])).toEqual([['MCH-ROJ', 7, 2], ['MCH-ROJ', 6, 1]]);
  });

  it('el operario termina pallets pero no carga camiones (pedido del cliente)', async () => {
    app ??= await buildApp();
    const [{ id: op }] = await db('usuarios').insert({ nombre: 'Operario', usuario: 'operario', password_hash: 'x', rol: 'operario' }).returning('id');
    const pedir = (method: 'GET' | 'POST', url: string, payload?: object) =>
      app!.inject({ method, url: `/api${url}`, headers: { authorization: `Bearer ${firmar({ usuarioId: op, rol: 'operario' })}` }, payload }).then((r) => r.statusCode);
    expect(await pedir('POST', '/palets/plastificado', { varianteId: roj, alto: 6 })).toBe(201);
    const { id } = await orden([{ varianteId: roj, alto: 6, cantidad: 1 }]);
    const qr = String((await db('palets').first('numero')).numero);
    expect(await pedir('GET', '/ordenes')).toBe(403);
    expect(await pedir('GET', '/ordenes/1')).toBe(403);
    expect(await pedir('POST', `/ordenes/${id}/escanear`, { codigo: qr })).toBe(403);
    // Si el dueño se lo habilita en Equipo y permisos, ya puede cargar el camión.
    await db('rol_permisos').insert({ rol: 'operario', modulo: 'carga', nivel: 2 });
    invalidarPermisos();
    expect(await pedir('GET', '/ordenes')).toBe(200);
    expect(await pedir('POST', `/ordenes/${id}/escanear`, { codigo: qr })).toBe(200);
  });

  it('prueba: pedido en pallets, "Cargar camión" sin orden previa, precio $0 y cierre con menos pallets con su nota', async () => {
    await db('variantes').update({ precio_maple_centavos: 0 }); // en la prueba todos los maples a $0
    const p = await guardarPedido(db, u, { clienteId: cliente, fechaEntrega: null, vehiculo: null, notas: null, items: [{ varianteId: roj, alto: 7, pallets: 3 }, { varianteId: roj, alto: 6, pallets: 1 }] });
    const c1 = await cargarDesdePedido(db, u, p.id);
    expect((await cargarDesdePedido(db, u, p.id)).id).toBe(c1.id); // tocar dos veces no duplica
    const [a, b, x] = [await pallet(roj, 7), await pallet(roj, 7), await pallet(roj, 5)];
    await escanear(db, u, c1.id, String(a));
    await expect(escanear(db, u, c1.id, String(a))).rejects.toThrow('ya está escaneado');
    await expect(escanear(db, u, c1.id, String(x))).rejects.toThrow('no corresponde');
    await expect(escanear(db, u, c1.id, '999999')).rejects.toThrow('no es de ningún pallet');
    await escanear(db, u, c1.id, String(b));
    await cerrarCorta(db, u, c1.id, 'No entraron en el camión');
    expect(await db('pedidos').where({ id: p.id }).first('estado')).toEqual({ estado: 'entregado' });
    const ventas = await db('ventas').where({ pedido_id: p.id }).select('notas', 'total_centavos');
    expect(ventas.every((v) => Number(v.total_centavos) === 0)).toBe(true);
    expect(ventas[0].notas).toMatch(/^Pedido \d{6}\. Se entregaron 2 de 4\. Motivo: No entraron en el camión\. Cerró Gerente el \d\d\/\d\d\/\d{4} \d\d:\d\d\.$/);
    // Solo esos 2 salieron del stock; el de 5 sigue.
    expect((await stockPorAlto(db)).map((s) => [s.alto, s.pallets])).toEqual([[5, 1]]);
    await expect(cargarDesdePedido(db, u, p.id)).rejects.toThrow('ya se entregó');
  });

  it('prueba: la encargada carga y cierra con menos; cancelar el pedido es del gerente y devuelve lo escaneado', async () => {
    app ??= await buildApp();
    const [{ id: enc }] = await db('usuarios').insert({ nombre: 'Lorena', usuario: 'lorena', password_hash: 'x', rol: 'encargado' }).returning('id');
    const pedir = (quien: string, rol: 'encargado' | 'gerente', method: 'GET' | 'POST', url: string, payload?: object) =>
      app!.inject({ method, url: `/api${url}`, headers: { authorization: `Bearer ${firmar({ usuarioId: quien, rol })}` }, payload }).then((r) => ({ status: r.statusCode, ...(r.json() as { data?: { id: string; numero: number } }) }));
    const p = await guardarPedido(db, u, { clienteId: cliente, fechaEntrega: null, vehiculo: null, notas: null, items: [{ varianteId: roj, alto: 7, pallets: 2 }] });
    const carga = await pedir(enc, 'encargado', 'POST', `/pedidos/${p.numero}/cargar`);
    expect(carga.status).toBe(200);
    const a = await pallet(roj, 7);
    expect((await pedir(enc, 'encargado', 'POST', `/ordenes/${carga.data!.id}/escanear`, { codigo: String(a) })).status).toBe(200);
    expect((await pedir(enc, 'encargado', 'POST', `/pedidos/${p.id}/estado`, { cancelar: true })).status).toBe(403);
    expect((await pedir(enc, 'encargado', 'POST', `/ordenes/${carga.data!.id}/cancelar`, { motivo: 'no vino' })).status).toBe(403);
    expect((await pedir(u, 'gerente', 'POST', `/pedidos/${p.id}/estado`, { cancelar: true, motivo: 'no vino' })).status).toBe(200);
    expect((await stockPorAlto(db))[0]).toMatchObject({ pallets: 1, enCarga: 0 }); // volvió al stock

    const p2 = await guardarPedido(db, u, { clienteId: cliente, fechaEntrega: null, vehiculo: null, notas: null, items: [{ varianteId: roj, alto: 7, pallets: 2 }] });
    const c2 = await pedir(enc, 'encargado', 'POST', `/pedidos/${p2.numero}/cargar`);
    await pedir(enc, 'encargado', 'POST', `/ordenes/${c2.data!.id}/escanear`, { codigo: String(a) });
    expect((await pedir(enc, 'encargado', 'POST', `/ordenes/${c2.data!.id}/cerrar`, { motivo: 'Error en el pedido' })).status).toBe(200);
    expect(await db('pedidos').where({ id: p2.id }).first('estado')).toEqual({ estado: 'entregado' });
  });

  it('lee el número del QR (URL o número solo, aunque la pistola cambie la barra)', () => {
    expect(numeroDeEscaneo('https://moldeados.x/palets/123')).toBe(123);
    expect(numeroDeEscaneo('https:--moldeados.x-palets-000045')).toBe(45);
    expect(numeroDeEscaneo('  77\n')).toBe(77);
    expect(numeroDeEscaneo('hola')).toBeNull();
  });

  it('rechaza lo que no corresponde y al último pallet cierra sola: Mixta reparte 10% Cuenta 1 / 90% Cuenta 2', async () => {
    const a = await pallet(roj, 7); const b = await pallet(roj, 7); const otro = await pallet(roj, 6); const nat7 = await pallet(nat, 7);
    const o = await orden([{ varianteId: roj, alto: 7, cantidad: 2 }]);
    await expect(escanear(db, u, o.id, String(otro))).rejects.toThrow('no corresponde');
    await expect(escanear(db, u, o.id, String(nat7))).rejects.toThrow('no corresponde');
    await expect(escanear(db, u, o.id, '999999')).rejects.toThrow('no es de ningún pallet');
    expect(await escanear(db, u, o.id, `https://x/palets/${a}`)).toMatchObject({ completa: false });
    await expect(escanear(db, u, o.id, String(a))).rejects.toThrow('ya está escaneado');
    expect(await escanear(db, u, o.id, String(b))).toMatchObject({ completa: true });
    await expect(escanear(db, u, o.id, String(otro))).rejects.toThrow('cerrada');

    const ventas = await db('ventas').where({ orden_id: o.id }).orderBy('con_factura', 'desc').select('con_factura', 'neto_centavos', 'iva_centavos');
    // 2 pallets × 2.520 maples × $100: Cuenta 1 = 252 maples por pallet (+ IVA), Cuenta 2 = 2.268.
    expect(ventas).toEqual([
      { con_factura: true, neto_centavos: 2 * 252 * 10000, iva_centavos: Math.round(2 * 252 * 10000 * 0.21) },
      { con_factura: false, neto_centavos: 2 * 2268 * 10000, iva_centavos: 0 },
    ]);
    expect((await stockPorAlto(db)).reduce((n, s) => n + s.pallets, 0)).toBe(2); // salieron del stock
    expect(await db('ordenes').where({ id: o.id }).first('estado')).toMatchObject({ estado: 'cerrada' });

    // Anular una de las dos ventas anula la orden entera y los pallets vuelven.
    const [v1] = await db('ventas').where({ orden_id: o.id }).pluck('id');
    await anularVenta(db, u, v1, 'Cargado por error');
    expect(await db('ventas').where({ orden_id: o.id }).whereNull('anulado_at').count('* as c').first()).toMatchObject({ c: 0 });
    expect((await stockPorAlto(db)).reduce((n, s) => n + s.pallets, 0)).toBe(4);
  });

  it('renglón completo, pallet vendido; el gerente cierra corta o cancela', async () => {
    const a = await pallet(roj, 7); const b = await pallet(roj, 7); const c = await pallet(nat, 6);
    const o = await orden([{ varianteId: roj, alto: 7, cantidad: 1 }, { varianteId: nat, alto: 6, cantidad: 5 }], 'cuenta2');
    await escanear(db, u, o.id, String(a));
    await expect(escanear(db, u, o.id, String(b))).rejects.toThrow('Ya están todos los MCH-ROJ de 7');
    await escanear(db, u, o.id, String(c));
    await cerrarCorta(db, u, o.id, 'Entraron menos');
    const v = await db('ventas').where({ orden_id: o.id }).select('con_factura', 'total_centavos');
    expect(v).toEqual([{ con_factura: false, total_centavos: 2520 * 10000 + 2160 * 9000 }]);

    const o2 = await orden([{ varianteId: roj, alto: 7, cantidad: 2 }], 'cuenta1');
    await expect(escanear(db, u, o2.id, String(a))).rejects.toThrow('ya se vendió');
    await escanear(db, u, o2.id, String(b));
    await expect(cancelarOrden(db, u, o2.id, 'No vino el camión')).resolves.toBeUndefined();
    expect(await db('ventas').where({ orden_id: o2.id }).count('* as c').first()).toMatchObject({ c: 0 });
    const o3 = await orden([{ varianteId: roj, alto: 7, cantidad: 1 }], 'cuenta1');
    expect(await escanear(db, u, o3.id, String(b))).toMatchObject({ completa: true }); // volvió al stock al cancelar
  });

  it('orden que sale de un pedido: al cerrarla el pedido se da por entregado; al anular la venta vuelve a abierto', async () => {
    const a = await pallet(roj, 7);
    const [{ id: pedidoId }] = await db('pedidos').insert({ cliente_id: cliente, usuario_id: u }).returning('id');
    await db('pedido_items').insert({ pedido_id: pedidoId, variante_id: roj, paquetes: 42 });
    const o = await crearOrden(db, u, { clienteId: cliente, choferId: null, pedidoId, condicionPago: 'cuenta1', porcentajeCuenta1: null, items: [{ varianteId: roj, alto: 7, cantidad: 1 }], notas: null });
    expect(await escanear(db, u, o.id, String(a))).toMatchObject({ completa: true });
    expect(await db('pedidos').where({ id: pedidoId }).first('estado')).toMatchObject({ estado: 'entregado' });
    const v = await db('ventas').where({ orden_id: o.id }).first('id', 'pedido_id');
    expect(v.pedido_id).toBe(pedidoId);
    await anularVenta(db, u, v.id, 'error de carga');
    expect(await db('pedidos').where({ id: pedidoId }).first('estado')).toMatchObject({ estado: 'abierto' });
  });

  it('reparto por pallet: siempre suma los maples cargados', () => {
    expect(repartirCuentas(2520, 'mixta', 33)).toEqual({ cuenta1: 832, cuenta2: 1688 });
    expect(repartirCuentas(2520, 'cuenta1', null)).toEqual({ cuenta1: 2520, cuenta2: 0 });
    expect(repartirCuentas(2520, 'cuenta2', 50)).toEqual({ cuenta1: 0, cuenta2: 2520 });
  });
});
