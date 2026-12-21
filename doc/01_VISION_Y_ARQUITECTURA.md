# 01 — Visión del Negocio y Arquitectura del Sistema

## 1. Misión Económica y Social

El aplicativo busca **tecnificar el sector turístico de Venezuela** (hoteles urbanos, posadas costeras y andinas, campamentos y cabañas) con costos operativos cercanos a cero:
- Funciona en **computadoras de recepción, laptops administrativas, tablets de restaurante/bar/mucamas y smartphones de huéspedes** desde cualquier navegador moderno.
- Elimina dependencias de servidores costosos o licencias propietarias gracias a un stack abierto ejecutado sobre infraestructura **Serverless + Edge SQLite**.
- Soporta la realidad bimoneda venezolana (**USD y VES a Tasa Oficial BCV**) sin fricción operativa ni cálculos manuales propensos a error.

---

## 2. Arquitectura Física y Stack

```
[Tablet POS Restaurante/Bar] ──(POST /catalog/charge)──┐
[PC Recepción / Admin]       ──(API REST + LiveSync)───┼─► [Vercel Edge + Node ESM Functions (/api)] ──► [Turso DB libSQL]
[Móvil Huésped QR/WhatsApp]  ──(GET/POST /api/folio)───┘             │                                        │
                                                                      ▼                                        ▼
                                                            [Vercel Edge CDN]                       [Cloudflare R2 (Logos / Captures)]
                                                     (Cache-Control s-maxage público)                (Compresión <canvas> 800px WebP/JPG)
```

### Decisiones Arquitectónicas Clave
1. **Vercel Hobby Tier Compliance (Máx. 12 Serverless Functions):**
   - Actualmente existen **8 funciones** en root `/api/`: `auth.js`, `hotels.js`, `ops.js`, `billing.js`, `admin.js`, `storage.js`, `ratings.js` y `folio.js` (todas enrutadas desde `vercel.json`).
   - Las rutas operacionales del hotel comparten `api/ops.js` con utilidades internas en `api/_lib/` (`turso.js`, `auth.js`, `bcv.js`, `folio-math.js`, `s3.js`).
   - **Importante:** Al crear nuevos sub-endpoints del hotel, agrégalos dentro de `api/ops.js` o `api/billing.js` para conservar margen dentro del límite de 12 funciones del plan gratuito.

2. **Sincronización en Tiempo Real Sin WebSockets (`LiveSync`):**
   - Las funciones Serverless en Vercel tienen límite corto de ejecución y no sostienen sockets persistentes.
   - **En el mismo dispositivo / navegador (0 ms):** Cada mutación (`POST/PUT/DELETE` en `public/js/api.js`) emite un ping en `BroadcastChannel('hoteleria_live_sync')` y `localStorage`, refrescando al instante otras pestañas abiertas (ej. Restaurante y Recepción en el mismo equipo).
   - **Entre múltiples dispositivos (Tablets / PCs / Móviles):**
     - Paneles admin escuchan `GET /api/ops/sync` cada **8 segundos** mientras la pestaña esté visible (`!document.hidden`) y no haya un modal abierto (`.modal.show`). Solo descargan la vista completa si cambió el `fingerprint` de BD.
     - Portal del Huésped (`?estadia=TOKEN`) consulta `GET /api/folio?token=...&onlyVersion=1` cada **8 segundos** (desactivado en segundo plano) y actualiza su **Factura Digital** automáticamente si el restaurante cargó un consumo o si recepción cobró el Check-out.

3. **Estrategia de Velocidad de Arranque e Identidad Visual:**
   - **Fast-Path DB Init:** `api/_lib/turso.js` consulta primero `saas_settings.schema_version === '2026_v4'` en 1 round-trip en vez de ejecutar 35+ DDL/ALTER en frío.
   - **Login Bootstrap:** `/api/auth` retorna el estado inicial del hotel/SuperAdmin y la tasa BCV en la misma respuesta de autenticación.
   - **BCV Resiliente:** `api/_lib/bcv.js` cachea en memoria por 10 min con timeout estricto de 2,500 ms a DolarAPI y respalda el último valor en Turso (`saas_settings.bcv_cached_rate`).
   - **SEO / PWA Automatizado:** `scripts/build-seo.mjs` compila URLs absolutas canónicas (`SITE_URL` / `VERCEL_PROJECT_PRODUCTION_URL`), manifiesto e íconos sin requerir Webpack ni Vite.
