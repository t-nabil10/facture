import * as db from './database.js';
import { esc, toast, confirmDlg } from './ui.js';
import { stockMap, applyInvoiceStock } from './stock.js';
import { computeTotals, fmtPlain, montantEnLettres } from './invoice-logic.js';
import { createCommercial, showPdf } from './invoices.js';

const RATES = [20, 14, 10, 7, 0];
const full = e => `${e.nom} ${e.prenom}`.trim();
const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

export async function renderCommercial(root) {
  const es = (await db.getAll('entrepreneurs')).sort((a, b) => full(a).localeCompare(full(b))), cs = (await db.getAll('clients')).sort((a, b) => a.nom.localeCompare(b.nom));
  if (!es.length || !cs.length) {
    const li = (n, l, h) => `<li class="${n ? 'ok' : 'warn'}">${n ? '✓' : '✗'} <b>${n}</b> ${l} ${n ? '' : `— <a href="#${h}">ajouter</a>`}</li>`;
    root.innerHTML = `<div class="card"><p><b>Il manque encore des éléments pour créer une facture commerciale :</b></p><ul style="list-style:none;padding:0;line-height:2">${li(es.length, 'entrepreneur(s)', 'entrepreneurs')}${li(cs.length, 'client(s)', 'clients')}</ul></div>`; return;
  }
  const logos = (await db.get('settings', 'logos'))?.value || [];
  const arts = (await db.getAll('articles')).sort((a, b) => a.designation.localeCompare(b.designation)), sm = await stockMap();
  root.innerHTML = `<form class="card" id="f"><div class="fg">
    <div><label for="e">Émetteur (entrepreneur)</label><select id="e">${es.map(e => `<option value="${e.id}">${esc(full(e))}</option>`).join('')}</select></div>
    <div><label for="c">Client</label><select id="c">${cs.map(c => `<option value="${c.id}">${esc(c.nom)}</option>`).join('')}</select></div>
    <div><label for="d">Date de facture</label><input id="d" type="date" value="${today()}" required></div>
    <div><label for="x">TVA</label><select id="x"><option value="tva">Soumis à TVA (taux par article)</option><option value="exo">Exonéré de TVA (auto-entrepreneur)</option></select></div>
    <div class="full"><label for="lg">Logo</label><select id="lg">${logos.map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}<option value="ae">Logo auto-entrepreneur</option><option value="none">Aucun logo</option></select></div>
    ${arts.length ? '<div class="full"><label class="chk"><input type="checkbox" id="sk" checked> Sortir automatiquement du stock les articles du catalogue (décochez pour cette facture si besoin)</label></div>' : ''}
    <div class="full"><label for="p">Conditions de paiement (facultatif)</label><input id="p" placeholder="Ex. Paiement à 30 jours par virement"></div></div>
    <h3 style="margin:16px 0 8px">Articles</h3>
    <div class="tw"><table id="lines" style="min-width:680px"><thead><tr><th>Désignation</th><th>Quantité</th><th>Prix unitaire HT</th><th class="c-tva">TVA</th><th style="text-align:right">Montant HT</th><th></th></tr></thead><tbody></tbody></table></div>
    <div class="bar" style="margin-top:10px"><button type="button" class="btn" id="addl">+ Ajouter un article</button></div>
    <div id="tot" class="card" style="background:#f8fafc;margin:12px 0"></div>
    <div class="err" id="err" role="alert"></div><div class="foot"><button class="btn p">Générer et prévisualiser</button></div></form>`;
  const $ = id => root.querySelector('#' + id), body = root.querySelector('#lines tbody');
  const row = () => `<tr><td>${arts.length ? `<select class="l-a" aria-label="Article du stock"><option value="">Article libre (hors catalogue)</option>${arts.map(a => `<option value="${a.id}">${esc(a.ref ? a.ref + ' — ' : '')}${esc(a.designation)}</option>`).join('')}</select>` : ''}<input class="l-d" placeholder="Désignation de l'article" aria-label="Désignation"><small class="l-s" style="color:var(--muted)"></small></td><td><input class="l-q" type="number" min="0" step="0.01" value="1" aria-label="Quantité"></td>
    <td><input class="l-p" type="number" min="0" step="0.01" aria-label="Prix unitaire HT"></td><td class="c-tva"><select class="l-t" aria-label="TVA">${RATES.map(r => `<option value="${r}">${r} %</option>`).join('')}</select></td>
    <td class="l-ht" style="text-align:right;white-space:nowrap">0.00</td><td><button type="button" class="btn s d rm" aria-label="Supprimer l'article">✕</button></td></tr>`;
  const read = () => [...body.rows].map(r => ({ designation: r.querySelector('.l-d').value.trim(), quantite: Number(r.querySelector('.l-q').value), prixHT: Number(r.querySelector('.l-p').value), pVide: r.querySelector('.l-p').value === '', tva: Number(r.querySelector('.l-t').value), articleId: r.querySelector('.l-a')?.value || '', tr: r }));
  function recalc() {
    const exo = $('x').value === 'exo'; $('lines').classList.toggle('exo', exo);
    const rows = read(), t = computeTotals(rows.map(l => ({ quantite: l.quantite || 0, prixHT: l.prixHT || 0, tva: l.tva })), { exonere: exo });
    t.lines.forEach((l, i) => { rows[i].tr.querySelector('.l-ht').textContent = fmtPlain(l.totalHT); });
    $('tot').innerHTML = `Total HT : <b>${fmtPlain(t.totalHT)} MAD</b>` + (exo ? ' · TVA exonérée' : t.tva.map(x => ` · TVA ${x.rate} % : <b>${fmtPlain(x.amount)}</b>`).join('')) +
      `<br><span style="font-size:18px">Total ${exo ? 'à payer' : 'TTC'} : <b>${fmtPlain(t.totalTTC)} MAD</b></span><br><small style="color:var(--muted)">${esc(montantEnLettres(t.totalTTC))}</small>`;
  }
  const add = () => { body.insertAdjacentHTML('beforeend', row()); recalc(); };
  $('addl').onclick = () => { add(); body.lastElementChild.querySelector('.l-d').focus(); };
  body.addEventListener('change', e => {
    if (!e.target.classList.contains('l-a')) return; const tr = e.target.closest('tr'), a = arts.find(x => x.id === e.target.value), hint = tr.querySelector('.l-s');
    if (a) { tr.querySelector('.l-d').value = a.designation; tr.querySelector('.l-p').value = a.prixVente ?? ''; if (RATES.includes(Number(a.tva))) tr.querySelector('.l-t').value = a.tva; const st = sm[a.id]; hint.textContent = st ? `Stock disponible : ${String(st.qty).replace('.', ',')} ${a.unite || ''}` : ''; } else hint.textContent = '';
    recalc();
  });
  body.addEventListener('input', recalc); $('x').onchange = recalc;
  body.addEventListener('click', e => { if (e.target.closest('.rm') && body.rows.length > 1) { e.target.closest('tr').remove(); recalc(); } });
  add();
  $('f').onsubmit = async ev => {
    ev.preventDefault(); const err = $('err'); err.textContent = '';
    const rows = read().filter(l => l.designation || !l.pVide);
    if (!rows.length) { err.textContent = 'Ajoutez au moins un article.'; return; }
    for (const [i, l] of rows.entries()) {
      if (!l.designation) { err.textContent = `Article ${i + 1} : la désignation est obligatoire.`; return; }
      if (!(l.quantite > 0)) { err.textContent = `Article ${i + 1} : la quantité doit être supérieure à 0.`; return; }
      if (l.pVide || !(l.prixHT >= 0)) { err.textContent = `Article ${i + 1} : indiquez le prix unitaire HT.`; return; }
    }
    const exo = $('x').value === 'exo', sk = !!$('sk')?.checked, lines = rows.map(({ designation, quantite, prixHT, tva, articleId }) => ({ designation, quantite, prixHT, tva: exo ? 0 : tva, ...(articleId ? { articleId } : {}) }));
    if (sk) {
      const need = {}; for (const l of lines) if (l.articleId) need[l.articleId] = (need[l.articleId] || 0) + l.quantite;
      const short = Object.entries(need).filter(([id, n]) => n > (sm[id]?.qty ?? 0)).map(([id, n]) => `${arts.find(a => a.id === id)?.designation} (disponible ${sm[id]?.qty ?? 0}, demandé ${n})`);
      if (short.length && !(await confirmDlg('Stock insuffisant : ' + short.join(' ; ') + '. Créer la facture quand même ? Le stock deviendra négatif.', 'Créer quand même'))) return;
    }
    const inv = await createCommercial({ e: es.find(x => x.id === $('e').value), c: cs.find(x => x.id === $('c').value), date: $('d').value, lines, exonere: exo, conditions: $('p').value.trim(), logoId: $('lg').value, stockOut: sk && lines.some(l => l.articleId) });
    if (inv.stockOut) await applyInvoiceStock(inv);
    toast(`Facture ${inv.number} créée.`); showPdf([inv], `${inv.number}.pdf`); renderCommercial(root);
  };
}
