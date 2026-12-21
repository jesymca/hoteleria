-- Esquema de Base de Datos para Turso DB (libSQL)
-- Sistema SaaS de Control y Gestión de Hotelería y Posadas en Venezuela

-- 1. Usuarios y Roles
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT CHECK(role IN ('SUPERADMIN', 'HOTEL_ADMIN', 'HOTEL_STAFF')) NOT NULL,
    phone TEXT,
    hotel_id TEXT,
    department_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Hoteles y Posadas (Tenants Multi-tenant + Vitrina Pública)
CREATE TABLE IF NOT EXISTS hotels (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    rif TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    logo_url TEXT,
    status TEXT CHECK(status IN ('TRIAL', 'ACTIVE', 'OVERDUE', 'SUSPENDED')) DEFAULT 'TRIAL',
    trial_ends_at DATETIME,
    subscription_due_date DATETIME,
    primary_color TEXT DEFAULT '#0F4C4C',
    dark_mode INTEGER DEFAULT 0,
    social_links TEXT,
    check_in_time TEXT DEFAULT '15:00',
    check_out_time TEXT DEFAULT '12:00',
    license_type TEXT DEFAULT 'COMMERCIAL',
    invoice_prefix TEXT DEFAULT 'FAC-',
    invoice_next_number INTEGER DEFAULT 1,
    invoice_header_notes TEXT DEFAULT '',
    invoice_footer_notes TEXT DEFAULT '',
    invoice_show_logo INTEGER DEFAULT 1,
    city_state TEXT DEFAULT '',
    whatsapp TEXT DEFAULT '',
    public_tagline TEXT DEFAULT '',
    public_description TEXT DEFAULT '',
    public_services TEXT DEFAULT '[]',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Catálogo Oficial de Bancos Nacionales de Venezuela
CREATE TABLE IF NOT EXISTS banks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL
);

-- 4. Ajustes Globales SaaS (Tarifa mensual, Días de prueba, Versión esquema, BCV caché)
CREATE TABLE IF NOT EXISTS saas_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 5. Métodos de Pago Habilitados para Membresía SaaS
CREATE TABLE IF NOT EXISTS saas_payment_methods (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    currency TEXT CHECK(currency IN ('USD', 'VES')) NOT NULL,
    details TEXT NOT NULL,
    is_active INTEGER DEFAULT 1
);

-- 6. Pagos de Suscripción SaaS Reportados
CREATE TABLE IF NOT EXISTS saas_payments (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    method_id TEXT NOT NULL,
    reference_number TEXT NOT NULL,
    amount_usd REAL NOT NULL,
    amount_ves REAL,
    bcv_rate REAL,
    proof_url TEXT,
    status TEXT CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED')) DEFAULT 'PENDING',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    approved_at DATETIME
);

-- 7. Departamentos / Áreas Internas del Hotel
CREATE TABLE IF NOT EXISTS hotel_departments (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    name TEXT NOT NULL,
    type TEXT DEFAULT 'OTHER',
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 8. Tipos y Estilos de Habitación (100% Personalizables)
CREATE TABLE IF NOT EXISTS room_types (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    name TEXT NOT NULL,
    base_price_usd REAL NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 2
);

-- 9. Habitaciones (Rack Físico y Control de Estado)
CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    room_type_id TEXT NOT NULL REFERENCES room_types(id),
    room_number TEXT NOT NULL,
    status TEXT CHECK(status IN ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'CLEANING', 'MAINTENANCE', 'OUT_OF_SERVICE')) DEFAULT 'AVAILABLE',
    notes TEXT,
    cleaned_by TEXT,
    cleaned_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 10. Directorio de Huéspedes
CREATE TABLE IF NOT EXISTS guests (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    full_name TEXT NOT NULL,
    document_type TEXT CHECK(document_type IN ('V', 'E', 'J', 'G', 'PASSPORT')) DEFAULT 'V',
    document_id TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    origin_city TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 11. Reservas y Ocupación
CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    room_id TEXT NOT NULL REFERENCES rooms(id),
    guest_id TEXT NOT NULL REFERENCES guests(id),
    check_in_date DATE NOT NULL,
    check_out_date DATE NOT NULL,
    actual_check_in DATETIME,
    actual_check_out DATETIME,
    status TEXT CHECK(status IN ('RESERVED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED')) DEFAULT 'RESERVED',
    total_amount_usd REAL NOT NULL,
    deposit_usd REAL DEFAULT 0,
    guest_token TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 12. Consumos y Servicios Adicionales en Habitación
CREATE TABLE IF NOT EXISTS guest_expenses (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    booking_id TEXT NOT NULL REFERENCES bookings(id),
    department_id TEXT REFERENCES hotel_departments(id),
    staff_user_id TEXT REFERENCES users(id),
    description TEXT NOT NULL,
    amount_usd REAL NOT NULL,
    verified_by_guest INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 13. Facturas y Cierres de Cuenta
CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    booking_id TEXT NOT NULL REFERENCES bookings(id),
    invoice_number TEXT NOT NULL,
    subtotal_usd REAL NOT NULL,
    total_expenses_usd REAL DEFAULT 0,
    total_usd REAL NOT NULL,
    bcv_rate REAL NOT NULL,
    total_ves REAL NOT NULL,
    payment_status TEXT CHECK(payment_status IN ('PAID', 'PENDING', 'CREDIT', 'VOIDED', 'REFUNDED')) DEFAULT 'PAID',
    payment_method_id TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 14. Formas de Pago del Hotel
CREATE TABLE IF NOT EXISTS hotel_payment_methods (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    name TEXT NOT NULL,
    type TEXT CHECK(type IN ('CASH_USD', 'CASH_VES', 'TRANSFER', 'PAGO_MOVIL', 'POS', 'ZELLE', 'OTHER')) NOT NULL,
    bank_name TEXT,
    account_details TEXT,
    requires_admin_validation INTEGER DEFAULT 1,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 15. Pagos de Huéspedes & Auditoría
CREATE TABLE IF NOT EXISTS guest_payments (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    booking_id TEXT NOT NULL REFERENCES bookings(id),
    invoice_id TEXT REFERENCES invoices(id),
    payment_method_id TEXT REFERENCES hotel_payment_methods(id),
    method_name TEXT NOT NULL,
    amount_usd REAL NOT NULL,
    amount_ves REAL NOT NULL,
    bcv_rate REAL NOT NULL,
    reference_number TEXT,
    bank_origin TEXT,
    proof_url TEXT,
    notes TEXT,
    status TEXT CHECK(status IN ('PENDING_VALIDATION', 'VALIDATED', 'REJECTED')) DEFAULT 'VALIDATED',
    registered_by_id TEXT REFERENCES users(id),
    registered_by_name TEXT,
    validated_by_id TEXT REFERENCES users(id),
    validated_by_name TEXT,
    validated_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 16. Calificación Pública de Hoteles (1 a 5 estrellas)
CREATE TABLE IF NOT EXISTS hotel_ratings (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    booking_id TEXT,
    rating INTEGER CHECK(rating BETWEEN 1 AND 5) NOT NULL,
    comment TEXT,
    reviewer_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 17. Catálogo de Productos y Servicios por Departamento/Área
CREATE TABLE IF NOT EXISTS hotel_catalog_items (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    department_type TEXT NOT NULL,
    department_id TEXT,
    name TEXT NOT NULL,
    description TEXT,
    price_usd REAL NOT NULL,
    is_available INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 18. Permisos Granulares de Staff
CREATE TABLE IF NOT EXISTS staff_permissions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    hotel_id TEXT NOT NULL REFERENCES hotels(id),
    department_type TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, department_type)
);

-- Índices de Rendimiento Multi-Tenant
CREATE INDEX IF NOT EXISTS idx_users_hotel_id ON users(hotel_id);
CREATE INDEX IF NOT EXISTS idx_hotels_owner_id ON hotels(owner_id);
CREATE INDEX IF NOT EXISTS idx_hotels_status ON hotels(status);
CREATE INDEX IF NOT EXISTS idx_departments_hotel ON hotel_departments(hotel_id, is_active);
CREATE INDEX IF NOT EXISTS idx_room_types_hotel ON room_types(hotel_id);
CREATE INDEX IF NOT EXISTS idx_rooms_hotel ON rooms(hotel_id, status);
CREATE INDEX IF NOT EXISTS idx_guests_hotel_doc ON guests(hotel_id, document_id);
CREATE INDEX IF NOT EXISTS idx_bookings_hotel_status ON bookings(hotel_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_room_status ON bookings(room_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_guest_token ON bookings(guest_token);
CREATE INDEX IF NOT EXISTS idx_expenses_booking ON guest_expenses(booking_id);
CREATE INDEX IF NOT EXISTS idx_invoices_hotel ON invoices(hotel_id);
CREATE INDEX IF NOT EXISTS idx_hpm_hotel ON hotel_payment_methods(hotel_id);
CREATE INDEX IF NOT EXISTS idx_gpay_hotel_status ON guest_payments(hotel_id, status);
CREATE INDEX IF NOT EXISTS idx_ratings_hotel ON hotel_ratings(hotel_id);
CREATE INDEX IF NOT EXISTS idx_ratings_booking ON hotel_ratings(booking_id);
CREATE INDEX IF NOT EXISTS idx_catalog_hotel_dept ON hotel_catalog_items(hotel_id, department_type);
CREATE INDEX IF NOT EXISTS idx_staff_perms_user ON staff_permissions(user_id, hotel_id);
