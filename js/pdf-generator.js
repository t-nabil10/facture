// Générateur PDF sans dépendance (Helvetica standard, A4). Fonctionne hors ligne.
import { fmtMAD, fmtDate } from './invoice-logic.js';
const W = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const CP = { '’':0x92,'‘':0x91,'“':0x93,'”':0x94,'–':0x96,'—':0x97,'…':0x85,'€':0x80,'œ':0x9c,'Œ':0x8c };
const tw = (s, size, bold) => { let w = 0; for (const ch of s) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? W[c - 32] : ('îïìí'.includes(ch) ? 278 : ch === 'ç' ? 500 : 556); } return w * size / 1000 * (bold ? 1.05 : 1); };
const enc = s => { let o = ''; for (const ch of s.replace(/[\u202f\u00a0]/g, ' ')) { const c = ch.charCodeAt(0); o += c < 256 ? ch : (CP[ch] !== undefined ? String.fromCharCode(CP[ch]) : '?'); } return o.replace(/[\\()]/g, m => '\\' + m); };

class Doc {
  constructor() { this.pages = []; }
  add() { this.c = []; this.pages.push(this.c); }
  col(c) { return c.map(v => v.toFixed(3)).join(' '); }
  text(x, y, s, { size = 10, bold = false, align = 'l', color = [0.09, 0.16, 0.23] } = {}) {
    s = String(s ?? ''); const w = tw(s, size, bold); if (align === 'r') x -= w; else if (align === 'c') x -= w / 2;
    this.c.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${this.col(color)} rg ${x.toFixed(2)} ${(842 - y).toFixed(2)} Td (${enc(s)}) Tj ET`);
  }
  rect(x, y, w, h, fill) { this.c.push(`${this.col(fill)} rg ${x} ${842 - y - h} ${w} ${h} re f`); }
  line(x1, y1, x2, y2, color = [0.87, 0.89, 0.91]) { this.c.push(`${this.col(color)} RG 0.6 w ${x1} ${842 - y1} m ${x2} ${842 - y2} l S`); }
  wrap(s, width, size, bold) {
    const out = [];
    for (const para of String(s ?? '').split('\n')) { let cur = ''; for (const w of para.split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (tw(t, size, bold) > width && cur) { out.push(cur); cur = w; } else cur = t; } out.push(cur); }
    return out;
  }
  build() {
    const o = [], n = this.pages.length;
    o[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    o[2] = `<< /Type /Pages /Kids [${this.pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${n} >>`;
    o[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    o[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    this.pages.forEach((p, i) => {
      const s = p.join('\n');
      o[5 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`;
      o[6 + i * 2] = `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
    });
    let out = '%PDF-1.4\n'; const off = [];
    for (let i = 1; i < o.length; i++) { off[i] = out.length; out += `${i} 0 obj\n${o[i]}\nendobj\n`; }
    const x = out.length;
    out += `xref\n0 ${o.length}\n0000000000 65535 f \n` + off.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${o.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    const u = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255; return u;
  }
}

const A = [0.06, 0.46, 0.43], G = [0.4, 0.45, 0.5];

function page(d, v) {
  const e = v.entrepreneur, c = v.client, nm = `${e.prenom} ${e.nom}`.trim();
  d.rect(0, 0, 595, 8, A);
  d.text(40, 55, nm.toUpperCase(), { size: 16, bold: true });
  d.text(555, 55, 'FACTURE', { size: 22, bold: true, align: 'r', color: A });
  d.text(555, 74, `N° ${v.number}`, { size: 11, bold: true, align: 'r' });
  d.text(555, 90, `Date : ${fmtDate(v.date)}`, { size: 10, align: 'r', color: G });

  let y = 135; d.text(40, y, 'ÉMETTEUR', { size: 8, bold: true, color: G });
  const em = [e.adresse, `ICE : ${e.ice}`, e.identifiantFiscal && `IF : ${e.identifiantFiscal}`, e.numeroAE && `N° auto-entrepreneur : ${e.numeroAE}`, e.cin && `CIN : ${e.cin}`, e.telephone && `Tél : ${e.telephone}`, e.email];
  for (const l of em) if (l) for (const w of d.wrap(l, 240, 10)) { y += 14; d.text(40, y, w); }

  const cl = [c.adresse, c.ice && `ICE : ${c.ice}`, c.telephone && `Tél : ${c.telephone}`, c.email].filter(Boolean).flatMap(l => d.wrap(l, 215, 10));
  d.rect(315, 120, 240, 40 + cl.length * 14, [0.96, 0.97, 0.98]);
  d.text(327, 138, 'FACTURÉ À', { size: 8, bold: true, color: G });
  let cy = 154; for (const w of d.wrap(c.nom, 215, 11, true)) { d.text(327, cy, w, { size: 11, bold: true }); cy += 14; }
  for (const l of cl) { d.text(327, cy, l); cy += 14; }

  const period = `Période : du ${fmtDate(v.periodStart)} au ${fmtDate(v.periodEnd)}`;
  d.text(40, 300, period, { size: 11, bold: true });
  d.rect(40, 318, 515, 24, A);
  const hd = { size: 9, bold: true, color: [1, 1, 1] };
  d.text(48, 334, 'Description', hd); d.text(380, 334, 'Quantité', { ...hd, align: 'r' }); d.text(470, 334, 'Prix unitaire', { ...hd, align: 'r' }); d.text(547, 334, 'Montant (MAD)', { ...hd, align: 'r' });
  let ry = 362; const lines = d.wrap(v.description, 255, 10);
  lines.forEach((l, i) => d.text(48, ry + i * 14, l));
  d.text(48, ry + lines.length * 14, period.replace('Période : ', ''), { size: 9, color: G });
  d.text(380, ry, `${String(v.jours).replace('.', ',')} j`, { align: 'r' });
  d.text(470, ry, fmtMAD(v.prixUnitaire), { align: 'r' });
  d.text(547, ry, fmtMAD(v.montant), { align: 'r' });
  ry += (lines.length + 1) * 14 + 8; d.line(40, ry, 555, ry);
  d.rect(340, ry + 16, 215, 34, A);
  d.text(352, ry + 38, 'TOTAL', { size: 11, bold: true, color: [1, 1, 1] });
  d.text(547, ry + 38, `${fmtMAD(v.montant)} MAD`, { size: 13, bold: true, align: 'r', color: [1, 1, 1] });
  if (e.rib) d.text(40, ry + 38, `Règlement par virement — RIB : ${e.rib}`, { size: 9, color: G });

  d.line(40, 760, 555, 760);
  d.wrap(v.legal, 515, 8).slice(0, 6).forEach((l, i) => d.text(40, 774 + i * 11, l, { size: 8, color: G }));
}

export function renderInvoices(invs) { const d = new Doc(); for (const v of invs) { d.add(); page(d, v); } return d.build(); }
