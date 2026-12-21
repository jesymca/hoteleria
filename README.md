# Hotelería Venezuela SaaS — Plataforma de Control Hotelero en Tiempo Real y Directorio Turístico

> **Para Agentes de IA y Desarrolladores:** Antes de explorar archivos extensos del repositorio, lee [doc/00_AI_PLAYBOOK.md](doc/00_AI_PLAYBOOK.md). Contiene el mapa exacto de módulos, líneas clave, contratos API e invariantes diseñado para ahorrar contexto y tokens en cada intervención.

---

## Propósito y Visión

Este proyecto nace con el objetivo de **tecnificar el sector turístico de Venezuela** (hoteles, posadas, campamentos y alojamientos independientes) mediante herramientas digitales de **bajo costo y alta eficiencia**, impulsando una economía sana donde la **ciencia y la tecnología** formen parte cotidiana de la operación hotelera.

Toda la plataforma opera desde **computadoras, laptops, tablets y teléfonos móviles**, conectando en tiempo real a:
- **Áreas de Consumo (Restaurante, Bar, Piscina, Spa, Tours, Lanchas y 35 departamentos POS):** cualquier comida, bebida o servicio cargado a una habitación actualiza la deuda al instante.
- **Recepción y Administración:** el Rack visual, Consumos, Cobros POS y la Facturación final escuchan los cambios en vivo para emitir comprobantes PDF exactos a la Tasa Oficial BCV.
- **Huésped (Experiencia Digital Cero Fricción):** al registrarse, recibe por **WhatsApp (1 clic)** o **Código QR impreso/escaneable** un enlace minimalista a su **Factura Digital en Vivo**. Al finalizar su estancia y liquidar el pago completo, el mismo enlace evoluciona automáticamente a una sección de **Calificar Servicio**, cuyo puntaje alimenta el **Ranking Público** y el buscador **"Busca un Hotel"**.

---

## Lenguajes y Tecnologías que Potencian el Aplicativo

La aplicación prescinde de *bundlers* pesados para lograr despliegues ultrarrápidos, mantenibilidad directa y consumo mínimo de recursos en la nube:

| Capa | Lenguajes y Estándares | Librerías y Servicios | Rol en la Plataforma |
| :--- | :--- | :--- | :--- |
| **Frontend SPA & Portal Huésped** | **JavaScript ES6+ (ES Modules nativos)**, **HTML5 Semántico**, **CSS3** | Bootstrap 5.3, Bootstrap Icons, `jsPDF` + `autoTable` (carga diferida), **QR ISO-18004 puro en JS** | Interfaz reactiva por *hash routing* (`#ruta`) y portal público sin login (`?estadia=TOKEN`). Design tokens editoriales (**Caribe Editorial Hospitality**). |
| **Backend Serverless** | **JavaScript (Node.js ES Modules)** | Vercel Serverless Functions (`api/*.js`), `bcryptjs`, `jsonwebtoken` | 8 endpoints HTTP sin estado con autenticación JWT, aislamiento multi-tenant estricto y generación segura de folios. |
| **Base de Datos Relacional** | **SQL (SQLite / libSQL)** | Turso DB (`@libsql/client`) | Persistencia transaccional por lotes (`db.batch`), 18 tablas normalizadas y 18 índices de consulta multi-hotel. |
| **Sincronización en Tiempo Real** | **Web APIs (`BroadcastChannel`, `fetch`, `Visibility API`)** | Motor adaptativo `LiveSync` + `/api/ops/sync` + `/api/folio` | Propagación instantánea entre pestañas (< 50 ms) y polling incremental ligero por huella entre tablets, PC y móviles. |
| **Almacenamiento Multimedia** | **Protocolo S3** | Cloudflare R2 (`@aws-sdk/client-s3`) | Compresión de logotipos y comprobantes en `<canvas>` del navegador (máx. 800 px WebP/JPEG) antes de subir mediante URLs prefirmadas. |
| **SEO, PWA y Automatización** | **Node.js CLI (`scripts/build-seo.mjs`)**, **JSON-LD**, **XML** | Schema.org (`Organization`, `WebSite`, `SoftwareApplication`), Open Graph / X Cards, `site.webmanifest` | Generación idempotente de `canonical`, `sitemap.xml`, `robots.txt` y verificación de assets y sintaxis JS durante `npm run build`. |

---

## Arquitectura y Escalabilidad Existente

Diseñada específicamente para rendir con agilidad incluso sobre la **capa gratuita de Vercel** y bases remotas en la nube:

1. **Multi-Tenancy Estricto Indexado (`hotel_id`):** Cada hotel opera aislado dentro de la misma instancia con consultas filtradas e indexadas (`18` índices B-Tree), permitiendo escalar a cientos de posadas y hoteles sin infraestructura dedicada por cliente.
2. **Arranque en Frío Optimizado (`schema_version`):** La inicialización de base de datos verifica la versión de esquema en un solo viaje HTTP en lugar de ejecutar DDL secuencial en cada invocación Serverless.
3. **Bootstrap en Login (`0` cascadas HTTP):** Al iniciar sesión, `/api/auth` entrega el JWT junto con habitaciones, tipos, reservas/consumos iniciales y tasa BCV en una sola respuesta; la navegación evita recargas de página.
4. **Edge CDN Caching + Deduplicación de Peticiones:** Los catálogos públicos (`/api/ratings`, `/api/billing/bcv`, `/api/admin/banks`) exponen cabeceras `Cache-Control` (`s-maxage` / `stale-while-revalidate`) para ser servidos desde el Edge de Vercel, mientras el cliente deduplica peticiones `GET` simultáneas en vuelo.
5. **Tiempo Real Sin WebSockets Persistentes:** Al no mantener conexiones TCP abiertas (incompatibles con funciones Serverless gratuitas de 10 s), `LiveSync` usa huellas criptográficas/numéricas ligeras, se pausa cuando la pestaña está oculta y se dispara al instante vía `BroadcastChannel` al registrar consumos en Restaurante/Bar/POS.
6. **Contabilidad Unificada (`folio-math.js`):** Tanto la tabla administrativa de Check-out, como el Rack, el POS y la Factura Digital del huésped comparten exactamente el mismo módulo matemático (`hospedaje + consumos - abonos = saldo`), evitando discrepancias entre lo consumido y lo facturado.

---

## Documentación Técnica (Optimizada para IA y Equipos)

Consulta el directorio [`doc/`](doc/00_AI_PLAYBOOK.md) antes de realizar cambios:
- [`doc/00_AI_PLAYBOOK.md`](doc/00_AI_PLAYBOOK.md) — **Punto de entrada obligatorio**, reglas de ahorro de tokens, anclas de código e invariantes.
- [`doc/01_VISION_Y_ARQUITECTURA.md`](doc/01_VISION_Y_ARQUITECTURA.md) — Principios de diseño, restricciones Serverless, flujo en tiempo real y economía del proyecto.
- [`doc/02_BASE_DE_DATOS_Y_API.md`](doc/02_BASE_DE_DATOS_Y_API.md) — Esquema Turso (`2026_v4`), contratos completos de los 8 endpoints API y lógica financiera.
- [`doc/03_FRONTEND_MODULOS_Y_DISEÑO.md`](doc/03_FRONTEND_MODULOS_Y_DISEÑO.md) — Módulos ES, rutas, permisos RBAC, QR/WhatsApp, Guest Portal y guía `/anti-ai-design`.
- [`doc/04_ESTADO_ACTUAL_Y_ROADMAP.md`](doc/04_ESTADO_ACTUAL_Y_ROADMAP.md) — Estado real verificado del desarrollo, cobertura de pruebas y próximos pasos.

---

## Despliegue en Producción (Vercel)

### Requisitos Previos
- Cuenta en **Vercel** (Plan Hobby/Gratuito o superior).
- Base de datos **Turso (libSQL)** y bucket **Cloudflare R2** (opcional si no se suben archivos externos).
- Node.js 18+ en entorno local o CI/CD.

### Pasos de Instalación y Despliegue
1. Clonar e instalar dependencias:
   ```bash
   git clone https://github.com/herrejose/hoteleria.git
   cd hoteleria
   npm install
   ```
2. Configurar las **Environment Variables** directamente en el panel privado de **Vercel** (`Settings -> Environment Variables`) o en un `.env` local no versionado (`.gitignore` lo excluye), tomando como referencia únicamente los nombres de clave declarados en [`.env.example`](.env.example):
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - `JWT_SECRET`
   - `SITE_URL` *(opcional; si se omite, `build-seo.mjs` toma `VERCEL_PROJECT_PRODUCTION_URL`)*
   - Variables de almacenamiento S3/R2 (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`)
3. Validar SEO, manifiesto PWA, assets y sintaxis completa con:
   ```bash
   npm run build
   ```
4. Desplegar a producción:
   ```bash
   vercel --prod
   ```

> **Seguridad:** Nunca subas ni documentes tokens, llaves privadas ni contraseñas en archivos Markdown o código cliente. Toda credencial reside exclusivamente en el entorno seguro del servidor.

---

## Licencia

Distribuido bajo licencia MIT. Ver [`LICENSE`](LICENSE).
