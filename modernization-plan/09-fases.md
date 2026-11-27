# 09. Fases de implementación

Cada fase termina con el criterio de salida. No se mezcla el corte (fase 7) con el desarrollo. Supabase sigue en uso real hasta esa fase.

El orden está armado para que la app de producción no cambie de base hasta que el verificador y un dominio de prueba hayan pasado.

El estado de cada fase va en una línea `Estado:` debajo del título. Completada quiere decir que se cumplió la salida de esa sección. Las tareas de abajo siguen siendo el contrato, no un historial.

## Fase 1. Esquema SQLite

Estado: completada el 20 de noviembre de 2026.

Documento: [03-esquema-sqlite.md](03-esquema-sqlite.md).

- Carpeta `server/migrations` con el SQL portado, pragmas y tabla `admins`.
- Arranque local que crea `ygo.sqlite`, aplica el SQL y puede correr dos veces sin duplicar.
- Test o script que confirma `foreign_keys`, un insert que viola el unique de temporada y un delete de jugador que borra sus mazos.

Salida: un archivo SQLite vacío, con las 15 tablas de dominio más `admins`, abierto en local.

## Fase 2. Servidor, salud y auth

Estado: completada el 20 de noviembre de 2026.

Documentos: [02-arquitectura-destino.md](02-arquitectura-destino.md), [05-autenticacion.md](05-autenticacion.md).

- Hono sirve `GET /api/health` y los estáticos cuando existe `dist/`.
- Login, logout y `GET /api/auth/me` con cookie.
- Bootstrap del admin desde variables, sin pisar un admin ya creado.
- Decisión explícita de seguir con esta API. Si en este punto se prefiere no mantener servidor, se para y se reabre el plan B (PocketBase) antes de portar pantallas. No se hacen las dos cosas a la vez.

Decisión tomada: se sigue con la API Hono. PocketBase no se implementa.

Salida: en local, un login correcto pone `canEdit` y un login malo no.

## Fase 3. Lecturas

Estado: completada el 20 de noviembre de 2026.

Documento: [04-api-y-transacciones.md](04-api-y-transacciones.md), sección de lecturas.

- Endpoints de players, torneos, ligas, temporadas y dashboard.
- `src/lib/api.ts` reemplaza las lecturas. Las escrituras de la UI pueden quedar deshabilitadas en esta fase, o seguir apuntando a Supabase solo en un branch que no se despliega.
- Pantallas: Dashboard, Players, PlayerProfile (solo ver), Tournaments, TournamentDetail, Rankings, Leagues, LeagueDetail, SeasonDetail.

Salida: con el sqlite ya importado por la fase 5 en un entorno de prueba, o con un seed mínimo si la fase 5 todavía no corrió, las pantallas muestran los mismos nombres y puntajes. Lo esperado contra datos reales es el ranking del documento 01 (Chino 15, total global 81).

La fase 5 puede adelantarse y correr sobre el esquema de la fase 1, para que esta fase ya use el export real.

## Fase 4. Escrituras

Estado: completada el 20 de noviembre de 2026.

Documento: [04-api-y-transacciones.md](04-api-y-transacciones.md), secciones CRUD y operaciones de dominio.

- Mover el cálculo de `tournamentPoints.ts`, `leaguePoints.ts` y el cierre de `BracketView` al servidor, sin cambiar la fórmula de `matchScoring.ts`.
- Transacción por operación de dominio. Un test fuerza un fallo a mitad (por ejemplo, transacción que tira después de actualizar al jugador) y comprueba que el sqlite no cambió.
- CRUD de jugadores, mazos, torneos, ligas, temporadas e inscripciones.
- Quitar `@supabase/supabase-js`, `src/lib/supabase.ts` y las variables `VITE_SUPABASE_*`.
- PWA: `/api` no se precachea. Sube la revisión del service worker.

Salida: en local se puede registrar un duelo de liga de prueba y revertir un partido de prueba. Los tests de transacción pasan. El build de producción no menciona Supabase.

Los datos de prueba de esta fase no se cargan en el sqlite que va al corte.

## Fase 5. Import y verificador

Estado: completada el 20 de noviembre de 2026.

Documento: [06-migracion-de-datos.md](06-migracion-de-datos.md).

- Export JSON o SQL a `data/export/`, carpeta en `.gitignore`.
- Cargador en una transacción, conservando UUID.
- Verificador con las cifras del documento 06 y salida distinta de 0 si algo no cierra.
- El verificador también afirma las rarezas: partido pending en Torneo casa Cristian, 28 duelos pending en Invierno, temporada 2 con nombre null y un duelo pending.

Salida: contra el export del día, el verificador imprime todos los controles en verde. Este comando se vuelve a correr el día del corte, no se recicla la salida de un día anterior.

## Fase 6. Imagen y Coolify de prueba

Estado: completada el 27 de noviembre de 2026.

Documento: [07-despliegue-coolify.md](07-despliegue-coolify.md).

- Dockerfile de dos stages.
- Recurso en Coolify con volumen `/data`, variables y healthcheck.
- Dominio de prueba, no el definitivo.
- Backup `.backup` probado: generar uno, romper una copia, restaurar, y ver que el verificador sigue en 0.
- Recorrido manual: ranking, Torneo casa Cristian, temporada 2 de Liga 133 Simple, login, alta y borrado de un jugador de prueba.

Salida: el dominio de prueba sirve la app con los datos reales importados y el jugador de prueba ya no está.

## Fase 7. Corte

Documento: [08-corte-y-rollback.md](08-corte-y-rollback.md).

- Export fresco, import, verificador en 0, backup fuera del contenedor.
- Dominio definitivo apuntando a Coolify.
- PWA reabierta en un teléfono.
- Acta con conteos, suma de puntos y ruta del backup.
- Supabase deja de ser el origen de la app y se conserva 14 días.

Salida: una carga real nueva (aunque sea un ajuste que después se documente) queda en SQLite y sobrevive un redeploy de Coolify. El volumen no se recrea con la imagen.

## Fase 8. Cierre de Supabase

- A los 14 días sin rollback, pausar el proyecto `yugioh-tournament` en el panel.
- Confirmar que existen al menos 14 backups diarios del sqlite.
- Borrar el proyecto de Supabase solo con una confirmación explícita, en otro momento.

Salida: la app depende del VPS y del volumen `/data`. El repositorio ya no tiene cliente de Supabase.

## Fuera de este plan

- Cambiar la fórmula de puntos (el 3 por victoria viejo contra el 1 por victoria de la v2).
- Completar el partido pending de Torneo casa Cristian o los 28 duelos de Invierno.
- Agregar router, cuentas de jugador o subida de fotos.
- Compartir Postgres con otra app del VPS.
