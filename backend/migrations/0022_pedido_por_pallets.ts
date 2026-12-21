import type { Knex } from 'knex';

// Período de prueba (desde el 4/1/2027): el pedido se anota como se carga el camión, en pallets de un alto
// (ej. 20 pallets de MCH-ROJ de 7), y el camión se carga directo desde el pedido. El mismo maple puede ir en dos
// altos, así que la clave pasa a ser maple + alto. "paquetes" se sigue guardando (pallets × 6 × alto) para lo viejo.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('pedido_items', (t) => {
    t.smallint('alto');
    t.integer('pallets');
  });
  await knex.raw('alter table pedido_items drop constraint pedido_items_pkey');
  await knex.raw('create unique index pedido_items_maple_alto_uq on pedido_items (pedido_id, variante_id, coalesce(alto, 0))');
  await knex.raw('alter table pedido_items add constraint pedido_items_pallets_check check ((alto is null and pallets is null) or (alto > 0 and pallets > 0))');
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('alter table pedido_items drop constraint pedido_items_pallets_check');
  await knex.raw('drop index pedido_items_maple_alto_uq');
  await knex.raw('alter table pedido_items add primary key (pedido_id, variante_id)');
  await knex.schema.alterTable('pedido_items', (t) => { t.dropColumn('alto'); t.dropColumn('pallets'); });
}
