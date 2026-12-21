import { createClient } from '@libsql/client';
import bcrypt from 'bcryptjs';
import { generateGuestToken } from './folio-math.js';
import { appendEjemploSeed } from './seed-ejemplo.js';

const url = process.env.TURSO_DATABASE_URL || 'libsql://hoteleria-herrejose.aws-ap-northeast-1.turso.io';
const authToken = process.env.TURSO_AUTH_TOKEN || 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3ODkzMDU5NjYsImlkIjoiMDFhMDlhZjEtZDAwMS03M2YwLThmOTYtN2E1YzkzMTI2NDIwIiwia2lkIjoidnM2Yl9rSmo5eXJSQkdqMXQ0WWhBUnlWcVg0Tmx6LXp2elhYeHVLQnV6RSIsInJpZCI6ImU2ZmYzZjc5LWM0MDQtNDU5MC04OWE0LTA0ZDViMmFjYWQ0ZSJ9.RrSC_Z3gX5fGq--mdPp5eD8cgDAgfyTW9kW01CKF2-ntDQaxMQSxfbp4Vq7TyFzwKg44Dz3PQ7XY6wxYlIZTDw';

export const db = createClient({
    url,
    authToken
});

const SCHEMA_VERSION = '2026_v5';
let isInitialized = false;
let initPromise = null;

async function runSchemaAndSeed() {
    // 1. Fast-path check on cold start: 1 single HTTP round-trip!
    try {
        const verRes = await db.execute({
            sql: "SELECT value FROM saas_settings WHERE key = 'schema_version'",
            args: []
        });
        if (verRes.rows.length > 0 && verRes.rows[0].value === SCHEMA_VERSION) {
            isInitialized = true;
            return;
        }
    } catch (e) {
        // saas_settings doesn't exist yet on fresh DB; proceed to full DDL/migration
    }

    // 2. Execute DDL tables in a single batched round-trip
    await db.batch([
        `CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT CHECK(role IN ('SUPERADMIN', 'HOTEL_ADMIN', 'HOTEL_STAFF')) NOT NULL,
            phone TEXT,
            hotel_id TEXT,
            department_id TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS hotels (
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
        )`,
        `CREATE TABLE IF NOT EXISTS banks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS saas_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS saas_payment_methods (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            currency TEXT CHECK(currency IN ('USD', 'VES')) NOT NULL,
            details TEXT NOT NULL,
            is_active INTEGER DEFAULT 1
        )`,
        `CREATE TABLE IF NOT EXISTS saas_payments (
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
        )`,
        `CREATE TABLE IF NOT EXISTS hotel_departments (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            name TEXT NOT NULL,
            type TEXT DEFAULT 'OTHER',
            is_active INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS room_types (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            name TEXT NOT NULL,
            base_price_usd REAL NOT NULL,
            capacity INTEGER NOT NULL DEFAULT 2
        )`,
        `CREATE TABLE IF NOT EXISTS rooms (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            room_type_id TEXT NOT NULL REFERENCES room_types(id),
            room_number TEXT NOT NULL,
            status TEXT CHECK(status IN ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'CLEANING', 'MAINTENANCE', 'OUT_OF_SERVICE')) DEFAULT 'AVAILABLE',
            notes TEXT,
            cleaned_by TEXT,
            cleaned_at DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS guests (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            full_name TEXT NOT NULL,
            document_type TEXT CHECK(document_type IN ('V', 'E', 'J', 'G', 'PASSPORT')) DEFAULT 'V',
            document_id TEXT NOT NULL,
            phone TEXT,
            email TEXT,
            origin_city TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS bookings (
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
        )`,
        `CREATE TABLE IF NOT EXISTS guest_expenses (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            booking_id TEXT NOT NULL REFERENCES bookings(id),
            department_id TEXT REFERENCES hotel_departments(id),
            staff_user_id TEXT REFERENCES users(id),
            description TEXT NOT NULL,
            amount_usd REAL NOT NULL,
            verified_by_guest INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS invoices (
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
        )`,
        `CREATE TABLE IF NOT EXISTS hotel_payment_methods (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            name TEXT NOT NULL,
            type TEXT CHECK(type IN ('CASH_USD', 'CASH_VES', 'TRANSFER', 'PAGO_MOVIL', 'POS', 'ZELLE', 'OTHER')) NOT NULL,
            bank_name TEXT,
            account_details TEXT,
            requires_admin_validation INTEGER DEFAULT 1,
            is_active INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS guest_payments (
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
        )`,
        `CREATE TABLE IF NOT EXISTS hotel_ratings (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            booking_id TEXT,
            rating INTEGER CHECK(rating BETWEEN 1 AND 5) NOT NULL,
            comment TEXT,
            reviewer_name TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS hotel_catalog_items (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            department_type TEXT NOT NULL,
            department_id TEXT,
            name TEXT NOT NULL,
            description TEXT,
            price_usd REAL NOT NULL,
            is_available INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS staff_permissions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id),
            hotel_id TEXT NOT NULL REFERENCES hotels(id),
            department_type TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, department_type)
        )`
    ], 'write');

    // 3. Ensure new columns exist on pre-existing tables without spamming failing ALTERs unnecessarily
    const alterStatements = [
        "ALTER TABLE users ADD COLUMN hotel_id TEXT",
        "ALTER TABLE hotels ADD COLUMN check_in_time TEXT DEFAULT '15:00'",
        "ALTER TABLE hotels ADD COLUMN check_out_time TEXT DEFAULT '12:00'",
        "ALTER TABLE hotels ADD COLUMN license_type TEXT DEFAULT 'COMMERCIAL'",
        "ALTER TABLE hotels ADD COLUMN invoice_prefix TEXT DEFAULT 'FAC-'",
        "ALTER TABLE hotels ADD COLUMN invoice_next_number INTEGER DEFAULT 1",
        "ALTER TABLE hotels ADD COLUMN invoice_header_notes TEXT DEFAULT ''",
        "ALTER TABLE hotels ADD COLUMN invoice_footer_notes TEXT DEFAULT ''",
        "ALTER TABLE hotels ADD COLUMN invoice_show_logo INTEGER DEFAULT 1",
        "ALTER TABLE hotels ADD COLUMN city_state TEXT DEFAULT ''",
        "ALTER TABLE hotels ADD COLUMN whatsapp TEXT DEFAULT ''",
        "ALTER TABLE hotels ADD COLUMN public_tagline TEXT DEFAULT ''",
        "ALTER TABLE hotels ADD COLUMN public_description TEXT DEFAULT ''",
        "ALTER TABLE hotels ADD COLUMN public_services TEXT DEFAULT '[]'",
        "ALTER TABLE bookings ADD COLUMN guest_token TEXT",
        "ALTER TABLE hotel_ratings ADD COLUMN booking_id TEXT",
        "ALTER TABLE invoices ADD COLUMN payment_status TEXT DEFAULT 'PAID'",
        "ALTER TABLE invoices ADD COLUMN payment_method_id TEXT",
        "ALTER TABLE invoices ADD COLUMN notes TEXT"
    ];

    const colCheck = await db.execute("SELECT name, sql FROM sqlite_master WHERE type='table' AND name IN ('users', 'hotels', 'rooms', 'bookings', 'invoices', 'hotel_departments', 'hotel_ratings')");
    const tableSqlMap = {};
    for (const r of colCheck.rows) {
        tableSqlMap[r.name] = String(r.sql || '');
    }

    for (const stmt of alterStatements) {
        const match = stmt.match(/ALTER TABLE (\w+) ADD COLUMN (\w+)/i);
        if (match) {
            const [, tbl, col] = match;
            const ddl = tableSqlMap[tbl] || '';
            if (!new RegExp(`\\b${col}\\b`, 'i').test(ddl)) {
                try { await db.execute(stmt); } catch (e) {}
            }
        }
    }

    // 4. Repair legacy restrictive CHECK constraints if present in live DB
    if (tableSqlMap.rooms && !tableSqlMap.rooms.includes("'RESERVED'")) {
        try {
            await db.batch([
                'PRAGMA foreign_keys = OFF',
                `CREATE TABLE rooms_migrated (
                    id TEXT PRIMARY KEY,
                    hotel_id TEXT NOT NULL REFERENCES hotels(id),
                    room_type_id TEXT NOT NULL REFERENCES room_types(id),
                    room_number TEXT NOT NULL,
                    status TEXT CHECK(status IN ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'CLEANING', 'MAINTENANCE', 'OUT_OF_SERVICE')) DEFAULT 'AVAILABLE',
                    notes TEXT,
                    cleaned_by TEXT,
                    cleaned_at DATETIME,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )`,
                'INSERT INTO rooms_migrated SELECT id, hotel_id, room_type_id, room_number, status, notes, cleaned_by, cleaned_at, created_at FROM rooms',
                'DROP TABLE rooms',
                'ALTER TABLE rooms_migrated RENAME TO rooms',
                'PRAGMA foreign_keys = ON'
            ], 'write');
        } catch (err) {
            console.warn('rooms CHECK migration skipped:', err.message);
        }
    }

    if (tableSqlMap.invoices && !tableSqlMap.invoices.includes("'VOIDED'")) {
        try {
            await db.batch([
                'PRAGMA foreign_keys = OFF',
                `CREATE TABLE invoices_migrated (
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
                )`,
                'INSERT INTO invoices_migrated SELECT id, hotel_id, booking_id, invoice_number, subtotal_usd, total_expenses_usd, total_usd, bcv_rate, total_ves, COALESCE(payment_status, \'PAID\'), payment_method_id, notes, created_at FROM invoices',
                'DROP TABLE invoices',
                'ALTER TABLE invoices_migrated RENAME TO invoices',
                'PRAGMA foreign_keys = ON'
            ], 'write');
        } catch (err) {
            console.warn('invoices CHECK migration skipped:', err.message);
        }
    }

    if (tableSqlMap.hotel_departments && tableSqlMap.hotel_departments.includes("'EXCURSION'")) {
        try {
            await db.batch([
                'PRAGMA foreign_keys = OFF',
                `CREATE TABLE hotel_departments_migrated (
                    id TEXT PRIMARY KEY,
                    hotel_id TEXT NOT NULL REFERENCES hotels(id),
                    name TEXT NOT NULL,
                    type TEXT DEFAULT 'OTHER',
                    is_active INTEGER DEFAULT 1,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )`,
                'INSERT INTO hotel_departments_migrated SELECT id, hotel_id, name, type, is_active, created_at FROM hotel_departments',
                'DROP TABLE hotel_departments',
                'ALTER TABLE hotel_departments_migrated RENAME TO hotel_departments',
                'PRAGMA foreign_keys = ON'
            ], 'write');
        } catch (err) {
            console.warn('hotel_departments CHECK migration skipped:', err.message);
        }
    }

    // 5. Create multi-tenant performance indexes & backfill users.hotel_id
    await db.batch([
        'CREATE INDEX IF NOT EXISTS idx_users_hotel_id ON users(hotel_id)',
        'CREATE INDEX IF NOT EXISTS idx_hotels_owner_id ON hotels(owner_id)',
        'CREATE INDEX IF NOT EXISTS idx_hotels_status ON hotels(status)',
        'CREATE INDEX IF NOT EXISTS idx_departments_hotel ON hotel_departments(hotel_id, is_active)',
        'CREATE INDEX IF NOT EXISTS idx_room_types_hotel ON room_types(hotel_id)',
        'CREATE INDEX IF NOT EXISTS idx_rooms_hotel ON rooms(hotel_id, status)',
        'CREATE INDEX IF NOT EXISTS idx_guests_hotel_doc ON guests(hotel_id, document_id)',
        'CREATE INDEX IF NOT EXISTS idx_bookings_hotel_status ON bookings(hotel_id, status)',
        'CREATE INDEX IF NOT EXISTS idx_bookings_room_status ON bookings(room_id, status)',
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_guest_token ON bookings(guest_token)',
        'CREATE INDEX IF NOT EXISTS idx_expenses_booking ON guest_expenses(booking_id)',
        'CREATE INDEX IF NOT EXISTS idx_invoices_hotel ON invoices(hotel_id)',
        'CREATE INDEX IF NOT EXISTS idx_hpm_hotel ON hotel_payment_methods(hotel_id)',
        'CREATE INDEX IF NOT EXISTS idx_gpay_hotel_status ON guest_payments(hotel_id, status)',
        'CREATE INDEX IF NOT EXISTS idx_ratings_hotel ON hotel_ratings(hotel_id)',
        'CREATE INDEX IF NOT EXISTS idx_ratings_booking ON hotel_ratings(booking_id)',
        'CREATE INDEX IF NOT EXISTS idx_catalog_hotel_dept ON hotel_catalog_items(hotel_id, department_type)',
        'CREATE INDEX IF NOT EXISTS idx_staff_perms_user ON staff_permissions(user_id, hotel_id)',
        "UPDATE users SET hotel_id = (SELECT h.id FROM hotels h WHERE h.owner_id = users.id LIMIT 1) WHERE role = 'HOTEL_ADMIN' AND hotel_id IS NULL",
        "UPDATE users SET hotel_id = COALESCE((SELECT d.hotel_id FROM hotel_departments d WHERE d.id = users.department_id LIMIT 1), (SELECT sp.hotel_id FROM staff_permissions sp WHERE sp.user_id = users.id LIMIT 1)) WHERE role = 'HOTEL_STAFF' AND hotel_id IS NULL"
    ], 'write');

    // 6. Seed Banks, SaaS Settings & Payment Methods if needed
    const [bankCheck, pmCheck, superCheck, testHotelUserCheck, testHotelCheck, ejemploUserCheck, ejemploHotelCheck] = await Promise.all([
        db.execute('SELECT COUNT(*) as cnt FROM banks'),
        db.execute('SELECT COUNT(*) as cnt FROM saas_payment_methods'),
        db.execute({ sql: 'SELECT id FROM users WHERE email = ?', args: ['herrejose@gmail.com'] }),
        db.execute({ sql: 'SELECT id FROM users WHERE email = ? OR name = ?', args: ['hotel_prueba@example.com', 'hotel_prueba'] }),
        db.execute({ sql: 'SELECT id, public_tagline FROM hotels WHERE id = ?', args: ['htl_prueba'] }),
        db.execute({ sql: 'SELECT id FROM users WHERE email = ? OR name = ?', args: ['hotel@ejemplo.com', 'hotel@ejemplo'] }),
        db.execute({ sql: 'SELECT id FROM hotels WHERE id = ?', args: ['htl_ejemplo'] })
    ]);

    if (Number(bankCheck.rows[0].cnt) === 0) {
        const banksList = [
            { code: '0156', name: '100% Banco' },
            { code: '0172', name: 'Bancamiga' },
            { code: '0171', name: 'Banco Activo' },
            { code: '0166', name: 'Banco Agrícola de Venezuela' },
            { code: '0128', name: 'Banco Caroní' },
            { code: '0175', name: 'Banco de Comercio Exterior (BANCOEX)' },
            { code: '0174', name: 'Banco de Desarrollo Económico y Social (BANDES)' },
            { code: '0177', name: 'Banco de la Fuerza Armada Nacional Bolivariana (BANFANB)' },
            { code: '0146', name: 'Banco de la Gente Emprendedora (Bangente)' },
            { code: '0102', name: 'Banco de Venezuela' },
            { code: '0114', name: 'Banco del Caribe (Bancaribe)' },
            { code: '0163', name: 'Banco del Tesoro' },
            { code: '0168', name: 'Banco Digital de los Trabajadores' },
            { code: '0115', name: 'Banco Exterior' },
            { code: '0173', name: 'Banco Internacional de Desarrollo' },
            { code: '0191', name: 'Banco Nacional de Crédito (BNC)' },
            { code: '0169', name: 'Banco Nacional de Vivienda y Hábitat (BANAVIH)' },
            { code: '0138', name: 'Banco Plaza' },
            { code: '0108', name: 'Banco Provincial' },
            { code: '0137', name: 'Banco Sofitasa' },
            { code: '0167', name: 'Bancrecer' },
            { code: '0134', name: 'Banesco' },
            { code: '0174-2', name: 'Banplus' },
            { code: '0151', name: 'BFC Banco Fondo Común' },
            { code: '0157', name: 'Del Sur Banco Universal' },
            { code: '0301', name: 'Instituto Municipal de Crédito Popular (IMCP)' },
            { code: '0105', name: 'Mercantil' },
            { code: '0198', name: 'N58 Banco Digital' },
            { code: '0169-2', name: 'R4 Banco Microfinanciero' },
            { code: '0104', name: 'Venezolano de Crédito' },
            { code: '0199', name: 'Mi Banco Banco Microfinanciero' }
        ];
        await db.batch(
            banksList.map(b => ({
                sql: 'INSERT OR IGNORE INTO banks (code, name) VALUES (?, ?)',
                args: [b.code, b.name]
            })),
            'write'
        );
    }

    const seedBatch = [
        "INSERT OR IGNORE INTO saas_settings (key, value) VALUES ('monthly_fee_usd', '20.00')",
        "INSERT OR IGNORE INTO saas_settings (key, value) VALUES ('trial_days', '30')",
        "INSERT OR IGNORE INTO saas_settings (key, value) VALUES ('google_client_id', '')"
    ];

    if (Number(pmCheck.rows[0].cnt) === 0) {
        seedBatch.push(
            {
                sql: 'INSERT INTO saas_payment_methods (id, name, currency, details) VALUES (?, ?, ?, ?)',
                args: ['pm_pm_ves', 'Pago Móvil Banesco', 'VES', 'Banco: 0134 Banesco | RIF: J-400123456 | Teléfono: 0414-1234567']
            },
            {
                sql: 'INSERT INTO saas_payment_methods (id, name, currency, details) VALUES (?, ?, ?, ?)',
                args: ['pm_transfer_ves', 'Transferencia Banco de Venezuela', 'VES', 'Banco: 0102 BDV | RIF: J-400123456 | Cuenta: 0102-0001-00-0000000000']
            },
            {
                sql: 'INSERT INTO saas_payment_methods (id, name, currency, details) VALUES (?, ?, ?, ?)',
                args: ['pm_zinli', 'Zinli / Wally / USDT', 'USD', 'Zinli Email: pagos@hoteleria.com.ve | Binance Pay ID: 123456789']
            }
        );
    }

    const needsDefaultUsers = superCheck.rows.length === 0 || testHotelUserCheck.rows.length === 0 || testHotelCheck.rows.length === 0 || ejemploUserCheck.rows.length === 0 || ejemploHotelCheck.rows.length === 0;
    const defaultHash = needsDefaultUsers ? await bcrypt.hash('MyJ01012023', 10) : null;

    if (superCheck.rows.length === 0) {
        seedBatch.push({
            sql: 'INSERT INTO users (id, name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?, ?)',
            args: ['usr_superadmin', 'SuperAdministrador', 'herrejose@gmail.com', defaultHash, 'SUPERADMIN', '+584120000000']
        });
    }

    let testHotelAdminId = 'usr_hotel_prueba';
    if (testHotelUserCheck.rows.length === 0) {
        seedBatch.push({
            sql: 'INSERT INTO users (id, name, email, password_hash, role, phone, hotel_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            args: [testHotelAdminId, 'hotel_prueba', 'hotel_prueba@example.com', defaultHash, 'HOTEL_ADMIN', '+584141112233', 'htl_prueba']
        });
    } else {
        testHotelAdminId = String(testHotelUserCheck.rows[0].id);
    }

    if (testHotelCheck.rows.length === 0) {
        const trialEnds = new Date();
        trialEnds.setDate(trialEnds.getDate() + 30);
        const today = new Date().toISOString().split('T')[0];
        const nextWeek = new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0];

        seedBatch.push(
            {
                sql: `INSERT INTO hotels 
                (id, owner_id, name, rif, phone, whatsapp, city_state, address, logo_url, status, trial_ends_at, primary_color, dark_mode, public_tagline, public_description, public_services) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                args: [
                    'htl_prueba',
                    testHotelAdminId,
                    'Posada Turística El Caribe',
                    'J-501234567',
                    '+582952001122',
                    '+584141112233',
                    'Playa El Agua, Nueva Esparta',
                    'Av. Aldonza Manrique, Playa El Agua, Isla de Margarita',
                    'img/logo.png',
                    'ACTIVE',
                    trialEnds.toISOString(),
                    '#0F4C4C',
                    0,
                    'Posada boutique frente al mar con piscina, restaurante marinero y tours a Cayos',
                    'Disfruta de habitaciones matrimoniales, suites con jacuzzi y cabañas familiares a pasos del mar Caribe. Incluye desayuno criollo, WiFi de alta velocidad y traslados turísticos.',
                    JSON.stringify(['Restaurante', 'Bar & Coctelería', 'Piscina', 'Playa / Club de Playa', 'WiFi Alta Velocidad', 'Tours y Lanchas']),
                ]
            },
            {
                sql: 'INSERT INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)',
                args: ['dept_housekeeping', 'htl_prueba', 'Servicio de Limpieza (Housekeeping)', 'HOUSEKEEPING']
            },
            {
                sql: 'INSERT INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)',
                args: ['dept_restaurant', 'htl_prueba', 'Restaurante El Faro', 'RESTAURANT']
            },
            {
                sql: 'INSERT INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)',
                args: ['dept_bar', 'htl_prueba', 'Bar La Brisa', 'BAR']
            },
            {
                sql: 'INSERT INTO users (id, name, email, password_hash, role, phone, hotel_id, department_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                args: ['usr_mucama', 'María Mucama (Staff Limpieza)', 'mucama_prueba@example.com', defaultHash, 'HOTEL_STAFF', '+584125556677', 'htl_prueba', 'dept_housekeeping']
            },
            {
                sql: 'INSERT INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)',
                args: ['rt_matrimonial', 'htl_prueba', 'Habitación Matrimonial Deluxe', 45.00, 2]
            },
            {
                sql: 'INSERT INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)',
                args: ['rt_suite', 'htl_prueba', 'Suite VIP Vista al Mar', 85.00, 4]
            },
            {
                sql: 'INSERT INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)',
                args: ['rt_cabana', 'htl_prueba', 'Cabaña Marina Familiar', 120.00, 6]
            },
            {
                sql: 'INSERT INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)',
                args: ['rm_101', 'htl_prueba', 'rt_matrimonial', '101', 'AVAILABLE', 'Planta baja, cama King']
            },
            {
                sql: 'INSERT INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)',
                args: ['rm_102', 'htl_prueba', 'rt_matrimonial', '102', 'CLEANING', 'Requiere cambio de lencería y aseo profundo por mucama']
            },
            {
                sql: 'INSERT INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)',
                args: ['rm_201', 'htl_prueba', 'rt_suite', '201', 'OCCUPIED', 'Jacuzzi, balcón privado']
            },
            {
                sql: 'INSERT INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)',
                args: ['rm_301', 'htl_prueba', 'rt_cabana', '301', 'MAINTENANCE', 'Revisión del aire acondicionado']
            },
            {
                sql: 'INSERT INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                args: ['gst_001', 'htl_prueba', 'Carlos Mendoza', 'V', '18999888', '+584149998877', 'carlos@example.com', 'Caracas']
            },
            {
                sql: `INSERT INTO bookings 
                (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, status, total_amount_usd, deposit_usd, guest_token) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                args: ['bk_001', 'htl_prueba', 'rm_201', 'gst_001', today, nextWeek, new Date().toISOString(), 'CHECKED_IN', 425.00, 100.00, generateGuestToken()]
            },
            {
                sql: 'INSERT INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)',
                args: ['exp_001', 'htl_prueba', 'bk_001', 'dept_restaurant', testHotelAdminId, 'Almuerzo Mariscada Especial + 2 Bebidas', 35.50]
            },
            {
                sql: 'INSERT INTO hotel_ratings (id, hotel_id, rating, comment, reviewer_name) VALUES (?, ?, ?, ?, ?)',
                args: ['rtg_001', 'htl_prueba', 5, 'Excelente atención, habitaciones impecables y la mejor comida de la playa.', 'Familia Rodríguez']
            }
        );
    } else if (!testHotelCheck.rows[0].public_tagline) {
        // Enrich sample hotel with default showcase fields if blank
        seedBatch.push({
            sql: `UPDATE hotels 
                  SET city_state = COALESCE(NULLIF(city_state, ''), ?),
                      whatsapp = COALESCE(NULLIF(whatsapp, ''), ?),
                      public_tagline = ?,
                      public_description = ?,
                      public_services = COALESCE(NULLIF(public_services, '[]'), ?)
                  WHERE id = 'htl_prueba'`,
            args: [
                'Playa El Agua, Nueva Esparta',
                '+584141112233',
                'Posada boutique frente al mar con piscina, restaurante marinero y tours a Cayos',
                'Disfruta de habitaciones matrimoniales, suites con jacuzzi y cabañas familiares a pasos del mar Caribe. Incluye desayuno criollo y WiFi de alta velocidad.',
                JSON.stringify(['Restaurante', 'Bar & Coctelería', 'Piscina', 'Playa / Club de Playa', 'WiFi Alta Velocidad'])
            ]
        });
    }

    // Seed complete showcase hotel "hotel@ejemplo" (10 rooms, 8 guests, varied POS consumptions)
    let ejemploAdminId = 'usr_hotel_ejemplo';
    if (ejemploUserCheck.rows.length === 0) {
        seedBatch.push({
            sql: 'INSERT OR IGNORE INTO users (id, name, email, password_hash, role, phone, hotel_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            args: [ejemploAdminId, 'hotel@ejemplo', 'hotel@ejemplo.com', defaultHash, 'HOTEL_ADMIN', '+584145550199', 'htl_ejemplo']
        });
    } else {
        ejemploAdminId = String(ejemploUserCheck.rows[0].id);
    }

    if (ejemploHotelCheck.rows.length === 0) {
        appendEjemploSeed(seedBatch, { defaultHash, hotelAdminId: ejemploAdminId });
    }

    // Backfill guest_token on any pre-existing bookings missing one
    const missingTokenBookings = await db.execute("SELECT id FROM bookings WHERE guest_token IS NULL OR guest_token = ''");
    for (const row of missingTokenBookings.rows) {
        seedBatch.push({
            sql: 'UPDATE bookings SET guest_token = ? WHERE id = ?',
            args: [generateGuestToken(), row.id]
        });
    }

    // Mark schema_version complete in the exact same batch
    seedBatch.push({
        sql: "INSERT INTO saas_settings (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP",
        args: [SCHEMA_VERSION, SCHEMA_VERSION]
    });

    await db.batch(seedBatch, 'write');
    isInitialized = true;
}

export async function initDB() {
    if (isInitialized) return;
    if (!initPromise) {
        initPromise = runSchemaAndSeed().catch(err => {
            initPromise = null;
            console.error('Error initializing Turso DB:', err);
        });
    }
    return initPromise;
}
