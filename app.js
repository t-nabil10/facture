import { openDB } from './database.js';
import { toast } from './ui.js';
import { renderEntrepreneurs } from './entrepreneurs.js';
import { renderClients } from './clients.js';
import { renderGroups } from './groups.js';

// Les pages Tableau de bord, Génération, Historique, Sauvegarde et Paramètres arrivent dans les lots suivants.
const ROUTES = {
  entrepreneurs: ['Entrepreneurs', renderEntrepreneurs],
  clients: ['Clients', renderClients],
  groupes: ['Groupes', renderGroups],
};

const nav = document.getElementById('nav'), view = document.getElementById('view'), side = document.getElementById('side');
nav.innerHTML = Object.entries(ROUTES).map(([k, [t]]) => `<a href="#${k}" data-k="${k}">${t}</a>`).join('');

async function route() {
  const k = ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : 'entrepreneurs';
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
addEventListener('online', netState); addEventListener('offline', netState);
netState();
openDB().then(route).catch(e => { view.innerHTML = '<div class="empty">IndexedDB est indisponible dans ce navigateur (navigation privée ?).</div>'; console.error(e); });
