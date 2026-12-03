# Biblioteca Inteligente

Sistema web para gestionar una biblioteca: catálogo, préstamos, reservas, reseñas, avisos de vencimiento
y recomendación de libros según los gustos de cada lector.

| Capa | Tecnología |
|---|---|
| Backend | Java 21, Spring Boot 4 (Web MVC, Data JPA, Validation, Security, Actuator), JWT, BCrypt |
| Base de datos | PostgreSQL 17 (H2 en memoria para las pruebas) |
| Frontend | React 19 + Vite 8, aplicación instalable (PWA), avisos en tiempo real (Server-Sent Events) |
| Contenedores | Docker (imágenes multi-etapa) + Docker Compose, Nginx como servidor web y proxy inverso |
| CI/CD | Jenkins (`Jenkinsfile`) y GitHub Actions (`.github/workflows/ci.yml`) |

---

## Despliegue con Docker (recomendado)

### Arquitectura

```mermaid
flowchart LR
    U[Navegador] -- "http://localhost:8088" --> F
    subgraph web [red web]
        F[frontend<br/>Nginx :80]
        B[backend<br/>Spring Boot :8765<br/>1..N réplicas]
    end
    subgraph datos [red datos · internal]
        D[(db<br/>PostgreSQL :5432)]
    end
    F -- "/api (proxy + balanceo)" --> B
    B -- JDBC --> D
    D --- V[[volumen<br/>datos-postgres]]
```

| Servicio | Imagen | Qué hace | Puerto publicado |
|---|---|---|---|
| `frontend` | `biblioteca-inteligente/frontend` (Nginx 1.27) | Sirve la app React y reenvía `/api` al backend | `8088` (configurable con `APP_PORT`) |
| `backend` | `biblioteca-inteligente/backend` (JRE 21) | API REST, seguridad JWT, SSE, tareas programadas | ninguno (solo vía Nginx) |
| `db` | `postgres:17-alpine` | Base de datos | ninguno (red interna) |

**Imágenes.** Las dos imágenes propias se construyen en **dos etapas** (`Dockerfile` y `front-end/Dockerfile`):
una etapa compila (JDK + Maven / Node) y la imagen final solo lleva lo necesario para ejecutar
(JRE + `app.jar` / Nginx + archivos estáticos). El backend corre con un **usuario sin privilegios**,
las capas de dependencias se reutilizan entre builds (caché) y los `.dockerignore` dejan fuera
código innecesario y secretos.

**Volumen.** `datos-postgres` guarda los datos de PostgreSQL fuera del contenedor: se pueden borrar y
recrear los contenedores (`docker compose down` / `up`) sin perder libros, usuarios ni préstamos.

**Redes.** `web` une frontend y backend. `datos` une backend y base de datos y es **interna**: no tiene
salida a Internet y el frontend no puede llegar a PostgreSQL. Los contenedores se encuentran por
nombre (`backend`, `db`) gracias al DNS interno de Docker. Solo el puerto del frontend se publica en el equipo.

**Salud y orden de arranque.** Cada servicio tiene `healthcheck` (PostgreSQL con `pg_isready`, el backend
con `/actuator/health`, Nginx con una petición a `/`). Con `depends_on: condition: service_healthy`,
el backend espera a que la base acepte conexiones y Nginx espera a que el backend responda.

**Configuración.** Contraseñas y secreto JWT van en un archivo `.env` (no se sube a Git); ninguna imagen
contiene credenciales. También hay límites de memoria por servicio y `restart: unless-stopped`.

### Requisitos

- Docker Desktop (Windows/Mac) o Docker Engine + Docker Compose v2 (Linux).
- Puerto `8088` libre (o cámbialo con `APP_PORT` en `.env`).

### Pasos

1. Clona el repositorio y entra en la carpeta:
   ```bash
   git clone https://github.com/mari-div/biblioteca-inteligente.git
   cd biblioteca-inteligente
   ```
2. Crea tu archivo de variables a partir del ejemplo:
   ```bash
   cp .env.example .env          # en PowerShell: Copy-Item .env.example .env
   ```
   Edita `.env` y pon una contraseña para `POSTGRES_PASSWORD` y un secreto para `JWT_SECRET`
   (Base64, 32 bytes o más). Para generar el secreto:
   ```powershell
   [Convert]::ToBase64String((1..64 | ForEach-Object { Get-Random -Maximum 256 }))
   ```
   ```bash
   openssl rand -base64 64 | tr -d '\n'
   ```
3. Construye las imágenes y levanta todo:
   ```bash
   docker compose up -d --build
   ```
   La primera vez tarda unos minutos (descarga de imágenes base y dependencias de Maven).
4. Comprueba que los tres servicios están `healthy`:
   ```bash
   docker compose ps
   ```
5. Abre **http://localhost:8088**.

### Cuentas de ejemplo

Con `APP_DATOS_DEMO=true` (valor por defecto) y la base vacía, el backend carga 14 libros, autores,
géneros, reseñas y estas cuentas (contraseña `APP_DATOS_DEMO_PASSWORD`, por defecto `demo1234`):

| Rol | Correo |
|---|---|
| Administrador | `renata.paredes@correo.com` |
| Bibliotecario | `valentina.cruz@correo.com` |
| Lector | `camila.rojas@correo.com` |
| Lector | `diego.fernandez@correo.com` |

Si la base ya tiene libros, no se carga nada. Para un despliegue real pon `APP_DATOS_DEMO=false`.

### Escalar el backend

El backend no guarda sesión (JWT), así que se pueden levantar varias réplicas:

```bash
docker compose up -d --scale backend=3
```

Nginx reparte las peticiones entre ellas: el DNS de Docker devuelve las IP de todas las réplicas y Nginx
las vuelve a consultar cada 10 s. Cada respuesta de `/api` lleva la cabecera `X-Replica` con la réplica
que la atendió, y `docker compose logs frontend` muestra `replica=...` en cada línea.

Limitación conocida: los avisos en tiempo real (SSE) se envían desde la réplica en la que se creó el aviso,
así que con varias réplicas un usuario conectado a otra lo verá al recargar o en la siguiente consulta.
Resolverlo requiere un canal compartido entre réplicas (por ejemplo Redis Pub/Sub o `LISTEN/NOTIFY` de PostgreSQL).

### Comandos útiles

| Acción | Comando |
|---|---|
| Ver estado | `docker compose ps` |
| Ver logs del backend | `docker compose logs -f backend` |
| Reconstruir tras cambiar código | `docker compose up -d --build` |
| Parar (conserva los datos) | `docker compose down` |
| Parar y **borrar** los datos | `docker compose down -v` |
| Entrar a PostgreSQL | `docker compose exec db psql -U biblioteca -d DbBibliotecaInteligente` |
| Copia de seguridad de la base | `docker compose exec db pg_dump -U biblioteca DbBibliotecaInteligente > respaldo.sql` |
| Ver volúmenes y redes | `docker volume ls` · `docker network ls` |

### Problemas frecuentes

- **`POSTGRES_PASSWORD` / `JWT_SECRET` no definido**: falta el archivo `.env` (paso 2).
- **El puerto 8088 está ocupado**: cambia `APP_PORT` en `.env` y vuelve a ejecutar `docker compose up -d`.
- **Cambié la contraseña de PostgreSQL y el backend no conecta**: la contraseña se fija al crear el volumen.
  Usa la anterior, o borra los datos con `docker compose down -v`.
- **Docker Desktop (Windows) se cierra al arrancar con "remove ...dockerInference" o "...engine.sock:
  The file cannot be accessed by the system"**: quedaron sockets de una sesión anterior. Cierra Docker Desktop,
  renombra `%LOCALAPPDATA%\Docker\run` y `%LOCALAPPDATA%\docker-secrets-engine` y vuelve a abrirlo.

### Despliegue continuo con Jenkins

El `Jenkinsfile` hace el ciclo completo en cada cambio de `main`:

1. **Backend**: `mvnw verify` (compila y pasa las pruebas).
2. **Frontend**: `npm ci`, lint y build.
3. **Imágenes Docker**: construye `biblioteca-inteligente/backend` y `/frontend` etiquetadas con el número de build.
4. **Desplegar**: `docker compose up -d --no-build --wait` con esas imágenes. Reemplaza los contenedores del
   backend y del frontend, deja intacta la base de datos (volumen) y espera a que todo esté `healthy`.
   Si algo no arranca, la etapa falla.

Jenkins revisa GitHub cada 5 minutos (`pollSCM`), así que un merge a `main` se despliega solo, sin pulsar nada.
Si falla una etapa anterior, no se despliega y sigue en marcha la versión anterior.

**Configuración (una sola vez).** Las contraseñas no están en Git. Jenkins las lee de una credencial:

1. Jenkins → *Administrar Jenkins* → *Credentials* → *System* → *Global credentials* → *Add Credentials*.
2. *Kind*: **Secret file**. *File*: tu archivo `.env`. *ID*: **`biblioteca-env`**. Guardar.

Sin esa credencial el pipeline sigue probando y construyendo, pero omite el despliegue y queda en amarillo
(*unstable*). El agente de Jenkins necesita Docker en marcha; si no lo tiene, omite imágenes y despliegue.

---

## Desarrollo sin Docker

Requisitos: JDK 21, Node 22 y PostgreSQL con una base `DbBibliotecaInteligente`.

1. Copia `application-local.properties.example` como `application-local.properties` y pon tu contraseña de
   PostgreSQL y un `JWT_SECRET`.
2. Backend (puerto 8765): `./mvnw spring-boot:run` (en Windows `mvnw.cmd spring-boot:run`).
3. Frontend (puerto 5173): `cd front-end && npm install && npm run dev`. Vite reenvía `/api` al backend.

La app también tiene un **modo demostración** (Ajustes → modo demo) que funciona sin backend, con datos
guardados en el navegador.

## Pruebas e integración continua

- `./mvnw verify`: 42 pruebas (servicios, reglas de préstamos y reservas, seguridad por rol, SSE) sobre H2.
- `cd front-end && npm run lint && npm run build`.
- **Jenkins** (`Jenkinsfile`): pruebas, lint y build, imágenes Docker y despliegue automático
  (ver "Despliegue continuo con Jenkins").
- **GitHub Actions** (`.github/workflows/ci.yml`): backend, frontend y construcción de las imágenes Docker en cada push y pull request a `main`.
