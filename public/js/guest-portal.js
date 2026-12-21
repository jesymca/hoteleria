// Minimalist Guest Digital Folio & Post-Checkout Rating Portal (?estadia=TOKEN)
import { UI } from './ui.js';
import { LiveSync } from './live-sync.js';

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizeWaPhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0') && digits.length >= 10) return '58' + digits.substring(1);
    if (digits.length === 10 && digits.startsWith('4')) return '58' + digits;
    return digits;
}

function renderStarRow(value) {
    const rounded = Math.round(Number(value || 5));
    let html = '';
    for (let i = 1; i <= 5; i++) {
        html += `<i class="bi ${i <= rounded ? 'bi-star-fill text-warning' : 'bi-star text-muted opacity-50'}" aria-hidden="true"></i>`;
    }
    return html;
}

function buildClosedSummaryHtml(data) {
    const { expenses = [], payments = [], financials = {} } = data;
    const rate = Number(financials.bcvRate || 40.0);
    return `
        <details class="mt-4 surface-inset p-3">
            <summary class="fw-semibold text-primary" style="cursor: pointer;">
                <i class="bi bi-receipt me-2" aria-hidden="true"></i>Ver historial de factura cerrada ($${Number(financials.totalAcumuladoUsd || 0).toFixed(2)} USD)
            </summary>
            <div class="pt-3 small">
                <div class="d-flex justify-content-between py-1 border-bottom">
                    <span>Hospedaje total</span>
                    <strong class="font-mono-num">$${Number(financials.hospedajeUsd || 0).toFixed(2)} USD</strong>
                </div>
                ${expenses.map(e => `
                    <div class="d-flex justify-content-between py-1 border-bottom text-muted">
                        <span>${escapeHtml(e.description)}</span>
                        <span class="font-mono-num">$${Number(e.amount_usd || 0).toFixed(2)}</span>
                    </div>
                `).join('')}
                ${payments.map(p => `
                    <div class="d-flex justify-content-between py-1 border-bottom text-success">
                        <span>Pago (${escapeHtml(p.method_name)})</span>
                        <span class="font-mono-num">- $${Number(p.amount_usd || 0).toFixed(2)}</span>
                    </div>
                `).join('')}
                <div class="d-flex justify-content-between pt-2 fw-bold">
                    <span>Total Liquidado</span>
                    <span class="font-mono-num">$${Number(financials.totalAcumuladoUsd || 0).toFixed(2)} USD (Bs. ${(Number(financials.totalAcumuladoUsd || 0) * rate).toFixed(2)})</span>
                </div>
            </div>
        </details>
    `;
}

export const GuestPortal = {
    async fetchFolio(token) {
        const res = await fetch(`/api/folio?token=${encodeURIComponent(token)}`, { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.error || 'No se pudo cargar tu cuenta digital.');
        }
        return data;
    },

    async render(container, token) {
        container.innerHTML = `
            <div class="container py-5" style="max-width: 760px;">
                <div class="surface-card p-4" aria-busy="true">
                    <div class="skeleton-line mb-3" style="height: 28px; width: 60%;"></div>
                    <div class="skeleton-line mb-4" style="height: 16px; width: 40%;"></div>
                    <div class="row g-3 mb-3">
                        <div class="col-6 col-md-3"><div class="skeleton-card" style="height: 92px;"></div></div>
                        <div class="col-6 col-md-3"><div class="skeleton-card" style="height: 92px;"></div></div>
                        <div class="col-6 col-md-3"><div class="skeleton-card" style="height: 92px;"></div></div>
                        <div class="col-6 col-md-3"><div class="skeleton-card" style="height: 92px;"></div></div>
                    </div>
                    <div class="skeleton-line" style="height: 120px;"></div>
                </div>
            </div>
        `;

        try {
            const data = await this.fetchFolio(token);
            this.paint(container, token, data);

            // Live listener only needed while stay / balance is still open (stops automatically once rated)
            if (!data.hasRated) {
                LiveSync.watchGuestFolio({
                    guestToken: token,
                    initialVersion: data.version,
                    intervalMs: 8000,
                    onUpdate: async () => {
                        try {
                            const updated = await this.fetchFolio(token);
                            this.paint(container, token, updated);
                        } catch {}
                    }
                });
            }
        } catch (err) {
            container.innerHTML = `
                <div class="container py-5" style="max-width: 620px;">
                    <div class="surface-card p-5 text-center">
                        <i class="bi bi-qr-code-scan fs-1 text-primary d-block mb-3"></i>
                        <h1 class="h3 fw-bold mb-2">Enlace no disponible</h1>
                        <p class="text-muted mb-4">${escapeHtml(err.message)}</p>
                        <a href="/#busca-un-hotel" class="btn btn-primary fw-bold">
                            <i class="bi bi-search-heart me-1"></i>Explorar Hoteles y Posadas
                        </a>
                    </div>
                </div>
            `;
        }
    },

    paint(container, token, data) {
        const { hotel, stay, expenses = [], payments = [], financials = {}, bcv = {}, hasRated, existingRating } = data;
        const rate = Number(financials.bcvRate || bcv?.promedio || 40.0);
        const primaryColor = hotel.primary_color || '#0F4C4C';
        const logoSrc = hotel.logo_url || '/img/logo.svg';
        const waPhone = normalizeWaPhone(hotel.whatsapp || hotel.phone || '');
        const syncedTime = new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        // Header shared between active invoice & post-checkout rating view
        const headerCard = `
            <div class="surface-card p-4 mb-4" style="border-top: 4px solid ${escapeHtml(primaryColor)};">
                <div class="d-flex justify-content-between align-items-start gap-3 flex-wrap">
                    <div class="d-flex align-items-center gap-3">
                        <img src="${escapeHtml(logoSrc)}" alt="Logo ${escapeHtml(hotel.name)}" class="hotel-avatar-frame" width="58" height="58" onerror="this.src='/img/logo.svg'">
                        <div>
                            <div class="small text-uppercase fw-bold" style="color: ${escapeHtml(primaryColor)}; letter-spacing: .05em;">
                                ${escapeHtml(hotel.name)}
                            </div>
                            <h1 class="h3 fw-bold mb-1">Habitación ${escapeHtml(stay.room_number)} &middot; ${escapeHtml(stay.guest_name)}</h1>
                            <div class="small text-muted">
                                <i class="bi bi-calendar3 me-1" aria-hidden="true"></i>${escapeHtml(stay.check_in_date)} al ${escapeHtml(stay.check_out_date)}
                                &middot; ${escapeHtml(stay.room_type_name)}
                            </div>
                        </div>
                    </div>
                    <div class="text-end">
                        ${financials.portalMode === 'RATING_READY' ? `
                            <span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-2">
                                <i class="bi bi-check-circle-fill me-1"></i>Estadía Finalizada · Pagada
                            </span>
                        ` : financials.portalMode === 'CANCELLED' ? `
                            <span class="badge bg-danger-subtle text-danger border border-danger-subtle px-3 py-2">
                                Reserva Cancelada
                            </span>
                        ` : `
                            <span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-2 d-inline-flex align-items-center gap-1">
                                <span class="rounded-circle bg-success d-inline-block" style="width:7px;height:7px;"></span>En vivo · ${syncedTime}
                            </span>
                        `}
                    </div>
                </div>
            </div>
        `;

        // 1. COMPLETED & PAID -> Show Post-Checkout Rating Mode (instead of $0.00 zero invoice!)
        if (financials.portalMode === 'RATING_READY') {
            if (hasRated && existingRating) {
                container.innerHTML = `
                    <div class="container py-4 py-md-5" style="max-width: 740px;">
                        ${headerCard}
                        <div class="surface-card p-4 p-md-5 text-center">
                            <div class="rounded-circle bg-success-subtle text-success d-inline-flex align-items-center justify-content-center mb-3" style="width: 68px; height: 68px;">
                                <i class="bi bi-award-fill fs-2"></i>
                            </div>
                            <h2 class="h3 fw-bold mb-2">¡Gracias por calificar a ${escapeHtml(hotel.name)}!</h2>
                            <p class="text-muted mb-3">Tu opinión verificada ya forma parte del ranking público de nuestro establecimiento.</p>
                            <div class="fs-4 mb-2">${renderStarRow(existingRating.rating)}</div>
                            ${existingRating.comment ? `<blockquote class="blockquote small text-muted fst-italic mb-3">"${escapeHtml(existingRating.comment)}"</blockquote>` : ''}
                            <div class="badge bg-light text-dark border px-3 py-2 mb-4 font-mono-num">
                                Ranking actual del hotel: ${Number(hotel.avg_rating || 5).toFixed(1)} / 5.0 (${hotel.rating_count || 1} valoraciones)
                            </div>
                            <div class="d-flex justify-content-center gap-2 flex-wrap">
                                <a href="/#destacados" class="btn btn-primary fw-bold">
                                    <i class="bi bi-trophy me-1"></i>Ver Ranking de Hoteles
                                </a>
                                <a href="/#busca-un-hotel" class="btn btn-outline-primary">
                                    <i class="bi bi-search-heart me-1"></i>Buscar otros Hospedajes
                                </a>
                            </div>
                            ${buildClosedSummaryHtml(data)}
                        </div>
                    </div>
                `;
                return;
            }

            let chosenRating = 5;
            container.innerHTML = `
                <div class="container py-4 py-md-5" style="max-width: 740px;">
                    ${headerCard}
                    <div class="surface-card p-4 p-md-5">
                        <div class="text-center mb-4">
                            <div class="rounded-circle bg-warning-subtle text-warning d-inline-flex align-items-center justify-content-center mb-3" style="width: 64px; height: 64px;">
                                <i class="bi bi-star-fill fs-2"></i>
                            </div>
                            <h2 class="h3 fw-bold mb-2">¡Tu estadía finalizó con cuenta solvente!</h2>
                            <p class="text-muted mb-0">
                                Tu facturación fue pagada por completo. Cuéntanos cómo fue tu experiencia en <strong>${escapeHtml(hotel.name)}</strong> para impulsar nuestro ranking en la comunidad.
                            </p>
                        </div>

                        <form id="formGuestFolioRating">
                            <div class="mb-4 text-center">
                                <span class="form-label fw-bold d-block mb-2">Califica nuestro servicio</span>
                                <div class="d-inline-flex gap-2" id="guestStarPicker" role="radiogroup" aria-label="Calificación de 1 a 5 estrellas">
                                    ${[1, 2, 3, 4, 5].map(val => `
                                        <button type="button" class="btn btn-outline-warning btn-lg rounded-circle p-0 d-inline-flex align-items-center justify-content-center guest-star-btn ${val <= 5 ? 'active text-dark' : ''}" data-rating="${val}" style="width: 48px; height: 48px;" aria-label="${val} estrellas">
                                            <i class="bi bi-star-fill"></i>
                                        </button>
                                    `).join('')}
                                </div>
                                <div class="small text-muted mt-2 fw-semibold" id="guestStarHint">Excelente experiencia (5 de 5 estrellas)</div>
                            </div>

                            <div class="mb-3">
                                <label for="guestRateName" class="form-label fw-semibold">Tu Nombre</label>
                                <input type="text" class="form-control" id="guestRateName" value="${escapeHtml(stay.guest_name)}">
                            </div>

                            <div class="mb-4">
                                <label for="guestRateComment" class="form-label fw-semibold">¿Qué destacarías de tu visita? (Opcional)</label>
                                <textarea class="form-control" id="guestRateComment" rows="3" placeholder="Atención del personal, habitación, restaurante, limpieza..."></textarea>
                            </div>

                            <button type="submit" class="btn btn-primary btn-lg w-100 fw-bold" id="btnGuestSubmitRating">
                                <i class="bi bi-send-check-fill me-2"></i>Enviar Calificación al Ranking del Hotel
                            </button>
                        </form>

                        ${buildClosedSummaryHtml(data)}
                    </div>
                </div>
            `;

            const hints = {
                1: 'Por mejorar (1 de 5 estrellas)',
                2: 'Regular (2 de 5 estrellas)',
                3: 'Aceptable (3 de 5 estrellas)',
                4: 'Muy bueno (4 de 5 estrellas)',
                5: 'Excelente experiencia (5 de 5 estrellas)'
            };

            const starBtns = container.querySelectorAll('.guest-star-btn');
            const hintEl = container.querySelector('#guestStarHint');
            starBtns.forEach(btn => {
                btn.onclick = () => {
                    chosenRating = parseInt(btn.getAttribute('data-rating'), 10);
                    starBtns.forEach(other => {
                        const v = parseInt(other.getAttribute('data-rating'), 10);
                        other.classList.toggle('active', v <= chosenRating);
                        other.classList.toggle('text-dark', v <= chosenRating);
                    });
                    if (hintEl) hintEl.textContent = hints[chosenRating] || '';
                };
            });

            const form = container.querySelector('#formGuestFolioRating');
            if (form) {
                form.onsubmit = async (e) => {
                    e.preventDefault();
                    const submitBtn = container.querySelector('#btnGuestSubmitRating');
                    const reviewerName = container.querySelector('#guestRateName')?.value.trim() || stay.guest_name;
                    const comment = container.querySelector('#guestRateComment')?.value.trim() || '';

                    try {
                        submitBtn.disabled = true;
                        submitBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Publicando valoración...`;
                        const res = await fetch('/api/folio', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ token, rating: chosenRating, reviewerName, comment })
                        });
                        const payload = await res.json().catch(() => ({}));
                        if (!res.ok) throw new Error(payload.error || 'No se pudo guardar tu calificación.');

                        UI.showToast(payload.message || '¡Gracias por tu calificación!', 'success');
                        LiveSync.emit('hotel_rated', { hotelId: hotel.id });
                        const refreshed = await this.fetchFolio(token);
                        this.paint(container, token, refreshed);
                    } catch (err) {
                        UI.showToast(err.message, 'danger');
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = `<i class="bi bi-send-check-fill me-2"></i>Enviar Calificación al Ranking del Hotel`;
                    }
                };
            }
            return;
        }

        // 2. CANCELLED STAY
        if (financials.portalMode === 'CANCELLED') {
            container.innerHTML = `
                <div class="container py-4 py-md-5" style="max-width: 740px;">
                    ${headerCard}
                    <div class="surface-card p-5 text-center">
                        <i class="bi bi-calendar-x fs-1 text-danger d-block mb-3"></i>
                        <h2 class="h4 fw-bold mb-2">Esta reservación fue cancelada</h2>
                        <p class="text-muted mb-4">Si deseas realizar una nueva reserva o consultar disponibilidad, contáctanos directamente.</p>
                        <a href="/#busca-un-hotel" class="btn btn-primary fw-bold">Explorar Hospedajes</a>
                    </div>
                </div>
            `;
            return;
        }

        // 3. ACTIVE DIGITAL INVOICE / LIVE CONSUMPTIONS (Minimalist Folio)
        const pendingAlert = financials.portalMode === 'CHECKED_OUT_BALANCE' ? `
            <div class="alert alert-warning d-flex align-items-center gap-2 mb-4">
                <i class="bi bi-exclamation-triangle-fill fs-5"></i>
                <div>
                    <strong>Cuenta de Salida Pendiente de Liquidación:</strong> Una vez cancelado el saldo restante con recepción, aquí mismo se habilitará la encuesta de servicio.
                </div>
            </div>
        ` : '';

        container.innerHTML = `
            <div class="container py-4 py-md-5" style="max-width: 780px;">
                ${headerCard}
                ${pendingAlert}

                <!-- Minimalist Live Digital Invoice KPIs -->
                <div class="surface-card p-4 mb-4">
                    <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                        <div>
                            <h2 class="h5 fw-bold mb-0"><i class="bi bi-receipt-cutoff text-primary me-2" aria-hidden="true"></i>Factura Digital en Curso</h2>
                            <small class="text-muted">Se actualiza automáticamente al registrar comidas, bebidas o abonos.</small>
                        </div>
                        <button type="button" class="btn btn-sm btn-outline-primary" id="btnRefreshGuestFolio">
                            <i class="bi bi-arrow-clockwise me-1"></i>Actualizar
                        </button>
                    </div>

                    <div class="row g-2 mb-3">
                        <div class="col-6 col-md-3">
                            <div class="surface-inset p-3 h-100">
                                <small class="text-muted d-block">Hospedaje</small>
                                <span class="fs-5 fw-bold font-mono-num">$${financials.hospedajeUsd.toFixed(2)}</span>
                            </div>
                        </div>
                        <div class="col-6 col-md-3">
                            <div class="surface-inset p-3 h-100">
                                <small class="text-muted d-block">Consumos (${expenses.length})</small>
                                <span class="fs-5 fw-bold text-primary font-mono-num">$${financials.consumosUsd.toFixed(2)}</span>
                            </div>
                        </div>
                        <div class="col-6 col-md-3">
                            <div class="surface-inset p-3 h-100">
                                <small class="text-muted d-block">Abonos Aplicados</small>
                                <span class="fs-5 fw-bold text-success font-mono-num">- $${financials.totalAbonadoUsd.toFixed(2)}</span>
                            </div>
                        </div>
                        <div class="col-6 col-md-3">
                            <div class="p-3 rounded-3 h-100 text-white" style="background: ${escapeHtml(primaryColor)};">
                                <small class="opacity-75 d-block">Saldo Pendiente</small>
                                <span class="fs-4 fw-bold font-mono-num d-block">$${financials.saldoPendienteUsd.toFixed(2)}</span>
                                <small class="opacity-90 font-mono-num">Bs. ${financials.saldoPendienteVes.toFixed(2)}</small>
                            </div>
                        </div>
                    </div>

                    <div class="d-flex justify-content-between align-items-center small text-muted pt-2 border-top flex-wrap gap-2">
                        <span>Total Bruto Acumulado: <strong class="font-mono-num text-dark">$${financials.totalAcumuladoUsd.toFixed(2)} USD</strong> (Bs. ${financials.totalAcumuladoVes.toFixed(2)})</span>
                        <span class="font-mono-num">Tasa Oficial BCV: Bs. ${rate.toFixed(2)} / USD</span>
                    </div>
                </div>

                <!-- Itemized Live Consumptions -->
                <div class="surface-card p-4 mb-4">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h3 class="h6 fw-bold mb-0 text-uppercase text-muted"><i class="bi bi-cup-hot me-2 text-primary"></i>Consumos y Servicios Cargados</h3>
                        <span class="badge bg-light text-dark border font-mono-num">${expenses.length} ítem(s)</span>
                    </div>

                    ${expenses.length === 0 ? `
                        <div class="surface-inset p-4 text-center text-muted small">
                            Aún no has cargado consumos extras en Restaurante, Bar o áreas del hotel.
                        </div>
                    ` : `
                        <div class="d-flex flex-column gap-2">
                            ${expenses.map(e => `
                                <div class="d-flex justify-content-between align-items-center surface-inset p-3 gap-2">
                                    <div>
                                        <div class="fw-semibold">${escapeHtml(e.description)}</div>
                                        <div class="small text-muted">
                                            ${e.department_name ? `<span class="badge bg-primary-subtle text-primary me-1">${escapeHtml(e.department_name)}</span>` : ''}
                                            ${new Date(e.created_at).toLocaleString('es-VE')}
                                        </div>
                                    </div>
                                    <div class="text-end font-mono-num flex-shrink-0">
                                        <strong class="text-dark d-block">$${Number(e.amount_usd).toFixed(2)}</strong>
                                        <small class="text-success">Bs. ${(Number(e.amount_usd) * rate).toFixed(2)}</small>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    `}
                </div>

                <!-- Abonos / Payments Applied -->
                ${payments.length > 0 ? `
                    <div class="surface-card p-4 mb-4">
                        <h3 class="h6 fw-bold mb-3 text-uppercase text-muted"><i class="bi bi-wallet2 me-2 text-success"></i>Abonos y Pagos Registrados</h3>
                        <div class="d-flex flex-column gap-2">
                            ${payments.map(p => `
                                <div class="d-flex justify-content-between align-items-center surface-inset p-3 gap-2">
                                    <div>
                                        <div class="fw-semibold">${escapeHtml(p.method_name)}</div>
                                        <small class="text-muted">
                                            ${p.reference_number ? `Ref: ${escapeHtml(p.reference_number)} &middot; ` : ''}
                                            ${p.status === 'PENDING_VALIDATION'
                                                ? '<span class="text-warning fw-semibold">En validación</span>'
                                                : '<span class="text-success fw-semibold">Confirmado</span>'}
                                        </small>
                                    </div>
                                    <strong class="text-success font-mono-num">- $${Number(p.amount_usd).toFixed(2)} USD</strong>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                ${waPhone ? `
                    <div class="text-center">
                        <a href="https://wa.me/${encodeURIComponent(waPhone)}?text=${encodeURIComponent(`Hola ${hotel.name}, soy ${stay.guest_name} (Hab. ${stay.room_number}) y consulto sobre mi cuenta digital.`)}" target="_blank" rel="noopener" class="btn btn-success fw-bold px-4">
                            <i class="bi bi-whatsapp me-2"></i>Contactar a Recepción por WhatsApp
                        </a>
                    </div>
                ` : ''}
            </div>
        `;

        const refreshBtn = container.querySelector('#btnRefreshGuestFolio');
        if (refreshBtn) {
            refreshBtn.onclick = async () => {
                refreshBtn.disabled = true;
                refreshBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>Sincronizando...`;
                try {
                    const updated = await this.fetchFolio(token);
                    this.paint(container, token, updated);
                } catch (e) {
                    UI.showToast(e.message, 'danger');
                    refreshBtn.disabled = false;
                    refreshBtn.innerHTML = `<i class="bi bi-arrow-clockwise me-1"></i>Actualizar`;
                }
            };
        }
    }
};
