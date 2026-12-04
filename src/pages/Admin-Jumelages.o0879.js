// Code de PAGE « Adminjumelage » (/adminjumelages) : jumelage MANUEL porteur <-> résident, par un administrateur.
// version du code : 2026-12-04-b   (04/12 b : défilement vers les lignes du lot réparé (_id d'item conforme à Wix : lettres, chiffres, tirets), contrôle et repli ; 04/12 a : après « Jumeler par lot », lignes créées surlignées, défilement jusqu'à la première, navigation précédente / suivante ; 01/12 c : totaux « … résidents dans N institutions … » ; 01/12 b : « Mail au porteur » devient « Envoyé le jj/mm » (contour) quand le relevé Gmail a vu le mail partir ; 01/12 a : consigne de collage Ctrl+MAJ+V en gras (gras Unicode) dans le corps du brouillon ; 30/11 b : collage Ctrl+Maj+V ; 30/11 a : « Mail au porteur » long : brouillon sans le corps + texte copié ; 26/11 c : lignes du répéteur RÉUTILISÉES d'un affichage à l'autre (seules les lignes modifiées sont redessinées), clics en rafale ignorés sur « Jumeler par lot », libellé « par lot » ; 26/11 b : « Jumeler en lot » : trace à chaque clic, confirmation aussi dans #errorText, loader #loaderJummelage pendant le traitement ; 26/11 a : jusqu'à PLAFOND_PORTEURS porteurs par résident, 4 depuis le 26/11 b du serveur, une ligne par jumelage + une ligne « à jumeler », bouton « Jumeler en lot » #btnJumelerLot ; 12/10 c : montrerParents défini ; 12/10 b : totaux du site dans #TotauxMembresetJumelage (mode tous) ; 12/10 : bouton Jumelage de la navigation fonctionne depuis la liste d'un porteur ; 07/10 : « Centres d'intérêt » et « Infos importantes » tronqués à 60 caractères à l'affichage ; 06/10 : anciennes colonnes de santé remplacées par « Infos importantes » ; ordre Centres d'intérêt, Infos importantes ;
//   #c8 masqué ; Résident -> lien vers /adminresidents, Institution -> lien vers /adminorganisme)
//
// Page « Membres uniquement » : le contrôle réel est dans le backend (backend/admin.web.js -> backend/lpc-acces.js). Aucune
// donnée n'est reçue par un non-admin. Ce que la page montre dépend du TICKET « residents » créé par l'entrée choisie :
//   - lien du titre ou bouton « Jumelage » de /adminorganisme (ou de /adminprofil d'un accueillant) : TOUS les résidents de CET organisme
//   - bouton « Jumelage » de /adminprofil d'un porteur : CE porteur (liste déroulante réduite à lui), les résidents non jumelés du
//     site (ceux de sa localité d'abord) et les siens
//   - bouton « Jumelage » de la navigation (?tous=1, sans ticket) : TOUS les résidents actifs du site
// La page ne décide de rien : chaque ligne porte l'action que le SERVEUR autorise (« jumeler », « annuler » ou aucune), et le
// serveur la recalcule à chaque clic. 26/11 : jusqu'à 4 porteurs par résident (plafond fixé par le serveur, PLAFOND_PORTEURS) : une ligne par jumelage en cours
// (« Annuler » ce jumelage, « Mail au porteur » de ce porteur) et une ligne « à jumeler » tant que le plafond n'est pas atteint.
// « Jumeler » crée un jumelage `actif`, « Annuler » passe le jumelage à `annule` (rien n'est supprimé).
// « Jumeler en lot » (#btnJumelerLot, bouton hors du répéteur, facultatif) : le porteur choisi reçoit autant de résidents que de places
// libres, parmi les lignes « à jumeler » AFFICHÉES (le filtre s'applique) ; le serveur choisit (résidents qui ont le moins de porteurs d'abord).
//
// Éléments attendus (ID sensibles à la casse) :
//   #SelectPorteur (liste déroulante des porteurs)
//   #repeater (répéteur) ; dans son modèle : textes #c1 … #c8 (colonnes), #c9 (« Mail au porteur » ou message de la ligne), #c10 (« Jumeler » / « Annuler »). AUCUN bouton dans le modèle (05/10)
//   Facultatifs : #lotPrecedent et #lotSuivant (boutons ou textes hors du répéteur : lignes du dernier lot, voir « lignes du dernier lot »), #texteEmail (texte, repli : affiche le texte du brouillon d'e-mail),
//   #h1 … #h10 (en-têtes, texte ou bouton), #compteur (texte), #TitreAdmin et #errorText (section Navigation globale),
//   onglets de la section Navigation (#ongletMembresAdmin, #ongletOrganismesAdmin, #ongletResidentsAdmin)

import { authentication } from 'wix-members-frontend';
import wixLocation from 'wix-location';
import { adminTotaux, adminJumelageDonnees, adminJumeler, adminJumelerLot, adminAnnulerJumelage, adminOuvrirResidents, adminEmailPorteur, adminOuvrirOrganismeDuResident, adminOuvrirResidentsDuResident } from 'backend/admin.web';
import wixWindowFrontend from 'wix-window-frontend';

const TEXTE_LIBRE = ['interets', 'infosimportantes', 'adresse'];   // 07/10 : cellules de texte libre tronquées à l'affichage (2 lignes maximum)
const LONGUEUR_MAX_CELLULE = 60;
const coupe = (id, t) => (TEXTE_LIBRE.includes(id) && t.length > LONGUEUR_MAX_CELLULE ? t.slice(0, LONGUEUR_MAX_CELLULE - 1).trimEnd() + '…' : t);
const VERSION = '2026-12-04-b';   // 04/12 (b) : _id d'item sans « ~ » (scrollTo() restait sans effet), défilement contrôlé, repli ; 04/12 (a) : lignes du dernier lot surlignées, défilement jusqu'à la première, navigation ; 01/12 (c) : totaux « … résidents dans N institutions … » ; 01/12 (b) : « Envoyé le jj/mm » sur « Mail au porteur » (relevé Gmail, champ mailEnvoye du serveur) ; 01/12 (a) : consigne de collage Ctrl+MAJ+V en gras (gras Unicode) dans le corps du brouillon ; 30/11 (b) : instruction de collage Ctrl+Maj+V (Ctrl+V perd les retours à la ligne dans Gmail, constaté par Bruno) ; 30/11 (a) : « Mail au porteur » : au-delà de LONGUEUR_MAX_URL (7.000), brouillon Gmail sans le corps (Gmail répondait 400 au-delà d'environ 8.000 caractères) et texte copié dans le presse-papiers (retenté au second clic) ; 26/11 (c) : seules les lignes modifiées sont redessinées (l'_id d'item dépend du contenu de la ligne), confirmation du lot ignorée si elle suit le premier clic de moins de 0,8 s (clics accumulés pendant un rendu), « Jumeler par lot » ; 26/11 (b) : « Jumeler en lot » : trace de chaque clic, confirmation visible dans #errorText, loader #loaderJummelage ; 26/11 (a) : plusieurs porteurs par résident (une ligne par jumelage + une ligne « à jumeler »), « Annuler » et « Mail au porteur » ciblent le jumelage de la ligne, filtres « sans porteur » / « à compléter », bouton « Jumeler en lot » ;   // 01/11 (a) : « Mail au porteur » ouvre Gmail dans un NOUVEL onglet (lien « Ouvrir le brouillon » en #c9, second clic) ;   // 12/10 (d) : colonne Adresse (ex-Localité) ;   // 12/10 (c) : montrerParents défini (publication refusée en -b : no-undef) ;   // 12/10 (b) : totaux du site en mode « tous les résidents » ;   // 12/10 : bouton « Jumelage » depuis une liste de porteur ou d'organisme = même page, tous les résidents (en place) ;   // 06/10 (c) : filtre #dropdownfiltre et colonnes triables (en-têtes #h1…#h7, ▲ / ▼)
const NB_CELLULES = 10;
const COULEUR_ERREUR = '#C0392B';
const COULEUR_CONFIRMATION = '#C94001';   // 26/11 b : demande de confirmation du jumelage en lot (orange du site)
const CLASSE_TEXTE = 'font_8';
const LIBELLE_EMAIL = 'Mail au porteur';
// 01/11 (demande de Bruno) : Gmail dans un NOUVEL onglet. `wixLocation.to` n'a pas de cible et une ouverture lancée après un appel serveur est bloquée par le navigateur :
// on écrit donc un vrai lien <a target="_blank"> dans le HTML de #c9 (voie testée sur /admin le 13/10) ; un second clic l'ouvre. false = même onglet.
const NOUVEL_ONGLET = true;
const LIBELLE_LIEN_BROUILLON = 'Ouvrir le brouillon';
const IDS_SELECT = ['#SelectPorteur'];
const IDS_REPETEUR = ['#repeater'];
const IDS_TITRE = ['#TitreAdmin', '#titreAdmin'];
const IDS_ERREUR = ['#errorText', '#messageErreur'];
const IDS_COMPTEUR = ['#compteur'];
const IDS_FILTRE = ['#dropdownfiltre', '#dropdownFiltre'];   // filtre d'affichage : Tous, Résidents jumelés, Résidents NON jumelés, un organisme
const IDS_TEXTE_EMAIL = ['#texteEmail'];
const IDS_LOT = ['#btnJumelerLot', '#BtnJumelerLot', '#btnJumelageLot', '#buttonJumelerLot'];   // 26/11 : bouton « Jumeler par lot » (à créer dans l'éditeur, hors du répéteur)
const DUREE_CONFIRMATION_LOT_MS = 6000;
const DELAI_MIN_CONFIRMATION_LOT_MS = 800;   // 26/11 c : un second clic plus rapproché vient d'une rafale (clics accumulés pendant que la page dessinait la liste) : ignoré
const IDS_LOADER = ['#loaderJummelage', '#loaderJumelage', '#LoaderJummelage', '#LoaderJumelage'];   // 26/11 b : animation affichée pendant le jumelage en lot (créée par Bruno ; ID avec deux « m »)
// 04/12 : navigation entre les lignes du dernier lot. Éléments dédiés (à créer dans l'éditeur, hors du répéteur, n'importe où : la classe lpc-nav-lot les fixe
// en bas à droite de l'écran), à défaut les en-têtes #h9 et #h10, qui ne servent à aucune colonne de cette page.
const IDS_LOT_PRECEDENT = ['#lotPrecedent', '#h9'];
const IDS_LOT_SUIVANT = ['#lotSuivant', '#h10'];
const CLASSE_NEUVE = 'lpc-ligne-neuve';
const CLASSE_COURANTE = 'lpc-ligne-courante';
const ATTENTE_MAX_LIGNE_MS = 8000;   // au plus : délai laissé à Wix pour dessiner la ligne visée avant de défiler
const DEFILEMENT_MAX_MS = 4000;   // attente maximale de la fin d'un défilement (scrollTo)
const HAUT_LISTE_PX = 500, BAS_LISTE_PX = 500;   // hauteurs approximatives au-dessus et au-dessous de la liste : repli du défilement seulement
const GMAIL_COMPTE = 'lesporteursdechaleur@gmail.com';   // ⚠️ compte Gmail d'envoi à CONFIRMER par Bruno (vide = compte Google par défaut du navigateur)
// 30/11 : Gmail répond « 400 Bad Request » à un lien trop long (mesuré le 30/11 : 8.000 caractères acceptés, 8.510 refusés ; 10 résidents = 8.510).
// Au-delà de ce seuil, le brouillon s'ouvre SANS le corps (une ligne d'instruction à la place) et le texte est copié dans le presse-papiers.
const LONGUEUR_MAX_URL = 7000;
const CORPS_A_COLLER = '[Le texte de ce message a été copié depuis le site : remplacez cette ligne par le texte. 𝗖𝗼𝗹𝗹𝗲𝘇-𝗹𝗲 𝗮𝘃𝗲𝗰 𝗖𝘁𝗿𝗹+𝗠𝗔𝗝+𝗩 (sinon les retours à la ligne sont perdus).]';   // 01/12 : consigne en gras Unicode (le corps d'un lien Gmail est du texte brut : pas d'autre gras possible)
/** Copie dans le presse-papiers ; renvoie true si Wix l'a acceptée. */
async function copierTexte(texte) {
  try {
    if (wixWindowFrontend && typeof wixWindowFrontend.copyToClipboard === 'function') { await wixWindowFrontend.copyToClipboard(texte); return true; }
    console.warn('[LPC][AdminJumelage] copyToClipboard indisponible');
  } catch (e) { console.warn('[LPC][AdminJumelage] copie dans le presse-papiers KO :', e && e.message); }
  return false;
}
/** Fenêtre de rédaction Gmail pré-remplie (Bruno, 04/10 : l'envoi se fait depuis Gmail, plus de mailto). Rien n'est envoyé : l'admin relit puis envoie. */
function urlGmail(res) {
  return 'https://mail.google.com/mail/?' + (GMAIL_COMPTE ? 'authuser=' + encodeURIComponent(GMAIL_COMPTE) + '&' : '')
    + 'view=cm&fs=1&to=' + encodeURIComponent(res.a) + '&su=' + encodeURIComponent(res.objet) + '&body=' + encodeURIComponent(res.corps);
}
// Éléments de la section Navigation propres aux autres pages : sans objet ici
const IDS_SANS_OBJET = ['#TitreLinkAdmin', '#TitreLinkMembre', '#TitreLinkResidents', '#TitreLinkJumelages', '#TitreLinkJumelage', '#TitreLinkJumeles'];
const AUCUN = '';
const LIBELLES = { jumeler: 'Jumeler', annuler: 'Annuler' };
const COLONNES = [
  { id: 'nom', label: 'Résident', lien: 'residents' }, { id: 'institution', label: 'Organisme', lien: 'organisme' }, { id: 'adresse', label: 'Adresse' },
  { id: 'chambre', label: 'Chambre' }, { id: 'interets', label: 'Centres d’intérêt' },
  { id: 'infosimportantes', label: 'Infos importantes' }, { id: 'porteur', label: 'Jumelage' },
];
// Cellules de colonne au-delà de COLONNES, jusqu'à #c8 (les #c9 et #c10 portent les actions) : masquées (06/10, #c8 est vide)
const DERNIERE_CELLULE_COLONNE = 8;

let d = {};
let ticket = '';
let porteurChoisi = AUCUN;
let rendu = 0;   // change à chaque affichage : ID d'items neufs, donc onItemReady toujours rejoué
let occupe = false;
let appel = 0;
let filtre = 'tous';   // valeur du filtre : 'tous' | 'jumeles' (lignes de jumelage) | 'non-jumeles' (sans porteur) | 'a-completer' | 'org:<nom de l'organisme>' (filtre d'AFFICHAGE : les données restent celles du serveur)
let tri = { id: null, sens: 1 };   // colonne triée (id de COLONNES) et sens (1 = croissant)
let optionsFiltre = '';
let filtreCable = false;
const entetesCables = new Set();
let tous = false;   // ?tous=1 (bouton « Jumelage » de la navigation) : tous les résidents actifs du site, sans ticket
let lotCable = false;
let neuves = new Set();   // 04/12 : identifiants des jumelages créés par le DERNIER lot (lignes surlignées)
let neuvesForcees = false;   // true = lignes du lot affichées même si le filtre les écarte (ex. « Résidents sans porteur »), jusqu'au prochain changement de filtre
let suiteNeuves = [];   // lignes du lot dans l'ordre affiché : { jumelage, item, avant, rang } (item, avant = _id de l'item et de celui qui le précède ; rang dans la liste affichée)
let courante = '';   // jumelage de la ligne du lot sur laquelle on se trouve
let lotConfirme = 0;   // horodatage du premier clic sur « Jumeler en lot » (le second clic, dans le délai, lance le jumelage)

$w.onReady(async () => {
  console.log('[LPC][AdminJumelage] version du code :', VERSION);
  try { cablerJumelages(); } catch (e) { console.error('[LPC][nav] jumelage KO:', e); }
  safe('mode', () => { tous = String((wixLocation.query || {}).tous || '') === '1'; console.log('[LPC][AdminJumelage] mode :', tous ? 'tous les résidents' : 'ticket'); });
  safe('masquage initial', () => { IDS_SANS_OBJET.forEach((id) => cacher(optionnel(id))); cacher(premier(IDS_TEXTE_EMAIL)); hideErr(); });
  safe('navigation vers les listes', cablerNavigationAdmin);
  // 12/10 : Wix ne rejoue pas onReady quand seule la chaîne de requête change (même page) : le lien du bouton « Jumelage » est suivi ici
  safe('changement d’adresse', () => wixLocation.onChange(() => {
    if (String((wixLocation.query || {}).tous || '') === '1') versTous();
  }));
  if (!authentication.loggedIn()) { wixLocation.to('/participer'); return; }

  // Arrivée par le lien « Jumelés : N » du titre de /adminorganisme (?depuis=organisme) : le serveur ouvre les résidents de l'organisme
  // du ticket « organismes » en cours, puis la page se charge normalement (aucun identifiant dans l'URL).
  try {
    if (String((wixLocation.query || {}).depuis || '') === 'organisme') {
      const r = await adminOuvrirResidents({ origine: 'organisme' });
      console.log('[LPC][AdminJumelage] ouverture depuis l’organisme', r);
      if (r && r.refuse) { wixLocation.to('/'); return; }
      if (!r || !r.ok) { showErr("Impossible d'ouvrir le jumelage de cet organisme (session expirée ? rouvrez la fiche de l'organisme)."); return; }
    }
  } catch (e) {
    console.error('[LPC][AdminJumelage] ouverture depuis l’organisme KO:', e);
    showErr("Impossible d'ouvrir le jumelage de cet organisme.");
    return;
  }

  const manquants = [...IDS_SELECT, ...IDS_REPETEUR].filter((id) => !optionnel(id));
  if (manquants.length) console.warn('[LPC][AdminJumelage] ID introuvables :', manquants.join(' '));

  safe('câblage', () => {
    const s = premier(IDS_SELECT);
    if (s) s.onChange(() => { porteurChoisi = String(s.value || AUCUN); oublierNeuves(); charger(); });
    const r = premier(IDS_REPETEUR);
    if (r) r.onItemReady(($item, ligne) => remplirItem($item, ligne));
  });
  safe('en-têtes', afficherEntetes);
  safe('loader', () => { const l = premier(IDS_LOADER); if (l) l.hide(); else console.warn('[LPC][AdminJumelage] #loaderJummelage introuvable : pas d’animation pendant le jumelage en lot'); });
  safe('bouton Jumeler en lot', () => { const b = premier(IDS_LOT); if (b) { console.log('[LPC][AdminJumelage] bouton Jumeler en lot trouvé :', b.id, '(' + b.type + ')'); cacher(b); } else console.warn('[LPC][AdminJumelage] #btnJumelerLot introuvable : jumelage en lot indisponible (bouton à créer dans l’éditeur)'); });

  safe('navigation du lot', peindreNavLot);

  await charger(true);
});

/**
 * Bouton « Jumelage » de la navigation (12/10) : depuis la liste d'un porteur (#SelectPorteur désactivé) ou d'un organisme, on revient à la
 * MÊME page avec TOUS les résidents. Wix ne recharge pas une page quand seule la chaîne de requête change (onReady n'est pas rejoué) :
 * `wixLocation.to` ne faisait donc rien ; le changement de mode se fait ici, en place.
 */
function versTous() {
  if (tous) return;   // déjà la liste de tous les résidents (le bouton est câblé deux fois : anti-doublon)
  tous = true;
  porteurChoisi = AUCUN;
  filtre = 'tous';
  oublierNeuves();
  console.log('[LPC][AdminJumelage] navigation : tous les résidents (même page, sans rechargement)');
  charger();
}

/** Charge l'état depuis le serveur et le peint. premier = true : première arrivée sur la page. */
async function charger(premiereFois) {
  const n = ++appel;
  hideErr();
  let res = null;
  try {
    res = (await adminJumelageDonnees({ porteur: porteurChoisi, tous })) || {};
  } catch (e) {
    console.error('[LPC][AdminJumelage] adminJumelageDonnees KO:', e);
    if (n === appel) showErr('Impossible de charger les données de jumelage.');
    return;
  }
  if (n !== appel) return;   // réponse d'un appel dépassé
  if (res.refuse) { console.warn('[LPC][AdminJumelage] accès refusé : redirection vers l’accueil'); wixLocation.to('/'); return; }
  if (!res.ok) {
    console.warn('[LPC][AdminJumelage] pas de données :', res.reason);
    safe('vider', () => { const r = premier(IDS_REPETEUR); if (r) r.data = []; });
    showErr(res.reason === 'pas-de-ticket'
      ? "Aucun jumelage n'est ouvert (ou la session a expiré). Retournez à la liste et utilisez « Jumeler », ou le lien « résidents » d'un organisme."
      : 'Données introuvables.');
    return;
  }
  appliquer(res);
}

/** Peint un état complet reçu du serveur (lecture, ou réponse d'un jumelage / d'une annulation). */
function appliquer(res) {
  d = res;
  ticket = res.ticket;
  console.log('[LPC][AdminJumelage] état reçu', { version: res.version, mode: res.mode, porteurs: res.porteurs.length, lignes: res.lignes.length,
    plafond: res.plafond, choisi: res.selection ? res.selection.nom : null });
  safe('titre', peindreTitre);
  safe('liste déroulante', peindreSelect);
  safe('filtre', peindreFiltre);
  safe('lignes', afficher);
  safe('compteur', peindreCompteur);
  safe('bouton Jumeler en lot', peindreLot);
  if (tous) safe('totaux du site', peindreTotauxSite);   // 12/10 : « xx membres, yy cartes, zz résidents et ww jumelages »
}

function peindreTitre() {
  const t = premier(IDS_TITRE);
  if (!t) return;
  t.text = 'Jumelage : ' + (d.titre || '');
  montrer(t);
}

function peindreCompteur() {
  const c = premier(IDS_COMPTEUR);
  if (!c) return;
  const s = d.selection;
  const vus = new Map();   // 26/11 : un résident peut avoir plusieurs lignes : comptés une fois, avec leur nombre de porteurs
  (d.lignes || []).forEach((l) => vus.set(l.id, Number(l.nbPorteurs) || 0));
  const n = vus.size;
  const sans = Array.from(vus.values()).filter((x) => x === 0).length;
  const base = n + ' résident' + (n > 1 ? 's' : '') + (sans ? ' (dont ' + sans + ' sans porteur)' : '');
  c.text = s ? base + ' · ' + s.nom + ' : ' + s.encours + ' / ' + s.max + ' jumelé' + (s.encours > 1 ? 's' : '') + ', ' + s.libres + ' place' + (s.libres > 1 ? 's' : '') + ' libre' + (s.libres > 1 ? 's' : '')
    : base + ' · choisissez un porteur pour jumeler';
  montrer(c);
}

/** Liste déroulante : porteurs proposés par le serveur ; le porteur choisi est conservé après chaque action. */
function peindreSelect() {
  const s = premier(IDS_SELECT);
  if (!s) return;
  const options = [{ label: d.porteurFixe ? '' : 'Choisir un porteur…', value: AUCUN }, ...d.porteurs.map((p) => ({ label: p.label, value: p.id }))];
  s.options = d.porteurFixe ? options.slice(1) : options;
  const choisi = d.selection ? d.selection.id : AUCUN;
  porteurChoisi = choisi;
  s.value = choisi;
  try {
    if (d.porteurFixe && typeof s.disable === 'function') s.disable();
    else if (!d.porteurFixe && typeof s.enable === 'function') s.enable();   // 12/10 : réactivée en passant à « tous les résidents »
  } catch (e) { /* ignoré */ }
  montrer(s);
}

// ─── en-têtes et lignes ──────────────────────────────────────────────────
const nums = (prefixe) => Array.from({ length: NB_CELLULES }, (_, i) => prefixe + (i + 1));

function afficherEntetes() {
  nums('#h').forEach((id, i) => safe('en-tête ' + id, () => {
    const h = optionnel(id);
    if (!h) return;
    const c = COLONNES[i];
    if (!c) { h.hide(); return; }
    const libelle = c.label + (tri.id === c.id ? (tri.sens > 0 ? ' ▲' : ' ▼') : '');
    try { h.label = libelle; } catch (e) { /* élément texte */ }
    try { h.text = libelle; } catch (e) { /* bouton */ }
    h.show();
    // Clic sur l'en-tête = tri par cette colonne (un second clic inverse le sens) ; câblé une seule fois par en-tête
    if (!entetesCables.has(id) && typeof h.onClick === 'function') {
      entetesCables.add(id);
      h.onClick(() => trierPar(COLONNES[i].id));
    }
  }));
}

function trierPar(id) {
  tri = tri.id === id ? { id, sens: -tri.sens } : { id, sens: 1 };
  afficher();
}

/** Liste déroulante #dropdownfiltre : Tous, Résidents jumelés, Résidents NON jumelés, puis un choix par organisme présent dans la liste. */
function peindreFiltre() {
  const dd = premier(IDS_FILTRE);
  if (!dd) { console.warn('[LPC][AdminJumelage] #dropdownfiltre introuvable'); return; }
  const orgs = Array.from(new Set((d.lignes || []).map((l) => l.institution).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'fr'));
  const opts = [
    { label: 'Tous', value: 'tous' },
    { label: 'Jumelages en cours', value: 'jumeles' },
    { label: 'Résidents sans porteur', value: 'non-jumeles' },
    { label: 'Résidents à compléter (' + (d.plafond ? 'moins de ' + d.plafond + ' porteurs' : 'porteurs à ajouter') + ')', value: 'a-completer' },
    ...orgs.map((o) => ({ label: 'Organisme : ' + o, value: 'org:' + o })),
  ];
  if (filtre.indexOf('org:') === 0 && !orgs.includes(filtre.slice(4))) filtre = 'tous';
  const signature = JSON.stringify(opts);
  if (signature !== optionsFiltre) { optionsFiltre = signature; dd.options = opts; }
  try { dd.value = filtre; } catch (e) { /* ignoré */ }
  if (!filtreCable && typeof dd.onChange === 'function') {
    filtreCable = true;
    dd.onChange(() => { filtre = String(dd.value || 'tous'); neuvesForcees = false; afficher(); peindreLot(); });
  }
}

/** Lignes affichées : filtre puis tri, sur les données déjà reçues (aucun appel serveur). Sans tri choisi : ordre du serveur. */
function lignesVisibles() {
  const toutes = d.lignes || [];
  let l = toutes.slice();
  if (filtre === 'jumeles') l = l.filter((x) => x.type === 'jumelage');
  else if (filtre === 'non-jumeles') l = l.filter((x) => x.type === 'a-jumeler' && !x.nbPorteurs);
  else if (filtre === 'a-completer') l = l.filter((x) => x.type === 'a-jumeler' && x.nbPorteurs > 0);
  else if (filtre.indexOf('org:') === 0) { const o = filtre.slice(4); l = l.filter((x) => x.institution === o); }
  if (neuvesForcees && l.length < toutes.length) {   // 04/12 : le lot vient d'être créé : ses lignes restent visibles quel que soit le filtre
    const gardees = new Set(l);
    l = toutes.filter((x) => gardees.has(x) || estNeuve(x));
  }
  if (tri.id) {
    const cle = tri.id;
    l.sort((a, b) => {
      const va = String(a[cle] == null ? '' : a[cle]);
      const vb = String(b[cle] == null ? '' : b[cle]);
      if (!va && vb) return 1;    // valeurs vides toujours en fin de liste
      if (va && !vb) return -1;
      return tri.sens * va.localeCompare(vb, 'fr', { numeric: true, sensitivity: 'base' });
    });
  }
  return l;
}

// 26/11 c : l'`_id` d'un item ne change plus à chaque affichage. Il est fait de la clé de la ligne (résident + jumelage, ou « à jumeler »), d'une
// empreinte de son CONTENU et d'un compteur propre à la ligne. Wix ne rejoue onItemReady que pour les items dont l'`_id` est nouveau : une ligne
// inchangée garde son dessin (avant : les ~180 lignes étaient reconstruites à chaque clic, 10 à 15 s pendant lesquelles la page ne répondait pas).
// Une ligne dont le contenu change reçoit un `_id` neuf, donc est redessinée. `redessinerLigne` force le redessin d'UNE ligne (ex. « En cours… »
// laissé par un échec, message temporaire).
// 04/12 b : Wix n'admet dans un `_id` que des lettres, des chiffres et des tirets. Avec le « ~ » employé jusque-là, l'affichage et les clics marchaient,
// mais `scrollTo()` ne trouvait pas la ligne (il la cherche par un sélecteur CSS, où « ~ » a un autre sens) et ne disait rien.
const idWix = (s) => s.replace(/[^A-Za-z0-9-]/g, '-');
const versionsLigne = new Map();   // clé de ligne -> compteur de redessin forcé
let idsAffiches = new Set();
const cleLigne = (l) => l.id + '~' + (l.jumelage || l.type || '');
function empreinte(texte) {
  let h = 5381;
  for (let i = 0; i < texte.length; i++) h = ((h * 33) ^ texte.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const idItem = (l) => cleLigne(l) + '~' + empreinte(JSON.stringify(l)) + '~' + (versionsLigne.get(cleLigne(l)) || 0);
function redessinerLigne(ligne) {
  if (!ligne) return;
  const k = cleLigne(ligne);
  versionsLigne.set(k, (versionsLigne.get(k) || 0) + 1);
}

function afficher() {
  rendu++;
  const r = premier(IDS_REPETEUR);
  if (!r) return;
  const lignes = lignesVisibles();   // objets de d.lignes, jamais modifiés par la page : l'empreinte ne dépend que des données du serveur
  // 04/12 : `neuve` = position de la ligne dans le dernier lot (1, 2…), 0 sinon ; elle entre dans l'_id, donc une ligne surlignée (ou qui cesse de l'être) est redessinée
  const total = lignes.filter(estNeuve).length;
  let position = 0;
  const data = lignes.map((l, i) => {
    const neuve = estNeuve(l) ? ++position : 0;
    return { ...l, rang: i, neuve, nbNeuves: total, _id: idWix(idItem(l) + (neuve ? '-n' + neuve + '-' + total : '')) };
  });
  suiteNeuves = data.filter((x) => x.neuve).map((x) => ({ jumelage: x.jumelage, item: x._id, avant: x.rang > 0 ? data[x.rang - 1]._id : '', rang: x.rang }));
  if (!suiteNeuves.some((x) => x.jumelage === courante)) courante = suiteNeuves.length ? suiteNeuves[0].jumelage : '';
  const neufs = data.filter((x) => !idsAffiches.has(x._id)).length;
  idsAffiches = new Set(data.map((x) => x._id));
  Array.from(itemsDessines).forEach((id) => { if (!idsAffiches.has(id)) itemsDessines.delete(id); });   // un item retiré sera reconstruit s'il revient
  console.log('[LPC][AdminJumelage] affichage : ' + data.length + ' lignes, dont ' + neufs + ' redessinée' + (neufs > 1 ? 's' : ''));
  r.data = data;
  afficherEntetes();
  if (lignes.length) montrer(r);
  safe('navigation du lot', peindreNavLot);   // après afficherEntetes, qui masque #h9 et #h10
}

// ─── lignes du dernier lot (04/12) ───────────────────────────────────────
// Après « Jumeler par lot », les lignes créées sont surlignées (classe posée sur leurs textes, la ligne entière est colorée par global.css), la page
// défile jusqu'à la première, et l'on passe de l'une à l'autre : lien « Ligne suivante » dans la colonne Jumelage, boutons « Précédente » / « Suivante »
// fixés en bas de l'écran. Pas d'ancres HTML : Wix ne documente pas l'attribut `id` dans le HTML d'un texte ; `scrollTo()` sur l'élément de la ligne joue ce rôle.
// Le surlignage disparaît au choix d'un autre porteur ou au lot suivant.
const itemsDessines = new Set();   // _id des items dont onItemReady a été exécuté
const estNeuve = (l) => l.type === 'jumelage' && Boolean(l.jumelage) && neuves.has(l.jumelage);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function oublierNeuves() { neuves = new Set(); neuvesForcees = false; courante = ''; }

/** Pose ou retire une classe CSS sur un élément, sans erreur si l'élément ne l'accepte pas. */
function classe(el, nom, poser) {
  try { const l = el && el.customClassList; if (l && typeof l.add === 'function') { if (poser) l.add(nom); else l.remove(nom); } } catch (e) { console.warn('[LPC][AdminJumelage] classe ' + nom + ' KO :', e && e.message); }
}

/** Surligne une ligne du lot et y place le lien vers la suivante (la dernière ramène à la première). */
function peindreNeuve($item, ligne) {
  if (!ligne.neuve) return;
  COLONNES.forEach((c, i) => safe('surlignage c' + (i + 1), () => classe(elementLigne($item, '#c' + (i + 1)), CLASSE_NEUVE, true)));
  classe(elementLigne($item, '#c1'), CLASSE_COURANTE, ligne.jumelage === courante);
  if (ligne.nbNeuves < 2) return;
  safe('lien vers la ligne suivante', () => {
    const i = COLONNES.findIndex((c) => c.id === 'porteur');
    const cell = elementLigne($item, '#c' + (i + 1));
    if (!cell) return;
    const lien = ligne.neuve < ligne.nbNeuves ? '▼ Ligne suivante' : '▲ Première ligne';
    cell.html = '<p class="' + CLASSE_TEXTE + '" style="margin:0;">' + esc(ligne.porteur) + ' <u>' + lien + '</u></p>';
    cell.onClick(() => allerANeuve(ligne.neuve));   // `neuve` commence à 1 : c'est le rang (depuis 0) de la suivante
  });
}

/** Boutons « Précédente » / « Suivante » : visibles seulement s'il y a au moins deux lignes surlignées à l'écran. */
const navLotCablee = new Set();
function peindreNavLot() {
  const n = suiteNeuves.length;
  const i = Math.max(0, suiteNeuves.findIndex((x) => x.jumelage === courante));
  [
    { ids: IDS_LOT_PRECEDENT, texte: '▲ Précédente', cote: 'lpc-nav-lot-precedent', pas: -1 },
    { ids: IDS_LOT_SUIVANT, texte: '▼ Suivante (' + (i + 1) + '/' + n + ')', cote: 'lpc-nav-lot-suivant', pas: 1 },
  ].forEach((b) => {
    const el = premier(b.ids);
    if (!el || typeof el.onClick !== 'function') return;
    if (n < 2) { classe(el, 'lpc-nav-lot', false); classe(el, b.cote, false); try { el.hide(); } catch (e) { /* ignoré */ } return; }
    if (!navLotCablee.has(el.id)) {
      navLotCablee.add(el.id);
      console.log('[LPC][AdminJumelage] navigation du lot : #' + el.id + ' (' + el.type + ')');
      el.onClick(() => allerANeuve(Math.max(0, suiteNeuves.findIndex((x) => x.jumelage === courante)) + b.pas));
    }
    try { if (el.label !== undefined) el.label = b.texte; else el.text = b.texte; } catch (e) { /* ignoré */ }
    classe(el, 'lpc-nav-lot', true); classe(el, b.cote, true);
    montrer(el);
  });
}

/** Position de la page : { y, vue, page } en pixels ; null si Wix ne la donne pas. */
async function positionPage() {
  try { const b = await wixWindowFrontend.getBoundingRect(); return b ? { y: b.scroll.y, vue: b.window.height, page: b.document.height } : null; } catch (e) { return null; }
}

/**
 * Amène une ligne du lot à l'écran. On s'arrête sur la ligne PRÉCÉDENTE (ou l'en-tête) : la ligne visée est ainsi entièrement visible, avec son contexte.
 * `scrollTo()` d'un élément ne signale pas qu'il n'a rien fait : la position est relue ensuite. Si la page n'a pas bougé alors que la ligne est loin,
 * repli sur une position ESTIMÉE (rang de la ligne rapporté à la hauteur de la page).
 */
async function defilerVers(r, cible) {
  const avant = await positionPage();
  let attente = null, erreur = '';
  try {
    const entete = cible.avant ? null : optionnel('#h1');
    if (entete) attente = entete.scrollTo();
    else r.forItems([cible.avant || cible.item], ($item) => { attente = $item('#c1').scrollTo(); });
    await Promise.race([attente, pause(DEFILEMENT_MAX_MS)]);
  } catch (e) { erreur = (e && e.message) || String(e); }
  const apres = await positionPage();
  if (!avant || !apres) return 'position inconnue' + (erreur ? ' | ' + erreur : '');
  const estime = Math.round(HAUT_LISTE_PX + (cible.rang / Math.max(1, idsAffiches.size)) * Math.max(0, apres.page - HAUT_LISTE_PX - BAS_LISTE_PX));
  const immobile = Math.abs(apres.y - avant.y) < 5;
  const bilan = 'page ' + Math.round(avant.y) + ' -> ' + Math.round(apres.y) + ', ligne estimée à ' + estime + (erreur ? ' | ' + erreur : '');
  if (!immobile || (estime > apres.y - apres.vue / 2 && estime < apres.y + apres.vue)) return bilan;
  try { await wixWindowFrontend.scrollTo(0, Math.max(0, Math.round(estime - apres.vue / 3))); } catch (e) { return bilan + ' | repli KO : ' + (e && e.message); }
  return bilan + ' | REPLI sur la position estimée';
}

/** Défile jusqu'à la n-ième ligne du lot (depuis 0 ; après la dernière, la première, et inversement), une fois celle-ci dessinée par Wix. */
let trajet = 0;
async function allerANeuve(rang) {
  const n = suiteNeuves.length;
  const r = premier(IDS_REPETEUR);
  if (!n || !r) return;
  const moi = ++trajet;   // un nouveau clic annule l'attente du précédent
  const cible = suiteNeuves[((rang % n) + n) % n];
  const ancienne = suiteNeuves.find((x) => x.jumelage === courante);
  courante = cible.jumelage;
  safe('ligne courante', () => {
    if (ancienne && ancienne !== cible) r.forItems([ancienne.item], ($item) => classe($item('#c1'), CLASSE_COURANTE, false));
    r.forItems([cible.item], ($item) => classe($item('#c1'), CLASSE_COURANTE, true));
  });
  safe('navigation du lot', peindreNavLot);
  const limite = Date.now() + ATTENTE_MAX_LIGNE_MS;
  const prete = () => itemsDessines.has(cible.item) && (!cible.avant || itemsDessines.has(cible.avant));
  if (!prete()) {
    while (!prete() && Date.now() < limite) { await pause(100); if (moi !== trajet) return; }
    await pause(300);   // laisse le navigateur placer les lignes qui viennent d'être dessinées
  }
  if (moi !== trajet || !idsAffiches.has(cible.item)) return;
  const bilan = await defilerVers(r, cible);
  console.log('[LPC][AdminJumelage] ligne du lot ' + (((rang % n) + n) % n + 1) + '/' + n + ' | dessinée : ' + prete() + ' | ' + bilan);
}

/** Élément texte d'une ligne s'il existe VRAIMENT (un `$item` d'ID absent renvoie un objet sans méthodes). */
function elementLigne($item, id) {
  try { const e = $item(id); return e && typeof e.onClick === 'function' ? e : null; } catch (err) { return null; }
}

// 05/10 : plus AUCUN bouton dans les lignes (Wix déclarait les boutons masqués mais les affichait partout ; les textes se comportent).
// Les textes de ligne portent les actions. Un style posé par le code (`style.*`) n'est PAS rendu sur les textes (05/10) : l'apparence de
// bouton vient de CLASSES CSS (global.css, voir Code/lpc-boutons.css) que le code pose / retire par `customClassList`.
//   #c10 = « Jumeler » (classe lpc-bouton-plein) ou « Annuler » (lpc-bouton-contour), selon l'action du SERVEUR ; masqué sinon
//   #c9  = « Mail au porteur » (lpc-bouton-plein) seulement si `emailPossible` ; aussi le message de la ligne (sans classe)
// Un texte sans contenu est MASQUÉ (hide), sinon son fond et sa bordure resteraient visibles comme un bouton vide.
const CELLULE_ACTION = '#c10';
const CELLULE_EMAIL = '#c9';
let classesLues = false;
/** Classes d'apparence : variante = 'plein' | 'contour' | null (aucune classe, ex. message). */
function classer(cell, variante) {
  let l = null;
  try { l = cell.customClassList; } catch (e) { l = null; }
  if (!l || typeof l.add !== 'function') { if (!classesLues) { classesLues = true; console.warn('[LPC][AdminJumelage] customClassList indisponible : classes non posées'); } return; }
  try {
    l.remove('lpc-bouton'); l.remove('lpc-bouton-plein'); l.remove('lpc-bouton-contour');
    if (variante) { l.add('lpc-bouton'); l.add('lpc-bouton-' + variante); }
  } catch (e) { console.warn('[LPC][AdminJumelage] classes KO :', e && e.message); }
  if (!classesLues) { classesLues = true; console.log('[LPC][AdminJumelage] customClassList disponible, classes posées :', variante || '(aucune)'); }
}
/** Texte d'action : contenu + classe, masqué si vide. */
function peindreTexteAction(cell, contenu, variante) {
  if (!cell) return;
  if (!contenu) { try { cell.text = ''; } catch (e) { /* ignoré */ } try { cell.hide(); } catch (e) { /* ignoré */ } return; }
  try { cell.text = contenu; } catch (e) { /* ignoré */ }
  classer(cell, variante);
  try { cell.show(); } catch (e) { /* ignoré */ }
}

let dernierClicLien = 0;
/** Liens de la ligne (06/10) : le serveur crée le ticket de l'organisme du résident, puis la page ouvre la fiche. `depuis` ramène ici. */
async function ouvrirFiche(ligne, type) {
  const t = Date.now();
  if (t - dernierClicLien < 600) return;   // anti-doublon
  dernierClicLien = t;
  hideErr();
  try {
    const res = type === 'organisme' ? await adminOuvrirOrganismeDuResident({ resident: ligne.id }) : await adminOuvrirResidentsDuResident({ resident: ligne.id });
    console.log('[LPC][AdminJumelage] ouverture', type, res);
    if (res && res.refuse) { wixLocation.to('/'); return; }
    if (res && res.ok) { wixLocation.to((type === 'organisme' ? '/adminorganisme' : '/adminresidents') + '?depuis=' + (tous ? 'jumelages' : 'jumelage')); return; }
    showErr("Impossible d'ouvrir cette fiche.");
  } catch (e) {
    console.error('[LPC][AdminJumelage] ouverture KO:', e);
    showErr("Impossible d'ouvrir cette fiche.");
  }
}

let elementsTraces = false;
function remplirItem($item, ligne) {
  COLONNES.forEach((c, i) => safe('cellule c' + (i + 1), () => {
    const cell = $item('#c' + (i + 1));
    if (!cell) return;
    const texte = ligne[c.id] == null ? '' : String(ligne[c.id]);
    if (c.lien && texte && ligne.id) {
      // Nom du résident -> /adminresidents ; institution -> /adminorganisme (souligné + clic ; le ticket est créé côté serveur)
      try { if (cell.html !== undefined) cell.html = '<p class="' + CLASSE_TEXTE + '" style="margin:0;"><u>' + esc(texte) + '</u></p>'; else cell.text = texte; } catch (e) { cell.text = texte; }
      try { if (typeof cell.onClick === 'function') cell.onClick(() => ouvrirFiche(ligne, c.lien === 'organisme' ? 'organisme' : 'residents')); } catch (e) { /* ignoré */ }
    } else cell.text = coupe(c.id, texte);
    cell.show();
  }));
  itemsDessines.add(ligne._id);
  safe('ligne du dernier lot', () => peindreNeuve($item, ligne));
  // Cellules de colonne inutilisées (#c8 : vide) : masquées
  for (let i = COLONNES.length; i < DERNIERE_CELLULE_COLONNE; i++) safe('cellule inutilisée c' + (i + 1), () => {
    const x = $item('#c' + (i + 1));
    try { x.text = ''; } catch (e) { /* ignoré */ }   // contenu vidé d'abord : même si Wix n'honore pas le masquage dans le répéteur, rien ne s'affiche
    cacher(x);
  });

  const action = elementLigne($item, CELLULE_ACTION);
  const mail = elementLigne($item, CELLULE_EMAIL);
  if (!elementsTraces) { elementsTraces = true; console.log('[LPC][AdminJumelage] éléments de ligne : action ' + CELLULE_ACTION + ' = ' + (action ? action.type : 'ABSENT')
    + ' | mail ' + CELLULE_EMAIL + ' = ' + (mail ? mail.type : 'ABSENT')); }

  safe('action de la ligne', () => {
    if (!action) return;
    peindreTexteAction(action, ligne.action ? LIBELLES[ligne.action] : '', ligne.action === 'jumeler' ? 'plein' : 'contour');
    // Le clic est branché même sur un texte masqué : agir() ignore une ligne sans action
    action.onClick(() => agir(ligne, action, $item));
  });
  safe('« Mail au porteur »', () => {
    if (!mail) return;
    ligne.lienPret = false;   // ligne redessinée : le lien du brouillon n'est plus dans la cellule
    peindreTexteAction(mail, ligne.emailPossible ? (ligne.mailEnvoye || LIBELLE_EMAIL) : '', ligne.mailEnvoye ? 'contour' : 'plein');   // 01/12 : « Envoyé le jj/mm » si le relevé Gmail a vu partir le mail
    mail.onClick(() => {
      if (!ligne.emailPossible) return;
      if (!ligne.lienPret) envoyerEmail(mail, ligne);
      else if (ligne.corpsACopier) copierTexte(ligne.corpsACopier);   // 30/11 : message long, copie retentée au clic sur « Ouvrir le brouillon »
    });
  });
}

// ─── message dans la ligne ───────────────────────────────────────────────
// Jumeler sans porteur choisi : le message s'affiche dans #c9 DE LA LIGNE cliquée (05/10 : plus #c10), à la place de son contenu éventuel
// (« Mail au porteur » n'existe que sur une ligne déjà jumelée, jamais sur une ligne « Jumeler »), sans classe de bouton, puis #c9
// retrouve son état d'origine après quelques secondes.
const MSG_SANS_PORTEUR = 'Vous devez sélectionner un porteur';
const CELLULE_MESSAGE = '#c9';
const DUREE_MESSAGE_MS = 4000;
function messageLigne($item, texte, ligne) {
  const cell = elementLigne($item, CELLULE_MESSAGE);
  if (!cell) { showErr(texte); return; }   // pas de cellule #c9 : repli sur le message de la page
  try { cell.text = texte; } catch (e) { /* ignoré */ }
  classer(cell, null);   // le message n'est pas un bouton
  try { cell.show(); } catch (e) { /* ignoré */ }
  // Retour à l'état d'origine : contenu recalculé depuis la ligne (jamais relu dans la cellule), puis, si la liste n'a pas été redessinée
  // entre-temps, redessin complet (recrée les items : fiable même si le masquage d'une cellule déjà posée est resté sans effet).
  const n = rendu;
  setTimeout(() => {
    console.log('[LPC][AdminJumelage] fin du message de ligne');
    try { peindreTexteAction(cell, ligne && ligne.emailPossible ? (ligne.mailEnvoye || LIBELLE_EMAIL) : '', ligne && ligne.mailEnvoye ? 'contour' : 'plein'); } catch (e) { /* ligne déjà redessinée */ }
    if (n === rendu && !occupe) { redessinerLigne(ligne); safe('redessin après message', afficher); }
  }, DUREE_MESSAGE_MS);
}

// ─── actions ─────────────────────────────────────────────────────────────
// Texte d'action en attente de la réponse du serveur (lente) : il devient « En cours… » (la ligne est redessinée dès la réponse).
function attente(cell) {
  if (!cell) return;
  try { cell.text = 'En cours…'; } catch (e) { /* ignoré */ }
}

async function agir(ligne, bouton, $item) {
  if (occupe || !ligne || !ligne.action) return;
  hideErr();
  if (ligne.action === 'jumeler') {   // contrôles côté page pour un message immédiat ; le serveur recontrôle tout
    if (!d.selection) { messageLigne($item, MSG_SANS_PORTEUR, ligne); return; }
    if (d.selection.libres < 1) { showErr(d.selection.nom + ' n’a plus de place libre : choisissez un autre porteur.'); return; }
  }
  occupe = true;
  attente(bouton);
  const porteur = d.selection ? d.selection.id : AUCUN;   // « Annuler » n'a pas besoin du porteur : il retire le jumelage DE LA LIGNE (`jumelage`)
  let fraiche = null;
  try {
    const appelServeur = ligne.action === 'annuler' ? adminAnnulerJumelage : adminJumeler;
    console.log('[LPC][AdminJumelage] clic', ligne.action, '| résident :', ligne.id, '| porteur :', porteur || '(aucun)', '| jumelage :', ligne.jumelage || '(aucun)', '| tous :', tous);
    const res = await appelServeur({ ticket, porteur, resident: ligne.id, jumelage: ligne.jumelage || '', tous });
    console.log('[LPC][AdminJumelage] ' + ligne.action, res && res.ok);
    if (res && res.refuse) { wixLocation.to('/'); return; }
    if (res && res.ok && res.donnees && res.donnees.ok) fraiche = res.donnees;   // nouvel état renvoyé avec la réponse : pas de relecture
    if (!res || !res.ok) {
      const msg = {
        'ticket-invalide': 'La session a expiré. Retournez à la liste et rouvrez le jumelage.',
        'ecriture': 'Écriture impossible dans Jumelages (voir Site Monitoring).',
        'pas-de-porteur': MSG_SANS_PORTEUR,
        'complet': 'Ce porteur n’a plus de place libre : choisissez un autre porteur.',
      }[res && res.reason] || 'Action impossible (état modifié entre-temps). La liste a été actualisée.';
      showErr(msg);
    }
  } catch (e) {
    console.error('[LPC][AdminJumelage] action KO:', e);
    showErr('Une erreur est survenue, merci de réessayer dans un instant.');
  } finally {
    occupe = false;
  }
  porteurChoisi = porteur;
  redessinerLigne(ligne);   // 26/11 c : « En cours… » effacé même si la ligne n'a pas changé (échec)
  if (fraiche) appliquer(fraiche);
  else await charger(false);   // échec : relit l'état réel
}

// ─── jumelage EN LOT (26/11) ─────────────────────────────────────────────
// Bouton #btnJumelerLot (hors du répéteur) : visible quand un porteur avec des places libres est choisi et qu'au moins une ligne « à jumeler »
// est affichée. Premier clic : « Confirmer : N résidents ? » ; second clic (dans les 6 s) : le serveur choisit et jumelle N résidents parmi
// les lignes affichées (résidents qui ont le moins de porteurs d'abord, groupés par institution). N = places libres au plus.
const candidatsLot = () => lignesVisibles().filter((l) => l.action === 'jumeler').map((l) => l.id);
const nbLot = () => (d.selection ? Math.min(d.selection.libres, new Set(candidatsLot()).size) : 0);
function libelleBouton(b, texte) {
  try { b.label = texte; } catch (e) { /* pas un bouton */ }
}
function peindreLot() {
  const b = premier(IDS_LOT);
  if (!b) return;
  if (!lotCable) {
    if (typeof b.onClick === 'function') { lotCable = true; b.onClick(() => jumelerEnLot(b)); console.log('[LPC][AdminJumelage] clic du bouton Jumeler en lot branché'); }
    else console.warn('[LPC][AdminJumelage] le bouton Jumeler en lot n’accepte pas de clic (type ' + b.type + ')');
  }
  lotConfirme = 0;
  const n = nbLot();
  if (!d.selection || n < 1) { cacher(b); return; }
  libelleBouton(b, 'Jumeler par lot (' + n + ')');
  try { if (typeof b.enable === 'function') b.enable(); } catch (e) { /* ignoré */ }
  montrer(b);
}
async function jumelerEnLot(b) {
  console.log('[LPC][AdminJumelage] clic Jumeler en lot | occupé :', occupe, '| porteur choisi :', Boolean(d.selection), '| à jumeler :', nbLot(), '| confirmation en attente :', Boolean(lotConfirme));
  if (occupe) return;   // 26/11 c : clic pendant le traitement (le loader est affiché) : ignoré sans message
  if (!d.selection) { showErr(MSG_SANS_PORTEUR); return; }
  const n = nbLot();
  if (n < 1) { showErr('Aucun résident à jumeler dans la liste affichée.'); return; }
  const t = Date.now();
  if (!lotConfirme || t - lotConfirme > DUREE_CONFIRMATION_LOT_MS) {
    lotConfirme = t;
    libelleBouton(b, 'Confirmer : ' + n + ' résident' + (n > 1 ? 's' : '') + ' ?');
    showErr('Cliquez encore sur le bouton dans les ' + Math.round(DUREE_CONFIRMATION_LOT_MS / 1000) + ' secondes pour jumeler ' + n + ' résident' + (n > 1 ? 's' : '') + ' avec ' + d.selection.nom + '.', COULEUR_CONFIRMATION);
    setTimeout(() => { if (lotConfirme === t && !occupe) { peindreLot(); hideErr(); } }, DUREE_CONFIRMATION_LOT_MS);
    return;
  }
  if (t - lotConfirme < DELAI_MIN_CONFIRMATION_LOT_MS) {   // 26/11 c : rafale de clics accumulés : ce n'est pas une confirmation
    console.log('[LPC][AdminJumelage] second clic ' + (t - lotConfirme) + ' ms après le premier : ignoré (rafale)');
    return;
  }
  lotConfirme = 0;
  hideErr();
  occupe = true;
  libelleBouton(b, 'En cours…');
  const loader = premier(IDS_LOADER);
  if (loader) { try { loader.show(); } catch (e) { /* ignoré */ } }
  try { if (typeof b.disable === 'function') b.disable(); } catch (e) { /* ignoré */ }
  const porteur = d.selection.id;
  const nom = d.selection.nom;
  const jumelagesAvant = new Set((d.lignes || []).map((l) => l.jumelage).filter(Boolean));   // 04/12 : les lignes du lot = jumelages absents avant
  const demandes = new Set(candidatsLot());
  let fraiche = null;
  try {
    console.log('[LPC][AdminJumelage] jumelage en lot | porteur :', porteur, '| candidats affichés :', candidatsLot().length, '| places :', d.selection.libres);
    const res = (await adminJumelerLot({ ticket, porteur, tous, residents: Array.from(demandes) })) || {};
    console.log('[LPC][AdminJumelage] jumelage en lot', { ok: res.ok, nb: res.nb, reason: res.reason });
    if (res.refuse) { wixLocation.to('/'); return; }
    if (res.ok && res.donnees && res.donnees.ok) fraiche = res.donnees;
    if (res.ok) showErr((res.nb || 0) + ' résident' + ((res.nb || 0) > 1 ? 's' : '') + ' jumelé' + ((res.nb || 0) > 1 ? 's' : '') + ' avec ' + nom + '.', '#1E8449');
    else {
      showErr({
        'ticket-invalide': 'La session a expiré. Retournez à la liste et rouvrez le jumelage.',
        'ecriture': 'Écriture impossible dans Jumelages (voir Site Monitoring).',
        'pas-de-porteur': MSG_SANS_PORTEUR,
        'complet': 'Ce porteur n’a plus de place libre : choisissez un autre porteur.',
        'aucun-resident': 'Aucun résident à jumeler avec ce porteur dans la liste affichée.',
      }[res.reason] || 'Jumelage par lot impossible (état modifié entre-temps). La liste a été actualisée.');
    }
  } catch (e) {
    console.error('[LPC][AdminJumelage] jumelage en lot KO:', e);
    showErr('Une erreur est survenue, merci de réessayer dans un instant.');
  } finally {
    occupe = false;
  }
  porteurChoisi = porteur;
  try {
    if (fraiche) {
      oublierNeuves();
      neuves = new Set(fraiche.lignes.filter((l) => l.type === 'jumelage' && l.jumelage && !jumelagesAvant.has(l.jumelage)
        && demandes.has(l.id) && String(l.porteur).indexOf('Jumelé avec ' + nom) === 0).map((l) => l.jumelage));
      neuvesForcees = neuves.size > 0;
      console.log('[LPC][AdminJumelage] lignes du lot à surligner :', neuves.size);
      const msg = premier(IDS_ERREUR);   // le message de réussite reste affiché : appliquer() n'efface pas #errorText
      appliquer(fraiche);
      if (msg) montrer(msg);
    } else await charger(false);
  } finally {
    if (loader) { try { loader.hide(); } catch (e) { /* ignoré */ } }   // masqué seulement une fois la liste actualisée
  }
  if (suiteNeuves.length) allerANeuve(0).catch((e) => console.error('[LPC][AdminJumelage] défilement KO:', e));
}

// ─── e-mail de jumelage au porteur (03/10, bouton de LIGNE depuis le 04/10) ───
// Le bouton #btnEmailPorteur est dans le MODÈLE DE LIGNE du répéteur (là où Bruno l'a posé) : une ligne l'affiche seulement si le porteur
// de son jumelage a rempli son quota (`emailPossible`, décidé par le serveur, recontrôlé au clic). Un clic = fenêtre de rédaction Gmail
// pour ce porteur : rien n'est envoyé par le site.
async function envoyerEmail(bouton, ligne) {
  console.log('[LPC][AdminJumelage] clic sur le bouton e-mail | occupé :', occupe, '| porteur complet :', Boolean(ligne && ligne.emailPossible));
  if (occupe || !ligne) return;
  hideErr();
  occupe = true;
  try { if (bouton && typeof bouton.disable === 'function') bouton.disable(); } catch (e) { /* ignoré */ }
  try {
    const res = (await adminEmailPorteur({ jumelage: ligne.jumelage || '', resident: ligne.id })) || {};   // 26/11 : porteur du jumelage de la ligne
    console.log('[LPC][AdminJumelage] e-mail porteur', { ok: res.ok, reason: res.reason, nb: res.nb, sansAccord: res.sansAccord });
    if (res.refuse) { wixLocation.to('/'); return; }
    if (!res.ok) {
      showErr({
        'quota-non-rempli': 'Le quota de ce porteur n’est pas rempli : l’e-mail n’est pas disponible.',
        'pas-d-email': 'Ce porteur n’a pas d’adresse e-mail enregistrée.',
        'pas-porteur': 'Ce membre n’écrit pas de cartes (ou n’a pas indiqué leur nombre).',
        'pas-de-jumelage': 'Ce résident n’a pas de porteur jumelé.',
        'plusieurs-porteurs': 'Ce résident a plusieurs porteurs : utilisez « Mail au porteur » sur la ligne du porteur concerné.',
      }[res.reason] || 'Impossible de préparer l’e-mail.');
      return;
    }
    let url = urlGmail(res);
    let note = '';
    if (res.sansAccord > 0) note += res.sansAccord + ' résident' + (res.sansAccord > 1 ? 's' : '') + ' sans accord RGPD enregistré : à vérifier avant d’envoyer. ';
    // Repli : texte du brouillon affiché (si #texteEmail existe) ; copié dans le presse-papiers si le lien est long
    const zone = premier(IDS_TEXTE_EMAIL);
    if (zone) { try { zone.text = 'À : ' + res.a + '\nObjet : ' + res.objet + '\n\n' + res.corps; montrer(zone); } catch (e) { /* ignoré */ } }
    ligne.corpsACopier = '';
    if (url.length > LONGUEUR_MAX_URL) {   // 30/11 : lien trop long pour Gmail (400) : brouillon sans le corps, texte copié
      const longueur = url.length;
      url = urlGmail({ a: res.a, objet: res.objet, corps: CORPS_A_COLLER });
      ligne.corpsACopier = res.corps;   // copie retentée au second clic
      const copie = await copierTexte(res.corps);
      console.log('[LPC][AdminJumelage] e-mail porteur : lien de ' + longueur + ' caractères, corps retiré du lien, copie ' + (copie ? 'OK' : 'KO'));
      note += copie
        ? 'Message long : son texte est copié dans le presse-papiers. Dans Gmail, remplacez la ligne entre crochets par le texte (Ctrl+Maj+V, pour garder les retours à la ligne). '
        : 'Message long : la copie dans le presse-papiers a échoué ; elle sera retentée quand vous cliquerez sur « ' + LIBELLE_LIEN_BROUILLON + ' ». ';
    }
    if (NOUVEL_ONGLET && bouton && bouton.html !== undefined) {
      try {
        bouton.html = '<p class="' + CLASSE_TEXTE + '"><a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none">' + LIBELLE_LIEN_BROUILLON + '</a></p>';
        ligne.lienPret = true;   // le second clic ouvre le lien : le gestionnaire ne recompose pas le brouillon
        showErr((note + 'Brouillon prêt : cliquez sur « ' + LIBELLE_LIEN_BROUILLON + ' » (nouvel onglet).').trim(), note ? '#B9770E' : '#1E8449');
        return;
      } catch (e) { console.warn('[LPC][AdminJumelage] lien nouvel onglet KO, repli même onglet :', e && e.message); }
    }
    if (note) showErr(note.trim(), '#B9770E');
    wixLocation.to(url);
  } catch (e) {
    console.error('[LPC][AdminJumelage] e-mail porteur KO:', e);
    showErr('Impossible de préparer l’e-mail, merci de réessayer dans un instant.');
  } finally {
    occupe = false;
    try { if (bouton && typeof bouton.enable === 'function') bouton.enable(); } catch (e) { /* ignoré */ }
  }
}

// ─── navigation vers les listes de /admin ────────────────────────────────
const URL_JUMELAGES = '/adminjumelages?tous=1';
// Style commun des boutons de navigation (04/10) : inactif = fond blanc, texte et bordure #C61010 ; actif (la page visée = celle-ci) = fond #C61010, texte et bordure blancs
const NAV_ACTIF = 'jumelages';
function peindreNav(b, actif) {
  const rouge = '#C61010', blanc = '#FFFFFF';
  if (!b || !b.style) return;
  try { b.style.backgroundColor = actif ? rouge : blanc; } catch (e) { /* ignoré */ }
  try { b.style.color = actif ? blanc : rouge; } catch (e) { /* ignoré */ }
  try { b.style.borderColor = actif ? blanc : rouge; } catch (e) { /* ignoré */ }
  try { b.style.borderWidth = 1; } catch (e) { /* ignoré */ }
}
const NAV_ADMIN = [
  { cle: 'membres', ids: ['#ongletMembresAdmin', '#ongletProfil', '#ongletMembres'], libelle: /^(profil|membres?)$/i },
  { cle: 'organismes', ids: ['#ongletOrganismesAdmin', '#ongletOrganisme', '#ongletOrganismes'], libelle: /^organismes?$/i },
  { cle: 'residents', ids: ['#ongletResidentsAdmin', '#ongletResidents', '#button10'], libelle: /^r[ée]sidents?$/i },
  // Bouton « Jumelage » (02/10) : /adminjumelages avec TOUS les résidents (?tous=1). Son lien d'éditeur pointait vers /mes-residents : le code le remplace.
  { cle: 'jumelages', ids: ['#ongletsJumelagesAdmin', '#ongletsJumelages', '#ongletJumelagesAdmin', '#ongletJumelages'], libelle: /^jumelages?$/i, url: URL_JUMELAGES },
];
function cablerNavigationAdmin() {
  let boutons = [];
  try { const t = $w('Button'); for (let i = 0; i < t.length; i++) boutons.push(t[i]); } catch (e) { boutons = []; }
  // 09/10 : bouton « Créer un membre » (section Navigation globale) câblé sur TOUTES les pages admin, pas seulement /admin
  try {
    const bc = $w('#btnCreerMembre');
    if (bc && bc.length !== 0 && typeof bc.onClick === 'function') {
      bc.onClick(() => wixLocation.to('/adminprofil?mode=creation'));
      try { bc.link = '/adminprofil?mode=creation'; } catch (e) { /* repli sur le clic */ }
    }
  } catch (e) { /* bouton absent de cette page */ }
  NAV_ADMIN.forEach((n) => {
    let b = null;
    for (const id of n.ids) { b = optionnel(id); if (b) break; }
    if (!b) b = boutons.find((x) => !/^btn/i.test(String(x.id || '')) && n.libelle.test(String(x.label || '').trim())) || null;   // jamais un bouton d'action « Btn… »
    if (!b) { console.warn('[LPC][AdminJumelage] bouton « ' + n.cle + ' » introuvable'); return; }
    const url = n.url || '/admin?onglet=' + n.cle;
    montrer(b);
    try { b.link = url; } catch (e) { /* repli sur le clic */ }
    if (typeof b.onClick === 'function') b.onClick(() => { if (n.url === URL_JUMELAGES) versTous(); else wixLocation.to(url); });
    peindreNav(b, n.cle === NAV_ACTIF);
  });
  // Diagnostic (02/10) : boutons de la page avec leur lien d'éditeur, pour repérer le bouton « Jumelage » s'il n'est pas reconnu
  try { console.log('[LPC][nav] boutons :', boutons.map((x) => { let l = ''; try { l = String(x.link || ''); } catch (e) { l = '?'; } return '#' + x.id + ' « ' + String(x.label || '').slice(0, 20) + ' » → ' + (l || '(aucun)'); }).join(' | ')); } catch (e) { /* ignoré */ }
  // Tout bouton dont le lien d'éditeur pointe encore vers /mes-residents (ancien bouton « Résidents » devenu « Jumelage ») est redirigé
  boutons.filter((x) => { try { return /mes-residents/i.test(String(x.link || '')); } catch (e) { return false; } }).forEach((b) => {
    try { b.link = URL_JUMELAGES; } catch (e) { /* repli sur le clic */ }
    if (typeof b.onClick === 'function') b.onClick(() => versTous());
    console.log('[LPC] bouton #' + b.id + ' (lien /mes-residents) redirigé vers ' + URL_JUMELAGES);
  });
}

// ─── messages ────────────────────────────────────────────────────────────
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function showErr(msg, couleur) {
  console.warn('[LPC][AdminJumelage] message :', msg);
  const e = premier(IDS_ERREUR);
  if (!e) { console.error('[LPC][AdminJumelage] #errorText introuvable : message non affiché'); return; }
  try {
    if (e.html !== undefined) e.html = '<p class="' + CLASSE_TEXTE + '" style="color:' + (couleur || COULEUR_ERREUR) + '; margin:0;">' + esc(msg) + '</p>';
    else if (e.text !== undefined) e.text = msg;
    if (e.expand) e.expand();
    if (e.show) e.show();
  } catch (err) { console.error('[LPC][AdminJumelage] affichage du message KO :', err); }
}
function hideErr() {
  IDS_ERREUR.forEach((id) => {
    const e = optionnel(id);
    if (!e) return;
    try {
      if (e.html !== undefined) e.html = '<p style="color:transparent; margin:0;">&nbsp;</p>';
      else if (e.text !== undefined) e.text = '';
      if (e.collapse) e.collapse();
    } catch (err) { /* ignoré */ }
  });
}

// ─── utilitaires tolérants aux ID manquants ──────────────────────────────
/** « 90 membres, 90 cartes, 9 résidents dans 3 institutions et 6 jumelages » (totaux du site, adminTotaux) ; séparateur de milliers : point. */
function texteTotaux(t) {
  const f = (n) => String(Number(n) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const p = (n, u, m) => f(n) + ' ' + ((Number(n) || 0) > 1 ? m : u);
  // 01/12 : « … résidents dans N institutions … » (organismes qui ont au moins un résident actif), si le serveur le renvoie
  const inst = t.institutions == null ? '' : ' dans ' + p(t.institutions, 'institution', 'institutions');
  return p(t.membres, 'membre', 'membres') + ', ' + p(t.cartes, 'carte', 'cartes') + ', ' + p(t.residents, 'résident', 'résidents') + inst + ' et ' + p(t.jumelages, 'jumelage', 'jumelages');
}
let totauxSite = null;
const IDS_TOTAUX_SITE = ['#TotauxMembresetJumelage', '#TotauxAdmin', '#TotauxMembresetJumelageAdmin'];
/** Écrit les totaux du site dans #TotauxMembresetJumelage (12/10) ; élément absent : avertissement, rien d'autre. */
async function peindreTotauxSite() {
  const e = premier(IDS_TOTAUX_SITE);
  if (!e) { console.warn('[LPC][AdminJumelage] #TotauxMembresetJumelage introuvable : totaux du site non affichés (à créer dans l’éditeur)'); return; }
  if (!totauxSite) {
    try { const t = await adminTotaux(); if (t && t.ok) totauxSite = t; }
    catch (x) { console.warn('[LPC][AdminJumelage] adminTotaux KO :', x && x.message); }
  }
  if (!totauxSite) return;
  try { e.text = texteTotaux(totauxSite); montrer(e); montrerParents(e); } catch (x) { console.warn('[LPC][AdminJumelage] totaux KO :', x && x.message); }
}

/** Réaffiche les conteneurs masqués ou repliés au-dessus d'un élément (jusqu'à la section). */
function montrerParents(el) {
  try {
    let x = el && el.parent;
    for (let i = 0; x && i < 6; i++) {
      const id = String(x.id || '');
      if (/^(section|page|masterpage)/i.test(id)) break;
      if (x.hidden === true || x.collapsed === true) montrer(x);
      x = x.parent;
    }
  } catch (e) { /* ignoré */ }
}

function safe(label, fn) {
  try { return fn(); } catch (e) { console.error('[LPC][AdminJumelage] ' + label + ' KO:', e); }
}
function optionnel(id) {
  try { const e = $w(id); return e && typeof e.type === 'string' ? e : null; }
  catch (err) { return null; }
}
function premier(ids) {
  for (const id of ids) { const e = optionnel(id); if (e) return e; }
  return null;
}
function montrer(el) {
  if (!el) return;
  try { if (el.expand) el.expand(); } catch (e) { /* ignoré */ }
  try { if (el.show) el.show(); } catch (e) { /* ignoré */ }
}
function cacher(el) {
  if (!el) return;
  try { if (el.collapse) el.collapse(); } catch (e) { /* ignoré */ }
  try { if (el.hide) el.hide(); } catch (e) { /* ignoré */ }
}

// ─── bouton « Jumelage » de la navigation (02/10) ────────────────────────
// Trouvé SANS dépendre d'un ID exact : ID connus, puis tout élément (bouton, icône, boîte, texte) dont l'ID contient « jumelage »
// (casse ignorée, hors boutons d'action « Btn… »), puis un bouton libellé « Jumelage(s) ». Lien posé ET clic branché. La console dit
// ce qui a été trouvé, ou liste les éléments dont l'ID contient « jumel » / « onglet ».
function cablerJumelages() {
  const URL = '/adminjumelages?tous=1';
  const ids = ['#ongletsJumelagesAdmin', '#ongletsJumelages', '#ongletJumelagesAdmin', '#ongletJumelages'];
  let b = null;
  for (const id of ids) { try { const e = $w(id); if (e && typeof e.type === 'string') { b = e; break; } } catch (e) { /* suivant */ } }
  const tous = [];
  ['Button', 'IconButton', 'StylableButton', 'Box', 'Container', 'Text'].forEach((type) => {
    let t = null; try { t = $w(type); } catch (e) { t = null; }
    if (!t) return;
    for (let i = 0; i < t.length; i++) tous.push(t[i]);
  });
  if (!b) b = tous.find((x) => /jumelage/i.test(String(x.id || '')) && !/^btn/i.test(String(x.id || ''))) || null;
  if (!b) b = tous.find((x) => { try { return /^\s*jumelages?\s*$/i.test(String(x.label || x.text || '')) && !/^btn/i.test(String(x.id || '')); } catch (e) { return false; } }) || null;
  if (!b) {
    console.warn('[LPC][nav] bouton « Jumelage » INTROUVABLE. Éléments avec « jumel » ou « onglet » dans l’ID :',
      tous.filter((x) => /jumel|onglet/i.test(String(x.id || ''))).map((x) => '#' + x.id + ' (' + x.type + ')').join(' ') || '(aucun)');
    return;
  }
  try { b.link = URL; } catch (e) { console.warn('[LPC][nav] lien non posé sur #' + b.id + ' :', e && e.message); }
  if (typeof b.onClick === 'function') b.onClick(() => versTous());
  try { if (b.show) b.show(); } catch (e) { /* ignoré */ }
  console.log('[LPC][nav] bouton « Jumelage » câblé : #' + b.id + ' (' + b.type + ') → ' + URL);
}
