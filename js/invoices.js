import * as db from './database.js';
import { dupKey, formatNumber, pad, computeTotals, parties } from './invoice-logic.js';
import { renderInvoices } from './pdf-generator.js';
import { modal, esc } from './ui.js';
import { download } from './csv.js';

export const DEFAULT_LEGAL = "Facture établie par auto-entrepreneur - Exonérée de TVA (Art. 91 CGI)";
export const getDateOpts = async () => ({ dateMi: (await db.get('settings', 'dateMi'))?.value || '15', dateFin: (await db.get('settings', 'dateFin'))?.value || 'last' });
export const dateSelectsHTML = o => `<div><label for="dm">Date des factures mi-mois</label><select id="dm"><option value="14"${o.dateMi === '14' ? ' selected' : ''}>le 14</option><option value="15"${o.dateMi === '15' ? ' selected' : ''}>le 15</option></select></div>
  <div><label for="df">Date des factures fin de mois</label><select id="df"><option value="last"${o.dateFin === 'last' ? ' selected' : ''}>dernier jour du mois</option><option value="14"${o.dateFin === '14' ? ' selected' : ''}>le 14 du mois suivant</option><option value="15"${o.dateFin === '15' ? ' selected' : ''}>le 15 du mois suivant</option></select></div>`;
export const getModel = async () => (await db.get('settings', 'model'))?.value || 'classique';
export const modelSelectHTML = m => `<div><label for="md">Modèle de facture</label><select id="md"><option value="classique"${m === 'classique' ? ' selected' : ''}>Classique (modèle actuel)</option><option value="pro"${m === 'pro' ? ' selected' : ''}>Pro</option></select></div>`;
export const getShowPeriod = async () => (await db.get('settings', 'showPeriod'))?.value || 'non';
export const getCity = async () => (await db.get('settings', 'city'))?.value || 'Casablanca';
export const getLegal = async () => (await db.get('settings', 'legal'))?.value ?? DEFAULT_LEGAL;

// Crée les factures : ignore les doublons, attribue des numéros chronologiques par entrepreneur et par mois.
// Le compteur est écrit AVANT la facture : un numéro attribué n'est jamais réutilisé, même après suppression.
export async function createInvoices(drafts, { model } = {}) {
  model = model || await getModel(); const showPeriod = await getShowPeriod();
  const legal = await getLegal(), city = await getCity(), all = await db.getAll('invoices');
  const keys = new Set(all.map(dupKey)), used = new Set(all.map(i => `${i.entrepreneurId}|${i.number}`));
  const created = [], skipped = [];
  for (const d of [...drafts].sort((a, b) => a.date.localeCompare(b.date))) {
    if (keys.has(dupKey(d))) { skipped.push(d); continue; }
    const [dy, dm] = d.date.split('-').map(Number), ck = `${d.entrepreneurId}|${dy}-${pad(dm)}`; // le numéro suit le mois de la DATE de facture
    let n = ((await db.get('counters', ck)) || { value: 0 }).value, number;
    do { n++; number = formatNumber(dy, dm, n); } while (used.has(`${d.entrepreneurId}|${number}`));
    await db.put('counters', { key: ck, value: n });
    created.push(await db.put('invoices', { ...d, number, legal, city, model, showPeriod }));
    keys.add(dupKey(d)); used.add(`${d.entrepreneurId}|${number}`);
  }
  return { created, skipped };
}

export async function deleteInvoice(inv) {
  const log = (await db.get('settings', 'deleteLog'))?.value || [];
  log.push({ at: new Date().toISOString(), number: inv.number, entrepreneur: `${inv.entrepreneur.prenom} ${inv.entrepreneur.nom}`, ice: inv.entrepreneur.ice, client: inv.client.nom, montant: inv.montant });
  await db.put('settings', { key: 'deleteLog', value: log });
  await db.del('invoices', inv.id);
}

export const pdfBlob = invs => new Blob([renderInvoices(invs)], { type: 'application/pdf' });
export const downloadPdf = (invs, name) => download(name, pdfBlob(invs), 'application/pdf');

export function showPdf(invs, name) {
  const url = URL.createObjectURL(pdfBlob(invs));
  const m = modal(invs.length > 1 ? `Aperçu — ${invs.length} factures` : `Aperçu — ${invs[0].number}`,
    `<iframe src="${url}" title="Aperçu PDF" style="width:100%;height:65vh;border:1px solid var(--line)"></iframe>
     <div class="foot"><button class="btn" id="x">Fermer</button><a class="btn p" href="${url}" download="${esc(name)}">Télécharger le PDF</a></div>`);
  m.el.style.maxWidth = '860px';
  m.el.querySelector('#x').onclick = () => { m.close(); setTimeout(() => URL.revokeObjectURL(url), 500); };
}

// Facture commerciale : série « FC-AAAA-MM-001 » (compteur par entrepreneur et par mois de la date de facture, jamais réutilisé).
export async function createCommercial({ e, c, date, lines, exonere, conditions, logoId, stockOut }) {
  const t = computeTotals(lines, { exonere }), [y, m] = date.split('-').map(Number), ck = `${e.id}|FC-${y}-${pad(m)}`;
  const used = new Set((await db.getAll('invoices')).filter(i => i.entrepreneurId === e.id).map(i => i.number));
  let n = ((await db.get('counters', ck)) || { value: 0 }).value, number;
  do { n++; number = formatNumber(y, m, n, 'FC'); } while (used.has(number));
  await db.put('counters', { key: ck, value: n });
  return db.put('invoices', { kind: 'commerciale', number, date, year: y, month: m, entrepreneurId: e.id, clientId: c.id, ...parties(e, c),
    lines: t.lines, exonere: !!exonere, totalHT: t.totalHT, tva: t.tva, totalTVA: t.totalTVA, totalTTC: t.totalTTC, montant: t.totalTTC,
    conditions: conditions || '', logoId: logoId || 'ae', stockOut: !!stockOut, legal: exonere ? await getLegal() : '', city: await getCity() });
}
