// version du code : 2026-12-04-a   (04/12 : tableauBord, chiffres du tableau de bord ; 03/12 : visitesGoogle, prototype des visites ; 01/12 b : journal du motif quand le secret est refusé : introuvable / longueur, jamais la valeur)
/**
 * Fonctions HTTP publiques du site (Velo). Adresse : https://www.lesporteursdechaleur.com/_functions/<nom>
 *
 * envoisGmail (01/12/2026, demande de Bruno) : reçoit du script Google Apps Script du compte Gmail de l'ASBL
 * (dossier du projet `Suivi_envois_Gmail/Code.gs`) les mails RÉELLEMENT envoyés (mail au porteur, relances)
 * et les enregistre dans la collection `Envois` (droits Admin uniquement ; _id = identifiant Gmail, donc sans doublon).
 *   - POST : en-tête `X-LPC-Secret` = valeur du secret Wix `LPC_SECRET_ENVOIS` (même valeur dans le script Google) ;
 *     corps JSON { envois: [{ id, date, type, destinataires, objet }] }, 200 au plus par appel.
 *   - GET : contrôle de l'adresse, ne renvoie que { ok, version } (aucune donnée).
 * Données reçues : identifiant Gmail, date, type, destinataire(s), objet. Jamais le corps des mails.
 * Lecture côté site : admin.web.js (envoisGmail, « Envoyé le jj/mm »).
 *
 * visitesGoogle (03/12/2026, prototype) : échange avec le script Google « Visites » (dossier du projet `Visites_Agenda/Code.gs`).
 *   - POST : en-tête `X-LPC-Secret` = secret Wix `LPC_SECRET_VISITES` (distinct du précédent) ; corps { action: 'lire' | 'ecrire', mode, … } ;
 *     règles et données : backend/visites.js. Sans ce secret dans Wix, tout est refusé : la fonction est sans effet tant que Bruno ne l'a pas créé.
 *   - GET : contrôle de l'adresse, aucune donnée.
 *
 * tableauBord (04/12/2026) : reçoit les chiffres du tableau de bord, calculés hors du site par `.memory/logs/tableau_de_bord.mjs --envoyer`.
 *   - POST : en-tête `X-LPC-Secret` = secret Wix `LPC_SECRET_TABLEAU` (distinct des deux autres) ; contrôles et données : backend/tableau-bord.js.
 *   - GET : contrôle de l'adresse, aucune donnée. Lecture : page /admintableaudebord, derrière exigerAdmin().
 */
import { ok, badRequest, forbidden, serverError } from 'wix-http-functions';
import wixData from 'wix-data';
import { getSecret } from 'wix-secrets-backend';
import { lirePourGoogle, ecrireDepuisGoogle, VERSION_VISITES } from 'backend/visites';
import { enregistrerTableau, VERSION_TABLEAU } from 'backend/tableau-bord';

const VERSION = '2026-12-04-a';
const SECRET_TABLEAU = 'LPC_SECRET_TABLEAU';
const SECRET_VISITES = 'LPC_SECRET_VISITES';
const SECRET_ENVOIS = 'LPC_SECRET_ENVOIS';
const COL_ENVOIS = 'Envois';
const TYPES = ['Mail au porteur', 'Relance 1', 'Relance 2', 'Autre'];
const MAX_LOT = 200;
const RE_EMAIL = /[^\s<>,;:"'()[\]]+@[^\s<>,;:"'()[\]]+\.[a-z]{2,}/gi;

const reponse = (body) => ({ headers: { 'Content-Type': 'application/json' }, body });

/** Comparaison en temps constant (longueurs égales). */
function egal(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (!x || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function entete(request, nom) {
  const h = (request && request.headers) || {};
  const cle = Object.keys(h).find((k) => k.toLowerCase() === nom);
  return cle ? String(h[cle]) : '';
}

export function get_envoisGmail() {
  return ok(reponse({ ok: true, version: VERSION }));
}

export async function post_envoisGmail(request) {
  try {
    let attendu = '';
    let motif = '';
    try { attendu = String((await getSecret(SECRET_ENVOIS)) || '').trim(); } catch (e) { attendu = ''; motif = 'getSecret : ' + String((e && e.message) || e).slice(0, 200); }
    if (attendu.length < 32) {
      console.error('[LPC][Envois] version ' + VERSION + ' : secret ' + SECRET_ENVOIS + ' refusé (' + (motif || 'longueur ' + attendu.length + ', 32 au moins') + ') : envoi refusé');
      return forbidden(reponse({ ok: false, reason: 'secret-absent' }));
    }
    if (!egal(entete(request, 'x-lpc-secret').trim(), attendu)) {
      console.warn('[LPC][Envois] appel refusé (secret invalide)');
      return forbidden(reponse({ ok: false, reason: 'refuse' }));
    }
    let corps = null;
    try { corps = await request.body.json(); } catch (e) { corps = null; }
    const envois = corps && Array.isArray(corps.envois) ? corps.envois : null;
    if (!envois) return badRequest(reponse({ ok: false, reason: 'corps-invalide' }));
    if (envois.length > MAX_LOT) return badRequest(reponse({ ok: false, reason: 'lot-trop-grand', max: MAX_LOT }));

    const releve = new Date();
    const items = [];
    const rejetes = [];
    envois.forEach((e) => {
      const id = String((e && e.id) || '').trim();
      const date = new Date(e && e.date);
      const type = String((e && e.type) || '');
      if (!/^[0-9a-f]{8,32}$/i.test(id) || isNaN(date.getTime()) || !TYPES.includes(type)) { rejetes.push(id.slice(0, 32)); return; }
      const destinataires = String(e.destinataires || '').slice(0, 1000);
      const emails = Array.from(new Set((destinataires.match(RE_EMAIL) || []).map((x) => x.toLowerCase()))).join(',');
      items.push({ _id: id, title: type + ' · ' + id, date, type, destinataires, emails, objet: String(e.objet || '').slice(0, 300), releve });
    });

    let enregistres = 0;
    if (items.length) {
      const r = await wixData.bulkSave(COL_ENVOIS, items, { suppressAuth: true });
      enregistres = (r.inserted || 0) + (r.updated || 0);
      if (r.errors && r.errors.length) console.warn('[LPC][Envois] erreurs d\'écriture :', r.errors.length);
    }
    console.log('[LPC][Envois] version du code : ' + VERSION + ' ; reçus ' + envois.length + ', enregistrés ' + enregistres + ', rejetés ' + rejetes.length);
    return ok(reponse({ ok: true, version: VERSION, recus: envois.length, enregistres, rejetes }));
  } catch (e) {
    console.error('[LPC][Envois] erreur :', e && (e.message || e));
    return serverError(reponse({ ok: false, reason: 'erreur' }));
  }
}

export function get_visitesGoogle() {
  return ok(reponse({ ok: true, version: VERSION, visites: VERSION_VISITES }));
}

export async function post_visitesGoogle(request) {
  try {
    let attendu = '';
    try { attendu = String((await getSecret(SECRET_VISITES)) || '').trim(); } catch (e) { attendu = ''; }
    if (attendu.length < 32) {
      console.error('[LPC][Visites] secret ' + SECRET_VISITES + ' introuvable ou trop court (' + attendu.length + ', 32 au moins) : appel refusé');
      return forbidden(reponse({ ok: false, reason: 'secret-absent' }));
    }
    if (!egal(entete(request, 'x-lpc-secret').trim(), attendu)) {
      console.warn('[LPC][Visites] appel refusé (secret invalide)');
      return forbidden(reponse({ ok: false, reason: 'refuse' }));
    }
    let corps = null;
    try { corps = await request.body.json(); } catch (e) { corps = null; }
    if (corps && corps.action === 'lire') {
      const r = await lirePourGoogle(corps);
      if (r.visites.length) console.log('[LPC][Visites] version du code : ' + VERSION_VISITES + ' ; mode ' + r.mode + ', visites transmises au script : ' + r.visites.length);
      return ok(reponse(r));
    }
    if (corps && corps.action === 'ecrire') {
      const r = await ecrireDepuisGoogle(corps);
      if (r.visites || r.reponses) console.log('[LPC][Visites] version du code : ' + VERSION_VISITES + ' ; visites mises à jour : ' + r.visites + ', réponses nouvelles : ' + r.reponses);
      return ok(reponse(r));
    }
    return badRequest(reponse({ ok: false, reason: 'corps-invalide' }));
  } catch (e) {
    console.error('[LPC][Visites] erreur :', e && (e.message || e));
    return serverError(reponse({ ok: false, reason: 'erreur' }));
  }
}

export function get_tableauBord() {
  return ok(reponse({ ok: true, version: VERSION, tableau: VERSION_TABLEAU }));
}

export async function post_tableauBord(request) {
  try {
    let attendu = '';
    try { attendu = String((await getSecret(SECRET_TABLEAU)) || '').trim(); } catch (e) { attendu = ''; }
    if (attendu.length < 32) {
      console.error('[LPC][Tableau] secret ' + SECRET_TABLEAU + ' introuvable ou trop court (' + attendu.length + ', 32 au moins) : appel refusé');
      return forbidden(reponse({ ok: false, reason: 'secret-absent' }));
    }
    if (!egal(entete(request, 'x-lpc-secret').trim(), attendu)) {
      console.warn('[LPC][Tableau] appel refusé (secret invalide)');
      return forbidden(reponse({ ok: false, reason: 'refuse' }));
    }
    let corps = null;
    try { corps = await request.body.json(); } catch (e) { corps = null; }
    const r = await enregistrerTableau(corps);
    if (!r.ok) { console.warn('[LPC][Tableau] envoi refusé :', r.reason); return badRequest(reponse(r)); }
    console.log('[LPC][Tableau] version du code : ' + VERSION_TABLEAU + ' ; jours reçus : ' + r.jours + ', caractères : ' + r.caracteres);
    return ok(reponse(r));
  } catch (e) {
    console.error('[LPC][Tableau] erreur :', e && (e.message || e));
    return serverError(reponse({ ok: false, reason: 'erreur' }));
  }
}
