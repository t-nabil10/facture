import { openDB, get as dbGet } from './database.js';
import { toast } from './ui.js';
import { renderEntrepreneurs } from './entrepreneurs.js';
import { renderClients } from './clients.js';
import { renderGroups } from './groups.js';
import { renderDashboard } from './dashboard.js';
import { renderGenerate, renderMass } from './generate.js';
import { renderCommercial } from './commercial.js';
import { renderStock } from './stock.js';
import { renderBL } from './delivery.js';
import { renderReports } from './reports.js';
import { renderHistory } from './history.js';
import { renderSettings } from './settings.js';
import { setLogo, registerLogos } from './pdf-generator.js';
import { renderBackup } from './backup-page.js';
import { initBackupEngine, getStatus } from './github-backup.js';
import { startupCheck } from './restore-manager.js';

const ROUTES = {
  dashboard: ['Tableau de bord', renderDashboard],
  entrepreneurs: ['Entrepreneurs', renderEntrepreneurs],
  clients: ['Clients', renderClients],
  groupes: ['Groupes', renderGroups],
  generer: ['Génération individuelle', renderGenerate],
  masse: ['Génération en masse', renderMass],
  commerciale: ['Facture commerciale', renderCommercial],
  stock: ['Stock', renderStock],
  bl: ['Bons de livraison', renderBL],
  rapports: ['Rapports', renderReports],
  historique: ['Historique des factures', renderHistory],
  sauvegarde: ['Sauvegarde et restauration', renderBackup],
  parametres: ['Paramètres', renderSettings],
};

const nav = document.getElementById('nav'), view = document.getElementById('view'), side = document.getElementById('side');
nav.innerHTML = Object.entries(ROUTES).map(([k, [t]]) => `<a href="#${k}" data-k="${k}">${t}</a>`).join('');

async function route() {
  const k = ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  const [title, fn] = ROUTES[k];
  document.getElementById('page-title').textContent = title;
  document.title = `${title} — Facturation`;
  nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.k === k));
  side.classList.remove('open');
  try { await fn(view); } catch (e) { console.error(e); toast('Erreur : ' + e.message, true); }
}

function netState() {
  const el = document.getElementById('net'), on = navigator.onLine;
  el.textContent = on ? 'En ligne' : 'Hors ligne — données locales'; el.classList.toggle('off', !on);
}

document.getElementById('burger').onclick = () => side.classList.toggle('open');
addEventListener('hashchange', route);
const LBL = { saved: 'Sauvegardé', saving: 'Sauvegarde en cours…', pending: 'En attente', error: 'Erreur de sauvegarde', disabled: 'Sauvegarde non configurée' };
function bkState() {
  const s = getStatus(), el = document.getElementById('bk');
  el.textContent = s.state === 'saved' ? `Sauvegardé${s.msg ? ' · ' + new Date(s.msg).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}` : s.state === 'pending' || s.state === 'error' ? `${LBL[s.state]} — ${s.msg}` : LBL[s.state];
  el.dataset.s = s.state; el.title = s.msg;
}
addEventListener('data-restored', async () => registerLogos((await dbGet('settings', 'logos'))?.value)); addEventListener('sync-needed', () => startupCheck()); addEventListener('backup-status', bkState); addEventListener('data-restored', route); bkState();
addEventListener('online', () => { netState(); startupCheck(); }); addEventListener('offline', () => { netState(); bkState(); });
netState();
openDB().then(async () => { try { setLogo(new Uint8Array(await (await fetch('icons/logo-ae.jpg')).arrayBuffer())); } catch {} registerLogos((await dbGet('settings', 'logos'))?.value); await route(); initBackupEngine(); startupCheck(); }).catch(e => { view.innerHTML = '<div class="empty">IndexedDB est indisponible dans ce navigateur (navigation privée ?).</div>'; console.error(e); });


// ---- PWA : service worker + notification de mise à jour ----
function updateBanner(reg) {
  if (document.getElementById('upd')) return;
  const b = document.createElement('div'); b.id = 'upd'; b.setAttribute('role', 'status');
  b.innerHTML = 'Une nouvelle version est disponible. <button class="btn s p">Mettre à jour</button>';
  b.querySelector('button').onclick = () => reg.waiting && reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  document.body.append(b);
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('service-worker.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) updateBanner(reg);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) updateBanner(reg); }); });
    setInterval(() => reg.update().catch(() => {}), 3600000);
  }).catch(e => console.warn('Service worker non enregistré :', e));
  let reloaded = false; const hadController = !!navigator.serviceWorker.controller; // pas de rechargement à la 1re installation, seulement pour une mise à jour
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
}
