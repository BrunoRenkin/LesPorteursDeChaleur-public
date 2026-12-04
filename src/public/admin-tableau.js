// Logique de la page « AdminTableaudeBord » (/admintableaudebord, 04/12/2026). Le fichier de la page ne contient que :
//   import { demarrerTableau } from 'public/admin-tableau';
//   $w.onReady(() => demarrerTableau($w));
// Sections de la page : Header et NavAdmin (section globale Navigation), conservées telles quelles ; #Hero, qui contient l'élément
// personnalisé #tableau (balise « lpc-tableau », fichier public/custom-elements/lpc-tableau.js), seul élément à poser.
// La page ne décide de rien : le serveur contrôle les droits (backend/tableau-bord.web.js).
import { authentication } from 'wix-members-frontend';
import wixLocation from 'wix-location';
import { adminTableauBord } from 'backend/tableau-bord.web';

const VERSION = '2026-12-04-b';   // 04/12 b : section Navigation câblée comme sur les autres pages admin
const IDS = ['#tableau', '#Tableau', '#lpcTableau', '#customElement1'];
const ROUGE = '#C61010';
const BLANC = '#FFFFFF';
const NAV = [
  { ids: ['#ongletMembresAdmin', '#ongletMembres'], url: '/admin?onglet=membres' },
  { ids: ['#ongletOrganismesAdmin', '#ongletOrganismes'], url: '/admin?onglet=organismes' },
  { ids: ['#ongletResidentsAdmin', '#ongletResidents'], url: '/admin?onglet=residents' },
  { ids: ['#ongletsJumelagesAdmin', '#ongletsJumelages', '#ongletJumelagesAdmin', '#ongletJumelages'], url: '/adminjumelages?tous=1' },
  { ids: ['#ongletTableauAdmin', '#ongletTableau'], url: '/admintableaudebord', actif: true, facultatif: true },
];
// Éléments de la section partagée sans objet ici (titres et liens d'une fiche, message d'erreur, totaux écrits par d'autres pages)
const SANS_OBJET = ['#TitreAdmin', '#TitreLinkAdmin', '#TitreLinkMembre', '#TitreLinkResidents', '#TitreLinkJumelages', '#TitreLinkJumelage',
  '#TitreLinkJumeles', '#errorText', '#TotauxMembresetJumelage'];

function cablerNavigation(un) {
  const manquants = [];
  NAV.forEach((n) => {
    const b = n.ids.map(un).find(Boolean);
    if (!b) { if (!n.facultatif) manquants.push(n.ids[0]); return; }
    try { b.link = n.url; } catch (e) { /* repli sur le clic */ }
    if (typeof b.onClick === 'function') b.onClick(() => wixLocation.to(n.url));
    try { if (b.expand) b.expand(); if (b.show) b.show(); } catch (e) { /* ignoré */ }
    if (!b.style) return;
    try { b.style.backgroundColor = n.actif ? ROUGE : BLANC; b.style.color = n.actif ? BLANC : ROUGE; b.style.borderColor = n.actif ? BLANC : ROUGE; b.style.borderWidth = 1; } catch (e) { /* ignoré */ }
  });
  const creer = un('#btnCreerMembre');
  if (creer) {
    try { creer.link = '/adminprofil?mode=creation'; } catch (e) { /* repli sur le clic */ }
    if (typeof creer.onClick === 'function') creer.onClick(() => wixLocation.to('/adminprofil?mode=creation'));
  }
  SANS_OBJET.map(un).filter(Boolean).forEach((e) => { try { if (e.collapse) e.collapse(); if (e.hide) e.hide(); } catch (x) { /* ignoré */ } });
  if (manquants.length) console.warn('[LPC][AdminTableau] boutons de navigation introuvables :', manquants.join(', '));
}

export async function demarrerTableau($w) {
  console.log('[LPC][AdminTableau] version du code :', VERSION);
  const un = (id) => { try { const e = $w(id); return e && typeof e.type === 'string' ? e : null; } catch (e) { return null; } };
  try { cablerNavigation(un); } catch (e) { console.error('[LPC][AdminTableau] navigation KO :', e); }
  if (!authentication.loggedIn()) { wixLocation.to('/participer'); return; }
  const el = IDS.map(un).find((e) => e && typeof e.setAttribute === 'function');
  if (!el) { console.error('[LPC][AdminTableau] élément personnalisé introuvable (ID attendu : #tableau, balise « lpc-tableau », dans la section #Hero)'); return; }
  const envoyer = (etat) => el.setAttribute('etat', JSON.stringify(etat));
  try {
    const r = await adminTableauBord();
    if (r && r.refuse) { wixLocation.to('/'); return; }
    if (!r || !r.ok) {
      envoyer({ erreur: r && r.reason === 'vide' ? 'Aucun chiffre reçu pour le moment.' : 'Le tableau de bord n\'a pas pu être chargé. Rechargez la page.' });
      return;
    }
    console.log('[LPC][AdminTableau] jours :', r.donnees.lignes.length, '| backend', r.version);
    envoyer({ donnees: r.donnees });
  } catch (e) {
    console.error('[LPC][AdminTableau] chargement KO :', e);
    envoyer({ erreur: 'Le tableau de bord n\'a pas pu être chargé. Rechargez la page.' });
  }
}
