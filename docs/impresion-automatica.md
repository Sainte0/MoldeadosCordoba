# Que las etiquetas salgan solas

Para la computadora con Windows que tiene la impresora de etiquetas. Se hace una sola vez, lleva unos minutos y no hace falta saber de computación.

Cuando está listo: en la plastificadora cargan el pallet desde el iPad y la etiqueta sale en unos segundos, sin que nadie toque la computadora.

## 1. La impresora

1. En Windows, abrí **Configuración › Bluetooth y dispositivos › Impresoras y escáneres** y elegí la impresora de etiquetas.
2. Entrá en **Preferencias de impresión** y elegí el papel de **100 × 150 mm**, vertical. Si no está en la lista, crealo con esas medidas. Guardá.
3. Imprimí una página de prueba de Windows para ver que la impresora anda.

No hace falta que sea la impresora predeterminada.

## 2. El acceso directo para configurar

1. En el escritorio, botón derecho › **Nuevo › Acceso directo**.
2. Pegá esta línea completa:

```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --user-data-dir=C:\Etiquetas --app=https://sistema.moldeadoscordoba.com.ar/etiquetas
```

3. Ponele de nombre **Etiquetas - configurar**.
4. Abrilo y entrá con el usuario que imprime las etiquetas.
5. Tocá **Imprimir** en una etiqueta (o **Reimprimir** en "Impresas"). En la ventana que se abre elegí:
   - Destino: **la impresora de etiquetas**.
   - En "Más opciones", papel **100 × 150 mm**, márgenes **predeterminados** y escala **predeterminada** (100).
6. Imprimí y mirá que salga **una sola** etiqueta, completa y derecha. El sistema se acuerda de esa impresora y de ese papel.
7. Cerrá esa ventana.

## 3. El acceso directo de todos los días

1. Creá otro acceso directo igual, con esta línea:

```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --user-data-dir=C:\Etiquetas --disable-background-timer-throttling --disable-backgrounding-occluded-windows --app=https://sistema.moldeadoscordoba.com.ar/etiquetas
```

2. Ponele de nombre **Etiquetas**.
3. Abrilo. En Planta › Etiquetas, prendé **Imprimir solas en esta computadora**.
4. Cargá un pallet de prueba desde el iPad: la etiqueta tiene que salir sola, sin que se abra ninguna ventana. Después, el gerente o el dueño anula ese pallet.

Abajo del menú dice **"Etiquetas: se imprimen solas"**. Si ese cartel está en rojo, las etiquetas no están saliendo y ahí mismo dice por qué.

**Si usás Edge en vez de Chrome**, en las dos líneas cambiá la parte entre comillas por:

```
"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
```

## 4. Que se abra al prender la computadora

1. Apretá las teclas **Windows + R**, escribí `shell:startup` y dale Aceptar. Se abre una carpeta.
2. Copiá ahí el acceso directo **Etiquetas** (no el de configurar).
3. Reiniciá la computadora y fijate que se abra solo.

Si Windows pide contraseña al prender, el sistema se abre recién cuando alguien la pone.

## 5. Que la computadora no se suspenda

En Windows, **Configuración › Sistema › Inicio/apagado** (o "Energía y suspensión"): en **Suspender**, elegí **Nunca**. La pantalla sí se puede apagar. Si es una notebook, que quede enchufada y con la tapa abierta.

## Para tener en cuenta

- **La ventana "Etiquetas" queda siempre abierta.** Puede haber otras ventanas adelante. Mejor no minimizarla.
- **Desde esa ventana, todo lo que se imprime va a la impresora de etiquetas, sin preguntar.** Los remitos, listados y lo demás se imprimen desde el Chrome de siempre, que sigue preguntando la impresora.
- **"Imprimir solas" se prende solo en la ventana "Etiquetas".** Si también se prende en el Chrome de siempre, ahí se abre la ventana de impresión y la etiqueta queda esperando a alguien.
- **La sesión dura 7 días y se renueva sola** mientras la ventana está abierta y hay internet. Si la computadora estuvo apagada más de 7 días (vacaciones), hay que volver a entrar con usuario y contraseña.
- **El sistema sabe que mandó la etiqueta, no que salió del rollo.** Si se terminó el papel o se trabó, desde el iPad tocan **Pedir de nuevo**.

## Si algo no anda

| Qué pasa | Qué hacer |
|---|---|
| Se abre una ventana para elegir la impresora | Se abrió con otro ícono. Cerrá todas las ventanas del sistema y abrí **Etiquetas**. |
| Sigue apareciendo esa ventana | Reiniciá la computadora: puede haber quedado abierto por detrás. |
| Sale por otra impresora | Reiniciá, abrí **Etiquetas - configurar** antes que el otro y repetí el paso 2. |
| Sale cortada, chica o en dos etiquetas | El papel no es 100 × 150 mm. Repetí los pasos 1 y 2. |
| Cartel rojo "No hay conexión" | Revisá internet. Al volver, salen solas las que quedaron esperando. |
| Pide usuario y contraseña | Entrá de nuevo. Salen solas las que quedaron esperando. |
| En el iPad dice que hace más de un minuto que espera | La computadora está apagada, suspendida, sin internet o con la ventana cerrada. |
