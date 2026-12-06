// Navigation admin commune (06/12/2026) : section globale Navigation (#SectionNavAdmin) des pages admin construites en module
// (/adminvisites, /admintableaudebord). Les cinq pages plus anciennes (/admin, /adminprofil, /adminorganisme, /adminresidents,
// /adminjumelages) gardent leur propre code ; les deux boutons « Visites » et « Tableau de bord » y prennent le style et le lien
// posés dans l'éditeur.
// Rôle : relier chaque bouton à sa page, peindre en rouge plein le bouton de la page courante, masquer les éléments de la
// section qui n'ont pas d'objet ici (titres et liens d'une fiche, message d'erreur, totaux écrits par d'autres pages).
// Aucun contrôle d'accès ici : il est fait par le serveur (exigerAdmin).
import wixLocation from 'wix-location';

export const VERSION_NAV = '2026-12-06-a';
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
  '#TitreLinkJumeles', '#errorText', '#TotauxMembresetJumelage'];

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
  if (manquants.length) console.warn(journal, 'boutons de navigation introuvables :', manquants.join(', '));
  if (absentsFacultatifs.length) console.log(journal, 'navigation', VERSION_NAV, '| boutons pas encore créés dans l’éditeur :', absentsFacultatifs.join(', '));
  return { manquants, absentsFacultatifs };
}
