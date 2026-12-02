// Générateur PDF sans dépendance (Helvetica standard, A4, logo JPEG optionnel). Fonctionne hors ligne.
// Mise en page calquée sur le modèle de facture fourni par l'utilisateur.
import { fmtPlain, fmtDate, montantEnLettres } from './invoice-logic.js';
const W = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const CP = { '’':0x92,'‘':0x91,'“':0x93,'”':0x94,'–':0x96,'—':0x97,'…':0x85,'€':0x80,'œ':0x9c,'Œ':0x8c };
const tw = (s, size, bold) => { let w = 0; for (const ch of s) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? W[c - 32] : ('îïìíÎÏ'.includes(ch) ? 278 : ch === 'ç' ? 500 : 556); } return w * size / 1000 * (bold ? 1.05 : 1); };
const enc = s => { let o = ''; for (const ch of s.replace(/[\u202f\u00a0]/g, ' ')) { const c = ch.charCodeAt(0); o += c < 256 ? ch : (CP[ch] !== undefined ? String.fromCharCode(CP[ch]) : '?'); } return o.replace(/[\\()]/g, m => '\\' + m); };

// ---- logo JPEG (chargé une fois au démarrage par app.js) ----
let LOGO = null;
export function setLogo(bytes) {
  let i = 2, w = 0, h = 0;
  while (i < bytes.length) { if (bytes[i] !== 0xFF) { i++; continue; } const m = bytes[i + 1], len = (bytes[i + 2] << 8) + bytes[i + 3];
    if (m >= 0xC0 && m <= 0xC3) { h = (bytes[i + 5] << 8) + bytes[i + 6]; w = (bytes[i + 7] << 8) + bytes[i + 8]; break; } i += 2 + len; }
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && w && h) { let s = ''; for (let k = 0; k < bytes.length; k++) s += String.fromCharCode(bytes[k]); LOGO = { s, w, h }; }
}

class Doc {
  constructor() { this.pages = []; }
  add() { this.c = []; this.pages.push(this.c); }
  col(c) { return c.map(v => v.toFixed(3)).join(' '); }
  text(x, y, s, { size = 10, bold = false, italic = false, align = 'l', color = [0.1, 0.1, 0.1] } = {}) {
    s = String(s ?? ''); const w = tw(s, size, bold); if (align === 'r') x -= w; else if (align === 'c') x -= w / 2;
    this.c.push(`BT /${bold ? (italic ? 'F4' : 'F2') : (italic ? 'F3' : 'F1')} ${size} Tf ${this.col(color)} rg ${x.toFixed(2)} ${(842 - y).toFixed(2)} Td (${enc(s)}) Tj ET`);
  }
  rect(x, y, w, h, fill) { this.c.push(`${this.col(fill)} rg ${x} ${842 - y - h} ${w} ${h} re f`); }
  box(x, y, w, h, color, lw = 1) { this.c.push(`${this.col(color)} RG ${lw} w ${x} ${842 - y - h} ${w} ${h} re S`); }
  rrect(x, y, w, h, r, fill) {
    const Y = 842 - y - h, k = r * 0.5523;
    this.c.push(`${this.col(fill)} rg ${x + r} ${Y} m ${x + w - r} ${Y} l ${x + w - r + k} ${Y} ${x + w} ${Y + r - k} ${x + w} ${Y + r} c ${x + w} ${Y + h - r} l ${x + w} ${Y + h - r + k} ${x + w - r + k} ${Y + h} ${x + w - r} ${Y + h} c ${x + r} ${Y + h} l ${x + r - k} ${Y + h} ${x} ${Y + h - r + k} ${x} ${Y + h - r} c ${x} ${Y + r} l ${x} ${Y + r - k} ${x + r - k} ${Y} ${x + r} ${Y} c f`);
  }
  line(x1, y1, x2, y2, color = [0.88, 0.88, 0.88], lw = 1) { this.c.push(`${this.col(color)} RG ${lw} w ${x1} ${842 - y1} m ${x2} ${842 - y2} l S`); }
  image(x, y, w, h) { this.c.push(`q ${w} 0 0 ${h} ${x} ${842 - y - h} cm /Im1 Do Q`); }
  wrap(s, width, size, bold) {
    const out = [];
    for (const para of String(s ?? '').split('\n')) { let cur = ''; for (const w of para.split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (tw(t, size, bold) > width && cur) { out.push(cur); cur = w; } else cur = t; } out.push(cur); }
    return out;
  }
  build() {
    const o = [], n = this.pages.length, base = LOGO ? 8 : 7;
    o[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    o[2] = `<< /Type /Pages /Kids [${this.pages.map((_, i) => `${base + i * 2} 0 R`).join(' ')}] /Count ${n} >>`;
    ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'].forEach((f, i) => { o[3 + i] = `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`; });
    if (LOGO) o[7] = `<< /Type /XObject /Subtype /Image /Width ${LOGO.w} /Height ${LOGO.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${LOGO.s.length} >>\nstream\n${LOGO.s}\nendstream`;
    const res = `<< /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >>${LOGO ? ' /XObject << /Im1 7 0 R >>' : ''} >>`;
    this.pages.forEach((p, i) => {
      const s = p.join('\n');
      o[base + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources ${res} /Contents ${base + 1 + i * 2} 0 R >>`;
      o[base + 1 + i * 2] = `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
    });
    let out = '%PDF-1.4\n'; const off = [];
    for (let i = 1; i < o.length; i++) { off[i] = out.length; out += `${i} 0 obj\n${o[i]}\nendobj\n`; }
    const x = out.length;
    out += `xref\n0 ${o.length}\n0000000000 65535 f \n` + off.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${o.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    const u = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255; return u;
  }
}

const BLUE = [0.012, 0.239, 0.541], GREY = [0.33, 0.33, 0.33], BOX = [0.961, 0.961, 0.961], TXT = [0.12, 0.12, 0.12];

function page(d, v) {
  const e = v.entrepreneur, c = v.client, name = `${e.nom} ${e.prenom}`.trim();
  d.rect(0, 0, 595, 9, BLUE);
  if (LOGO) { const h = 61, w = h * LOGO.w / LOGO.h; d.image(56, 30, w, h); }
  d.text(297, 72, 'FACTURE', { size: 26, bold: true, align: 'c', color: BLUE });
  d.line(212, 84, 382, 84);
  d.text(258, 112, `N° ${v.number}`, { size: 9.5, color: [0.35, 0.35, 0.35] });
  d.text(525, 112, `Date: ${fmtDate(v.date)}`, { size: 9.5, align: 'r', color: [0.35, 0.35, 0.35] });

  d.rrect(57, 142, 212, 185, 9, BOX); d.rrect(326, 142, 212, 185, 9, BOX);
  d.text(70, 160, 'CLIENT', { size: 9.5, bold: true, color: BLUE }); d.text(339, 160, 'FACTURÉ PAR', { size: 9.5, bold: true, color: BLUE });
  d.text(70, 183, c.nom, { size: 9.5, color: TXT }); d.text(339, 183, name, { size: 9.5, color: TXT });
  d.wrap(c.adresse, 180, 9.5).slice(0, 3).forEach((l, i) => l && d.text(70, 211 + i * 14, l, { size: 9.5, color: TXT }));
  d.wrap(e.adresse, 180, 9.5).slice(0, 2).forEach((l, i) => l && d.text(339, 211 + i * 14, l, { size: 9.5, color: TXT }));
  if (c.ice) d.text(70, 291, `ICE: ${c.ice}`, { size: 9.5, color: TXT });
  if (e.cin) d.text(339, 249, `CNIE: ${e.cin}`, { size: 9.5, color: TXT });
  d.text(339, 268, `ICE: ${e.ice}`, { size: 9.5, color: TXT });

  d.text(57, 373, 'PRESTATIONS', { size: 12, bold: true, color: BLUE });
  d.rect(56, 383, 482, 29, BLUE);
  const hd = { size: 9, bold: true, color: [1, 1, 1], align: 'c' };
  d.text(70, 401, 'Description', { ...hd, align: 'l' }); d.text(358, 401, 'Quantité', hd); d.text(447, 401, 'Montant', hd);
  const lines = d.wrap(v.description, 250, 9.5);
  lines.forEach((l, i) => d.text(70, 432 + i * 13, l, { size: 9.5, color: TXT }));
  d.text(358, 432, `${String(v.jours).replace('.', ',')} jour(s)`, { size: 9.5, align: 'c', color: TXT });
  d.text(447, 432, `${fmtPlain(v.montant)} MAD`, { size: 9.5, bold: true, align: 'c', color: TXT });
  d.line(56, 474, 538, 474, [0.89, 0.89, 0.89], 1.5);
  d.text(395, 503, `TOTAL : ${fmtPlain(v.montant)} MAD`, { size: 14.5, bold: true, align: 'c', color: BLUE });
  d.text(57, 560, `Arrêtée à la somme de : ${montantEnLettres(v.montant)}`, { size: 9, bold: true, italic: true, color: GREY });
  d.text(297, 614, v.legal, { size: 8, italic: true, align: 'c', color: GREY });

  d.text(57, 671, `Fait à ${v.city || 'Casablanca'}, le ${fmtDate(v.date)}`, { size: 9.5, color: TXT });
  d.box(312, 657, 226, 100, [0.85, 0.85, 0.85]);
  d.text(425, 700, 'Signature', { size: 9.5, align: 'c', color: TXT });
  d.text(425, 744, name, { size: 9.5, bold: true, align: 'c', color: TXT });

  d.line(57, 785, 538, 785, [0.45, 0.58, 0.75], 1);
  const info = [`Auto-Entrepreneur : ${name}`, e.cin && `CNIE : ${e.cin}`, e.telephone && `Tél: ${e.telephone}`, `ICE: ${e.ice}`, e.identifiantFiscal && `IF: ${e.identifiantFiscal}`].filter(Boolean).join(' | ');
  d.text(297, 803, info, { size: 6.8, align: 'c', color: GREY });
  if (e.adresse) d.text(297, 812, `Adresse : ${e.adresse.replace(/\s*\n\s*/g, ' ')}`, { size: 6.8, align: 'c', color: GREY });
}

export function renderInvoices(invs) { const d = new Doc(); for (const v of invs) { d.add(); page(d, v); } return d.build(); }
