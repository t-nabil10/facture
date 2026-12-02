import * as db from './database.js';
import { dupKey, formatNumber, pad } from './invoice-logic.js';
import { renderInvoices } from './pdf-generator.js';
import { modal, esc } from './ui.js';
import { download } from './csv.js';

export const DEFAULT_LEGAL = "Auto-entrepreneur — Dispensé de TVA (article 91-IV du CGI, chiffre d'affaires inférieur au seuil légal). Paiement à réception de la facture. Toute somme non payée à l'échéance pourra donner lieu à des pénalités de retard.";
export const getLegal = async () => (await db.get('settings', 'legal'))?.value ?? DEFAULT_LEGAL;

// Crée les factures : ignore les doublons, attribue des numéros chronologiques par entrepreneur et par mois.
// Le compteur est écrit AVANT la facture : un numéro attribué n'est jamais réutilisé, même après suppression.
export async function createInvoices(drafts) {
  const legal = await getLegal(), all = await db.getAll('invoices');
  const keys = new Set(all.map(dupKey)), used = new Set(all.map(i => `${i.entrepreneurId}|${i.number}`));
  const created = [], skipped = [];
  for (const d of [...drafts].sort((a, b) => a.date.localeCompare(b.date))) {
    if (keys.has(dupKey(d))) { skipped.push(d); continue; }
    const ck = `${d.entrepreneurId}|${d.year}-${pad(d.month)}`;
    let n = ((await db.get('counters', ck)) || { value: 0 }).value, number;
    do { n++; number = formatNumber(d.year, d.month, n); } while (used.has(`${d.entrepreneurId}|${number}`));
    await db.put('counters', { key: ck, value: n });
    created.push(await db.put('invoices', { ...d, number, legal }));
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
