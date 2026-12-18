-- Deja la base en cero para arrancar en serio. Lo corre Stefano: psql "$DATABASE_URL" -f sql/limpiar-datos.sql
-- QUEDA: usuarios y permisos, empresa, materias primas, máquinas, códigos de maple y recetas,
--        bancos, categorías de gasto, instructivos y procedimientos.
-- SE BORRA: todo lo cargado (compras, producción, palets, ventas, órdenes, plata, gastos, clientes,
--           proveedores, empleados, choferes, agenda, auditoría) y la numeración vuelve a 1.
-- ponytail: sin CASCADE a propósito: si una tabla que queda apunta a una que se borra, falla y no toca nada.
BEGIN;
TRUNCATE
  auditoria, archivos, codigos_recuperacion, push_suscripciones, notificaciones,
  recordatorio_hechos, recordatorio_usuarios, recordatorios, solicitudes_idempotentes,
  proveedores, compras, compra_items, movimientos_stock,
  empleados, partes, parte_empleados, parte_consumos, servicios_maquina,
  palets, palet_lotes,
  clientes, precios_cliente, choferes, chofer_clientes, pedidos, pedido_items,
  ordenes, orden_items, orden_palets, ventas, venta_items,
  movimientos_dinero, saldos_iniciales, gastos, caja_movimientos
RESTART IDENTITY;
ALTER SEQUENCE compras_numero_seq RESTART;      ALTER SEQUENCE partes_numero_seq RESTART;
ALTER SEQUENCE palets_numero_seq RESTART;       ALTER SEQUENCE ventas_numero_seq RESTART;
ALTER SEQUENCE movimientos_dinero_numero_seq RESTART; ALTER SEQUENCE gastos_numero_seq RESTART;
ALTER SEQUENCE pedidos_numero_seq RESTART;      ALTER SEQUENCE ordenes_numero_seq RESTART;
SELECT (SELECT count(*) FROM usuarios) AS usuarios, (SELECT count(*) FROM variantes) AS codigos_maple,
       (SELECT count(*) FROM ventas) AS ventas, (SELECT count(*) FROM palets) AS palets;
-- Red de seguridad: si por lo que sea no quedara ninguna cuenta o la configuración, se deshace todo.
DO $$ BEGIN
  IF (SELECT count(*) FROM usuarios) = 0 OR (SELECT count(*) FROM variantes) = 0 OR (SELECT count(*) FROM empresa) = 0
  THEN RAISE EXCEPTION 'Faltan usuarios o configuración: no se borra nada'; END IF;
END $$;
SELECT string_agg(usuario || ' (' || rol || ')', ', ') AS cuentas_que_quedan FROM usuarios;
COMMIT;
