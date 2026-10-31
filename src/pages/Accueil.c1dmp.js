// Code de PAGE : Accueil (/).
// 12/10 : compteurs publics (porteurs, institutions, résidents) sous les boutons du hero, valeurs RÉELLES du CMS.
// Éléments TEXTE à créer dans l'éditeur (le chiffre seul ; le libellé « porteurs », « institutions »… est un texte à côté) :
//   #compteurPorteurs  #compteurInstitutions  #compteurResidents
// Un élément absent est ignoré (avertissement en console) ; en cas d'échec du serveur, le texte de l'éditeur reste affiché.
// 16/10 (Bruno) : #promessesDeCartes = « Ensemble, faisons circuler la chaleur des XX cartes promises » (XX = total des cartes promises, porteurs qui écrivent).
// 24/10 (Bruno) : … « par XX bénévoles aux résidents de YY institutions participantes » (bénévoles = porteurs actifs, institutions = YY institutions de type 1, 2 ou 4 hors noms commençant par « Test », r.institutionsActives).
// 31/10 (Bruno) : #compteur = texte mis en forme (Poppins semi-bold 20 px noir ; « N cartes », « N Porteurs de chaleur », « N résidents », « N institutions partenaires » en rouge #C61010 ; signature en italique), écrit dans `.html`.

import { getCompteursPublics } from 'backend/porteurs-public.web';

const VERSION = '2026-10-31-a';
const COMPTEURS = [
  { cle: 'porteurs', id: '#compteurPorteurs' },
  { cle: 'institutions', id: '#compteurInstitutions' },
  { cle: 'residents', id: '#compteurResidents' },
];

/** 1234 -> « 1.234 » (point comme séparateur de milliers). */
const formater = (n) => String(Number(n) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const ROUGE = '#C61010';
const STYLE_TEXTE = "font-family:'Poppins',sans-serif;font-weight:600;font-size:20px;color:#000000;";
/** « 37 Porteurs de chaleur » en rouge (accord selon le nombre ; les valeurs sont des entiers formatés, rien à échapper). */
const rouge = (n, singulier, pluriel) => '<span style="color:' + ROUGE + ';">' + formater(n) + ' ' + (Number(n) > 1 ? pluriel : singulier) + '</span>';

/** Contenu HTML de #compteur : phrase chiffrée, devise, signature en italique. */
function htmlCompteur(r) {
  const cartes = Number(r.cartes) || 0;
  const phrase = 'La chaleur circule déjà, ' + rouge(cartes, 'carte', 'cartes') + (cartes > 1 ? ' sont déjà promises' : ' est déjà promise')
    + ' par ' + rouge(r.porteurs, 'Porteur de chaleur', 'Porteurs de chaleur')
    + ' à ' + rouge(r.residents, 'résident', 'résidents') + ' de ' + rouge(r.institutionsActives, 'institution partenaire', 'institutions partenaires');
  return '<p style="' + STYLE_TEXTE + '">' + phrase + '</p>'
    + '<p style="' + STYLE_TEXTE + '">Parce que la solitude ne connaît pas de saison, la solidarité ne devrait pas en avoir non plus<br><em>Les Porteurs de chaleur</em></p>';
}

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
    try {
      const c = $w('#compteur');
      if (c && typeof c.type === 'string') c.html = htmlCompteur(r);
      else console.warn('[LPC][Accueil] #compteur introuvable : texte non affiché (à créer dans l’éditeur)');
    } catch (err) { console.warn('[LPC][Accueil] #compteur : écriture KO', err && err.message); }
    console.log('[LPC][Accueil] compteurs', { porteurs: r.porteurs, institutions: r.institutions, institutionsActives: r.institutionsActives, residents: r.residents, cartes: r.cartes });
  } catch (e) {
    console.error('[LPC][Accueil] getCompteursPublics KO :', e);
  }
});
