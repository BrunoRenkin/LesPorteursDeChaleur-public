import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';
import { members, authorization, authentication } from 'wix-members-backend';
import { members as membersV2 } from 'wix-members.v2';
import { contacts } from 'wix-crm-backend';
import { elevate } from 'wix-auth';
import { getSecret } from 'wix-secrets-backend';
import { exigerAdmin, journaliser, estAdminSilencieux } from 'backend/lpc-acces';

const updateMember = elevate(members.updateMember);   // « Manage Members »
const getMemberWix = elevate(members.getMember);
const createMemberWix = elevate(membersV2.createMember);   // création d'un compte Wix par l'admin (07/10)
const assignRole = elevate(authorization.assignRole);
const queryMembersWix = elevate(membersV2.queryMembers);   // comptes Wix sans fiche LPC (07/10)   // lecture du compte Wix du membre visé (contrôle de la photo)

/*
 *  backend/admin.web.js — back-office, page /admin (listes filtrables et export) + ouverture de fiche.
 *  version du code : 2026-10-07-b
 *    (07/10 b : comptes Wix SANS fiche LPC listés dans l'onglet Membres (statut « Non validé », filtre) ; adminValiderMembreWix = « Valider » : crée la fiche liée au compte Wix)
 *    (07/10 : adminCreationOptions + adminCreerMembre = création d'un membre par l'admin : compte Wix sans mot de passe, fiche Membres, statut choisi, consentement RGPD confirmé par l'admin)
 *    (06/10 suite : champ CMS `infosimportantes` ; listes /admin et /adminjumelages : anciennes colonnes de santé remplacées par « Infos importantes », filtres retirés)
 *    (06/10 : résidents = champ texte `infosimportantes` à la place des anciennes cases de santé)
 *    (03/10 : adminEnregistrerMembre gère la PHOTO : ajout, remplacement, retrait, avec vérification du compte Wix)
 *    adminRelance({ membre })                    liste Membres de /admin (28/10) : relance d'une inscription incomplète (J+2, J+10, 2 maximum) : enregistre la relance et renvoie le brouillon, rien n'est envoyé, JOURNALISÉ
 *    adminEmailPorteurCourant({ ticket })        page /adminprofil (04/10) : même e-mail, porteur = celui du ticket « membres » (aucun identifiant côté page)
 *    adminEmailPorteur({ resident | porteur })   page /adminjumelages (bouton de LIGNE, 04/10) : e-mail de jumelage d'un porteur dont le quota est rempli (brouillon, rien n'est envoyé), JOURNALISÉ
 *    adminJumelageDonnees({ porteur })           page /adminjumelages : porteurs, résidents et actions possibles, JOURNALISÉ
 *    adminJumeler({ ticket, porteur, resident }) crée un jumelage « actif » (un seul porteur par résident), JOURNALISÉ
 *    adminAnnulerJumelage({ ticket, resident })  passe le jumelage du résident à « annule » (ligne conservée), JOURNALISÉ
 *    adminResidentsCourants()                    page /adminresidents : organisme du ticket + ses résidents actifs (jumelés signalés), JOURNALISÉ
 *    adminEnregistrerResidents({ ticket, residents })  crée / modifie / désactive les résidents de l'organisme, JOURNALISÉ
 *    adminOuvrirResidentsOrganisme({ ticket })   depuis /adminorganisme : ticket « gestion-residents »
 *    adminOuvrirOrganismeDepuisResidents({ ticket })  depuis /adminresidents : ticket « organismes » (nom de l'organisme cliquable)
 *    adminOuvrirOrganismeDuResident({ resident })     depuis /adminjumelages (06/10) : ticket « organismes » de l'organisme du résident (colonne Institution)
 *    adminOuvrirResidentsDuResident({ resident })     depuis /adminjumelages (06/10) : ticket « gestion-residents » de l'organisme du résident (colonne Résident)
 *    adminOuvrirJumelageDuResident({ resident })      depuis /admin, onglet Résidents (06/10) : ticket « residents » sur le PORTEUR jumelé du résident (repli : le résident)
 *    adminOuvrirDepuisOrganisme({ organisme, cible }) depuis /admin, onglet Organismes (06/10) : cible = « contact » (fiche du contact), « jumelage » (/adminjumelages de l'organisme) ou « residents » (/adminresidents)
 *    adminOuvrirResidents({ origine, ticket })   ticket « residents » depuis /adminorganisme ou /adminprofil
 *    adminListe({ onglet, recherche, filtre })   lignes + options de filtre d'un onglet
 *    adminExport({ onglet, recherche, filtre })  CSV (+ e-mails pour les membres), JOURNALISÉ
 *    adminOuvrirFiche({ onglet, id })            crée un TICKET serveur pour la fiche choisie (membres ou organismes)
 *    adminFicheCourante()                        renvoie le MEMBRE du ticket + options (page /adminprofil), JOURNALISÉ
 *    adminEnregistrerMembre(payload)             écrit le membre visé par le ticket, JOURNALISÉ
 *    adminOrganismeCourant()                     renvoie l'ORGANISME du ticket + options (page /adminorganisme), JOURNALISÉ
 *    adminEnregistrerOrganisme(payload)          écrit l'organisme visé par le ticket, JOURNALISÉ
 *    adminOuvrirMembreRattache({ ticket, rang }) depuis /adminorganisme : ticket « membres » pour un membre rattaché
 *    adminOuvrirOrganismeDuMembre({ ticket })    depuis /adminprofil : ticket « organismes » pour l'organisme du membre
 *
 *  TICKET (Bruno, 27/09 : jamais d'identifiant de fiche dans l'URL) : ligne de la collection `Tickets_Admin`
 *  (droits Admin partout) { title, adminId, entite, cibleId, expire }. Son `_id` sert de jeton. Il est lié à
 *  l'administrateur qui l'a créé et expire au bout de DUREE_TICKET_MS ; l'identifiant de la fiche ne quitte
 *  jamais le serveur. Un nouveau ticket remplace les précédents du même administrateur POUR LA MÊME ENTITÉ
 *  (un admin peut avoir un ticket « membres » et un ticket « organismes » en même temps).
 *
 *  SÉCURITÉ
 *   - Permissions.SiteMember : Wix refuse déjà tout visiteur non connecté. Le vrai contrôle est
 *     exigerAdmin() (backend/lpc-acces.js), appelé EN PREMIER dans chaque méthode.
 *     (Permissions.Admin est inutilisable : Wix n'y reconnaît pas les co-propriétaires.)
 *   - suppressAuth seulement APRÈS exigerAdmin().
 *   - Paramètres du navigateur jamais crus : onglet sur liste fermée, textes tronqués.
 *   - Données minimales : `infosimportantes` n'est JAMAIS renvoyé à un porteur.
 */

const VERSION = '2026-12-02-b';   // 02/12 (b) : tous les comptes Wix sont lus, par pages de 100 (112 comptes, la liste s’arrêtait à 100) ; 02/12 (a) : charte d'engagement (lecture sur la fiche, réputée acceptée à la création par l'admin comme le RGPD) ; date limite de réception du mail au porteur = 11 décembre 2026 ; 01/12 (e) : onglet Résidents, colonne Jumelage : porteurs en « Prénom I. », séparés par une virgule ; 01/12 (d) : mail au porteur : résident = prénom + initiale (première lettre du champ nom seulement) ; 01/12 (c) : adminTotaux renvoie aussi `institutions` (organismes existants qui ont au moins un résident actif) ; 01/12 (b) : envois réels relevés dans Gmail (collection Envois, alimentée par backend/http-functions.js) : « Envoyé le jj/mm » sur « Mail au porteur » (/admin, /adminjumelages), relance « envoyée le » / « non envoyée », filtres « Mail au porteur à envoyer » / « envoyé » ; 01/12 (a) : plafond porté à 5 porteurs par résident (Bruno : des porteurs restent sans destinataire) ; 26/11 (c) : liste Membres : colonne « Photo + accord de diffusion » (« Oui / Non ») à la place du téléphone à l'écran (le téléphone reste dans l'export et la recherche) ; 26/11 (b) : plafond porté à 4 porteurs par résident (Bruno) ; 26/11 (a) : jusqu'à PLAFOND_PORTEURS porteurs par résident : /adminjumelages = une ligne par jumelage en cours + une ligne « à jumeler » tant que le plafond n'est pas atteint, « Annuler » et « Mail au porteur » ciblent UN jumelage (`jumelage`), jumelage EN LOT (adminJumelerLot), noms des porteurs joints dans les listes, filtres « À compléter » et « Complets » de l'onglet Résidents ; 19/11 (a) : liste Membres : capacités d'un Porteur (Écrire, Lire, Talent, Transport) affichées dans la colonne Statuts + 4 filtres « Tous les porteurs Lecteurs / Rédacteurs / Talent / Transport » ; 01/11 (a) : texte de l'e-mail de jumelage au porteur remplacé par le nouveau modèle de Bruno (établissement et adresse séparés, modes de remise, enveloppes, date limite) ; 29/10 (c) : phrase d'accès du courrier de relance 1 (« en vous connectant avec votre e-mail et votre mot de passe à l'adresse suivante ») ; 29/10 (b) : adresses de domaines réservés (example.com, .test…) jamais relancées ; 29/10 (a) : plus de mention « E-mail non vérifié » (statut, filtre, options) ; 28/10 (k) : relance aussi des comptes Wix SANS fiche (état dans Relances_Comptes), texte du courrier adapté au motif ; (j) : motif de la relance renvoyé par ligne (relanceRaison : « Disponibilités manquantes »…) ; (i) : courrier de relance sans parenthèses autour de l'adresse du site (adresse en clair, demande de Bruno) ; (h) : le brouillon de relance est joint à la ligne (relanceMail) : Gmail s'ouvre d'un seul clic ; adminRelance renvoie le statut (texte) ; (g) : une personne déjà relancée reste dans « À relancer » avec le statut « Relance n°X · date heure », cliquable (rouvre le brouillon) ;   // 28/10 (f) : règle « incomplet » selon le statut (Accueillants avec organisme plus relancés) ;   // 28/10 (e) : texte de relance revu par Bruno (nom du site avec son adresse, signature lue dans le secret LPC_SIGNATURE_RELANCE) ;   // 28/10 (c) : journal serveur de la taille du texte de relance ;   // 28/10 : adminRelance + filtre et statut « À relancer » (inscriptions incomplètes) ; (b) : « À relancer » aussi dans la colonne Statuts
const CAMPAGNE = 'Noël 2026';   // valeur de Jumelages.campagne pour les jumelages créés maintenant (⚠️ à confirmer par Bruno)
const PLAFOND_PORTEURS = 5;   // 26/11 (Bruno) : nombre maximum de porteurs (donc de cartes) par résident ; décision du 12/10 « 1 à 2 » portée à 3, puis à 4 le même jour ; 01/12 (Bruno) : 5
const COL_TICKETS = 'Tickets_Admin';
const DUREE_TICKET_MS = 2 * 60 * 60 * 1000;
const ONGLETS = ['membres', 'organismes', 'residents'];
const TOUS = '';
const LIMITE = 1000;

// Un refus n'est PAS lancé vers le navigateur : Wix masque le message des erreurs (« Unable to handle the
// request »), la page ne pourrait pas le reconnaître. Un refus est donc renvoyé comme { ok: false, refuse: true }.
const REFUSE = { ok: false, refuse: true };
const estRefus = (e) => !!(e && String(e.message).includes('acces-refuse'));

// Dates système Wix (_createdDate / _updatedDate) au format AAAA-MM-JJ : triable comme du texte.
const jour = (d) => { try { return d ? new Date(d).toISOString().slice(0, 10) : ''; } catch (e) { return ''; } };
const dates = (r) => ({ cree: jour(r._createdDate), modifie: jour(r._updatedDate) });

const clean = (s, m = 200) => (typeof s === 'string' ? s.trim().slice(0, m) : '');
const asArr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
const idsOf = (r) => asArr(r).map((x) => (typeof x === 'string' ? x : x && x._id)).filter(Boolean);
/** Vrai si `texte` contient `mots` comme suite de MOTS ENTIERS (sans accents ni ponctuation) : « Rue X, 1000 Bruxelles » contient « bruxelles », pas « bru ». */
const contientMots = (texte, mots) => {
  const norme = (s) => ' ' + sansAccents(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const m = norme(mots);
  return m.trim() !== '' && norme(texte).includes(m);
};
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const ecrit = (caps) => asArr(caps).some((c) => c && sansAccents(c.capacite).includes('ecrire'));
// 26/11 (Bruno) : colonne « Photo + accord de diffusion » de la liste Membres : « Oui / Non » = photo enregistrée / consentement image.
// Photo contrôlée en JS (isNotEmpty n'est pas fiable sur un champ Image), même motif que porteurs-public.web.js.
const aUnePhoto = (p) => typeof p === 'string' && /^(wix:image:\/\/|wix:\/\/|https?:\/\/)\S{8,}/.test(p.trim());
const ouiNon = (b) => (b ? 'Oui' : 'Non');
const photoEtAccord = (m) => ouiNon(aUnePhoto(m.photo)) + ' / ' + ouiNon(m.consentement_photo === true);
// 19/11 (Bruno) : capacités d'un Porteur montrées dans la colonne Statuts de la liste Membres, et filtres associés.
// Détection sur des radicaux sans accents (mêmes radicaux que statutsDepuisCapacites de mon-profil.web.js) : « Écrire une ou plusieurs cartes »,
// « Lecture de cartes », « Partager un talent », « Transporter / accompagner ». Ordre = ordre d'affichage.
const CAPS_PORTEUR = [
  { radical: 'ecrire', court: 'Écrire', filtre: 'Tous les porteurs Rédacteurs' },
  { radical: 'lecture', court: 'Lire', filtre: 'Tous les porteurs Lecteurs' },
  { radical: 'talent', court: 'Talent', filtre: 'Tous les porteurs Talent' },
  { radical: 'transport', court: 'Transport', filtre: 'Tous les porteurs Transport' },
];
const FILTRES_CAPS_PORTEUR = ['Tous les porteurs Lecteurs', 'Tous les porteurs Rédacteurs', 'Tous les porteurs Talent', 'Tous les porteurs Transport'];   // ordre de la liste déroulante (demande de Bruno)
const capsPorteur = (caps) => {
  const ls = asArr(caps).map((c) => sansAccents(c && c.capacite));
  return CAPS_PORTEUR.filter((k) => ls.some((l) => l.includes(k.radical)));
};

// ─── Envois réels relevés dans Gmail (01/12, demande de Bruno) ───────────────
// La collection `Envois` est alimentée par le script Google Apps Script du compte Gmail de l'ASBL (fonction HTTP `post_envoisGmail`,
// backend/http-functions.js) : une ligne par mail ENVOYÉ (mail au porteur, relance 1, relance 2), _id = identifiant Gmail.
// Rapprochement par adresse e-mail du destinataire. Collection vide ou illisible : rien n'est affiché (on ne dit jamais « non envoyée » sans relevé).
const COL_ENVOIS = 'Envois';
const TYPE_ENVOI_PORTEUR = 'Mail au porteur';
const TOLERANCE_ENVOI_MS = 5 * 60 * 1000;   // une relance compte comme envoyée si le mail part au plus 5 min avant l'enregistrement du clic
const jourMois = (d) => (d ? dateHeure(d).slice(0, 5) : '');   // « 30/11 »
async function envoisGmail() {
  const parEmail = new Map();
  try {
    const items = (await wixData.query(COL_ENVOIS).descending('date').limit(LIMITE).find({ suppressAuth: true })).items;
    items.forEach((e) => {
      const d = e.date ? new Date(e.date) : null;
      if (!d || isNaN(d.getTime())) return;
      String(e.emails || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).forEach((em) => {
        const v = parEmail.get(em) || { porteur: null, relance: null, nbRelances: 0 };
        if (e.type === TYPE_ENVOI_PORTEUR) { if (!v.porteur || d > v.porteur) v.porteur = d; }
        else if (/^Relance/.test(String(e.type || ''))) { v.nbRelances++; if (!v.relance || d > v.relance) v.relance = d; }
        parEmail.set(em, v);
      });
    });
    return { actif: items.length > 0, parEmail };
  } catch (e) {
    console.warn('[LPC][Admin] ' + COL_ENVOIS + ' illisible (collection créée ?) :', e && (e.message || e));
    return { actif: false, parEmail };
  }
}
const envoiDe = (envois, email) => (envois && email ? envois.parEmail.get(String(email).trim().toLowerCase()) : null) || null;
/** « · envoyée le 30/11 » / « · non envoyée » après « Relance n°X · date », seulement si le relevé Gmail est actif. */
function suffixeRelance(envois, email, relanceDate) {
  if (!envois || !envois.actif || !relanceDate) return '';
  const v = envoiDe(envois, email);
  const ouvert = new Date(relanceDate).getTime();
  return v && v.relance && v.relance.getTime() >= ouvert - TOLERANCE_ENVOI_MS ? ' · envoyée le ' + jourMois(v.relance) : ' · non envoyée';
}
const FILTRE_MAIL_A_ENVOYER = 'Mail au porteur à envoyer';
const FILTRE_MAIL_ENVOYE = 'Mail au porteur envoyé';
/** « Envoyé le jj/mm » si un mail au porteur est parti vers cette adresse après la création du jumelage, sinon ''. */
function mailEnvoyeApres(envois, email, cree) {
  const v = envoiDe(envois, email);
  if (!v || !v.porteur) return '';
  return !cree || v.porteur.getTime() >= cree.getTime() - TOLERANCE_ENVOI_MS ? 'Envoyé le ' + jourMois(v.porteur) : '';
}

async function tout(col, ...refs) {
  let q = wixData.query(col).limit(LIMITE);
  if (refs.length) q = q.include(...refs);
  return (await q.find({ suppressAuth: true })).items;
}

/** Jumelages en cours (proposés ou actifs), comptés par porteur et par résident. */
async function jumelagesEnCours() {
  const rows = (await wixData.query('Jumelages').hasSome('statut', ['propose', 'actif'])
    .limit(LIMITE).find({ suppressAuth: true })).items;
  const parPorteur = new Map();
  const dernierParPorteur = new Map();   // 01/12 : date du jumelage le plus récent de chaque porteur (mail envoyé après ?)
  const parResident = new Map();
  const porteursDe = new Map();   // résident -> identifiants de SES porteurs (26/11 : jusqu'à PLAFOND_PORTEURS par résident)
  rows.forEach((j) => {
    idsOf(j.porteur).forEach((id) => parPorteur.set(id, (parPorteur.get(id) || 0) + 1));
    idsOf(j.porteur).forEach((id) => { const c = j._createdDate ? new Date(j._createdDate) : null; if (c && (!dernierParPorteur.get(id) || c > dernierParPorteur.get(id))) dernierParPorteur.set(id, c); });
    const pid = idsOf(j.porteur)[0] || '';
    idsOf(j.resident).forEach((id) => {
      parResident.set(id, (parResident.get(id) || 0) + 1);
      const l = porteursDe.get(id) || [];
      if (pid && !l.includes(pid)) l.push(pid);
      porteursDe.set(id, l);
    });
  });
  return { parPorteur, parResident, porteursDe, dernierParPorteur };
}

/** Résidents ACTIFS d'un organisme : total, jumelés (au moins un jumelage en cours) et non jumelés (disponibles). */
function statsResidents(orgId, residents, parResident) {
  const actifs = residents.filter((r) => r.actif !== false && idsOf(r.organisation_id).includes(orgId));
  const jumeles = actifs.filter((r) => (parResident.get(r._id) || 0) > 0).length;
  const jumelages = actifs.reduce((n, r) => n + (parResident.get(r._id) || 0), 0);
  return { total: actifs.length, jumeles, disponibles: actifs.length - jumeles, jumelages };
}
/** « 5 (2 / 3) » = 5 résidents actifs, 2 non jumelés, 3 jumelés. */
const texteResidents = (s) => `${s.jumeles} / ${s.total}`;   // « 5 / 5 » = 5 jumelés sur 5 résidents actifs (Bruno, 02/10)

// ─── construction des lignes, une fonction par onglet ────────────────────
// Chaque ligne porte `_id`, les colonnes affichées et `filtres` (valeurs testées par le filtre).

/** Comptes Wix qui n'ont PAS de fiche `Membres` (ex. code d'activation jamais saisi : members-sync n'a jamais tourné). */
// 29/10 (Bruno) : plus aucune mention « E-mail non vérifié » (statut, filtre, options) : les e-mails ne sont plus vérifiés ; emailNonVerifie ne sert plus qu'à choisir le bouton « Envoyer le lien ».
const LIB_SANS_PROFIL = 'Pas de profil, juste un compte avec son e-mail';
const FILTRE_SANS_PROFIL = 'Pas de profil';

const PAGE_COMPTES_WIX = 100;        // maximum accepté par Wix pour un appel
const PAGES_COMPTES_WIX_MAX = 20;    // garde-fou : 2.000 comptes

/**
 * TOUS les comptes Wix, lus par pages de 100 (02/12 : 112 comptes, la lecture s'arrêtait à 100). Champs complets :
 * `loginEmailVerified` en fait partie. null si la première page échoue ; si une page suivante échoue, les comptes déjà lus.
 */
async function tousMembresWix() {
  const parId = new Map();
  let total = 0;
  try {
    for (let page = 0; page < PAGES_COMPTES_WIX_MAX; page++) {
      let requete = queryMembersWix({ fieldsets: ['FULL'] }).limit(PAGE_COMPTES_WIX);
      if (page) requete = requete.skip(page * PAGE_COMPTES_WIX);
      const res = await requete.find();
      const items = res.items || res._items || [];
      const avant = parId.size;
      items.forEach((m) => parId.set(m._id, m));
      total = Math.max(total, res.totalCount || res._totalCount || 0);
      // dernière page, ou page qui n'apporte rien de nouveau
      if (items.length < PAGE_COMPTES_WIX || parId.size === avant) break;
    }
  } catch (e) {
    console.warn('[LPC][Admin] comptes Wix : requête KO après ' + parId.size + ' compte(s) :', e && (e.message || e));
    if (!parId.size) return null;
  }
  if (total > parId.size) console.warn('[LPC][Admin] comptes Wix : liste tronquée à ' + parId.size + ' sur ' + total);
  return [...parId.values()];
}

/** Comptes Wix sans fiche Membres (même filtre pour la liste, les totaux et la relance). */
function comptesSansFiche(membres, items) {
  const ids = new Set(membres.map((m) => m.wixMemberId).filter(Boolean));
  const emails = new Set(membres.map((m) => String(m.email || '').toLowerCase()).filter(Boolean));
  return (items || []).filter((m) => m && m._id && m.status !== 'BLOCKED' && !ids.has(m._id) && !emails.has(String(m.loginEmail || '').toLowerCase()));
}

// 28/10 (Bruno) : les comptes sans fiche sont relancés aussi. Pas de fiche où écrire : l'état de relance est dans la collection Relances_Comptes (_id = identifiant du compte Wix ; provision-collections/add-relances-comptes.mjs).
const COL_RELANCES = 'Relances_Comptes';
async function relancesComptes() {
  try {
    const r = await wixData.query(COL_RELANCES).limit(1000).find({ suppressAuth: true });
    return new Map((r.items || []).map((i) => [i._id, i]));
  } catch (e) {
    console.warn('[LPC][Admin] ' + COL_RELANCES + ' illisible (collection créée ?) :', e && (e.message || e));
    return new Map();
  }
}
/** Fiche fictive d'un compte Wix sans fiche, pour réutiliser relanceEtat et composerRelance. */
function pseudoCompte(w, rel) {
  const c = w.contact || w.contactDetails || {};
  return {
    _sansFiche: true, _id: w._id, email: w.loginEmail || '', prenom: c.firstName || '', nom: c.lastName || '', _createdDate: w._createdDate,
    relance_nb: rel && rel.relance_nb, relance_date: rel && rel.relance_date, relance_stop: rel && rel.relance_stop, _relEnreg: Boolean(rel),
  };
}

async function comptesWixSansFiche(membres, items, rels = new Map(), signature = SIGNATURE_PAR_DEFAUT, envois = null) {
  if (!items) return [];
  try {
    return comptesSansFiche(membres, items)
      .map((m) => {
        const c = m.contact || m.contactDetails || {};
        const tel = asArr(c.phones).map((p) => (p && (p.phone || p)) || '').find(Boolean) || '';
        const pseudo = pseudoCompte(m, rels.get(m._id));
        const etatRelance = relanceEtat(pseudo, []);
        const relance = etatRelance.due;
        const relanceTexte = etatRelance.nb >= 1 ? 'Relance n°' + etatRelance.nb + ' · ' + dateHeure(pseudo.relance_date) + suffixeRelance(envois, pseudo.email, pseudo.relance_date) : '';   // 01/12 : + « envoyée le » / « non envoyée »
        const relanceRouvrir = !relance && etatRelance.nb >= 1 && etatRelance.incomplet;
        const relanceRaison = relance || relanceRouvrir ? motifsIncomplet(pseudo, []).join(' ; ') : '';
        const relanceMail = pseudo.email && (relance || relanceRouvrir) ? { a: pseudo.email, ...composerRelance(pseudo, [], relance ? etatRelance.nb + 1 : etatRelance.nb, signature) } : null;
        return {
          _id: 'wix:' + m._id,
          nom: `${c.firstName || ''} ${c.lastName || ''}`.trim() || m.loginEmail || '(sans nom)',   // 08/10 : sans prénom ni nom, l'e-mail (lien mailto) sert de nom
          email: m.loginEmail || '',
          telephone: String(tel),
          photo: 'Non / Non',   // 26/11 : pas de fiche, donc ni photo ni accord enregistrés
          localite: '',
          statuts: [LIB_SANS_PROFIL, relance ? FILTRE_RELANCE : '', relanceTexte].filter(Boolean).join(', '),   // 08/10 : intitulés demandés par Bruno ; 28/10 : + « À relancer » / « Relance n°X »
          organisation: '',
          cartes: '',
          ...dates(m),
          _jum: 0,
          nonValide: true,
          emailNonVerifie: m.loginEmailVerified === false,   // 08/10 : le bouton de la ligne devient « Envoyer le lien »
          relance, relanceRouvrir, relanceTexte, relanceMail, relanceRaison,
          filtres: [FILTRE_SANS_PROFIL, ...(relance || relanceRouvrir ? [FILTRE_RELANCE] : [])],
        };
      });
  } catch (e) {
    console.warn('[LPC][Admin] comptes Wix sans fiche : requête KO (queryMembers avec elevate ?) :', e && (e.message || e));
    return [];
  }
}

// ─── relance des inscriptions incomplètes (28/10, demande de Bruno) ──────
// Une personne a créé son compte mais n'a pas fait l'étape 2 (formulaire du statut : voir profilIncomplet).
// Cadence : 1re relance à J+2 de la création, 2e à J+10 (et 5 jours au moins après la 1re), puis plus rien. Rien n'est envoyé par le site : brouillon seulement.
// État conservé dans la fiche `Membres` : relance_nb (Nombre), relance_date (Date et heure), relance_stop (Booléen) : champs créés par provision-collections/add-relance-membres.mjs.
const RELANCE_DELAI_1 = 2;      // jours depuis la création de la fiche
const RELANCE_DELAI_2 = 10;
const RELANCE_ECART_MIN = 5;    // jours minimum entre deux relances
const RELANCE_MAX = 2;
const JOUR_MS = 24 * 60 * 60 * 1000;
const FILTRE_RELANCE = 'À relancer';
const SITE_PUBLIC = 'https://www.lesporteursdechaleur.com';
const PAGE_RELANCE_PROFIL = '/mon-profil';                         // formulaire générique : propose toutes les capacités à un membre sans statut et en déduit les statuts
const PAGE_RELANCE_ACCUEIL = '/accueillir-des-porteur-de-chaleur'; // F2
const estTest = (m) => /\+test|^test|@example\.(com|net|org)$|\.(test|invalid|example|localhost)$/i.test(String(m.email || '')) || /^test/i.test(String(m.prenom || '')) || /^test/i.test(String(m.nom || ''));
const estAccueillantSansOrg = (m, statuts) => statuts.some((s) => sansAccents(s) === 'accueillant') && idsOf(m.organisation_id).length === 0;
const aStatut = (statuts, nom) => statuts.some((s) => sansAccents(s) === nom);
// Règle corrigée le 28/10 (6 faux positifs : des Accueillants avec organisme, sans capacité ni disponibilité, car F2 ne les demande pas) : l'étape 2 dépend du statut.
//   sans statut = rien rempli (incomplet) ; Porteur = au moins une capacité ET une disponibilité (F1) ; Accueillant = organisme lié (F2) ; Partenaire seul et autres statuts = non relancés (⚠️ fin d'étape non définie, l'organisme est facultatif depuis /mon-profil).
// 28/10 (Bruno) : le motif de la relance s'affiche en #c2 sur /admin et le texte du courrier s'adapte au motif (composerRelance) ; profilIncomplet en découle (un seul endroit pour la règle).
// m._sansFiche = compte Wix SANS fiche Membres (Bruno, 28/10 : à relancer aussi) : motif « Pas de profil ».
const diagIncomplet = (m, statuts) => {
  if (m._sansFiche) return { sansFiche: true };
  if (!statuts.length) return { sansStatut: true };
  const d = { sansCap: false, sansDispo: false, sansOrg: false };
  if (aStatut(statuts, 'porteur')) {
    d.sansCap = asArr(m.capacites).filter(Boolean).length === 0;
    d.sansDispo = asArr(m.disponibilites).filter(Boolean).length === 0;
  }
  d.sansOrg = estAccueillantSansOrg(m, statuts);
  return d;
};
const motifsIncomplet = (m, statuts) => {
  const d = diagIncomplet(m, statuts);
  if (d.sansFiche) return ['Pas de profil'];
  if (d.sansStatut) return ['Statut manquant'];
  const motifs = [];
  if (d.sansCap && d.sansDispo) motifs.push('Capacités et disponibilités manquantes');
  else if (d.sansCap) motifs.push('Capacités manquantes');
  else if (d.sansDispo) motifs.push('Disponibilités manquantes');
  if (d.sansOrg) motifs.push('Organisme manquant');
  return motifs;
};
const profilIncomplet = (m, statuts) => motifsIncomplet(m, statuts).length > 0;

/** « 28/10/2026 14:35 » (heure de Bruxelles) ; repli sur la date seule si Intl n'accepte pas le fuseau. */
function dateHeure(d) {
  if (!d) return '';
  try {
    const p = new Intl.DateTimeFormat('fr-BE', { timeZone: 'Europe/Brussels', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(d));
    const g = (t) => (p.find((x) => x.type === t) || {}).value || '';
    return g('day') + '/' + g('month') + '/' + g('year') + ' ' + g('hour') + ':' + g('minute');
  } catch (e) { return jour(d); }
}

/** État de relance d'une fiche (références `type`, `capacites`, `disponibilites` incluses) : { nb, incomplet, due }. */
function relanceEtat(m, statuts, maintenant = Date.now()) {
  const nb = Number(m.relance_nb) || 0;
  const incomplet = !!m.email && !estTest(m) && profilIncomplet(m, statuts);
  if (!incomplet || m.relance_stop === true) return { nb, incomplet, due: false };
  const age = (maintenant - new Date(m._createdDate).getTime()) / JOUR_MS;
  const depuis = m.relance_date ? (maintenant - new Date(m.relance_date).getTime()) / JOUR_MS : Infinity;
  const due = nb === 0 ? age >= RELANCE_DELAI_1 : nb === 1 ? age >= RELANCE_DELAI_2 && depuis >= RELANCE_ECART_MIN : false;
  return { nb, incomplet, due };
}

async function lignesMembres() {
  const [membres, orgs, j, envois] = await Promise.all([
    tout('Membres', 'type', 'capacites', 'disponibilites'), tout('Organisations'), jumelagesEnCours(), envoisGmail(),
  ]);
  const nomOrg = new Map(orgs.map((o) => [o._id, o.nom || '']));
  const itemsWix = await tousMembresWix();
  const nonVerifies = new Set((itemsWix || []).filter((w) => w && w.loginEmailVerified === false).map((w) => w._id));
  const signature = await signatureRelance();
  const lignes = membres.map((m) => {
    const statuts = asArr(m.type).map((s) => s && s.statut).filter(Boolean);
    const emailNonVerifie = Boolean(m.wixMemberId) && nonVerifies.has(m.wixMemberId);   // 08/10 : e-mail du compte Wix non vérifié
    const cartes = ecrit(m.capacites);
    const max = Number(m.nbResidentsMax) || 0;
    const encours = j.parPorteur.get(m._id) || 0;
    const caps = aStatut(statuts, 'porteur') ? capsPorteur(m.capacites) : [];   // 19/11 : capacités affichées et filtrées pour les seuls Porteurs
    const statutsAvecCaps = statuts.map((s) => (sansAccents(s) === 'porteur' && caps.length ? `${s} (${caps.map((k) => k.court).join(', ')})` : s));
    const etatRelance = relanceEtat(m, statuts);
    const relance = etatRelance.due;   // 28/10 : « Relancer » affiché pour les personnes à relancer aujourd'hui ; recontrôlé par le serveur au clic
    // 28/10 (Bruno) : une personne déjà relancée et toujours incomplète RESTE dans la liste « À relancer » avec le statut « Relance n°X · date heure », cliquable : le clic rouvre le brouillon de cette relance (sans la recompter)
    const relanceTexte = etatRelance.nb >= 1 ? 'Relance n°' + etatRelance.nb + ' · ' + dateHeure(m.relance_date) + suffixeRelance(envois, m.email, m.relance_date) : '';   // 01/12 : + « envoyée le » / « non envoyée »
    const relanceRouvrir = !relance && etatRelance.nb >= 1 && etatRelance.incomplet;
    const relanceRaison = relance || relanceRouvrir ? motifsIncomplet(m, statuts).join(' ; ') : '';
    // 01/12 : mail au porteur réellement envoyé (relevé Gmail) ; « à envoyer » = quota rempli et aucun mail depuis son dernier jumelage
    const emailPossible = Boolean(cartes && max >= 1 && encours >= max && m.email);
    const envoi = envoiDe(envois, m.email);
    const dernierJum = j.dernierParPorteur.get(m._id);
    const mailEnvoye = envoi && envoi.porteur && (!dernierJum || envoi.porteur.getTime() >= dernierJum.getTime() - TOLERANCE_ENVOI_MS) ? 'Envoyé le ' + jourMois(envoi.porteur) : '';
    const texteMailPorteur = envoi && envoi.porteur ? 'Mail au porteur envoyé le ' + jourMois(envoi.porteur) + (mailEnvoye ? '' : ' (avant son dernier jumelage)') : '';
    // 28/10 (Bruno) : un seul clic. Le brouillon est joint à la ligne pour que la page écrive tout de suite le lien Gmail dans la cellule (le navigateur n'ouvre une fenêtre qu'au clic direct sur un lien, pas après un appel serveur).
    const relanceMail = m.email && (relance || relanceRouvrir) ? { a: m.email, ...composerRelance(m, statuts, relance ? etatRelance.nb + 1 : etatRelance.nb, signature) } : null;
    return {
      _id: m._id,
      nom: `${m.prenom || ''} ${m.nom || ''}`.trim() || m.email || '(sans nom)',   // 08/10 : sans prénom ni nom, l'e-mail (lien mailto) sert de nom
      email: m.email || '',
      telephone: m.telephone || '',
      photo: photoEtAccord(m),   // 26/11 : « Oui / Non » (photo / accord de diffusion)
      localite: m.localite || '',
      statuts: [...statutsAvecCaps, ...(relance ? [FILTRE_RELANCE] : []), ...(relanceTexte ? [relanceTexte] : []), ...(texteMailPorteur ? [texteMailPorteur] : [])].join(', '),   // 01/12 : + « Mail au porteur envoyé le … »   // 19/11 : « Porteur (Écrire, Lire…) »   // 28/10 : « À relancer » est aussi un statut affiché (comme « E-mail non vérifié »)
      organisation: nomOrg.get(idsOf(m.organisation_id)[0]) || '',
      cartes: cartes ? `${encours} / ${max || '?'}` : '',
      ...dates(m),
      _jum: encours,
      emailNonVerifie,
      emailPossible,
      mailEnvoye,   // 01/12 : « Envoyé le jj/mm » (libellé de #c9) si le mail au porteur est parti après son dernier jumelage   // 13/10 : « Mail au porteur » de la liste Membres (quota rempli) ; recontrôlé par le serveur au clic
      relance, relanceRouvrir, relanceTexte, relanceMail, relanceRaison,
      filtres: [...statuts, ...caps.map((k) => k.filtre), cartes ? 'Écrit des cartes' : '', cartes && encours < max ? 'Non jumelés' : '', relance || relanceRouvrir ? FILTRE_RELANCE : '',
        envois.actif && emailPossible && !mailEnvoye ? FILTRE_MAIL_A_ENVOYER : '', envois.actif && envoi && envoi.porteur ? FILTRE_MAIL_ENVOYE : ''].filter(Boolean),
    };
  });
  const nonValides = await comptesWixSansFiche(membres, itemsWix, await relancesComptes(), signature, envois);
  return { lignes: [...lignes, ...nonValides], options: ['Porteur', ...FILTRES_CAPS_PORTEUR, 'Accueillant', 'Partenaire', 'Écrit des cartes', 'Non jumelés', ...(envois.actif ? [FILTRE_MAIL_A_ENVOYER, FILTRE_MAIL_ENVOYE] : []), FILTRE_SANS_PROFIL, FILTRE_RELANCE] };
}

async function lignesOrganismes() {
  const [orgs, membres, residents, j] = await Promise.all([
    tout('Organisations', 'types'), tout('Membres'), tout('Residents'), jumelagesEnCours(),
  ]);
  const compte = (rows) => {
    const m = new Map();
    rows.forEach((r) => idsOf(r.organisation_id).forEach((id) => m.set(id, (m.get(id) || 0) + 1)));
    return m;
  };
  const nbMembres = compte(membres);
  // Contact = premier membre rattaché (même ordre que membresRattaches : nom affiché, puis identifiant)
  const parOrg = new Map();
  membres.forEach((m) => idsOf(m.organisation_id).forEach((id) => { if (!parOrg.has(id)) parOrg.set(id, []); parOrg.get(id).push(m); }));
  const contactDe = (id) => {
    const l = (parOrg.get(id) || []).slice().sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), 'fr') || String(a._id).localeCompare(String(b._id)));
    return l.length ? nomAffiche(l[0]) : '';
  };
  const typesVus = new Set();
  const lignes = orgs.map((o) => {
    const types = asArr(o.types).filter(Boolean);
    const libelles = types.map((t) => t.type).filter(Boolean);
    const genres = Array.from(new Set(types.flatMap((t) => asArr(t.Genre)).filter(Boolean)));
    libelles.forEach((t) => typesVus.add(t));
    const sr = statsResidents(o._id, residents, j.parResident);
    return {
      _id: o._id,
      nom: o.nom || '(sans nom)',
      types: libelles.join(', '),
      genres: genres.join(', '),
      adresse: o.adresse || '',   // 12/10 : l'onglet Organismes affiche l'adresse (c4), plus la localité
      contact: contactDe(o._id),
      membres: String(nbMembres.get(o._id) || 0),
      jumeles: String(sr.jumeles),      // résidents jumelés (lien : /adminjumelages de l'organisme)
      actifs: String(sr.total),         // résidents actifs (lien : /adminresidents de l'organisme)
      ...dates(o),
      _jum: sr.jumelages,
      filtres: [...genres, ...libelles],
    };
  });
  return { lignes, options: ['Accueillant', 'Partenaire', ...Array.from(typesVus).sort((a, b) => a.localeCompare(b, 'fr'))] };
}

async function lignesResidents() {
  const [residents, orgs, membres, j] = await Promise.all([tout('Residents'), tout('Organisations'), tout('Membres'), jumelagesEnCours()]);
  const nomOrg = new Map(orgs.map((o) => [o._id, o.nom || '']));
  // 01/12 (Bruno) : colonne Jumelage = « Prénom I. » de chaque porteur (le nom complet cassait la mise en page)
  const nomMembre = new Map(membres.map((m) => [m._id, `${m.prenom || ''} ${initialeResident(m)}`.trim() || '(sans nom)']));
  const institutions = new Set();
  // Résidents INACTIFS (désactivés) : écartés de la liste (Bruno, 04/10 : « ils ne doivent apparaître nulle part »)
  const lignes = residents.filter((r) => r.actif !== false).map((r) => {
    const inst = nomOrg.get(idsOf(r.organisation_id)[0]) || '';
    if (inst) institutions.add(inst);
    const jumeles = j.parResident.get(r._id) || 0;
    return {
      _id: r._id,
      nom: `${r.prenom || ''} ${r.nom ? r.nom + '.' : ''}`.trim(),
      institution: inst,
      chambre: r.numero_chambre || '',
      infosimportantes: String(r.infosimportantes || '').slice(0, 300),
      interets: String(r.interets || '').slice(0, 300),
      ...dates(r),
      // 26/11 : noms de TOUS les porteurs du résident (jusqu'à PLAFOND_PORTEURS), ordre alphabétique (dernière colonne)
      jumelage: jumeles ? ((j.porteursDe.get(r._id) || []).map((id) => nomMembre.get(id)).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr')).join(', ') || 'Jumelé') : '',
      _jum: jumeles,
      filtres: [inst, jumeles ? 'Jumelés' : 'Sans porteur', !jumeles ? '' : (jumeles < PLAFOND_PORTEURS ? 'À compléter' : 'Complets')].filter(Boolean),
    };
  });
  return {
    lignes,
    options: ['Sans porteur', 'À compléter', 'Complets', 'Jumelés', ...Array.from(institutions).sort((a, b) => a.localeCompare(b, 'fr'))],
  };
}

const CONSTRUIRE = { membres: lignesMembres, organismes: lignesOrganismes, residents: lignesResidents };

async function lignesFiltrees(params = {}) {
  const onglet = ONGLETS.includes(params.onglet) ? params.onglet : 'membres';
  const q = sansAccents(clean(params.recherche, 100));
  const filtre = sansAccents(clean(params.filtre, 200));
  const { lignes, options } = await CONSTRUIRE[onglet]();
  const gardees = lignes.filter((l) => {
    if (filtre !== TOUS && !l.filtres.some((f) => sansAccents(f) === filtre)) return false;
    if (!q) return true;
    const meule = sansAccents(Object.entries(l).filter(([k]) => k !== '_id' && k !== '_jum' && k !== 'filtres' && k !== 'cree' && k !== 'modifie' && k !== 'nonValide' && k !== 'emailNonVerifie' && k !== 'emailPossible' && k !== 'relance' && k !== 'relanceRouvrir' && k !== 'relanceTexte' && k !== 'relanceMail' && k !== 'relanceRaison' && k !== 'photo').map(([, v]) => v).join(' '));
    return q.split(/\s+/).every((mot) => meule.includes(mot));
  });
  gardees.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  // Totaux de la liste filtrée : nombre de jumelages en cours (affiché « X membres et Y jumelages »)
  const jumelages = gardees.reduce((n, l) => n + (l._jum || 0), 0);
  return { onglet, options, totaux: { jumelages }, lignes: gardees.map(({ filtres, _jum, ...reste }) => reste) };
}

/** 12/10 : totaux du SITE (membres, cartes promises, résidents actifs, jumelages en cours ; 01/12 : + institutions ayant au moins un résident actif), affichés dans #TotauxMembresetJumelage des pages admin. */
export const adminTotaux = webMethod(Permissions.SiteMember, async () => {
  try { await exigerAdmin('totaux'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const [membres, residents, j, orgs] = await Promise.all([tout('Membres', 'type', 'capacites', 'disponibilites'), tout('Residents'), jumelagesEnCours(), tout('Organisations')]);
  const actifs = new Set(residents.filter((r) => r.actif !== false).map((r) => r._id));
  // 01/12 (Bruno) : institutions = organismes EXISTANTS qui ont au moins un résident actif (un lien vers un organisme supprimé ne compte pas)
  const orgIds = new Set(orgs.map((o) => o._id));
  const institutions = new Set();
  residents.forEach((r) => { if (r.actif !== false) idsOf(r.organisation_id).forEach((id) => { if (orgIds.has(id)) institutions.add(id); }); });
  // 28/10 : nombre de personnes à relancer aujourd'hui (même règle que le filtre « À relancer » de la liste Membres), affiché dans les totaux de /admin
  const aRelancerFiches = membres.filter((m) => relanceEtat(m, asArr(m.type).map((s) => s && s.statut).filter(Boolean)).due).length;
  const rels = await relancesComptes();   // 28/10 : + les comptes Wix sans fiche à relancer
  const aRelancer = aRelancerFiches + comptesSansFiche(membres, await tousMembresWix()).filter((w) => relanceEtat(pseudoCompte(w, rels.get(w._id)), []).due).length;
  const cartes = membres.reduce((n, m) => n + (ecrit(m.capacites) ? (Number(m.nbResidentsMax) || 0) : 0), 0);
  let jumelages = 0;
  j.parResident.forEach((n, id) => { if (actifs.has(id)) jumelages += n; });
  return { ok: true, membres: membres.length, cartes, residents: actifs.size, institutions: institutions.size, jumelages, aRelancer };
});

/** Vrai/faux pour l'affichage du lien « Admin » : aucune donnée, aucun journal. */
export const estAdmin = webMethod(Permissions.SiteMember, async () => estAdminSilencieux());

export const adminListe = webMethod(Permissions.SiteMember, async (params = {}) => {
  try { await exigerAdmin('liste'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const res = await lignesFiltrees(params);
  return { ok: true, version: VERSION, ...res };
});

const csvCell = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;

export const adminExport = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('export'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const { onglet, lignes } = await lignesFiltrees(params);
  const cles = lignes.length ? Object.keys(lignes[0]).filter((k) => k !== '_id' && k !== 'nonValide' && k !== 'emailNonVerifie' && k !== 'emailPossible' && k !== 'relance' && k !== 'relanceRouvrir' && k !== 'relanceTexte' && k !== 'relanceMail' && k !== 'relanceRaison') : [];
  const csv = [cles.map(csvCell).join(';'), ...lignes.map((l) => cles.map((k) => csvCell(l[k])).join(';'))].join('\n');
  const emails = onglet === 'membres' ? lignes.map((l) => l.email).filter(Boolean).join('; ') : '';
  // Un export = une extraction de données personnelles : toujours tracé.
  await journaliser(admin, 'export:' + onglet, '', `${lignes.length} ligne(s) · filtre ${JSON.stringify({
    recherche: clean(params.recherche, 100), filtre: clean(params.filtre, 200) })}`);
  return { ok: true, version: VERSION, nombre: lignes.length, csv, emails };
});

// ─── ouverture d'une fiche membre en mode admin (ticket serveur) ─────────

const ecritDesCartes = (labels) => asArr(labels).some((l) => sansAccents(l).includes('ecrire'));
const norm = (s) => clean(String(s || ''), 300).toLowerCase().replace(/…/g, '...').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();

function nbResidents(v) {
  const n = parseInt(String(v == null ? '' : v).trim(), 10);
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
}

/** Même tri que les autres backends : colonne « Ordre » du CMS, lignes sans numéro en fin de liste. */
function parOrdre(rows, champ) {
  const num = (r) => {
    const v = r ? (r.ordre !== undefined && r.ordre !== null ? r.ordre : r.Ordre) : null;
    const n = Number(v);
    return Number.isFinite(n) ? n : Infinity;
  };
  return [...asArr(rows)].sort((a, b) =>
    num(a) - num(b) || String(a[champ] || '').localeCompare(String(b[champ] || ''), 'fr'));
}

function toE164(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.replace(/[\s.\-()/]/g, '');
  if (/^\+\d{8,15}$/.test(s)) return s;
  if (s.startsWith('00')) s = '+' + s.slice(2);
  else if (s.startsWith('0')) s = '+32' + s.slice(1);
  else if (/^\d{8,9}$/.test(s)) s = '+32' + s;
  return /^\+\d{8,15}$/.test(s) ? s : null;
}

/** URI Wix Media (wix:image://v1/<id>/…) ou URL statique -> URL statique, seule forme acceptée par updateMember pour la photo. */
function toStaticImageUrl(uri) {
  const s = clean(uri, 2000);
  if (!s) return '';
  if (s.startsWith('https://static.wixstatic.com/')) return s.split('#')[0];
  const m = s.match(/^wix:image:\/\/v1\/([^/#]+)/);
  return m ? `https://static.wixstatic.com/media/${m[1]}` : '';
}
/** Photo acceptée venant du navigateur : uniquement un média Wix (jamais une adresse quelconque). */
const photoValide = (u) => /^wix:image:\/\/v1\//.test(u) || /^https:\/\/static\.wixstatic\.com\//.test(u);

async function labelsToIds(col, champ, valeurs) {
  const vals = asArr(valeurs).map((v) => clean(v, 200)).filter(Boolean);
  if (!vals.length) return [];
  const rows = (await wixData.query(col).limit(200).find({ suppressAuth: true })).items;
  const parNorm = new Map(rows.map((r) => [norm(r[champ]), r._id]));
  return vals.map((v) => parNorm.get(norm(v))).filter(Boolean);
}

/**
 * Ticket valide de l'administrateur : celui dont l'_id est donné (il doit lui appartenir), sinon son plus récent
 * de l'entité demandée (un admin peut avoir un ticket « membres » ET un ticket « organismes » : le retour arrière
 * du navigateur d'une fiche à l'autre fonctionne). null si absent, expiré, ou d'un autre administrateur.
 */
async function ticketDe(admin, ticketId, entite) {
  let t = null;
  try {
    if (ticketId) t = await wixData.get(COL_TICKETS, String(ticketId), { suppressAuth: true });
    else {
      let q = wixData.query(COL_TICKETS).eq('adminId', admin.id);
      if (entite) q = q.eq('entite', entite);
      t = (await q.descending('_createdDate').limit(1).find({ suppressAuth: true })).items[0] || null;
    }
  } catch (e) { t = null; }
  if (!t || t.adminId !== admin.id) return null;
  if (!t.expire || new Date(t.expire).getTime() < Date.now()) return null;
  return t;
}

/** Crée le ticket de l'admin pour une entité ; remplace SES anciens tickets de la même entité (pas ceux des autres). */
async function creerTicket(admin, entite, cibleId) {
  const anciens = (await wixData.query(COL_TICKETS).eq('adminId', admin.id).eq('entite', entite)
    .limit(50).find({ suppressAuth: true })).items;
  if (anciens.length) await wixData.bulkRemove(COL_TICKETS, anciens.map((t) => t._id), { suppressAuth: true });
  await wixData.insert(COL_TICKETS, {
    title: 'ticket', adminId: admin.id, entite, cibleId,
    expire: new Date(Date.now() + DUREE_TICKET_MS).toISOString(),
  }, { suppressAuth: true });
}

/** Clic sur « Modifier » : crée le ticket. Ne renvoie AUCUN identifiant de fiche. */
export const adminOuvrirFiche = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  // Onglet -> collection et entité du ticket. Résidents : pas de page d'édition pour l'instant.
  const CIBLES = {
    membres: { col: 'Membres', entite: 'membres', cible: (id) => id },
    organismes: { col: 'Organisations', entite: 'organismes', cible: (id) => id },
    residents: { col: 'Residents', entite: ENTITE_RES, cible: (id, fiche) => idsOf(fiche.organisation_id)[0] || '' },   // gestion des résidents DE SON ORGANISME
  };
  const cible = CIBLES[params.onglet];
  if (!cible) return { ok: false, reason: 'entite-non-geree' };

  const id = clean(params.id, 60);
  let fiche = null;
  try { fiche = id ? await wixData.get(cible.col, id, { suppressAuth: true }) : null; } catch (e) { fiche = null; }
  if (!fiche) return { ok: false, reason: 'introuvable' };

  const cibleId = cible.cible(fiche._id, fiche);
  if (!cibleId) return { ok: false, reason: 'pas-d-organisme' };
  try {
    await creerTicket(admin, cible.entite, cibleId);
  } catch (e) {
    console.warn('[LPC][Admin] ticket KO (collection Tickets_Admin absente ?)', e && e.message);
    return { ok: false, reason: 'tickets-indisponibles' };
  }
  await journaliser(admin, 'ouvrir:' + cible.entite, fiche._id, '');
  return { ok: true };
});

/** La page /adminprofil demande la fiche visée par le ticket de l'administrateur connecté. */
export const adminFicheCourante = webMethod(Permissions.SiteMember, async () => {
  let admin;
  try { admin = await exigerAdmin('fiche'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, null, 'membres');
  if (!t || t.entite !== 'membres') return { ok: false, reason: 'pas-de-ticket' };

  let row = null;
  try {
    row = (await wixData.query('Membres').eq('_id', t.cibleId).include('type', 'capacites', 'disponibilites')
      .limit(1).find({ suppressAuth: true })).items[0] || null;
  } catch (e) { row = null; }
  if (!row) return { ok: false, reason: 'introuvable' };

  const statutIds = idsOf(row.type);
  const [caps, dispos] = await Promise.all([
    statutIds.length
      ? wixData.query('Capacites').hasSome('typesDeMembre', statutIds).ascending('capacite').limit(200).find({ suppressAuth: true })
      : wixData.query('Capacites').ascending('capacite').limit(200).find({ suppressAuth: true }),
    wixData.query('Disponibilites').ascending('disponibilite').limit(200).find({ suppressAuth: true }),
  ]);
  await journaliser(admin, 'lire-fiche:membres', row._id, '');
  const org = await organismeDuMembre(row);
  // E-mail de jumelage (04/10) : proposé seulement quand le quota du porteur est rempli (jumelages proposés ou actifs >= nombre de cartes) ;
  // composerEmailPorteur recontrôle au clic
  const maxCartes = Number(row.nbResidentsMax) || 0;
  let jumelagesEnCours = 0;
  let listeJumelages = [];   // 06/10 : jumelages en cours du porteur (prénom + initiale, organisme), affichés dans #boxResidents de /adminprofil
  const statutsFiche = asArr(row.type).map((s) => s && s.statut).filter(Boolean);
  const estPorteur = statutsFiche.some((s) => norm(s) === 'porteur');   // 08/10 : un porteur sans nombre de cartes peut aussi avoir des jumelages
  if ((ecrit(row.capacites) && maxCartes >= 1) || estPorteur) {
    try {
      const jums = (await wixData.query('Jumelages').eq('porteur', row._id).hasSome('statut', ['propose', 'actif']).limit(LIMITE).find({ suppressAuth: true })).items;
      jumelagesEnCours = jums.length;
      const resIds = [...new Set(jums.flatMap((j) => idsOf(j.resident)))];
      const residents = resIds.length ? (await wixData.query('Residents').hasSome('_id', resIds).limit(LIMITE).find({ suppressAuth: true })).items.filter((r) => r.actif !== false) : [];
      const orgIds = [...new Set(residents.flatMap((r) => idsOf(r.organisation_id)))];
      const orgs = orgIds.length ? (await wixData.query('Organisations').hasSome('_id', orgIds).limit(LIMITE).find({ suppressAuth: true })).items : [];
      const orgPar = new Map(orgs.map((o) => [o._id, o.nom || '']));
      listeJumelages = residents.map((r) => ({ nom: nomResident(r), organisme: orgPar.get(idsOf(r.organisation_id)[0]) || '', interets: clean(String(r.interets || '').replace(/\s+/g, ' '), 120) }))
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    } catch (e) { jumelagesEnCours = 0; listeJumelages = []; }
  }
  let emailVerifie = null;   // 08/10 : état de vérification de l'e-mail du compte Wix (null = inconnu) ; pilote #buttonLienMdp
  if (row.wixMemberId) {
    try { const w = await getMemberWix(row.wixMemberId, { fieldsets: ['FULL'] }); emailVerifie = w && typeof w.loginEmailVerified === 'boolean' ? w.loginEmailVerified : null; } catch (e) { emailVerifie = null; }
  }
  return {
    ok: true,
    version: VERSION,
    emailVerifie,
    ticket: t._id,
    expire: t.expire,
    jumelages: { encours: jumelagesEnCours, max: maxCartes, liste: listeJumelages },   // pas de données de santé : nom, initiale, organisme, centres d'intérêt
    statutOptions: statutsFiche.length ? [] : STATUTS_CREATION.slice(),   // 08/10 : membre SANS statut -> #dropdownStatut de /adminprofil (l'admin le définit)
    emailPorteurPossible: maxCartes >= 1 && ecrit(row.capacites) && jumelagesEnCours >= maxCartes && Boolean(row.email),
    organisation: org ? { nom: org.nom || '(sans nom)' } : null,   // lien vers sa fiche : adminOuvrirOrganismeDuMembre
    profil: {
      prenom: row.prenom || '',
      nom: row.nom || '',
      email: row.email || '',
      telephone: row.telephone || '',
      localite: row.localite || '',
      commentaire: row.commentaire || '',
      photoUrl: row.photo || '',
      consentementPhoto: row.consentement_photo === true,
      consentementRgpd: row.consentement_rgpd === true,   // affiché grisé, jamais modifiable ni renvoyé
      charteDengagement: row.charteDengagement === true,   // 02/12 : idem
      statuts: asArr(row.type).map((s) => s && s.statut).filter(Boolean),
      capacites: asArr(row.capacites).map((c) => c && c.capacite).filter(Boolean),
      disponibilites: asArr(row.disponibilites).map((c) => c && c.disponibilite).filter(Boolean),
      nbResidentsMax: nbResidents(row.nbResidentsMax),
    },
    capaciteOptions: parOrdre(caps.items, 'capacite').map((r) => r.capacite).filter(Boolean),
    disponibiliteOptions: parOrdre(dispos.items, 'disponibilite').map((r) => r.disponibilite).filter(Boolean),
  };
});

/**
 * payload = { ticket, prenom, nom, telephone, localite, commentaire, capacites: string[], disponibilites: string[],
 *             nbResidentsMax?, consentementPhoto?, photoUrl?, photoW?, photoH?, supprimerPhoto? }
 * PHOTO (03/10) : `photoUrl` (média Wix téléversé par la page) ajoute ou remplace ; `supprimerPhoto` la retire (et remet le
 * consentement image à faux : plus de photo, plus de consentement). Poussée vers le compte Wix en un appel SÉPARÉ du
 * contact (un refus de la photo ne doit pas faire perdre le nom / téléphone), puis relue : `photoWix` dit si le compte Wix
 * est en accord (sinon members-sync recopierait l'ancienne photo à la prochaine connexion du membre).
 * Consentement image : modifiable (avant/après journalisés). Consentement RGPD, statuts, e-mail et fonction :
 * JAMAIS touchés par l'administrateur.
 * Règle du nombre de cartes = celle de Mon-Profil : « Écrire » décoché -> effacé ; coché + nombre valide -> écrit ;
 * coché sans nombre valide -> valeur conservée.
 * Prénom, nom et téléphone sont aussi poussés vers le compte Wix du membre : sinon members-sync (Wix -> LPC)
 * écraserait la correction à sa prochaine connexion.
 */
export const adminEnregistrerMembre = webMethod(Permissions.SiteMember, async (payload = {}) => {
  let admin;
  try { admin = await exigerAdmin('enregistrer'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, payload.ticket);
  if (!t || t.entite !== 'membres') return { ok: false, reason: 'ticket-invalide' };

  const row = (await wixData.query('Membres').eq('_id', t.cibleId).include('type', 'capacites', 'disponibilites')
    .limit(1).find({ suppressAuth: true })).items[0];
  if (!row) return { ok: false, reason: 'introuvable' };

  const prenom = clean(payload.prenom, 80);
  const nom = clean(payload.nom, 80);
  if (!prenom || !nom) return { ok: false, reason: 'nom-requis' };
  const telephone = clean(payload.telephone, 40);
  const localite = clean(payload.localite, 120);
  const commentaire = clean(payload.commentaire, 2000);

  const photoUrl = clean(payload.photoUrl, 2000);
  if (photoUrl && !photoValide(photoUrl)) {
    console.warn('[LPC][Admin] photo refusée : adresse qui n’est pas un média Wix');
    return { ok: false, reason: 'photo-invalide' };
  }
  const supprimerPhoto = payload.supprimerPhoto === true && !photoUrl;   // un nouvel envoi l'emporte sur le retrait

  const p = { ...row };
  p.prenom = prenom; p.nom = nom; p.telephone = telephone; p.localite = localite; p.commentaire = commentaire;
  if (typeof payload.consentementPhoto === 'boolean') p.consentement_photo = payload.consentementPhoto;   // modifiable par l'admin (Bruno, 30/09)
  if (photoUrl) p.photo = photoUrl;
  else if (supprimerPhoto) { p.photo = ''; p.consentement_photo = false; }
  if (!ecritDesCartes(payload.capacites)) p.nbResidentsMax = null;
  else if (nbResidents(payload.nbResidentsMax) != null) p.nbResidentsMax = nbResidents(payload.nbResidentsMax);
  delete p.type; delete p.capacites; delete p.disponibilites;   // statuts intacts, références via replaceReferences
  const rowId = (await wixData.update('Membres', p, { suppressAuth: true }))._id;

  const capIds = await labelsToIds('Capacites', 'capacite', payload.capacites);
  const dispoIds = await labelsToIds('Disponibilites', 'disponibilite', payload.disponibilites);
  await wixData.replaceReferences('Membres', 'capacites', rowId, capIds, { suppressAuth: true });
  await wixData.replaceReferences('Membres', 'disponibilites', rowId, dispoIds, { suppressAuth: true });

  // Statut (08/10) : l'admin ne peut le DÉFINIR que pour un membre qui n'en a aucun (les statuts ne se modifient pas ensuite ici)
  let statutAttribue = '';
  if (payload.statut && !idsOf(row.type).length) {
    const st = (await statutsDeCreation()).find((x) => norm(x.statut) === norm(payload.statut));
    if (st) {
      await wixData.replaceReferences('Membres', 'type', rowId, [st._id], { suppressAuth: true });
      statutAttribue = st.statut;
    } else console.warn('[LPC][Admin] statut refusé (inconnu ou hors liste) :', String(payload.statut).slice(0, 40));
  }

  // Push vers le compte Wix du membre visé (jamais celui de l'administrateur)
  let pushWix = false;
  let photoWix = 'sans-objet';   // 'ok' | 'restante' (retrait refusé par Wix) | 'absente' (ajout non vu) | 'non-poussee' | 'non-verifiee' | 'sans-compte'
  if (row.wixMemberId) {
    try {
      const cd = { firstName: prenom, lastName: nom };
      const tel164 = toE164(telephone);
      if (tel164) cd.phones = [tel164];
      await updateMember(row.wixMemberId, { contactDetails: cd });
      pushWix = true;
    } catch (e) {
      console.warn('[LPC][Admin] updateMember (compte Wix du membre) KO :', e && (e.message || e));
    }
    if (photoUrl || supprimerPhoto) {
      const statique = toStaticImageUrl(photoUrl);
      try {
        if (photoUrl && !statique) throw new Error('adresse de photo non convertible en URL statique');
        const profilePhoto = photoUrl
          ? { url: statique, width: Number(payload.photoW) > 0 ? Number(payload.photoW) : 400, height: Number(payload.photoH) > 0 ? Number(payload.photoH) : 400 }
          : null;
        await updateMember(row.wixMemberId, { profile: { profilePhoto } });
        photoWix = 'ok';
      } catch (e) {
        photoWix = 'non-poussee';
        console.warn('[LPC][Admin] updateMember (photo du compte Wix) KO :', e && (e.stack || e.message || e));
      }
      // Relecture : le retrait doit avoir vidé la photo du compte Wix, l'ajout l'avoir posée
      try {
        const m = await getMemberWix(row.wixMemberId, { fieldsets: ['FULL'] });
        const po = m && m.profile && m.profile.photo;
        const presente = Boolean(po && (po.url || (typeof po === 'string' && po)));
        if (supprimerPhoto) photoWix = presente ? 'restante' : 'ok';
        else photoWix = presente ? 'ok' : (photoWix === 'ok' ? 'absente' : photoWix);
      } catch (e) {
        if (photoWix === 'ok') photoWix = 'non-verifiee';
        console.warn('[LPC][Admin] relecture du compte Wix KO :', e && (e.message || e));
      }
      if (photoWix !== 'ok') console.warn('[LPC][Admin] photo : compte Wix pas en accord (' + photoWix + ') : members-sync pourrait recopier l’ancienne photo', rowId);
    }
  } else {
    if (photoUrl || supprimerPhoto) photoWix = 'sans-compte';
    console.warn('[LPC][Admin] fiche sans wixMemberId : rien poussé vers Wix', rowId);
  }

  // Journal : noms des champs seulement, jamais les valeurs (données personnelles)
  await journaliser(admin, 'modifier:membres', rowId,
    'champs : prenom, nom, telephone, localite, commentaire, capacites, disponibilites, nbResidentsMax, consentement_photo'
    + (typeof payload.consentementPhoto === 'boolean' ? ' (' + (row.consentement_photo === true) + ' -> ' + payload.consentementPhoto + ')' : '')
    + (statutAttribue ? ' · statut défini par l’administrateur : ' + statutAttribue : '')
    + (photoUrl ? ' · photo : ajoutée ou remplacée' : supprimerPhoto ? ' · photo : retirée (consentement image remis à faux)' : '')
    + ' · push Wix : ' + pushWix + (photoUrl || supprimerPhoto ? ' · photo Wix : ' + photoWix : ''));
  return { ok: true, version: VERSION, pushWix, photoWix, nbResidentsMax: p.nbResidentsMax == null ? null : p.nbResidentsMax };
});

// ─── création d'un membre par l'administrateur (07/10) ───────────────────
// Compte Wix créé SANS mot de passe (createMember : aucun e-mail envoyé, loginEmailVerified = false) puis fiche `Membres`
// créée tout de suite (members-sync ne la crée qu'à la première connexion du membre, et assignerait le rôle à ce moment).
// La personne prend la main sur son compte par « mot de passe oublié ». Aucun ticket : la page /adminprofil?mode=creation
// n'a pas de fiche visée. Le consentement RGPD est recueilli HORS du site par l'admin (oral ou par e-mail) : la case
// #checkbox2 doit être cochée par l'admin, le serveur l'exige et le journal le mentionne.

const STATUTS_CREATION = ['Porteur', 'Accueillant', 'Partenaire'];
const ROLE_MEMBRE_NORMAL = 'REDACTED-MEMBER-ROLE-ID';   // identique à members-sync.web.js
const LANGUE_CONTACT = 'fr-be';
const MOTIF_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function statutsDeCreation() {
  const rows = (await wixData.query('Membres_Statuts').limit(50).find({ suppressAuth: true })).items;
  return STATUTS_CREATION.map((s) => rows.find((r) => norm(r.statut) === norm(s))).filter(Boolean);
}
async function capacitesDuStatut(statutId) {
  const rows = (await wixData.query('Capacites').hasSome('typesDeMembre', [statutId]).limit(200).find({ suppressAuth: true })).items;
  return parOrdre(rows, 'capacite').map((r) => r.capacite).filter(Boolean);
}

/**
 * Statuts déduits des capacités cochées (même règle que mon-profil.web.js, décision de Bruno 08/10) : Écrire, Transporter -> Porteur ; Lieu -> Partenaire ;
 * Accueillir -> Accueillant ; Lecture, Activité, Talent -> Porteur, sauf si « Accueillir » est coché (alors Accueillant).
 */
function statutsDepuisCapacites(labels) {
  const ls = asArr(labels).map(sansAccents);
  const a = (mot) => ls.some((l) => l.includes(mot));
  const accueille = a('accueillir');
  const out = new Set();
  if (a('ecrire') || a('transporter')) out.add('Porteur');
  if (a('lieu')) out.add('Partenaire');
  if (accueille) out.add('Accueillant');
  if (a('lecture') || a('activite') || a('talent')) out.add(accueille ? 'Accueillant' : 'Porteur');
  return Array.from(out);
}

/** La page /adminprofil?mode=creation demande les listes : statuts, capacités PAR statut, disponibilités. */
export const adminCreationOptions = webMethod(Permissions.SiteMember, async () => {
  try { await exigerAdmin('creation-options'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const statuts = await statutsDeCreation();
  const capacitesParStatut = {};
  for (const s of statuts) capacitesParStatut[s.statut] = await capacitesDuStatut(s._id);
  const dispos = (await wixData.query('Disponibilites').ascending('disponibilite').limit(200).find({ suppressAuth: true })).items;
  // 09/10 : TOUTES les capacités sont proposées dès l'ouverture (la liste était vide tant qu'aucun statut n'était choisi) ; les statuts s'ajoutent d'après les capacités
  const toutesCaps = (await wixData.query('Capacites').limit(200).find({ suppressAuth: true })).items;
  return {
    ok: true,
    version: VERSION,
    statuts: statuts.map((s) => s.statut),
    capaciteOptions: parOrdre(toutesCaps, 'capacite').map((r) => r.capacite).filter(Boolean),
    capacitesParStatut,
    disponibiliteOptions: parOrdre(dispos, 'disponibilite').map((r) => r.disponibilite).filter(Boolean),
  };
});

/** Langue du contact Wix du nouveau membre (comme members-sync). Jamais bloquant. */
async function langueDuContact(contactId) {
  if (!contactId) return;
  try {
    const contact = await contacts.getContact(contactId, { suppressAuth: true });
    await contacts.updateContact({ contactId, revision: contact.revision }, { locale: LANGUE_CONTACT }, { suppressAuth: true });
  } catch (e) {
    console.warn('[LPC][Admin] langue du contact KO :', e && (e.message || e));
  }
}

/** createMember (wix-members.v2) : la doc montre deux formes d'argument ({ member } ou l'objet seul) ; on essaie la première, puis la seconde. */
async function creerCompteWix(membre) {
  // 10/10 : Wix refuse la création quand l'e-mail OU le téléphone correspond déjà à un compte (constaté par Bruno) : pas de nouvel essai sans téléphone, le refus est signalé.
  let derniere = null;
  for (const arg of [{ member: membre }, membre]) {
    try {
      const res = await createMemberWix(arg);
      const m = (res && res.member) || res;
      if (m && m._id) return { compte: m, erreur: '' };
    } catch (e) { derniere = e; }
  }
  const erreur = String((derniere && (derniere.message || derniere.code || derniere)) || 'inconnue').slice(0, 300);
  console.warn('[LPC][Admin] createMember KO :', erreur);
  return { compte: null, erreur };
}

/**
 * payload = { prenom, nom, email, telephone, localite, commentaire, statut, capacites: string[], disponibilites: string[],
 *             nbResidentsMax?, photoUrl?, photoW?, photoH?, consentementPhoto? }   (10/10 : photo facultative, média Wix téléversé par la page)
 * Refus renvoyés en { ok: false, reason } : 'donnees-invalides', 'statut-invalide', 'consentement-requis', 'nb-requis', 'photo-invalide',
 * 'email-existant' (fiche déjà présente), 'wix-refuse' (compte Wix refusé : e-mail ou téléphone déjà utilisé par un compte), 'fiche-ko'.
 */
export const adminCreerMembre = webMethod(Permissions.SiteMember, async (payload = {}) => {
  let admin;
  try { admin = await exigerAdmin('creer-membre'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }

  const prenom = clean(payload.prenom, 80);
  const nom = clean(payload.nom, 80);
  const email = clean(payload.email, 200).toLowerCase();
  if (!prenom || !nom || !MOTIF_EMAIL.test(email)) return { ok: false, reason: 'donnees-invalides' };
  // 09/10 : plus de case RGPD à cocher : si l'admin crée la personne, c'est qu'elle a donné son consentement (décision de Bruno)

  const statut = (await statutsDeCreation()).find((s) => norm(s.statut) === norm(payload.statut));
  if (!statut) return { ok: false, reason: 'statut-invalide' };

  const permises = new Set((await wixData.query('Capacites').limit(200).find({ suppressAuth: true })).items.map((r) => norm(r.capacite)));   // 09/10 : toutes les capacités existantes
  const capacites = asArr(payload.capacites).filter((c) => permises.has(norm(c)));
  // Statuts : celui choisi + ceux déduits des capacités cochées (règle de /mon-profil)
  const idsStatuts = new Set([statut._id]);
  const lignesStatuts = await statutsDeCreation();
  statutsDepuisCapacites(capacites).forEach((nom) => { const r = lignesStatuts.find((x) => norm(x.statut) === norm(nom)); if (r) idsStatuts.add(r._id); });
  const nb = nbResidents(payload.nbResidentsMax);
  if (ecritDesCartes(capacites) && nb == null) return { ok: false, reason: 'nb-requis' };
  const photoUrl = clean(payload.photoUrl, 2000);   // 10/10 : photo facultative
  if (photoUrl && !photoValide(photoUrl)) return { ok: false, reason: 'photo-invalide' };

  const existant = (await wixData.query('Membres').eq('email', email).limit(1).find({ suppressAuth: true })).items[0];
  if (existant) return { ok: false, reason: 'email-existant' };

  const telephone = clean(payload.telephone, 40);
  const tel164 = toE164(telephone);
  const contact = { firstName: prenom, lastName: nom };
  if (tel164) contact.phones = [tel164];
  const creation = await creerCompteWix({ loginEmail: email, privacyStatus: 'PRIVATE', contact });
  const compte = creation.compte;
  if (!compte) return { ok: false, reason: 'wix-refuse', detail: creation.erreur };   // detail : message d'erreur de Wix (affiché en console par la page, aide au diagnostic)

  let rowId = '';
  try {
    const row = await wixData.insert('Membres', {
      email, prenom, nom, telephone,
      localite: clean(payload.localite, 120),
      commentaire: clean(payload.commentaire, 2000),
      consentement_rgpd: true,            // consentement recueilli hors site avant la création
      charteDengagement: true,            // 02/12 : même règle que le RGPD (Bruno)
      consentement_photo: Boolean(photoUrl) && payload.consentementPhoto === true,
      photo: photoUrl || '',
      abonnement_newsletter: false,
      actif: true,
      wixMemberId: compte._id,
      verified: false,
      nbResidentsMax: ecritDesCartes(capacites) ? nb : null,
      _owner: compte._id,
    }, { suppressAuth: true });
    rowId = row._id;
    await wixData.replaceReferences('Membres', 'type', rowId, Array.from(idsStatuts), { suppressAuth: true });
    await wixData.replaceReferences('Membres', 'capacites', rowId, await labelsToIds('Capacites', 'capacite', capacites), { suppressAuth: true });
    await wixData.replaceReferences('Membres', 'disponibilites', rowId, await labelsToIds('Disponibilites', 'disponibilite', payload.disponibilites), { suppressAuth: true });
  } catch (e) {
    console.error('[LPC][Admin] fiche Membres KO après création du compte Wix (members-sync la créera à la première connexion) :', e && (e.message || e));
    await journaliser(admin, 'creer:membres-KO', compte._id, 'compte Wix créé, fiche non (ou partiellement) créée');
    return { ok: false, reason: 'fiche-ko' };
  }

  let role = true;
  try { await assignRole(ROLE_MEMBRE_NORMAL, compte._id); } catch (e) { role = false; console.error('[LPC][Admin] assignRole KO :', e && (e.message || e)); }
  await langueDuContact((compte.contact && compte.contact.contactId) || compte.contactId || compte._id);

  // Photo (10/10) : poussée vers le compte Wix pour que members-sync ne la remplace pas à la première connexion
  let photoWix = 'sans-objet';
  if (photoUrl) {
    try {
      const statique = toStaticImageUrl(photoUrl);
      if (!statique) throw new Error('adresse de photo non convertible en URL statique');
      await updateMember(compte._id, { profile: { profilePhoto: { url: statique, width: Number(payload.photoW) > 0 ? Number(payload.photoW) : 400, height: Number(payload.photoH) > 0 ? Number(payload.photoH) : 400 } } });
      photoWix = 'ok';
    } catch (e) {
      photoWix = 'non-poussee';
      console.warn('[LPC][Admin] création : photo du compte Wix KO :', e && (e.message || e));
    }
  }

  // Journal : noms des champs, jamais les valeurs ; le statut choisi et l'origine du consentement sont tracés
  await journaliser(admin, 'creer:membres', rowId,
    'champs : prenom, nom, email, telephone, localite, commentaire, capacites, disponibilites, nbResidentsMax · statut : ' + statut.statut
    + ' · consentement RGPD et charte d\'engagement réputés donnés (création à la demande de la personne) · compte Wix créé sans mot de passe (verified = false) · rôle membre : ' + role
    + (photoUrl ? ' · photo ajoutée (consentement image : ' + (payload.consentementPhoto === true) + ') · photo Wix : ' + photoWix : ''));
  return { ok: true, version: VERSION, role, photoWix };
});

/**
 * « Valider » (07/10) : crée la fiche `Membres` d'un compte Wix qui n'en a pas (comme members-sync à la première connexion : même champs,
 * rôle « Membre Normal », langue fr-be). Aucun e-mail n'est envoyé (décision de Bruno : l'avertissement du membre reste manuel).
 * ⚠️ loginEmailVerified est en LECTURE SEULE côté Wix : cette action ne peut pas valider l'e-mail du compte.
 * params = { id } ('wix:' + identifiant du compte, tel que renvoyé par la liste). Refus : { ok: false, reason }.
 */
export const adminValiderMembreWix = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('valider-membre-wix'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const id = clean(params.id, 80).replace(/^wix:/, '');
  if (!id) return { ok: false, reason: 'introuvable' };
  let m = null;
  try { m = await getMemberWix(id, { fieldsets: ['FULL'] }); } catch (e) { m = null; }
  if (!m || !m._id) return { ok: false, reason: 'introuvable' };
  const email = String(m.loginEmail || '').toLowerCase();
  if (!email) return { ok: false, reason: 'sans-email' };

  const deja = (await wixData.query('Membres').eq('email', email).limit(1).find({ suppressAuth: true })).items[0]
    || (await wixData.query('Membres').eq('wixMemberId', m._id).limit(1).find({ suppressAuth: true })).items[0];
  if (deja) return { ok: false, reason: 'deja-synchronise' };

  const c = m.contactDetails || {};
  const tel = asArr(c.phones).map((p) => (p && (p.phone || p)) || '').find(Boolean) || '';
  const po = m.profile && m.profile.photo;
  const photo = (po && (po.url || (typeof po === 'string' ? po : ''))) || '';
  const champs = {
    prenom: c.firstName || '', nom: c.lastName || '', telephone: String(tel), fonction: c.jobTitle || '', entreprise: c.company || '', photo,
  };
  const row = { email, consentement_rgpd: true, charteDengagement: false, abonnement_newsletter: false, actif: true, wixMemberId: m._id, verified: m.loginEmailVerified === true, _owner: m._id };   // consentement : inscription via le popup Wix, comme members-sync
  Object.entries(champs).forEach(([k, v]) => { if (v) row[k] = v; });
  if (c.birthdate) { const d = new Date(c.birthdate); if (!Number.isNaN(d.getTime())) row.date_naissance = d; }

  const cree = await wixData.insert('Membres', row, { suppressAuth: true });
  let role = true;
  try { await assignRole(ROLE_MEMBRE_NORMAL, m._id); } catch (e) { role = false; console.error('[LPC][Admin] assignRole KO :', e && (e.message || e)); }
  await langueDuContact(m.contactId || m._id);
  await journaliser(admin, 'valider:membre-wix', cree._id,
    'fiche créée pour un compte Wix sans fiche · e-mail Wix vérifié : ' + (m.loginEmailVerified === true) + ' · rôle membre : ' + role + ' · aucun e-mail envoyé');
  return { ok: true, version: VERSION, role, emailVerifie: m.loginEmailVerified === true };
});

// ─── organismes : même mécanique de ticket ───────────────────────────────

const GENRES_ORGANISME = ['Accueillant', 'Partenaire'];
const libelles = (refs, champ) => asArr(refs).map((r) => r && r[champ]).filter(Boolean);

function toRichText(txt) {
  if (!txt) return '';
  const esc = txt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc.split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
}
function fromRichText(html) {
  if (typeof html !== 'string' || !html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .trim();
}

/** Types d'organisme des deux genres (Accueillant, Partenaire), triés par Ordre. */
function typesDesDeuxGenres(types) {
  return parOrdre(types, 'type')
    .filter((t) => asArr(t.Genre).some((g) => GENRES_ORGANISME.some((x) => norm(x) === norm(g))));
}

/** Listes de référence pour un organisme : types des deux genres, capacités des statuts Accueillant + Partenaire. */
async function optionsOrganisme() {
  const statuts = (await wixData.query('Membres_Statuts').hasSome('statut', GENRES_ORGANISME)
    .limit(20).find({ suppressAuth: true })).items;
  const statutIds = statuts.map((s) => s._id);
  const [caps, types] = await Promise.all([
    statutIds.length
      ? wixData.query('Capacites').hasSome('typesDeMembre', statutIds).ascending('capacite').limit(200).find({ suppressAuth: true })
      : wixData.query('Capacites').ascending('capacite').limit(200).find({ suppressAuth: true }),
    wixData.query('Organisations_Types').ascending('type').limit(200).find({ suppressAuth: true }),
  ]);
  const parGenre = typesDesDeuxGenres(types.items);
  // Repli si aucun Genre n'est reconnu : toute la liste plutôt que rien
  const listeTypes = parGenre.length ? parGenre : parOrdre(types.items, 'type');
  return { caps: parOrdre(caps.items, 'capacite'), types: listeTypes, tousTypes: types.items, parGenre };
}

/** La page /adminorganisme demande l'organisme visé par le ticket de l'administrateur connecté. */
export const adminOrganismeCourant = webMethod(Permissions.SiteMember, async () => {
  let admin;
  try { admin = await exigerAdmin('organisme'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, null, 'organismes');
  if (!t || t.entite !== 'organismes') return { ok: false, reason: 'pas-de-ticket' };

  let org = null;
  try {
    org = (await wixData.query('Organisations').eq('_id', t.cibleId).include('types', 'capacites')
      .limit(1).find({ suppressAuth: true })).items[0] || null;
  } catch (e) { org = null; }
  if (!org) return { ok: false, reason: 'introuvable' };

  const opts = await optionsOrganisme();
  const typeOptions = opts.types.map((r) => r.type).filter(Boolean);
  const labelsTypes = libelles(org.types, 'type');
  // Le type retenu doit figurer dans la liste, sinon la liste déroulante ne peut pas le sélectionner
  const typeRetenu = labelsTypes.find((x) => typeOptions.some((o) => norm(o) === norm(x))) || labelsTypes[0] || '';
  if (typeRetenu && !typeOptions.some((o) => norm(o) === norm(typeRetenu))) typeOptions.push(typeRetenu);

  // Membres rattachés, dans un ordre STABLE : la page désigne un membre par son rang, jamais par son identifiant
  const rattaches = await membresRattaches(org._id);

  // Résidents actifs de l'organisme (non jumelés / jumelés), affichés dans le titre de la page
  let residents = { total: 0, jumeles: 0, disponibles: 0 };
  try {
    const [rs, j] = await Promise.all([tout('Residents'), jumelagesEnCours()]);
    residents = statsResidents(org._id, rs, j.parResident);
  } catch (e) { /* titre sans chiffres plutôt qu'une page en erreur */ }

  // 12/10 : jumelages en cours des résidents ACTIFS de l'organisme (une ligne par jumelage : résident, chambre, porteur) : tableau #OrgtableJumelage
  let jumelagesOrg = [];
  try {
    const rs = (await residentsDeOrg(org._id)).filter((r) => r.actif !== false);
    const parId = new Map(rs.map((r) => [r._id, r]));
    const jums = (await wixData.query('Jumelages').hasSome('statut', ['propose', 'actif']).limit(LIMITE).find({ suppressAuth: true })).items
      .filter((j) => idsOf(j.resident).some((id) => parId.has(id)));
    const pids = [...new Set(jums.flatMap((j) => idsOf(j.porteur)))];
    const noms = new Map();
    if (pids.length) (await wixData.query('Membres').hasSome('_id', pids).limit(LIMITE).find({ suppressAuth: true })).items.forEach((m) => noms.set(m._id, nomAffiche(m)));
    jumelagesOrg = jums.map((j) => {
      const r = parId.get(idsOf(j.resident).find((id) => parId.has(id)));
      return { resident: nomResident(r), chambre: r.numero_chambre || '', porteur: noms.get(idsOf(j.porteur)[0]) || '(porteur inconnu)' };
    }).sort((a, b) => a.resident.localeCompare(b.resident, 'fr') || a.porteur.localeCompare(b.porteur, 'fr'));
  } catch (e) { jumelagesOrg = []; }

  await journaliser(admin, 'lire-fiche:organismes', org._id, '');
  return {
    ok: true,
    version: VERSION,
    ticket: t._id,
    expire: t.expire,
    jumelages: { liste: jumelagesOrg },   // aucune donnée de santé
    organisation: {
      nom: org.nom || '',
      localite: org.localite || '',
      adresse: org.adresse || '',   // 12/10 : adresse de l'organisation (champ `adresse`)
      type: typeRetenu,
      tousLesTypes: labelsTypes,
      capacites: libelles(org.capacites, 'capacite'),
      nombreDestinataires: org.nombre_destinataires == null ? '' : String(org.nombre_destinataires),
      commentaire: fromRichText(org.commentaire),
      logoUrl: typeof org.logo === 'string' ? org.logo : '',   // 12/10 : logo de l'organisation
      consentementLogo: org.consentement_logo === true,
    },
    // Liste des membres rattachés : le nom sert de lien vers leur fiche (désignés par leur RANG, jamais par identifiant)
    membres: rattaches.map((m, rang) => ({
      rang,
      nom: nomAffiche(m),
      statuts: asArr(m.type).map((s) => s && s.statut).filter(Boolean),
    })),
    // Contact = PREMIER membre rattaché (ordre alphabétique) : son téléphone et sa fonction sont ÉDITABLES sur la page.
    // Ce sont des champs du membre, pas de l'organisme. `nbMembres` > 1 : le contact n'est qu'un d'entre eux.
    contact: rattaches.length ? { rang: 0, nom: nomAffiche(rattaches[0]), telephone: rattaches[0].telephone || '', fonction: rattaches[0].fonction || '' } : null,
    nbMembres: rattaches.length,
    residents,
    // Organisme ACCUEILLANT = l'un de ses types est de genre Accueillant (seuls ceux-là ont des résidents)
    accueillant: asArr(org.types).some((tp) => asArr(tp && tp.Genre).some((g) => norm(g) === 'accueillant')),
    // Consentement RGPD : lecture seule ; vrai seulement si TOUS les membres rattachés l'ont donné (aucun membre : faux)
    consentementRgpd: rattaches.length > 0 && rattaches.every((m) => m.consentement_rgpd === true),
    capaciteOptions: opts.caps.map((r) => r.capacite).filter(Boolean),
    typeOptions,
  };
});

const nomAffiche = (m) => `${m.prenom || ''} ${m.nom || ''}`.trim() || '(sans nom)';

/** Membres rattachés à un organisme, triés par nom puis identifiant (ordre stable d'un appel à l'autre). */
async function membresRattaches(orgId) {
  const rows = (await wixData.query('Membres').eq('organisation_id', orgId).include('type')
    .limit(50).find({ suppressAuth: true })).items;
  return rows.sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), 'fr') || String(a._id).localeCompare(String(b._id)));
}

/** Organisme lié à un membre (identifiant lu sur la fiche, jamais fourni par le navigateur). */
async function organismeDuMembre(row) {
  const orgId = idsOf(row && row.organisation_id)[0];
  if (!orgId) return null;
  try { return await wixData.get('Organisations', orgId, { suppressAuth: true }); } catch (e) { return null; }
}

/** Depuis /adminprofil : ouvre la fiche de l'organisme du membre (ticket « organismes », sans toucher au ticket « membres »). */
export const adminOuvrirOrganismeDuMembre = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-organisme'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, params.ticket, 'membres');
  if (!t || t.entite !== 'membres') return { ok: false, reason: 'ticket-invalide' };
  let row = null;
  try { row = await wixData.get('Membres', t.cibleId, { suppressAuth: true }); } catch (e) { row = null; }
  const org = await organismeDuMembre(row);
  if (!org) return { ok: false, reason: 'pas-d-organisme' };
  try { await creerTicket(admin, 'organismes', org._id); }
  catch (e) {
    console.warn('[LPC][Admin] ticket KO', e && e.message);
    return { ok: false, reason: 'tickets-indisponibles' };
  }
  await journaliser(admin, 'ouvrir:organismes', org._id, 'depuis le membre ' + t.cibleId);
  return { ok: true };
});

/**
 * Depuis la page /adminorganisme : ouvre la fiche d'un membre rattaché. Le membre est désigné par son RANG dans la
 * liste renvoyée par adminOrganismeCourant (le serveur le retrouve seul : aucun identifiant ne transite).
 * Crée un ticket « membres » SANS toucher au ticket « organismes » : le retour arrière du navigateur reste valide.
 */
export const adminOuvrirMembreRattache = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-membre'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, params.ticket, 'organismes');
  if (!t || t.entite !== 'organismes') return { ok: false, reason: 'ticket-invalide' };
  const rang = Number(params.rang);
  if (!Number.isInteger(rang) || rang < 0) return { ok: false, reason: 'introuvable' };
  const liste = await membresRattaches(t.cibleId);
  const m = liste[rang];
  if (!m) return { ok: false, reason: 'introuvable' };
  try { await creerTicket(admin, 'membres', m._id); }
  catch (e) {
    console.warn('[LPC][Admin] ticket KO', e && e.message);
    return { ok: false, reason: 'tickets-indisponibles' };
  }
  await journaliser(admin, 'ouvrir:membres', m._id, 'depuis l’organisme ' + t.cibleId);
  return { ok: true };
});

/** Logo d'organisation (12/10) : { logoUrl, supprimerLogo, consentementLogo } ou { refus }. Seule une image Wix Media est acceptée ;
 *  un nouveau logo exige l'autorisation de l'utiliser. */
function lireLogo(payload) {
  const logoUrl = clean(payload.logoUrl, 2000);
  if (logoUrl && !/^wix:image:\/\/v1\//.test(logoUrl)) return { refus: 'logo-invalide' };
  if (logoUrl && payload.consentementLogo !== true) return { refus: 'consentement-logo-requis' };
  return {
    logoUrl,
    supprimerLogo: payload.supprimerLogo === true && !logoUrl,
    consentementLogo: typeof payload.consentementLogo === 'boolean' ? payload.consentementLogo : undefined,
  };
}
/** Applique le logo à la fiche : nouveau fichier (+ accord) ; retrait (accord à faux) ; sinon l'état de la case (le fichier est conservé). */
function appliquerLogo(fiche, l) {
  if (l.logoUrl) { fiche.logo = l.logoUrl; fiche.consentement_logo = true; }
  else if (l.supprimerLogo) { fiche.logo = ''; fiche.consentement_logo = false; }
  else if (fiche.logo && l.consentementLogo !== undefined) fiche.consentement_logo = l.consentementLogo;
}

/**
 * payload = { ticket, nom, type, adresse, nombreDestinataires, capacites: string[], commentaire, logoUrl?, supprimerLogo?, consentementLogo? }
 * Mêmes règles que « Mon organisme » : `types` et `capacites` remplacés DANS LE PÉRIMÈTRE des deux genres
 * (Accueillant + Partenaire), le reste conservé.
 * payload.contact = { rang, nom, telephone, fonction } (facultatif) : téléphone et fonction du PREMIER membre rattaché,
 * écrits sur sa fiche (et poussés vers son compte Wix).
 */
export const adminEnregistrerOrganisme = webMethod(Permissions.SiteMember, async (payload = {}) => {
  let admin;
  try { admin = await exigerAdmin('enregistrer-organisme'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, payload.ticket);
  if (!t || t.entite !== 'organismes') return { ok: false, reason: 'ticket-invalide' };

  const org = (await wixData.query('Organisations').eq('_id', t.cibleId).include('types', 'capacites')
    .limit(1).find({ suppressAuth: true })).items[0];
  if (!org) return { ok: false, reason: 'introuvable' };

  const nom = clean(payload.nom, 200);
  if (!nom) return { ok: false, reason: 'nom-requis' };
  const adresse = clean(payload.adresse, 300);   // 12/10 : adresse (la localité existante n'est plus touchée)
  const commentaire = clean(payload.commentaire, 4000);
  const nbRaw = parseInt(String(payload.nombreDestinataires == null ? '' : payload.nombreDestinataires).replace(/\s/g, ''), 10);
  const nombre = Number.isFinite(nbRaw) && nbRaw >= 0 ? nbRaw : null;

  const opts = await optionsOrganisme();
  const perimetreTypes = opts.parGenre.map((x) => x._id);
  const perimetreCaps = opts.caps.map((r) => r._id);
  const typesAvant = idsOf(org.types);
  const capsAvant = idsOf(org.capacites);
  const typeIds = await labelsToIds('Organisations_Types', 'type', payload.type);
  const capIds = await labelsToIds('Capacites', 'capacite', payload.capacites);
  const fusion = (avant, nouveaux, perimetre) =>
    Array.from(new Set([...asArr(avant).filter((id) => !perimetre.includes(id)), ...asArr(nouveaux)]));

  const logo = lireLogo(payload);
  if (logo.refus) return { ok: false, reason: logo.refus };

  const maj = { ...org };
  maj.nom = nom;
  maj.adresse = adresse;
  maj.commentaire = toRichText(commentaire);
  if (nombre != null) maj.nombre_destinataires = nombre;
  const logoAvant = org.logo ? 'oui' : 'non';
  const accordAvant = org.consentement_logo === true;
  appliquerLogo(maj, logo);
  delete maj.types; delete maj.capacites;   // via replaceReferences
  await wixData.update('Organisations', maj, { suppressAuth: true });
  await wixData.replaceReferences('Organisations', 'types', org._id, fusion(typesAvant, typeIds, perimetreTypes), { suppressAuth: true });
  await wixData.replaceReferences('Organisations', 'capacites', org._id, fusion(capsAvant, capIds, perimetreCaps), { suppressAuth: true });

  // Téléphone et fonction du CONTACT (premier membre rattaché) : champs du membre, éditables ici (Bruno, 01/10).
  // Le membre est désigné par son rang ET son nom affiché (un décalage de la liste entre la lecture et l'écriture
  // ne doit jamais faire écrire sur la mauvaise personne).
  let contact = 'non fourni';
  let pushWix = null;
  const c = payload.contact;
  if (c && typeof c === 'object') {
    const liste = await membresRattaches(org._id);
    const m = liste[Number(c.rang)];
    if (!m || nomAffiche(m) !== clean(c.nom, 200)) {
      contact = 'ignoré (la liste des membres a changé)';
    } else {
      const telephone = clean(c.telephone, 40);
      const fonction = clean(c.fonction, 120);
      const p = { ...m };
      p.telephone = telephone; p.fonction = fonction;
      delete p.type;   // références via replaceReferences, intactes
      await wixData.update('Membres', p, { suppressAuth: true });
      contact = 'téléphone, fonction';
      // Push vers le compte Wix : sinon members-sync (Wix -> LPC) écraserait la valeur à la prochaine connexion
      pushWix = false;
      if (m.wixMemberId) {
        try {
          const cd = {};
          const tel164 = toE164(telephone);
          if (tel164) cd.phones = [tel164];
          if (fonction) cd.jobTitle = fonction;
          if (Object.keys(cd).length) await updateMember(m.wixMemberId, { contactDetails: cd });
          pushWix = true;
        } catch (e) { console.warn('[LPC][Admin] updateMember (contact de l’organisme) KO :', e && (e.message || e)); }
      }
    }
  }

  // Journal : noms des champs, plus l'ancien nom en cas de renommage (l'organisme n'est pas une personne)
  await journaliser(admin, 'modifier:organismes', org._id,
    'champs : nom, type, adresse, nombre_destinataires, capacites, commentaire · contact : ' + contact
    + (logo.logoUrl || logo.supprimerLogo || accordAvant !== (maj.consentement_logo === true)
      ? ' · logo : ' + (logo.logoUrl ? 'ajouté' : logo.supprimerLogo ? 'retiré' : 'accord modifié') + ' (avant : ' + logoAvant + ', accord ' + accordAvant + ' -> ' + (maj.consentement_logo === true) + ')'
      : '')
    + (pushWix === null ? '' : ' (push Wix : ' + pushWix + ')')
    + (norm(org.nom) !== norm(nom) ? ' · renommé : ' + clean(org.nom, 200) + ' -> ' + nom : ''));
  return { ok: true, version: VERSION, pushWix };
});

// ─── jumelage manuel (page /adminjumelages) ──────────────────────────────
// Ticket « residents » : cibleId = « mode:identifiant » où mode vaut
//   organisme : résidents d'un organisme (depuis /adminorganisme), aucun porteur choisi d'avance
//   resident  : un seul résident (depuis l'onglet Résidents de /admin), porteur à choisir
//   porteur   : un seul porteur (depuis /adminprofil), tous les résidents non jumelés du site
// Règles (Bruno, 02/10, revues le 26/11) : jusqu'à PLAFOND_PORTEURS porteurs par résident (un porteur au plus une fois par résident) ;
// une ligne par jumelage en cours + une ligne « à jumeler » tant que le plafond n'est pas atteint ; « Jumeler » crée un jumelage `actif` ; « Annuler » met `annule`
// (ligne gardée, ne compte ni dans les places ni dans « jumelé ») ; places d'un porteur = nbResidentsMax - jumelages
// `propose`/`actif`. Toute la décision (qui peut être jumelé, quelles actions) est calculée ICI, jamais crue du navigateur.
// `infosimportantes` est visible de l'équipe admin, jamais envoyé à un porteur.

const parseCible = (c) => {
  const s = String(c || '');
  const i = s.indexOf(':');
  return i < 0 ? { mode: '', id: '' } : { mode: s.slice(0, i), id: s.slice(i + 1) };
};
const nomResident = (r) => `${r.prenom || ''} ${r.nom ? r.nom + '.' : ''}`.trim() || '(sans nom)';
/** 01/12 (Bruno) : ce que voit un PORTEUR = prénom + PREMIÈRE lettre du champ nom (63 résidents sur 201 y avaient un nom de famille complet). Les listes admin gardent le champ entier. */
const initialeResident = (r) => { const s = String((r && r.nom) || '').replace(/[.\s]/g, ''); return s ? s.charAt(0).toUpperCase() + '.' : ''; };
const nomResidentPorteur = (r) => `${(r && r.prenom) || ''} ${initialeResident(r)}`.trim() || '(sans nom)';

/**
 * Photographie du jumelage pour un ticket : porteurs proposés, porteur choisi, résidents listés avec l'action possible.
 * null si la cible du ticket n'existe plus.
 */
async function donneesJumelage(mode, cibleId, porteurDemande) {
  const [membres, residents, orgs, jums, envois] = await Promise.all([
    tout('Membres', 'capacites'), tout('Residents'), tout('Organisations'),
    wixData.query('Jumelages').hasSome('statut', ['propose', 'actif']).limit(LIMITE).find({ suppressAuth: true }).then((r) => r.items),
    envoisGmail(),
  ]);
  const org = new Map(orgs.map((o) => [o._id, o]));
  const emailMembre = new Map(membres.map((m) => [m._id, m.email || '']));   // 01/12 : rapprochement avec les mails envoyés
  const nomsMembres = new Map(membres.map((m) => [m._id, nomAffiche(m)]));   // porteurs complets ou qui n'écrivent plus inclus
  const encours = new Map();                       // porteur -> nombre de jumelages en cours
  const parResident = new Map();                   // résident -> [{ jumelageId, porteurId }] (26/11 : jusqu'à PLAFOND_PORTEURS)
  jums.forEach((j) => {
    const pid = idsOf(j.porteur)[0];
    const rid = idsOf(j.resident)[0];
    if (pid) encours.set(pid, (encours.get(pid) || 0) + 1);
    if (rid) { const l = parResident.get(rid) || []; l.push({ jumelageId: j._id, porteurId: pid || '', cree: j._createdDate ? new Date(j._createdDate) : null }); parResident.set(rid, l); }
  });

  // Porteurs = membres qui écrivent des cartes et ont indiqué combien
  const porteurs = new Map();
  membres.forEach((m) => {
    const max = Number(m.nbResidentsMax) || 0;
    if (!ecrit(m.capacites) || max < 1) return;
    const n = encours.get(m._id) || 0;
    porteurs.set(m._id, { id: m._id, nom: nomAffiche(m), localite: m.localite || '', max, encours: n, libres: Math.max(0, max - n) });
  });

  // Périmètre de résidents selon le mode du ticket
  let titre = '';
  let portee = [];
  let porteurFixe = null;
  if (mode === 'organisme') {
    const o = org.get(cibleId);
    if (!o) return null;
    titre = o.nom || '(sans nom)';
    portee = residents.filter((r) => r.actif !== false && idsOf(r.organisation_id).includes(cibleId));
  } else if (mode === 'resident') {
    const r = residents.find((x) => x._id === cibleId);
    if (!r) return null;
    titre = nomResident(r);
    portee = [r];
  } else if (mode === 'tous') {
    titre = 'Tous les résidents';
    portee = residents.filter((r) => r.actif !== false);
  } else if (mode === 'porteur') {
    porteurFixe = porteurs.get(cibleId) || null;
    if (!porteurFixe) return null;   // ne (ou plus) écrit des cartes
    titre = porteurFixe.nom;
    portee = residents.filter((r) => r.actif !== false);
  } else return null;

  // Liste déroulante : porteurs avec des places libres + ceux déjà jumelés à un résident du périmètre + celui choisi
  const dansPortee = new Set(portee.map((r) => r._id));
  const jumelesIci = new Set();
  parResident.forEach((l, rid) => { if (dansPortee.has(rid)) l.forEach((v) => { if (v.porteurId) jumelesIci.add(v.porteurId); }); });
  const proposes = porteurFixe
    ? [porteurFixe]
    : Array.from(porteurs.values()).filter((p) => p.libres > 0 || jumelesIci.has(p.id) || p.id === porteurDemande);
  proposes.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const choisi = porteurFixe || (porteurDemande && proposes.find((p) => p.id === porteurDemande)) || null;

  const locPorteur = choisi ? sansAccents(choisi.localite) : '';
  // Nom du porteur + (x/y) : x = jumelages en cours, y = nombre de cartes qu'il veut écrire (04/10) ; sans (x/y) s'il n'est plus porteur
  const nomPorteur = (pid) => { const p = porteurs.get(pid); return p ? p.nom + ' (' + p.encours + '/' + p.max + ')' : (nomsMembres.get(pid) || '…'); };
  const lignes = [];
  portee.forEach((r) => {
    // 26/11 : un résident peut avoir jusqu'à PLAFOND_PORTEURS porteurs. Il donne :
    //   - une ligne par jumelage en cours (« Annuler » ce jumelage précis, « Mail au porteur » de CE porteur) ; mode porteur : les siens seulement
    //   - une ligne « à jumeler » tant qu'il a moins de PLAFOND_PORTEURS porteurs, sauf si le porteur choisi est déjà l'un d'eux (pas de doublon)
    const js = (parResident.get(r._id) || []).slice()
      .sort((a, b) => String(nomsMembres.get(a.porteurId) || '').localeCompare(String(nomsMembres.get(b.porteurId) || ''), 'fr'));
    const n = js.length;
    const o = org.get(idsOf(r.organisation_id)[0]);
    const localiteOrg = (o && o.localite) || '';
    const adresse = (o && o.adresse) || localiteOrg;   // 12/10 : l'adresse de l'organisme, à défaut sa localité (organismes anciens)
    const base = {
      id: r._id,
      nom: nomResident(r),
      institution: (o && o.nom) || '',
      orgId: (o && o._id) || '',   // interne (jumelage en lot), retiré par publier()
      adresse: String(adresse).slice(0, 200),
      chambre: r.numero_chambre || '',
      infosimportantes: String(r.infosimportantes || '').slice(0, 300),
      interets: String(r.interets || '').slice(0, 300),
      nbPorteurs: n,
      // 12/10 : « proche » = la localité de l'organisme est celle du porteur, OU l'adresse de l'organisme contient la localité du porteur (mots entiers)
      proche: !!(locPorteur && (sansAccents(localiteOrg) === locPorteur || contientMots(adresse, locPorteur))),
    };
    js.forEach((j) => {
      if (mode === 'porteur' && (!choisi || j.porteurId !== choisi.id)) return;
      // E-mail au porteur depuis la LIGNE (04/10) : proposé seulement si le porteur de ce jumelage a rempli son quota
      const pj = porteurs.get(j.porteurId);
      lignes.push({ ...base, type: 'jumelage', porteur: 'Jumelé avec ' + nomPorteur(j.porteurId), action: 'annuler',
        emailPossible: !!(pj && pj.max >= 1 && pj.encours >= pj.max), jumelage: j.jumelageId, mailEnvoye: mailEnvoyeApres(envois, emailMembre.get(j.porteurId), j.cree) });
    });
    const dejaAvecChoisi = !!(choisi && js.some((j) => j.porteurId === choisi.id));
    if (r.actif !== false && n < PLAFOND_PORTEURS && !dejaAvecChoisi) {
      // le choix du porteur et ses places sont contrôlés au clic (messages explicites)
      lignes.push({ ...base, type: 'a-jumeler', action: 'jumeler', emailPossible: false, jumelage: '',
        porteur: n ? 'À compléter (' + n + '/' + PLAFOND_PORTEURS + ') : ' + js.map((j) => nomsMembres.get(j.porteurId) || '…').join(', ') : 'Sans porteur' });
    }
  });
  // Résidents de la localité du porteur choisi d'abord, puis ordre alphabétique ; pour un même résident : ses jumelages, puis la ligne « à jumeler »
  lignes.sort((a, b) => (b.proche - a.proche) || a.nom.localeCompare(b.nom, 'fr') || a.id.localeCompare(b.id)
    || (a.type === b.type ? 0 : (a.type === 'jumelage' ? -1 : 1)) || a.porteur.localeCompare(b.porteur, 'fr'));

  return {
    mode,
    titre,
    plafond: PLAFOND_PORTEURS,
    selection: choisi ? { id: choisi.id, nom: choisi.nom, localite: choisi.localite, max: choisi.max, encours: choisi.encours, libres: choisi.libres } : null,
    porteurFixe: !!porteurFixe,
    porteurs: proposes.map((p) => ({
      id: p.id,
      label: p.nom + (p.localite ? ' (' + p.localite + ')' : '') + ' - ' + p.libres + ' place' + (p.libres > 1 ? 's' : '') + ' libre' + (p.libres > 1 ? 's' : ''),
    })),
    lignes,
  };
}

/** Données de /adminjumelages. `porteur` = identifiant choisi dans la liste déroulante (sans valeur : aucun porteur choisi). */
export const adminJumelageDonnees = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('jumelage'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  // `tous` (bouton « Jumelage » de la navigation) : tous les résidents actifs du site, sans ticket
  const t = params.tous === true ? { _id: '', expire: '', cibleId: 'tous:' } : await ticketDe(admin, null, 'residents');
  if (!t || (params.tous !== true && t.entite !== 'residents')) return { ok: false, reason: 'pas-de-ticket' };
  const { mode, id } = parseCible(t.cibleId);
  const d = await donneesJumelage(mode, id, clean(params.porteur, 60));
  if (!d) return { ok: false, reason: 'introuvable' };
  await journaliser(admin, 'lire-jumelage:' + mode, id, '');
  return publier(d, t._id, t.expire);
});

/**
 * Réponse envoyée à la page : état complet, sans les champs internes (proximité, organisme). 26/11 : l'identifiant du jumelage d'une ligne
 * (`jumelage`) est envoyé, comme celui du résident (`id`) : il désigne le jumelage à annuler ; jamais dans l'URL, et recontrôlé au clic.
 */
const publier = (d, ticket, expire) => ({
  ok: true, version: VERSION, ticket, expire, ...d, lignes: d.lignes.map(({ proche, orgId, ...l }) => l),
});

/** Vérifie le ticket et recalcule l'état : l'action demandée doit être celle que le serveur proposerait lui-même. */
async function actionJumelage(admin, p, attendue) {
  const t = p.tous === true ? { cibleId: 'tous:' } : await ticketDe(admin, p.ticket, 'residents');
  if (!t || (p.tous !== true && t.entite !== 'residents')) return { ko: { ok: false, reason: 'ticket-invalide' } };
  const { mode, id } = parseCible(t.cibleId);
  const porteurId = clean(p.porteur, 60);
  const residentId = clean(p.resident, 60);
  const d = await donneesJumelage(mode, id, porteurId);
  if (!d) return { ko: { ok: false, reason: 'introuvable' } };
  // 26/11 : un résident peut avoir plusieurs lignes ; « Annuler » vise le jumelage envoyé (`jumelage`), ou le seul jumelage du résident
  const jumelageId = clean(p.jumelage, 60);
  const candidates = d.lignes.filter((l) => l.id === residentId && l.action === attendue);
  const ligne = attendue === 'annuler'
    ? (jumelageId ? candidates.find((l) => l.jumelage === jumelageId) : (candidates.length === 1 ? candidates[0] : null))
    : candidates[0];
  if (!ligne) return { ko: { ok: false, reason: 'non-autorise' } };   // hors périmètre, déjà jumelé à ce porteur, plafond atteint, inactif...
  if (attendue === 'jumeler') {
    if (!d.selection || d.selection.id !== porteurId) return { ko: { ok: false, reason: 'pas-de-porteur' } };
    if (d.selection.libres < 1) return { ko: { ok: false, reason: 'complet' } };
  }
  return { d, ligne, mode, cibleId: id, porteurId, residentId, ticketId: t._id || '', expire: t.expire || '' };
}

export const adminJumeler = webMethod(Permissions.SiteMember, async (p = {}) => {
  let admin;
  try { admin = await exigerAdmin('jumeler'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const r = await actionJumelage(admin, p, 'jumeler');
  if (r.ko) return r.ko;
  await wixData.insert('Jumelages', {
    title: `${r.ligne.nom} ↔ ${r.d.selection.nom}`,
    porteur: r.porteurId,
    resident: r.residentId,
    statut: 'actif',
    dateDebut: new Date(),
    campagne: CAMPAGNE,
  }, { suppressAuth: true });
  // Journal et nouvel état en parallèle, renvoyés dans la même réponse (un seul aller-retour : la page n'a pas à relire)
  const [, fresh] = await Promise.all([
    journaliser(admin, 'jumeler', r.residentId, 'porteur ' + r.porteurId + ' · statut actif · campagne ' + CAMPAGNE + ' · mode ' + r.mode),
    donneesJumelage(r.mode, r.cibleId, r.porteurId),
  ]);
  return { ok: true, version: VERSION, donnees: fresh ? publier(fresh, r.ticketId, r.expire) : null };
});

export const adminAnnulerJumelage = webMethod(Permissions.SiteMember, async (p = {}) => {
  let admin;
  try { admin = await exigerAdmin('annuler-jumelage'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const r = await actionJumelage(admin, p, 'annuler');
  if (r.ko) return r.ko;
  let j = null;
  try { j = await wixData.get('Jumelages', r.ligne.jumelage, { suppressAuth: true }); } catch (e) { j = null; }
  if (!j) { console.warn('[LPC][Admin] annuler : jumelage introuvable', r.ligne.jumelage); return { ok: false, reason: 'introuvable' }; }
  try {
    await wixData.update('Jumelages', { ...j, statut: 'annule', dateFin: new Date() }, { suppressAuth: true });
  } catch (e) {
    console.warn('[LPC][Admin] annuler : écriture KO', e && (e.message || e));
    return { ok: false, reason: 'ecriture' };
  }
  const [, fresh] = await Promise.all([
    journaliser(admin, 'annuler-jumelage', r.residentId, 'porteur ' + (idsOf(j.porteur)[0] || '') + ' · statut annule · mode ' + r.mode),
    donneesJumelage(r.mode, r.cibleId, r.porteurId),
  ]);
  return { ok: true, version: VERSION, donnees: fresh ? publier(fresh, r.ticketId, r.expire) : null };
});

// ─── jumelage EN LOT (26/11) ─────────────────────────────────────────────
// Le porteur choisi reçoit en un clic autant de résidents que de places libres. Périmètre : les lignes « à jumeler » du ticket ; si la page
// envoie `residents` (identifiants des lignes visibles après son filtre), seulement celles-là. Priorité (recalculée ici, rien n'est cru de
// la page) : les résidents qui ont le MOINS de porteurs d'abord (chaque résident doit recevoir au moins une carte) ; à égalité, l'institution
// proche du porteur, puis celle qui a le plus de résidents à ce niveau (les résidents d'un porteur restent groupés), puis l'ordre alphabétique.
function choisirLot(candidats, places) {
  const groupes = new Map();   // organisme -> { nom, proche, parNiveau: Map(nombre de porteurs -> nombre de résidents) }
  candidats.forEach((l) => {
    const k = l.orgId || l.institution || '?';
    const g = groupes.get(k) || { nom: l.institution || '', proche: false, parNiveau: new Map() };
    if (l.proche) g.proche = true;
    g.parNiveau.set(l.nbPorteurs, (g.parNiveau.get(l.nbPorteurs) || 0) + 1);
    groupes.set(k, g);
  });
  const cle = (l) => l.orgId || l.institution || '?';
  return candidats.slice().sort((a, b) => {
    if (a.nbPorteurs !== b.nbPorteurs) return a.nbPorteurs - b.nbPorteurs;
    const ga = groupes.get(cle(a));
    const gb = groupes.get(cle(b));
    if (ga !== gb) {
      return (gb.proche - ga.proche) || ((gb.parNiveau.get(b.nbPorteurs) || 0) - (ga.parNiveau.get(a.nbPorteurs) || 0))
        || ga.nom.localeCompare(gb.nom, 'fr') || cle(a).localeCompare(cle(b));
    }
    return a.nom.localeCompare(b.nom, 'fr');
  }).slice(0, Math.max(0, places));
}

export const adminJumelerLot = webMethod(Permissions.SiteMember, async (p = {}) => {
  let admin;
  try { admin = await exigerAdmin('jumeler-lot'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = p.tous === true ? { _id: '', expire: '', cibleId: 'tous:' } : await ticketDe(admin, p.ticket, 'residents');
  if (!t || (p.tous !== true && t.entite !== 'residents')) return { ok: false, reason: 'ticket-invalide' };
  const { mode, id } = parseCible(t.cibleId);
  const porteurId = clean(p.porteur, 60);
  const d = await donneesJumelage(mode, id, porteurId);
  if (!d) return { ok: false, reason: 'introuvable' };
  if (!d.selection || d.selection.id !== porteurId) return { ok: false, reason: 'pas-de-porteur' };
  if (d.selection.libres < 1) return { ok: false, reason: 'complet' };
  const demandes = Array.isArray(p.residents) ? new Set(p.residents.slice(0, LIMITE).map((x) => clean(x, 60)).filter(Boolean)) : null;
  const choix = choisirLot(d.lignes.filter((l) => l.action === 'jumeler' && (!demandes || demandes.has(l.id))), d.selection.libres);
  if (!choix.length) return { ok: false, reason: 'aucun-resident' };
  const maintenant = new Date();
  let nb = choix.length;
  try {
    const res = await wixData.bulkInsert('Jumelages', choix.map((l) => ({
      title: `${l.nom} ↔ ${d.selection.nom}`, porteur: porteurId, resident: l.id, statut: 'actif', dateDebut: maintenant, campagne: CAMPAGNE,
    })), { suppressAuth: true });
    if (res && typeof res.inserted === 'number') nb = res.inserted;
    if (res && res.errors && res.errors.length) console.warn('[LPC][Admin] jumelage en lot : ' + res.errors.length + ' écriture(s) refusée(s)');
  } catch (e) {
    console.warn('[LPC][Admin] jumelage en lot : écriture KO', e && (e.message || e));
    return { ok: false, reason: 'ecriture' };
  }
  const [, fresh] = await Promise.all([
    journaliser(admin, 'jumeler-lot', porteurId, nb + ' jumelage(s) · statut actif · campagne ' + CAMPAGNE + ' · mode ' + mode
      + ' · résidents ' + choix.slice(0, 40).map((l) => l.id).join(',')),
    donneesJumelage(mode, id, porteurId),
  ]);
  return { ok: true, version: VERSION, nb, donnees: fresh ? publier(fresh, t._id || '', t.expire || '') : null };
});

// ─── e-mail de jumelage envoyé au porteur (03/10) ────────────────────────
// Le serveur compose l'e-mail ; la page l'ouvre dans la messagerie de l'administrateur (lien mailto) : RIEN n'est envoyé par le
// site (envoi à des tiers payant, décision du 22/09) et l'administrateur relit avant d'envoyer.
// Disponible seulement quand le QUOTA du porteur est REMPLI (jumelages proposés ou actifs >= nbResidentsMax), recontrôlé ici.
// Contenu : pour chaque résident jumelé, prénom + initiale, établissement (+ adresse, à défaut localité), centres d'intérêt. JAMAIS les données de santé
// ni infosimportantes : un porteur ne le reçoit pas. Le numéro de chambre est repris depuis le 12/10 (demande de Bruno).
// Texte destiné à un tiers : pas de tiret cadratin, pas de point final sur les puces (règles de rédaction externe).
// TEXTE DE BRUNO (modèle du 01/11, remplace celui du 04/10), tutoiement, variantes SINGULIER / PLURIEL selon le nombre de résidents jumelés, signature collective ; l'adresse de dépôt de Diegem vient du gestionnaire de secrets (jamais dans le code).
// Règles de rédaction externe : pas de tiret cadratin, pas de point final sur les puces.
// 01/11 : texte remplacé par le modèle de Bruno (les puces REPERES_EMAIL ont disparu). Date limite à compléter ici quand elle est connue (sinon l'administrateur la complète dans Gmail).
const DATE_LIMITE_RECEPTION = '11 décembre 2026';   // 02/12 (Bruno) ; À CHANGER à chaque édition
// Siège de l'ASBL : adresse PUBLIQUE (BCE, mentions légales), donc écrite ici. Le dépôt de Diegem (nom et adresse d'une personne) reste dans le secret LPC_ADRESSE_DEPOT.
const ADRESSE_SIEGE_ASBL = ['Les Porteurs de chaleur ASBL', 'Avenue Winston Churchill 165, boîte 14', '1180 Uccle'];
const SECRET_ADRESSE_DEPOT = 'LPC_ADRESSE_DEPOT';   // nom du secret (Wix > Outils de développement > Gestionnaire de secrets)
const ADRESSE_A_COMPLETER = '[adresse de dépôt à compléter]';
async function adresseDepot() {
  try { const a = await getSecret(SECRET_ADRESSE_DEPOT); return a ? String(a).trim() : ADRESSE_A_COMPLETER; }
  catch (e) { return ADRESSE_A_COMPLETER; }
}
const OBJET_EMAIL = (campagne, n) => 'Les Porteurs de Chaleur : ' + (n > 1 ? 'tes résidents' : 'ton résident') + (campagne ? ' pour ' + campagne : '');

export const adminEmailPorteur = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('email-porteur'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  let porteurId = clean(params.porteur, 60);
  const residentId = clean(params.resident, 60);
  const jumelageId = clean(params.jumelage, 60);
  if (jumelageId) {   // 26/11 : depuis une ligne de /adminjumelages, le porteur est celui du jumelage EN COURS de cette ligne
    let j = null;
    try { j = await wixData.get('Jumelages', jumelageId, { suppressAuth: true }); } catch (e) { j = null; }
    porteurId = j && ['propose', 'actif'].includes(j.statut) ? (idsOf(j.porteur)[0] || '') : '';
    if (!porteurId) return { ok: false, reason: 'pas-de-jumelage' };
  } else if (residentId) {   // ancienne voie (04/10) : seulement si le résident n'a qu'un porteur
    let pids = [];
    try {
      const js = (await wixData.query('Jumelages').eq('resident', residentId).hasSome('statut', ['propose', 'actif']).limit(PLAFOND_PORTEURS + 5).find({ suppressAuth: true })).items;
      pids = [...new Set(js.map((j) => idsOf(j.porteur)[0]).filter(Boolean))];
    } catch (e) { pids = []; }
    if (!pids.length) return { ok: false, reason: 'pas-de-jumelage' };
    if (pids.length > 1) return { ok: false, reason: 'plusieurs-porteurs' };
    porteurId = pids[0];
  }
  return composerEmailPorteur(admin, porteurId);
});

/** Depuis /adminprofil (04/10) : le porteur est celui du ticket « membres » en cours, jamais fourni par la page. */
export const adminEmailPorteurCourant = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('email-porteur'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, params.ticket, 'membres');
  if (!t || t.entite !== 'membres') return { ok: false, reason: 'ticket-invalide' };
  return composerEmailPorteur(admin, t.cibleId);
});

async function composerEmailPorteur(admin, porteurId) {
  if (!porteurId) return { ok: false, reason: 'pas-de-porteur' };

  let m = null;
  try { m = (await wixData.query('Membres').eq('_id', porteurId).include('capacites').limit(1).find({ suppressAuth: true })).items[0] || null; } catch (e) { m = null; }
  if (!m) return { ok: false, reason: 'introuvable' };
  const max = Number(m.nbResidentsMax) || 0;
  if (!ecrit(m.capacites) || max < 1) return { ok: false, reason: 'pas-porteur' };
  if (!m.email) return { ok: false, reason: 'pas-d-email' };

  const jums = (await wixData.query('Jumelages').eq('porteur', porteurId).hasSome('statut', ['propose', 'actif'])
    .limit(LIMITE).find({ suppressAuth: true })).items;
  if (jums.length < max) return { ok: false, reason: 'quota-non-rempli', encours: jums.length, max };

  const resIds = [...new Set(jums.flatMap((j) => idsOf(j.resident)))];
  const residents = resIds.length ? (await wixData.query('Residents').hasSome('_id', resIds).limit(LIMITE).find({ suppressAuth: true })).items : [];
  const orgIds = [...new Set(residents.flatMap((r) => idsOf(r.organisation_id)))];
  const orgs = orgIds.length ? (await wixData.query('Organisations').hasSome('_id', orgIds).limit(LIMITE).find({ suppressAuth: true })).items : [];
  const orgPar = new Map(orgs.map((o) => [o._id, o]));
  const liste = residents.slice().sort((a, b) => nomResident(a).localeCompare(nomResident(b), 'fr'));

  const campagnes = [...new Set(jums.map((j) => clean(j.campagne, 80)).filter(Boolean))];
  const campagne = campagnes.length === 1 ? campagnes[0] : '';
  const prenom = clean(m.prenom, 80);

  const n = liste.length;
  const plur = n > 1;
  const lignes = [];
  const p = (...t) => t.forEach((x) => lignes.push(x));
  const v = (un, plusieurs) => (plur ? plusieurs : un);   // variante singulier / pluriel
  p(prenom ? 'Bonjour ' + prenom + ',' : 'Bonjour,', '');
  p('Merci pour ton engagement auprès des Porteurs de chaleur !', '');
  p('Nous avons le plaisir de te communiquer ' + v('ton jumelage', 'tes jumelages') + ' pour les fêtes de fin d\'année.', '');
  p('Voici ' + v('la personne à qui', 'les personnes à qui') + ' tu vas écrire :');
  liste.forEach((r, i) => {
    const o = orgPar.get(idsOf(r.organisation_id)[0]);
    const nom = o ? clean(o.nom, 120) : '';
    // Adresse de l'organisme ; à défaut, sa localité (ancien champ), pour ne pas laisser le porteur sans repère
    const adr = o ? (clean(o.adresse, 200) || clean(o.localite, 80)) : '';
    const interets = clean(String(r.interets || '').replace(/\s+/g, ' '), 400);
    p('', (i + 1) + '. ' + nomResidentPorteur(r));   // 01/12 : initiale seule dans le mail au porteur
    if (nom) p('   Établissement : ' + nom);
    if (adr) p('   Adresse : ' + adr);
    const chambre = clean(r.numero_chambre, 5);
    if (chambre) p('   Chambre : ' + chambre);
    p('   Centre d\'intérêt : ' + (interets || 'non renseigné'));
  });
  p('', v('Une carte est prévue pour cette personne.', 'Une carte est prévue pour chaque personne.'), '');
  p('Quelques mots sur l\'esprit de nos cartes : chacun est libre de trouver ses mots et sa manière d\'écrire, à la main ou à l\'ordinateur. Les quelques informations partagées sur '
    + v('ton destinataire sont', 'tes destinataires sont') + ' simplement là pour donner une touche plus personnelle à cette attention, si tu souhaites t\'en inspirer.', '');
  p('Ce qui nous tient à cœur, c\'est que derrière chaque carte, il y ait une personne qui s\'adresse à une autre avec simplicité et authenticité.', '');
  p(v('Comment faire parvenir ta carte ?', 'Comment faire parvenir tes cartes ?'));
  p('Plusieurs possibilités s\'offrent à toi :', '');
  p(v('1. La déposer ou l\'envoyer dans la boîte aux lettres à Diegem', '1. Les déposer ou les envoyer dans la boîte aux lettres à Diegem'));
  (await adresseDepot()).split(/\r?\n/).map((x) => x.trim()).filter(Boolean).forEach((x) => p('   ' + x));
  p('', v('2. La déposer ou l\'envoyer au siège de notre ASBL à Uccle', '2. Les déposer ou les envoyer au siège de notre ASBL à Uccle'));
  ADRESSE_SIEGE_ASBL.forEach((x) => p('   ' + x));
  p('', v('3. L\'envoyer directement à l\'institution concernée', '3. Les envoyer directement aux institutions concernées'));
  p('   ' + v('Son adresse figure dans les informations de jumelage ci-dessus.', 'Leurs adresses figurent dans les informations de jumelage ci-dessus.'));
  p('', v('4. La déposer directement à l\'accueil de l\'institution', '4. Les déposer directement à l\'accueil des institutions'));
  p('   ' + v('Si elle se trouve près de chez toi, tu peux également y déposer ta carte.', 'Si l\'une d\'elles se trouve près de chez toi, tu peux également y déposer ta carte.'), '');
  p(v('Important : la carte doit être placée dans une enveloppe sur laquelle figurent clairement :', 'Important : une enveloppe par résident. Chaque carte doit être placée dans une enveloppe individuelle sur laquelle figurent clairement :'));
  p('- le prénom du résident et son numéro de chambre, lorsqu\'il est communiqué',
    '- le nom de l\'établissement auquel la carte est destinée',
    '- la mention : « Les Porteurs de chaleur - à conserver pour la rencontre »', '');
  if (plur) p('Si tu écris à plusieurs personnes, même dans des institutions différentes, tu peux tout à fait regrouper les enveloppes individuelles dans une seule grande enveloppe à envoyer ou déposer à Diegem ou à Uccle.', '');
  p('L\'essentiel est que nous puissions identifier sans ambiguïté le destinataire et l\'établissement de ' + v('la carte', 'chaque carte') + '.', '');
  p('Date limite de réception : ' + DATE_LIMITE_RECEPTION, '');
  p('Pourquoi cette mention est-elle importante ?');
  p(v('Parce que la carte ne doit pas être distribuée dès sa réception.', 'Parce que les cartes ne doivent pas être distribuées dès leur réception.'));
  p('Notre ASBL organise les rencontres en concertation avec les institutions partenaires dans le respect des souhaits des résidents et de l\'organisation des équipes.');
  p(v('La carte est donc conservée jusqu\'au jour convenu pour sa remise et sa lecture.', 'Les cartes sont donc conservées jusqu\'au jour convenu pour leur remise et leur lecture.'));
  p('Si tu déposes directement une carte dans une institution, merci de bien préciser à l\'accueil qu\'elle doit être conservée pour cette rencontre.', '');
  p('Les visites sont coordonnées exclusivement par notre ASBL. Il n\'est donc pas nécessaire de contacter l\'établissement pour organiser une rencontre individuelle.', '');
  p('Pour terminer : peux-tu nous confirmer par retour de courriel que tu as bien reçu ' + v('ton jumelage et que tu pourras rédiger la carte prévue', 'tes jumelages et que tu pourras rédiger les cartes prévues')
    + ' ? Lorsque tu ' + v('l\'auras envoyée ou déposée, un petit message nous indiquant où elle a été remise', 'les auras envoyées ou déposées, un petit message nous indiquant où elles ont été remises')
    + ' nous aidera également à en assurer le suivi.', '');
  p('Si un imprévu t\'empêche de participer, merci de nous prévenir afin que nous puissions nous organiser.', '');
  p('Les informations concernant ' + v('le résident', 'les résidents') + ' sont confidentielles. Merci de ne pas les partager ni les publier.', '');
  p('Et si tu as la moindre question, n\'hésite surtout pas à nous écrire à lesporteursdechaleur@gmail.com. Nous te répondrons avec plaisir.', '');
  p('Merci encore pour le temps et l\'attention que tu offres à des personnes que tu ne connais pas encore.');
  p('La carte n\'est qu\'un prétexte. Ce qui compte, c\'est la rencontre.', '');
  p('Chaleureusement,', 'L\'équipe des Porteurs de chaleur', 'lesporteursdechaleur@gmail.com', 'www.lesporteursdechaleur.com');

  const sansAccord = liste.filter((r) => r.consentement_rgpd !== true).length;
  await journaliser(admin, 'email-porteur', porteurId, liste.length + ' résident(s) · accord RGPD manquant : ' + sansAccord + ' · brouillon seulement, rien envoyé');
  return {
    ok: true, version: VERSION,
    a: m.email,
    objet: OBJET_EMAIL(campagne, liste.length),
    corps: lignes.join('\n'),
    nb: liste.length,
    sansAccord,
  };
}

// ─── relance d'une inscription incomplète (28/10) ────────────────────────
// Vouvoiement, ton chaleureux (Bruno, 28/10). Texte destiné à un tiers : pas de tiret cadratin. Salutation « Cher Prénom, » ; sans prénom connu (cas courant : un compte créé par e-mail et mot de passe n'a pas de nom),
// « Cher adresse@e-mail, » : Bruno lit le prénom dans l'adresse et corrige le brouillon avant l'envoi (décision du 28/10).
// Signature (Bruno, 28/10 : « <nom de la signataire> pour Les Porteurs de Chaleur ») lue dans le secret Wix LPC_SIGNATURE_RELANCE : le nom de la fondatrice ne doit pas figurer dans le code (décision du 13/10, copie publique).
const SECRET_SIGNATURE_RELANCE = 'LPC_SIGNATURE_RELANCE';
const SIGNATURE_PAR_DEFAUT = 'Les Porteurs de Chaleur';
async function signatureRelance() {
  try { const s = await getSecret(SECRET_SIGNATURE_RELANCE); return s ? String(s).trim() : SIGNATURE_PAR_DEFAUT; }
  catch (e) { return SIGNATURE_PAR_DEFAUT; }
}
/** Étapes qui restent à faire selon le motif (Bruno, 28/10 : le texte du courrier s'adapte au motif de la relance). */
function etapesRelance(m, statuts) {
  const d = diagIncomplet(m, statuts);
  if (d.sansFiche) return [{ etape: 'créer votre profil', utilite: 'Cela nous permet de savoir comment vous souhaitez participer.' }];
  if (d.sansStatut) return [{ etape: 'choisir comment vous souhaitez participer', utilite: 'Elle nous permet de savoir ce que vous aimeriez faire.' }];
  const e = [];
  if (d.sansCap && d.sansDispo) e.push({ etape: 'indiquer ce que vous aimeriez faire et vos disponibilités', utilite: 'Elle nous permet de savoir comment vous souhaitez participer et quand vous êtes disponible.' });
  else if (d.sansCap) e.push({ etape: 'indiquer ce que vous aimeriez faire', utilite: 'Elle nous permet de savoir comment vous souhaitez participer.' });
  else if (d.sansDispo) e.push({ etape: 'indiquer vos disponibilités', utilite: 'Elle nous permet de savoir quand vous pouvez participer.' });
  if (d.sansOrg) e.push({ etape: 'présenter votre établissement', utilite: 'Elle nous permet de connaître votre établissement.' });
  return e;
}
function composerRelance(m, statuts, n, signature = SIGNATURE_PAR_DEFAUT) {
  const prenom = clean(m.prenom, 80);
  const d = diagIncomplet(m, statuts);
  const etapes = etapesRelance(m, statuts);
  const seule = etapes.length <= 1;
  const etape = etapes.map((x) => x.etape).join(' et ') || 'compléter votre profil';
  const utilite = etapes.length === 1 ? etapes[0].utilite : 'Ces informations nous permettent de mieux vous connaître.';
  const lien = SITE_PUBLIC + (d.sansOrg && seule ? PAGE_RELANCE_ACCUEIL : PAGE_RELANCE_PROFIL);
  const l = ['Cher ' + (prenom || m.email) + ',', ''];
  if (n === 1) {
    l.push('Merci d\'avoir créé un compte sur Les Porteurs de Chaleur avec votre adresse e-mail. Nous savons que s\'inscrire en ligne demande du temps et de la patience, et nous sommes très sensibles à l\'effort que vous avez déjà fait.');
    l.push('');
    l.push((seule ? 'Il reste une étape : ' : 'Il reste deux étapes : ') + etape + '. ' + utilite + (seule ? ' Vous pouvez la faire' : ' Vous pouvez les faire') + ' en vous connectant avec votre e-mail et votre mot de passe à l\'adresse suivante :');
    l.push(lien);
    if (d.sansFiche) { l.push(''); l.push('Si vous n\'arrivez pas à vous connecter, choisissez « Mot de passe oublié » sur la page de connexion : un message vous permettra de définir votre mot de passe.'); }
    l.push('');
    l.push('Si quelque chose a rendu l\'inscription difficile, nous aimerions le savoir. Nous sommes à votre écoute pour vous aider à la terminer, et votre témoignage nous permettrait de simplifier le parcours pour les prochaines personnes. Répondez simplement à ce message, ou proposez-nous un moment pour échanger de vive voix.');
  } else {
    l.push('Nous revenons vers vous une dernière fois au sujet du compte créé sur Les Porteurs de Chaleur avec votre adresse e-mail. Si le moment ne s\'y prête pas, aucun souci : nous ne vous écrirons plus à ce sujet.');
    l.push('');
    l.push('Si vous le souhaitez, nous pouvons vous aider à ' + etape + ', par échange de messages ou de vive voix. Votre avis sur ce qui a compliqué l\'inscription nous serait aussi très précieux : il nous aide à simplifier le parcours pour celles et ceux qui viendront après vous.');
    l.push('');
    l.push('Pour reprendre l\'inscription vous-même :');
    l.push(lien);
    if (d.sansFiche) { l.push(''); l.push('Si vous n\'arrivez pas à vous connecter, choisissez « Mot de passe oublié » sur la page de connexion : un message vous permettra de définir votre mot de passe.'); }
  }
  l.push('');
  l.push('Bien chaleureusement,');
  l.push(signature);
  return {
    objet: n === 1 ? 'Votre inscription aux Porteurs de Chaleur' : 'Votre inscription aux Porteurs de Chaleur : nous restons à votre écoute',
    corps: l.join('\n'),
  };
}

/**
 * Clic sur #Relance (liste Membres de /admin) : recontrôle que la personne est à relancer, ENREGISTRE la relance (brouillon ouvert, le site n'envoie rien),
 * puis renvoie le brouillon. Le compteur est incrémenté ici : une relance abandonnée dans Gmail compte quand même (corrigeable dans le CMS).
 */
export const adminRelance = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('relance'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const id = clean(params.membre, 80);
  if (!id) return { ok: false, reason: 'introuvable' };
  const sansFiche = id.startsWith('wix:');   // 28/10 (Bruno) : compte Wix sans fiche Membres, état de relance dans Relances_Comptes
  const wixId = sansFiche ? id.slice(4) : '';
  let m = null;
  if (sansFiche) {
    let w = null;
    try { w = await getMemberWix(wixId, { fieldsets: ['FULL'] }); } catch (e) { w = null; }
    if (!w || !w._id) return { ok: false, reason: 'introuvable' };
    try {
      const email = String(w.loginEmail || '').toLowerCase();
      const deja = (email && (await wixData.query('Membres').eq('email', email).limit(1).find({ suppressAuth: true })).items[0])
        || (await wixData.query('Membres').eq('wixMemberId', w._id).limit(1).find({ suppressAuth: true })).items[0];
      if (deja) return { ok: false, reason: 'fiche-existe' };
    } catch (e) { return { ok: false, reason: 'introuvable' }; }
    let rel = null;
    try { rel = await wixData.get(COL_RELANCES, wixId, { suppressAuth: true }); } catch (e) { rel = null; }
    m = pseudoCompte(w, rel);
  } else {
    try { m = (await wixData.query('Membres').eq('_id', id).include('type', 'capacites', 'disponibilites').limit(1).find({ suppressAuth: true })).items[0] || null; } catch (e) { m = null; }
  }
  if (!m) return { ok: false, reason: 'introuvable' };
  if (!m.email) return { ok: false, reason: 'pas-d-email' };
  const statuts = sansFiche ? [] : asArr(m.type).map((s) => s && s.statut).filter(Boolean);
  const etat = relanceEtat(m, statuts);
  if (!etat.incomplet) return { ok: false, reason: 'profil-complet' };
  if (params.rouvrir === true) {   // 28/10 (Bruno) : rouvre le brouillon de la dernière relance, SANS la recompter
    if (etat.nb < 1) return { ok: false, reason: 'pas-de-relance' };
    const rouvert = composerRelance(m, statuts, etat.nb, await signatureRelance());
    await journaliser(admin, 'relance-rouvrir', id, 'brouillon de la relance n°' + etat.nb + ' rouvert · rien envoyé');
    return { ok: true, version: VERSION, a: m.email, objet: rouvert.objet, corps: rouvert.corps, n: etat.nb, rouvert: true };
  }
  if (m.relance_stop === true || etat.nb >= RELANCE_MAX) return { ok: false, reason: 'relances-terminees' };
  if (!etat.due) return { ok: false, reason: 'trop-tot' };

  const n = etat.nb + 1;
  const msg = composerRelance(m, statuts, n, await signatureRelance());
  const quand = new Date();
  try {
    if (sansFiche) {
      const rec = { _id: wixId, compte: wixId, relance_nb: n, relance_date: quand, relance_stop: n >= RELANCE_MAX };
      if (m._relEnreg) await wixData.update(COL_RELANCES, rec, { suppressAuth: true });
      else await wixData.insert(COL_RELANCES, rec, { suppressAuth: true });
    } else {
      const p = { ...m, relance_nb: n, relance_date: quand, relance_stop: n >= RELANCE_MAX };
      delete p.type; delete p.capacites; delete p.disponibilites;   // références intactes
      await wixData.update('Membres', p, { suppressAuth: true });
    }
  } catch (e) {
    console.warn('[LPC][Admin] relance : enregistrement KO (champs relance_nb / relance_date / relance_stop, collection ' + COL_RELANCES + ' créés ?) :', e && (e.message || e));
    return { ok: false, reason: 'enregistrement-ko' };
  }
  console.log('[LPC][Admin] relance composée', { n, sansFiche, objet: msg.objet.length, corps: msg.corps.length });
  await journaliser(admin, 'relance', id, 'relance n°' + n + (sansFiche ? ' (compte sans fiche)' : '') + ' · brouillon seulement, rien envoyé');
  return { ok: true, version: VERSION, a: m.email, objet: msg.objet, corps: msg.corps, n, texte: 'Relance n°' + n + ' · ' + dateHeure(quand) };
});

/**
 * Depuis /adminorganisme (origine « organisme », ticket « organismes ») ou /adminprofil (origine « porteur », ticket
 * « membres ») : crée le ticket « residents » SANS toucher aux autres. La cible est lue sur le ticket, jamais fournie.
 */
export const adminOuvrirResidents = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-residents'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const origine = params.origine === 'organisme' ? 'organisme' : params.origine === 'porteur' ? 'porteur' : '';
  if (!origine) return { ok: false, reason: 'origine-inconnue' };
  const entite = origine === 'organisme' ? 'organismes' : 'membres';
  const t = await ticketDe(admin, params.ticket, entite);
  if (!t || t.entite !== entite) return { ok: false, reason: 'ticket-invalide' };

  if (origine === 'porteur') {   // seul un PORTEUR (écrit des cartes, nombre indiqué) a des jumelages depuis sa fiche ; un accueillant passe par /adminorganisme
    let m = null;
    try { m = (await wixData.query('Membres').eq('_id', t.cibleId).include('capacites').limit(1).find({ suppressAuth: true })).items[0] || null; } catch (e) { m = null; }
    if (!m) return { ok: false, reason: 'introuvable' };
    if (!ecrit(m.capacites) || !(Number(m.nbResidentsMax) >= 1)) return { ok: false, reason: 'pas-porteur' };
  }
  try { await creerTicket(admin, 'residents', origine + ':' + t.cibleId); }
  catch (e) {
    console.warn('[LPC][Admin] ticket KO', e && e.message);
    return { ok: false, reason: 'tickets-indisponibles' };
  }
  await journaliser(admin, 'ouvrir:residents', t.cibleId, 'depuis ' + origine);
  return { ok: true };
});

// ─── gestion des résidents d'un organisme (page /adminresidents) ─────────
// Modèle : page « Mes résidents » (residents.web.js), version admin. Ticket « gestion-residents » (cibleId = identifiant de
// l'organisme, jamais dans l'URL). Règles :
//   - ajout et modification de TOUS les champs saisis par l'institution (prénom, initiale, chambre, intérêts, infos importantes)
//   - « supprimer » = DÉSACTIVER (`actif = false`, les Jumelages référencent le résident) ; IMPOSSIBLE pour un résident jumelé
//     (jumelage en cours, proposé ou actif) : refusé ici, le bouton est aussi masqué par la page
//   - l'accord RGPD (`consentement_rgpd`) n'est pas un acte de l'admin : conservé sur un résident modifié ; un résident créé reçoit la
//     valeur déjà donnée pour cet organisme (vrai si un de ses résidents la porte), sinon faux
//   - infosimportantes (peut contenir des données de santé) : visible de l'équipe admin, jamais envoyé à un porteur
const ENTITE_RES = 'gestion-residents';
const MAX_RESIDENTS = 200;
const initiale = (s) => clean(String(s || '').replace(/[.]/g, ''), 2).toUpperCase();

async function residentsDeOrg(orgId) {
  return (await wixData.query('Residents').eq('organisation_id', orgId).limit(MAX_RESIDENTS).find({ suppressAuth: true })).items;
}

/** Ticket « gestion-residents » de l'admin + organisme visé, ou { ko }. */
async function contexteResidents(admin, ticketId) {
  const t = await ticketDe(admin, ticketId || null, ENTITE_RES);
  if (!t || t.entite !== ENTITE_RES) return { ko: { ok: false, reason: ticketId ? 'ticket-invalide' : 'pas-de-ticket' } };
  let org = null;
  try { org = await wixData.get('Organisations', t.cibleId, { suppressAuth: true }); } catch (e) { org = null; }
  if (!org) return { ko: { ok: false, reason: 'introuvable' } };
  return { t, org };
}

export const adminResidentsCourants = webMethod(Permissions.SiteMember, async () => {
  let admin;
  try { admin = await exigerAdmin('residents'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const c = await contexteResidents(admin, null);
  if (c.ko) return c.ko;
  const [rs, j] = await Promise.all([residentsDeOrg(c.org._id), jumelagesEnCours()]);
  await journaliser(admin, 'lire-fiche:residents', c.org._id, '');
  const actifs = rs.filter((r) => r.actif !== false).sort((a, b) => String(a.prenom || '').localeCompare(String(b.prenom || ''), 'fr'));
  // Nom COMPLET du porteur de chaque résident jumelé (06/10 : l'équipe admin voit « Prénom Nom », l'institution seulement « Prénom I. »)
  const porteurIds = [...new Set(actifs.flatMap((r) => j.porteursDe.get(r._id) || []))];
  const noms = new Map();
  if (porteurIds.length) {
    try {
      (await wixData.query('Membres').hasSome('_id', porteurIds).limit(LIMITE).find({ suppressAuth: true })).items.forEach((m) => {
        noms.set(m._id, (clean(m.prenom, 80) + ' ' + clean(m.nom, 80)).trim() || 'Un porteur');
      });
    } catch (e) { /* « Un porteur » à défaut */ }
  }
  return {
    ok: true,
    version: VERSION,
    ticket: c.t._id,
    expire: c.t.expire,
    organisation: { nom: c.org.nom || '(sans nom)' },
    inactifs: rs.length - actifs.length,
    residents: actifs.map((r) => ({
      _id: r._id,
      prenom: r.prenom || '',
      initiale: r.nom || '',
      chambre: r.numero_chambre || '',
      interets: r.interets || '',
      infos: r.infosimportantes || '',
      actif: true,
      jumele: (j.parResident.get(r._id) || 0) > 0,
      // 26/11 : noms de tous les porteurs du résident, séparés par une virgule (« Jumelé à Anne Dupont, Luc Martin »)
      porteur: (j.porteursDe.get(r._id) || []).map((id) => noms.get(id)).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr')).join(', ')
        || ((j.parResident.get(r._id) || 0) > 0 ? 'Un porteur' : ''),
    })),
  };
});

/**
 * payload = { ticket, residents: [{ _id?, prenom, initiale, chambre, interets, infos, actif }], jumelagesAAnnuler?: string[] }
 * 06/10 : supprimer (désactiver) un résident JUMELÉ est possible si la page confirme en envoyant son identifiant dans `jumelagesAAnnuler` :
 * son jumelage en cours passe d'abord à « annule » (ligne conservée), puis le résident est désactivé. Sans cette confirmation : refus « jumele ».
 * Seules les lignes envoyées sont traitées. `_id` absent ou inconnu de l'organisme -> nouvelle ligne ; une ligne NOUVELLE sans
 * prénom est ignorée ; une ligne EXISTANTE sans prénom est refusée. `actif: false` = suppression (désactivation), refusée si le
 * résident est jumelé : rien n'est alors écrit.
 */
export const adminEnregistrerResidents = webMethod(Permissions.SiteMember, async (payload = {}) => {
  let admin;
  try { admin = await exigerAdmin('enregistrer-residents'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const c = await contexteResidents(admin, payload.ticket);
  if (c.ko) return c.ko;
  const orgId = c.org._id;
  const [rs, j] = await Promise.all([residentsDeOrg(orgId), jumelagesEnCours()]);
  const existants = new Map(rs.map((r) => [r._id, r]));
  const accord = rs.some((r) => r.consentement_rgpd === true);

  const aCreer = [];
  const aMettreAJour = [];
  let desactives = 0;
  const confirmes = new Set(asArr(payload.jumelagesAAnnuler).map((x) => clean(x, 60)).filter(Boolean));
  const aAnnuler = [];   // résidents jumelés dont le jumelage est annulé avant la désactivation
  for (const l of asArr(payload.residents).slice(0, MAX_RESIDENTS)) {
    const prenom = clean(l && l.prenom, 80);
    const avant = l && l._id ? existants.get(clean(l._id, 60)) : null;
    if (!prenom) {
      if (avant) return { ok: false, reason: 'prenom-requis' };
      continue;
    }
    const actif = l.actif !== false;
    if (avant && !actif && avant.actif !== false && (j.parResident.get(avant._id) || 0) > 0) {
      if (!confirmes.has(avant._id)) return { ok: false, reason: 'jumele' };   // jumelé et non confirmé : rien n'est écrit
      aAnnuler.push(avant._id);
    }
    const valeurs = {
      prenom,
      nom: initiale(l.initiale),
      numero_chambre: clean(l.chambre, 5),
      interets: clean(l.interets, 2000),
      infosimportantes: clean(l.infos, 2000),
      actif,
    };
    if (avant) { aMettreAJour.push({ ...avant, ...valeurs }); if (!actif && avant.actif !== false) desactives++; }
    else if (actif) aCreer.push({ ...valeurs, consentement_rgpd: accord, organisation_id: orgId });
  }

  // 1. jumelages annulés (statut « annule », ligne et historique conservés), AVANT la désactivation des résidents
  let jumelagesAnnules = 0;
  for (const rid of aAnnuler) {
    const encours = (await wixData.query('Jumelages').eq('resident', rid).hasSome('statut', ['propose', 'actif']).limit(50).find({ suppressAuth: true })).items;
    for (const jum of encours) {
      await wixData.update('Jumelages', { ...jum, statut: 'annule', dateFin: new Date() }, { suppressAuth: true });
      jumelagesAnnules++;
    }
  }
  // 2. résidents créés, modifiés ou désactivés
  if (aMettreAJour.length) await wixData.bulkUpdate('Residents', aMettreAJour, { suppressAuth: true });
  if (aCreer.length) await wixData.bulkInsert('Residents', aCreer, { suppressAuth: true });
  // Journal : comptes seulement, jamais les valeurs (données de santé comprises)
  await journaliser(admin, 'modifier:residents', orgId, 'créés ' + aCreer.length + ' · mis à jour ' + aMettreAJour.length + ' · désactivés ' + desactives + ' · jumelages annulés ' + jumelagesAnnules
    + (aCreer.length && !accord ? ' · ATTENTION : aucun accord RGPD déjà donné pour cet organisme' : ''));
  return { ok: true, version: VERSION, crees: aCreer.length, misAJour: aMettreAJour.length, desactives, jumelagesAnnules };
});

/** Depuis /adminorganisme : ouvre la gestion des résidents de l'organisme du ticket « organismes ». */
export const adminOuvrirResidentsOrganisme = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-residents-organisme'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, params.ticket, 'organismes');
  if (!t || t.entite !== 'organismes') return { ok: false, reason: 'ticket-invalide' };
  try { await creerTicket(admin, ENTITE_RES, t.cibleId); }
  catch (e) { console.warn('[LPC][Admin] ticket KO', e && e.message); return { ok: false, reason: 'tickets-indisponibles' }; }
  await journaliser(admin, 'ouvrir:residents-gestion', t.cibleId, 'depuis l’organisme');
  return { ok: true };
});

/** Depuis /adminresidents : le nom de l'organisme ouvre sa fiche (ticket « organismes », sans toucher aux autres). */
export const adminOuvrirOrganismeDepuisResidents = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-organisme-depuis-residents'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const t = await ticketDe(admin, params.ticket, ENTITE_RES);
  if (!t || t.entite !== ENTITE_RES) return { ok: false, reason: 'ticket-invalide' };
  try { await creerTicket(admin, 'organismes', t.cibleId); }
  catch (e) { console.warn('[LPC][Admin] ticket KO', e && e.message); return { ok: false, reason: 'tickets-indisponibles' }; }
  await journaliser(admin, 'ouvrir:organismes', t.cibleId, 'depuis la gestion des résidents');
  return { ok: true };
});

// ─── liens de /adminjumelages vers l'organisme et la gestion des résidents (06/10) ───
// La page de jumelage connaît l'identifiant du résident de chaque ligne ; le serveur retrouve SEUL son organisme (jamais fourni par le
// navigateur), crée le ticket voulu SANS toucher aux autres et la page ouvre la fiche (aucun identifiant dans l'URL).
async function organismeDuResident(params) {
  const rid = clean(params && params.resident, 60);
  if (!rid) return null;
  let r = null;
  try { r = await wixData.get('Residents', rid, { suppressAuth: true }); } catch (e) { r = null; }
  if (!r || r.actif === false) return null;
  const orgId = idsOf(r.organisation_id)[0];
  return orgId ? { orgId, rid } : null;
}

/** Depuis /adminjumelages, colonne « Institution » : ouvre la fiche de l'organisme du résident (/adminorganisme). */
export const adminOuvrirOrganismeDuResident = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-organisme-du-resident'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const c = await organismeDuResident(params);
  if (!c) return { ok: false, reason: 'introuvable' };
  try { await creerTicket(admin, 'organismes', c.orgId); }
  catch (e) { console.warn('[LPC][Admin] ticket KO', e && e.message); return { ok: false, reason: 'tickets-indisponibles' }; }
  await journaliser(admin, 'ouvrir:organismes', c.orgId, 'depuis le jumelage');
  return { ok: true };
});

/** Depuis /adminjumelages, colonne « Résident » : ouvre la gestion des résidents de l'organisme du résident (/adminresidents). */
export const adminOuvrirResidentsDuResident = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-residents-du-resident'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const c = await organismeDuResident(params);
  if (!c) return { ok: false, reason: 'introuvable' };
  try { await creerTicket(admin, ENTITE_RES, c.orgId); }
  catch (e) { console.warn('[LPC][Admin] ticket KO', e && e.message); return { ok: false, reason: 'tickets-indisponibles' }; }
  await journaliser(admin, 'ouvrir:residents-gestion', c.orgId, 'depuis le jumelage');
  return { ok: true };
});

/** Depuis /admin, onglet Résidents, colonne « Jumelage » : ouvre /adminjumelages sur le porteur jumelé du résident (ticket « residents »,
 *  mode « porteur »). Si ce porteur n'écrit plus de cartes (mode porteur impossible), repli sur le résident seul (mode « resident »). */
export const adminOuvrirJumelageDuResident = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-jumelage-du-resident'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const rid = clean(params.resident, 60);
  if (!rid) return { ok: false, reason: 'introuvable' };
  let r = null;
  try { r = await wixData.get('Residents', rid, { suppressAuth: true }); } catch (e) { r = null; }
  if (!r || r.actif === false) return { ok: false, reason: 'introuvable' };
  let porteurId = '';   // 26/11 : la liste d'un porteur seulement si le résident n'a qu'UN porteur ; sinon la liste du résident (tous ses porteurs)
  try {
    const js = (await wixData.query('Jumelages').eq('resident', rid).hasSome('statut', ['propose', 'actif']).limit(PLAFOND_PORTEURS + 5).find({ suppressAuth: true })).items;
    const pids = [...new Set(js.map((j) => idsOf(j.porteur)[0]).filter(Boolean))];
    porteurId = pids.length === 1 ? pids[0] : '';
  } catch (e) { porteurId = ''; }
  let cible = 'resident:' + rid;
  if (porteurId) {
    let m = null;
    try { m = (await wixData.query('Membres').eq('_id', porteurId).include('capacites').limit(1).find({ suppressAuth: true })).items[0] || null; } catch (e) { m = null; }
    if (m && ecrit(m.capacites) && Number(m.nbResidentsMax) >= 1) cible = 'porteur:' + porteurId;
  }
  try { await creerTicket(admin, 'residents', cible); }
  catch (e) { console.warn('[LPC][Admin] ticket KO', e && e.message); return { ok: false, reason: 'tickets-indisponibles' }; }
  await journaliser(admin, 'ouvrir:residents', rid, 'depuis la liste des résidents (' + cible.split(':')[0] + ')');
  return { ok: true };
});

/**
 * Depuis /admin, onglet Organismes (06/10) : `organisme` = identifiant de la ligne (la page le connaît, le serveur vérifie qu'il existe) ;
 * `cible` : « contact » = fiche du premier membre rattaché (ticket « membres ») ; « jumelage » = jumelage des résidents de l'organisme
 * (ticket « residents », mode organisme) ; « residents » = gestion des résidents (ticket « gestion-residents »).
 */
export const adminOuvrirDepuisOrganisme = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-depuis-organisme'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const orgId = clean(params.organisme, 60);
  const cible = clean(params.cible, 20);
  if (!orgId || !['contact', 'jumelage', 'residents'].includes(cible)) return { ok: false, reason: 'introuvable' };
  let org = null;
  try { org = await wixData.get('Organisations', orgId, { suppressAuth: true }); } catch (e) { org = null; }
  if (!org) return { ok: false, reason: 'introuvable' };
  try {
    if (cible === 'contact') {
      const m = (await membresRattaches(orgId))[0];
      if (!m) return { ok: false, reason: 'pas-de-contact' };
      await creerTicket(admin, 'membres', m._id);
      await journaliser(admin, 'ouvrir:membres', m._id, 'contact de l’organisme ' + orgId);
    } else if (cible === 'jumelage') {
      await creerTicket(admin, 'residents', 'organisme:' + orgId);
      await journaliser(admin, 'ouvrir:residents', orgId, 'depuis la liste des organismes (jumelage)');
    } else {
      await creerTicket(admin, ENTITE_RES, orgId);
      await journaliser(admin, 'ouvrir:residents-gestion', orgId, 'depuis la liste des organismes');
    }
  } catch (e) {
    console.warn('[LPC][Admin] ticket KO', e && e.message);
    return { ok: false, reason: 'tickets-indisponibles' };
  }
  return { ok: true };
});

/** Depuis /admin, onglet Membres, colonne « Organisme » : ouvre la fiche de l'organisme du membre (ticket « organismes »). `membre` = identifiant de la ligne. */
export const adminOuvrirOrganismeDepuisListeMembres = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('ouvrir-organisme-du-membre'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  const mid = clean(params.membre, 60);
  let row = null;
  try { row = mid ? await wixData.get('Membres', mid, { suppressAuth: true }) : null; } catch (e) { row = null; }
  const org = await organismeDuMembre(row);
  if (!org) return { ok: false, reason: 'pas-d-organisme' };
  try { await creerTicket(admin, 'organismes', org._id); }
  catch (e) { console.warn('[LPC][Admin] ticket KO', e && e.message); return { ok: false, reason: 'tickets-indisponibles' }; }
  await journaliser(admin, 'ouvrir:organismes', org._id, 'depuis la liste des membres');
  return { ok: true };
});

/**
 * « Envoyer le lien de mot de passe » (08/10, décision de Bruno) : demande à Wix d'envoyer à la PERSONNE l'e-mail de définition du mot de passe
 * (wix-members-backend `authentication.sendSetPasswordEmail`). C'est ce parcours qui VÉRIFIE l'e-mail du compte (constaté le 08/10) ; aucun
 * moyen d'agir sur `loginEmailVerified` autrement. E-mail automatique envoyé à un tiers : l'admin doit ensuite PRÉVENIR la personne à la main.
 * params = { ticket } (fiche ouverte dans /adminprofil) ou { id } (ligne de /admin : « wix:<compte> » ou identifiant de fiche). JOURNALISÉ (adresse non journalisée).
 */
export const adminEnvoyerLienMotDePasse = webMethod(Permissions.SiteMember, async (params = {}) => {
  let admin;
  try { admin = await exigerAdmin('envoyer-lien-mdp'); } catch (e) { if (estRefus(e)) return REFUSE; throw e; }
  let email = '';
  let cible = '';
  try {
    if (params.ticket) {
      const t = await ticketDe(admin, clean(params.ticket, 80));
      if (!t || t.entite !== 'membres') return { ok: false, reason: 'ticket-invalide' };
      const row = (await wixData.query('Membres').eq('_id', t.cibleId).limit(1).find({ suppressAuth: true })).items[0];
      if (!row) return { ok: false, reason: 'introuvable' };
      email = String(row.email || '').toLowerCase();
      cible = row._id;
    } else {
      const id = clean(params.id, 80);
      if (id.indexOf('wix:') === 0) {
        const w = await getMemberWix(id.slice(4), { fieldsets: ['FULL'] });
        email = String((w && w.loginEmail) || '').toLowerCase();
      } else {
        const row = (await wixData.query('Membres').eq('_id', id).limit(1).find({ suppressAuth: true })).items[0];
        email = String((row && row.email) || '').toLowerCase();
      }
      cible = id;
    }
  } catch (e) { return { ok: false, reason: 'introuvable' }; }
  if (!MOTIF_EMAIL.test(email)) return { ok: false, reason: 'introuvable' };
  try {
    await authentication.sendSetPasswordEmail(email, { hideIgnoreMessage: true });
  } catch (e) {
    console.error('[LPC][Admin] sendSetPasswordEmail KO :', e && (e.message || e));
    await journaliser(admin, 'envoyer-lien-mdp-KO', cible, 'envoi refusé ou en échec');
    return { ok: false, reason: 'envoi-ko' };
  }
  await journaliser(admin, 'envoyer-lien-mdp', cible, 'e-mail Wix de définition du mot de passe envoyé à la personne (adresse non journalisée)');
  return { ok: true, version: VERSION };
});
