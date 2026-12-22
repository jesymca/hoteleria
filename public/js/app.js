// App Main Entrypoint (Zero Reload Auth, Cached BCV, Featured Carousel & Live Directory Search)
import { State } from './state.js';
import { API } from './api.js';
import { Router } from './router.js';
import { UI } from './ui.js';

let directoryHotels = [];
let directoryLoaded = false;
let selectedServiceFilter = '';

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatStarIcons(avgRating) {
    const rounded = Math.round(Number(avgRating || 5));
    let html = '';
    for (let i = 1; i <= 5; i++) {
        html += `<i class="bi ${i <= rounded ? 'bi-star-fill text-warning' : 'bi-star text-muted opacity-50'}" aria-hidden="true"></i>`;
    }
    return html;
}

function updateBcvUI(data) {
    const rate = Number(data?.promedio || 40.0).toFixed(2);
    const badge = document.getElementById('bcvTickerBadge');
    if (badge) {
        badge.innerHTML = `<i class="bi bi-currency-dollar" aria-hidden="true"></i><span>BCV: Bs. ${rate}</span><i class="bi bi-arrow-clockwise opacity-75" style="font-size: 0.7rem;" aria-hidden="true"></i>`;
    }
    const heroSnapshot = document.getElementById('heroBcvSnapshot');
    if (heroSnapshot) {
        heroSnapshot.innerHTML = `<i class="bi bi-currency-exchange me-1" aria-hidden="true"></i>BCV Bs. ${rate}`;
    }
}

async function fetchBcvRate(forceManual = false) {
    // Serve immediately from cached State if still fresh (< 10 min) unless manually triggered
    if (!forceManual && !State.isBcvStale(600000)) {
        updateBcvUI(State.getBcvRate());
        return;
    }

    try {
        const badge = document.getElementById('bcvTickerBadge');
        if (forceManual && badge) {
            badge.innerHTML = `<span class="spinner-border spinner-border-sm" role="status"></span><span>Actualizando...</span>`;
        }
        const endpoint = forceManual ? '/billing/bcv?refresh=1' : '/billing/bcv';
        const data = await API.get(endpoint);
        State.setBcvRate(data);
        updateBcvUI(data);
        if (forceManual) {
            UI.showToast(`Tasa oficial BCV actualizada: Bs. ${Number(data.promedio).toFixed(2)}`, 'success');
            if (directoryLoaded) renderDirectoryResults();
        }
    } catch (e) {
        updateBcvUI(State.getBcvRate());
        if (forceManual) {
            UI.showToast('Usando última tasa BCV respaldada en memoria.', 'warning');
        }
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    State.initTheme();

    // 1. Bind global delegated interactions (Auth modals, manual BCV refresh, directory controls)
    bindGlobalEvents();

    // 2. Load public directory whenever landing section is visible
    window.addEventListener('hotel:landing-visible', () => {
        if (!directoryLoaded) {
            loadPublicDirectory(false);
        }
        updateBcvUI(State.getBcvRate());
    });

    // 3. Start Router first (renders immediately)
    Router.init();

    // 4. Sync BCV once on entry if missing or stale (zero repeated polling spam)
    fetchBcvRate(false);
});

async function loadPublicDirectory(forceFresh = false) {
    const featuredContainer = document.getElementById('landingHotelCarouselContainer');
    const dirContainer = document.getElementById('directoryResultsGrid');
    if (!featuredContainer && !dirContainer) return;

    try {
        const endpoint = forceFresh ? `/ratings?fresh=1&t=${Date.now()}` : '/ratings';
        const hotels = await API.get(endpoint);
        directoryHotels = Array.isArray(hotels) ? hotels : [];
        directoryLoaded = true;

        renderFeaturedHotels(directoryHotels);
        populateServiceFilterChips(directoryHotels);
        renderDirectoryResults();
    } catch (e) {
        console.warn('Could not load public hotel directory:', e);
        if (featuredContainer) {
            featuredContainer.innerHTML = `
                <div class="col-12">
                    <div class="alert alert-warning d-flex align-items-center justify-content-between surface-card p-3">
                        <span><i class="bi bi-wifi-off me-2"></i>No pudimos cargar las posadas en este momento.</span>
                        <button type="button" class="btn btn-sm btn-primary" id="btnRetryDirectory"><i class="bi bi-arrow-repeat me-1"></i>Reintentar</button>
                    </div>
                </div>
            `;
            const retryBtn = document.getElementById('btnRetryDirectory');
            if (retryBtn) retryBtn.onclick = () => loadPublicDirectory(true);
        }
    }
}

function renderFeaturedHotels(hotels) {
    const container = document.getElementById('landingHotelCarouselContainer');
    if (!container) return;

    if (hotels.length === 0) {
        container.innerHTML = `
            <div class="col-12 text-center py-4 surface-card">
                <i class="bi bi-buildings fs-1 text-primary d-block mb-2"></i>
                <h3 class="h5 fw-bold">Sé el primer establecimiento en unirte</h3>
                <p class="text-muted mb-0">Registra tu hotel o posada con 30 días gratis para aparecer destacado aquí.</p>
            </div>
        `;
        return;
    }

    const topHotels = hotels.slice(0, 6);
    container.innerHTML = topHotels.map(h => {
        const logoSrc = h.logo_url || '/img/logo.svg';
        const locationLabel = h.city_state || h.address || 'Venezuela';
        const minPriceHtml = h.min_price_usd !== null && h.min_price_usd !== undefined
            ? `<span class="badge bg-success-subtle text-success border border-success-subtle font-mono-num">Desde $${Number(h.min_price_usd).toFixed(0)}/noche</span>`
            : '';

        return `
            <div class="col-12 col-md-6 col-lg-4">
                <article class="card carousel-hotel-card h-100 p-4 d-flex flex-column">
                    <div class="d-flex align-items-center mb-3">
                        <img src="${escapeHtml(logoSrc)}" alt="Logotipo de ${escapeHtml(h.name)}" class="hotel-avatar-frame me-3" loading="lazy" width="60" height="60" onerror="this.src='/img/logo.svg'">
                        <div class="min-w-0">
                            <h3 class="h5 fw-bold mb-1 text-truncate">${escapeHtml(h.name)}</h3>
                            <div class="small text-muted text-truncate"><i class="bi bi-geo-alt-fill text-danger me-1" aria-hidden="true"></i>${escapeHtml(locationLabel)}</div>
                        </div>
                    </div>

                    <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                        <div class="d-flex align-items-center gap-1" aria-label="Calificación ${Number(h.avg_rating).toFixed(1)} de 5 estrellas">
                            ${formatStarIcons(h.avg_rating)}
                            <span class="ms-1 fw-bold small font-mono-num">${Number(h.avg_rating).toFixed(1)}</span>
                            <span class="text-muted small">(${h.rating_count || 0})</span>
                        </div>
                        ${minPriceHtml}
                    </div>

                    <p class="text-muted small mb-3 flex-grow-1">${escapeHtml(h.public_tagline || 'Establecimiento afiliado con atención personalizada y reservas verificadas.')}</p>

                    <div class="d-flex gap-2 mt-auto">
                        <button type="button" class="btn btn-sm btn-primary flex-fill btn-view-hotel-offer" data-id="${escapeHtml(h.id)}">
                            <i class="bi bi-door-open me-1" aria-hidden="true"></i>Ver Oferta
                        </button>
                        <button type="button" class="btn btn-sm btn-outline-secondary btn-rate-hotel" data-id="${escapeHtml(h.id)}" data-name="${escapeHtml(h.name)}" title="Valorar estadía">
                            <i class="bi bi-star-fill text-warning me-1" aria-hidden="true"></i>Valorar
                        </button>
                    </div>
                </article>
            </div>
        `;
    }).join('');
}

function populateServiceFilterChips(hotels) {
    const chipsContainer = document.getElementById('dirServiceChipsContainer');
    if (!chipsContainer) return;

    const freqMap = new Map();
    hotels.forEach(h => {
        (h.services || []).forEach(svc => {
            const clean = String(svc).trim();
            if (clean) freqMap.set(clean, (freqMap.get(clean) || 0) + 1);
        });
    });

    // Include helpful default hospitality service tags so filters remain discoverable
    const allServices = Array.from(freqMap.keys()).sort((a, b) => freqMap.get(b) - freqMap.get(a));

    chipsContainer.innerHTML = [
        `<button type="button" class="filter-chip ${selectedServiceFilter === '' ? 'active' : ''}" data-service=""><i class="bi bi-grid me-1" aria-hidden="true"></i>Todos los servicios</button>`,
        ...allServices.slice(0, 14).map(svc =>
            `<button type="button" class="filter-chip ${selectedServiceFilter === svc ? 'active' : ''}" data-service="${escapeHtml(svc)}">${escapeHtml(svc)}</button>`
        )
    ].join('');
}

function renderDirectoryResults() {
    const grid = document.getElementById('directoryResultsGrid');
    const badge = document.getElementById('directoryResultsBadge');
    if (!grid) return;

    const term = (document.getElementById('dirSearchInput')?.value || '').toLowerCase().trim();
    const maxPriceRaw = document.getElementById('dirMaxPriceSelect')?.value || '';
    const maxPrice = maxPriceRaw ? parseFloat(maxPriceRaw) : null;
    const sortBy = document.getElementById('dirSortSelect')?.value || 'rating';

    const bcvRate = Number(State.getBcvRate()?.promedio || 40.0);

    let filtered = directoryHotels.filter(h => {
        const roomNames = (h.room_offers || []).map(r => `${r.name} $${r.base_price_usd}`).join(' ');
        const serviceNames = (h.services || []).join(' ');
        const searchableText = [
            h.name,
            h.city_state,
            h.address,
            h.public_tagline,
            h.public_description,
            roomNames,
            serviceNames
        ].join(' ').toLowerCase();

        const matchesTerm = !term || searchableText.includes(term);
        const matchesService = !selectedServiceFilter || (h.services || []).includes(selectedServiceFilter);
        const matchesBudget = maxPrice === null || (h.min_price_usd !== null && Number(h.min_price_usd) <= maxPrice);

        return matchesTerm && matchesService && matchesBudget;
    });

    if (sortBy === 'price_asc') {
        filtered.sort((a, b) => (a.min_price_usd ?? 999999) - (b.min_price_usd ?? 999999));
    } else if (sortBy === 'services_desc') {
        filtered.sort((a, b) => (b.services?.length || 0) - (a.services?.length || 0));
    } else {
        filtered.sort((a, b) => Number(b.avg_rating || 0) - Number(a.avg_rating || 0));
    }

    if (badge) {
        badge.textContent = `${filtered.length} establecimiento${filtered.length === 1 ? '' : 's'} disponible${filtered.length === 1 ? '' : 's'}`;
    }

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="col-12">
                <div class="surface-card p-5 text-center">
                    <i class="bi bi-compass fs-1 text-primary d-block mb-2" aria-hidden="true"></i>
                    <h3 class="h4 fw-bold mb-2">No encontramos hospedajes con esos filtros</h3>
                    <p class="text-muted mb-3">Prueba buscando otra palabra clave, quitando el tope de presupuesto o seleccionando "Todos los servicios".</p>
                    <button type="button" class="btn btn-primary" id="btnResetDirectoryEmpty">
                        <i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Mostrar todos los hoteles
                    </button>
                </div>
            </div>
        `;
        const resetEmptyBtn = document.getElementById('btnResetDirectoryEmpty');
        if (resetEmptyBtn) resetEmptyBtn.onclick = resetDirectoryFilters;
        return;
    }

    grid.innerHTML = filtered.map(h => {
        const logoSrc = h.logo_url || '/img/logo.svg';
        const locationLabel = h.city_state || h.address || 'Venezuela';
        const services = (h.services || []).slice(0, 6);
        const extraSvcCount = Math.max(0, (h.services || []).length - 6);
        const rooms = (h.room_offers || []).slice(0, 3);
        const minUsd = h.min_price_usd !== null && h.min_price_usd !== undefined ? Number(h.min_price_usd) : null;
        const minVes = minUsd !== null ? (minUsd * bcvRate).toFixed(2) : null;

        return `
            <div class="col-12 col-lg-6">
                <article class="card directory-hotel-card h-100 p-4 d-flex flex-column">
                    <div class="d-flex justify-content-between align-items-start gap-3 mb-3 flex-wrap">
                        <div class="d-flex align-items-center gap-3 min-w-0">
                            <img src="${escapeHtml(logoSrc)}" alt="Logotipo de ${escapeHtml(h.name)}" class="hotel-avatar-frame" loading="lazy" width="60" height="60" onerror="this.src='/img/logo.svg'">
                            <div class="min-w-0">
                                <h3 class="h5 fw-bold mb-1">${escapeHtml(h.name)}</h3>
                                <div class="small text-muted"><i class="bi bi-geo-alt-fill text-danger me-1" aria-hidden="true"></i>${escapeHtml(locationLabel)}</div>
                                <div class="d-flex align-items-center gap-1 mt-1">
                                    ${formatStarIcons(h.avg_rating)}
                                    <span class="small fw-bold font-mono-num ms-1">${Number(h.avg_rating).toFixed(1)}</span>
                                    <span class="small text-muted">(${h.rating_count || 0})</span>
                                </div>
                            </div>
                        </div>

                        ${minUsd !== null ? `
                            <div class="text-lg-end surface-inset px-3 py-2">
                                <span class="small text-muted d-block" style="font-size: 0.72rem;">Habitaciones desde</span>
                                <strong class="fs-5 text-primary font-mono-num">$${minUsd.toFixed(2)} USD</strong>
                                <span class="small text-success fw-semibold d-block font-mono-num">Bs. ${minVes}</span>
                            </div>
                        ` : `
                            <span class="badge bg-secondary-subtle text-secondary border">Consultar tarifas</span>
                        `}
                    </div>

                    <p class="small mb-3 fw-medium">${escapeHtml(h.public_tagline || h.public_description || 'Alojamiento confortable con atención personalizada y servicios verificados.')}</p>

                    ${rooms.length > 0 ? `
                        <div class="mb-3">
                            <span class="small text-uppercase fw-bold text-muted d-block mb-1" style="font-size: 0.72rem; letter-spacing: 0.05em;">Oferta de Habitaciones</span>
                            <div class="d-flex flex-wrap gap-2">
                                ${rooms.map(r => `
                                    <span class="badge bg-light text-dark border font-mono-num fw-semibold">
                                        ${escapeHtml(r.name)} · $${Number(r.base_price_usd).toFixed(0)} (${r.capacity} pers.)
                                    </span>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}

                    <div class="mb-3">
                        <span class="small text-uppercase fw-bold text-muted d-block mb-1" style="font-size: 0.72rem; letter-spacing: 0.05em;">Servicios y Comodidades</span>
                        <div class="d-flex flex-wrap gap-1">
                            ${services.length > 0
                                ? services.map(s => `<span class="service-pill-badge">${escapeHtml(s)}</span>`).join('')
                                : `<span class="small text-muted">Hospedaje y atención en recepción</span>`}
                            ${extraSvcCount > 0 ? `<span class="service-pill-badge">+${extraSvcCount} más</span>` : ''}
                        </div>
                    </div>

                    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pt-3 border-top mt-auto">
                        <small class="text-muted font-mono-num">
                            <i class="bi bi-clock me-1" aria-hidden="true"></i>Check-in ${escapeHtml(h.check_in_time || '15:00')} / Out ${escapeHtml(h.check_out_time || '12:00')}
                        </small>
                        <div class="d-flex gap-2">
                            <button type="button" class="btn btn-sm btn-outline-secondary btn-rate-hotel" data-id="${escapeHtml(h.id)}" data-name="${escapeHtml(h.name)}">
                                <i class="bi bi-star me-1" aria-hidden="true"></i>Valorar
                            </button>
                            <button type="button" class="btn btn-sm btn-primary btn-view-hotel-offer" data-id="${escapeHtml(h.id)}">
                                <i class="bi bi-info-circle me-1" aria-hidden="true"></i>Ver Ofertas y Contacto
                            </button>
                        </div>
                    </div>
                </article>
            </div>
        `;
    }).join('');
}

function resetDirectoryFilters() {
    const searchInput = document.getElementById('dirSearchInput');
    const maxPrice = document.getElementById('dirMaxPriceSelect');
    const sortSel = document.getElementById('dirSortSelect');
    if (searchInput) searchInput.value = '';
    if (maxPrice) maxPrice.value = '';
    if (sortSel) sortSel.value = 'rating';
    selectedServiceFilter = '';
    populateServiceFilterChips(directoryHotels);
    renderDirectoryResults();
}

function openHotelOfferModal(hotelId) {
    const h = directoryHotels.find(item => item.id === hotelId);
    if (!h) return;

    const bcvRate = Number(State.getBcvRate()?.promedio || 40.0);
    const logoSrc = h.logo_url || '/img/logo.svg';
    const locationLabel = h.city_state || h.address || 'Venezuela';
    const social = h.social_links_parsed || {};
    const phoneRaw = h.whatsapp || h.phone || '';
    const waDigits = phoneRaw.replace(/\D/g, '');
    const waNumber = waDigits.startsWith('0') ? '58' + waDigits.substring(1) : waDigits;

    const roomsHtml = (h.room_offers || []).length > 0
        ? h.room_offers.map(r => `
            <div class="d-flex justify-content-between align-items-center surface-inset p-3 mb-2">
                <div>
                    <strong class="d-block">${escapeHtml(r.name)}</strong>
                    <small class="text-muted"><i class="bi bi-people-fill me-1" aria-hidden="true"></i>Capacidad: hasta ${r.capacity} huésped(es)</small>
                </div>
                <div class="text-end font-mono-num">
                    <strong class="text-primary fs-5 d-block">$${Number(r.base_price_usd).toFixed(2)} / noche</strong>
                    <small class="text-success fw-semibold">Bs. ${(Number(r.base_price_usd) * bcvRate).toFixed(2)} (BCV)</small>
                </div>
            </div>
        `).join('')
        : `<p class="text-muted small mb-0">Este establecimiento aún no publica tarifas de habitaciones.</p>`;

    const servicesHtml = (h.services || []).length > 0
        ? h.services.map(s => `<span class="service-pill-badge me-1 mb-1">${escapeHtml(s)}</span>`).join('')
        : `<span class="text-muted small">Servicios estándar de hospedaje</span>`;

    UI.showModal({
        title: h.name,
        bodyHtml: `
            <div class="d-flex align-items-center gap-3 mb-3 pb-3 border-bottom flex-wrap">
                <img src="${escapeHtml(logoSrc)}" alt="Logo ${escapeHtml(h.name)}" class="hotel-avatar-frame" width="64" height="64" onerror="this.src='/img/logo.svg'">
                <div>
                    <h4 class="h5 fw-bold mb-1">${escapeHtml(h.name)}</h4>
                    <div class="small text-muted mb-1"><i class="bi bi-geo-alt-fill text-danger me-1"></i>${escapeHtml(locationLabel)} ${h.address && h.city_state ? `· ${escapeHtml(h.address)}` : ''}</div>
                    <div class="d-flex align-items-center gap-2 flex-wrap">
                        <span>${formatStarIcons(h.avg_rating)} <strong class="small font-mono-num">${Number(h.avg_rating).toFixed(1)}</strong> (${h.rating_count || 0})</span>
                        <span class="badge bg-light text-dark border font-mono-num">Check-in ${escapeHtml(h.check_in_time || '15:00')} · Out ${escapeHtml(h.check_out_time || '12:00')}</span>
                    </div>
                </div>
            </div>

            ${(h.public_tagline || h.public_description) ? `
                <div class="mb-3">
                    <h5 class="h6 fw-bold text-primary mb-1">Nuestra Propuesta de Valor</h5>
                    ${h.public_tagline ? `<p class="fw-semibold mb-1">${escapeHtml(h.public_tagline)}</p>` : ''}
                    ${h.public_description ? `<p class="text-muted small mb-0">${escapeHtml(h.public_description)}</p>` : ''}
                </div>
            ` : ''}

            <div class="mb-3">
                <h5 class="h6 fw-bold text-primary mb-2">Habitaciones &amp; Tarifas por Noche</h5>
                ${roomsHtml}
            </div>

            <div class="mb-3">
                <h5 class="h6 fw-bold text-primary mb-2">Servicios &amp; Comodidades Disponibles</h5>
                <div class="d-flex flex-wrap gap-1">${servicesHtml}</div>
            </div>

            ${(social.instagram || social.website || h.phone || waNumber) ? `
                <div class="surface-inset p-3 d-flex flex-wrap gap-2 align-items-center justify-content-between">
                    <div class="small">
                        ${h.phone ? `<span class="me-3"><i class="bi bi-telephone-fill text-primary me-1"></i>${escapeHtml(h.phone)}</span>` : ''}
                        ${social.instagram ? `<span class="me-3"><i class="bi bi-instagram text-danger me-1"></i>${escapeHtml(social.instagram)}</span>` : ''}
                        ${social.website ? `<a href="${escapeHtml(social.website)}" target="_blank" rel="noopener" class="text-decoration-none"><i class="bi bi-globe me-1"></i>Sitio Web</a>` : ''}
                    </div>
                    ${waNumber ? `
                        <a href="https://wa.me/${encodeURIComponent(waNumber)}?text=${encodeURIComponent(`Hola, vi su oferta en Hotelería Venezuela y deseo consultar disponibilidad en ${h.name}.`)}" target="_blank" rel="noopener" class="btn btn-sm btn-success fw-bold">
                            <i class="bi bi-whatsapp me-1"></i>Consultar por WhatsApp
                        </a>
                    ` : ''}
                </div>
            ` : ''}
        `,
        footerButtons: [
            { text: 'Cerrar', class: 'btn-secondary', dismiss: true },
            {
                text: 'Valorar este Hotel',
                class: 'btn-outline-primary',
                onClick: () => openRateHotelModal(h.id, h.name)
            }
        ]
    });
}

function openRateHotelModal(hotelId, hotelName) {
    UI.showModal({
        title: `Valorar Hospedaje: ${hotelName}`,
        bodyHtml: `
            <form id="formRateHotel">
                <div class="mb-3 text-center">
                    <label class="form-label d-block fw-bold mb-2">Seleccione su calificación (1 a 5 estrellas)</label>
                    <div class="star-rating justify-content-center">
                        <input type="radio" id="star5" name="rating" value="5" checked><label for="star5" title="5 estrellas">★</label>
                        <input type="radio" id="star4" name="rating" value="4"><label for="star4" title="4 estrellas">★</label>
                        <input type="radio" id="star3" name="rating" value="3"><label for="star3" title="3 estrellas">★</label>
                        <input type="radio" id="star2" name="rating" value="2"><label for="star2" title="2 estrellas">★</label>
                        <input type="radio" id="star1" name="rating" value="1"><label for="star1" title="1 estrella">★</label>
                    </div>
                </div>
                <div class="mb-3">
                    <label for="rtName" class="form-label">Su Nombre (Opcional)</label>
                    <input type="text" class="form-control" id="rtName" placeholder="Ej: Familia Rodríguez">
                </div>
                <div class="mb-3">
                    <label for="rtComment" class="form-label">Comentario de la Experiencia</label>
                    <textarea class="form-control" id="rtComment" rows="3" placeholder="Excelente atención y comodidades..."></textarea>
                </div>
            </form>
        `,
        footerHtml: `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="button" class="btn btn-primary" id="btnSubmitRating">Enviar Valoración</button>
        `
    });

    document.getElementById('btnSubmitRating').onclick = async () => {
        const ratingRadio = document.querySelector('input[name="rating"]:checked');
        const rating = ratingRadio ? ratingRadio.value : 5;
        const reviewerName = document.getElementById('rtName').value;
        const comment = document.getElementById('rtComment').value;

        try {
            await API.post('/ratings', { hotelId, rating, reviewerName, comment });
            UI.showToast('¡Gracias por enviar su valoración!', 'success');
            bootstrap.Modal.getInstance(document.getElementById('dynamicModal')).hide();
            loadPublicDirectory(true);
        } catch (e) {
            UI.showToast(e.message, 'danger');
        }
    };
}

function bindGlobalEvents() {
    document.addEventListener('click', (e) => {
        if (e.target.closest('#btnNavLogin') || e.target.closest('#btnHeroLogin')) {
            showLoginModal();
        }
        if (e.target.closest('#btnNavRegister') || e.target.closest('#btnHeroRegister')) {
            showRegisterModal();
        }
        if (e.target.closest('#bcvTickerBadge')) {
            fetchBcvRate(true);
        }
        const rateBtn = e.target.closest('.btn-rate-hotel');
        if (rateBtn) {
            openRateHotelModal(rateBtn.getAttribute('data-id'), rateBtn.getAttribute('data-name'));
        }
        const offerBtn = e.target.closest('.btn-view-hotel-offer');
        if (offerBtn) {
            openHotelOfferModal(offerBtn.getAttribute('data-id'));
        }
        const chipBtn = e.target.closest('#dirServiceChipsContainer .filter-chip');
        if (chipBtn) {
            selectedServiceFilter = chipBtn.getAttribute('data-service') || '';
            document.querySelectorAll('#dirServiceChipsContainer .filter-chip').forEach(el => {
                el.classList.toggle('active', el === chipBtn);
            });
            renderDirectoryResults();
        }
    });

    // Live runtime listeners for "Busca un Hotel"
    const dirSearch = document.getElementById('dirSearchInput');
    if (dirSearch) dirSearch.addEventListener('input', renderDirectoryResults);

    const dirMaxPrice = document.getElementById('dirMaxPriceSelect');
    if (dirMaxPrice) dirMaxPrice.addEventListener('change', renderDirectoryResults);

    const dirSort = document.getElementById('dirSortSelect');
    if (dirSort) dirSort.addEventListener('change', renderDirectoryResults);

    const dirReset = document.getElementById('dirResetFiltersBtn');
    if (dirReset) dirReset.addEventListener('click', resetDirectoryFilters);
}

function completeAuthNavigation(data) {
    State.setSession(data.token, data.user, data.hotel, data.bootstrap || null);
    if (data.hotel && data.hotel.dark_mode !== undefined) {
        State.toggleDarkMode(Number(data.hotel.dark_mode) === 1);
    }

    const modalEl = document.getElementById('dynamicModal');
    const modalInst = modalEl ? bootstrap.Modal.getInstance(modalEl) : null;
    if (modalInst) modalInst.hide();

    let targetHash = '#habitaciones';
    if (data.user.role === 'SUPERADMIN') {
        targetHash = '#admin-comercios';
    } else if (data.user.role === 'HOTEL_STAFF') {
        targetHash = '#limpieza';
    }

    // Smooth instant transition without reloading HTML/CDN/JS
    if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
    } else {
        Router.handleRoute();
    }
}

let cachedGoogleClientId = '';

async function fetchGoogleClientId() {
    if (cachedGoogleClientId) return cachedGoogleClientId;
    try {
        const res = await API.get('/auth/google-config');
        const cid = (res && res.googleClientId) ? String(res.googleClientId).trim() : '';
        if (cid) cachedGoogleClientId = cid;
        return cid;
    } catch {
        return '';
    }
}

function waitForGoogleGsi(timeoutMs = 3500) {
    if (window.google?.accounts?.id) return Promise.resolve(true);
    return new Promise((resolve) => {
        const started = Date.now();
        const timer = setInterval(() => {
            if (window.google?.accounts?.id) {
                clearInterval(timer);
                resolve(true);
            } else if (Date.now() - started >= timeoutMs) {
                clearInterval(timer);
                resolve(false);
            }
        }, 100);
    });
}

function getSavedGoogleAccounts() {
    try {
        const raw = localStorage.getItem('saas_recent_google_accounts');
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function rememberGoogleAccount(user) {
    if (!user || !user.email) return;
    try {
        const prev = getSavedGoogleAccounts().filter(a => a.email !== user.email);
        prev.unshift({ email: user.email, name: user.name || user.email.split('@')[0] });
        localStorage.setItem('saas_recent_google_accounts', JSON.stringify(prev.slice(0, 5)));
    } catch {}
}

function showGoogleFallbackModal() {
    const savedAccounts = getSavedGoogleAccounts();

    UI.showModal({
        title: 'Seleccionar Cuenta Google',
        bodyHtml: `
            <div class="text-center py-2">
                <svg width="48" height="48" viewBox="0 0 24 24" class="mb-2" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
                <h5 class="fw-bold mb-1">Elige una cuenta Google</h5>
                <p class="text-muted small mb-3">Inicia sesión con 1 clic en una cuenta guardada o ingresa otro correo Google / Workspace.</p>

                ${savedAccounts.length > 0 ? `
                    <div class="text-start mb-3">
                        <div class="small fw-bold text-uppercase text-muted mb-2">Cuentas utilizadas en este navegador</div>
                        <div class="d-flex flex-column gap-2" id="savedGoogleAccountsList">
                            ${savedAccounts.map(acc => `
                                <button type="button" class="btn btn-outline-secondary text-start p-2 d-flex align-items-center justify-content-between btn-pick-saved-google" data-email="${escapeHtml(acc.email)}" data-name="${escapeHtml(acc.name)}">
                                    <span class="d-flex align-items-center gap-2">
                                        <span class="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold" style="width:32px;height:32px;">${escapeHtml((acc.name || acc.email)[0].toUpperCase())}</span>
                                        <span>
                                            <strong class="d-block text-dark lh-sm">${escapeHtml(acc.name)}</strong>
                                            <small class="text-muted">${escapeHtml(acc.email)}</small>
                                        </span>
                                    </span>
                                    <i class="bi bi-arrow-right-circle text-primary"></i>
                                </button>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                <form id="formGoogleDirect" class="text-start">
                    <div class="mb-3">
                        <label for="googleEmailInput" class="form-label fw-semibold">Usar otra cuenta Google (@gmail.com o Workspace)</label>
                        <input type="email" class="form-control form-control-lg" id="googleEmailInput" placeholder="tucorreo@gmail.com" autocomplete="email" inputmode="email" required>
                    </div>
                </form>
            </div>
        `,
        footerHtml: `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="submit" form="formGoogleDirect" class="btn btn-danger px-4 fw-bold" id="btnSubmitGoogleDirect">
                <i class="bi bi-google me-1" aria-hidden="true"></i>Continuar con Google
            </button>
        `
    });

    const loginWithGoogleEmail = async (email, name = '') => {
        try {
            const btnSubDirect = document.getElementById('btnSubmitGoogleDirect');
            if (btnSubDirect) {
                btnSubDirect.disabled = true;
                btnSubDirect.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Verificando...';
            }
            const data = await API.post('/auth/google', { email, name });
            rememberGoogleAccount(data.user);
            UI.showToast(`¡Bienvenido/a ${data.user.name}!`, 'success');
            completeAuthNavigation(data);
        } catch (err) {
            UI.showToast(err.message, 'danger');
            const btnSubDirect = document.getElementById('btnSubmitGoogleDirect');
            if (btnSubDirect) {
                btnSubDirect.disabled = false;
                btnSubDirect.innerHTML = '<i class="bi bi-google me-1" aria-hidden="true"></i>Continuar con Google';
            }
        }
    };

    document.querySelectorAll('.btn-pick-saved-google').forEach(btn => {
        btn.onclick = () => {
            loginWithGoogleEmail(btn.getAttribute('data-email'), btn.getAttribute('data-name'));
        };
    });

    const formGoogle = document.getElementById('formGoogleDirect');
    if (formGoogle) {
        formGoogle.onsubmit = (e) => {
            e.preventDefault();
            const email = document.getElementById('googleEmailInput').value.trim();
            if (!email) {
                UI.showToast('Por favor ingrese su correo de Google.', 'warning');
                return;
            }
            loginWithGoogleEmail(email);
        };
    }
}

function showLoginModal() {
    UI.showModal({
        title: 'Iniciar Sesión en el Sistema',
        bodyHtml: `
            <form id="formLogin">
                <div class="mb-3">
                    <label for="loginUsername" class="form-label fw-semibold">Correo Electrónico o Nombre de Usuario</label>
                    <input type="text" class="form-control form-control-lg" id="loginUsername" placeholder="hotel@ejemplo o usuario@hotel.com" autocomplete="username" required>
                </div>
                <div class="mb-3">
                    <label for="loginPassword" class="form-label fw-semibold">Contraseña</label>
                    ${UI.passwordFieldHtml({ id: 'loginPassword', required: true, autocomplete: 'current-password', size: 'lg' })}
                </div>

                <hr>
                <div id="googleNativeBtnSlot" class="d-flex justify-content-center mb-2"></div>
                <button type="button" class="btn btn-outline-dark w-100 py-2 d-flex align-items-center justify-content-center gap-2" id="btnGoogleAuthSim">
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
                    Continuar con Google Workspace
                </button>
            </form>
        `,
        footerHtml: `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="submit" form="formLogin" class="btn btn-primary px-4" id="btnDoLogin">Ingresar</button>
        `
    });

    const formLogin = document.getElementById('formLogin');
    const btnDoLogin = document.getElementById('btnDoLogin');

    const executeLogin = async (e) => {
        if (e) e.preventDefault();
        const username = document.getElementById('loginUsername').value.trim();
        const password = document.getElementById('loginPassword').value;

        if (!username || !password) {
            UI.showToast('Por favor ingrese usuario y contraseña.', 'warning');
            return;
        }

        try {
            btnDoLogin.disabled = true;
            btnDoLogin.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>Ingresando...`;
            const data = await API.post('/auth/login', { username, password });
            UI.showToast(`¡Bienvenido/a ${data.user.name}!`, 'success');
            completeAuthNavigation(data);
        } catch (err) {
            UI.showToast(err.message, 'danger');
            btnDoLogin.disabled = false;
            btnDoLogin.innerHTML = 'Ingresar';
        }
    };

    if (formLogin) formLogin.onsubmit = executeLogin;

    const btnGoogleAuth = document.getElementById('btnGoogleAuthSim');
    let gisConfigured = false;

    const mountNativeGoogleButton = (clientId, gsiReady) => {
        const slot = document.getElementById('googleNativeBtnSlot');
        if (!clientId || !gsiReady || !window.google?.accounts?.id || !slot) return false;
        try {
            window.google.accounts.id.initialize({
                client_id: clientId,
                auto_select: false,
                context: 'signin',
                ux_mode: 'popup',
                itp_support: true,
                callback: async (googleRes) => {
                    try {
                        UI.showToast('Verificando cuenta Google...', 'info');
                        const data = await API.post('/auth/google', { credential: googleRes.credential });
                        rememberGoogleAccount(data.user);
                        UI.showToast(`¡Bienvenido/a ${data.user.name}!`, 'success');
                        completeAuthNavigation(data);
                    } catch (err) {
                        UI.showToast(err.message, 'danger');
                    }
                }
            });
            window.google.accounts.id.renderButton(slot, {
                theme: 'outline',
                size: 'large',
                text: 'continue_with',
                shape: 'rectangular',
                width: 340
            });
            if (btnGoogleAuth) {
                btnGoogleAuth.classList.add('d-none');
            }
            gisConfigured = true;
            return true;
        } catch (err) {
            console.warn('Google Identity Services init failed:', err);
            gisConfigured = false;
            return false;
        }
    };

    Promise.all([fetchGoogleClientId(), waitForGoogleGsi(3500)]).then(([clientId, gsiReady]) => {
        mountNativeGoogleButton(clientId, gsiReady);
    });

    if (btnGoogleAuth) {
        btnGoogleAuth.onclick = async () => {
            if (!gisConfigured) {
                const [cid, ready] = await Promise.all([fetchGoogleClientId(), waitForGoogleGsi(1200)]);
                if (mountNativeGoogleButton(cid, ready)) return;
            }
            if (gisConfigured && window.google?.accounts?.id) {
                window.google.accounts.id.prompt((notification) => {
                    if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
                        showGoogleFallbackModal();
                    }
                });
            } else {
                showGoogleFallbackModal();
            }
        };
    }
}

function showRegisterModal() {
    UI.showModal({
        title: 'Registrar Nuevo Hotel o Posada',
        bodyHtml: `
            <form id="formRegister">
                <h6 class="fw-bold text-primary mb-3">Datos del Administrador</h6>
                <div class="mb-3">
                    <label for="regName" class="form-label">Nombre Completo</label>
                    <input type="text" class="form-control" id="regName" required placeholder="Ej: Pedro Pérez">
                </div>
                <div class="row g-2 mb-3">
                    <div class="col-6">
                        <label for="regEmail" class="form-label">Correo Electrónico</label>
                        <input type="email" class="form-control" id="regEmail" required placeholder="admin@mi-posada.com">
                    </div>
                    <div class="col-6">
                        <label for="regPassword" class="form-label">Contraseña</label>
                        ${UI.passwordFieldHtml({ id: 'regPassword', required: true, autocomplete: 'new-password' })}
                    </div>
                </div>

                <h6 class="fw-bold text-primary mb-3">Datos del Establecimiento</h6>
                <div class="mb-3">
                    <label for="regHotelName" class="form-label">Nombre del Hotel / Posada</label>
                    <input type="text" class="form-control" id="regHotelName" required placeholder="Ej: Posada Sol y Mar">
                </div>
                <div class="row g-2 mb-3">
                    <div class="col-6">
                        <label for="regRif" class="form-label">RIF Fiscal</label>
                        <input type="text" class="form-control" id="regRif" required placeholder="J-12345678-9">
                    </div>
                    <div class="col-6">
                        <label for="regPhone" class="form-label">Teléfono / WhatsApp</label>
                        <input type="text" class="form-control" id="regPhone" placeholder="0414-1234567">
                    </div>
                </div>
                <div class="mb-3">
                    <label for="regAddress" class="form-label">Dirección Física</label>
                    <input type="text" class="form-control" id="regAddress" placeholder="Pueblo de Choroní, Estado Aragua">
                </div>
                <div class="alert alert-success border small">
                    <i class="bi bi-gift-fill me-1" aria-hidden="true"></i>¡Obtenga 30 Días de Prueba Gratuita sin compromiso de pago inicial!
                </div>
            </form>
        `,
        footerHtml: `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="submit" form="formRegister" class="btn btn-primary px-4" id="btnDoRegister">Crear Cuenta Gratis</button>
        `
    });

    const formReg = document.getElementById('formRegister');
    const btnDoReg = document.getElementById('btnDoRegister');
    if (formReg && btnDoReg) {
        formReg.onsubmit = async (e) => {
            e.preventDefault();
            const name = document.getElementById('regName').value.trim();
            const email = document.getElementById('regEmail').value.trim();
            const password = document.getElementById('regPassword').value;
            const hotelName = document.getElementById('regHotelName').value.trim();
            const rif = document.getElementById('regRif').value.trim();
            const phone = document.getElementById('regPhone').value.trim();
            const hotelAddress = document.getElementById('regAddress').value.trim();

            if (!name || !email || !password || !hotelName || !rif) {
                UI.showToast('Por favor llene los campos obligatorios.', 'warning');
                return;
            }

            try {
                btnDoReg.disabled = true;
                btnDoReg.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>Creando cuenta...`;
                const data = await API.post('/auth/register', {
                    name, email, password, hotelName, rif, phone, hotelAddress
                });
                UI.showToast('¡Registro completado! Su periodo de 30 días de prueba está activo.', 'success');
                completeAuthNavigation(data);
            } catch (err) {
                UI.showToast(err.message, 'danger');
                btnDoReg.disabled = false;
                btnDoReg.innerHTML = 'Crear Cuenta Gratis';
            }
        };
    }
}
