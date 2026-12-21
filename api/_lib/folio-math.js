import crypto from 'node:crypto';

export function round2(n) {
    const val = Number(n || 0);
    return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function generateGuestToken() {
    return 'fol_' + crypto.randomBytes(12).toString('hex');
}

/**
 * Single Source of Truth for booking, live consumptions, partial deposits/payments,
 * checkout debt balance, and guest digital portal state transitions.
 */
export function computeBookingFinancials(booking, expenses = [], payments = [], invoices = [], bcvRate = 40.0) {
    const rate = Math.max(0.01, Number(bcvRate || 40.0));
    const hospedajeUsd = round2(booking?.total_amount_usd || 0);
    const consumosUsd = round2(expenses.reduce((acc, e) => acc + Number(e.amount_usd || 0), 0));
    const totalAcumuladoUsd = round2(hospedajeUsd + consumosUsd);

    const validPayments = payments.filter(p => p.status !== 'REJECTED');
    const validatedPayments = payments.filter(p => p.status === 'VALIDATED');
    const pendingValidationPayments = payments.filter(p => p.status === 'PENDING_VALIDATION');

    // Backwards-compatibility: bookings.deposit_usd historically stored initial deposit + non-invoice POS payments.
    // Any portion of deposit_usd not represented in non-invoice guest_payments rows is treated as legacy initial deposit.
    const nonInvoiceNonRejectedSum = round2(
        validPayments
            .filter(p => !p.invoice_id)
            .reduce((acc, p) => acc + Number(p.amount_usd || 0), 0)
    );
    const legacyExtraDepositUsd = Math.max(0, round2(Number(booking?.deposit_usd || 0) - nonInvoiceNonRejectedSum));

    const pagadoValidadoUsd = round2(
        validatedPayments.reduce((acc, p) => acc + Number(p.amount_usd || 0), 0) + legacyExtraDepositUsd
    );
    const pendienteValidacionUsd = round2(
        pendingValidationPayments.reduce((acc, p) => acc + Number(p.amount_usd || 0), 0)
    );
    const totalAbonadoUsd = round2(pagadoValidadoUsd + pendienteValidacionUsd);

    const activeInvoices = invoices.filter(inv => inv.payment_status !== 'VOIDED' && inv.payment_status !== 'REFUNDED');
    const hasPaidInvoice = activeInvoices.some(inv => inv.payment_status === 'PAID');
    const hasCreditInvoice = activeInvoices.some(inv => inv.payment_status === 'CREDIT' || inv.payment_status === 'PENDING');
    const hasVoidedOrRefundedOnly = invoices.length > 0 && activeInvoices.length === 0;

    const saldoPendienteUsd = (hasPaidInvoice && !hasCreditInvoice)
        ? 0
        : Math.max(0, round2(totalAcumuladoUsd - totalAbonadoUsd));

    let portalMode = 'ACTIVE_FOLIO';
    if (booking?.status === 'CANCELLED') {
        portalMode = 'CANCELLED';
    } else if (booking?.status === 'CHECKED_OUT') {
        if (!hasCreditInvoice && saldoPendienteUsd <= 0.01 && (hasPaidInvoice || hasVoidedOrRefundedOnly || totalAbonadoUsd >= totalAcumuladoUsd - 0.01)) {
            portalMode = 'RATING_READY';
        } else {
            portalMode = 'CHECKED_OUT_BALANCE';
        }
    }

    return {
        hospedajeUsd,
        consumosUsd,
        totalAcumuladoUsd,
        pagadoValidadoUsd,
        pendienteValidacionUsd,
        totalAbonadoUsd,
        saldoPendienteUsd,
        bcvRate: rate,
        totalAcumuladoVes: round2(totalAcumuladoUsd * rate),
        saldoPendienteVes: round2(saldoPendienteUsd * rate),
        hasPaidInvoice,
        hasCreditInvoice,
        portalMode
    };
}
