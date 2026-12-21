// Real-Time Adaptive Synchronization Engine (BroadcastChannel + Visibility-Aware Incremental Polling)
import { API } from './api.js';

const CHANNEL_NAME = 'hoteleria_live_sync';
let activeTimer = null;
let activeViewToken = 0;
let activeBroadcastChannel = null;
let lastFingerprint = null;
let pendingRefresh = false;

function cleanupListeners() {
    if (activeTimer) {
        clearInterval(activeTimer);
        activeTimer = null;
    }
    if (activeBroadcastChannel) {
        try { activeBroadcastChannel.close(); } catch {}
        activeBroadcastChannel = null;
    }
    pendingRefresh = false;
}

let visibilityBound = false;
let currentCheckFn = null;

function ensureGlobalWakeListeners() {
    if (visibilityBound || typeof window === 'undefined') return;
    visibilityBound = true;

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && typeof currentCheckFn === 'function') {
            currentCheckFn(false);
        }
    });

    window.addEventListener('focus', () => {
        if (!document.hidden && typeof currentCheckFn === 'function') {
            currentCheckFn(false);
        }
    });

    document.addEventListener('hidden.bs.modal', () => {
        if (pendingRefresh && typeof currentCheckFn === 'function') {
            pendingRefresh = false;
            currentCheckFn(true);
        }
    });

    window.addEventListener('storage', (e) => {
        if (e.key === 'hoteleria_sync_ping' && typeof currentCheckFn === 'function') {
            currentCheckFn(true);
        }
    });
}

export const LiveSync = {
    stop() {
        activeViewToken++;
        lastFingerprint = null;
        currentCheckFn = null;
        cleanupListeners();
    },

    emit(eventType = 'mutation', detail = {}) {
        const payload = { type: eventType, detail, ts: Date.now() };
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                const ch = new BroadcastChannel(CHANNEL_NAME);
                ch.postMessage(payload);
                ch.close();
            }
        } catch {}
        try {
            localStorage.setItem('hoteleria_sync_ping', JSON.stringify(payload));
        } catch {}
    },

    /**
     * Watches /api/ops/sync (for authenticated hotel staff/admin views) and fires onUpdate()
     * only when data actually changes on the server or across tabs.
     */
    watchAdmin({ viewKey, onUpdate, intervalMs = 8000 }) {
        this.stop();
        const token = ++activeViewToken;
        ensureGlobalWakeListeners();

        const runCheck = async (forceRefresh = false) => {
            if (token !== activeViewToken) return;
            if (document.hidden) return;
            if (document.querySelector('.modal.show')) {
                if (forceRefresh) pendingRefresh = true;
                return;
            }
            try {
                const syncData = await API.get('/ops/sync');
                if (token !== activeViewToken) return;

                const changed = lastFingerprint !== null && syncData.fingerprint !== lastFingerprint;
                lastFingerprint = syncData.fingerprint;

                if (changed || forceRefresh) {
                    onUpdate(syncData);
                }
            } catch {
                // Silent resilience on transient offline intervals
            }
        };

        currentCheckFn = runCheck;

        // Establish baseline fingerprint immediately
        runCheck(false);

        if (typeof BroadcastChannel !== 'undefined') {
            try {
                activeBroadcastChannel = new BroadcastChannel(CHANNEL_NAME);
                activeBroadcastChannel.onmessage = () => runCheck(true);
            } catch {}
        }

        activeTimer = setInterval(() => runCheck(false), intervalMs);
    },

    /**
     * Watches public guest folio endpoint GET /api/folio?token=...&onlyVersion=1
     */
    watchGuestFolio({ guestToken, initialVersion, onUpdate, intervalMs = 8000 }) {
        this.stop();
        const token = ++activeViewToken;
        let currentVersion = initialVersion;
        ensureGlobalWakeListeners();

        const runCheck = async (force = false) => {
            if (token !== activeViewToken) return;
            if (document.hidden && !force) return;
            try {
                const res = await fetch(`/api/folio?token=${encodeURIComponent(guestToken)}&onlyVersion=1`, {
                    cache: 'no-store'
                });
                if (!res.ok) return;
                const data = await res.json();
                if (token !== activeViewToken) return;

                if (force || (data.version && data.version !== currentVersion)) {
                    currentVersion = data.version;
                    await onUpdate(data.version);
                }
            } catch {
                // Silent network resilience
            }
        };

        currentCheckFn = runCheck;

        if (typeof BroadcastChannel !== 'undefined') {
            try {
                activeBroadcastChannel = new BroadcastChannel(CHANNEL_NAME);
                activeBroadcastChannel.onmessage = () => runCheck(true);
            } catch {}
        }

        activeTimer = setInterval(() => runCheck(false), intervalMs);
    }
};
