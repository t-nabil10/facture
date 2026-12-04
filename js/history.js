import * as db from './database.js';
import { esc, toast, confirmDlg, modal } from './ui.js';
import { MONTHS, fmtMAD, fmtDate, pad, payStatus, STATUS_LABELS, solde } from './invoice-logic.js';
import { deleteInvoice, showPdf, downloadPdf } from './invoices.js';
import { restockInvoice, askRestock } from './stock.js';
import { openPayments, openAvoir, editSimple } from './invoice-actions.js';
import { setPrefill } from './commercial.js';
import { toCSV, download } from './csv.js';

const nm = i => `${i.entrepreneur.nom} ${i.entrepreneur.prenom || ''}`.trim();
const low = s => String(s ?? '').toLowerCase();

export async function renderHistory(root) {
  let all = [], f = {};
  const load = async () => { all = (await db.getAll('invoices')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); };
  await load();
  root.innerHTML = `<div class="filters">
    <select id="fe" aria-label="Entrepreneur"></select><input id="fei" placeholder="ICE entrepreneur">
    <input id="fc" placeholder="Client"><input id="fci" placeholder="ICE client">
    <input id="fm" type="month" aria-label="Mois"><input id="fn" placeholder="N° de facture">
    <select id="fs" aria-label="Statut"><option value="">Tous les statuts</option>${Object.entries(STATUS_LABELS).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
    <div class="bar"><button class="btn" id="csv">Exporter CSV</button><button class="btn" id="pdf">PDF des résultats</button><button class="btn" id="cnt">Compteurs</button><span id="count" style="color:var(--muted)"></span></div>
    <div class="tw" id="list"></div>`;
  const $ = id => root.querySelector('#' + id);
  const st = i => payStatus(i, all);
  const filtered = () => all.filter(i => (!f.e || i.entrepreneurId === f.e) && (!f.ei || i.entrepreneur.ice.includes(f.ei)) && (!f.c || low(i.client.nom).includes(low(f.c)))
    && (!f.ci || (i.client.ice || '').includes(f.ci)) && (!f.m || `${i.year}-${pad(i.month)}` === f.m) && (!f.n || low(i.number).includes(low(f.n))) && (!f.s || st(i) === f.s));
  const fillEnt = () => { const seen = new Map(all.map(i => [i.entrepreneurId, nm(i)])); $('fe').innerHTML = '<option value="">Tous les entrepreneurs</option>' + [...seen].map(([id, n]) => `<option value="${id}"${f.e === id ? ' selected' : ''}>${esc(n)}</option>`).join(''); };
  const draw = () => {
    const rows = filtered(), reste = rows.filter(i => i.kind !== 'avoir').reduce((s, i) => s + solde(i, all).reste, 0);
    $('count').textContent = `${rows.length} document(s) · Reste à encaisser sur la sélection : ${fmtMAD(reste)} MAD`;
    $('list').innerHTML = rows.length ? `<table class="nw" style="min-width:1400px"><thead><tr><th>N°</th><th>Entrepreneur</th><th>ICE entr.</th><th>Client</th><th>ICE client</th><th>Mois</th><th>Année</th><th style="text-align:right">Montant</th><th style="text-align:right">Reste</th><th>Statut</th><th>Créée le</th><th></th></tr></thead><tbody>` +
      rows.map(i => { const s = st(i), [lb, cl] = STATUS_LABELS[s];
        return `<tr><td>${esc(i.number)}</td><td>${esc(nm(i))}</td><td>${esc(i.entrepreneur.ice)}</td><td>${esc(i.client.nom)}</td><td>${esc(i.client.ice)}</td><td>${MONTHS[i.month - 1]}</td><td>${i.year}</td><td style="text-align:right;white-space:nowrap" class="${i.kind === 'avoir' ? 'warn' : ''}">${fmtMAD(i.montant)}</td><td style="text-align:right;white-space:nowrap">${i.kind === 'avoir' ? '—' : fmtMAD(solde(i, all).reste)}</td><td class="${cl}" style="white-space:nowrap">${lb}</td><td>${fmtDate(i.createdAt.slice(0, 10))}</td>
        <td class="act"><button class="btn s" data-v="${i.id}">Consulter</button> ${i.kind === 'avoir' ? '' : `<button class="btn s" data-pay="${i.id}">Paiements</button> `}<button class="btn s" data-more="${i.id}">Plus ▾</button></td></tr>`; }).join('') + '</tbody></table>'
      : `<div class="empty">${all.length ? 'Aucun document ne correspond aux filtres.' : 'Aucune facture générée pour le moment.'}</div>`;
  };
  const reload = async () => { await load(); fillEnt(); draw(); };
  fillEnt(); draw();
  const map = { fe: 'e', fei: 'ei', fc: 'c', fci: 'ci', fm: 'm', fn: 'n', fs: 's' };
  root.querySelector('.filters').addEventListener('input', e => { f[map[e.target.id]] = e.target.value.trim(); draw(); });

  async function remove(inv) {
    if (all.some(a => a.kind === 'avoir' && a.avoirDe === inv.id)) return toast("Supprimez d'abord les avoirs liés à cette facture.", true);
    if (!(await confirmDlg(`Supprimer ${inv.number} ? L'opération sera journalisée et ce numéro ne sera jamais réattribué.`))) return;
    if (inv.stockOut && await askRestock(inv)) await restockInvoice(inv);
    await deleteInvoice(inv); await reload(); toast('Supprimé (journalisé).');
  }
  function more(inv) {
    const m = modal(inv.number, `<div style="display:grid;gap:8px"><button class="btn" data-a="dl">Télécharger le PDF</button><button class="btn" data-a="sh">Partager (WhatsApp, e-mail…)</button>
      ${inv.kind === 'avoir' ? '' : '<button class="btn" data-a="ed">Modifier la facture</button><button class="btn" data-a="av">Créer un avoir</button>'}<button class="btn d" data-a="rm">Supprimer</button><button class="btn" data-a="x">Fermer</button></div>`);
    m.el.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; m.close();
      if (a === 'dl') downloadPdf([inv], `${inv.number}.pdf`); if (a === 'sh') showPdf([inv], `${inv.number}.pdf`); if (a === 'rm') remove(inv);
      if (a === 'av') openAvoir(inv.id, reload);
      if (a === 'ed') {
        if (all.some(x => x.kind === 'avoir' && x.avoirDe === inv.id)) return toast('Cette facture a un avoir : modification impossible (supprimez l\'avoir d\'abord).', true);
        if (inv.kind === 'commerciale') { setPrefill({ mode: 'edit', id: inv.id }); location.hash = '#commerciale'; } else editSimple(inv.id, reload);
      }
    });
  }
  $('list').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const id = b.dataset.v || b.dataset.pay || b.dataset.more, inv = all.find(i => i.id === id);
    if (b.dataset.v) showPdf([inv], `${inv.number}.pdf`); if (b.dataset.pay) openPayments(inv.id, reload); if (b.dataset.more) more(inv);
  };
  $('csv').onclick = () => {
    const rows = filtered().map(i => ({ number: i.number, ent: nm(i), ei: i.entrepreneur.ice, cl: i.client.nom, ci: i.client.ice, mois: MONTHS[i.month - 1], an: i.year, montant: Number(i.montant).toFixed(2), reste: i.kind === 'avoir' ? '' : solde(i, all).reste.toFixed(2), statut: STATUS_LABELS[st(i)][0], ech: i.echeance || '', cree: i.createdAt.slice(0, 10) }));
    if (!rows.length) return toast('Rien à exporter.', true);
    download('historique-factures.csv', toCSV(rows, [['number', 'Numéro'], ['ent', 'Entrepreneur'], ['ei', 'ICE entrepreneur'], ['cl', 'Client'], ['ci', 'ICE client'], ['mois', 'Mois'], ['an', 'Année'], ['montant', 'Montant MAD'], ['reste', 'Reste à payer'], ['statut', 'Statut'], ['ech', 'Échéance'], ['cree', 'Date de création']].map(([key, label]) => ({ key, label }))));
  };
  $('pdf').onclick = () => { const r = filtered().slice().sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number)); r.length ? showPdf(r, `documents_${r.length}.pdf`) : toast('Aucun document à inclure.', true); };
  $('cnt').onclick = async () => {
    const names = new Map(all.map(i => [i.entrepreneurId, nm(i)])); (await db.getAll('entrepreneurs')).forEach(e => names.set(e.id, `${e.nom} ${e.prenom || ''}`.trim()));
    const cs = (await db.getAll('counters')).sort((a, b) => a.key.localeCompare(b.key));
    const m = modal('Compteurs de numérotation', cs.length ? `<div class="tw"><table style="min-width:0"><thead><tr><th>Entrepreneur</th><th>Série / mois</th><th>Dernier n°</th></tr></thead><tbody>${cs.map(c => { const [id, ym] = c.key.split('|'); return `<tr><td>${esc(names.get(id) || id)}</td><td>${esc(ym)}</td><td>${String(c.value).padStart(3, '0')}</td></tr>`; }).join('')}</tbody></table></div><div class="foot"><button class="btn" id="cx">Fermer</button></div>` : '<p>Aucun compteur.</p><div class="foot"><button class="btn" id="cx">Fermer</button></div>');
    m.el.querySelector('#cx').onclick = m.close;
  };
}
