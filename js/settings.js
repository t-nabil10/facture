import * as db from './database.js';
import { toast } from './ui.js';
import { DEFAULT_LEGAL, getLegal, getCity, getDateOpts, dateSelectsHTML, getModel, modelSelectHTML, getShowPeriod } from './invoices.js';
// Mentions légales et ville (« Fait à … »). Les factures déjà créées gardent leur texte d'origine.
export async function renderSettings(root) {
  root.innerHTML = `<form class="card" id="f"><div class="fg"><div class="full"><label for="c">Ville (« Fait à … »)</label><input id="c" required></div>
    <div class="full"><b>Date inscrite sur les factures (valeurs par défaut)</b></div>${modelSelectHTML(await getModel())}<div><label for="sp">Modèle Pro : afficher la période de facturation</label><select id="sp"><option value="non">Non</option><option value="oui">Oui</option></select></div>${dateSelectsHTML(await getDateOpts())}<div class="full"><label for="l">Mention légale (imprimée sous le total)</label><textarea id="l" rows="3"></textarea></div></div>
    <div class="foot"><button type="button" class="btn" id="d">Texte par défaut</button><button class="btn p">Enregistrer</button></div></form>`;
  const l = root.querySelector('#l'), c = root.querySelector('#c'); l.value = await getLegal(); c.value = await getCity(); root.querySelector('#sp').value = await getShowPeriod();
  root.querySelector('#d').onclick = () => { l.value = DEFAULT_LEGAL; };
  root.querySelector('#f').onsubmit = async e => { e.preventDefault(); await db.put('settings', { key: 'legal', value: l.value.trim() }); await db.put('settings', { key: 'city', value: c.value.trim() }); await db.put('settings', { key: 'showPeriod', value: root.querySelector('#sp').value }); await db.put('settings', { key: 'model', value: root.querySelector('#md').value }); await db.put('settings', { key: 'dateMi', value: root.querySelector('#dm').value }); await db.put('settings', { key: 'dateFin', value: root.querySelector('#df').value }); toast('Paramètres enregistrés.'); };
}
