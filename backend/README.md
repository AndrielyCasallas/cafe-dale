# Trazabilidad Cafetera API

API REST en Go, Gin, GORM y MySQL 8 para trazabilidad de cosechas, evidencias y transacciones de café.

## Inicio rápido con Docker

Desde la raíz del proyecto, el Compose principal levanta la API y el frontend
y reutiliza MySQL, sin crear otro servidor de base de datos:

```sh
git clone git@github.com:AndrielyCasallas/cafe-dale.git /opt/cafe-dale
cd /opt/cafe-dale
cp .env.example .env
# Configure MYSQL_* y JWT_SECRET en el .env; no lo suba al repositorio.
test -f screenshot-match/Dockerfile
docker compose up -d --build
```

Despliegue siempre el repositorio completo. El frontend vive en
`screenshot-match/` y ese directorio debe contener su `Dockerfile`; copiar
únicamente `backend/` o clonar sin los archivos del frontend hace que Docker
falle al construir el servicio frontend.

La aplicación web escucha en `http://localhost:3000`; la API en
`http://localhost:8081` (Swagger en `/swagger/index.html`, salud en `/health`).
El único archivo de configuración es `.env` en la raíz; usa `MYSQL_HOST`,
`MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER` y `MYSQL_PASSWORD` para conectarse
a una instancia MySQL existente. La base debe tener el esquema de `sql/init.sql`.

Si necesita levantar solo la API desde este directorio, pase el `.env` de la
raíz explícitamente:

```sh
docker compose --env-file ../.env up --build
```

### MySQL en otro contenedor o proyecto Compose

Los contenedores de proyectos Compose distintos no comparten DNS ni red automáticamente. Conecta la API y MySQL a una red Docker externa común y usa el alias del servicio MySQL como `MYSQL_HOST` (por ejemplo, `mysql`). Si la red ya existe, define `DB_DOCKER_NETWORK` al ejecutar Compose y usa el overlay:

```sh
docker compose --env-file ../.env -f docker-compose.yml -f docker-compose.external-db.yml up --build -d
```

Si MySQL está en otro contenedor, conecta API y MySQL a una red Docker externa
común y usa su alias como `MYSQL_HOST`. Para este Compose alternativo, usa
`--env-file ../.env` y define `DB_DOCKER_NETWORK` en el entorno de Compose.

Para iniciar sesión de desarrollo, las cuentas semilla usan la contraseña `password`:

| Rol | Correo |
|---|---|
| productor | productor@example.com |
| intermediario | intermediario@example.com |
| centro_acopio | acopio@example.com |
| exportadora | exportadora@example.com |
| comprador_exterior | comprador@example.com |
| admin | admin@example.com |

Estas credenciales son únicamente para desarrollo/hackathon. Cambie o elimine las cuentas semilla y secretos antes de desplegar públicamente. El registro público no permite crear administradores.

## Comportamiento del flujo

- Productores crean fincas y cosechas. Las fases y evidencias se gestionan por etapa: productor (1), intermediario (2), centro de acopio (3), exportadora (4) y comprador exterior (5 y 6); administradores pueden gestionar cualquier etapa.
- Las compraventas solo las puede registrar una de las partes y deben seguir la cadena productor → intermediario → centro de acopio → exportadora → comprador exterior.
- Los pesos persistidos y usados en cálculos están en kg. Las respuestas de cosecha exponen `equivalencias_peso`; las transacciones exponen equivalencias de peso y valor para bultos de 62,5/70 kg y cargas de 125 kg.
- Al crear una cosecha se crea su fase 1. Las fases deben registrarse sin saltos; al avanzar, la fase anterior se cierra automáticamente. Una fase existente puede actualizarse y las fases futuras no se pueden adelantar.
- Los archivos de evidencia (foto/audio, máximo 15 MB) quedan en `./uploads` y se sirven desde `/uploads/...`. Las notas de texto se envían como JSON.
- Los precios siguen la cadena productor → intermediario → centro de acopio → exportadora → comprador exterior. El usuario autenticado debe ser una de las partes de la compraventa.
- `GET /api/usuarios` requiere autenticación y devuelve únicamente IDs, nombres y roles de participantes activos de la cadena, para completar compraventas en el frontend.

Todos los endpoints operativos requieren un token JWT Bearer válido en `Authorization`, salvo salud, registro, inicio de sesión y lectura de regiones. Los tokens expiran en 24 horas.
