// Code de PAGE « Mon profil » (/mon-profil), mode « profil » du formulaire générique.
// Page « Membres uniquement ». Depuis le 30/09/2026 la page contient la SECTION GLOBALE du formulaire
// de F1 (mêmes ID : input5, checkboxGroup3…), et non plus son propre formulaire. L'ancien formulaire
// (#blocProfil et ses champs) est masqué dans l'éditeur par Bruno : ce code ne le touche plus.
//
// Différences avec F1 (mode « inscription »), décidées pour l'harmonisation du 30/09 :
//   - pas de consentement RGPD à cocher (donné à l'inscription) : case repliée, jamais exigée ni renvoyée
//   - bouton « Enregistrer » ; redirection vers /merci?f=porteur-mon-profil
//   - AUCUN statut ajouté (les statuts s'acquièrent par F1/F2/F3) ; options de cases = celles des statuts du membre
//   - pas de champ « fonction » : absent du formulaire générique ; la valeur enregistrée n'est pas touchée
//   - le backend est mon-profil.web.js (mise à jour partielle), pas form_1
// Validation identique à F1 : ≥1 capacité, ≥1 disponibilité, nombre de cartes si « Écrire » est cochée,
// consentement image si une nouvelle photo est ajoutée. Prénom et nom exigés (comme avant sur cette page).
//
// Hors section globale, propres à cette page : les onglets (#BoxOnglet, #BoxNav2, #ongletProfil,
// #ongletOrganisme, #ongletResidents), inchangés.

import { authentication, currentMember } from 'wix-members-frontend';
import wixLocation from 'wix-location';
import { getMonProfil, enregistrerMonProfil } from 'backend/mon-profil.web';
import { tracerClient } from 'backend/trace-client.web';
import { estAdmin } from 'backend/admin.web';

// ID de la section globale (identiques à F1, 29/09). Sensibles à la casse.
const EL = {
  prenom: '#input5',
  nom: '#input4',
  telephone: '#input3',
  localite: '#input2',
  commentaire: '#textBox1',
  capacites: '#checkboxGroup3',
  disponibilites: '#checkboxGroup2',
  consentement: '#checkbox2',          // RGPD : replié dans ce mode
  photo: '#uploadButton1',
  consentementPhoto: '#checkbox1',
  bouton: '#button15',
  erreur: '#errorTextAdminProfil',   // 08/10 : paragraphe d'erreur de la section globale, renommé (ancien #text112 gardé en repli)
};
// Éléments facultatifs : photo déjà enregistrée
const EL_OPT = {
  photoActuelle: '#imageX12',
  supprimerPhoto: '#button14',
  blocPhoto: '#box156',
};
// Nombre de cartes (champ texte 1 à 99) : ID candidats, comme dans F1
// Bouton vers /mon-organisme (06/10) : affiché seulement si « Proposer un lieu » est coché ; absent de F1 et de /adminprofil (leur code le replie)
const BTN_ORGANISATION = ['#btnorganisation', '#btnOrganisation'];
// Box des jumelages (#boxResidents et son contenu) : réservée à /adminprofil, replie ici (elle fait partie de la section globale)
// 08/10 (nuit) : décision de Bruno : la box des jumelages affichée partout est la pile #AdminboxResidents > #AdmintitreJumelages + tableau #tableJumelage
// (même code que /adminprofil) ; les éléments « globaux » d'origine (#boxResidents…) sont repliés.
const BOX_ADMIN = ['#AdminboxResidents'];
const SECTION_HERO = ['#Hero', '#hero'];   // section d'en-tête de la page, visible pour un admin seulement (24/10)
const IDS_GLOBAL_A_REPLIER = ['#boxResidents', '#buttonJumelages', '#titreJumelages', '#textjumelage', '#LienJumelages'];   // anciens éléments de la section globale : abandonnés, repliés ici
const IDS_TABLE_JUMELAGES = ['#tableJumelage'];
const COLONNES_JUMELAGES = [
  { dataPath: 'nom', label: 'Nom', type: 'string' },
  { dataPath: 'interets', label: "Centres d'intérêt", type: 'string' },
  { dataPath: 'etablissement', label: 'Établissement', type: 'string' }
];   // 10/10 : les deux dernières colonnes inversées (comme /adminprofil)
// 08/10 : la box est AFFICHÉE ici pour un porteur qui a des jumelages (titre + liste) ; ses boutons restent réservés à /adminprofil
const IDS_TITRE_JUM = ['#AdmintitreJumelages'];   // les ID sont sensibles à la casse
const IDS_TEXTE_JUM = ['#AdmintexteJumelages'];   // abandonné : replié
const IDS_BOUTONS_ADMIN = ['#BtnJumelage', '#buttonSendToPorteur', '#buttonLienMdp'];   // réservés à l'admin (#buttonLienMdp : « Envoyer le lien de mot de passe », 26/10 : visible aux Accueillants sur cette page)
const PAGE_ORGANISME = '/mon-organisme';
const CAPACITE_LIEU = 'proposer un lieu';
const NB_RESIDENTS = ['#input6', '#nbResidentsMax'];
const TITRE_NB = ['#text114', '#TitrenbResidentsMax'];
const AIDE_NB = ['#text113', '#aideNbResidents'];
const EMAIL_IDS = ['#input1', '#email', '#email1'];

// Onglets (hors section globale)
const EL_ONGLETS = {
  ongletProfil: '#ongletProfil',
  ongletOrganisme: '#ongletOrganisme',
  ongletResidents: '#ongletResidents',   // affiché pour les Accueillants avec organisation
};
const BOITE_ONGLETS = ['#BoxOnglet', '#boxOnglet', '#BoxOnglets', '#boxOnglets'];
// Pile intérieure : une pile se referme quand son contenu disparaît, pas une cellule de grille
const PILE_ONGLETS = ['#BoxNav2', '#boxNav2', '#BoxNav', '#boxNav'];
const ONGLET_ACTIF = { fond: '#C0392B', texte: '#FFFFFF' };
const ONGLET_INACTIF = { fond: '#FFFFFF', texte: '#C0392B' };
const STATUTS_ORGANISME = ['Accueillant', 'Partenaire'];
const STATUT_RESIDENTS = 'Accueillant';

const PAGE_MERCI = '/merci?f=porteur-mon-profil';
// Un Accueillant (statut obtenu ici, par la capacité « Accueillir ») SANS organisation est envoyé au formulaire F2 pour décrire son lieu (08/10)
const PAGE_F2 = '/accueillir-des-porteur-de-chaleur';
const LIBELLE_BOUTON = 'Enregistrer';

// Nombre de cartes : proposition d'harmonisation (30/09) = modifiable ici comme dans F1.
// Mettre false pour revenir à l'ancienne règle (lecture seule dès qu'un nombre est enregistré).
const NB_MODIFIABLE = true;
const MOTIF_NB = /^[1-9][0-9]?$/;
const NB_OBLIGATOIRE = true;
const MSG_CHIFFRES = 'Veuillez saisir uniquement des chiffres.';
const DUREE_AIDE_MS = 4000;

const COULEUR_ERREUR = '#C0392B';
const COULEUR_QUESTION = '#B9770E';

let d = {};
let photoASupprimer = false;
let charteAConfirmer = false;   // 02/12 : charte d'engagement non encore acceptée : à cocher avant d'enregistrer ; acceptée : case cochée et grisée
let rgpdAConfirmer = false;   // 08/10 : compte créé par l'admin : la personne doit cocher l'accord RGPD à sa première connexion, sinon pas d'inscription
let nbEnregistre = null;
let champNb;
let minuterieAide = null;

$w.onReady(async () => {
  console.log('[LPC][Profil] version du code : 2026-12-03-a (visites du porteur ; charte d’engagement ; boutons admin masqués pour tous ; section #Hero réservée aux admins ; titre #TitreMonProfil toujours visible : seule la pile #BoxNav2 est masquée ; formulaire générique, mode profil ; traces photo ; bouton organisation ; jumelages du porteur)');
  safe('masquage erreur', hideErr);
  safe('contrôle des ID', checkIds);
  safe('onglet actif', () => marquerOnglet(EL_ONGLETS.ongletProfil, EL_ONGLETS.ongletOrganisme));
  // Onglets, consentement RGPD, champ « nombre de cartes » masqués d'emblée, avant tout appel serveur
  safe('masquage initial', () => {
    // 12/10 : #BoxOnglets reste visible (#TitreMonProfil y est) ; seule la pile des onglets (#BoxNav2) est masquée d'emblée
    cacher(pileOnglets()); cacher(boutonResidents());
    cacher(optionnel(EL.consentement));
    cacher(premier(SECTION_HERO));       // 24/10 : section #Hero réservée à l'admin, réaffichée plus bas pour un admin
    { const h = premier(SECTION_HERO); console.log('[LPC][Profil] #Hero : ' + (h ? 'trouvée, type=' + h.type + ' collapsed=' + h.collapsed + ' hidden=' + h.hidden + ' parent=' + (h.parent && h.parent.id) : 'INTROUVABLE')); }
    cacher(premier(BOX_ADMIN));          // box des jumelages : réaffichée par afficherJumelages() pour un porteur jumelé
    IDS_GLOBAL_A_REPLIER.forEach((id) => cacher(optionnel(id)));
    cacher(premier(BTN_ORGANISATION));   // réaffiché par majBoutonOrganisation() si « Proposer un lieu » est coché
    IDS_BOUTONS_ADMIN.forEach((id) => cacher(optionnel(id)));   // 26/10 : boutons admin masqués d'emblée pour tout membre (le bouton de lien de mot de passe est partagé avec /adminprofil)
    cacher(champNbResidents()); cacher(premier(TITRE_NB)); cacher(premier(AIDE_NB));
  });
  safe('libellé du bouton', () => { const b = optionnel(EL.bouton); if (b && 'label' in b) b.label = LIBELLE_BOUTON; });

  if (!authentication.loggedIn()) { wixLocation.to('/participer'); return; }
  // 24/10 : section #Hero visible pour un admin seulement (le serveur décide ; en cas d'échec elle reste masquée). Sans await : ne retarde pas la page.
  estAdmin().then((ok) => { if (ok === true) montrer(premier(SECTION_HERO)); else remonterTitre(); }).catch((e) => { console.warn('[LPC][Profil] estAdmin KO (Hero reste masquée) :', e && e.message); remonterTitre(); });

  try {
    d = (await getMonProfil()) || {};
    console.log('[LPC][Profil] données reçues', { existe: d.existe, capacites: (d.capaciteOptions || []).length });
  } catch (e) {
    console.error('[LPC][Profil] getMonProfil KO:', e);
  }

  if (!d.existe) {
    safe('masquage des onglets', () => { cacher(pileOnglets()); });
    safe('bouton désactivé', () => { const b = optionnel(EL.bouton); if (b && b.disable) b.disable(); });
    showErr("Votre fiche n'existe pas encore. Merci de remplir d'abord un formulaire de participation.");
    return;
  }

  safe('visibilité des onglets', () => ongletsVisibles(d.profil, d.organisation));
  remplir();
  safe('trace du fichier choisi', () => {
    const up = optionnel(EL.photo);
    if (up && typeof up.onChange === 'function') up.onChange(() => tracer('fichier-choisi', 'info', infoFichier()));
  });
  clic(EL.bouton, sauver);
});

// ─── onglets (inchangés) ─────────────────────────────────────────────────
function ongletsVisibles(profil, organisation) {
  const statuts = (profil && profil.statuts) || [];
  const aUnStatut = statuts.some((s) => STATUTS_ORGANISME.some((x) => normTxt(x) === normTxt(s)));
  const aUneOrganisation = Boolean(organisation);
  // 08/10 : un Accueillant ou un Partenaire voit l'onglet Organisme même SANS organisation (il peut en créer une) ; Résidents : organisation requise
  const afficher = aUneOrganisation || aUnStatut;
  // 12/10 (Bruno) : #TitreMonProfil est dans #BoxOnglets : la boîte reste TOUJOURS visible ; seule la pile des onglets #BoxNav2 suit la règle.
  const boite = boiteOnglets();
  const pile = pileOnglets();
  if (boite) { montrer(boite); montrerParents(boite); }
  const titreProfil = optionnel('#TitreMonProfil');
  if (titreProfil) { montrer(titreProfil); montrerParents(titreProfil); }
  if (pile) { if (afficher) montrer(pile); else cacher(pile); }
  else {
    console.warn("[LPC][Profil] pile d'onglets introuvable (" + PILE_ONGLETS.join(', ') + ') : repli sur le seul onglet Organisme');
    const ongletOrg = optionnel(EL_ONGLETS.ongletOrganisme);
    if (afficher) montrer(ongletOrg); else cacher(ongletOrg);
  }
  const ongletRes = boutonResidents();
  if (ongletRes) {
    peindre(ongletRes, ONGLET_INACTIF);
    const accueillant = statuts.some((s) => normTxt(s) === normTxt(STATUT_RESIDENTS));
    if (accueillant && aUneOrganisation) montrer(ongletRes); else cacher(ongletRes);
  }
  console.log('[LPC][Profil] onglets', afficher ? 'affichés' : 'masqués (ni organisation liée, ni statut Accueillant / Partenaire)',
    '| statuts :', statuts.join(', '), '| organisation :', aUneOrganisation);
  if (aUnStatut && !aUneOrganisation) {
    console.log('[LPC][Profil] statut Accueillant/Partenaire sans organisation liée : #btnorganisation permet d’en créer une');
  }
}
/** Bouton « Résidents » : #ongletResidents, sinon #button10 (ID réel sur cette page dupliquée, comme sur /mon-organisme), sinon le premier bouton libellé « Résidents ».
 *  Réservé à un Accueillant AVEC organisation liée (08/10) : sans lui, il restait affiché dès que la boîte d'onglets était visible. */
function boutonResidents() {
  for (const id of ['#ongletResidents', '#button10']) { const el = optionnel(id); if (el) return el; }
  let trouve = null;
  try { $w('Button').forEach((b) => { if (!trouve && normTxt(b.label) === 'résidents') trouve = b; }); } catch (e) { /* ignoré */ }
  return trouve;
}
function boiteOnglets() { return premier(BOITE_ONGLETS); }
function pileOnglets() { return premier(PILE_ONGLETS); }
function normTxt(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
}
function marquerOnglet(idActif, idInactif) {
  peindre(optionnel(idActif), ONGLET_ACTIF);
  peindre(optionnel(idInactif), ONGLET_INACTIF);
}
function peindre(el, couleurs) {
  if (!el || !el.style) return;
  try { el.style.backgroundColor = couleurs.fond; } catch (e) { /* ignoré */ }
  try { el.style.color = couleurs.texte; } catch (e) { /* ignoré */ }
  try { el.style.borderColor = ONGLET_ACTIF.fond; } catch (e) { /* ignoré */ }
}

// ─── préremplissage ──────────────────────────────────────────────────────
function remplir() {
  const p = d.profil || {};
  safe('consentement RGPD à confirmer', () => {
    rgpdAConfirmer = p.consentementRgpd !== true;
    const c = optionnel(EL.consentement);
    if (!c) { if (rgpdAConfirmer) console.warn('[LPC][Profil] ' + EL.consentement + ' introuvable : accord RGPD à confirmer mais case absente'); return; }
    if (rgpdAConfirmer) { try { c.checked = false; } catch (e) { /* ignoré */ } montrer(c); montrerParents(c); } else cacher(c);
    console.log('[LPC][Profil] accord RGPD', rgpdAConfirmer ? 'À CONFIRMER par la personne' : 'déjà donné');
  });
  safe('charte engagement', () => {
    charteAConfirmer = p.charteDengagement !== true && Boolean(caseCharte());
    poserCharte(p.charteDengagement === true);
  });
  safe('profil', () => {
    setVal(EL.prenom, p.prenom);
    setVal(EL.nom, p.nom);
    setVal(EL.telephone, p.telephone);
    setVal(EL.localite, p.localite);
    setVal(EL.commentaire, p.commentaire);
  });
  poserEmail(p.email).catch((e) => console.error('[LPC][Profil] e-mail (lecture seule) KO:', e));
  safe('jumelages du porteur', afficherJumelages);
  safe('visites du porteur', afficherVisites);
  safe('options capacites', () => {
    $w(EL.capacites).options = (d.capaciteOptions || []).map((v) => ({ label: v, value: v }));
    setVal(EL.capacites, p.capacites);
  });
  safe('bouton organisation', () => {
    majBoutonOrganisation();
    const caps = optionnel(EL.capacites);
    if (caps && typeof caps.onChange === 'function') caps.onChange(() => majBoutonOrganisation());
  });
  safe('options disponibilites', () => {
    $w(EL.disponibilites).options = (d.disponibiliteOptions || []).map((v) => ({ label: v, value: v }));
    setVal(EL.disponibilites, p.disponibilites);
  });
  safe('consentement image', () => {
    const e = optionnel(EL.consentementPhoto);
    if (e && e.checked !== undefined) e.checked = p.consentementPhoto === true;
  });
  safe('champ nbResidentsMax', () => {
    preparerNbResidents(p.nbResidentsMax);
    majNbResidents();
    const caps = optionnel(EL.capacites);
    if (caps && typeof caps.onChange === 'function') caps.onChange(() => majNbResidents());
  });
  safe('photo existante', () => {
    const img = optionnel(EL_OPT.photoActuelle);
    const btn = optionnel(EL_OPT.supprimerPhoto);
    const bloc = optionnel(EL_OPT.blocPhoto);
    if (!img && !btn && !bloc) return;
    const masquerTout = () => { if (bloc) cacher(bloc); else { cacher(img); cacher(btn); } };
    if (!p.photoUrl) { masquerTout(); return; }
    if (img) { img.src = p.photoUrl; if (img.alt !== undefined) img.alt = 'Votre photo actuelle'; montrer(img); }
    montrer(bloc);
    if (btn) {
      montrer(btn);
      btn.onClick(() => {
        photoASupprimer = true;
        tracer('retrait-demande', 'info');
        masquerTout();
        showErr('Votre photo sera retirée lorsque vous enregistrerez votre profil.', COULEUR_QUESTION);
      });
    }
  });
  // Pas d'indicateur « champ invalide » : Wix a vu les champs vides au rendu serveur
  safe('remise à zéro des indications de validité', () => {
    Object.values(EL).forEach((id) => {
      const el = optionnel(id);
      if (el && typeof el.resetValidityIndication === 'function') {
        try { el.resetValidityIndication(); } catch (e) { /* ignoré */ }
      }
    });
  });
}

// ─── jumelages du porteur (08/10) ────────────────────────────────────────
// Visible seulement si le membre est PORTEUR et a au moins un résident jumelé (le serveur ne renvoie la liste qu'à un porteur).
// #titreJumelages = « Jumelage(s) : N » ; #textjumelage = liste numérotée « Prénom I., Organisme, centres d'intérêt ». Aucune donnée de santé.
/** Tableau des jumelés = tableau Wix #tableJumelage (colonnes posées par le code : num, nom, etablissement, interets). Renvoie false s'il est absent. */
function remplirTableau(liste) {
  const tab = premier(IDS_TABLE_JUMELAGES);
  if (!tab) return false;
  try {
    try {
      const actuelles = Array.isArray(tab.columns) ? tab.columns : [];
      const cols = COLONNES_JUMELAGES.map((c, i) => Object.assign({}, actuelles[i] || {}, c));   // largeurs de l'éditeur conservées au départ
      // 08/10 (Bruno) : colonnes = nom du résident, établissement, centres d'intérêt (plus de numéro) ; largeurs fixes demandées : 120 / 220 / 240
      const LARGEURS = [120, 240, 220];   // 10/10 : centres d'intérêt (240) avant l'établissement (220)
      cols.forEach((c, i) => { if (LARGEURS[i]) c.width = LARGEURS[i]; });
      console.log('[LPC] largeurs de #tableJumelage : ' + cols.map((c) => c.width).join(' / ') + ' (éditeur : ' + JSON.stringify(actuelles.map((c) => c && c.width)) + ')');
      tab.columns = cols;
    } catch (e) {
      let dp = '?'; try { dp = (tab.columns || []).map((c) => c.dataPath).join(', '); } catch (x) { /* ignoré */ }
      console.warn('[LPC][Profil] colonnes de #tableJumelage non posées (' + (e && e.message) + ') ; dataPath de l\'éditeur : ' + dp);
    }
    try { if (tab.customClassList) tab.customClassList.add('lpc-table-jumelage'); } catch (e) { console.warn('[LPC][Profil] classe lpc-table-jumelage non posée :', e && e.message); }   // 10/10 : police Paragraphe 2, sans gras (global.css)
    tab.rows = liste.map((x, i) => ({ _id: 'j' + (i + 1), nom: x.nom || '', etablissement: x.organisme || '', interets: x.interets || '' }));
    montrer(tab); montrerParents(tab);
    return true;
  } catch (e) { console.error('[LPC] tableau des jumelages KO :', e); return false; }
}
/** « Jumelages : 2/2 » : « Jumelage » au singulier pour 0 ou 1 ; « /Y » (cartes à écrire) seulement si Y est connu. */
function titreJumelages(n, max) {
  return (n > 1 ? 'Jumelages' : 'Jumelage') + ' : ' + n + (Number(max) > 0 ? '/' + Number(max) : '');
}
/** Visible seulement si le membre est PORTEUR et a au moins un résident jumelé : #AdminboxResidents > #AdmintitreJumelages (« Jumelages : X/Y »,
 *  non cliquable ici) + tableau #tableJumelage. Prénom + initiale, établissement, centres d'intérêt : aucune donnée de santé ni chambre. */
function afficherJumelages() {
  IDS_GLOBAL_A_REPLIER.concat(IDS_BOUTONS_ADMIN).forEach((id) => cacher(optionnel(id)));
  cacher(premier(IDS_TEXTE_JUM));
  const j = d.jumelages || { encours: 0, liste: [] };
  const liste = j.liste || [];
  const box = premier(BOX_ADMIN);
  const porteur = ((d.profil || {}).statuts || []).some((s) => normTxt(s) === 'porteur');
  console.log('[LPC][Profil] jumelages : statut Porteur =', porteur, '| jumelés reçus :', liste.length, '| box :', box ? box.id : 'introuvable',
    '| titre :', (premier(IDS_TITRE_JUM) || {}).id || 'introuvable', '| tableau :', (premier(IDS_TABLE_JUMELAGES) || {}).id || 'introuvable');
  if (!porteur || !liste.length) { cacher(box); return; }
  montrer(box); montrerParents(box);
  const titre = premier(IDS_TITRE_JUM);
  if (titre) { try { titre.text = titreJumelages(liste.length, (d.profil || {}).nbResidentsMax); montrer(titre); } catch (e) { console.error('[LPC][Profil] titre des jumelages KO :', e); } }
  else console.warn('[LPC][Profil] #AdmintitreJumelages introuvable');
  if (remplirTableau(liste)) return;
  cacher(premier(IDS_TABLE_JUMELAGES));
  console.warn('[LPC][Profil] #tableJumelage introuvable : jumelages non affichés');
}

// ─── e-mail (lecture seule) ──────────────────────────────────────────────
/** E-mail de connexion affiché désactivé, jamais renvoyé. Adresse de la fiche, sinon celle du compte Wix. */
async function poserEmail(email) {
  const el = premier(EMAIL_IDS);
  if (!email) {
    try { const m = await currentMember.getMember({ fieldsets: ['FULL'] }); email = m ? m.loginEmail : ''; }
    catch (e) { console.error('[LPC][Profil] lecture de l’e-mail du compte KO:', e); }
  }
  console.log('[LPC][Profil] e-mail affiché :', Boolean(email), '| champ :', el ? '#' + el.id : 'absent');
  if (!el) return;
  try { el.value = email || ''; } catch (e) { /* ignoré */ }
  try { if (typeof el.disable === 'function') el.disable(); } catch (e) { /* ignoré */ }
  try { if (el.customClassList) el.customClassList.add('lpc-desactive'); } catch (e) { console.warn('[LPC] classe lpc-desactive non posée :', e); }
  try { if (typeof el.resetValidityIndication === 'function') el.resetValidityIndication(); } catch (e) { /* ignoré */ }
}

// ─── bouton « organisation » (06/10) ─────────────────────────────────────
/** « Proposer un lieu » est-il coché ? */
function proposeUnLieu(labels) {
  return (Array.isArray(labels) ? labels : []).some((l) => normTxt(l).includes(CAPACITE_LIEU));
}
let btnOrganisationCable = false;
/** Affiche #btnorganisation si « Proposer un lieu » est coché, le replie sinon. Clic : /mon-organisme?mode=creation (aucune
 *  organisation liée) ou ?mode=modification (organisation déjà liée) ; mode lu sur les données du serveur au moment du clic. */
function majBoutonOrganisation() {
  const b = premier(BTN_ORGANISATION);
  if (!b) { console.warn('[LPC][Profil] bouton #btnorganisation introuvable'); return; }
  // 08/10 : aussi affiché pour tout Accueillant / Partenaire (créer ou modifier son organisme), même sans « Proposer un lieu »
  const statutOrganisme = ((d.profil || {}).statuts || []).some((s) => STATUTS_ORGANISME.some((x) => normTxt(x) === normTxt(s)));
  if (!proposeUnLieu(valeur(EL.capacites)) && !statutOrganisme) { cacher(b); return; }
  montrer(b);
  if (!btnOrganisationCable && typeof b.onClick === 'function') {
    btnOrganisationCable = true;
    b.onClick(() => {
      const mode = d.organisation ? 'modification' : 'creation';
      console.log('[LPC][Profil] vers l’organisation, mode :', mode);
      wixLocation.to(PAGE_ORGANISME + '?mode=' + mode);
    });
  }
}

// ─── nombre de cartes ────────────────────────────────────────────────────
/** « Écrire une ou plusieurs cartes » coché ? Détection sur « ecrire » : « Lecture de cartes » contient « carte ». */
function ecritDesCartes(labels) {
  return (Array.isArray(labels) ? labels : [])
    .some((l) => String(l || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes('ecrire'));
}
function nombreDe(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 1 && v <= 99 ? v : null;
  const s = String(v == null ? '' : v).trim();
  return MOTIF_NB.test(s) ? Number(s) : null;
}
function champNbResidents() {
  if (champNb === undefined) champNb = premier(NB_RESIDENTS);
  return champNb;
}
function filtrerChiffres(el) {
  const brut = String(el.value == null ? '' : el.value);
  const propre = brut.replace(/\D/g, '').slice(0, 2);
  if (propre !== brut) el.value = propre;
  if (/\D/.test(brut)) signalerChiffres();
  try { if (typeof el.resetValidityIndication === 'function') el.resetValidityIndication(); } catch (e) { /* ignoré */ }
}
function signalerChiffres() {
  const aide = premier(AIDE_NB);
  if (minuterieAide) clearTimeout(minuterieAide);
  if (aide) {
    try {
      if (aide.html !== undefined) aide.html = `<p style="color:${COULEUR_QUESTION}; margin:0;">${escapeHtml(MSG_CHIFFRES)}</p>`;
      else if (aide.text !== undefined) aide.text = MSG_CHIFFRES;
    } catch (e) { /* ignoré */ }
    montrer(aide);
    minuterieAide = setTimeout(() => cacher(aide), DUREE_AIDE_MS);
  } else {
    showErr(MSG_CHIFFRES, COULEUR_QUESTION);
    minuterieAide = setTimeout(hideErr, DUREE_AIDE_MS);
  }
}
function preparerNbResidents(actuel) {
  const el = champNbResidents();
  nbEnregistre = nombreDe(actuel);
  console.log('[LPC][Profil] nbResidentsMax enregistré :', nbEnregistre, '| champ :', el ? '#' + el.id : 'INTROUVABLE',
    '| mode :', !NB_MODIFIABLE && nbEnregistre ? 'lecture seule' : 'modifiable');
  if (!el) return;
  try { el.maxLength = 2; } catch (e) { /* ignoré */ }
  el.value = nbEnregistre ? String(nbEnregistre) : '';
  if (!NB_MODIFIABLE && nbEnregistre) {
    if (typeof el.disable === 'function') el.disable();
    try { if (el.customClassList) el.customClassList.add('lpc-desactive'); } catch (e) { /* ignoré */ }
  } else {
    if (typeof el.enable === 'function') el.enable();
    if (typeof el.onInput === 'function') el.onInput(() => filtrerChiffres(el));
  }
  if (typeof el.resetValidityIndication === 'function') el.resetValidityIndication();
}
/** Affiche le champ et son titre si « Écrire… » est coché, les replie sinon. */
function majNbResidents() {
  const el = champNbResidents();
  if (!el) return;
  const ecrit = ecritDesCartes(valeur(EL.capacites));
  [premier(TITRE_NB), el].forEach((x) => { if (ecrit) montrer(x); else cacher(x); });
  if (!ecrit) cacher(premier(AIDE_NB));
  // Jamais de drapeau « obligatoire » Wix (bulle native en doublon) : le contrôle est fait à l'envoi
  try { el.required = false; } catch (e) { /* ignoré */ }
  try { if (typeof el.resetValidityIndication === 'function') el.resetValidityIndication(); } catch (e) { /* ignoré */ }
}
/** Le champ doit-il être contrôlé à l'envoi ? Seulement s'il est saisissable et « Écrire » cochée. */
function nbSaisissable() {
  return (NB_MODIFIABLE || !nbEnregistre) && Boolean(champNbResidents()) && ecritDesCartes(valeur(EL.capacites));
}
/** Nombre à envoyer, ou undefined (le backend garde alors la valeur, ou l'efface si « Écrire » est décochée). */
function nbResidentsAEnvoyer() {
  if (!nbSaisissable()) return undefined;
  return nombreDe(champNbResidents().value) || undefined;
}

// ─── charte d'engagement (02/12) ─────────────────────────────────────────
// Case #charteDengagement de la section globale ; champ CMS `Membres.charteDengagement`. ID candidats, à défaut la case dont
// l'ID ou le libellé parle de « charte » (Wix n'enregistre pas toujours l'ID saisi).
const CHARTE_IDS = ['#charteDengagement', '#CharteDengagement', '#charteDEngagement', '#charteEngagement', '#charteDengagement1'];
function caseCharte() {
  for (const id of CHARTE_IDS) { const e = optionnel(id); if (e) return e; }
  try {
    const t = $w('Checkbox');
    for (let i = 0; t && i < t.length; i++) if (/charte/i.test(String(t[i].id || '') + ' ' + String(t[i].label || ''))) return t[i];
  } catch (e) { /* type absent */ }
  console.error('[LPC][Profil] ' + CHARTE_IDS[0] + " introuvable : charte d'engagement non gérée sur cette page");
  return null;
}
/** Charte déjà acceptée (modification du compte) : case cochée et grisée. Sinon : décochée, à cocher par la personne. */
function poserCharte(acceptee) {
  const c = caseCharte();
  if (!c) return;
  try { c.checked = acceptee === true; } catch (e) { /* ignoré */ }
  try { if (acceptee === true) c.disable(); else c.enable(); } catch (e) { /* ignoré */ }
  try { if (typeof c.resetValidityIndication === 'function') c.resetValidityIndication(); } catch (e) { /* ignoré */ }
  console.log('[LPC][Profil] charte d\'engagement : ' + (acceptee === true ? 'déjà acceptée, case grisée' : 'À ACCEPTER') + ' | case #' + c.id);
}

// ─── enregistrement ──────────────────────────────────────────────────────
async function sauver() {
  hideErr();
  const manque = [];
  if (!(valeur(EL.prenom) || '').trim() || !(valeur(EL.nom) || '').trim()) manque.push('indiquer votre prénom et votre nom');
  if (!(valeur(EL.capacites) || []).length) manque.push('nous communiquer au moins une réponse à "Comment aimeriez-vous porter de la chaleur ?"');
  if (!(valeur(EL.disponibilites) || []).length) manque.push('nous faire part de votre disponibilité');
  if (rgpdAConfirmer && !coche(EL.consentement)) manque.push("accepter que vos données soient traitées conformément à la politique de confidentialité (sans cet accord, votre inscription ne peut pas être enregistrée)");
  if (charteAConfirmer && !(caseCharte() || {}).checked) manque.push("accepter la Charte d'engagement (sans cet accord, votre inscription ne peut pas être enregistrée)");
  const photoEnAttente = !!(valeur(EL.photo) && valeur(EL.photo).length);
  if (photoEnAttente && !coche(EL.consentementPhoto)) {
    manque.push("cocher la case de consentement à l'utilisation de votre photo, ou retirer la photo que vous venez d'ajouter");
  }
  if (nbSaisissable()) {
    const saisi = String(champNbResidents().value || '').trim();
    if ((saisi && !nombreDe(saisi)) || (!saisi && NB_OBLIGATOIRE)) manque.push('indiquer un nombre de cartes entre 1 et 99');
  }
  if (manque.length) {
    tracer('envoi-bloque', 'warn', { raisons: manque.length, photoEnAttente, consentementPhotoCoche: coche(EL.consentementPhoto), fichier: infoFichier() });
    showErr("Le formulaire n'est hélas pas complet. Pourriez-vous " + manque.join('; ') + '.');
    return;
  }

  const bouton = optionnel(EL.bouton);
  if (bouton && bouton.disable) bouton.disable();

  // Photo éventuellement en attente de téléversement
  let photoUrl = ''; let photoW = 0; let photoH = 0;
  try {
    const up = optionnel(EL.photo);
    if (up && up.value && up.value.length > 0) {
      tracer('upload-debut', 'info', infoFichier());
      const files = await up.uploadFiles();
      if (files && files.length) {
        photoUrl = files[0].fileUrl || files[0].url || '';
        photoW = Number(files[0].width) || 0;
        photoH = Number(files[0].height) || 0;
        tracer('upload-ok', 'info', { urlRecue: Boolean(photoUrl), w: photoW, h: photoH });
      } else {
        tracer('upload-vide', 'warn', { fichier: infoFichier() });   // uploadFiles a répondu sans fichier : rien n'est enregistré
      }
    }
  } catch (e) {
    tracer('upload-KO', 'error', { fichier: infoFichier(), erreur: erreurTxt(e) });
    console.error('[LPC][Profil] upload photo KO:', e);
    showErr('Le téléversement de votre photo a échoué. Merci de réessayer, ou de retirer la photo.');
    if (bouton && bouton.enable) bouton.enable();
    return;
  }

  const nbEnvoye = nbResidentsAEnvoyer();
  console.log('[LPC][Profil] nbResidentsMax envoyé :', nbEnvoye === undefined ? '(rien)' : nbEnvoye, '| enregistré au chargement :', nbEnregistre);
  try {
    // Ni fonction, ni consentement RGPD, ni statut : le backend ne touche que ce qui est envoyé
    const res = await enregistrerMonProfil({
      prenom: valeur(EL.prenom),
      nom: valeur(EL.nom),
      telephone: valeur(EL.telephone),
      localite: valeur(EL.localite),
      commentaire: valeur(EL.commentaire),
      capacites: valeur(EL.capacites),
      disponibilites: valeur(EL.disponibilites),
      consentementPhoto: coche(EL.consentementPhoto),
      consentementRgpd: rgpdAConfirmer ? true : undefined,
      charteDengagement: charteAConfirmer ? true : undefined,
      nbResidentsMax: nbEnvoye,
      photoUrl, photoW, photoH,
      supprimerPhoto: photoASupprimer,
    });
    console.log('[LPC][Profil] enregistrement', res);
    // Contrôle visible : un nombre envoyé mais non écrit (fichier serveur ancien) -> on RESTE sur la page
    if (res && res.ok && nbEnvoye !== undefined && res.nbResidentsMax !== nbEnvoye) {
      const cause = res.version
        ? 'serveur ' + res.version + ', nombre en base : ' + res.nbResidentsMax
        : 'le fichier serveur mon-profil.web.js en ligne est ANCIEN (aucune version renvoyée)';
      console.warn('[LPC][Profil] nombre de cartes NON enregistré :', cause, res);
      showErr('Diagnostic : le nombre de cartes n’a pas été enregistré (' + cause + ').');
      if (bouton && bouton.enable) bouton.enable();
      return;
    }
    if (res && res.ok) {
      if (photoUrl || photoASupprimer) tracer('enregistre', 'info', { photo: photoUrl ? 'ajout' : 'retrait', versionServeur: res.version });
      photoASupprimer = false;
      // Statuts et organisation après l'enregistrement : réponse du serveur (-d) ; à défaut (serveur plus ancien), repli sur les données
      // chargées + la case « Accueillir » cochée
      const statutsApres = Array.isArray(res.statuts) ? res.statuts : ((d.profil || {}).statuts || []);
      const accueille = statutsApres.some((s) => normTxt(s) === normTxt(STATUT_RESIDENTS))
        || (valeur(EL.capacites) || []).some((l) => normTxt(String(l).normalize('NFD').replace(/[̀-ͯ]/g, '')).includes('accueillir'));
      const aOrganisation = typeof res.organisation === 'boolean' ? res.organisation : Boolean(d.organisation);
      const cible = accueille && !aOrganisation ? PAGE_F2 : PAGE_MERCI;
      console.log('[LPC][Profil] redirection vers', cible, '| statuts :', statutsApres.join(', '), '| accueil :', accueille,
        '| organisation :', aOrganisation, '| source :', Array.isArray(res.statuts) ? 'serveur ' + res.version : 'page (serveur ancien ?) ' + res.version);
      wixLocation.to(cible);
      return;
    }
    tracer('enregistrement-refuse', 'error', { reponse: res && (res.reason || res.ok) });
    showErr("L'enregistrement a échoué, merci de réessayer dans un instant.");
  } catch (e) {
    tracer('enregistrement-KO', 'error', { erreur: erreurTxt(e) });
    console.error('[LPC][Profil] enregistrerMonProfil KO:', e);
    showErr('Une erreur est survenue, merci de réessayer dans un instant.');
  }
  if (bouton && bouton.enable) bouton.enable();
}

// ─── messages ────────────────────────────────────────────────────────────
function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function elErreur() { return optionnel(EL.erreur) || optionnel('#text112'); }
function showErr(msg, couleur) {
  console.warn('[LPC][Profil] message :', msg);
  const e = elErreur();
  if (!e) { console.error('[LPC][Profil] paragraphe ' + EL.erreur + ' introuvable : message non affiché'); return; }
  try {
    if (e.html !== undefined) e.html = `<p style="color:${couleur || COULEUR_ERREUR}; margin:0;">${escapeHtml(msg)}</p>`;
    else if (e.text !== undefined) e.text = msg;
    if (e.expand) e.expand();
    if (e.show) e.show();
  } catch (err) {
    console.error('[LPC][Profil] affichage du message KO :', err);
  }
}
function hideErr() {
  const e = elErreur();
  if (!e) return;
  try {
    if (e.html !== undefined) e.html = '<p style="color:transparent; margin:0;">&nbsp;</p>';
    else if (e.text !== undefined) e.text = '';
    if (e.collapse) e.collapse();
  } catch (err) { /* ignoré */ }
}

// ─── utilitaires tolérants aux ID manquants ──────────────────────────────
/** 03/12 (prototype) : « Mes visites ». Boîte #boxVisites contenant un texte #textVisites (facultatifs : sans eux, rien ne s'affiche).
 *  Lecture seule : le Porteur répond dans l'invitation Google, sa réponse revient ici au passage suivant du script. */
const REPONSES_VISITE = { invite: 'réponse attendue (dans l’invitation reçue par e-mail)', oui: 'vous avez répondu oui', non: 'vous avez répondu non', 'peut-etre': 'vous avez répondu peut-être', annulee: 'visite annulée' };
function afficherVisites() {
  const box = premier(['#boxVisites', '#BoxVisites']), texte = premier(['#textVisites', '#texteVisites', '#TextVisites']);
  const liste = d.visites || [];
  console.log('[LPC][Profil] visites reçues :', liste.length, '| box :', box ? box.id : 'absente', '| texte :', texte ? texte.id : 'absent');
  if (!texte || !liste.length) { cacher(box || texte); return; }
  const h = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  texte.html = '<p class="font_8"><strong>' + (liste.length > 1 ? 'Mes visites' : 'Ma visite') + '</strong></p>' + liste.map((v) =>
    '<p class="font_8"><strong>' + h(v.quand) + '</strong><br>' + h([v.objet, v.organisme, v.adresse].filter(Boolean).join(', ')) +
    (v.infos ? '<br>' + h(v.infos).replace(/\n/g, '<br>') : '') + '<br>' + h(REPONSES_VISITE[v.reponse] || '') + '</p>').join('');
  if (box) { montrer(box); montrerParents(box); }
  montrer(texte); montrerParents(texte);
}
/** Non-admin : la section #Hero est masquée mais son espace reste réservé ; on remonte le titre par une classe CSS (global.css, .lpc-remonte-hero). */
function remonterTitre() {
  try { const t = premier(['#TitreMonProfil', '#titreMonprofil', '#TitreMonprofil']); if (t && t.customClassList) { t.customClassList.add('lpc-remonte-hero'); console.log('[LPC][Profil] titre remonté (classe lpc-remonte-hero)'); } else console.warn('[LPC][Profil] titre introuvable, rien remonté'); } catch (e) { console.warn('[LPC][Profil] classe lpc-remonte-hero non posée :', e && e.message); }
}
function safe(label, fn) {
  try { fn(); } catch (e) { console.error('[LPC][Profil] ' + label + ' KO:', e); }
}
function optionnel(id) {
  try { const e = $w(id); return e && typeof e.type === 'string' ? e : null; }
  catch (err) { return null; }
}
/** Premier élément présent parmi des ID candidats, null sinon. */
function premier(ids) {
  for (const id of ids) { const e = optionnel(id); if (e) return e; }
  return null;
}
/** Réaffiche les conteneurs MASQUÉS ou REPLIÉS au-dessus d'un élément (jusqu'à la section) : montrer l'élément seul ne suffit pas quand son parent
 *  est masqué dans l'éditeur (constaté le 08/10 : #dropdownStatut dans une boîte `hidden`, donc invisible alors que le code l'« affichait »). */
function montrerParents(el) {
  try {
    let x = el && el.parent;
    for (let i = 0; x && i < 6; i++) {
      const id = String(x.id || '');
      if (/^(section|page|masterpage)/i.test(id)) break;
      if (x.hidden === true || x.collapsed === true) { console.log('[LPC] conteneur réaffiché :', id); montrer(x); }
      x = x.parent;
    }
  } catch (e) { /* ignoré */ }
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
function setVal(id, v) {
  const el = optionnel(id);
  if (el && v !== undefined && v !== null) el.value = v;
}
function valeur(id) {
  const el = optionnel(id);
  return el ? el.value : undefined;
}
function coche(id) {
  const el = optionnel(id);
  return Boolean(el && el.checked);
}
function clic(id, fn) {
  const el = optionnel(id);
  if (el && typeof el.onClick === 'function') el.onClick(fn);
  else console.error('[LPC][Profil] bouton ' + id + ' introuvable : le formulaire ne pourra pas être envoyé');
}
/** Signale dans la console les ID de EL absents de la page. */
function checkIds() {
  const manquants = Object.entries(EL).filter(([, id]) => !optionnel(id)).map(([k, id]) => k + '=' + id);
  if (manquants.length) {
    console.warn('[LPC][Profil] éléments introuvables :', manquants.join(', '),
      '| la section globale du formulaire est-elle bien placée sur cette page ?');
    try {
      $w('Button').forEach((x) => console.warn('[LPC][Profil] bouton présent :', x.id, '|', String(x.label || '').slice(0, 40)));
    } catch (e) { /* ignoré */ }
  } else {
    console.log('[LPC][Profil] tous les éléments sont présents');
  }
}

// ─── traces photo (03/10) : remontées dans Site Monitoring, filtre « [LPC][Trace] » ───
/** Type et taille (Ko) du fichier choisi : jamais son nom. */
function infoFichier() {
  try {
    const up = optionnel(EL.photo);
    const f = up && up.value && up.value[0];
    return f ? { type: f.type || '?', ko: Math.round((Number(f.size) || 0) / 1024) } : null;
  } catch (e) { return null; }
}
function erreurTxt(e) {
  try { return (e && (e.message || e.code || e.name)) ? String(e.message || e.code || e.name) : String(e); } catch (x) { return '?'; }
}
function tracer(etape, niveau, detail) {
  try { Promise.resolve(tracerClient({ page: 'mon-profil', etape, niveau, detail })).catch(() => {}); } catch (e) { /* ignoré */ }
}
