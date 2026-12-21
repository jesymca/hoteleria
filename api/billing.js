import { db, initDB } from './_lib/turso.js';
import { requireAuth, getQuery } from './_lib/auth.js';
import { getBcvRate } from './_lib/bcv.js';

export default async function handler(req, res) {
    const urlPath = req.url || '';
    const query = getQuery(req);

    // Route: BCV Proxy (Cached via Edge CDN & In-Memory + DB Fallback)
    if (urlPath.includes('/bcv')) {
        if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
        const forceRefresh = query.refresh === '1' || query.refresh === 'true';
        const bcv = await getBcvRate(forceRefresh ? db : null, forceRefresh);
        if (!forceRefresh) {
            res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        } else {
            res.setHeader('Cache-Control', 'no-store');
        }
        return res.status(200).json(bcv);
    }

    // Route: Invoices List & Operations
    const auth = requireAuth(req, res);
    if (!auth) return;

    await initDB();
    const hotelId = auth.hotelId;
    if (!hotelId) return res.status(400).json({ error: 'Hotel ID no proporcionado.' });

    if (req.method === 'GET') {
        try {
            const invRes = await db.execute({
                sql: `SELECT i.*, b.check_in_date, b.check_out_date,
                             g.full_name as guest_name, g.document_type, g.document_id,
                             r.room_number, rt.name as room_type_name
                      FROM invoices i
                      JOIN bookings b ON i.booking_id = b.id
                      JOIN guests g ON b.guest_id = g.id
                      JOIN rooms r ON b.room_id = r.id
                      LEFT JOIN room_types rt ON r.room_type_id = rt.id
                      WHERE i.hotel_id = ?
                      ORDER BY i.created_at DESC`,
                args: [hotelId]
            });
            return res.status(200).json(invRes.rows);
        } catch (err) {
            console.error('Fetch invoices error:', err);
            return res.status(500).json({ error: 'Error al consultar facturas.' });
        }
    }

    if (req.method === 'PUT' || req.method === 'DELETE') {
        let canManage = auth.role === 'HOTEL_ADMIN' || auth.role === 'SUPERADMIN';
        if (!canManage && auth.role === 'HOTEL_STAFF') {
            const permCheck = await db.execute({
                sql: "SELECT id FROM staff_permissions WHERE user_id = ? AND hotel_id = ? AND department_type IN ('FACTURACION_ADMIN', 'ADMINISTRACION') LIMIT 1",
                args: [auth.userId, hotelId]
            });
            canManage = permCheck.rows.length > 0;
        }
        if (!canManage) {
            return res.status(403).json({ error: 'Permisos insuficientes. Requiere rol administrativo o permiso de Facturación.' });
        }
    }

    if (req.method === 'PUT') {
        try {
            const { invoiceId, paymentStatus, notes } = req.body || {};
            if (!invoiceId || !paymentStatus) return res.status(400).json({ error: 'invoiceId y paymentStatus son requeridos.' });

            await db.execute({
                sql: 'UPDATE invoices SET payment_status = ?, notes = COALESCE(?, notes) WHERE id = ? AND hotel_id = ?',
                args: [paymentStatus, notes || null, invoiceId, hotelId]
            });

            const statusMsg = paymentStatus === 'VOIDED' ? 'Factura anulada exitosamente.' :
                              paymentStatus === 'REFUNDED' ? 'Devolución / Nota de Crédito procesada.' :
                              'Estado de factura actualizado correctamente.';

            return res.status(200).json({ message: statusMsg });
        } catch (err) {
            console.error('Update invoice error:', err);
            return res.status(500).json({ error: 'Error al actualizar factura.' });
        }
    }

    if (req.method === 'DELETE') {
        try {
            const invoiceId = query.id;
            if (!invoiceId) return res.status(400).json({ error: 'ID de factura no proporcionado.' });

            await db.batch([
                {
                    sql: 'UPDATE guest_payments SET invoice_id = NULL WHERE invoice_id = ? AND hotel_id = ?',
                    args: [invoiceId, hotelId]
                },
                {
                    sql: 'DELETE FROM invoices WHERE id = ? AND hotel_id = ?',
                    args: [invoiceId, hotelId]
                }
            ], 'write');

            return res.status(200).json({ message: 'Factura eliminada del sistema.' });
        } catch (err) {
            console.error('Delete invoice error:', err);
            return res.status(500).json({ error: 'Error al eliminar la factura.' });
        }
    }

    return res.status(405).json({ error: 'Método no permitido' });
}
