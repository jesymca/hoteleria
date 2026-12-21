// Hash Routing Controller & Dynamic Branding Navbar
import { State } from './state.js';
import { ViewsHotel } from './views-hotel.js';
import { ViewsAdmin } from './views-admin.js';
import { GuestPortal } from './guest-portal.js';
import { LiveSync } from './live-sync.js';

const PUBLIC_LANDING_HASHES = new Set(['#inicio', '#destacados', '#busca-un-hotel', '#beneficios', '#login', '#registro']);

function getGuestTokenFromLocation() {
    const hash = window.location.hash || '';
    if (hash.startsWith('#estadia/')) {
        return decodeURIComponent(hash.slice('#estadia/'.length).split('?')[0]).trim();
    }
    if (!hash || hash === '#inicio') {
        const params = new URLSearchParams(window.location.search);
        return (params.get('estadia') || params.get('folio') || '').trim();
    }
    return '';
}

export const Router = {
    init() {
        window.addEventListener('hashchange', () => this.handleRoute());
        this.handleRoute();
    },

    updateRobotsMeta(isPublicView) {
        const meta = document.getElementById('metaRobots');
        if (meta) {
            meta.setAttribute('content', isPublicView ? 'index, follow' : 'noindex, nofollow');
        }
    },

    async handleRoute() {
        LiveSync.stop();

        const hash = window.location.hash || '#inicio';
        const guestToken = getGuestTokenFromLocation();
        const mainContainer = document.getElementById('mainContentContainer');
        const landingContainer = document.getElementById('landingContainer');
        const guestContainer = document.getElementById('guestPortalContainer');
        const navbarNav = document.getElementById('navbarNavContent');

        const isAuthenticated = State.isAuthenticated();
        const user = State.getUser();

        // Guest Digital Folio & Post-Checkout Rating Route (?estadia=TOKEN or #estadia/TOKEN)
        if (guestToken) {
            if (landingContainer) landingContainer.classList.add('d-none');
            if (mainContainer) mainContainer.classList.add('d-none');
            if (guestContainer) guestContainer.classList.remove('d-none');
            this.updateRobotsMeta(false);
            this.renderGuestNavbar(navbarNav);
            GuestPortal.render(guestContainer, guestToken);
            return;
        }

        if (guestContainer) {
            guestContainer.classList.add('d-none');
            guestContainer.innerHTML = '';
        }

        // Public Portal & Anchors
        const isPublicAnchor = PUBLIC_LANDING_HASHES.has(hash);
        if (!isAuthenticated || isPublicAnchor) {
            landingContainer.classList.remove('d-none');
            mainContainer.classList.add('d-none');
            this.updateRobotsMeta(true);
            this.renderNavbar(navbarNav, user);

            if (isPublicAnchor && hash !== '#inicio' && hash !== '#login' && hash !== '#registro') {
                const targetEl = document.getElementById(hash.substring(1));
                if (targetEl) {
                    setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
                }
            }
            window.dispatchEvent(new CustomEvent('hotel:landing-visible'));
            return;
        }

        // Authenticated User Dashboard
        landingContainer.classList.add('d-none');
        mainContainer.classList.remove('d-none');
        this.updateRobotsMeta(false);

        this.renderNavbar(navbarNav, user);

        // Route Switch
        switch (hash) {
            case '#habitaciones':
                ViewsHotel.renderRack(mainContainer);
                break;
            case '#limpieza':
                ViewsHotel.renderLimpieza(mainContainer);
                break;
            case '#reservas':
            case '#huespedes':
                ViewsHotel.renderReservas(mainContainer);
                break;
            case '#consumos':
                ViewsHotel.renderConsumos(mainContainer);
                break;
            case '#facturacion':
                ViewsHotel.renderFacturacion(mainContainer);
                break;
            case '#areas':
                ViewsHotel.renderAreas(mainContainer);
                break;
            case '#ajustes':
                ViewsHotel.renderAjustes(mainContainer);
                break;
            case '#pagos':
                if (user.role === 'HOTEL_ADMIN' || State.hasDepartmentPermission('ADMINISTRACION') || State.hasDepartmentPermission('SUBSCRIPCION')) {
                    ViewsHotel.renderPagos(mainContainer);
                } else {
                    mainContainer.innerHTML = `
                        <div class="alert alert-danger surface-card p-4 my-5 text-center">
                            <i class="bi bi-shield-lock-fill fs-1 d-block mb-2"></i>
                            <h3 class="h4 fw-bold">Acceso Restringido</h3>
                            <p class="mb-0">Esta sección es exclusiva para el Administrador del Hotel y Personal Administrativo autorizado.</p>
                        </div>
                    `;
                }
                break;

            // Specialized POS service routes
            case '#restaurante':
                ViewsHotel.renderServicioPOS(mainContainer, 'RESTAURANT', 'Restaurante & Comedor', 'Menú de platos y gastronomía', 'bi-cup-hot');
                break;
            case '#bar':
                ViewsHotel.renderServicioPOS(mainContainer, 'BAR', 'Bar & Coctelería', 'Bebidas, cócteles y licores', 'bi-cup-straw');
                break;
            case '#spa':
                ViewsHotel.renderServicioPOS(mainContainer, 'SPA', 'Spa & Masajes', 'Tratamientos corporales y relajación', 'bi-flower1');
                break;
            case '#peluqueria':
                ViewsHotel.renderServicioPOS(mainContainer, 'PELUQUERIA', 'Peluquería & Barbería', 'Cortes, peinados y estética capilar', 'bi-scissors');
                break;
            case '#galeria':
                ViewsHotel.renderServicioPOS(mainContainer, 'GALERIA', 'Galería & Arte', 'Souvenirs, artesanías y cuadros', 'bi-palette');
                break;
            case '#guia-turistica':
                ViewsHotel.renderServicioPOS(mainContainer, 'GUIA_TURISTICA', 'Guía Turística & Tours', 'Excursiones y paseos guiados', 'bi-compass');
                break;
            case '#taxis':
                ViewsHotel.renderServicioPOS(mainContainer, 'TAXIS', 'Servicio de Taxis & Traslados', 'Traslados aeropuerto y ciudad', 'bi-car-front-fill');
                break;
            case '#lanchas':
                ViewsHotel.renderServicioPOS(mainContainer, 'LANCHAS', 'Paseos en Lancha & Botes', 'Viajes a cayos y paseos marinos', 'bi-tsunami');
                break;
            case '#tintoreria':
                ViewsHotel.renderServicioPOS(mainContainer, 'TINTORERIA', 'Tintorería & Lavandería', 'Lavado, planchado y tintorería', 'bi-box-seam');
                break;
            case '#zapateria':
                ViewsHotel.renderServicioPOS(mainContainer, 'ZAPATERIA', 'Zapatería & Calzado', 'Reparaciones y pulido de calzado', 'bi-tag');
                break;
            case '#manicurista':
                ViewsHotel.renderServicioPOS(mainContainer, 'MANICURISTA', 'Servicio de Manicurista', 'Cuidado y diseño de uñas de manos', 'bi-hand-index-thumb');
                break;
            case '#pedicurista':
                ViewsHotel.renderServicioPOS(mainContainer, 'PEDICURISTA', 'Servicio de Pedicurista', 'Cuidado y estética de pies', 'bi-person-walking');
                break;
            case '#tecnologia':
                ViewsHotel.renderServicioPOS(mainContainer, 'TECNOLOGIA', 'Servicios de Tecnología & WiFi', 'Impresiones, soporte y conectividad', 'bi-laptop');
                break;
            case '#alquiler-espacios':
                ViewsHotel.renderServicioPOS(mainContainer, 'ALQUILER_ESPACIOS', 'Alquiler de Espacios del Hotel', 'Salones de eventos, terrazas y caney', 'bi-building');
                break;
            case '#alquiler-equipos':
                ViewsHotel.renderServicioPOS(mainContainer, 'ALQUILER_EQUIPOS', 'Alquiler de Equipos Tecnológicos', 'Proyectores, sonido y pantallas', 'bi-speaker');
                break;
            case '#gimnasio':
                ViewsHotel.renderServicioPOS(mainContainer, 'GIMNASIO', 'Gimnasio & Fitness Center', 'Equipos, entrenadores y clases guiadas', 'bi-heart-pulse');
                break;
            case '#padel':
                ViewsHotel.renderServicioPOS(mainContainer, 'PADEL', 'Canchas de Pádel', 'Reservas de canchas, raquetas y pelotas', 'bi-circle');
                break;
            case '#guarderia':
                ViewsHotel.renderServicioPOS(mainContainer, 'GUARDERIA', 'Guardería & Kids Club', 'Cuidado infantil, recreadores y talleres', 'bi-emoji-smile');
                break;
            case '#cine':
                ViewsHotel.renderServicioPOS(mainContainer, 'CINE', 'Cine & Sala de Proyecciones', 'Películas, cotufas y funciones privadas', 'bi-film');
                break;
            case '#piscina':
                ViewsHotel.renderServicioPOS(mainContainer, 'PISCINA', 'Piscina & Daypass', 'Pasadías, camas balinesas e inflables', 'bi-water');
                break;
            case '#playa':
                ViewsHotel.renderServicioPOS(mainContainer, 'PLAYA', 'Playa & Club de Playa', 'Toldos, sillas reclinables y servicio playero', 'bi-sun');
                break;
            case '#golf':
                ViewsHotel.renderServicioPOS(mainContainer, 'GOLF', 'Campo de Golf & Minigolf', 'Green fee, carritos y palos de golf', 'bi-flag');
                break;
            case '#lenceria':
                ViewsHotel.renderServicioPOS(mainContainer, 'LENCERIA', 'Lencería & Toallas Adicionales', 'Toallas playeras, almohadones y mantas', 'bi-shield-check');
                break;
            case '#tenis':
                ViewsHotel.renderServicioPOS(mainContainer, 'TENIS', 'Canchas de Tenis', 'Alquiler de canchas, raquetas y clases', 'bi-dribbble');
                break;
            case '#surf':
                ViewsHotel.renderServicioPOS(mainContainer, 'SURF', 'Surf & Deportes Acuáticos', 'Tablas de surf, paddleboard y clases', 'bi-tsunami');
                break;
            case '#caballos':
                ViewsHotel.renderServicioPOS(mainContainer, 'CABALLOS', 'Paseos a Caballo', 'Rutas guiadas por playa y montaña', 'bi-signpost-split');
                break;
            case '#cuatrimotos':
                ViewsHotel.renderServicioPOS(mainContainer, 'CUATRIMOTOS', 'Cuatrimotos & ATVs 4x4', 'Tours rústicos y buggies playeros', 'bi-truck');
                break;
            case '#heladeria':
                ViewsHotel.renderServicioPOS(mainContainer, 'HELADERIA', 'Heladería & Postres Artesanales', 'Helados, merengadas y dulces criollos', 'bi-cup-hot');
                break;
            case '#bodegon':
                ViewsHotel.renderServicioPOS(mainContainer, 'BODEGON', 'Bodegón & Licorería VIP', 'Licores finos, vinos y snacks gourmet', 'bi-shop-window');
                break;
            case '#tienda':
                ViewsHotel.renderServicioPOS(mainContainer, 'TIENDA', 'Tienda de Conveniencia & Souvenirs', 'Artículos playeros, ropa y artesanías', 'bi-bag-check');
                break;
            case '#buceo':
                ViewsHotel.renderServicioPOS(mainContainer, 'BUCEO', 'Snorkeling & Buceo PADI', 'Inmersiones marinas, visor y tanques', 'bi-eye');
                break;
            case '#parapente':
                ViewsHotel.renderServicioPOS(mainContainer, 'PARAPENTE', 'Parapente & Aventura Extrema', 'Vuelos tándem y tirolesa extrema', 'bi-wind');
                break;
            case '#pesca':
                ViewsHotel.renderServicioPOS(mainContainer, 'PESCA', 'Pesca Deportiva & Marina', 'Chárter de pesca en alta mar y cañas', 'bi-anchor');
                break;
            case '#vehiculos':
                ViewsHotel.renderServicioPOS(mainContainer, 'VEHICULOS', 'Alquiler de Vehículos 4x4', 'Vehículos rústicos y carritos de golf', 'bi-ev-front');
                break;
            case '#eventos':
                ViewsHotel.renderServicioPOS(mainContainer, 'EVENTOS', 'Salón de Eventos & Bodas', 'Montajes, banquetes y festejos', 'bi-calendar2-heart');
                break;

            // SuperAdmin Routes
            case '#admin-ventas':
                ViewsAdmin.renderVentas(mainContainer);
                break;
            case '#admin-pagos':
                ViewsAdmin.renderPagos(mainContainer);
                break;
            case '#admin-comercios':
                ViewsAdmin.renderComercios(mainContainer);
                break;
            case '#admin-bancos':
                ViewsAdmin.renderBancos(mainContainer);
                break;
            case '#admin-metodos':
                ViewsAdmin.renderMetodos(mainContainer);
                break;
            case '#admin-conectividad':
                ViewsAdmin.renderConectividad(mainContainer);
                break;

            default:
                if (State.isSuperAdmin()) {
                    ViewsAdmin.renderComercios(mainContainer);
                } else if (State.isStaff()) {
                    ViewsHotel.renderLimpieza(mainContainer);
                } else {
                    ViewsHotel.renderRack(mainContainer);
                }
                break;
        }
    },

    renderGuestNavbar(navContainer) {
        const brandLogo = document.getElementById('navBrandLogo');
        const brandText = document.getElementById('navBrandText');
        if (brandLogo) brandLogo.src = '/img/logo.svg';
        if (brandText) brandText.textContent = 'Hotelería Venezuela · Cuenta Digital';

        const bcvData = State.getBcvRate();
        const bcvRate = Number(bcvData?.promedio || 40.0).toFixed(2);
        navContainer.innerHTML = `
            <div class="d-flex align-items-center gap-2 ms-auto flex-wrap">
                <button type="button" class="bcv-ticker" id="bcvTickerBadge" title="Clic para actualizar tasa oficial BCV manualmente">
                    <i class="bi bi-currency-dollar" aria-hidden="true"></i><span>BCV: Bs. ${bcvRate}</span><i class="bi bi-arrow-clockwise opacity-75" style="font-size: 0.7rem;" aria-hidden="true"></i>
                </button>
                <a href="/#busca-un-hotel" class="btn btn-sm btn-outline-primary fw-semibold">
                    <i class="bi bi-search-heart me-1" aria-hidden="true"></i>Busca un Hotel
                </a>
            </div>
        `;
    },

    renderNavbar(navContainer, user) {
        const brandLogo = document.getElementById('navBrandLogo');
        const brandText = document.getElementById('navBrandText');
        const hotel = State.getHotel();
        const hash = window.location.hash || '#inicio';
        const inLanding = !user || PUBLIC_LANDING_HASHES.has(hash);

        if (user && hotel && (user.role === 'HOTEL_ADMIN' || user.role === 'HOTEL_STAFF') && !inLanding) {
            if (brandLogo) brandLogo.src = hotel.logo_url || '/img/logo.svg';
            if (brandText) brandText.textContent = hotel.name || 'Mi Hotel';
        } else if (user && user.role === 'SUPERADMIN' && !inLanding) {
            if (brandLogo) brandLogo.src = '/img/logo.svg';
            if (brandText) brandText.textContent = 'SuperAdmin SaaS';
        } else {
            if (brandLogo) brandLogo.src = '/img/logo.svg';
            if (brandText) brandText.textContent = 'Hotelería Venezuela';
        }

        const bcvData = State.getBcvRate();
        const bcvTickerHtml = bcvData && bcvData.promedio
            ? `<i class="bi bi-currency-dollar" aria-hidden="true"></i><span>BCV: Bs. ${Number(bcvData.promedio).toFixed(2)}</span><i class="bi bi-arrow-clockwise opacity-75" style="font-size: 0.7rem;" aria-hidden="true"></i>`
            : `<i class="bi bi-currency-dollar" aria-hidden="true"></i><span>BCV: Bs. 40.00</span><i class="bi bi-arrow-clockwise opacity-75" style="font-size: 0.7rem;" aria-hidden="true"></i>`;

        if (!user || inLanding) {
            navContainer.innerHTML = `
                <ul class="navbar-nav me-auto mb-2 mb-lg-0 align-items-lg-center gap-1">
                    <li class="nav-item"><a class="nav-link" href="#destacados"><i class="bi bi-award me-1" aria-hidden="true"></i>Destacados</a></li>
                    <li class="nav-item"><a class="nav-link text-primary" href="#busca-un-hotel"><i class="bi bi-search-heart me-1" aria-hidden="true"></i>Busca un Hotel</a></li>
                    <li class="nav-item"><a class="nav-link" href="#beneficios"><i class="bi bi-layers me-1" aria-hidden="true"></i>Plataforma SaaS</a></li>
                </ul>
                <div class="d-flex align-items-center gap-2 flex-wrap">
                    <button type="button" class="bcv-ticker" id="bcvTickerBadge" title="Clic para actualizar tasa oficial BCV manualmente">${bcvTickerHtml}</button>
                    ${!user ? `
                        <button type="button" class="btn btn-sm btn-outline-primary fw-semibold" id="btnNavLogin"><i class="bi bi-box-arrow-in-right me-1" aria-hidden="true"></i>Iniciar Sesión</button>
                        <button type="button" class="btn btn-sm btn-accent fw-semibold" id="btnNavRegister"><i class="bi bi-person-plus me-1" aria-hidden="true"></i>Registrar Mi Hotel</button>
                    ` : `
                        <a href="${user.role === 'SUPERADMIN' ? '#admin-comercios' : user.role === 'HOTEL_STAFF' ? '#limpieza' : '#habitaciones'}" class="btn btn-sm btn-primary fw-semibold">
                            <i class="bi bi-speedometer2 me-1" aria-hidden="true"></i>Ir a Mi Panel
                        </a>
                    `}
                </div>
            `;
            return;
        }

        const isSuperAdmin = user.role === 'SUPERADMIN';
        const isRecepcion = State.isRecepcionOnly();

        let menuHtml = `<ul class="navbar-nav me-auto mb-2 mb-lg-0 align-items-center gap-1">`;

        if (isSuperAdmin) {
            menuHtml += `
                <li class="nav-item"><a class="nav-link" href="#admin-comercios"><i class="bi bi-buildings me-1"></i>Comercios</a></li>
                <li class="nav-item"><a class="nav-link" href="#admin-pagos"><i class="bi bi-shield-check me-1"></i>Pagos</a></li>
                <li class="nav-item"><a class="nav-link" href="#admin-ventas"><i class="bi bi-currency-dollar me-1"></i>Tarifas</a></li>
                <li class="nav-item"><a class="nav-link" href="#admin-bancos"><i class="bi bi-bank me-1"></i>Bancos</a></li>
                <li class="nav-item"><a class="nav-link" href="#admin-metodos"><i class="bi bi-wallet2 me-1"></i>Métodos</a></li>
                <li class="nav-item"><a class="nav-link" href="#admin-conectividad"><i class="bi bi-activity me-1"></i>Salud API</a></li>
            `;
        } else if (isRecepcion) {
            menuHtml += `
                <li class="nav-item"><a class="nav-link fw-bold text-primary" href="#habitaciones"><i class="bi bi-grid-3x3-gap-fill me-1"></i>Rack Habitaciones</a></li>
                <li class="nav-item"><a class="nav-link" href="#limpieza"><i class="bi bi-stars me-1"></i>Mucamas</a></li>
                <li class="nav-item"><a class="nav-link fw-bold" href="#facturacion"><i class="bi bi-file-earmark-pdf-fill me-1"></i>Facturación</a></li>
            `;
        } else {
            menuHtml += `
                <li class="nav-item"><a class="nav-link" href="#habitaciones"><i class="bi bi-grid-3x3-gap me-1"></i>Rack</a></li>
                <li class="nav-item"><a class="nav-link" href="#limpieza"><i class="bi bi-stars me-1"></i>Mucamas</a></li>
                <li class="nav-item"><a class="nav-link" href="#reservas"><i class="bi bi-calendar-check me-1"></i>Reservas</a></li>

                <li class="nav-item dropdown">
                    <a class="nav-link dropdown-toggle text-primary fw-semibold" href="#" data-bs-toggle="dropdown">
                        <i class="bi bi-shop me-1"></i>Servicios POS (35)
                    </a>
                    <ul class="dropdown-menu shadow-lg border-0 rounded-3 custom-scroll" style="max-height: 440px; min-width: 320px; overflow-y: auto;">
                        <li><h6 class="dropdown-header text-uppercase text-primary fw-bold"><i class="bi bi-cup-straw me-1"></i>Gastronomía &amp; Entretenimiento</h6></li>
                        <li><a class="dropdown-item py-2" href="#restaurante"><i class="bi bi-cup-hot me-2 text-primary"></i>Restaurante &amp; Comedor</a></li>
                        <li><a class="dropdown-item py-2" href="#bar"><i class="bi bi-cup-straw me-2 text-primary"></i>Bar &amp; Coctelería</a></li>
                        <li><a class="dropdown-item py-2" href="#heladeria"><i class="bi bi-snow2 me-2 text-primary"></i>Heladería &amp; Postres</a></li>
                        <li><a class="dropdown-item py-2" href="#bodegon"><i class="bi bi-shop-window me-2 text-primary"></i>Bodegón &amp; Licorería VIP</a></li>
                        <li><a class="dropdown-item py-2" href="#cine"><i class="bi bi-film me-2 text-primary"></i>Cine &amp; Sala Proyecciones</a></li>

                        <li><hr class="dropdown-divider"></li>
                        <li><h6 class="dropdown-header text-uppercase text-primary fw-bold"><i class="bi bi-sun me-1"></i>Deportes, Playa &amp; Aventura</h6></li>
                        <li><a class="dropdown-item py-2" href="#piscina"><i class="bi bi-water me-2 text-primary"></i>Piscina &amp; Daypass</a></li>
                        <li><a class="dropdown-item py-2" href="#playa"><i class="bi bi-sun me-2 text-primary"></i>Playa &amp; Club de Playa</a></li>
                        <li><a class="dropdown-item py-2" href="#surf"><i class="bi bi-tsunami me-2 text-primary"></i>Surf &amp; Deportes Acuáticos</a></li>
                        <li><a class="dropdown-item py-2" href="#padel"><i class="bi bi-circle me-2 text-primary"></i>Canchas de Pádel</a></li>
                        <li><a class="dropdown-item py-2" href="#tenis"><i class="bi bi-dribbble me-2 text-primary"></i>Canchas de Tenis</a></li>
                        <li><a class="dropdown-item py-2" href="#golf"><i class="bi bi-flag me-2 text-primary"></i>Campo de Golf &amp; Minigolf</a></li>
                        <li><a class="dropdown-item py-2" href="#gimnasio"><i class="bi bi-heart-pulse me-2 text-primary"></i>Gimnasio &amp; Fitness</a></li>
                        <li><a class="dropdown-item py-2" href="#caballos"><i class="bi bi-signpost-split me-2 text-primary"></i>Paseos a Caballo</a></li>
                        <li><a class="dropdown-item py-2" href="#cuatrimotos"><i class="bi bi-truck me-2 text-primary"></i>Cuatrimotos &amp; ATVs 4x4</a></li>
                        <li><a class="dropdown-item py-2" href="#buceo"><i class="bi bi-eye me-2 text-primary"></i>Snorkeling &amp; Buceo PADI</a></li>
                        <li><a class="dropdown-item py-2" href="#parapente"><i class="bi bi-wind me-2 text-primary"></i>Parapente &amp; Aventura</a></li>
                        <li><a class="dropdown-item py-2" href="#pesca"><i class="bi bi-anchor me-2 text-primary"></i>Pesca Deportiva &amp; Marina</a></li>

                        <li><hr class="dropdown-divider"></li>
                        <li><h6 class="dropdown-header text-uppercase text-primary fw-bold"><i class="bi bi-flower1 me-1"></i>Bienestar &amp; Cuidado Infantil</h6></li>
                        <li><a class="dropdown-item py-2" href="#spa"><i class="bi bi-flower1 me-2 text-primary"></i>Spa &amp; Masajes</a></li>
                        <li><a class="dropdown-item py-2" href="#peluqueria"><i class="bi bi-scissors me-2 text-primary"></i>Peluquería &amp; Barbería</a></li>
                        <li><a class="dropdown-item py-2" href="#manicurista"><i class="bi bi-hand-index-thumb me-2 text-primary"></i>Manicurista</a></li>
                        <li><a class="dropdown-item py-2" href="#pedicurista"><i class="bi bi-person-walking me-2 text-primary"></i>Pedicurista</a></li>
                        <li><a class="dropdown-item py-2" href="#guarderia"><i class="bi bi-emoji-smile me-2 text-primary"></i>Guardería &amp; Kids Club</a></li>

                        <li><hr class="dropdown-divider"></li>
                        <li><h6 class="dropdown-header text-uppercase text-primary fw-bold"><i class="bi bi-car-front-fill me-1"></i>Tours, Tienda &amp; Movilidad</h6></li>
                        <li><a class="dropdown-item py-2" href="#guia-turistica"><i class="bi bi-compass me-2 text-primary"></i>Guía Turística &amp; Tours</a></li>
                        <li><a class="dropdown-item py-2" href="#taxis"><i class="bi bi-car-front-fill me-2 text-primary"></i>Servicio de Taxis</a></li>
                        <li><a class="dropdown-item py-2" href="#lanchas"><i class="bi bi-tsunami me-2 text-primary"></i>Paseos en Lancha</a></li>
                        <li><a class="dropdown-item py-2" href="#vehiculos"><i class="bi bi-ev-front me-2 text-primary"></i>Alquiler Vehículos 4x4</a></li>
                        <li><a class="dropdown-item py-2" href="#tienda"><i class="bi bi-bag-check me-2 text-primary"></i>Tienda &amp; Souvenirs</a></li>
                        <li><a class="dropdown-item py-2" href="#galeria"><i class="bi bi-palette me-2 text-primary"></i>Galería &amp; Arte</a></li>

                        <li><hr class="dropdown-divider"></li>
                        <li><h6 class="dropdown-header text-uppercase text-primary fw-bold"><i class="bi bi-building me-1"></i>Servicios Generales &amp; Eventos</h6></li>
                        <li><a class="dropdown-item py-2" href="#tintoreria"><i class="bi bi-box-seam me-2 text-primary"></i>Tintorería &amp; Lavandería</a></li>
                        <li><a class="dropdown-item py-2" href="#zapateria"><i class="bi bi-tag me-2 text-primary"></i>Zapatería &amp; Calzado</a></li>
                        <li><a class="dropdown-item py-2" href="#lenceria"><i class="bi bi-shield-check me-2 text-primary"></i>Lencería &amp; Toallas Extra</a></li>
                        <li><a class="dropdown-item py-2" href="#tecnologia"><i class="bi bi-laptop me-2 text-primary"></i>Tecnología &amp; WiFi</a></li>
                        <li><a class="dropdown-item py-2" href="#alquiler-espacios"><i class="bi bi-building me-2 text-primary"></i>Alquiler de Espacios</a></li>
                        <li><a class="dropdown-item py-2" href="#alquiler-equipos"><i class="bi bi-speaker me-2 text-primary"></i>Alquiler de Equipos</a></li>
                        <li><a class="dropdown-item py-2" href="#eventos"><i class="bi bi-calendar2-heart me-2 text-primary"></i>Salón de Eventos &amp; Bodas</a></li>
                    </ul>
                </li>

                <li class="nav-item"><a class="nav-link" href="#consumos"><i class="bi bi-receipt me-1"></i>Consumos</a></li>
                <li class="nav-item"><a class="nav-link" href="#facturacion"><i class="bi bi-file-earmark-pdf me-1"></i>Facturas</a></li>
                <li class="nav-item"><a class="nav-link" href="#areas"><i class="bi bi-building-gear me-1"></i>Áreas &amp; Staff</a></li>
            `;
        }

        menuHtml += `</ul>`;

        menuHtml += `
            <div class="d-flex align-items-center gap-2 mt-2 mt-lg-0">
                <button type="button" class="bcv-ticker" id="bcvTickerBadge" title="Clic para actualizar tasa oficial BCV manualmente">${bcvTickerHtml}</button>
                <div class="dropdown">
                    <button class="btn btn-sm btn-outline-secondary user-dropdown-btn dropdown-toggle d-flex align-items-center gap-1" type="button" data-bs-toggle="dropdown">
                        <i class="bi bi-person-circle"></i>
                        <span class="text-truncate" style="max-width: 110px;">${user.name}</span>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end shadow border-0 mt-2">
                        <li><span class="dropdown-item-text text-muted small">${user.email}</span></li>
                        <li><span class="dropdown-item-text text-muted small fw-bold">Rol: ${user.role} (${isRecepcion ? 'Modo Recepción' : 'Modo Admin'})</span></li>
                        <li><hr class="dropdown-divider"></li>
                        <li><a class="dropdown-item" href="#busca-un-hotel"><i class="bi bi-compass me-2 text-primary"></i>Ver Portal Público</a></li>
                        ${!isSuperAdmin ? `
                            <li><button class="dropdown-item" id="btnToggleRecepcionMode"><i class="bi bi-display me-2 text-primary"></i>Vista ${isRecepcion ? 'Administración' : 'Recepción Only'}</button></li>
                            <li><a class="dropdown-item" href="#ajustes"><i class="bi bi-gear me-2 text-primary"></i>Perfil y Oferta del Hotel</a></li>
                            <li><a class="dropdown-item" href="#pagos"><i class="bi bi-credit-card me-2 text-success"></i>Suscripción / Membresía</a></li>
                            <li><hr class="dropdown-divider"></li>
                        ` : ''}
                        <li><button class="dropdown-item text-danger" id="btnLogout"><i class="bi bi-box-arrow-right me-2"></i>Cerrar Sesión</button></li>
                    </ul>
                </div>
            </div>
        `;

        navContainer.innerHTML = menuHtml;

        const btnToggleRec = document.getElementById('btnToggleRecepcionMode');
        if (btnToggleRec) {
            btnToggleRec.onclick = () => {
                State.toggleRecepcionMode();
                this.handleRoute();
            };
        }

        const btnLogout = document.getElementById('btnLogout');
        if (btnLogout) {
            btnLogout.onclick = () => {
                State.clearSession();
                State.toggleDarkMode(false);
                window.location.hash = '#inicio';
                this.handleRoute();
            };
        }
    }
};
