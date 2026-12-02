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
export const formatNumber = (y, m, n) => `F-${y}-${pad(m)}-${pad(n, 3)}`;
export const fmtMAD = n => { const [i, d] = Number(n).toFixed(2).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + d; };
export const fmtDate = s => s.split('-').reverse().join('/');
export const monthsRange = (y, m, count) => Array.from({ length: count }, (_, i) => { const t = (m - 1) + i; return { y: y + Math.floor(t / 12), m: (t % 12) + 1 }; });
export const parseMonth = v => { const [y, m] = String(v).split('-').map(Number); return { y, m }; };
const pick = (o, ks) => Object.fromEntries(ks.map(k => [k, o[k] ?? '']));

export function makeDrafts(e, c, g, y, m) {
  return periodsFor(g.type, y, m).map(p => ({
    entrepreneurId: e.id, clientId: c.id, groupId: g.id, year: y, month: m, slice: p.slice,
    periodStart: p.start, periodEnd: p.end, date: p.end, description: g.description,
    jours: Number(g.jours), montant: Number(g.montant), prixUnitaire: Math.round(g.montant / g.jours * 100) / 100,
    entrepreneur: pick(e, ['nom','prenom','ice','adresse','telephone','email','identifiantFiscal','numeroAE','cin','rib']),
    client: pick(c, ['nom','ice','adresse','telephone','email']),
  }));
}
