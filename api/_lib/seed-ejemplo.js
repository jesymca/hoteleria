// Idempotent rich showcase seed for demo hotel "hotel@ejemplo" (10 rooms, 8 guests, varied POS consumptions & QR workflow)
export function appendEjemploSeed(seedBatch, { defaultHash, hotelAdminId = 'usr_hotel_ejemplo' }) {
    const trialEnds = new Date();
    trialEnds.setDate(trialEnds.getDate() + 30);

    const dayOffset = (days) => new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
    const nowIso = new Date().toISOString();
    const yesterdayIso = new Date(Date.now() - 86400000).toISOString();

    seedBatch.push(
        // 1. Hotel "Posada Boutique Bahía Morrocoy (Ejemplo)"
        {
            sql: `INSERT OR IGNORE INTO hotels
            (id, owner_id, name, rif, phone, whatsapp, city_state, address, logo_url, status, license_type, trial_ends_at, primary_color, dark_mode, invoice_prefix, invoice_next_number, public_tagline, public_description, public_services)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'COMMERCIAL', ?, '#0F4C4C', 0, 'FAC-', 2, ?, ?, ?)`,
            args: [
                'htl_ejemplo',
                hotelAdminId,
                'Posada Boutique Bahía Morrocoy (Ejemplo)',
                'J-509876543',
                '+582594001122',
                '+584145550199',
                'Tucacas / Morrocoy, Falcón',
                'Av. Libertador Sector Playa Sur, Parque Nacional Morrocoy',
                '/img/logo.svg',
                trialEnds.toISOString(),
                '10 habitaciones frente al mar con restaurante gourmet, bar lounge y paseos a los cayos',
                'Posada de demostración equipada con control en tiempo real, factura digital por código QR/WhatsApp, facturación a tasa oficial BCV y embarcadero hacia Cayo Sombrero.',
                JSON.stringify(['Restaurante', 'Bar & Coctelería', 'Piscina', 'Playa / Club de Playa', 'WiFi Alta Velocidad', 'Estacionamiento', 'Tours y Lanchas', 'Spa & Masajes'])
            ]
        },

        // 2. Departamentos Internos POS
        { sql: 'INSERT OR IGNORE INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)', args: ['dept_ej_hk', 'htl_ejemplo', 'Mucamas & Housekeeping', 'HOUSEKEEPING'] },
        { sql: 'INSERT OR IGNORE INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)', args: ['dept_ej_rest', 'htl_ejemplo', 'Restaurante Bahía', 'RESTAURANT'] },
        { sql: 'INSERT OR IGNORE INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)', args: ['dept_ej_bar', 'htl_ejemplo', 'Bar Lounge Sunset', 'BAR'] },
        { sql: 'INSERT OR IGNORE INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)', args: ['dept_ej_spa', 'htl_ejemplo', 'Spa & Bienestar', 'SPA'] },
        { sql: 'INSERT OR IGNORE INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)', args: ['dept_ej_lanchas', 'htl_ejemplo', 'Marina & Lanchas Cayos', 'LANCHAS'] },
        { sql: 'INSERT OR IGNORE INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)', args: ['dept_ej_piscina', 'htl_ejemplo', 'Piscina & Daypass', 'PISCINA'] },
        { sql: 'INSERT OR IGNORE INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)', args: ['dept_ej_tint', 'htl_ejemplo', 'Tintorería Express', 'TINTORERIA'] },

        // 3. Personal de Ejemplo (Staff Recepción Admin + Staff Restaurante POS)
        {
            sql: 'INSERT OR IGNORE INTO users (id, name, email, password_hash, role, phone, hotel_id, department_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            args: ['usr_ej_recep', 'Ana Recepción (Ejemplo)', 'recepcion.ejemplo@hotel.com', defaultHash, 'HOTEL_STAFF', '+584145550111', 'htl_ejemplo', null]
        },
        {
            sql: 'INSERT OR IGNORE INTO users (id, name, email, password_hash, role, phone, hotel_id, department_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            args: ['usr_ej_mesero', 'Carlos Mesero POS (Ejemplo)', 'restaurante.ejemplo@hotel.com', defaultHash, 'HOTEL_STAFF', '+584145550112', 'htl_ejemplo', 'dept_ej_rest']
        },
        { sql: 'INSERT OR IGNORE INTO staff_permissions (id, user_id, hotel_id, department_type) VALUES (?, ?, ?, ?)', args: ['perm_ej_1', 'usr_ej_recep', 'htl_ejemplo', 'ADMINISTRACION'] },
        { sql: 'INSERT OR IGNORE INTO staff_permissions (id, user_id, hotel_id, department_type) VALUES (?, ?, ?, ?)', args: ['perm_ej_2', 'usr_ej_recep', 'htl_ejemplo', 'FACTURACION_ADMIN'] },
        { sql: 'INSERT OR IGNORE INTO staff_permissions (id, user_id, hotel_id, department_type) VALUES (?, ?, ?, ?)', args: ['perm_ej_3', 'usr_ej_mesero', 'htl_ejemplo', 'RESTAURANT'] },
        { sql: 'INSERT OR IGNORE INTO staff_permissions (id, user_id, hotel_id, department_type) VALUES (?, ?, ?, ?)', args: ['perm_ej_4', 'usr_ej_mesero', 'htl_ejemplo', 'BAR'] },
        { sql: 'INSERT OR IGNORE INTO staff_permissions (id, user_id, hotel_id, department_type) VALUES (?, ?, ?, ?)', args: ['perm_ej_5', 'usr_ej_mesero', 'htl_ejemplo', 'PISCINA'] },

        // 4. Medios de Pago
        { sql: 'INSERT OR IGNORE INTO hotel_payment_methods (id, hotel_id, name, type, bank_name, account_details, requires_admin_validation, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)', args: ['hpm_ej_cash', 'htl_ejemplo', 'Efectivo Divisas ($USD)', 'CASH_USD', 'Caja Recepción', 'Billete en buen estado', 0] },
        { sql: 'INSERT OR IGNORE INTO hotel_payment_methods (id, hotel_id, name, type, bank_name, account_details, requires_admin_validation, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)', args: ['hpm_ej_pm', 'htl_ejemplo', 'Pago Móvil BDV', 'PAGO_MOVIL', 'Banco de Venezuela (0102)', 'RIF J-509876543 | Tel: 0414-5550199', 1] },
        { sql: 'INSERT OR IGNORE INTO hotel_payment_methods (id, hotel_id, name, type, bank_name, account_details, requires_admin_validation, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)', args: ['hpm_ej_transf', 'htl_ejemplo', 'Transferencia Banesco', 'TRANSFER', 'Banesco (0134)', 'Cuenta Corriente 0134-0001-00-00012345', 1] },
        { sql: 'INSERT OR IGNORE INTO hotel_payment_methods (id, hotel_id, name, type, bank_name, account_details, requires_admin_validation, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)', args: ['hpm_ej_zelle', 'htl_ejemplo', 'Zelle / Binance USDT', 'ZELLE', 'Banca Digital USD', 'pagos@bahiamorrocoy.com', 1] },

        // 5. Tipos de Habitación y 10 Habitaciones
        { sql: 'INSERT OR IGNORE INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)', args: ['rt_ej_std', 'htl_ejemplo', 'Habitación Estándar Doble', 45.00, 2] },
        { sql: 'INSERT OR IGNORE INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)', args: ['rt_ej_mat', 'htl_ejemplo', 'Matrimonial Vista Piscina', 65.00, 2] },
        { sql: 'INSERT OR IGNORE INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)', args: ['rt_ej_suite', 'htl_ejemplo', 'Suite Panorámica Mar', 95.00, 4] },
        { sql: 'INSERT OR IGNORE INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)', args: ['rt_ej_villa', 'htl_ejemplo', 'Cabaña Familiar VIP', 140.00, 6] },

        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_101', 'htl_ejemplo', 'rt_ej_std', '101', 'OCCUPIED', 'Planta baja, cercana a piscina'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_102', 'htl_ejemplo', 'rt_ej_mat', '102', 'OCCUPIED', 'Terraza privada con hamaca'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_103', 'htl_ejemplo', 'rt_ej_std', '103', 'RESERVED', 'Reserva institucional confirmada'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_104', 'htl_ejemplo', 'rt_ej_std', '104', 'AVAILABLE', 'Lista para Check-in inmediato'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_201', 'htl_ejemplo', 'rt_ej_suite', '201', 'OCCUPIED', 'Jacuzzi privado y balcón al mar'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_202', 'htl_ejemplo', 'rt_ej_suite', '202', 'OCCUPIED', 'Incluye acceso prioritario a lanchas'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_203', 'htl_ejemplo', 'rt_ej_mat', '203', 'OCCUPIED', 'Estadía corporativa'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_204', 'htl_ejemplo', 'rt_ej_mat', '204', 'CLEANING', 'Habitación en limpieza tras Check-out de Sofía Isabel Navarro'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_301', 'htl_ejemplo', 'rt_ej_villa', '301', 'OCCUPIED', 'Grupo familiar 5 personas'] },
        { sql: 'INSERT OR IGNORE INTO rooms (id, hotel_id, room_type_id, room_number, status, notes) VALUES (?, ?, ?, ?, ?, ?)', args: ['rm_ej_302', 'htl_ejemplo', 'rt_ej_villa', '302', 'MAINTENANCE', 'Mantenimiento preventivo de climatización'] },

        // 6. 8 Huéspedes de Ejemplo (V, E, J, G, PASSPORT)
        { sql: 'INSERT OR IGNORE INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['gst_ej_01', 'htl_ejemplo', 'María Gabriela Rojas', 'V', '19450321', '04145001101', 'mariag@ejemplo.com', 'Valencia'] },
        { sql: 'INSERT OR IGNORE INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['gst_ej_02', 'htl_ejemplo', 'Alejandro José Méndez', 'V', '17230410', '04125002202', 'amendez@ejemplo.com', 'Caracas'] },
        { sql: 'INSERT OR IGNORE INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['gst_ej_03', 'htl_ejemplo', 'Valeria Fernanda Duque', 'E', '84209112', '04245003303', 'valeria.duque@ejemplo.com', 'Maracaibo'] },
        { sql: 'INSERT OR IGNORE INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['gst_ej_04', 'htl_ejemplo', 'Carlos Eduardo Patiño', 'PASSPORT', 'P9081234', '04145004404', 'cpatino@ejemplo.com', 'Bogotá'] },
        { sql: 'INSERT OR IGNORE INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['gst_ej_05', 'htl_ejemplo', 'Corporación Turística Los Roques C.A.', 'J', '405112233', '04165005505', 'compras@losroques.com', 'Caracas'] },
        { sql: 'INSERT OR IGNORE INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['gst_ej_06', 'htl_ejemplo', 'Familia Zambrano Ochoa', 'V', '15880990', '04265006606', 'zambrano@ejemplo.com', 'Barquisimeto'] },
        { sql: 'INSERT OR IGNORE INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['gst_ej_07', 'htl_ejemplo', 'Delegación Turismo Falcón', 'G', '200045120', '04145007707', 'eventos@corpotur.gob.ve', 'Coro'] },
        { sql: 'INSERT OR IGNORE INTO guests (id, hotel_id, full_name, document_type, document_id, phone, email, origin_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: ['gst_ej_08', 'htl_ejemplo', 'Sofía Isabel Navarro', 'V', '21345678', '04125008808', 'sofia.navarro@ejemplo.com', 'Maracay'] },

        // 7. 8 Estadías / Reservas (6 Ocupadas en Vivo, 1 Reservada, 1 Finalizada y Pagada lista para Calificar)
        {
            sql: `INSERT OR IGNORE INTO bookings (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, status, total_amount_usd, deposit_usd, guest_token, notes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'CHECKED_IN', ?, ?, ?, ?)`,
            args: ['bk_ej_01', 'htl_ejemplo', 'rm_ej_101', 'gst_ej_01', dayOffset(-1), dayOffset(2), yesterdayIso, 135.00, 50.00, 'fol_ej_hab101_activo', '3 noches estancia estándar']
        },
        {
            sql: `INSERT OR IGNORE INTO bookings (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, status, total_amount_usd, deposit_usd, guest_token, notes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'CHECKED_IN', ?, ?, ?, ?)`,
            args: ['bk_ej_02', 'htl_ejemplo', 'rm_ej_102', 'gst_ej_02', dayOffset(0), dayOffset(2), nowIso, 130.00, 90.00, 'fol_ej_hab102_activo', 'Incluye abono inicial y Pago Móvil por validar']
        },
        {
            sql: `INSERT OR IGNORE INTO bookings (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, status, total_amount_usd, deposit_usd, guest_token, notes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'CHECKED_IN', ?, ?, ?, ?)`,
            args: ['bk_ej_03', 'htl_ejemplo', 'rm_ej_201', 'gst_ej_03', dayOffset(-1), dayOffset(2), yesterdayIso, 285.00, 0.00, 'fol_ej_hab201_activo', 'Suite con consumos altos de Spa y Bar']
        },
        {
            sql: `INSERT OR IGNORE INTO bookings (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, status, total_amount_usd, deposit_usd, guest_token, notes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'CHECKED_IN', ?, ?, ?, ?)`,
            args: ['bk_ej_04', 'htl_ejemplo', 'rm_ej_202', 'gst_ej_04', dayOffset(0), dayOffset(2), nowIso, 190.00, 100.00, 'fol_ej_hab202_activo', 'Turista internacional con tour a Cayo Sombrero']
        },
        {
            sql: `INSERT OR IGNORE INTO bookings (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, status, total_amount_usd, deposit_usd, guest_token, notes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'CHECKED_IN', ?, ?, ?, ?)`,
            args: ['bk_ej_05', 'htl_ejemplo', 'rm_ej_203', 'gst_ej_05', dayOffset(-2), dayOffset(2), yesterdayIso, 260.00, 150.00, 'fol_ej_hab203_activo', 'Cuenta corporativa']
        },
        {
            sql: `INSERT OR IGNORE INTO bookings (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, status, total_amount_usd, deposit_usd, guest_token, notes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'CHECKED_IN', ?, ?, ?, ?)`,
            args: ['bk_ej_06', 'htl_ejemplo', 'rm_ej_301', 'gst_ej_06', dayOffset(0), dayOffset(3), nowIso, 420.00, 200.00, 'fol_ej_hab301_activo', 'Cabaña familiar con acceso piscina y heladería']
        },
        {
            sql: `INSERT OR IGNORE INTO bookings (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, status, total_amount_usd, deposit_usd, guest_token, notes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'RESERVED', ?, ?, ?, ?)`,
            args: ['bk_ej_07', 'htl_ejemplo', 'rm_ej_103', 'gst_ej_07', dayOffset(1), dayOffset(3), null, 90.00, 45.00, 'fol_ej_hab103_reserva', 'Llegada mañana 3:00 PM']
        },
        {
            sql: `INSERT OR IGNORE INTO bookings (id, hotel_id, room_id, guest_id, check_in_date, check_out_date, actual_check_in, actual_check_out, status, total_amount_usd, deposit_usd, guest_token, notes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CHECKED_OUT', ?, ?, ?, ?)`,
            args: ['bk_ej_08', 'htl_ejemplo', 'rm_ej_204', 'gst_ej_08', dayOffset(-2), dayOffset(0), yesterdayIso, nowIso, 130.00, 50.00, 'fol_ej_hab204_pagado', 'Estadía finalizada y pagada — lista para calificar']
        },

        // 8. Menú POS Precargado para Restaurante / Bar / Spa / Lanchas / Piscina
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_01', 'htl_ejemplo', 'RESTAURANT', 'dept_ej_rest', 'Desayuno Criollo Bahía', 'Arepas asadas, carne mechada, queso blanco y café', 9.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_02', 'htl_ejemplo', 'RESTAURANT', 'dept_ej_rest', 'Pargo Rojo Frito con Tostones', 'Pargo fresco de Morrocoy con ensalada y tostones', 18.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_03', 'htl_ejemplo', 'RESTAURANT', 'dept_ej_rest', 'Parrilla Mar y Tierra (2 Pax)', 'Lomito, camarones al ajillo y yuca frita', 24.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_04', 'htl_ejemplo', 'RESTAURANT', 'dept_ej_rest', 'Café Latte & Pastelillo', 'Café expreso con leche espumada', 3.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_05', 'htl_ejemplo', 'BAR', 'dept_ej_bar', 'Mojito Morrocoy', 'Ron añejo, hierbabuena fresca y limón', 6.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_06', 'htl_ejemplo', 'BAR', 'dept_ej_bar', 'Piña Colada Sunset', 'Crema de coco natural, jugo de piña y ron', 7.50] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_07', 'htl_ejemplo', 'BAR', 'dept_ej_bar', 'Botella Vino Tinto Reserva', 'Cosecha seleccionada para cena', 35.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_08', 'htl_ejemplo', 'SPA', 'dept_ej_spa', 'Masaje Relajante 60 min', 'Aromaterapia con aceites esenciales', 40.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_09', 'htl_ejemplo', 'LANCHAS', 'dept_ej_lanchas', 'Traslado Full Day Cayo Sombrero', 'Lancha ida y vuelta con toldo e hidratación', 55.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_10', 'htl_ejemplo', 'PISCINA', 'dept_ej_piscina', 'Reserva Cama Balinesa + Cocteles', 'Jornada completa área piscina infinity', 25.00] },
        { sql: 'INSERT OR IGNORE INTO hotel_catalog_items (id, hotel_id, department_type, department_id, name, description, price_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['cat_ej_11', 'htl_ejemplo', 'TINTORERIA', 'dept_ej_tint', 'Lavado & Planchado Exprés', 'Entrega mismo día antes de 6:00 PM', 12.00] },

        // 9. Consumos Variados en Vivo para los 8 Huéspedes
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_01', 'htl_ejemplo', 'bk_ej_01', 'dept_ej_rest', 'usr_ej_mesero', '[RESTAURANT] 1x Desayuno Criollo Bahía ($9.00 c/u)', 9.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_02', 'htl_ejemplo', 'bk_ej_01', 'dept_ej_rest', 'usr_ej_mesero', '[RESTAURANT] 2x Café Latte & Pastelillo ($3.00 c/u)', 6.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_03', 'htl_ejemplo', 'bk_ej_01', 'dept_ej_tint', hotelAdminId, '[TINTORERIA] Lavado y planchado 4 prendas', 12.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_04', 'htl_ejemplo', 'bk_ej_02', 'dept_ej_rest', 'usr_ej_mesero', '[RESTAURANT] 1x Pargo Rojo Frito con Tostones ($18.00 c/u)', 18.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_05', 'htl_ejemplo', 'bk_ej_02', 'dept_ej_bar', 'usr_ej_mesero', '[BAR] 2x Mojito Morrocoy ($6.00 c/u)', 12.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_06', 'htl_ejemplo', 'bk_ej_03', 'dept_ej_bar', 'usr_ej_mesero', '[BAR] 1x Botella Vino Tinto Reserva ($35.00 c/u)', 35.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_07', 'htl_ejemplo', 'bk_ej_03', 'dept_ej_spa', hotelAdminId, '[SPA] 1x Masaje Relajante 60 min ($40.00 c/u)', 40.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_08', 'htl_ejemplo', 'bk_ej_03', 'dept_ej_rest', 'usr_ej_mesero', '[RESTAURANT] Tabla de Quesos y Frutas Room Service', 16.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_09', 'htl_ejemplo', 'bk_ej_04', 'dept_ej_lanchas', hotelAdminId, '[LANCHAS] 1x Traslado Full Day Cayo Sombrero ($55.00 c/u)', 55.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_10', 'htl_ejemplo', 'bk_ej_04', 'dept_ej_rest', 'usr_ej_mesero', '[RESTAURANT] 1x Parrilla Mar y Tierra (2 Pax)', 24.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_11', 'htl_ejemplo', 'bk_ej_05', 'dept_ej_rest', 'usr_ej_mesero', '[RESTAURANT] 2x Parrilla Mar y Tierra (Cena Corporativa)', 48.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_12', 'htl_ejemplo', 'bk_ej_05', 'dept_ej_bar', 'usr_ej_mesero', '[BAR] 3x Piña Colada Sunset ($7.50 c/u)', 22.50] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_13', 'htl_ejemplo', 'bk_ej_06', 'dept_ej_piscina', 'usr_ej_mesero', '[PISCINA] 1x Reserva Cama Balinesa + Cocteles', 25.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_14', 'htl_ejemplo', 'bk_ej_06', 'dept_ej_bar', 'usr_ej_mesero', '[BAR] 2x Piña Colada Sunset ($7.50 c/u)', 15.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_15', 'htl_ejemplo', 'bk_ej_07', 'dept_ej_lanchas', hotelAdminId, '[LANCHAS] Reserva traslado privado Terminal-Posada', 15.00] },
        { sql: 'INSERT OR IGNORE INTO guest_expenses (id, hotel_id, booking_id, department_id, staff_user_id, description, amount_usd) VALUES (?, ?, ?, ?, ?, ?, ?)', args: ['exp_ej_16', 'htl_ejemplo', 'bk_ej_08', 'dept_ej_rest', 'usr_ej_mesero', '[RESTAURANT] Cena de Despedida Mariscada Bahía', 28.00] },

        // 10. Abonos iniciales, Pago Móvil pendiente por validar y Liquidación de Check-out Factura #1
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_01', 'htl_ejemplo', 'bk_ej_01', 'hpm_ej_cash', 'Efectivo Divisas ($USD)', 50.00, 2000.00, 40.0, 'Abono inicial Check-in', 'VALIDATED', hotelAdminId, 'hotel@ejemplo'] },
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_02a', 'htl_ejemplo', 'bk_ej_02', 'hpm_ej_cash', 'Efectivo Divisas ($USD)', 40.00, 1600.00, 40.0, 'Abono inicial recepción', 'VALIDATED', hotelAdminId, 'hotel@ejemplo'] },
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, reference_number, bank_origin, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_02b', 'htl_ejemplo', 'bk_ej_02', 'hpm_ej_pm', 'Pago Móvil BDV', 50.00, 2000.00, 40.0, '49201827', 'Banesco', 'Abono reportado en recepción por verificar', 'PENDING_VALIDATION', 'usr_ej_recep', 'Ana Recepción (Ejemplo)'] },
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, reference_number, bank_origin, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_04', 'htl_ejemplo', 'bk_ej_04', 'hpm_ej_zelle', 'Zelle / Binance USDT', 100.00, 4000.00, 40.0, 'ZL-884102', 'Zelle', 'Depósito internacional', 'VALIDATED', hotelAdminId, 'hotel@ejemplo'] },
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, reference_number, bank_origin, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_05', 'htl_ejemplo', 'bk_ej_05', 'hpm_ej_transf', 'Transferencia Banesco', 150.00, 6000.00, 40.0, '00948120', 'Banesco', 'Anticipo empresa', 'VALIDATED', hotelAdminId, 'hotel@ejemplo'] },
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_06', 'htl_ejemplo', 'bk_ej_06', 'hpm_ej_cash', 'Efectivo Divisas ($USD)', 200.00, 8000.00, 40.0, 'Abono cabaña familiar', 'VALIDATED', hotelAdminId, 'hotel@ejemplo'] },
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, reference_number, bank_origin, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_07', 'htl_ejemplo', 'bk_ej_07', 'hpm_ej_transf', 'Transferencia Banesco', 45.00, 1800.00, 40.0, '77381920', 'BDV', '50% garantía reserva', 'VALIDATED', hotelAdminId, 'hotel@ejemplo'] },

        { sql: 'INSERT OR IGNORE INTO invoices (id, hotel_id, booking_id, invoice_number, subtotal_usd, total_expenses_usd, total_usd, bcv_rate, total_ves, payment_status, payment_method_id, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['inv_ej_01', 'htl_ejemplo', 'bk_ej_08', 'FAC-000001', 130.00, 28.00, 158.00, 40.0, 6320.00, 'PAID', 'hpm_ej_cash', 'Abonos previos: $50.00. Liquidación total al check-out'] },
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, invoice_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_08_dep', 'htl_ejemplo', 'bk_ej_08', null, 'hpm_ej_cash', 'Efectivo Divisas ($USD)', 50.00, 2000.00, 40.0, 'Abono inicial', 'VALIDATED', hotelAdminId, 'hotel@ejemplo'] },
        { sql: 'INSERT OR IGNORE INTO guest_payments (id, hotel_id, booking_id, invoice_id, payment_method_id, method_name, amount_usd, amount_ves, bcv_rate, notes, status, registered_by_id, registered_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['pay_ej_08_fin', 'htl_ejemplo', 'bk_ej_08', 'inv_ej_01', 'hpm_ej_cash', 'Efectivo Divisas ($USD)', 108.00, 4320.00, 40.0, 'Pago saldo final Check-out', 'VALIDATED', hotelAdminId, 'hotel@ejemplo'] },

        // 11. Valoraciones públicas iniciales para aparecer en Destacados y Busca un Hotel
        { sql: 'INSERT OR IGNORE INTO hotel_ratings (id, hotel_id, rating, comment, reviewer_name) VALUES (?, ?, ?, ?, ?)', args: ['rtg_ej_01', 'htl_ejemplo', 5, 'Excelente posada en Morrocoy, la carta digital por QR súper práctica para controlar gastos en familia.', 'Andrea Castillo'] },
        { sql: 'INSERT OR IGNORE INTO hotel_ratings (id, hotel_id, rating, comment, reviewer_name) VALUES (?, ?, ?, ?, ?)', args: ['rtg_ej_02', 'htl_ejemplo', 5, 'El pargo del restaurante y el paseo a Cayo Sombrero fueron increíbles, todo facturado claro a tasa BCV.', 'Gabriel Morales'] }
    );
}
