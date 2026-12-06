// Logique de la page /adminvisites (prototype du 03/12/2026). Le fichier de la page ne contient que :
//   import { demarrerVisites } from 'public/admin-visites';
//   $w.onReady(() => demarrerVisites($w));
// L'interface est un élément personnalisé (public/custom-elements/lpc-visites.js, balise « lpc-visites »), le seul élément à poser sur la page.
// La page ne décide de rien : chaque appel passe par exigerAdmin côté serveur (backend/visites.web.js).
import { authentication } from 'wix-members-frontend';
import wixLocation from 'wix-location';
import { adminVisitesDonnees, adminVisiteEnregistrer, adminVisiteAnnuler } from 'backend/visites.web';
import { cablerNavigationAdmin } from 'public/admin-nav';

const VERSION = '2026-12-06-a';   // 06/12 a : section Navigation câblée (module commun public/admin-nav.js), titres de fiche « TitreLink… » masqués ; 04/12 b : « Envoyer les invitations » sur un brouillon, confirmation plus visible ; a : élément réaffiché s'il est masqué, et journal de son affichage réel
const IDS = ['#visites', '#Visites', '#lpcVisites', '#customElement1'];
const MESSAGES = {
  'visite-introuvable': 'Cette visite n\'existe plus. Actualisez la liste.',
  'visite-annulee': 'Cette visite est annulée : créez-en une nouvelle.',
  organisme: 'Choisissez un organisme.',
  date: 'Indiquez une date et des heures valides.',
  horaire: 'L\'heure de fin doit suivre l\'heure de début.',
  'date-passee': 'La date est déjà passée : impossible d\'envoyer des invitations.',
  places: 'Le nombre de Porteurs souhaité doit être compris entre 1 et 50.',
  'trop-de-participants': '100 Porteurs au maximum par visite.',
  'participant-invalide': 'Un Porteur choisi n\'est plus invitable. Actualisez la liste.',
  'aucun-participant': 'Choisissez au moins un Porteur à inviter.',
  'participants-ko': 'La visite est enregistrée, mais pas tous les participants, et rien n\'a été envoyé. Réessayez.',
};

export function demarrerVisites($w) {
  console.log('[LPC][AdminVisites] version du code :', VERSION);
  try { cablerNavigationAdmin($w, 'visites', '[LPC][AdminVisites]'); } catch (e) { console.error('[LPC][AdminVisites] navigation KO :', e); }
  if (!authentication.loggedIn()) { wixLocation.to('/participer'); return; }
  const el = IDS.map((id) => { try { const e = $w(id); return e && typeof e.setAttribute === 'function' ? e : null; } catch (err) { return null; } }).find(Boolean);
  if (!el) { console.error('[LPC][AdminVisites] élément personnalisé introuvable (ID attendu : #visites, balise « lpc-visites »)'); return; }

  console.log('[LPC][AdminVisites] élément', el.id, '| masqué :', el.hidden, '| réduit :', el.collapsed, '| visible :', el.isVisible);
  try { if (el.expand) el.expand(); if (el.show) el.show(); } catch (e) { /* ignoré */ }

  let n = 0;
  let affiche = false;
  const envoyer = (etat) => el.setAttribute('etat', JSON.stringify(Object.assign({ n: ++n }, etat)));   // n : un même message deux fois de suite doit être vu comme un changement

  async function charger(suite) {
    const d = await adminVisitesDonnees();
    if (d && d.refuse) { wixLocation.to('/'); return; }
    if (!d || !d.ok) { envoyer(Object.assign({}, suite, { erreur: 'Les visites n\'ont pas pu être chargées. Réessayez.' })); return; }
    console.log('[LPC][AdminVisites] visites :', d.visites.length, '| Porteurs :', d.porteurs.length, '| backend', d.version);
    envoyer(Object.assign({ donnees: d }, suite));
  }
  async function agir({ action, payload } = {}) {
    if (action === 'affiche') { affiche = true; console.log('[LPC][AdminVisites] élément affiché, taille :', JSON.stringify(payload)); return; }
    try {
      if (action === 'charger') { await charger({ message: payload && payload.manuel ? 'Liste actualisée.' : '' }); return; }
      const r = action === 'enregistrer' ? await adminVisiteEnregistrer(payload) : action === 'annuler' ? await adminVisiteAnnuler(payload) : null;
      if (!r) return;
      if (r.refuse) { wixLocation.to('/'); return; }
      if (!r.ok) { console.warn('[LPC][AdminVisites]', action, r.reason); envoyer({ erreur: MESSAGES[r.reason] || 'Une erreur est survenue, rien n\'est confirmé. Actualisez avant de réessayer.' }); return; }
      const message = action === 'annuler'
        ? (r.transmise ? 'Visite annulée. Les invités seront prévenus au prochain passage du script Google.' : 'Visite annulée.')
        : (r.statut === 'a-envoyer' ? 'Visite enregistrée. Les invitations partiront au prochain passage du script Google.' : 'Brouillon enregistré, aucune invitation envoyée. Pour inviter les Porteurs : « Envoyer les invitations » sur la visite.');
      await charger({ message, fermer: true });
    } catch (e) {
      console.error('[LPC][AdminVisites]', action, 'KO :', e);
      envoyer({ erreur: 'Une erreur est survenue, rien n\'est confirmé. Actualisez avant de réessayer.' });
    }
  }
  el.on('lpc-visites', (event) => agir(event && event.detail));
  agir({ action: 'charger' });
  setTimeout(() => {
    if (!affiche) console.warn('[LPC][AdminVisites] élément personnalisé sans affichage après 10 s : vérifier dans l’éditeur sa source (lpc-visites.js) et sa balise (lpc-visites)');
  }, 10000);
}
