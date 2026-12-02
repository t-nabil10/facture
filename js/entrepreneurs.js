import { createModule, iceError } from './crud.js';
const n = s => String(s ?? '').trim().toLowerCase();
export const renderEntrepreneurs = createModule({
  store: 'entrepreneurs', singular: 'un entrepreneur', csv: true,
  sortOf: r => `${r.nom} ${r.prenom}`.trim(),
  searchKeys: ['nom', 'prenom', 'ice', 'email', 'telephone'],
  fields: [
    { key: 'nom', label: 'Nom', required: true, list: true },
    { key: 'prenom', label: 'Prénom', required: true, list: true },
    { key: 'ice', label: 'ICE', required: true, list: true, validate: iceError },
    { key: 'telephone', label: 'Téléphone', list: true, type: 'tel' },
    { key: 'email', label: 'Email', type: 'email', list: true },
    { key: 'adresse', label: 'Adresse', full: true },
    { key: 'identifiantFiscal', label: 'Identifiant fiscal (IF)' },
    { key: 'numeroAE', label: "N° carte auto-entrepreneur" },
    { key: 'cin', label: 'CNIE' },
    { key: 'rib', label: 'RIB' },
  ],
  dupCheck: (d, cur, all) => all.some(r => r.id !== cur?.id && r.ice === d.ice) ? 'Doublon : un entrepreneur avec cet ICE existe déjà.' : '',
  beforeDelete: async () => '', // lot 2 : refusera la suppression si des factures existent
});
