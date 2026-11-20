# 08. Corte y rollback

El corte es el momento en que SQLite pasa a ser la fuente de verdad. Hasta entonces, cualquier carga real se hace en Supabase y el sqlite de prueba se puede tirar y regenerar.

## Antes de abrir la ventana

- El verificador del documento 06 dio 0 contra un export fresco, hecho con la app sin escrituras nuevas.
- El dominio de prueba sirvió dashboard, un torneo, una temporada y el login.
- Hay un `.backup` de ese sqlite guardado fuera del contenedor.
- El build que se va a publicar no contiene las variables `VITE_SUPABASE_*`.
- La PWA nueva no cachea `/api`. El `vite-plugin-pwa` sube la versión del service worker para que los celulares instalados pidan el shell nuevo en el siguiente arranque.

## Ventana

Elegir un rato en el que no se esté cargando un torneo ni una jornada de liga. Con el uso actual (último duelo el 24 de octubre de 2026 y el proyecto llegó a estar pausado) la ventana puede ser corta. Igual se trata como corte formal.

1. Avisar al admin que no cargue resultados.
2. Exportar de nuevo desde Supabase.
3. Reemplazar el sqlite de producción por uno vacío con el esquema, importar, verificar. Tiene que dar las cifras del documento 06, o las de este export si hubo cargas legítimas desde el 20 de noviembre. Si difieren, se documentan las filas nuevas en el acta del corte y se actualizan los esperados. No se mezclan dumps.
4. Backup de ese archivo.
5. Apuntar el dominio definitivo al recurso de Coolify.
6. Abrir la PWA en un teléfono que ya la tenga instalada. Confirmar que el shell nuevo aparece (aunque sea tras un refresh) y que el ranking muestra 81 puntos totales, o el total del export de esta ventana.
7. Login, abrir Liga 133 Simple temporada 2, confirmar 27 duelos completos y 1 pending. Abrir Torneo casa Cristian y confirmar el partido pending Chino vs Juancho.
8. Recién ahí se vuelve a permitir cargar resultados, ya contra la API.

## Supabase después del corte

Queda en solo lectura operativa: nadie usa la anon key desde la app. El proyecto se mantiene al menos 14 días por si hay que volver. No se borra el día del corte.

A los 14 días, si no hubo rollback, se pausa el proyecto desde el panel. Borrarlo es una decisión aparte, cuando el backup de SQLite ya tenga dos semanas de copias diarias.

## Rollback

Sirve mientras las escrituras hechas en SQLite después del corte se puedan descartar o repetir a mano. Por eso el primer día no es un buen momento para cargar una jornada larga.

1. Volver el dominio al front anterior, el que todavía tiene `VITE_SUPABASE_URL` y la anon key.
2. Supabase sigue con los datos del export. Las cargas hechas solo en SQLite no están ahí. Se anotan y, si importan, se vuelven a cargar en Supabase.
3. El sqlite del corte se conserva, no se sigue usando.
4. El build con la API no se vuelve a publicar hasta corregir la causa.

No hay replicación continua entre los dos motores. Un rollback de una semana después obliga a rehacer a mano lo cargado en SQLite, o a aceptar perderlo. Por eso los 14 días son de observación, con backup diario, y el rollback cómodo es el de las primeras horas.

## Acta mínima del corte

Una nota corta, en el PR o en el mensaje del deploy, con:

- hora del export
- conteo de `players`, `league_duels` y `point_transactions`
- suma de `total_points`
- ruta del `.backup`
- dominio que quedó apuntando a Coolify
