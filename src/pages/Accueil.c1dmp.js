// Code de PAGE : Accueil (/).
// 12/10 : compteurs publics (porteurs, institutions, résidents) sous les boutons du hero, valeurs RÉELLES du CMS.
// Éléments TEXTE à créer dans l'éditeur (le chiffre seul ; le libellé « porteurs », « institutions »… est un texte à côté) :
//   #compteurPorteurs  #compteurInstitutions  #compteurResidents
// Un élément absent est ignoré (avertissement en console) ; en cas d'échec du serveur, le texte de l'éditeur reste affiché.
// 16/10 (Bruno) : #promessesDeCartes = « Ensemble, faisons circuler la chaleur des XX cartes promises » (XX = total des cartes promises, porteurs qui écrivent).
// 24/10 (Bruno) : … « par XX bénévoles aux résidents de YY institutions participantes » (bénévoles = porteurs actifs, institutions = YY institutions de type 1, 2 ou 4 hors noms commençant par « Test », r.institutionsActives).

import { getCompteursPublics } from 'backend/porteurs-public.web';

const VERSION = '2026-10-24-b';
const COMPTEURS = [
  { cle: 'porteurs', id: '#compteurPorteurs' },
  { cle: 'institutions', id: '#compteurInstitutions' },
  { cle: 'residents', id: '#compteurResidents' },
];

/** 1234 -> « 1.234 » (point comme séparateur de milliers). */
const formater = (n) => String(Number(n) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

$w.onReady(async () => {
  console.log('[LPC][Accueil] version du code :', VERSION);
  try {
    const r = await getCompteursPublics();
    if (!r || r.ok !== true) { console.warn('[LPC][Accueil] compteurs indisponibles', r); return; }
    COMPTEURS.forEach((c) => {
      let e = null;
      try { e = $w(c.id); } catch (err) { e = null; }
      if (!e || typeof e.type !== 'string') { console.warn('[LPC][Accueil] ' + c.id + ' introuvable : compteur non affiché (à créer dans l’éditeur)'); return; }
      try { e.text = formater(r[c.cle]); } catch (err) { console.warn('[LPC][Accueil] ' + c.id + ' : écriture KO', err && err.message); }
    });
    try {
      const p = $w('#promessesDeCartes');
      if (p && typeof p.type === 'string') p.text = 'Ensemble, faisons circuler la chaleur des ' + formater(r.cartes) + ' cartes promises par ' + formater(r.porteurs) + (Number(r.porteurs) > 1 ? ' bénévoles' : ' bénévole') + ' aux résidents de ' + formater(r.institutionsActives) + (Number(r.institutionsActives) > 1 ? ' institutions participantes' : ' institution participante');
      else console.warn('[LPC][Accueil] #promessesDeCartes introuvable : texte non affiché (à créer dans l’éditeur)');
    } catch (err) { console.warn('[LPC][Accueil] #promessesDeCartes : écriture KO', err && err.message); }
    console.log('[LPC][Accueil] compteurs', { porteurs: r.porteurs, institutions: r.institutions, institutionsActives: r.institutionsActives, residents: r.residents, cartes: r.cartes });
  } catch (e) {
    console.error('[LPC][Accueil] getCompteursPublics KO :', e);
  }
});
