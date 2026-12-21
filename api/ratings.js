import { db, initDB } from './_lib/turso.js';
import { getQuery } from './_lib/auth.js';

const DEPT_SERVICE_LABELS = {
    RESTAURANT: 'Restaurante',
    BAR: 'Bar & Coctelería',
    SPA: 'Spa & Masajes',
    PELUQUERIA: 'Peluquería',
    GALERIA: 'Galería & Arte',
    GUIA_TURISTICA: 'Tours y Guía Turística',
    TAXIS: 'Taxis / Traslados',
    LANCHAS: 'Tours y Lanchas',
    TINTORERIA: 'Lavandería',
    TECNOLOGIA: 'WiFi Alta Velocidad',
    GIMNASIO: 'Gimnasio',
    PADEL: 'Canchas de Pádel',
    GUARDERIA: 'Guardería Infantil',
    CINE: 'Sala de Cine',
    PISCINA: 'Piscina',
    PLAYA: 'Playa / Club de Playa',
    GOLF: 'Campo de Golf',
    TENIS: 'Tenis',
    SURF: 'Surf y Acuáticos',
    CABALLOS: 'Cabalgatas',
    CUATRIMOTOS: 'Cuatrimotos',
    HELADERIA: 'Heladería',
    BODEGON: 'Bodegón',
    TIENDA: 'Tienda / Souvenirs',
    BUCEO: 'Buceo / Snorkel',
    PARAPENTE: 'Parapente',
    PESCA: 'Pesca Deportiva',
    VEHICULOS: 'Alquiler 4x4',
    EVENTOS: 'Salón de Eventos',
    ALQUILER_ESPACIOS: 'Salón de Eventos'
};

export default async function handler(req, res) {
    await initDB();

    if (req.method === 'GET') {
        try {
            const [hotelsRes, roomTypesRes, deptsRes] = await Promise.all([
                db.execute(`
                    SELECT h.id, h.name, h.address, h.city_state, h.logo_url, h.phone, h.whatsapp,
                           h.primary_color, h.check_in_time, h.check_out_time, h.social_links,
                           h.public_tagline, h.public_description, h.public_services,
                           COALESCE(AVG(r.rating), 5.0) as avg_rating,
                           COUNT(r.id) as rating_count
                    FROM hotels h
                    LEFT JOIN hotel_ratings r ON r.hotel_id = h.id
                    WHERE h.status IN ('ACTIVE', 'TRIAL')
                    GROUP BY h.id
                    ORDER BY avg_rating DESC, rating_count DESC, h.created_at DESC
                `),
                db.execute(`
                    SELECT rt.hotel_id, rt.id, rt.name, rt.base_price_usd, rt.capacity
                    FROM room_types rt
                    JOIN hotels h ON rt.hotel_id = h.id
                    WHERE h.status IN ('ACTIVE', 'TRIAL')
                    ORDER BY rt.base_price_usd ASC
                `),
                db.execute(`
                    SELECT d.hotel_id, d.name, d.type
                    FROM hotel_departments d
                    JOIN hotels h ON d.hotel_id = h.id
                    WHERE h.status IN ('ACTIVE', 'TRIAL') AND d.is_active = 1
                `)
            ]);

            const roomsByHotel = {};
            for (const rt of roomTypesRes.rows) {
                if (!roomsByHotel[rt.hotel_id]) roomsByHotel[rt.hotel_id] = [];
                roomsByHotel[rt.hotel_id].push({
                    id: rt.id,
                    name: rt.name,
                    base_price_usd: Number(rt.base_price_usd || 0),
                    capacity: Number(rt.capacity || 2)
                });
            }

            const deptsByHotel = {};
            for (const d of deptsRes.rows) {
                if (!deptsByHotel[d.hotel_id]) deptsByHotel[d.hotel_id] = [];
                deptsByHotel[d.hotel_id].push(d);
            }

            const enriched = hotelsRes.rows.map(h => {
                const roomOffers = roomsByHotel[h.id] || [];
                const minPrice = roomOffers.length > 0 ? Math.min(...roomOffers.map(r => r.base_price_usd)) : null;

                let customServices = [];
                if (h.public_services) {
                    try {
                        const parsed = JSON.parse(h.public_services);
                        if (Array.isArray(parsed)) customServices = parsed.filter(Boolean);
                    } catch (e) {}
                }

                const deptSet = new Set(customServices);
                const depts = deptsByHotel[h.id] || [];
                for (const d of depts) {
                    if (d.type === 'HOUSEKEEPING') continue;
                    const mapped = DEPT_SERVICE_LABELS[d.type] || d.name;
                    if (mapped) deptSet.add(mapped);
                }

                let socialLinks = {};
                if (h.social_links) {
                    try {
                        socialLinks = JSON.parse(h.social_links) || {};
                    } catch (e) {}
                }

                return {
                    ...h,
                    avg_rating: Number(h.avg_rating || 5.0),
                    rating_count: Number(h.rating_count || 0),
                    min_price_usd: minPrice,
                    room_offers: roomOffers,
                    services: Array.from(deptSet),
                    social_links_parsed: socialLinks
                };
            });

            if (!getQuery(req).fresh) {
                res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
            }
            return res.status(200).json(enriched);
        } catch (err) {
            console.error('Fetch ratings error:', err);
            return res.status(500).json({ error: 'Error al consultar directorio y valoraciones.' });
        }
    }

    if (req.method === 'POST') {
        try {
            const { hotelId, rating, comment, reviewerName } = req.body || {};
            if (!hotelId || !rating || rating < 1 || rating > 5) {
                return res.status(400).json({ error: 'Hotel y calificación válidos son requeridos.' });
            }

            const ratingId = 'rtg_' + Date.now();
            await db.execute({
                sql: 'INSERT INTO hotel_ratings (id, hotel_id, rating, comment, reviewer_name) VALUES (?, ?, ?, ?, ?)',
                args: [ratingId, hotelId, parseInt(rating), comment || '', reviewerName || 'Huésped Anónimo']
            });

            return res.status(201).json({ message: '¡Gracias por valorar nuestro hotel!' });
        } catch (err) {
            console.error('Add rating error:', err);
            return res.status(500).json({ error: 'Error al registrar valoración.' });
        }
    }

    return res.status(405).json({ error: 'Método no permitido' });
}
