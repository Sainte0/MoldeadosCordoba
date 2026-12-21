import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { calcularVenta, movimientoDineroSchema, ventaSchema } from '@moldeados/shared';
import { db } from '../src/db.js';
import { anularPalet } from '../src/features/produccion.service.js';
import { buscar } from '../src/lib/buscar.js';
import { anularMovimiento, anularVenta, cambiarEstadoCheque, cobroPorVenta, crearMovimiento, crearVenta, cuentaCorriente, guardarPedido, saldos } from '../src/features/ventas.service.js';
import { stockMaples } from '../src/features/produccion.service.js';
import { pedidoSchema } from '@moldeados/shared';

describe('cálculo de venta', () => {
  it('maples × precio por maple + IVA', () => {
    // 2.160 maples a $150,50 = $325.080 ; IVA 21 % = $68.266,80
    expect(calcularVenta([{ maples: 2160, precioMaple: 15050 }], 2100)).toEqual({ neto: 32_508_000, iva: 6_826_680, total: 39_334_680 });
  });
  it('un cheque físico sin número o sin banco no pasa', () => {
    const base = { tipo: 'cobro', clienteId: crypto.randomUUID(), fecha: '2026-11-03', monto: 100, medio: 'cheque' };
    expect(movimientoDineroSchema.safeParse(base).success).toBe(false);
    expect(movimientoDineroSchema.safeParse({ ...base, bancoId: crypto.randomUUID(), chequeNumero: '123', chequeFechaCobro: '2026-12-01' }).success).toBe(true);
  });
});

describe('despacho y cuentas (moldeados_test)', () => {
  let u: string, cliente: string, otro: string, variante: string, palet1: string, palet2: string, banco: string;

  beforeEach(async () => {
    await db.raw('truncate pedido_items, pedidos, saldos_iniciales, movimientos_dinero, venta_items, ventas, precios_cliente, clientes, palet_lotes, palets, parte_consumos, parte_empleados, partes, receta_items, variantes, maquinas, empleados, movimientos_stock, compra_items, compras, materias_primas, proveedores, auditoria, usuarios cascade');
    [{ id: u }] = await db('usuarios').insert({ nombre: 'Test', usuario: 'test', password_hash: 'x', rol: 'dueno' }).returning('id');
    const [{ id: maq }] = await db('maquinas').insert({ codigo: 'MP-2', nombre: 'Grande' }).returning('id');
    [{ id: variante }] = await db('variantes').insert({ codigo: 'MGR-ROJ', nombre: 'Grande rojo', tamano: 'grande', maquina_id: maq, precio_maple_centavos: 15000 }).returning('id');
    [{ id: cliente }] = await db('clientes').insert({ nombre: 'Granja Los Álamos' }).returning('id');
    [{ id: otro }] = await db('clientes').insert({ nombre: 'Avícola Sur' }).returning('id');
    await db('precios_cliente').insert({ cliente_id: otro, variante_id: variante, precio_maple_centavos: 14000 });
    const [{ id: parte }] = await db('partes').insert({ fecha: '2026-11-03', turno: 'manana', maquina_id: maq, variante_id: variante, minutos: 60, paquetes: 72, maples_por_paquete: 60, maples_por_hora: 0, usuario_id: u }).returning('id');
    [{ id: palet1 }] = await db('palets').insert({ variante_id: variante, ancho: 2, largo: 3, alto: 6, paquetes: 36, usuario_id: u }).returning('id');
    [{ id: palet2 }] = await db('palets').insert({ variante_id: variante, ancho: 2, largo: 3, alto: 6, paquetes: 36, usuario_id: u }).returning('id');
    await db('palet_lotes').insert([{ palet_id: palet1, parte_id: parte, paquetes: 36 }, { palet_id: palet2, parte_id: parte, paquetes: 36 }]);
    [{ id: banco }] = await db('bancos').insert({ nombre: 'Galicia' }).returning('id');
  });
  afterAll(() => db.destroy());

  const venta = (clienteId: string, palets: string[], extra = {}) =>
    crearVenta(db, u, ventaSchema.parse({ clienteId, fecha: '2026-11-03', conFactura: false, ivaBp: 0, retira: 'Juan (chofer)', palets, ...extra }));

  it('vende al precio especial del cliente o al de lista, y un palet no sale dos veces', async () => {
    const v1 = await venta(otro, [palet1]);
    expect((await db('ventas').where({ id: v1.id }).first()).total_centavos).toBe(2160 * 14000);
    await expect(venta(cliente, [palet1, palet2])).rejects.toThrow('ya se vendió');
    expect(await db('ventas').count('* as n').first()).toMatchObject({ n: 1 }); // no quedó nada a medias
    const v2 = await venta(cliente, [palet2]);
    expect((await db('ventas').where({ id: v2.id }).first()).total_centavos).toBe(2160 * 15000);
  });

  it('segunda: se vende al precio escrito en la venta, sin precio no pasa', async () => {
    await expect(venta(cliente, [palet1], { segunda: [variante] })).rejects.toThrow('precio de segunda');
    const v = await venta(cliente, [palet1], { segunda: [variante], precios: [{ varianteId: variante, precioMaple: 10000 }] });
    const item = await db('venta_items').where({ venta_id: v.id }).first();
    expect([item.calidad, Number(item.subtotal_centavos)]).toEqual(['segunda', 2160 * 10000]);
  });

  it('lo pagado en el despacho se registra repartido y el estado de cobro se aplica a lo más viejo', async () => {
    // Venta 1: $324.000, paga 100.000 en efectivo + 50.000 por transferencia en el momento.
    const v1 = await venta(cliente, [palet1], { pagos: [{ medio: 'efectivo', monto: 10_000_000 }, { medio: 'transferencia', monto: 5_000_000 }] });
    const cobros = await db('movimientos_dinero').where({ cliente_id: cliente }).orderBy('medio');
    expect(cobros.map((c) => [c.medio, Number(c.monto_centavos), c.referencia])).toEqual([['efectivo', 10_000_000, 'Remito ' + String(v1.numero).padStart(6, '0')], ['transferencia', 5_000_000, 'Remito ' + String(v1.numero).padStart(6, '0')]]);
    const v2 = await venta(cliente, [palet2]);
    let e = await cobroPorVenta(db, [v1.id, v2.id]);
    expect(e.get(v1.id)).toEqual({ cobrado: 15_000_000, debe: 32_400_000 - 15_000_000 });
    expect(e.get(v2.id)).toEqual({ cobrado: 0, debe: 32_400_000 });
    // Un pago a cuenta grande: cubre primero la venta 1 y lo que sobra va a la 2.
    await crearMovimiento(db, u, movimientoDineroSchema.parse({ tipo: 'cobro', clienteId: cliente, fecha: '2026-11-04', monto: 20_000_000, medio: 'efectivo' }));
    e = await cobroPorVenta(db, [v1.id, v2.id]);
    expect(e.get(v1.id)!.debe).toBe(0);
    expect(e.get(v2.id)).toEqual({ cobrado: 2_600_000, debe: 32_400_000 - 2_600_000 });
    // No se puede cobrar más que el total en el despacho.
    await anularVenta(db, u, v2.id, 'x');
    await expect(venta(otro, [palet2], { pagos: [{ medio: 'efectivo', monto: 99_999_999_999 }] })).rejects.toThrow('más que el total');
  });

  it('un palet vendido no se desarma; anulando la venta vuelve a estar disponible', async () => {
    const v = await venta(cliente, [palet1]);
    await expect(anularPalet(db, u, palet1, 'x')).rejects.toThrow('primero anulá la venta');
    await anularVenta(db, u, v.id, 'Se canceló el viaje');
    expect((await db('palets').where({ id: palet1 }).first()).venta_id).toBeNull();
    await venta(otro, [palet1]); // se puede volver a vender
  });

  it('cuenta corriente: ventas suman, cobros restan, lo anulado no cuenta', async () => {
    await venta(cliente, [palet1, palet2]); // 4.320 × $150 = $648.000
    const c1 = await crearMovimiento(db, u, movimientoDineroSchema.parse({ tipo: 'cobro', clienteId: cliente, fecha: '2026-11-03', monto: 40_000_000, medio: 'echeq', bancoId: banco, chequeNumero: 'E-1', chequeFechaCobro: '2026-12-01' }));
    await crearMovimiento(db, u, movimientoDineroSchema.parse({ tipo: 'cobro', clienteId: cliente, fecha: '2026-11-03', monto: 5_000_000, medio: 'efectivo' }));
    await anularMovimiento(db, u, c1.id, 'Cheque rechazado');
    const s = (await saldos(db, 'cliente')).find((x) => x.id === cliente)!;
    expect(Number(s.debe) - Number(s.haber)).toBe(64_800_000 - 5_000_000);
    const cc = await cuentaCorriente(db, 'cliente', cliente);
    expect(cc.at(-1)!.saldo).toBe(59_800_000);
  });

  it('sin acentos, por varias palabras y por número', async () => {
    const nombres = async (q: string) => (await db('clientes as c').modify(buscar(q, ['c.nombre'])).pluck('c.nombre')).sort();
    expect(await nombres('alamos')).toEqual(['Granja Los Álamos']);
    expect(await nombres('AVÍCOLA sur')).toEqual(['Avícola Sur']);
    expect(await nombres('granja sur')).toEqual([]);
    expect(await nombres('100%')).toEqual([]); // los comodines del usuario no rompen nada
  });

  it('cheque de terceros: cartera → endosado a un proveedor; anular el pago lo devuelve a la cartera', async () => {
    const [{ id: prov }] = await db('proveedores').insert({ nombre: 'Reciclados' }).returning('id');
    const ch = await crearMovimiento(db, u, movimientoDineroSchema.parse({ tipo: 'cobro', clienteId: cliente, fecha: '2026-11-03', monto: 50_000_000, medio: 'cheque', bancoId: banco, chequeNumero: '777', chequeFechaCobro: '2026-12-10' }));
    expect((await db('movimientos_dinero').where({ id: ch.id }).first()).cheque_estado).toBe('cartera');
    const pagar = () => crearMovimiento(db, u, movimientoDineroSchema.parse({ tipo: 'pago', proveedorId: prov, fecha: '2026-11-04', monto: 1, medio: 'endoso', endosoDe: ch.id }));
    const pago = await pagar();
    expect((await db('movimientos_dinero').where({ id: pago.id }).first()).monto_centavos).toBe(50_000_000); // el monto es el del cheque
    await expect(pagar()).rejects.toThrow('ya no está en cartera');
    await expect(anularMovimiento(db, u, ch.id, 'rechazado')).rejects.toThrow('anulá primero ese pago');
    await expect(cambiarEstadoCheque(db, u, ch.id, 'depositado')).rejects.toThrow('proveedor');
    await anularMovimiento(db, u, pago.id, 'Volvió rechazado');
    expect((await db('movimientos_dinero').where({ id: ch.id }).first()).cheque_estado).toBe('cartera');
    await cambiarEstadoCheque(db, u, ch.id, 'depositado');
    expect((await db('movimientos_dinero').where({ id: ch.id }).first()).cheque_estado).toBe('depositado');
  });

  it('paquetes sueltos: salen de lo sin paletizar (FIFO) y anular la venta los devuelve', async () => {
    // El parte del beforeEach hizo 72 paquetes y 72 están en los dos palets: no queda nada suelto.
    await expect(venta(cliente, [], { sueltos: [{ varianteId: variante, paquetes: 5 }] })).rejects.toThrow('hay 0 sueltos');
    const maq = (await db('maquinas').first('id')).id;
    await db('partes').insert({ fecha: '2026-11-04', turno: 'tarde', maquina_id: maq, variante_id: variante, minutos: 60, paquetes: 10, maples_por_paquete: 60, maples_por_hora: 0, usuario_id: u });
    const v = await venta(cliente, [], { sueltos: [{ varianteId: variante, paquetes: 4 }] });
    expect((await db('ventas').where({ id: v.id }).first()).total_centavos).toBe(4 * 60 * 15000);
    let [s] = await stockMaples(db);
    expect([s.producido, s.vendido]).toEqual([82, 4]);
    await anularVenta(db, u, v.id, 'error');
    [s] = await stockMaples(db);
    expect([s.enPalets, s.vendido]).toEqual([72, 0]); // los 4 vuelven a estar sueltos
  });

  it('pedido: los despachos ligados lo cierran al completarlo y anularlos lo reabre', async () => {
    const p = await guardarPedido(db, u, pedidoSchema.parse({ clienteId: cliente, items: [{ varianteId: variante, alto: 6, pallets: 2 }] })); // 2 pallets de 6 = 72 paquetes
    expect((await stockMaples(db))[0].comprometido).toBe(72);
    await venta(cliente, [palet1], { pedidoId: p.id });
    expect((await db('pedidos').where({ id: p.id }).first()).estado).toBe('abierto');
    expect((await stockMaples(db))[0].comprometido).toBe(36);
    const v2 = await venta(cliente, [palet2], { pedidoId: p.id });
    expect((await db('pedidos').where({ id: p.id }).first()).estado).toBe('entregado');
    await expect(venta(otro, [], { pedidoId: p.id, sueltos: [{ varianteId: variante, paquetes: 1 }] })).rejects.toThrow('no es de este cliente');
    await anularVenta(db, u, v2.id, 'volvió');
    expect((await db('pedidos').where({ id: p.id }).first()).estado).toBe('abierto');
  });

  it('firma: guarda solo imágenes PNG', async () => {
    await expect(venta(cliente, [palet1], { firma: Buffer.from('no es una imagen'.repeat(10)).toString('base64') })).rejects.toThrow('firma');
    const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(200)]).toString('base64');
    const v = await venta(cliente, [palet1], { firma: png });
    const fila = await db('ventas').where({ id: v.id }).first('firma_id', 'firmado_at');
    expect(fila.firma_id).toBeTruthy();
    expect(fila.firmado_at).toBeTruthy();
  });
});
