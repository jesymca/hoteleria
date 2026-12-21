# 00 — AI Playbook (Lectura Obligatoria · Ahorro de Tokens)

> **Regla de Oro para cualquier Agente IA:** Lee este archivo completo (~100 líneas) **antes** de abrir archivos fuente. **Nunca leas enteros** `public/js/views-hotel.js` (4,329 líneas) ni `api/ops.js` (1,319 líneas). Usa `rg -n` o las anclas exactas de esta guía y abre solo bloques de 40–100 líneas.

---

## 1. Índice Rápido de Archivos y Anclas Exactas (v2026_v5)

| Necesitas tocar... | Archivo exacto | Anclas / Líneas verificadas |
| :--- | :--- | :--- |
| **Rack, Check-in, Cobros POS, QR/WhatsApp, Ajustes, POS Departamentos** | `public/js/views-hotel.js` | `renderRack`: L85 · `showCheckInModal`: L915 · `showPOSCobroModal`: L1100 · `showPaymentMethodsModal`: L1335 · `showPaymentAuditModal`: L1537 · `renderLimpieza`: L1642 · `renderReservas`: L1724 · `showNewBookingModal`: L1922 · `renderConsumos`: L2085 · `renderFacturacion`: L2238 · `renderAreas`: L2614 · `renderAjustes`: L3372 · `renderPagos`: L3633 · `renderServicioPOS`: L3847 |
| **Módulos SuperAdmin** | `public/js/views-admin.js` | `renderVentas`: L8 · `renderPagos`: L62 · `renderComercios`: L178 · `renderBancos`: L463 · `renderMetodos`: L555 · `renderConectividad`: L657 |
| **Landing, Destacados y Buscador "Busca un Hotel"** | `public/js/app.js` | `fetchBcvRate`: L42 · `loadPublicDirectory`: L91 · `renderDirectoryResults`: L204 · `openHotelOfferModal`: L359 · `openRateHotelModal`: L449 |
| **Router SPA + Portal Huésped** | `public/js/router.js` | Hash pública/privada, `#estadia/TOKEN`, `?estadia=TOKEN` y llamada a `LiveSync.stop()` al cambiar ruta |
| **Portal Digital del Huésped + Encuesta Post Check-out** | `public/js/guest-portal.js` | Modo `ACTIVE_FOLIO`, `CHECKED_OUT_BALANCE` y `RATING_READY` (sin Factura Cero) |
| **Generador QR ISO-18004 + WhatsApp + Tarjeta Imprimible** | `public/js/qr-service.js` | QR SVG puro local (`toSvg`), `openPassModal`, `printPass`, `buildWhatsAppUrl` |
| **Sincronización en Tiempo Real** | `public/js/live-sync.js` | `watchAdmin` (`/api/ops/sync`), `watchGuestFolio` (`/api/folio?onlyVersion=1`), `BroadcastChannel` |
| **API Operativa del Hotel** | `api/ops.js` | `/sync`: L95 · `/rooms/status`: L154 · `/bookings/checkout`: L185 · `/payment-methods`: L300 · `/guest-payments`: L370 · `/guests`: L500 · `/expenses`: L543 · `/departments`: L591 · `/catalog` + `/catalog/charge`: L712 · `/bookings` + `/bookings/summary`: L1005 · `/rooms`: L1167 |
| **Cuenta Digital del Huésped y Calificación** | `api/folio.js` | `GET /api/folio?token=...` (o `onlyVersion=1`) · `POST /api/folio` (`hotel_ratings`) |
| **Contabilidad Única de Estadía** | `api/_lib/folio-math.js` | `computeBookingFinancials`, `generateGuestToken`, `round2` |
| **Esquema DB y Migración Fast-Path** | `api/_lib/turso.js`, `schema.sql`, `seed-ejemplo.js` | `SCHEMA_VERSION = '2026_v5'`, `initDB()`, 18 índices y semilla `hotel@ejemplo` |
| **Auth + Bootstrap + Tasa BCV + Google OAuth** | `api/auth.js`, `api/_lib/bcv.js`, `api/_lib/auth.js` | `buildBootstrapPayload`, `/google-config`, `getBcvRate`, `getQuery(req)` |
| **Build SEO, PWA y Verificación JS** | `scripts/build-seo.mjs` | Actualiza `canonical`, `sitemap.xml`, `robots.txt`, JSON-LD y valida sintaxis (`npm run build`) |

---

## 2. Protocolo de Intervención en 4 Pasos (Bajo Consumo de Contexto)

1. **Ubicar primero:** Consulta la tabla anterior o corre `rg -n "<simbolo>" api/ public/js/`. No abras `/anti-ai-design/*` a menos que vayas a redefinir tokens o reglas de UI.
2. **Leer lo justo:** Lee en `doc/02_BASE_DE_DATOS_Y_API.md` la forma exacta de la tabla o endpoint que necesitas antes de abrir JS largo.
3. **Preservar invariantes obligatorios:**
   - **Cálculo financiero único:** Nunca dupliques fórmulas de saldo o abonos en cliente o API; usa `api/_lib/folio-math.js` en backend y `GET /api/ops/bookings/summary` en modales críticos.
   - **Query params seguros:** Usa siempre `getQuery(req)` de `api/_lib/auth.js` (nunca `req.query.x` directo sin respaldo).
   - **Multi-tenancy:** Toda query de hotel filtra por `hotel_id = auth.hotelId`. Staff usa `users.hotel_id` + `staff_permissions`.
   - **SQLite CHECK constraints:** Mantén `rooms.status` (`AVAILABLE, RESERVED, OCCUPIED, CLEANING, MAINTENANCE, OUT_OF_SERVICE`) e `invoices.payment_status` (`PAID, PENDING, CREDIT, VOIDED, REFUNDED`). Si agregas columnas/tablas en `turso.js`, incrementa `SCHEMA_VERSION` y actualiza `schema.sql`.
   - **BCV bajo demanda:** No dispare peticiones automáticas al API de DolarAPI por navegación; usa caché de 10 min (`State.isBcvStale(600000)`).
   - **Tiempo real en Vercel Hobby:** No intentes montar WebSockets ni SSE largos (>10 s) en `api/`. Extiende `LiveSync` (`public/js/live-sync.js`) y las huellas de `/api/ops/sync` o `/api/folio`.
   - **UI y Anti-AI Design:** Iconos unificados **Bootstrap Icons (`bi-*`)**, **cero emojis en UI**, **cero `alert()` / `confirm()` nativos** (usa `UI.showToast` / `UI.confirm`), tokens congelados en `public/css/foundation.css`.
   - **Sin bundlers ni secretos:** Frontend en ESM puro bajo `public/`. Jamás pongas llaves `.env` en `README.md` ni en `/doc/`.
4. **Verificar tras editar:** Ejecuta siempre `npm run build` (valida HTML, PWA, assets SEO y `node --check` sobre todos los `.js`) y actualiza `doc/04_ESTADO_ACTUAL_Y_ROADMAP.md` (más anclas aquí si moviste funciones grandes).
