# 02 — Base de Datos (Turso `2026_v5`) y Contratos API

## 1. Esquema Relacional (`api/_lib/schema.sql`)

| Tabla | Propósito | Restricciones / Campos Clave |
| :--- | :--- | :--- |
| `users` | SuperAdmin, Admins y Staff | `role IN ('SUPERADMIN', 'HOTEL_ADMIN', 'HOTEL_STAFF')`, `hotel_id`, `department_id` |
| `hotels` | Comercios afiliados y vitrina pública | `status IN ('TRIAL', 'ACTIVE', 'OVERDUE', 'SUSPENDED')`, `license_type` (`COMMERCIAL`, `COURTESY`, `TRIAL`), `invoice_*` (cabecera PDF/correlativo), `city_state`, `whatsapp`, `public_tagline`, `public_description`, `public_services` (JSON array) |
| `banks` / `saas_settings` / `saas_payment_methods` / `saas_payments` | Núcleo SaaS del SuperAdmin | 31 bancos venezolanos, tarifa SaaS (`monthly_fee_usd`), días de prueba (`trial_days`), `google_client_id`, `schema_version = '2026_v5'`, `bcv_cached_rate` |
| `hotel_departments` | Áreas internas y departamentos | `is_active`, sin CHECK restrictivo heredado (soporta los 35 tipos POS + `ADMINISTRACION`, `HOUSEKEEPING`) |
| `room_types` / `rooms` | Inventario habitacional | `rooms.status IN ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'CLEANING', 'MAINTENANCE', 'OUT_OF_SERVICE')` |
| `guests` | Directorio de huéspedes por hotel | `document_type IN ('V', 'E', 'J', 'G', 'PASSPORT')`, `document_id`, `phone` |
| `bookings` | Estadías y prevención de overbooking | `status IN ('RESERVED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED')`, `total_amount_usd`, `deposit_usd`, **`guest_token` (único, indexado)** |
| `guest_expenses` | Consumos cargados a habitación en vivo | `booking_id`, `department_id`, `staff_user_id`, `description`, `amount_usd`, `created_at` |
| `invoices` | Facturación y cierres de cuenta | `payment_status IN ('PAID', 'PENDING', 'CREDIT', 'VOIDED', 'REFUNDED')`, `subtotal_usd`, `total_expenses_usd`, `total_usd`, `bcv_rate`, `total_ves` |
| `hotel_payment_methods` | Medios de cobro por hotel | `type IN ('CASH_USD', 'CASH_VES', 'TRANSFER', 'PAGO_MOVIL', 'POS', 'ZELLE', 'OTHER')`, `requires_admin_validation` |
| `guest_payments` | Pagos parciales, abonos iniciales y auditoría | `status IN ('PENDING_VALIDATION', 'VALIDATED', 'REJECTED')`, `invoice_id`, `amount_usd`, `amount_ves` |
| `hotel_ratings` | Reseñas y ranking del directorio público | `rating BETWEEN 1 AND 5`, **`booking_id`** (evita reseñas duplicadas por estadía) |
| `hotel_catalog_items` | Catálogos de las 35 áreas POS | `department_type`, `name`, `price_usd`, `is_available` |
| `staff_permissions` | Permisos granulares del personal | `UNIQUE(user_id, department_type)` (`ADMINISTRACION`, `SUBSCRIPCION`, `FACTURACION_ADMIN`, o códigos POS) |

---

## 2. Reglas Contables Unificadas (`api/_lib/folio-math.js`)

La función `computeBookingFinancials(booking, expenses, payments, invoices, bcvRate)` garantiza idéntico cálculo en Rack, Check-out, POS y Factura Digital del Huésped:
- `hospedajeUsd = round2(booking.total_amount_usd)`
- `consumosUsd = round2(sum(expenses.amount_usd))`
- `totalAcumuladoUsd = round2(hospedajeUsd + consumosUsd)`
- `totalAbonadoUsd`: suma pagos no rechazados + cualquier abono inicial en `deposit_usd` no duplicado como fila de `guest_payments`.
- `saldoPendienteUsd`: `0` si existe factura activa en `'PAID'` sin crédito pendiente; de lo contrario `max(0, totalAcumuladoUsd - totalAbonadoUsd)`.
- **Transición automática `portalMode` para el link del huésped:**
  - `'CANCELLED'` si `booking.status === 'CANCELLED'`.
  - `'ACTIVE_FOLIO'` mientras esté en `'RESERVED'` o `'CHECKED_IN'`.
  - `'CHECKED_OUT_BALANCE'` si ya hizo `'CHECKED_OUT'` pero mantiene factura `'CREDIT'` / `'PENDING'` o saldo `> 0.01`.
  - `'RATING_READY'` si ya hizo `'CHECKED_OUT'` y pagó su facturación (`saldoPendienteUsd <= 0.01` y sin crédito abierto) -> **Oculta "Factura Cero" y abre la pantalla de Calificar Servicio**.

---

## 3. Mapa de Endpoints (`/api/*.js` vía `vercel.json`)

- **Públicos (sin JWT):**
  - `POST /api/auth/login`, `/register`, `/google` y `GET /api/auth/google-config`: devuelven `{ token, user, hotel, bootstrap }` o `{ googleClientId, configured }`.
  - `GET /api/ratings` (`s-maxage=30`): lista hoteles activos/trial con `avg_rating`, `rating_count`, `room_offers`, `min_price_usd`, `services`, `city_state`, `public_tagline`.
  - `GET /api/folio?token=<guest_token>` (`&onlyVersion=1` opcional): devuelve estado consolidado en vivo, consumos, abonos y bandera `hasRated`.
  - `POST /api/folio`: `{ token, rating, comment, reviewerName }` -> inserta reseña verificada solo si `portalMode === 'RATING_READY'` (actualiza ranking en `hotel_ratings`).
  - `GET /api/billing/bcv` (`s-maxage=300`, o `?refresh=1` `no-store`).
  - `GET /api/admin/banks` (`s-maxage=3600`).
- **Autenticados Hotel (`requireAuth` + aislamiento por `auth.hotelId`):**
  - `GET /api/ops/sync`: devuelve `{ fingerprint, stats }` de gastos, reservas, habitaciones, pagos y facturas.
  - `GET|POST|PUT|DELETE /api/ops/rooms` (`?include=bookings`): inventario + detección automática de desfase `rooms.status` vs `bookings`.
  - `GET|POST /api/ops/bookings`, `GET /api/ops/bookings/summary?bookingId=...`, `POST /api/ops/bookings/check-in`, `POST /api/ops/bookings/cancel`, `POST /api/ops/bookings/checkout`: creación retorna `guestToken`; `checkout` descuenta abonos previos al registrar pago final.
  - `GET|POST /api/ops/expenses` y `POST /api/ops/catalog/charge`: validan que la reserva esté `CHECKED_IN` o `RESERVED`, insertan en `guest_expenses` y devuelven `financials` actualizado al instante.
  - `GET|POST /api/ops/guests`, `GET|POST|PUT|DELETE /api/ops/payment-methods`, `GET|POST|PUT /api/ops/guest-payments` (`reject` resta `deposit_usd`), `GET|POST|PUT /api/ops/departments`, `GET|POST|PUT|DELETE /api/ops/catalog` + `/catalog/bulk`.
  - `GET|PUT|DELETE /api/billing/invoices` (anular, devolver, liquidar, eliminar protegido por rol o permiso `FACTURACION_ADMIN`).
  - `GET|PUT /api/hotels` (perfil, branding PDF y vitrina pública).
  - `POST /api/storage/presign` (URLs prefirmadas Cloudflare R2).
- **SuperAdmin (`role === 'SUPERADMIN'`):**
  - `/api/admin/hotels`, `/api/admin/payments`, `/api/admin/settings`, `/api/admin/payment-methods`, `/api/admin/health`.
