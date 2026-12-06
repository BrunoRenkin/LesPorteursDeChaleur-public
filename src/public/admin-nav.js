// Navigation admin commune (06/12/2026) : section globale Navigation (#SectionNavAdmin) des pages admin construites en module
// (/adminvisites, /admintableaudebord). Les cinq pages plus anciennes (/admin, /adminprofil, /adminorganisme, /adminresidents,
// /adminjumelages) gardent leur propre code ; les deux boutons « Visites » et « Tableau de bord » y prennent le style et le lien
// posés dans l'éditeur.
// Rôle : relier chaque bouton à sa page, peindre en rouge plein le bouton de la page courante, écrire les totaux du site dans
// #TotauxMembresetJumelage (comme /admin, /adminjumelages, /adminprofil), masquer les éléments de la section qui n'ont pas
// d'objet ici (titres et liens d'une fiche, message d'erreur).
// Aucun contrôle d'accès ici : il est fait par le serveur (exigerAdmin).
import wixLocation from 'wix-location';
import { authentication } from 'wix-members-frontend';
import { adminTotaux } from 'backend/admin.web';

export const VERSION_NAV = '2026-12-06-b';   // 06/12 b : totaux du site affichés ; a : module commun, boutons « Visites » et « Tableau de bord »
const ROUGE = '#C61010';
const BLANC = '#FFFFFF';
const NAV = [
  { cle: 'membres', ids: ['#ongletMembresAdmin', '#ongletMembres'], url: '/admin?onglet=membres' },
  { cle: 'organismes', ids: ['#ongletOrganismesAdmin', '#ongletOrganismes'], url: '/admin?onglet=organismes' },
  { cle: 'residents', ids: ['#ongletResidentsAdmin', '#ongletResidents'], url: '/admin?onglet=residents' },
  { cle: 'jumelages', ids: ['#ongletsJumelagesAdmin', '#ongletsJumelages', '#ongletJumelagesAdmin', '#ongletJumelages'], url: '/adminjumelages?tous=1' },
  { cle: 'visites', ids: ['#ongletVisitesAdmin', '#ongletVisites'], url: '/adminvisites', facultatif: true },
  { cle: 'tableau', ids: ['#ongletTableauAdmin', '#ongletTableau'], url: '/admintableaudebord', facultatif: true },
];
const SANS_OBJET = ['#TitreAdmin', '#TitreLinkAdmin', '#TitreLinkMembre', '#TitreLinkResidents', '#TitreLinkJumelages', '#TitreLinkJumelage',
  '#TitreLinkJumeles', '#errorText'];
const IDS_TOTAUX = ['#TotauxMembresetJumelage', '#TotauxAdmin', '#TotauxMembresetJumelageAdmin'];

/** « 90 membres, 90 cartes, 9 résidents dans 3 institutions et 6 jumelages » : même texte que les autres pages admin ; séparateur de milliers : point. */
export function texteTotaux(t) {
  const f = (n) => String(Number(n) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const p = (n, u, m) => f(n) + ' ' + ((Number(n) || 0) > 1 ? m : u);
  const inst = t.institutions == null ? '' : ' dans ' + p(t.institutions, 'institution', 'institutions');
  return p(t.membres, 'membre', 'membres') + ', ' + p(t.cartes, 'carte', 'cartes') + ', ' + p(t.residents, 'résident', 'résidents') + inst + ' et ' + p(t.jumelages, 'jumelage', 'jumelages');
}

function montrer(e) {
  try { if (e.expand) e.expand(); if (e.show) e.show(); } catch (x) { /* ignoré */ }
}
/** Réaffiche les conteneurs masqués ou repliés au-dessus d'un élément, jusqu'à la section. */
function montrerParents(el) {
  try {
    let x = el && el.parent;
    for (let i = 0; x && i < 6; i++) {
      if (/^(section|page|masterpage)/i.test(String(x.id || ''))) break;
      if (x.hidden === true || x.collapsed === true) montrer(x);
      x = x.parent;
    }
  } catch (e) { /* ignoré */ }
}

/** Écrit les totaux du site (adminTotaux, contrôlé par exigerAdmin) ; ne lève jamais d'erreur. */
export async function peindreTotauxAdmin(un, journal) {
  const e = IDS_TOTAUX.map(un).find(Boolean);
  if (!e) { console.warn(journal, '#TotauxMembresetJumelage introuvable : totaux du site non affichés'); return false; }
  try { if (!authentication.loggedIn()) return false; } catch (x) { return false; }
  try {
    const t = await adminTotaux();
    if (!t || !t.ok) return false;   // refus (pas admin) : rien d'affiché, la page redirige d'elle-même
    e.text = texteTotaux(t);
    montrer(e);
    montrerParents(e);
    return true;
  } catch (x) {
    console.warn(journal, 'totaux du site KO :', x && x.message);
    return false;
  }
}

/**
 * pageActive : clé du bouton de la page courante ('visites', 'tableau'…). journal : préfixe des lignes de console.
 * Renvoie { manquants, absentsFacultatifs } (identifiants attendus, pour le diagnostic).
 */
export function cablerNavigationAdmin($w, pageActive, journal = '[LPC][NavAdmin]') {
  const un = (id) => { try { const e = $w(id); return e && typeof e.type === 'string' ? e : null; } catch (e) { return null; } };
  const manquants = [];
  const absentsFacultatifs = [];
  NAV.forEach((n) => {
    const b = n.ids.map(un).find(Boolean);
    if (!b) { (n.facultatif ? absentsFacultatifs : manquants).push(n.ids[0]); return; }
    const actif = n.cle === pageActive;
    try { b.link = n.url; } catch (e) { /* repli sur le clic */ }
    if (typeof b.onClick === 'function') b.onClick(() => wixLocation.to(n.url));
    try { if (b.expand) b.expand(); if (b.show) b.show(); } catch (e) { /* ignoré */ }
    if (!b.style) return;
    try { b.style.backgroundColor = actif ? ROUGE : BLANC; b.style.color = actif ? BLANC : ROUGE; b.style.borderColor = actif ? BLANC : ROUGE; b.style.borderWidth = 1; } catch (e) { /* ignoré */ }
  });
  const creer = un('#btnCreerMembre');
  if (creer) {
    try { creer.link = '/adminprofil?mode=creation'; } catch (e) { /* repli sur le clic */ }
    if (typeof creer.onClick === 'function') creer.onClick(() => wixLocation.to('/adminprofil?mode=creation'));
  }
  SANS_OBJET.map(un).filter(Boolean).forEach((e) => { try { if (e.collapse) e.collapse(); if (e.hide) e.hide(); } catch (x) { /* ignoré */ } });
  peindreTotauxAdmin(un, journal);   // sans attendre : la page continue de se charger
  if (manquants.length) console.warn(journal, 'boutons de navigation introuvables :', manquants.join(', '));
  console.log(journal, 'navigation', VERSION_NAV, absentsFacultatifs.length ? '| boutons pas encore créés dans l’éditeur : ' + absentsFacultatifs.join(', ') : '| boutons Visites et Tableau de bord présents');
  return { manquants, absentsFacultatifs };
}
