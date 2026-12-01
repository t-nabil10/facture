import { createModule, iceError } from './crud.js';
const n = s => String(s ?? '').trim().toLowerCase();
export const renderClients = createModule({
  store: 'clients', singular: 'un client', csv: true,
  sortOf: r => r.nom || '',
  searchKeys: ['nom', 'ice', 'email', 'telephone'],
  fields: [
    { key: 'nom', label: 'Nom ou raison sociale', required: true, list: true },
    { key: 'ice', label: 'ICE', list: true, validate: iceError },
    { key: 'telephone', label: 'Téléphone', list: true, type: 'tel' },
    { key: 'email', label: 'Email', type: 'email', list: true },
    { key: 'adresse', label: 'Adresse', full: true },
  ],
  dupCheck: (d, cur, all) => {
    const o = all.filter(r => r.id !== cur?.id);
    if (d.ice && o.some(r => r.ice === d.ice)) return 'Doublon : un client avec cet ICE existe déjà.';
    if (o.some(r => n(r.nom) === n(d.nom))) return 'Doublon : un client avec ce nom existe déjà.';
    return '';
  },
});
