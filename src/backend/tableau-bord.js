import wixData from 'wix-data';

/*
 *  backend/tableau-bord.js — tableau de bord du site (page /admintableaudebord, 04/12/2026, demande de Bruno : le rendre accessible à l'équipe).
 *  Module ordinaire (.js, PAS .web.js) : rien ici n'est appelable depuis le navigateur.
 *   - enregistrerTableau : appelé par http-functions.js (post_tableauBord), après contrôle du secret
 *   - lireTableau : appelé par tableau-bord.web.js, après exigerAdmin()
 *  Données : totaux par jour et messages techniques anonymisés, calculés hors du site à partir des journaux. Aucune donnée personnelle :
 *  un envoi qui contient une adresse e-mail est refusé en bloc. Collection « Tableau_Bord » : une seule ligne (_id = site), remplacée à chaque envoi.
 */

export const VERSION_TABLEAU = '2026-12-04-b';
const COL = 'Tableau_Bord';
const ID = 'site';
const MAX_CARACTERES = 400000;   // Wix : 500 Ko au plus par élément
const RE_EMAIL = /[^\s<>,;:"'()[\]]+@[^\s<>,;:"'()[\]]+\.[a-z]{2,}/i;
const RE_JOUR = /^\d{4}-\d\d-\d\d$/;
const RE_DATE = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d[\d:.]*Z?$/;
const COLONNES = ['partiel', 'chargements', 'chargements_accueil', 'pages_creation_compte', 'comptes_crees', 'inscriptions_porteur',
  'inscriptions_accueillant', 'inscriptions_partenaire', 'mises_a_jour_profil', 'residents_crees', 'erreurs', 'avertissements',
  'publications', 'revision', 'porteurs', 'institutions', 'residents', 'cartes'];

const texte = (v, max) => String(v === undefined || v === null ? '' : v).slice(0, max);
const entier = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0; };
const entierOuVide = (v) => (v === '' || v === undefined || v === null ? '' : entier(v));
const date = (v) => (RE_DATE.test(String(v || '')) ? String(v) : '');
const liste = (v, max) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, max) : []);

/** Ne garde que les champs attendus, chacun à son type : ce qui n'est pas prévu n'est jamais enregistré. */
export function nettoyer(d) {
  if (!d || typeof d !== 'object' || !date(d.genere)) return null;
  const lignes = liste(d.lignes, 2000).filter((l) => RE_JOUR.test(String(l.date))).map((l) => {
    const o = { date: String(l.date) };
    COLONNES.forEach((c) => { o[c] = entierOuVide(l[c]); });
    return o;
  });
  if (!lignes.length) return null;
  const e = d.etat && typeof d.etat === 'object' ? d.etat : {};
  const versions = {};
  Object.entries(e.versions && typeof e.versions === 'object' ? e.versions : {}).slice(0, 200).forEach(([cle, v]) => {
    if (v && typeof v === 'object') versions[texte(cle, 120)] = { version: texte(v.version, 20), premiere: date(v.premiere), vu: date(v.vu) };
  });
  const groupe = (g) => ({
    porteurs: entier(g && g.porteurs), sans: entier(g && g.sans), plusieurs: entier(g && g.plusieurs),
    reponses: liste(g && g.reponses, 20).map((r) => ({ libelle: texte(r.libelle, 120), n: entier(r.n) })),
  });
  return {
    genere: date(d.genere),
    lignes,
    passages: liste(d.passages, 200).map((p) => ({ n: entier(p.n), date: RE_JOUR.test(String(p.date)) ? p.date : '', media: texte(p.media, 80), titre: texte(p.titre, 200) })),
    dispo: d.dispo && typeof d.dispo === 'object' ? { releve: date(d.dispo.releve), tous: groupe(d.dispo.tous), lecteurs: groupe(d.dispo.lecteurs) } : null,
    etat: {
      script: texte(e.script, 20),
      dernier_releve: date(e.dernier_releve),
      dernier_echec: e.dernier_echec && date(e.dernier_echec.date) ? { date: date(e.dernier_echec.date), message: 'La lecture des journaux a échoué.' } : null,
      tronque: e.tronque === true,
      inscriptions_depuis: RE_JOUR.test(String(e.inscriptions_depuis)) ? e.inscriptions_depuis : '',
      versions,
      signatures_7j: liste(e.signatures_7j, 200).map((s) => ({
        niveau: s.niveau === 'ERROR' ? 'ERROR' : 'WARNING', signature: texte(s.signature, 200), pages: texte(s.pages, 300),
        n: entier(s.n), dernier: date(s.dernier), statut: ['connu', 'à classer', 'nouveau'].includes(s.statut) ? s.statut : 'nouveau',
      })),
    },
  };
}

export async function enregistrerTableau(corps) {
  const d = nettoyer(corps);
  if (!d) return { ok: false, reason: 'corps-invalide' };
  const json = JSON.stringify(d);
  if (RE_EMAIL.test(json)) return { ok: false, reason: 'adresse-email' };
  if (json.length > MAX_CARACTERES) return { ok: false, reason: 'trop-grand', caracteres: json.length };
  await wixData.save(COL, { _id: ID, title: 'Tableau de bord du site', donnees: json, recu: new Date() }, { suppressAuth: true });
  return { ok: true, version: VERSION_TABLEAU, jours: d.lignes.length, caracteres: json.length };
}

export async function lireTableau() {
  const ligne = await wixData.get(COL, ID, { suppressAuth: true });
  if (!ligne || !ligne.donnees) return { ok: false, reason: 'vide' };
  return { ok: true, version: VERSION_TABLEAU, recu: ligne.recu, donnees: JSON.parse(ligne.donnees) };
}
