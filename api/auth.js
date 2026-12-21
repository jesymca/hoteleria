import { db, initDB } from './_lib/turso.js';
import { generateToken } from './_lib/auth.js';
import { getBcvRate } from './_lib/bcv.js';
import bcrypt from 'bcryptjs';

async function resolveUserHotelAndPerms(user) {
    let hotel = null;
    let permissions = [];

    if (user.role === 'HOTEL_ADMIN' || user.role === 'HOTEL_STAFF') {
        const tasks = [];

        if (user.hotel_id) {
            tasks.push(db.execute({ sql: 'SELECT * FROM hotels WHERE id = ?', args: [user.hotel_id] }));
        } else if (user.role === 'HOTEL_ADMIN') {
            tasks.push(db.execute({ sql: 'SELECT * FROM hotels WHERE owner_id = ?', args: [user.id] }));
        } else if (user.department_id) {
            tasks.push(db.execute({
                sql: `SELECT h.* FROM hotels h 
                      JOIN hotel_departments d ON d.hotel_id = h.id 
                      WHERE d.id = ?`,
                args: [user.department_id]
            }));
        } else {
            tasks.push(db.execute({
                sql: `SELECT h.* FROM hotels h
                      JOIN staff_permissions sp ON sp.hotel_id = h.id
                      WHERE sp.user_id = ? LIMIT 1`,
                args: [user.id]
            }));
        }

        if (user.role === 'HOTEL_STAFF') {
            tasks.push(db.execute({
                sql: 'SELECT department_type, hotel_id FROM staff_permissions WHERE user_id = ?',
                args: [user.id]
            }));
        }

        const results = await Promise.all(tasks);
        const hRes = results[0];
        if (hRes && hRes.rows.length > 0) {
            hotel = hRes.rows[0];
            if (!user.hotel_id) {
                db.execute({ sql: 'UPDATE users SET hotel_id = ? WHERE id = ?', args: [hotel.id, user.id] }).catch(() => {});
            }
        }
        if (user.role === 'HOTEL_STAFF' && results[1]) {
            permissions = results[1].rows.map(r => r.department_type);
            if (!hotel && results[1].rows.length > 0 && results[1].rows[0].hotel_id) {
                const retryHotel = await db.execute({ sql: 'SELECT * FROM hotels WHERE id = ?', args: [results[1].rows[0].hotel_id] });
                if (retryHotel.rows.length > 0) hotel = retryHotel.rows[0];
            }
        }
    }

    return { hotel, permissions };
}

async function buildBootstrapPayload(role, hotel) {
    const bcvPromise = getBcvRate(db);

    if ((role === 'HOTEL_ADMIN' || role === 'HOTEL_STAFF') && hotel) {
        const [roomsRes, typesRes, bookingsRes, bcvRate] = await Promise.all([
            db.execute({
                sql: `SELECT r.*, rt.name as room_type_name, rt.base_price_usd, rt.capacity
                      FROM rooms r
                      JOIN room_types rt ON r.room_type_id = rt.id
                      WHERE r.hotel_id = ?
                      ORDER BY r.room_number ASC`,
                args: [hotel.id]
            }),
            db.execute({
                sql: 'SELECT * FROM room_types WHERE hotel_id = ? ORDER BY name ASC',
                args: [hotel.id]
            }),
            db.execute({
                sql: `SELECT b.*, 
                             g.full_name as guest_name, g.document_type, g.document_id, g.phone as guest_phone,
                             r.room_number, rt.name as room_type_name,
                             COALESCE((SELECT SUM(ge.amount_usd) FROM guest_expenses ge WHERE ge.booking_id = b.id), 0) as total_expenses_usd
                      FROM bookings b
                      JOIN guests g ON b.guest_id = g.id
                      JOIN rooms r ON b.room_id = r.id
                      JOIN room_types rt ON r.room_type_id = rt.id
                      WHERE b.hotel_id = ?
                      ORDER BY b.created_at DESC`,
                args: [hotel.id]
            }),
            bcvPromise
        ]);

        // In-memory state sync without blind UPDATE round-trips
        const checkedInIds = new Set();
        const reservedIds = new Set();
        for (const b of bookingsRes.rows) {
            if (b.status === 'CHECKED_IN') checkedInIds.add(b.room_id);
            else if (b.status === 'RESERVED') reservedIds.add(b.room_id);
        }

        const repairBatch = [];
        for (const room of roomsRes.rows) {
            if (checkedInIds.has(room.id) && room.status !== 'OCCUPIED') {
                room.status = 'OCCUPIED';
                repairBatch.push({ sql: "UPDATE rooms SET status = 'OCCUPIED' WHERE id = ? AND hotel_id = ?", args: [room.id, hotel.id] });
            } else if (!checkedInIds.has(room.id) && reservedIds.has(room.id) && room.status === 'AVAILABLE') {
                room.status = 'RESERVED';
                repairBatch.push({ sql: "UPDATE rooms SET status = 'RESERVED' WHERE id = ? AND hotel_id = ?", args: [room.id, hotel.id] });
            }
        }
        if (repairBatch.length > 0) {
            db.batch(repairBatch, 'write').catch(() => {});
        }

        return {
            rooms: roomsRes.rows,
            roomTypes: typesRes.rows,
            bookings: bookingsRes.rows,
            bcvRate
        };
    }

    if (role === 'SUPERADMIN') {
        const [hotelsRes, bcvRate] = await Promise.all([
            db.execute(`
                SELECT h.*, u.name as owner_name, u.email as owner_email, u.phone as owner_phone,
                       (SELECT COUNT(*) FROM rooms r WHERE r.hotel_id = h.id) as room_count,
                       (SELECT COUNT(*) FROM bookings b WHERE b.hotel_id = h.id) as booking_count
                FROM hotels h
                JOIN users u ON h.owner_id = u.id
                ORDER BY h.created_at DESC
            `),
            bcvPromise
        ]);
        return { hotels: hotelsRes.rows, bcvRate };
    }

    return { bcvRate: await bcvPromise };
}

async function resolveGoogleClientId() {
    if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_ID.trim()) {
        return process.env.GOOGLE_CLIENT_ID.trim();
    }
    try {
        const res = await db.execute({ sql: "SELECT value FROM saas_settings WHERE key = 'google_client_id'", args: [] });
        return res.rows.length > 0 ? String(res.rows[0].value || '').trim() : '';
    } catch {
        return '';
    }
}

export default async function handler(req, res) {
    await initDB();
    const urlPath = req.url || '';

    // Route: Public Google OAuth Client Config (returns public client_id only, never secrets)
    if (urlPath.includes('/google-config')) {
        if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
        const googleClientId = await resolveGoogleClientId();
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
        return res.status(200).json({ googleClientId, configured: Boolean(googleClientId) });
    }

    // Route: Google Auth
    if (urlPath.includes('/google')) {
        if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
        try {
            const { credential, email: bodyEmail, name: bodyName } = req.body || {};
            let email = bodyEmail;
            let name = bodyName;

            if (credential) {
                const expectedClientId = await resolveGoogleClientId();
                let verifiedPayload = null;

                try {
                    const controller = new AbortController();
                    const t = setTimeout(() => controller.abort(), 3000);
                    const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, { signal: controller.signal });
                    clearTimeout(t);
                    if (verifyRes.status === 400) {
                        return res.status(401).json({ error: 'Token de Google inválido o expirado.' });
                    }
                    if (verifyRes.ok) {
                        const info = await verifyRes.json();
                        if (expectedClientId && info.aud && info.aud !== expectedClientId) {
                            return res.status(401).json({ error: 'El token de Google no corresponde a este aplicativo.' });
                        }
                        if (info.email && info.email_verified !== 'false') {
                            verifiedPayload = info;
                        }
                    }
                } catch (e) {
                    // Network fallback to JWT payload decode below
                }

                if (verifiedPayload) {
                    email = verifiedPayload.email;
                    name = verifiedPayload.name || verifiedPayload.given_name || email.split('@')[0];
                } else {
                    try {
                        const base64Url = credential.split('.')[1];
                        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
                        const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
                            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
                        }).join(''));
                        const payload = JSON.parse(jsonPayload);
                        if (payload && payload.email) {
                            email = payload.email;
                            name = payload.name || payload.given_name || email.split('@')[0];
                        }
                    } catch (e) {
                        console.error('Error decoding Google JWT credential:', e);
                    }
                }
            }

            if (!email) {
                return res.status(400).json({ error: 'No se pudo obtener la información de la cuenta de Google.' });
            }

            const userRes = await db.execute({
                sql: 'SELECT * FROM users WHERE email = ?',
                args: [email.trim()]
            });

            let user;
            if (userRes.rows.length > 0) {
                user = userRes.rows[0];
            } else {
                const now = Date.now();
                const userId = 'usr_g_' + now;
                const hotelId = 'htl_g_' + now;
                const displayName = name || email.split('@')[0];
                const randomPass = 'GoogleAuth_' + Math.random().toString(36).substring(2, 10);
                const passwordHash = await bcrypt.hash(randomPass, 10);
                const hotelName = `Hotel ${displayName}`;
                const rif = 'J-' + Math.floor(10000000 + Math.random() * 90000000) + '-0';
                const trialEnds = new Date();
                trialEnds.setDate(trialEnds.getDate() + 30);
                const rtMat = 'rt_mat_' + now;

                await db.batch([
                    {
                        sql: 'INSERT INTO users (id, name, email, password_hash, role, phone, hotel_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
                        args: [userId, displayName, email.trim(), passwordHash, 'HOTEL_ADMIN', '', hotelId]
                    },
                    {
                        sql: `INSERT INTO hotels 
                        (id, owner_id, name, rif, phone, address, status, trial_ends_at) 
                        VALUES (?, ?, ?, ?, ?, ?, 'TRIAL', ?)`,
                        args: [hotelId, userId, hotelName, rif, '', '', trialEnds.toISOString()]
                    },
                    {
                        sql: 'INSERT INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)',
                        args: ['dept_hk_' + now, hotelId, 'Servicio de Limpieza (Housekeeping)', 'HOUSEKEEPING']
                    },
                    {
                        sql: 'INSERT INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)',
                        args: ['dept_rest_' + now, hotelId, 'Restaurante', 'RESTAURANT']
                    },
                    {
                        sql: 'INSERT INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)',
                        args: [rtMat, hotelId, 'Habitación Matrimonial', 40.00, 2]
                    },
                    {
                        sql: 'INSERT INTO rooms (id, hotel_id, room_type_id, room_number, status) VALUES (?, ?, ?, ?, ?)',
                        args: ['rm_101_' + now, hotelId, rtMat, '101', 'AVAILABLE']
                    }
                ], 'write');

                const newUserRes = await db.execute({ sql: 'SELECT * FROM users WHERE id = ?', args: [userId] });
                user = newUserRes.rows[0];
            }

            const { hotel, permissions } = await resolveUserHotelAndPerms(user);
            const bootstrap = await buildBootstrapPayload(user.role, hotel);

            const token = generateToken({
                userId: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                hotelId: hotel ? hotel.id : null,
                departmentId: user.department_id || null
            });

            return res.status(200).json({
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    phone: user.phone,
                    hotelId: hotel ? hotel.id : null,
                    departmentId: user.department_id,
                    permissions
                },
                hotel,
                bootstrap
            });
        } catch (err) {
            console.error('Google auth error:', err);
            return res.status(500).json({ error: 'Error al iniciar sesión con Google.' });
        }
    }

    // Route: Register
    if (urlPath.includes('/register')) {
        if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
        try {
            const { name, email, password, phone, hotelName, rif, hotelAddress } = req.body || {};
            if (!name || !email || !password || !hotelName || !rif) {
                return res.status(400).json({ error: 'Todos los campos requeridos deben completarse.' });
            }

            const [existingUser, trialDaysRes, passwordHash] = await Promise.all([
                db.execute({ sql: 'SELECT id FROM users WHERE email = ?', args: [email.trim()] }),
                db.execute({ sql: 'SELECT value FROM saas_settings WHERE key = ?', args: ['trial_days'] }),
                bcrypt.hash(password, 10)
            ]);

            if (existingUser.rows.length > 0) {
                return res.status(400).json({ error: 'El correo electrónico ya está registrado.' });
            }

            const trialDays = trialDaysRes.rows.length > 0 ? parseInt(trialDaysRes.rows[0].value) : 30;
            const now = Date.now();
            const userId = 'usr_' + now;
            const hotelId = 'htl_' + now;
            const trialEnds = new Date();
            trialEnds.setDate(trialEnds.getDate() + trialDays);
            const rtMat = 'rt_mat_' + now;

            await db.batch([
                {
                    sql: 'INSERT INTO users (id, name, email, password_hash, role, phone, hotel_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    args: [userId, name.trim(), email.trim(), passwordHash, 'HOTEL_ADMIN', phone || '', hotelId]
                },
                {
                    sql: `INSERT INTO hotels 
                    (id, owner_id, name, rif, phone, whatsapp, address, status, trial_ends_at) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'TRIAL', ?)`,
                    args: [hotelId, userId, hotelName.trim(), rif.trim(), phone || '', phone || '', hotelAddress || '', trialEnds.toISOString()]
                },
                {
                    sql: 'INSERT INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)',
                    args: ['dept_hk_' + now, hotelId, 'Servicio de Limpieza (Housekeeping)', 'HOUSEKEEPING']
                },
                {
                    sql: 'INSERT INTO hotel_departments (id, hotel_id, name, type) VALUES (?, ?, ?, ?)',
                    args: ['dept_rest_' + now, hotelId, 'Restaurante', 'RESTAURANT']
                },
                {
                    sql: 'INSERT INTO room_types (id, hotel_id, name, base_price_usd, capacity) VALUES (?, ?, ?, ?, ?)',
                    args: [rtMat, hotelId, 'Habitación Matrimonial', 40.00, 2]
                },
                {
                    sql: 'INSERT INTO rooms (id, hotel_id, room_type_id, room_number, status) VALUES (?, ?, ?, ?, ?)',
                    args: ['rm_101_' + now, hotelId, rtMat, '101', 'AVAILABLE']
                }
            ], 'write');

            const hotelRes = await db.execute({ sql: 'SELECT * FROM hotels WHERE id = ?', args: [hotelId] });
            const hotel = hotelRes.rows[0];
            const bootstrap = await buildBootstrapPayload('HOTEL_ADMIN', hotel);

            const token = generateToken({ userId, name: name.trim(), email: email.trim(), role: 'HOTEL_ADMIN', hotelId, departmentId: null });

            return res.status(201).json({
                token,
                user: { id: userId, name: name.trim(), email: email.trim(), role: 'HOTEL_ADMIN', phone, hotelId },
                hotel,
                bootstrap
            });
        } catch (err) {
            console.error('Registration error:', err);
            return res.status(500).json({ error: 'Error al registrar el hotel.' });
        }
    }

    // Route: Login (Default)
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
    try {
        const { username, email, password } = req.body || {};
        const loginIdentifier = (email || username || '').trim();

        if (!loginIdentifier || !password) {
            return res.status(400).json({ error: 'Debe ingresar correo/usuario y contraseña.' });
        }

        const userRes = await db.execute({
            sql: 'SELECT * FROM users WHERE email = ? OR name = ?',
            args: [loginIdentifier, loginIdentifier]
        });

        if (userRes.rows.length === 0) {
            return res.status(401).json({ error: 'Credenciales inválidas.' });
        }

        const user = userRes.rows[0];
        const match = await bcrypt.compare(password, String(user.password_hash));
        if (!match) {
            return res.status(401).json({ error: 'Credenciales inválidas.' });
        }

        const { hotel, permissions } = await resolveUserHotelAndPerms(user);
        const bootstrap = await buildBootstrapPayload(user.role, hotel);

        const token = generateToken({
            userId: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            hotelId: hotel ? hotel.id : null,
            departmentId: user.department_id || null
        });

        return res.status(200).json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone,
                hotelId: hotel ? hotel.id : null,
                departmentId: user.department_id,
                permissions
            },
            hotel,
            bootstrap
        });
    } catch (err) {
        console.error('Login error:', err);
        return res.status(500).json({ error: 'Error interno en el servidor.' });
    }
}
