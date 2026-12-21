// Scannable QR Code SVG Generator (ISO/IEC 18004 Byte Mode, ECC-M, Versions 1-10) + WhatsApp & Print Pass Helpers
import { UI } from './ui.js';

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
}

function rsComputeEC(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
        const factor = data[i] ^ res[0];
        res.copyWithin(0, 1);
        res[ecCount - 1] = 0;
        if (factor !== 0) {
            for (let j = 0; j < ecCount; j++) {
                res[j] ^= gfMul(gen[j + 1], factor);
            }
        }
    }
    return res;
}

// [version, dataCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCenters] for ECC Level M
const QR_M_SPECS = [
    null,
    [1, 16, 10, 1, 16, 0, 0, []],
    [2, 28, 16, 1, 28, 0, 0, [6, 18]],
    [3, 44, 26, 1, 44, 0, 0, [6, 22]],
    [4, 64, 18, 2, 32, 0, 0, [6, 26]],
    [5, 86, 24, 2, 43, 0, 0, [6, 30]],
    [6, 108, 16, 4, 27, 0, 0, [6, 34]],
    [7, 124, 18, 4, 31, 0, 0, [6, 22, 38]],
    [8, 154, 22, 2, 38, 2, 39, [6, 24, 42]],
    [9, 182, 22, 3, 36, 2, 37, [6, 26, 46]],
    [10, 216, 26, 4, 43, 1, 44, [6, 28, 50]]
];

const REMAINDER_BITS = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];

function chooseVersionM(byteLen) {
    // Byte mode header = 4 mode bits + (v < 10 ? 8 : 16) count bits + 8*byteLen + 4 terminator bits
    for (let v = 1; v <= 10; v++) {
        const capacityBits = QR_M_SPECS[v][1] * 8;
        const countBits = v < 10 ? 8 : 16;
        const neededBits = 4 + countBits + byteLen * 8;
        if (neededBits <= capacityBits) return QR_M_SPECS[v];
    }
    throw new Error('URL demasiado larga para código QR compacto.');
}

function encodeCodewords(bytes, spec) {
    const [version, dataCap, ecPerBlock, g1B, g1D, g2B, g2D] = spec;
    const bits = [];
    const pushBits = (val, len) => {
        for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, version < 10 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = dataCap * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
        let byte = 0;
        for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
        data.push(byte);
    }

    const pads = [0xec, 0x11];
    let padIdx = 0;
    while (data.length < dataCap) {
        data.push(pads[padIdx % 2]);
        padIdx++;
    }

    // Split blocks & compute RS ECC
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < g1B; b++) {
        const slice = Uint8Array.from(data.slice(offset, offset + g1D));
        dataBlocks.push(slice);
        ecBlocks.push(rsComputeEC(slice, ecPerBlock));
        offset += g1D;
    }
    for (let b = 0; b < g2B; b++) {
        const slice = Uint8Array.from(data.slice(offset, offset + g2D));
        dataBlocks.push(slice);
        ecBlocks.push(rsComputeEC(slice, ecPerBlock));
        offset += g2D;
    }

    // Interleave data then ECC codewords
    const finalBytes = [];
    const maxDataLen = Math.max(g1D, g2D);
    for (let i = 0; i < maxDataLen; i++) {
        for (const blk of dataBlocks) {
            if (i < blk.length) finalBytes.push(blk[i]);
        }
    }
    for (let i = 0; i < ecPerBlock; i++) {
        for (const ec of ecBlocks) finalBytes.push(ec[i]);
    }

    const finalBits = [];
    for (const byte of finalBytes) {
        for (let bit = 7; bit >= 0; bit--) finalBits.push((byte >> bit) & 1);
    }
    for (let r = 0; r < REMAINDER_BITS[version]; r++) finalBits.push(0);
    return finalBits;
}

function bchFormatBits(mask) {
    // ECC Level M = 00 -> 5-bit data = (00 << 3) | mask = mask
    const data = mask & 0b111;
    let d = data << 10;
    const poly = 0b10100110111;
    for (let i = 14; i >= 10; i--) {
        if ((d >> i) & 1) d ^= (poly << (i - 10));
    }
    return ((data << 10) | d) ^ 0b101010000010010;
}

function bchVersionBits(version) {
    let d = version << 12;
    const poly = 0b1111100100101;
    for (let i = 17; i >= 12; i--) {
        if ((d >> i) & 1) d ^= (poly << (i - 12));
    }
    return (version << 12) | d;
}

function evaluatePenalty(mat, size) {
    let score = 0;
    // Rule 1: 5+ adjacent same-color modules
    for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
            if (mat[r][c] === mat[r][c - 1]) {
                run++;
                if (run === 5) score += 3;
                else if (run > 5) score += 1;
            } else run = 1;
        }
    }
    for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
            if (mat[r][c] === mat[r - 1][c]) {
                run++;
                if (run === 5) score += 3;
                else if (run > 5) score += 1;
            } else run = 1;
        }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
            const v = mat[r][c];
            if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
        }
    }
    // Rule 3: finder-like pattern 1011101 + 4 zeros
    const p1 = '10111010000';
    const p2 = '00001011101';
    for (let i = 0; i < size; i++) {
        let rowStr = '';
        let colStr = '';
        for (let j = 0; j < size; j++) {
            rowStr += mat[i][j] ? '1' : '0';
            colStr += mat[j][i] ? '1' : '0';
        }
        for (let idx = 0; idx <= size - 11; idx++) {
            if (rowStr.slice(idx, idx + 11) === p1 || rowStr.slice(idx, idx + 11) === p2) score += 40;
            if (colStr.slice(idx, idx + 11) === p1 || colStr.slice(idx, idx + 11) === p2) score += 40;
        }
    }
    // Rule 4: dark ratio balance
    let dark = 0;
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) if (mat[r][c]) dark++;
    }
    const pct = (dark * 100) / (size * size);
    const k = Math.floor(Math.abs(pct - 50) / 5);
    score += k * 10;
    return score;
}

const MASK_FNS = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

function escapeXml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export const QRService = {
    generateMatrix(text) {
        const bytes = new TextEncoder().encode(String(text));
        const spec = chooseVersionM(bytes.length);
        const version = spec[0];
        const alignCenters = spec[7];
        const size = version * 4 + 17;
        const codeBits = encodeCodewords(bytes, spec);

        const base = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
        const isReserved = Array.from({ length: size }, () => new Uint8Array(size));

        const setFunc = (r, c, val) => {
            if (r < 0 || r >= size || c < 0 || c >= size) return;
            base[r][c] = val ? 1 : 0;
            isReserved[r][c] = 1;
        };

        const placeFinder = (top, left) => {
            for (let r = -1; r <= 7; r++) {
                for (let c = -1; c <= 7; c++) {
                    const rr = top + r;
                    const cc = left + c;
                    if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
                    const inSep = r === -1 || r === 7 || c === -1 || c === 7;
                    const dark = !inSep && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
                    setFunc(rr, cc, dark);
                }
            }
        };

        placeFinder(0, 0);
        placeFinder(0, size - 7);
        placeFinder(size - 7, 0);

        // Alignment patterns
        for (const cr of alignCenters) {
            for (const cc of alignCenters) {
                if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) continue;
                for (let dr = -2; dr <= 2; dr++) {
                    for (let dc = -2; dc <= 2; dc++) {
                        const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
                        setFunc(cr + dr, cc + dc, dark);
                    }
                }
            }
        }

        // Timing patterns
        for (let i = 8; i < size - 8; i++) {
            const dark = i % 2 === 0;
            if (!isReserved[6][i]) setFunc(6, i, dark);
            if (!isReserved[i][6]) setFunc(i, 6, dark);
        }

        // Dark module & Reserve format / version areas
        setFunc(size - 8, 8, true);
        for (let i = 0; i < 9; i++) {
            if (i !== 6) {
                isReserved[8][i] = 1;
                isReserved[i][8] = 1;
            }
        }
        for (let i = 0; i < 8; i++) {
            isReserved[8][size - 1 - i] = 1;
            if (size - 1 - i !== size - 8) isReserved[size - 1 - i][8] = 1;
        }
        if (version >= 7) {
            const vBits = bchVersionBits(version);
            for (let i = 0; i < 18; i++) {
                const bit = (vBits >> i) & 1;
                const a = size - 11 + (i % 3);
                const b = Math.floor(i / 3);
                setFunc(b, a, bit);
                setFunc(a, b, bit);
            }
        }

        // Data placement zigzag
        let bitIdx = 0;
        let upward = true;
        for (let col = size - 1; col > 0; col -= 2) {
            if (col === 6) col--;
            for (let step = 0; step < size; step++) {
                const r = upward ? size - 1 - step : step;
                for (let dc = 0; dc < 2; dc++) {
                    const c = col - dc;
                    if (!isReserved[r][c]) {
                        base[r][c] = bitIdx < codeBits.length ? codeBits[bitIdx++] : 0;
                    }
                }
            }
            upward = !upward;
        }

        // Evaluate 8 mask candidates and keep lowest penalty
        let bestMask = 0;
        let bestScore = Infinity;
        let bestMat = null;

        for (let mask = 0; mask < 8; mask++) {
            const cand = base.map((row, r) => {
                const out = new Uint8Array(size);
                for (let c = 0; c < size; c++) {
                    const v = row[c] & 1;
                    out[c] = isReserved[r][c] ? v : (MASK_FNS[mask](r, c) ? (v ^ 1) : v);
                }
                return out;
            });

            const fmt = bchFormatBits(mask);
            for (let i = 0; i < 15; i++) {
                const bit = (fmt >> i) & 1;
                if (i < 6) cand[i][8] = bit;
                else if (i < 8) cand[i + 1][8] = bit;
                else cand[size - 15 + i][8] = bit;

                if (i < 8) cand[8][size - 1 - i] = bit;
                else if (i < 9) cand[8][15 - i] = bit;
                else cand[8][14 - i] = bit;
            }

            const score = evaluatePenalty(cand, size);
            if (score < bestScore) {
                bestScore = score;
                bestMask = mask;
                bestMat = cand;
            }
        }

        return { matrix: bestMat, size, version, mask: bestMask };
    },

    toSvg(text, options = {}) {
        const { size: pxSize = 220, fg = '#0F4C4C', bg = '#FFFFFF' } = options;
        const { matrix, size } = this.generateMatrix(text);
        const quiet = 4;
        const fullSize = size + quiet * 2;

        let paths = '';
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (matrix[r][c]) {
                    paths += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`;
                }
            }
        }

        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fullSize} ${fullSize}" width="${pxSize}" height="${pxSize}" role="img" aria-label="Código QR de acceso a cuenta digital del huésped" shape-rendering="crispEdges"><rect width="${fullSize}" height="${fullSize}" fill="${escapeXml(bg)}"/><g fill="${escapeXml(fg)}">${paths}</g></svg>`;
    },

    buildGuestUrl(token) {
        if (!token) return window.location.origin;
        return `${window.location.origin}/?estadia=${encodeURIComponent(token)}`;
    },

    normalizePhoneForWa(phone) {
        const digits = String(phone || '').replace(/\D/g, '');
        if (!digits) return '';
        if (digits.startsWith('0') && digits.length >= 10) return '58' + digits.substring(1);
        if (digits.length === 10 && digits.startsWith('4')) return '58' + digits;
        return digits;
    },

    buildWhatsAppUrl({ phone, guestName, hotelName, roomNumber, url }) {
        const waNum = this.normalizePhoneForWa(phone);
        const msg = `Hola ${guestName || 'estimado huésped'}, ¡bienvenido a ${hotelName || 'nuestro establecimiento'}! Desde este enlace puedes consultar en tiempo real tus reservas, consumos y tu Factura Digital de la Habitación ${roomNumber || ''}: ${url}`;
        return waNum
            ? `https://wa.me/${encodeURIComponent(waNum)}?text=${encodeURIComponent(msg)}`
            : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    },

    printPass({ hotel, guestName, roomNumber, checkInDate, checkOutDate, url }) {
        const primary = hotel?.primary_color || '#0F4C4C';
        const svgMarkup = this.toSvg(url, { size: 220, fg: primary, bg: '#FFFFFF' });
        const hotelName = escapeXml(hotel?.name || 'Establecimiento Hotelero');
        const safeGuest = escapeXml(guestName || 'Huésped');
        const safeRoom = escapeXml(roomNumber || '');
        const safeDates = `${escapeXml(checkInDate || '')} al ${escapeXml(checkOutDate || '')}`;
        const safeUrl = escapeXml(url);

        const htmlDoc = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Pase Digital Huésped - Hab. ${safeRoom}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #FAF7F2; color: #161616; margin: 0; padding: 24px; display: flex; justify-content: center; }
  .pass-card { background: #fff; border: 2px solid ${escapeXml(primary)}; border-radius: 16px; max-width: 360px; width: 100%; padding: 24px; text-align: center; box-shadow: 0 8px 24px rgba(0,0,0,.08); }
  .badge { display: inline-block; background: ${escapeXml(primary)}; color: #fff; font-weight: 700; padding: 4px 12px; border-radius: 999px; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; }
  h1 { font-size: 20px; margin: 12px 0 4px; color: ${escapeXml(primary)}; }
  .meta { font-size: 13px; color: #4a5568; margin-bottom: 14px; line-height: 1.4; }
  .qr-box { padding: 12px; border: 1px dashed #cbd5e1; border-radius: 12px; display: inline-block; background: #fff; margin: 8px 0 12px; }
  .url-text { font-family: monospace; font-size: 10px; color: #64748b; word-break: break-all; margin-top: 8px; }
  .hint { font-size: 12px; color: #334155; margin: 6px 0 0; }
  @media print { body { background: #fff; padding: 0; } .pass-card { box-shadow: none; } }
</style>
</head>
<body>
  <div class="pass-card">
    <div class="badge">${hotelName}</div>
    <h1>Habitación ${safeRoom}</h1>
    <div class="meta"><strong>${safeGuest}</strong><br>${safeDates}</div>
    <div class="qr-box">${svgMarkup}</div>
    <p class="hint"><strong>Escanea para ver tu Cuenta Digital en Vivo</strong><br>Consumos, reservas y calificación de servicio</p>
    <div class="url-text">${safeUrl}</div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 180); };</script>
</body>
</html>`;

        const win = window.open('', '_blank', 'width=460,height=640');
        if (win) {
            win.document.open();
            win.document.write(htmlDoc);
            win.document.close();
        } else {
            UI.showToast('Permite ventanas emergentes para imprimir o usa el enlace directo.', 'warning');
        }
    },

    openPassModal({ hotel, guestName, guestPhone, roomNumber, checkInDate, checkOutDate, token }) {
        if (!token) {
            UI.showToast('Esta estadía aún no posee un enlace digital asignado.', 'warning');
            return;
        }
        const url = this.buildGuestUrl(token);
        const waUrl = this.buildWhatsAppUrl({
            phone: guestPhone,
            guestName,
            hotelName: hotel?.name,
            roomNumber,
            url
        });
        const qrSvg = this.toSvg(url, {
            size: 210,
            fg: hotel?.primary_color || '#0F4C4C',
            bg: '#FFFFFF'
        });

        UI.showModal({
            title: `Pase Digital & QR · Hab. ${roomNumber || ''}`,
            bodyHtml: `
                <div class="text-center">
                    <p class="small text-muted mb-3">
                        Comparte este QR o enlace directo por WhatsApp con <strong>${escapeXml(guestName || 'el huésped')}</strong> para que consulte sus consumos y Factura Digital en tiempo real.
                    </p>
                    <div class="d-inline-block p-3 bg-white border rounded-3 shadow-sm mb-3">
                        ${qrSvg}
                    </div>
                    <div class="mb-3">
                        <span class="badge bg-primary-subtle text-primary border border-primary-subtle px-3 py-2">
                            <i class="bi bi-door-closed me-1"></i>Hab. ${escapeXml(roomNumber || '-')} &middot; ${escapeXml(checkInDate || '')} al ${escapeXml(checkOutDate || '')}
                        </span>
                    </div>
                    <div class="input-group input-group-sm mb-3">
                        <input type="text" class="form-control font-mono-num" id="guestPassUrlInput" value="${escapeXml(url)}" readonly>
                        <button class="btn btn-outline-primary" type="button" id="btnCopyGuestPassUrl">
                            <i class="bi bi-clipboard me-1"></i>Copiar
                        </button>
                    </div>
                    <div class="d-grid gap-2 d-sm-flex justify-content-center">
                        <a href="${escapeXml(waUrl)}" target="_blank" rel="noopener" class="btn btn-success fw-bold">
                            <i class="bi bi-whatsapp me-1"></i>Enviar por WhatsApp (1 Clic)
                        </a>
                        <button type="button" class="btn btn-outline-dark fw-bold" id="btnPrintGuestQr">
                            <i class="bi bi-printer-fill me-1"></i>Imprimir Tarjeta QR
                        </button>
                        <a href="${escapeXml(url)}" target="_blank" rel="noopener" class="btn btn-outline-primary">
                            <i class="bi bi-box-arrow-up-right me-1"></i>Abrir Vista
                        </a>
                    </div>
                </div>
            `,
            footerButtons: [{ text: 'Cerrar', class: 'btn-secondary', dismiss: true }]
        });

        setTimeout(() => {
            const copyBtn = document.getElementById('btnCopyGuestPassUrl');
            if (copyBtn) {
                copyBtn.onclick = async () => {
                    const inp = document.getElementById('guestPassUrlInput');
                    try {
                        await navigator.clipboard.writeText(url);
                    } catch {
                        if (inp) { inp.select(); document.execCommand('copy'); }
                    }
                    UI.showToast('Enlace del huésped copiado al portapapeles.', 'success');
                };
            }
            const printBtn = document.getElementById('btnPrintGuestQr');
            if (printBtn) {
                printBtn.onclick = () => this.printPass({ hotel, guestName, roomNumber, checkInDate, checkOutDate, url });
            }
        }, 60);
    }
};
