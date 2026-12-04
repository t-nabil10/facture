import * as db from './database.js';
import { esc, toast, confirmDlg, modal } from './ui.js';
import { MONTHS, fmtMAD, fmtDate, pad } from './invoice-logic.js';
import { deleteInvoice, showPdf, downloadPdf } from './invoices.js';
import { restockInvoice, askRestock } from './stock.js';
import { toCSV, download } from './csv.js';

const nm = i => `${i.entrepreneur.nom} ${i.entrepreneur.prenom}`.trim();
const low = s => String(s ?? '').toLowerCase();

export async function renderHistory(root) {
  let all = [], f = {};
  const load = async () => { all = (await db.getAll('invoices')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); };
  await load();
  root.innerHTML = `<div class="filters">
    <select id="fe" aria-label="Entrepreneur"></select><input id="fei" placeholder="ICE entrepreneur">
    <input id="fc" placeholder="Client"><input id="fci" placeholder="ICE client">
    <input id="fm" type="month" aria-label="Mois"><input id="fn" placeholder="N° de facture"></div>
    <div class="bar"><button class="btn" id="csv">Exporter CSV</button><button class="btn" id="pdf">PDF des résultats</button><button class="btn" id="cnt">Compteurs</button><span id="count" style="color:var(--muted)"></span></div>
    <div class="tw" id="list"></div>`;
  const $ = id => root.querySelector('#' + id);
  const filtered = () => all.filter(i => (!f.e || i.entrepreneurId === f.e) && (!f.ei || i.entrepreneur.ice.includes(f.ei)) && (!f.c || low(i.client.nom).includes(low(f.c)))
    && (!f.ci || (i.client.ice || '').includes(f.ci)) && (!f.m || `${i.year}-${pad(i.month)}` === f.m) && (!f.n || low(i.number).includes(low(f.n))));
  const fillEnt = () => { const seen = new Map(all.map(i => [i.entrepreneurId, nm(i)])); $('fe').innerHTML = '<option value="">Tous les entrepreneurs</option>' + [...seen].map(([id, n]) => `<option value="${id}"${f.e === id ? ' selected' : ''}>${esc(n)}</option>`).join(''); };
  const draw = () => {
    const rows = filtered(); $('count').textContent = `${rows.length} facture(s)`;
    $('list').innerHTML = rows.length ? `<table style="min-width:1000px"><thead><tr><th>N°</th><th>Entrepreneur</th><th>ICE entr.</th><th>Client</th><th>ICE client</th><th>Mois</th><th>Année</th><th>Montant</th><th>Créée le</th><th></th></tr></thead><tbody>` +
      rows.map(i => `<tr><td>${esc(i.number)}</td><td>${esc(nm(i))}</td><td>${esc(i.entrepreneur.ice)}</td><td>${esc(i.client.nom)}</td><td>${esc(i.client.ice)}</td><td>${MONTHS[i.month - 1]}</td><td>${i.year}</td><td>${fmtMAD(i.montant)}</td><td>${fmtDate(i.createdAt.slice(0, 10))}</td>
        <td class="act"><button class="btn s" data-v="${i.id}">Consulter</button> <button class="btn s" data-p="${i.id}">Télécharger</button> <button class="btn s d" data-d="${i.id}">Supprimer</button></td></tr>`).join('') + '</tbody></table>'
      : `<div class="empty">${all.length ? 'Aucune facture ne correspond aux filtres.' : 'Aucune facture générée pour le moment.'}</div>`;
  };
  fillEnt(); draw();
  const map = { fe: 'e', fei: 'ei', fc: 'c', fci: 'ci', fm: 'm', fn: 'n' };
  root.querySelector('.filters').addEventListener('input', e => { f[map[e.target.id]] = e.target.value.trim(); draw(); });
  $('list').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const inv = all.find(i => i.id === (b.dataset.v || b.dataset.p || b.dataset.d));
    if (b.dataset.v) showPdf([inv], `${inv.number}.pdf`);
    if (b.dataset.p) downloadPdf([inv], `${inv.number}.pdf`);
    if (b.dataset.d && await confirmDlg(`Supprimer la facture ${inv.number} ? L'opération sera journalisée et ce numéro ne sera jamais réattribué.`)) {
      if (inv.stockOut && await askRestock(inv)) await restockInvoice(inv);
      await deleteInvoice(inv); await load(); fillEnt(); draw(); toast('Facture supprimée (journalisée).');
    }
  };
  $('csv').onclick = () => {
    const rows = filtered().map(i => ({ number: i.number, ent: nm(i), ei: i.entrepreneur.ice, cl: i.client.nom, ci: i.client.ice, mois: MONTHS[i.month - 1], an: i.year, montant: Number(i.montant).toFixed(2), cree: i.createdAt.slice(0, 10) }));
    if (!rows.length) return toast('Rien à exporter.', true);
    download('historique-factures.csv', toCSV(rows, [['number', 'Numéro'], ['ent', 'Entrepreneur'], ['ei', 'ICE entrepreneur'], ['cl', 'Client'], ['ci', 'ICE client'], ['mois', 'Mois'], ['an', 'Année'], ['montant', 'Montant MAD'], ['cree', 'Date de création']].map(([key, label]) => ({ key, label }))));
  };
  $('pdf').onclick = () => { const r = filtered().slice().sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number)); r.length ? showPdf(r, `factures_${r.length}.pdf`) : toast('Aucune facture à inclure.', true); };
  $('cnt').onclick = async () => {
    const names = new Map(all.map(i => [i.entrepreneurId, nm(i)])); (await db.getAll('entrepreneurs')).forEach(e => names.set(e.id, `${e.nom} ${e.prenom}`.trim()));
    const cs = (await db.getAll('counters')).sort((a, b) => a.key.localeCompare(b.key));
    modal('Compteurs de numérotation', cs.length ? `<div class="tw"><table style="min-width:0"><thead><tr><th>Entrepreneur</th><th>Mois</th><th>Dernier n°</th></tr></thead><tbody>${cs.map(c => { const [id, ym] = c.key.split('|'); return `<tr><td>${esc(names.get(id) || id)}</td><td>${ym}</td><td>${String(c.value).padStart(3, '0')}</td></tr>`; }).join('')}</tbody></table></div><div class="foot"><button class="btn" onclick="this.closest('.ov').remove()">Fermer</button></div>` : '<p>Aucun compteur.</p><div class="foot"><button class="btn" onclick="this.closest(\'.ov\').remove()">Fermer</button></div>');
  };
}
