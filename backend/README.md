# Trazabilidad Cafetera API

API REST en Go, Gin, GORM y MySQL 8 para trazabilidad de cosechas, evidencias y transacciones de café.

## Inicio rápido con Docker

Desde la raíz del proyecto, el Compose principal levanta la API y el frontend
y reutiliza MySQL, sin crear otro servidor de base de datos:

```sh
cd ..
cp .env.example .env
# Configure la conexión MySQL existente y los puertos en el .env de la raíz.
docker compose up -d --build
cd backend
```

La aplicación web escucha en `http://localhost:3000`; la API en
`http://localhost:8081` (Swagger en `/swagger/index.html`, salud en `/health`).
El único archivo de configuración es `.env` en la raíz y contiene los datos de
conexión a MySQL, la red Docker, el secreto JWT y los puertos. El contenedor API
se conecta a MySQL mediante `DB_HOST` y `DB_DOCKER_NETWORK`. La base existente
debe tener el esquema de `sql/init.sql`.

Si necesita levantar solo la API desde este directorio, pase el `.env` de la
raíz explícitamente:

```sh
docker compose --env-file ../.env up --build
```

### MySQL en otro contenedor o proyecto Compose

Los contenedores de proyectos Compose distintos no comparten DNS ni red automáticamente. Conecta la API y MySQL a una red Docker externa común y usa el alias del servicio de MySQL como `DB_HOST` (por ejemplo, `mysql`). Si la red ya existe, configura su nombre en `.env` como `DB_DOCKER_NETWORK` y arranca la API con el overlay:

```sh
docker compose --env-file ../.env -f docker-compose.yml -f docker-compose.external-db.yml up --build -d
```

En el `.env` de la raíz, establece `DB_DOCKER_NETWORK` al nombre real de esa
red. El contenedor MySQL también debe estar conectado a ella con el alias
configurado en `DB_HOST`. Si MySQL está en otro servidor, usa su nombre DNS/IP
accesible desde el contenedor y su puerto en `DB_PORT`. Para este Compose
alternativo, usa también `--env-file ../.env`.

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
