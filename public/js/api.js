// API Client Wrapper - Request Deduplication & Automatic Cache Invalidation
import { State } from './state.js';

const inFlightGets = new Map();

export const API = {
    async request(endpoint, options = {}) {
        const method = (options.method || 'GET').toUpperCase();
        const normalizedEndpoint = endpoint.replace(/^\//, '');
        const url = `/api/${normalizedEndpoint}`;

        // Deduplicate concurrent identical GET requests
        if (method === 'GET' && inFlightGets.has(url)) {
            return inFlightGets.get(url);
        }

        const headers = {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        };

        const token = State.getToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const config = {
            ...options,
            method,
            headers
        };

        if (options.body && typeof options.body === 'object') {
            config.body = JSON.stringify(options.body);
        }

        const execPromise = (async () => {
            try {
                const response = await fetch(url, config);
                const data = await response.json().catch(() => ({}));

                if (!response.ok) {
                    if (response.status === 401 && !url.includes('/auth/login')) {
                        State.clearSession();
                        window.location.hash = '#login';
                        throw new Error('Sesión expirada. Por favor inicie sesión nuevamente.');
                    }
                    throw new Error(data.error || `Error ${response.status}: Ocurrió un fallo en la solicitud.`);
                }

                // Any mutation invalidates optimistic bootstrap snapshot and broadcasts live sync
                if (method !== 'GET') {
                    State.invalidateCache();
                    const pingPayload = { endpoint, method, ts: Date.now() };
                    try {
                        if (typeof BroadcastChannel !== 'undefined') {
                            const ch = new BroadcastChannel('hoteleria_live_sync');
                            ch.postMessage(pingPayload);
                            ch.close();
                        }
                    } catch {}
                    try {
                        localStorage.setItem('hoteleria_sync_ping', JSON.stringify(pingPayload));
                    } catch {}
                }

                return data;
            } catch (error) {
                console.error(`API Error [${endpoint}]:`, error);
                throw error;
            } finally {
                if (method === 'GET') {
                    inFlightGets.delete(url);
                }
            }
        })();

        if (method === 'GET') {
            inFlightGets.set(url, execPromise);
        }

        return execPromise;
    },

    get(endpoint) {
        return this.request(endpoint, { method: 'GET' });
    },

    post(endpoint, body) {
        return this.request(endpoint, { method: 'POST', body });
    },

    put(endpoint, body) {
        return this.request(endpoint, { method: 'PUT', body });
    },

    delete(endpoint) {
        return this.request(endpoint, { method: 'DELETE' });
    }
};
