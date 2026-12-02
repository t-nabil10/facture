import * as db from './database.js';
import { toast } from './ui.js';
import { DEFAULT_LEGAL, getLegal } from './invoices.js';
// Lot 2 : mentions légales. Les réglages de sauvegarde GitHub arrivent au lot 3.
export async function renderSettings(root) {
  root.innerHTML = `<form class="card" id="f"><label for="l"><b>Mentions légales</b> (imprimées en bas de chaque facture ; les factures déjà créées gardent leur texte d'origine)</label>
    <textarea id="l" rows="6"></textarea><div class="foot"><button type="button" class="btn" id="d">Texte par défaut</button><button class="btn p">Enregistrer</button></div></form>`;
  const l = root.querySelector('#l'); l.value = await getLegal();
  root.querySelector('#d').onclick = () => { l.value = DEFAULT_LEGAL; };
  root.querySelector('#f').onsubmit = async e => { e.preventDefault(); await db.put('settings', { key: 'legal', value: l.value.trim() }); toast('Mentions légales enregistrées.'); };
}
