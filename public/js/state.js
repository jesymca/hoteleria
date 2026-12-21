// State Management Module for SPA (with Bootstrap & Short-TTL In-Memory Cache)
let memoryBootstrap = null;
let memoryBootstrapTime = 0;

export const State = {
    tokenKey: 'saas_hotel_jwt',
    userKey: 'saas_hotel_user',
    hotelKey: 'saas_hotel_data',
    bcvKey: 'saas_bcv_rate',

    getToken() {
        return localStorage.getItem(this.tokenKey);
    },

    getUser() {
        const u = localStorage.getItem(this.userKey);
        return u ? JSON.parse(u) : null;
    },

    getHotel() {
        const h = localStorage.getItem(this.hotelKey);
        return h ? JSON.parse(h) : null;
    },

    getBcvRate() {
        const b = localStorage.getItem(this.bcvKey);
        return b ? JSON.parse(b) : { promedio: 40.0, fechaActualizacion: null, _fetchedAt: 0 };
    },

    isBcvStale(maxAgeMs = 600000) {
        const b = this.getBcvRate();
        if (!b || !b._fetchedAt) return true;
        return (Date.now() - Number(b._fetchedAt)) > maxAgeMs;
    },

    setSession(token, user, hotel, bootstrap = null) {
        localStorage.setItem(this.tokenKey, token);
        localStorage.setItem(this.userKey, JSON.stringify(user));
        if (hotel) {
            localStorage.setItem(this.hotelKey, JSON.stringify(hotel));
        } else {
            localStorage.removeItem(this.hotelKey);
        }
        if (bootstrap) {
            this.setBootstrap(bootstrap);
        }
    },

    setBootstrap(data) {
        memoryBootstrap = data;
        memoryBootstrapTime = Date.now();
        if (data && data.bcvRate) {
            this.setBcvRate(data.bcvRate);
        }
    },

    getBootstrap(maxAgeMs = 25000) {
        if (!memoryBootstrap) return null;
        if (Date.now() - memoryBootstrapTime > maxAgeMs) {
            memoryBootstrap = null;
            return null;
        }
        return memoryBootstrap;
    },

    invalidateCache() {
        memoryBootstrap = null;
        memoryBootstrapTime = 0;
    },

    setHotel(hotel) {
        if (hotel) {
            localStorage.setItem(this.hotelKey, JSON.stringify(hotel));
        }
    },

    setBcvRate(rateData) {
        localStorage.setItem(this.bcvKey, JSON.stringify({
            ...rateData,
            _fetchedAt: Date.now()
        }));
    },

    clearSession() {
        localStorage.removeItem(this.tokenKey);
        localStorage.removeItem(this.userKey);
        localStorage.removeItem(this.hotelKey);
        this.invalidateCache();
    },

    isAuthenticated() {
        return !!this.getToken();
    },

    isSuperAdmin() {
        const u = this.getUser();
        return u && u.role === 'SUPERADMIN';
    },

    isHotelAdmin() {
        const u = this.getUser();
        return u && u.role === 'HOTEL_ADMIN';
    },

    isStaff() {
        const u = this.getUser();
        return u && u.role === 'HOTEL_STAFF';
    },

    isRecepcionOnly() {
        const u = this.getUser();
        if (!u) return false;
        if (u.role === 'HOTEL_STAFF') return true;
        return localStorage.getItem('saas_recepcion_mode') === 'true';
    },

    hasDepartmentPermission(deptType) {
        const u = this.getUser();
        if (!u) return false;
        if (u.role === 'SUPERADMIN' || u.role === 'HOTEL_ADMIN') return true;
        return Array.isArray(u.permissions) && u.permissions.includes(deptType);
    },

    toggleRecepcionMode() {
        const current = localStorage.getItem('saas_recepcion_mode') === 'true';
        localStorage.setItem('saas_recepcion_mode', (!current).toString());
        return !current;
    },

    toggleDarkMode(isDark) {
        if (isDark) {
            document.documentElement.setAttribute('data-theme', 'dark');
            document.body.setAttribute('data-theme', 'dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
            document.body.removeAttribute('data-theme');
            localStorage.setItem('theme', 'light');
        }
    },

    initTheme() {
        const saved = localStorage.getItem('theme');
        if (saved === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            document.body.setAttribute('data-theme', 'dark');
        }
    }
};
