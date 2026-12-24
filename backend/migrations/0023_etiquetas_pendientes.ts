import type { Knex } from 'knex';

// Etiquetas por imprimir (pedido del cliente, 24/12/2026): el iPad no puede mandar a la impresora, así que cada pallet
// nuevo deja su etiqueta pendiente y el encargado la imprime desde la computadora. Los pallets que ya existen quedan en
// false: no aparecen como pendientes el día que se publica.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('palets', (t) => {
    t.boolean('etiqueta_pendiente').notNullable().defaultTo(false);
    t.timestamp('etiqueta_impresa_at', { useTz: true });
    t.uuid('etiqueta_impresa_por').references('usuarios.id').onDelete('RESTRICT');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('palets', (t) => t.dropColumns('etiqueta_pendiente', 'etiqueta_impresa_at', 'etiqueta_impresa_por'));
}
