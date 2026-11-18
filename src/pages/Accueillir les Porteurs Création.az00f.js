// Code de PAGE — « Accueillir les Porteurs Création » (création de compte, profil Accueillant).
// Copie de la page de création Porteur (zbme9) : seuls DESTINATION et les libellés de console changent.
//
// Parcours (décision de Bruno, 19/10) : pas d'e-mail de validation. register() -> statut ACTIVE ->
// connexion -> redirection vers le formulaire existant (F1), qui est « Membres uniquement » et
// reste inchangé. Statut PENDING (site réglé sur approbation manuelle) : message d'attente.
// Pas de captcha dans la page : le reCAPTCHA du site (« Ajouter reCAPTCHA à l'inscription », réglage Wix) s'ouvre en popup à l'appel de register(), côté serveur.
//
// Les ID de la section globale ont pu être renommés par Wix à la conversion : chaque élément a des
// ID candidats, et à défaut on le retrouve par son type (champ e-mail, champ mot de passe).
// La console liste les éléments présents si quelque chose manque.

import { authentication } from 'wix-members-frontend';
import wixLocation from 'wix-location';

const VERSION = '2026-11-18-a';   // 18/11 (a) : clic sur « Créer » journalisé (champs remplis oui / non, jamais leur contenu) ; register() sans réponse après 30 s : trace + message à l'écran (signalement « il ne se passe rien », logs du 17/11)
const DESTINATION = '/accueillir-des-porteur-de-chaleur';   // F2 (Accueillant)

const LIBELLE_ATTENTE = 'Création en cours…';
const MDP_MIN = 8;
const DELAI_REGISTER_MS = 30000;   // 18/11 : au-delà, register() est jugé bloqué (test de sécurité fermé, invisible ou refusé ?)
const MESSAGE_LENT = 'La création de votre compte prend plus de temps que prévu. Si une fenêtre de vérification « Je ne suis pas un robot » est ouverte, terminez-la. Sinon, rechargez la page et recommencez.';

const EL = {
  bloc: ['#boxInscription', '#boxConnexion'],
  email: ['#signingEmail', '#Email', '#emailInscription', '#loginEmail'],
  motDePasse: ['#signingPassword', '#motDePasse', '#MotDePasse', '#loginMotDePasse'],
  confirmation: ['#confirmationMotDePasse', '#ConfirmationMotDePasse', '#confirmerMotDePasse'],
  consentement: ['#consentementCompte', '#consentementInscription'],
  bouton: ['#singingSubmit', '#signingSubmit', '#boutonInscription', '#boutonCreation', '#boutonConnexion'],
  erreur: ['#signinError', '#signingError', '#inscriptionErreur', '#creationErreur', '#loginErreur'],
  loader: ['#signingLoader', '#loaderInscription', '#loaderCreation', '#loaderConnexion'],
};

let enCours = false;
let libelleInitial = null;

$w.onReady(() => {
  console.log('[LPC][Creation-Accueillant] version du code : ' + VERSION + ' · chemin : ' + wixLocation.path.join('/'));
  // Déjà connecté : rien à créer, on va au formulaire
  try {
    if (authentication.loggedIn()) { console.log('[LPC][Creation-Accueillant] déjà connecté, redirection'); allerAuFormulaire(); return; }
  } catch (e) { console.error('[LPC][Creation-Accueillant] loggedIn KO:', e); }

  // Connexion par la popup native (lien de la page) : la page n'est pas rechargée, on redirige ici.
  // Si Wix recharge quand même, l'onReady suivant voit le membre connecté et redirige.
  safe('redirection après connexion', () => authentication.onLogin(() => {
    console.log('[LPC][Creation-Accueillant] connexion détectée (popup native)');
    attente(true);   // loader jusqu'à la redirection
    allerAuFormulaire();
  }));
  safe('préparation', preparer);
});

function preparer() {
  afficherComplet(un(EL.bloc));
  effacer(un(EL.erreur));
  effacer(un(EL.loader));
  const email = champEmail();
  if (email) { try { email.inputType = 'email'; } catch (e) { /* ignoré */ } }
  const bouton = un(EL.bouton);
  if (bouton) bouton.onClick(creer);
  const mdp = champMotDePasse();
  const conf = un(EL.confirmation);
  [mdp, conf].forEach((c) => { if (c && typeof c.onKeyPress === 'function') c.onKeyPress((ev) => { if (ev.key === 'Enter') creer(); }); });
  console.log('[LPC][Creation-Accueillant] éléments | ' + ['bloc', 'confirmation', 'consentement', 'bouton', 'erreur', 'loader']
    .map((k) => k + ': ' + (un(EL[k]) ? '#' + un(EL[k]).id : 'ABSENT')).join(' | ')
    + ' | email: ' + (email ? '#' + email.id : 'ABSENT') + ' | motDePasse: ' + (mdp ? '#' + mdp.id : 'ABSENT'));
  if (!bouton || !email || !mdp) listerElements();
}

async function creer() {
  if (enCours) return;
  const email = String((champEmail() || {}).value || '').trim();
  const mdp = String((champMotDePasse() || {}).value || '');
  const conf = un(EL.confirmation);
  const consent = un(EL.consentement);
  // 18/11 : trace du clic (avant : aucun log, un blocage ici ne laissait aucune trace). Jamais le contenu des champs.
  console.log('[LPC][Creation-Accueillant] clic sur Créer | e-mail rempli : ' + Boolean(email) + ' | mot de passe rempli : ' + Boolean(mdp)
    + (conf ? ' | confirmation identique : ' + (String(conf.value || '') === mdp) : '') + (consent ? ' | consentement : ' + Boolean(consent.checked) : ''));

  if (!email || !mdp) return message('Renseignez votre e-mail et choisissez un mot de passe.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return message('Cette adresse e-mail ne semble pas valide.');
  if (mdp.length < MDP_MIN) return message('Le mot de passe doit contenir au moins ' + MDP_MIN + ' caractères.');
  if (conf && String(conf.value || '') !== mdp) return message('Les deux mots de passe ne sont pas identiques.');
  if (consent && !consent.checked) return message('Veuillez accepter la politique de confidentialité pour créer votre compte.');

  debut = Date.now();
  attente(true);
  let lent = false;
  const minuteur = setTimeout(() => {
    // 18/11 : register() n'a pas répondu (le reCAPTCHA de Wix s'ouvre pendant cet appel) : on le dit à la personne, le loader reste
    if (redirige) return;
    lent = true;
    console.warn('[LPC][Creation-Accueillant] register sans réponse après ' + DELAI_REGISTER_MS + ' ms (test de sécurité non terminé ?)');
    message(MESSAGE_LENT, true);
  }, DELAI_REGISTER_MS);
  try {
    console.log('[LPC][Creation-Accueillant] register lancé');
    const res = await authentication.register(email, mdp);
    clearTimeout(minuteur);
    if (lent) console.log('[LPC][Creation-Accueillant] register : réponse tardive après ' + (Date.now() - debut) + ' ms');
    const statut = res && res.status;
    chrono('register terminé (statut ' + statut + ')');
    if (statut === 'PENDING') {
      attente(false);
      message('Votre compte a bien été créé. Il doit être approuvé avant que vous puissiez vous connecter.', true);
      return;
    }
    // ACTIVE : connecté ? Sinon on connecte (login() ne recharge pas la page)
    let connecte = false;
    try { connecte = authentication.loggedIn(); } catch (e) { /* ignoré */ }
    if (!connecte) {
      console.log('[LPC][Creation-Accueillant] register n’a pas connecté le membre : login()');
      await authentication.login(email, mdp);
      chrono('login terminé');
    }
    console.log('[LPC][Creation-Accueillant] compte créé et connecté, redirection vers', DESTINATION);
    allerAuFormulaire();
  } catch (e) {
    clearTimeout(minuteur);
    const brut = [e && e.name, e && e.code, e && e.message].filter(Boolean).join(' | ');
    console.error('[LPC][Creation-Accueillant] création KO :', brut || erreurTxt(e));   // ni e-mail ni mot de passe
    attente(false);
    message(messageEchec(brut));
  }
}

// ─── utilitaires ─────────────────────────────────────────────────────────
function attente(on) {
  enCours = on;
  const loader = un(EL.loader);
  if (loader) { if (on) { afficherComplet(loader); try { if (loader.scrollTo) loader.scrollTo(); } catch (e) { /* ignoré */ } } else effacer(loader); }   // le loader reste affiché jusqu'à la redirection
  const bouton = un(EL.bouton);
  if (!bouton) return;
  try {
    if (libelleInitial === null) libelleInitial = bouton.label;
    if (on) { bouton.label = LIBELLE_ATTENTE; bouton.disable(); } else { bouton.label = libelleInitial; bouton.enable(); }
  } catch (e) { /* ignoré */ }
}

function message(msg, info) {
  console.warn('[LPC][Creation-Accueillant] message :', msg);
  const err = un(EL.erreur);
  if (!err) return;
  try { err.text = msg; } catch (e) { /* ignoré */ }
  afficherComplet(err);
}

/** Premier élément présent parmi des ID candidats (avec méthodes), sinon null. */
function un(ids) {
  for (const id of ids) {
    try { const e = $w(id); if (e && typeof e.show === 'function') return e; } catch (err) { /* absent */ }
  }
  return null;
}
/** Champ de saisie d'un type donné, repéré par son nom puis par son inputType (ID renommés par la section globale). */
function parType(type) {
  try {
    const tous = $w('TextInput');
    const liste = [];
    for (let i = 0; i < tous.length; i++) liste.push(tous[i]);
    return liste.find((x) => x.inputType === type) || null;
  } catch (e) { return null; }
}
function champEmail() { return un(EL.email) || parType('email'); }
function champMotDePasse() { return un(EL.motDePasse) || parType('password'); }

function effacer(el) {
  if (!el) return;
  try { if (el.collapse) el.collapse(); } catch (err) { /* ignoré */ }
  try { if (el.hide) el.hide(); } catch (err) { /* ignoré */ }
}
function afficherComplet(el) {
  if (!el) return;
  try { if (el.expand) el.expand(); } catch (err) { /* ignoré */ }
  try { if (el.show) el.show(); } catch (err) { /* ignoré */ }
}
function erreurTxt(e) {
  try { return (e && (e.message || e.code || e.name)) ? String(e.message || e.code || e.name) : String(e); } catch (x) { return '?'; }
}
function safe(label, fn) {
  try { fn(); } catch (e) { console.error('[LPC][Creation-Accueillant] ' + label + ' KO:', e); }
}
/** Diagnostic : ID réels de la page (la conversion en section globale renomme les ID). */
function listerElements() {
  ['Text', 'Button', 'TextInput', 'Checkbox', 'Image'].forEach((type) => {
    try { $w(type).forEach((x) => console.warn('[LPC][Creation-Accueillant] ' + type + ' présent :', x.id, '|', String(x.label || x.placeholder || x.text || x.alt || '').slice(0, 40))); }
    catch (e) { /* type absent */ }
  });
}

/** Message selon la cause. Les codes d'erreur de register() ne sont pas documentés dans ce que j'ai lu :
 *  classement par mots du texte d'erreur, repli neutre qui cite les deux causes (19/10). */
function messageEchec(brut) {
  const t = String(brut || '').toLowerCase();
  if (/captcha|recaptcha|robot|human|challenge|verif.*(failed|required)/.test(t)) {
    return 'Le test de sécurité n’a pas abouti. Merci de recommencer et de le valider jusqu’au bout.';
  }
  if (/already|exist|registered|duplicate|taken|in use/.test(t)) {
    return 'Un compte existe déjà avec cette adresse. Connectez-vous, ou utilisez « mot de passe oublié ».';
  }
  if (/password|mot de passe|weak|too short|invalid.*pass/.test(t)) {
    return 'Ce mot de passe n’est pas accepté. Choisissez-en un plus long ou plus complexe.';
  }
  return 'La création du compte n’a pas abouti. Si vous avez fermé le test de sécurité, recommencez. Sinon, un compte existe peut-être déjà avec cette adresse : connectez-vous ou utilisez « mot de passe oublié ».';
}

let redirige = false;
/** Une seule redirection vers le formulaire, quelle que soit l'origine (création, connexion, popup native). */
function allerAuFormulaire() {
  if (debut) chrono('redirection lancée');
  if (redirige) return;
  redirige = true;
  wixLocation.to(DESTINATION);
}

let debut = 0;
/** Mesure du temps écoulé depuis le clic (pour savoir où le temps se perd). */
function chrono(etape) {
  console.log('[LPC][Creation-Accueillant] +' + (Date.now() - debut) + ' ms : ' + etape);
}
