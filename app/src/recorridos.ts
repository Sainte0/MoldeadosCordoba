// Recorridos guiados de las guías ("Mostrame cómo"). Aparte de guias.ts para no sumar todo el texto de las guías a
// la carga inicial: el recorrido se monta en toda la app.
// Cada paso lleva a una pantalla (si hace falta) y resalta algo de ella. `en`: selectores CSS separados por coma; se usa
// el primero que se vea en pantalla (así el mismo paso sirve en el iPhone, con menú escondido, y en el iPad).
export interface PasoRecorrido { ruta?: string; en: string; texto: string }
const SIGUIENTE = '.paso-acciones button[type=submit]';

export const RECORRIDOS: Record<string, PasoRecorrido[]> = {
  inicio: [
    { ruta: '/', en: '.accesos-grandes, .planilla .cifras, .tareas', texto: 'Hoy: arriba, en grande, lo de todos los días según tu puesto; abajo, los pedidos por entregar, lo que hay en la fábrica por tipo y alto, los pallets de hoy y lo vendido.' },
    { en: '[data-guia="atencion"]', texto: 'La campana: arriba, lo que no puede esperar (stock agotado, pedidos atrasados, cheques, vencimientos), cada cosa con su botón para resolverla; abajo, los recordatorios y pedidos nuevos.' },
    { en: '.barra-inferior, .lateral', texto: 'Para moverte: en el iPhone, la barra de abajo (Inicio, tu tarea principal, Escanear un palet, Buscar y "Más" con todas las secciones). En el iPad y la computadora, el menú del costado: Planta, Ventas, Pedidos, Compras, Plata y Tablero, con Buscar arriba y Ajustes y Ayuda abajo.' },
  ],
  buscar: [
    { en: '.abrir-buscador, .barra-inferior button:first-of-type', texto: 'Buscar: en el iPhone está abajo; en el iPad y la computadora, arriba de todo en el menú (también ⌘K). Escribí lo que buscás: secciones, acciones, guías, clientes, remitos, palets. Sin acentos también funciona.' },
  ],
  avisos: [
    { en: '.campana', texto: 'Tocá la campana para ver tus avisos. Adentro, "Activar avisos" hace que te lleguen al teléfono aunque la app esté cerrada.' },
  ],
  orden: [
    { ruta: '/ordenes/nueva', en: 'select.entrada', texto: 'Elegí el cliente. Después aparecen el chofer (primero los de ese cliente), qué se lleva y la condición de pago.' },
    { en: '.acciones .boton.primario', texto: '"Emitir orden": queda abierta en la pantalla de carga hasta que se escanee el último pallet.' },
  ],
  carga: [
    { ruta: '/pedidos', en: '.pestanas, .hoja', texto: 'Los pedidos por entregar. Cuando llega el camión, tocá el pedido y después "Cargar camión": un contador grande ("8 de 20") y el campo listo para la pistola QR.' },
  ],
  palet: [
    { ruta: '/plastificar', en: '.tecla-grupo', texto: 'Tocá tamaño, color y alto. Botones grandes, nada para escribir.' },
    { en: '.tecla-confirmar', texto: 'Confirmar: el pallet entra al stock y su etiqueta sale por la impresora de plastificado.' },
  ],
  etiquetas: [
    { ruta: '/etiquetas', en: '.hoja', texto: 'Las etiquetas de los pallets terminados aparecen acá solas. Tocá Imprimir, o prendé "Imprimir solas": salen en la impresora de plastificado y pasan a Impresas.' },
  ],
  pedidos: [
    { ruta: '/pedidos/nuevo', en: '.paso-cuerpo', texto: 'Elegí el cliente que encarga. Si es nuevo, con el nombre alcanza.' },
    { en: SIGUIENTE, texto: 'Después: el maple, el alto del pallet y cuántos pallets (te dice cuántos hay en stock). Queda en Pedidos hasta que se cargue su camión.' },
  ],
  produccion: [
    { ruta: '/produccion/nuevo', en: '.paso-cuerpo .opciones, .paso-cuerpo', texto: 'Elegí el turno: mañana o tarde.' },
    { en: SIGUIENTE, texto: 'Después: la máquina, el maple, quiénes trabajaron, las horas y los paquetes de 60 que salieron. Al final, si se usó la receta de siempre.' },
  ],
  pesaje: [
    { ruta: '/pesaje', en: '.paso-cuerpo .opciones, .paso-cuerpo .tenue', texto: 'Elegí el proveedor del camión que está en la báscula. Tocándolo pasa solo al paso siguiente.' },
    { en: '[data-guia="nuevo"]', texto: 'Si es la primera vez que viene, tocá "Nuevo" (arriba, al lado del buscador): con el nombre alcanza. Se guarda recién al terminar la carga.' },
    { en: SIGUIENTE, texto: 'Después: bruto y tara del camión (el sistema calcula los kilos), precio por kilo, si va a Cuenta 1 o Cuenta 2, y se imprime el ticket.' },
  ],
  cobro: [
    { ruta: '/dinero/nuevo?tipo=cobro', en: '.paso-cuerpo .opciones', texto: 'Los clientes que deben están primero, en rojo con lo que deben; en verde los que están al día. Tocá el que pagó.' },
    { en: '[data-guia="nuevo"]', texto: 'Si no está en la lista, tocá "Nuevo" (al lado del buscador) y cargalo con el nombre.' },
    { en: SIGUIENTE, texto: 'Después: cómo pagó (efectivo, transferencia, Mercado Pago, e-Cheq o cheque), cuánto, y guardar. Se descuenta de su saldo.' },
  ],
  gasto: [
    { ruta: '/egresos/nuevo', en: '.paso-cuerpo .opciones', texto: 'Elegí la categoría: sueldos, impuestos, Ecogas, mantenimiento, pallets… Así el balance muestra en qué se va la plata.' },
    { en: SIGUIENTE, texto: 'Después: monto, concepto y a quién; si ya se pagó (y cómo) o queda pendiente con su vencimiento; y la foto del comprobante.' },
  ],
  agenda: [
    { ruta: '/agenda', en: '[data-guia="agenda-nuevo"]', texto: 'Nuevo recordatorio: qué, cuándo (con hora y si se repite) y para quién: vos, algunas personas o todo el equipo.' },
    { en: '.chips', texto: 'Si sos el dueño, acá elegís de quién ver la agenda: la tuya, la de una o varias personas, o la de todo el equipo.' },
    { en: '[aria-label="Vista"]', texto: '"Próximos días" en lista, o "Mes" en calendario.' },
    { ruta: '/agenda?vista=mes', en: '.calendario', texto: 'El mes: tocá un día para ver lo que tiene abajo o agendar algo ese día. Con las flechas pasás de mes.' },
  ],
  tablero: [
    { ruta: '/tablero', en: '[aria-label="Período"]', texto: 'Elegí el período: este mes, el pasado, los últimos 30 días o el año.' },
    { en: '.cifras', texto: 'El resultado (ventas menos egresos), lo vendido, lo comprado y los egresos; abajo, lo que nos deben y lo que debemos.' },
    { en: '.tabla-balance, .hoja h3', texto: 'El balance mes por mes, con las mismas columnas que la planilla de finanzas.' },
  ],
};
