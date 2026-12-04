// Logique pure (sans DOM ni base) : périodes, clés anti-doublon, numéros, montants.
export const MONTHS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
export const pad = (n, l = 2) => String(n).padStart(l, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

// montant du groupe = montant PAR facture ; jours = nombre de jours PAR facture.
export function periodsFor(type, y, m) {
  const L = new Date(y, m, 0).getDate();
  const mi = { slice: 'mi', start: iso(y, m, 1), end: iso(y, m, 15) };
  const fin = { slice: 'fin', start: iso(y, m, 16), end: iso(y, m, L) };
  const un = { slice: 'unique', start: iso(y, m, 1), end: iso(y, m, L) };
  return ({ 'mi-fin': [mi, fin], mi: [mi], fin: [fin], unique: [un] })[type] || [];
}
export const dupKey = d => [d.entrepreneurId, d.clientId, d.groupId, d.year, d.month, d.slice].join('|');
export const formatNumber = (y, m, n, prefix = 'F') => `${prefix}-${y}-${pad(m)}-${pad(n, 3)}`;
export const fmtMAD = n => { const [i, d] = Number(n).toFixed(2).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + d; };
export const fmtDate = s => s.split('-').reverse().join('/');
export const monthsRange = (y, m, count) => Array.from({ length: count }, (_, i) => { const t = (m - 1) + i; return { y: y + Math.floor(t / 12), m: (t % 12) + 1 }; });
export const parseMonth = v => { const [y, m] = String(v).split('-').map(Number); return { y, m }; };
const pick = (o, ks) => Object.fromEntries(ks.map(k => [k, o[k] ?? '']));

// Date de facture : mi-mois = le 14 ou le 15 ; fin de mois = dernier jour, ou le 14/15 du mois suivant.
export function invoiceDate(slice, y, m, { dateMi = '15', dateFin = 'last' } = {}) {
  if (slice === 'mi') return iso(y, m, Number(dateMi));
  if (dateFin === 'last') return iso(y, m, new Date(y, m, 0).getDate());
  return iso(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, Number(dateFin));
}

export function makeDrafts(e, c, g, y, m, opt = {}) {
  return periodsFor(g.type, y, m).map(p => ({
    entrepreneurId: e.id, clientId: c.id, groupId: g.id, year: y, month: m, slice: p.slice,
    periodStart: p.start, periodEnd: p.end, date: invoiceDate(p.slice, y, m, opt), description: g.description,
    jours: Number(g.jours), montant: Number(g.montant), prixUnitaire: Math.round(g.montant / g.jours * 100) / 100,
    entrepreneur: pick(e, ['nom','prenom','ice','adresse','telephone','email','identifiantFiscal','numeroAE','cin','rib']),
    client: pick(c, ['nom','ice','adresse','telephone','email']),
  }));
}

export const fmtPlain = n => Number(n).toFixed(2);

// Montant en lettres (français), ex. 3000 -> "TROIS MILLE dirhams"
const U = ['zéro','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze','treize','quatorze','quinze','seize','dix-sept','dix-huit','dix-neuf'];
const T = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
function b100(n, fin) {
  if (n < 20) return U[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7) return 'soixante' + (u === 1 ? ' et ' : '-') + U[10 + u];
  if (t === 9) return 'quatre-vingt-' + U[10 + u];
  if (t === 8) return u ? 'quatre-vingt-' + U[u] : (fin ? 'quatre-vingts' : 'quatre-vingt');
  return u === 0 ? T[t] : T[t] + (u === 1 ? ' et ' : '-') + U[u];
}
function b1000(n, fin) {
  const h = Math.floor(n / 100), r = n % 100;
  if (!h) return b100(r, fin);
  if (h === 1) return 'cent' + (r ? ' ' + b100(r, fin) : '');
  return U[h] + ' cent' + (r ? ' ' + b100(r, fin) : (fin ? 's' : ''));
}
export function enLettres(n) {
  if (n === 0) return 'zéro';
  const m = Math.floor(n / 1e6), k = Math.floor((n % 1e6) / 1000), r = n % 1000, out = [];
  if (m) out.push(b1000(m, false) + ' million' + (m > 1 ? 's' : ''));
  if (k) out.push(k === 1 ? 'mille' : b1000(k, false) + ' mille');
  if (r) out.push(b1000(r, true));
  return out.join(' ');
}
export function montantEnLettres(amount) {
  const t = Math.round(Number(amount) * 100), dh = Math.floor(t / 100), c = t % 100;
  let s = enLettres(dh).toUpperCase() + (dh > 1 ? ' dirhams' : ' dirham');
  if (c) s += ' et ' + enLettres(c).toUpperCase() + (c > 1 ? ' centimes' : ' centime');
  return s;
}

// ---- Facture commerciale : articles, TVA par ligne, HT / TVA par taux / TTC ----
export const parties = (e, c) => ({ entrepreneur: pick(e, ['nom','prenom','ice','adresse','telephone','email','identifiantFiscal','numeroAE','cin','rib']), client: pick(c, ['nom','ice','adresse','telephone','email']) });
const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
// Chaque ligne : HT = quantité x prix HT (arrondi 2 déc.). TVA calculée par taux sur la base HT de ce taux. TTC = HT + TVA.
export function computeTotals(lines, { exonere = false } = {}) {
  const ls = lines.map(l => ({ ...l, totalHT: r2(l.quantite * l.prixHT) }));
  const totalHT = r2(ls.reduce((s, l) => s + l.totalHT, 0)), by = {};
  if (!exonere) for (const l of ls) { const k = Number(l.tva) || 0; by[k] = r2((by[k] || 0) + l.totalHT); }
  const tva = Object.keys(by).map(Number).sort((a, b) => b - a).map(rate => ({ rate, base: by[rate], amount: r2(by[rate] * rate / 100) }));
  const totalTVA = r2(tva.reduce((s, t) => s + t.amount, 0));
  return { lines: ls, totalHT, tva, totalTVA, totalTTC: r2(totalHT + totalTVA) };
}
