// Cached BCV Exchange Rate Utility (Memory + DB Fallback + Timeout Guard)
let cachedRate = null;
let lastFetched = 0;
const MEMORY_TTL_MS = 600000; // 10 minutes
const API_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';

export async function getBcvRate(db = null, forceRefresh = false) {
    const now = Date.now();

    if (!forceRefresh && cachedRate && (now - lastFetched < MEMORY_TTL_MS)) {
        return cachedRate;
    }

    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const apiRes = await fetch(API_URL, { signal: controller.signal });
        clearTimeout(timer);

        if (apiRes.ok) {
            const data = await apiRes.json();
            const parsed = parseFloat(data.promedio);
            if (!isNaN(parsed) && parsed > 0) {
                cachedRate = {
                    promedio: parsed,
                    fechaActualizacion: data.fechaActualizacion || new Date().toISOString(),
                    fuente: 've.dolarapi.com/v1/dolares/oficial',
                    status: 'ONLINE'
                };
                lastFetched = now;

                // Persist asynchronously as resilient fallback in Turso (best-effort)
                if (db) {
                    db.execute({
                        sql: "INSERT INTO saas_settings (key, value) VALUES ('bcv_cached_rate', ?) ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP",
                        args: [JSON.stringify(cachedRate), JSON.stringify(cachedRate)]
                    }).catch(() => {});
                }
                return cachedRate;
            }
        }
    } catch (err) {
        console.warn('DolarAPI BCV fetch fallback triggered:', err.message);
    }

    // Try persisted DB cache if memory cache missed on cold start
    if (!cachedRate && db) {
        try {
            const dbRes = await db.execute({
                sql: "SELECT value FROM saas_settings WHERE key = 'bcv_cached_rate'",
                args: []
            });
            if (dbRes.rows.length > 0 && dbRes.rows[0].value) {
                const parsed = JSON.parse(dbRes.rows[0].value);
                if (parsed && parsed.promedio) {
                    cachedRate = {
                        ...parsed,
                        fuente: 'Respaldo Turso DB',
                        status: 'CACHED_DB'
                    };
                    lastFetched = now - (MEMORY_TTL_MS - 120000); // Retry live in 2 min
                    return cachedRate;
                }
            }
        } catch (dbErr) {
            console.warn('DB BCV cache read failed:', dbErr.message);
        }
    }

    return {
        promedio: cachedRate ? cachedRate.promedio : 40.0,
        fechaActualizacion: cachedRate ? cachedRate.fechaActualizacion : new Date().toISOString(),
        fuente: 'Caché local de respaldo',
        status: 'OFFLINE_FALLBACK'
    };
}
