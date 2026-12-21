# 04 — Estado Actual del Desarrollo y Roadmap

**Versión de Esquema:** `2026_v5` · **Última actualización:** Diciembre 2026

---

## 1. Funcionalidades Completadas y Verificadas

### A. Rendimiento e Infraestructura Vercel Free Tier
- Arranque frío Turso reducido a una sola verificación de `schema_version` + DDL/seed en `db.batch`.
- Login sin recarga con entrega de `bootstrap` completo, deduplicación de `GET` concurrentes y selector Google OAuth 2.0 configurable desde SuperAdmin (`google_client_id`) o `GOOGLE_CLIENT_ID` con memoria local de cuentas rápidas.
- Comercio demo completo `hotel@ejemplo` (`htl_ejemplo`, 10 habitaciones, 8 huéspedes, 16 consumos POS, factura `FAC-000001` liquidada y tokens QR activos y post check-out).
- Caché BCV resiliente (memoria 10 min + timeout 2.5 s + respaldo DB + headers CDN) sin ráfagas al navegar.
- Guardado seguro de query parameters (`getQuery(req)`) en todos los handlers Serverless y compresión local de imágenes antes de Cloudflare R2.
- Emblema vectorial optimizado (`public/img/logo.svg`, 1.24 KB) eliminando el cuello de botella previo de 13 MB.

### B. Operación Hotelera en Tiempo Real y Flujo Financiero Unificado
- **Consumos en Tiempo Real -> Deuda -> Facturación Final:**
  - Las 35 áreas POS (`Restaurante`, `Bar`, `Piscina`, etc.) muestran en vivo la cuenta acumulada de la habitación seleccionada, validan que la estadía siga activa (`CHECKED_IN`/`RESERVED`) al cargar consumos y propagan cambios instantáneamente vía `BroadcastChannel` (`LiveSync`) y `/api/ops/sync`.
  - Rack Visual (`#habitaciones`), Reservas (`#reservas`), Consumos (`#consumos`), Facturación (`#facturacion`) y el modal de Cobro/Check-out (`showPOSCobroModal`) reflejan abonos previos, consumos acumulados y saldo pendiente real según `folio-math.js`.
  - Check-out calcula la factura bruta descontando depósitos iniciales/parciales ya abonados para no cobrar doble al huésped, actualiza correlativos y soporta anulación (`VOIDED`), devolución (`REFUNDED`), crédito (`CREDIT`) y descarga PDF con logo y cabecera configurables.

### C. Pase Digital del Huésped (QR Escaneable + WhatsApp 1-Clic + Calificación Post Check-out)
- Generación automática de `guest_token` único al crear check-in o reserva (`POST /api/ops/bookings`) y migración para reservas previas.
- Generador **QR ISO-18004 puro en JS** (`qr-service.js`), modal de pase tras check-in/reserva y botones rápidos en Rack y Reservas para copiar enlace, enviar mensaje por WhatsApp en 1 clic o imprimir tarjeta QR.
- Portal minimalista sin login (`?estadia=TOKEN` / `guest-portal.js`):
  - **Durante la estancia / con saldo pendiente:** muestra Factura Digital en Curso auto-actualizable en vivo con hospedaje, consumos desglosados, abonos y saldo en USD / Bs. BCV.
  - **Tras Check-out y liquidación total de deuda:** cambia automáticamente a la vista de **Calificar Servicio** (evitando pantallas de "Factura Cero"), registrando calificación verificada (1–5 estrellas + reseña) en `hotel_ratings` para el Ranking del hotel.

### D. Vitrina Pública, Diseño Editorial (`/anti-ai-design`) y SEO Técnico
- Sección **"Busca un Hotel"** debajo de **"Hoteles & Posadas Destacadas"** con búsqueda instantánea por nombre, zona, oferta habitacional, presupuesto y filtros por servicio, alimentada desde `#ajustes` del administrador.
- Favicon completo (`.ico`, `.svg`, `apple-touch-icon.png`), `site.webmanifest`, Open Graph (`1200x630`), Twitter Card, JSON-LD, `robots.txt`, `sitemap.xml` y script verificador `npm run build`.

---

## 2. Límites Conocidos y Próximos Pasos Recomendados

1. **Modularización futura de `views-hotel.js`:** Con ~4,329 líneas, funciona correctamente como ESM sin bundler, pero conviene dividirlo gradualmente en submódulos (`views-rack.js`, `views-billing.js`, `views-pos.js`, `views-settings.js`) para intervenciones aún más rápidas.
2. **Latencia máxima del tiempo real Multi-Dispositivo:** En la capa gratuita de Vercel (sin servidor WebSocket dedicado), la sincronización entre tablets/teléfonos distintos ocurre en intervalos adaptativos de ~8 segundos cuando las pestañas están activas. Si el proyecto migra a infraestructura con sockets dedicados o Turso Streams / Push en el futuro, basta sustituir únicamente el adaptador en `public/js/live-sync.js`.
3. **Activos visuales definitivos del comercio:** Reemplazar imágenes demostrativas (`public/img/logo.png`, `og-image.png`) cuando se disponga de fotografía comercial final del hotel o la marca matriz.

---

## 3. Regla de Mantenimiento de `/doc/` para Agentes IA

Al finalizar cualquier nueva feature, cambio de esquema o endpoint:
1. Actualiza la sección afectada en `doc/02_BASE_DE_DATOS_Y_API.md` o `doc/03_FRONTEND_MODULOS_Y_DISEÑO.md`.
2. Refresca líneas ancla en `doc/00_AI_PLAYBOOK.md` si moviste métodos grandes en `views-hotel.js` u `ops.js`.
3. Registra lo completado en la sección 1 de este documento y valida siempre con `npm run build`.
