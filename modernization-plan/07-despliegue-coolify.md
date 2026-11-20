# 07. Despliegue en Coolify

Destino: el VPS que ya corre Coolify 4.7.6, healthy. La app es un recurso nuevo. No se reutiliza el volumen ni la base de otras aplicaciones del host.

## Recurso

| Pieza | Valor |
|---|---|
| Tipo | Aplicación Docker, Dockerfile del repo |
| Proceso | Node escucha en el puerto que Coolify inyecta (`PORT`, default 3000) |
| Volumen | montado en `/data` |
| Archivo | `/data/ygo.sqlite` y, con WAL, `/data/ygo.sqlite-wal` y `/data/ygo.sqlite-shm` |
| Healthcheck | `GET /health` o `GET /api/health` responde 200 con el archivo abierto |
| Dominio | el que se asigne en Coolify, con el proxy HTTPS del panel |

El volumen tiene que incluir los archivos `-wal` y `-shm`, no solo el `.sqlite`. Por eso se monta el directorio `/data`, no un bind de un único archivo.

## Imagen

- Base `node:22-alpine` si `node:sqlite` en esa versión ya no pide flag experimental. Si lo pide, la imagen de build instala lo necesario para compilar `better-sqlite3` y el stage final se queda con el binario.
- Stage de build: `npm ci`, `npm run build` (Vite) y el compile de TypeScript del servidor.
- Stage final: solo producción, `dist/`, el servidor y `server/migrations`.
- El servidor, al arrancar: abre `/data/ygo.sqlite`, aplica migraciones pendientes, hace bootstrap del admin si `admins` está vacía, después escucha.
- `GET /api/*` lo resuelve Hono. El resto sirve `dist/` con fallback a `index.html` para que la PWA recargue en cualquier ruta. Hoy la app no usa el path del browser para navegar; el fallback igual evita un 404 si alguien refresca.

## Variables

| Variable | Uso |
|---|---|
| `PORT` | La pone Coolify |
| `DATA_DIR` | `/data` |
| `SESSION_SECRET` | Firma o identifica sesiones. Largo, aleatorio, solo en Coolify |
| `ADMIN_EMAIL` | `marcospolischuk@gmail.com` en el primer arranque |
| `ADMIN_PASSWORD_HASH` | bcrypt costo 12, generado fuera del repo. Solo se usa si `admins` está vacía |

No se definen `VITE_SUPABASE_URL` ni `VITE_SUPABASE_ANON_KEY` en este recurso.

## Backup

Tarea programada en Coolify, o un comando del mismo contenedor, una vez al día:

```bash
sqlite3 /data/ygo.sqlite ".backup '/data/backups/ygo-$(date -u +%Y%m%dT%H%M%SZ).sqlite'"
```

`.backup` usa la API online de SQLite y no copia un WAL a medias. Se conservan 14 archivos y se borra el resto. Restaurar es parar el contenedor, reemplazar `/data/ygo.sqlite` (y borrar `-wal` / `-shm` viejos) y volver a arrancar.

El backup no se guarda dentro de la imagen. Si el volumen de Coolify es el único disco, una copia semanal sale del VPS (otro directorio del host o el mecanismo de backup que ya use el servidor).

## Primer despliegue, antes del corte

1. Crear la app en Coolify apuntando al repo, sin dominio público todavía, o con un dominio de prueba.
2. Montar el volumen vacío.
3. Cargar las variables.
4. Desplegar. El arranque crea el archivo, aplica el esquema y inserta el admin.
5. Correr el import del documento 06 contra ese archivo (un comando one-shot en el contenedor, o un script local que escriba el sqlite y después se copia al volumen).
6. El verificador sale en 0.
7. Probar en el dominio de prueba: ranking con los 8 jugadores y 81 puntos totales, los tres torneos, las dos ligas, login del admin, un alta de jugador de prueba y su borrado.

Ese alta de prueba se borra antes del corte para no apartarse de las 8 filas de `players`. Si se prefiere no escribir, el ensayo de escritura se hace sobre una copia del sqlite, no sobre el archivo que va a producción.

## Qué no hacer en el panel

- No adjuntar esta app a una base Postgres existente del VPS.
- No poner el sqlite en el sistema de archivos de la imagen: se pierde en cada deploy.
- No activar el autodeploy sobre `main` hasta que el corte del documento 08 haya terminado. Un push a medias durante la ventana republicaría un build mezclado.
