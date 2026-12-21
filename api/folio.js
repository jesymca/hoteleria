import { db, initDB } from './_lib/turso.js';
import { getQuery } from './_lib/auth.js';
import { getBcvRate } from './_lib/bcv.js';
import { computeBookingFinancials } from './_lib/folio-math.js';

export default async function handler(req, res) {
    await initDB();
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'GET') {
        try {
            const query = getQuery(req);
            const token = String(query.token || '').trim();
            if (!token) {
                return res.status(400).json({ error: 'Token de estadía no proporcionado.' });
            }

            const bRes = await db.execute({
                sql: `SELECT b.*,
                             h.id as hotel_id, h.name as hotel_name, h.rif as hotel_rif, h.phone as hotel_phone,
                             h.whatsapp as hotel_whatsapp, h.city_state as hotel_city_state, h.address as hotel_address,
                             h.logo_url as hotel_logo_url, h.primary_color as hotel_primary_color,
                             h.check_in_time as hotel_check_in_time, h.check_out_time as hotel_check_out_time,
                             h.invoice_prefix as hotel_invoice_prefix,
                             r.room_number, rt.name as room_type_name, rt.base_price_usd, rt.capacity,
                             g.full_name as guest_name, g.document_type, g.document_id
                      FROM bookings b
                      JOIN hotels h ON b.hotel_id = h.id
                      JOIN rooms r ON b.room_id = r.id
                      JOIN room_types rt ON r.room_type_id = rt.id
                      JOIN guests g ON b.guest_id = g.id
                      WHERE b.guest_token = ?
                      LIMIT 1`,
                args: [token]
            });

            if (bRes.rows.length === 0) {
                return res.status(404).json({ error: 'Enlace de estadía no encontrado o inválido.' });
            }

            const booking = bRes.rows[0];
            const [expRes, payRes, invRes, ratingRes, hotelRankRes, bcvData] = await Promise.all([
                db.execute({
                    sql: `SELECT e.id, e.description, e.amount_usd, e.created_at, d.name as department_name
                          FROM guest_expenses e
                          LEFT JOIN hotel_departments d ON e.department_id = d.id
                          WHERE e.booking_id = ? AND e.hotel_id = ?
                          ORDER BY e.created_at DESC`,
                    args: [booking.id, booking.hotel_id]
                }),
                db.execute({
                    sql: `SELECT id, method_name, amount_usd, amount_ves, bcv_rate, reference_number, status, created_at, invoice_id
                          FROM guest_payments
                          WHERE booking_id = ? AND hotel_id = ? AND status != 'REJECTED'
                          ORDER BY created_at DESC`,
                    args: [booking.id, booking.hotel_id]
                }),
                db.execute({
                    sql: `SELECT id, invoice_number, subtotal_usd, total_expenses_usd, total_usd, bcv_rate, total_ves, payment_status, created_at
                          FROM invoices
                          WHERE booking_id = ? AND hotel_id = ?
                          ORDER BY created_at DESC`,
                    args: [booking.id, booking.hotel_id]
                }),
                db.execute({
                    sql: 'SELECT id, rating, comment, reviewer_name, created_at FROM hotel_ratings WHERE booking_id = ? LIMIT 1',
                    args: [booking.id]
                }),
                db.execute({
                    sql: 'SELECT COALESCE(ROUND(AVG(rating), 2), 5.0) as avg_rating, COUNT(*) as rating_count FROM hotel_ratings WHERE hotel_id = ?',
                    args: [booking.hotel_id]
                }),
                getBcvRate(db)
            ]);

            const financials = computeBookingFinancials(
                booking,
                expRes.rows,
                payRes.rows,
                invRes.rows,
                bcvData?.promedio || 40.0
            );

            const hasRated = ratingRes.rows.length > 0;
            const version = [
                booking.status,
                expRes.rows.length,
                financials.consumosUsd.toFixed(2),
                payRes.rows.length,
                financials.totalAbonadoUsd.toFixed(2),
                invRes.rows.map(i => `${i.id}:${i.payment_status}`).join(','),
                hasRated ? '1' : '0'
            ].join('|');

            if (query.onlyVersion === '1') {
                return res.status(200).json({ version, portalMode: financials.portalMode });
            }

            return res.status(200).json({
                version,
                serverTime: new Date().toISOString(),
                hotel: {
                    id: booking.hotel_id,
                    name: booking.hotel_name,
                    rif: booking.hotel_rif,
                    phone: booking.hotel_phone,
                    whatsapp: booking.hotel_whatsapp,
                    city_state: booking.hotel_city_state,
                    address: booking.hotel_address,
                    logo_url: booking.hotel_logo_url,
                    primary_color: booking.hotel_primary_color || '#0F4C4C',
                    check_in_time: booking.hotel_check_in_time || '15:00',
                    check_out_time: booking.hotel_check_out_time || '12:00',
                    avg_rating: Number(hotelRankRes.rows[0]?.avg_rating || 5.0),
                    rating_count: Number(hotelRankRes.rows[0]?.rating_count || 0)
                },
                stay: {
                    booking_id: booking.id,
                    guest_name: booking.guest_name,
                    document_type: booking.document_type,
                    document_id: booking.document_id,
                    room_number: booking.room_number,
                    room_type_name: booking.room_type_name,
                    base_price_usd: Number(booking.base_price_usd || 0),
                    check_in_date: booking.check_in_date,
                    check_out_date: booking.check_out_date,
                    actual_check_in: booking.actual_check_in,
                    actual_check_out: booking.actual_check_out,
                    status: booking.status
                },
                expenses: expRes.rows,
                payments: payRes.rows,
                invoices: invRes.rows,
                financials,
                bcv: bcvData,
                hasRated,
                existingRating: ratingRes.rows[0] || null
            });
        } catch (err) {
            console.error('Folio GET error:', err);
            return res.status(500).json({ error: 'Error al cargar la cuenta digital de la estadía.' });
        }
    }

    if (req.method === 'POST') {
        try {
            const { token, rating, comment, reviewerName } = req.body || {};
            const numericRating = parseInt(rating, 10);
            if (!token || isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
                return res.status(400).json({ error: 'Token válido y calificación entre 1 y 5 son requeridos.' });
            }

            const bRes = await db.execute({
                sql: `SELECT b.*, g.full_name as guest_name
                      FROM bookings b
                      JOIN guests g ON b.guest_id = g.id
                      WHERE b.guest_token = ? LIMIT 1`,
                args: [String(token).trim()]
            });

            if (bRes.rows.length === 0) {
                return res.status(404).json({ error: 'Estadía no encontrada.' });
            }

            const booking = bRes.rows[0];
            const [expRes, payRes, invRes, dupCheck] = await Promise.all([
                db.execute({ sql: 'SELECT amount_usd FROM guest_expenses WHERE booking_id = ? AND hotel_id = ?', args: [booking.id, booking.hotel_id] }),
                db.execute({ sql: "SELECT amount_usd, status, invoice_id FROM guest_payments WHERE booking_id = ? AND hotel_id = ?", args: [booking.id, booking.hotel_id] }),
                db.execute({ sql: 'SELECT payment_status FROM invoices WHERE booking_id = ? AND hotel_id = ?', args: [booking.id, booking.hotel_id] }),
                db.execute({ sql: 'SELECT id FROM hotel_ratings WHERE booking_id = ? LIMIT 1', args: [booking.id] })
            ]);

            if (dupCheck.rows.length > 0) {
                return res.status(409).json({ error: 'Ya registraste tu calificación para esta estadía.' });
            }

            const financials = computeBookingFinancials(booking, expRes.rows, payRes.rows, invRes.rows);
            if (financials.portalMode !== 'RATING_READY') {
                return res.status(400).json({ error: 'La calificación se habilita una vez finalizado el Check-out y liquidada la cuenta.' });
            }

            const ratingId = 'rtg_' + Date.now();
            const safeReviewer = (reviewerName || booking.guest_name || 'Huésped Verificado').trim();
            await db.execute({
                sql: 'INSERT INTO hotel_ratings (id, hotel_id, booking_id, rating, comment, reviewer_name) VALUES (?, ?, ?, ?, ?, ?)',
                args: [ratingId, booking.hotel_id, booking.id, numericRating, (comment || '').trim(), safeReviewer]
            });

            const rankRes = await db.execute({
                sql: 'SELECT COALESCE(ROUND(AVG(rating), 2), 5.0) as avg_rating, COUNT(*) as rating_count FROM hotel_ratings WHERE hotel_id = ?',
                args: [booking.hotel_id]
            });

            return res.status(201).json({
                message: '¡Gracias por calificar tu experiencia! Tu valoración ya suma al ranking del establecimiento.',
                ratingId,
                avgRating: Number(rankRes.rows[0]?.avg_rating || numericRating),
                ratingCount: Number(rankRes.rows[0]?.rating_count || 1)
            });
        } catch (err) {
            console.error('Folio POST rate error:', err);
            return res.status(500).json({ error: 'Error al registrar la calificación del servicio.' });
        }
    }

    return res.status(405).json({ error: 'Método no permitido' });
}
