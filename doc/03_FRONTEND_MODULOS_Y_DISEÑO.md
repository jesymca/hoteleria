# 03 — Módulos Frontend, Rutas, Tiempo Real y Diseño Editorial

## 1. Inventario de Módulos (`public/js/`)

| Módulo | Responsabilidad Principal | Detalles Clave |
| :--- | :--- | :--- |
| `app.js` | Arranque, sesión sin recarga, carrusel Destacados y buscador **Busca un Hotel** | Caché BCV (600 s), filtrado runtime en memoria (`dirSearchInput`, `dirMaxPriceSelect`, `dirSortSelect`, chips de servicio), modal de oferta y valoración pública |
| `api.js` | Cliente HTTP REST (`/api/*`) | Deduplicación de `GET` concurrentes (`inFlightGets`), manejo 401, invalidación de bootstrap y emisión automática de `BroadcastChannel('hoteleria_live_sync')` tras mutaciones |
| `state.js` | Estado en `localStorage` + bootstrap en memoria | Claves `saas_hotel_jwt`, `saas_hotel_user`, `saas_hotel_data`, `saas_bcv_rate`; helpers RBAC (`isHotelAdmin`, `isStaff`, `hasDepartmentPermission`) |
| `router.js` | Enrutador `#hash` + detector de pase de huésped | Detecta `?estadia=TOKEN` o `#estadia/TOKEN`, llama `LiveSync.stop()` en cada cambio, alterna meta `robots` (`index, follow` vs `noindex, nofollow`) |
| `live-sync.js` | Motor de escucha en vivo | Pausa polling si `!document.hidden === false` o hay modal `.modal.show`, sincroniza entre pestañas (< 50 ms) y entre dispositivos (polling ligero 8 s por `fingerprint`) |
| `qr-service.js` | Generador QR ISO-18004 puro + WhatsApp 1-Clic + Tarjeta imprimible | Codificación Byte UTF-8 ECC-M sin CDN externo; `openPassModal`, `printPass`, `buildWhatsAppUrl` normalizando prefijos `04xx` -> `584xx` |
| `guest-portal.js` | Factura Digital Minimalista del Huésped y Encuesta Post-Estancia | Muestra hospedaje, consumos live y abonos; tras `CHECKED_OUT` pagado cambia automáticamente a estrellas + comentario para ranking del hotel |
| `pdf-service.js` | Facturas PDF personalizadas | Carga diferida (`preload()`) de `jsPDF` + `autoTable`, logo opcional del hotel, prefijo/correlativo y totales ajustados en USD + VES a tasa BCV |
| `views-hotel.js` | Panel operativo completo del hotel | Rack visual en vivo con saldos por habitación, Check-in con Pase QR inmediato, Cobro POS consolidado, 35 áreas POS con cuenta viva del huésped, Ajustes con vitrina pública |
| `views-admin.js` | Consola SuperAdmin | Comercios, barras de progreso de licencia (`COMMERCIAL`, `COURTESY`, `TRIAL`), auditoría de pagos SaaS, bancos y salud de API |
| `ui.js` / `uploader.js` | Modales/toasts Bootstrap 5.3 y subida a R2 | Prohibido usar `alert()` o `confirm()`; compresión `<canvas>` máx. 800 px |

---

## 2. Sistema de Diseño (`/anti-ai-design`)

- **Dirección Estética:** **Caribe Editorial Hospitality** — lienzo cálido `#FAF7F2`, primario `#0F4C4C` (Teal Caribeño), acentos terracota `#C4683F` y ámbar `#D97706`, tipografía `Fraunces` (titulares) + `Plus Jakarta Sans` (lectura) + `JetBrains Mono` (`font-mono-num` / `tabular-nums` en montos USD y Bs.).
- **Tokens Congelados:** Definir variables únicamente en `public/css/foundation.css` y consumirlas en `public/css/app.css` (soporta tema claro/oscuro `[data-theme="dark"]`).
- **Iconografía:** Exclusivamente **Bootstrap Icons (`bi-*`)** cargados vía CDN. No introducir emojis en botones, `<option>`, modales ni toasts.
- **Carga sin Saltos (Zero CLS):** Usar `.skeleton-card` / `.skeleton-line` mientras responden las APIs; respetar `prefers-reduced-motion` y `min-height: 100dvh`.

---

## 3. Rutas y Permisos (`#hash` / `?estadia`)

- **Públicas:** `#inicio`, `#destacados`, `#busca-un-hotel`, `#beneficios`, `#login`, `#registro`, más páginas estáticas limpias `/privacy` y `/terms`.
- **Pase Digital del Huésped (sin login, token firmado en BD):** `/?estadia=<guest_token>` o `/#estadia/<guest_token>`.
- **Operación Hotel (`HOTEL_ADMIN` o `HOTEL_STAFF` según permisos):** `#habitaciones` (Rack), `#limpieza`, `#reservas`, `#consumos`, `#facturacion`, `#areas`, `#ajustes`, `#pagos` (restringido a Admin o staff con permiso `ADMINISTRACION` / `SUBSCRIPCION`), y los 35 puntos POS (`#restaurante`, `#bar`, `#spa`, `#lanchas`, etc.).
- **SuperAdmin:** `#admin-comercios`, `#admin-pagos`, `#admin-ventas`, `#admin-bancos`, `#admin-metodos`, `#admin-conectividad`.

---

## 4. Pipeline SEO, PWA y Assets (`scripts/build-seo.mjs`)

`npm run build` ejecuta `node scripts/build-seo.mjs`:
1. Resuelve la URL base (`SITE_URL || PUBLIC_SITE_URL || VERCEL_PROJECT_PRODUCTION_URL || VERCEL_URL || 'https://hoteleria-herrejose.vercel.app'`).
2. Actualiza idempotente `canonical`, `og:url`, `og:image`, `twitter:image`, bloque JSON-LD (`Organization`, `WebSite`, `SoftwareApplication`), `public/robots.txt` y `public/sitemap.xml`.
3. Valida existencia y pesos (`og-image.png < 1 MB`), estructura de `site.webmanifest`, único `<h1>` por documento HTML, jerarquía `h1 -> h2 -> h3`, atributos `alt` en imágenes y sintaxis ES (`node --check`) en todos los `.js` de `api/` y `public/js/`.
