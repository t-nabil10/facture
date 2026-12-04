// Module Stock : catalogue d'articles, entrées/sorties, inventaire, historique, valorisation (CMP).
import * as db from './database.js';
import { esc, toast, modal, confirmDlg } from './ui.js';
import { timeline, stockStatus, MOVE_LABELS } from './stock-logic.js';
import { download, toCSV } from './csv.js';
import { fmtMAD, fmtDate } from './invoice-logic.js';

const RATES = [20, 14, 10, 7, 0];
const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const num = v => Number(String(v).replace(',', '.'));
const fq = n => String(Number(n)).replace('.', ',');

export async function stockData() {
  const [arts, moves] = await Promise.all([db.getAll('articles'), db.getAll('stockMoves')]);
  return arts.sort((a, b) => a.designation.localeCompare(b.designation)).map(a => ({ a, ...timeline(a, moves) }));
}
export async function stockMap() { return Object.fromEntries((await stockData()).map(x => [x.a.id, { qty: x.qty, cmp: x.cmp, unite: x.a.unite }])); }

// Sorties automatiques d'une facture commerciale (1 mouvement par ligne liée à un article).
export async function applyInvoiceStock(inv) {
  for (const l of inv.lines) if (l.articleId) await db.put('stockMoves', { articleId: l.articleId, type: 'sortie', qty: -Number(l.quantite), date: inv.date, source: 'facture', invoiceId: inv.id, invoiceNumber: inv.number, note: `Facture ${inv.number}` });
}
export async function restockInvoice(inv) {
  const map = await stockMap();
  for (const l of inv.lines) if (l.articleId && map[l.articleId]) await db.put('stockMoves', { articleId: l.articleId, type: 'retour', qty: Number(l.quantite), coutUnitaire: map[l.articleId].cmp, date: today(), source: 'annulation', invoiceNumber: inv.number, note: `Facture ${inv.number} supprimée` });
}
export function askRestock(inv) {
  return new Promise(res => {
    const m = modal('Stock', `<p>La facture ${esc(inv.number)} avait sorti des articles du stock. Les remettre en stock ?</p><div class="foot"><button class="btn" data-x="0">Ne pas remettre</button><button class="btn p" data-x="1">Remettre en stock</button></div>`);
    m.el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (b) { m.close(); res(b.dataset.x === '1'); } });
  });
}

function formModal(title, fields, init = {}, okLabel = 'Enregistrer') {
  return new Promise(res => {
    const m = modal(title, `<form id="mf"><div class="fg">${fields.map(f => `<div class="${f.full ? 'full' : ''}"><label for="mf_${f.k}">${esc(f.label)}${f.req ? ' *' : ''}</label>${f.options ? `<select id="mf_${f.k}">${f.options.map(o => `<option value="${esc(o.v)}">${esc(o.l)}</option>`).join('')}</select>` : `<input id="mf_${f.k}" type="${f.type || 'text'}" ${f.step ? `step="${f.step}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''}>`}</div>`).join('')}</div>
      <div class="err" id="mferr" role="alert"></div><div class="foot"><button type="button" class="btn" id="mfc">Annuler</button><button class="btn p">${esc(okLabel)}</button></div></form>`);
    fields.forEach(f => { const el = m.el.querySelector('#mf_' + f.k); if (init[f.k] !== undefined) el.value = init[f.k]; });
    const done = v => { m.close(); res(v); }, err = t => { m.el.querySelector('#mferr').textContent = t; };
    m.el.querySelector('#mfc').onclick = () => done(null);
    m.el.querySelector('#mf').onsubmit = e => {
      e.preventDefault(); const v = {};
      for (const f of fields) { const raw = m.el.querySelector('#mf_' + f.k).value.trim(); v[f.k] = f.type === 'number' ? (raw === '' ? '' : num(raw)) : raw; }
      for (const f of fields) {
        if (f.req && (v[f.k] === '' || Number.isNaN(v[f.k]))) return err(`« ${f.label} » est obligatoire.`);
        if (f.type === 'number' && v[f.k] !== '' && (Number.isNaN(v[f.k]) || (f.min !== undefined && v[f.k] < f.min))) return err(`« ${f.label} » : valeur invalide.`);
        const bad = f.check && f.check(v[f.k], v); if (bad) return err(bad);
      }
      done(v);
    };
  });
}

export async function renderStock(root) {
  let data = await stockData(), q = '', fs = 'all';
  root.innerHTML = `<div class="stats" id="ss"></div>
    <div class="bar"><input class="grow" id="q" type="search" placeholder="Rechercher un article (référence ou désignation)…" aria-label="Rechercher"><select id="fs" style="width:auto" aria-label="Filtre"><option value="all">Tous les articles</option><option value="alert">En alerte ou rupture</option></select>
      <button class="btn p" id="addA">Ajouter un article</button><button class="btn" id="inv">Inventaire</button><button class="btn" id="exp">Exporter CSV</button></div><div class="tw" id="list"></div>`;
  const $ = id => root.querySelector('#' + id);
  const reload = async () => { data = await stockData(); draw(); };
  const BADGE = { ok: ['OK', 'ok'], bas: ['Stock bas', 'warn'], rupture: ['Rupture', 'warn'] };

  function draw() {
    const valCout = data.reduce((s, x) => s + x.valeur, 0), valVente = data.reduce((s, x) => s + Math.max(x.qty, 0) * (Number(x.a.prixVente) || 0), 0), alertes = data.filter(x => stockStatus(x.qty, x.a.seuil) !== 'ok').length;
    const st = (n, l) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`;
    $('ss').innerHTML = st(data.length, 'Articles') + st(fmtMAD(valCout) + ' MAD', 'Valeur du stock (coût moyen)') + st(fmtMAD(valVente) + ' MAD', 'Valeur de vente HT') + st(alertes, 'En alerte ou rupture');
    const n = q.toLowerCase(), rows = data.filter(x => (!n || `${x.a.ref || ''} ${x.a.designation}`.toLowerCase().includes(n)) && (fs === 'all' || stockStatus(x.qty, x.a.seuil) !== 'ok'));
    $('list').innerHTML = rows.length ? `<table style="min-width:900px"><thead><tr><th>Réf.</th><th>Désignation</th><th style="text-align:right">Stock</th><th style="text-align:right">Coût moyen</th><th style="text-align:right">Valeur</th><th style="text-align:right">Prix vente HT</th><th>Statut</th><th></th></tr></thead><tbody>` +
      rows.map(x => { const s = stockStatus(x.qty, x.a.seuil), [lb, cl] = BADGE[s]; return `<tr><td>${esc(x.a.ref)}</td><td>${esc(x.a.designation)}</td><td style="text-align:right;white-space:nowrap"><b>${fq(x.qty)}</b> ${esc(x.a.unite)}</td><td style="text-align:right;white-space:nowrap">${fmtMAD(x.cmp)}</td><td style="text-align:right;white-space:nowrap">${fmtMAD(x.valeur)}</td><td style="text-align:right;white-space:nowrap">${fmtMAD(x.a.prixVente || 0)}</td><td class="${cl}" style="white-space:nowrap">${lb}</td>
        <td class="act"><button class="btn s" data-in="${x.a.id}">Entrée</button> <button class="btn s" data-out="${x.a.id}">Sortie</button> <button class="btn s" data-h="${x.a.id}">Historique</button> <button class="btn s" data-e="${x.a.id}">Modifier</button> <button class="btn s d" data-d="${x.a.id}">Supprimer</button></td></tr>`; }).join('') + '</tbody></table>'
      : `<div class="empty">${data.length ? 'Aucun article ne correspond.' : 'Aucun article. Cliquez sur « Ajouter un article » pour créer votre catalogue.'}</div>`;
  }
  draw();
  $('q').oninput = e => { q = e.target.value.trim(); draw(); }; $('fs').onchange = e => { fs = e.target.value; draw(); };

  const articleFields = cur => [
    { k: 'ref', label: 'Référence', check: v => v && data.some(x => x.a.id !== cur?.id && (x.a.ref || '').toLowerCase() === v.toLowerCase()) ? 'Cette référence existe déjà.' : '' },
    { k: 'designation', label: 'Désignation', req: true, full: true }, { k: 'unite', label: 'Unité', req: true },
    { k: 'prixVente', label: 'Prix de vente HT (MAD)', type: 'number', step: '0.01', min: 0, req: true },
    { k: 'tva', label: 'TVA', options: RATES.map(r => ({ v: r, l: r + ' %' })) },
    { k: 'prixAchat', label: "Prix d'achat par défaut (MAD)", type: 'number', step: '0.01', min: 0 },
    { k: 'seuil', label: "Seuil d'alerte (quantité)", type: 'number', step: '0.001', min: 0 }];
  async function editArticle(cur) {
    const v = await formModal(cur ? "Modifier l'article" : 'Nouvel article', articleFields(cur), cur ? { ...cur } : { unite: 'pièce', tva: 20, seuil: 0, prixAchat: 0 }); if (!v) return;
    v.tva = Number(v.tva); await db.put('articles', { ...(cur || {}), ...v }); await reload(); toast(cur ? 'Article modifié.' : 'Article ajouté.');
  }
  async function move(x, type) {
    const sortie = type === 'sortie';
    const v = await formModal(`${sortie ? 'Sortie' : 'Entrée'} — ${x.a.designation}`, [
      { k: 'date', label: 'Date', type: 'date', req: true }, { k: 'qty', label: `Quantité (${x.a.unite})`, type: 'number', step: '0.001', min: 0, req: true, check: v => v > 0 ? '' : 'La quantité doit être supérieure à 0.' },
      ...(sortie ? [] : [{ k: 'coutUnitaire', label: "Coût d'achat unitaire (MAD)", type: 'number', step: '0.01', min: 0, req: true }]),
      { k: 'note', label: sortie ? 'Motif (vente, casse, usage interne…)' : 'Note (fournisseur, bon de livraison…)', full: true }],
      { date: today(), coutUnitaire: x.a.prixAchat || x.cmp || 0 });
    if (!v) return;
    if (sortie && v.qty > x.qty && !(await confirmDlg(`Stock disponible : ${fq(x.qty)} ${x.a.unite}. Le stock deviendra négatif. Continuer ?`, 'Continuer'))) return;
    await db.put('stockMoves', { articleId: x.a.id, type, qty: sortie ? -v.qty : v.qty, date: v.date, note: v.note, source: 'manuel', ...(sortie ? {} : { coutUnitaire: v.coutUnitaire }) });
    await reload(); toast(sortie ? 'Sortie enregistrée.' : 'Entrée enregistrée.');
  }
  function history(x) {
    const rows = [...x.rows].reverse();
    const m = modal(`Historique — ${x.a.designation}`, `<p>Stock : <b>${fq(x.qty)} ${esc(x.a.unite)}</b> · Coût moyen : <b>${fmtMAD(x.cmp)} MAD</b> · Valeur : <b>${fmtMAD(x.valeur)} MAD</b></p>
      <div class="tw">${rows.length ? `<table style="min-width:560px"><thead><tr><th>Date</th><th>Type</th><th>Détail</th><th style="text-align:right">Qté</th><th style="text-align:right">Stock après</th></tr></thead><tbody>${rows.map(r => `<tr><td>${fmtDate(r.date)}</td><td>${MOVE_LABELS[r.type] || r.type}</td><td>${esc(r.note || '')}${r.type === 'entree' && r.coutUnitaire !== undefined ? ` (coût ${fmtMAD(r.coutUnitaire)})` : ''}</td><td style="text-align:right" class="${r.qty < 0 ? 'warn' : 'ok'}">${r.qty > 0 ? '+' : ''}${fq(r.qty)}</td><td style="text-align:right">${fq(r.qtyAfter)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucun mouvement.</div>'}</div>
      <div class="foot"><button class="btn" id="hx">Fermer</button></div>`);
    m.el.style.maxWidth = '760px'; m.el.querySelector('#hx').onclick = m.close;
  }
  function inventory() {
    if (!data.length) return toast("Ajoutez d'abord des articles.", true);
    const m = modal('Inventaire', `<p style="color:var(--muted)">Saisissez la quantité comptée. Laissez vide pour ne rien changer. Les écarts créent des mouvements « Inventaire ».</p>
      <div class="fg"><div><label for="idt">Date de l'inventaire</label><input id="idt" type="date" value="${today()}"></div></div>
      <div class="tw" style="margin-top:10px"><table style="min-width:520px"><thead><tr><th>Article</th><th style="text-align:right">Théorique</th><th style="width:130px">Compté</th><th style="text-align:right">Écart</th></tr></thead><tbody>${data.map(x => `<tr data-id="${x.a.id}" data-q="${x.qty}"><td>${esc(x.a.designation)}</td><td style="text-align:right">${fq(x.qty)} ${esc(x.a.unite)}</td><td><input type="number" step="0.001" min="0" class="ic" aria-label="Quantité comptée"></td><td class="ie" style="text-align:right">—</td></tr>`).join('')}</tbody></table></div>
      <div class="foot"><button class="btn" id="ix">Annuler</button><button class="btn p" id="iok">Valider l'inventaire</button></div>`);
    m.el.style.maxWidth = '720px'; m.el.querySelector('#ix').onclick = m.close;
    m.el.addEventListener('input', e => { if (!e.target.classList.contains('ic')) return; const tr = e.target.closest('tr'), c = e.target.value; const d = c === '' ? null : Math.round((num(c) - Number(tr.dataset.q)) * 1000) / 1000; const td = tr.querySelector('.ie'); td.textContent = d === null ? '—' : (d > 0 ? '+' : '') + fq(d); td.className = 'ie ' + (d ? (d < 0 ? 'warn' : 'ok') : ''); td.style.textAlign = 'right'; });
    m.el.querySelector('#iok').onclick = async () => {
      const date = m.el.querySelector('#idt').value || today(); let n = 0;
      for (const tr of m.el.querySelectorAll('tbody tr')) { const c = tr.querySelector('.ic').value; if (c === '') continue; const diff = Math.round((num(c) - Number(tr.dataset.q)) * 1000) / 1000; if (!diff) continue;
        await db.put('stockMoves', { articleId: tr.dataset.id, type: 'inventaire', qty: diff, date, source: 'manuel', note: `Inventaire du ${fmtDate(date)} : compté ${fq(num(c))}` }); n++; }
      m.close(); await reload(); toast(n ? `Inventaire enregistré : ${n} écart(s) corrigé(s).` : 'Inventaire : aucun écart.');
    };
  }

  $('addA').onclick = () => editArticle(); $('inv').onclick = inventory;
  $('exp').onclick = () => { if (!data.length) return toast('Rien à exporter.', true);
    download(`stock-${today()}.csv`, toCSV(data.map(x => ({ ref: x.a.ref, d: x.a.designation, u: x.a.unite, q: x.qty, c: x.cmp.toFixed(2), v: x.valeur.toFixed(2), p: Number(x.a.prixVente || 0).toFixed(2), s: x.a.seuil, st: BADGE[stockStatus(x.qty, x.a.seuil)][0] })),
      [['ref', 'Référence'], ['d', 'Désignation'], ['u', 'Unité'], ['q', 'Stock'], ['c', 'Coût moyen'], ['v', 'Valeur au coût'], ['p', 'Prix de vente HT'], ['s', "Seuil d'alerte"], ['st', 'Statut']].map(([key, label]) => ({ key, label })))); };
  $('list').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const id = b.dataset.in || b.dataset.out || b.dataset.h || b.dataset.e || b.dataset.d, x = data.find(r => r.a.id === id);
    if (b.dataset.in) move(x, 'entree'); if (b.dataset.out) move(x, 'sortie'); if (b.dataset.h) history(x); if (b.dataset.e) editArticle(x.a);
    if (b.dataset.d) {
      if (x.rows.length) return toast("Suppression impossible : cet article a des mouvements de stock (historique conservé). Mettez son stock à zéro par un inventaire.", true);
      if (await confirmDlg(`Supprimer l'article « ${x.a.designation} » ?`)) { await db.del('articles', x.a.id); await reload(); toast('Article supprimé.'); }
    }
  };
}
