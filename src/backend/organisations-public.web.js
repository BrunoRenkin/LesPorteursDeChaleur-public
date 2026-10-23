import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';

/*
 *  backend/organisations-public.web.js — page PUBLIQUE « Ils nous font confiance » (logos des organisations).
 *  version du code : 2026-10-23-a
 *    getOrganisationsPubliques()   { nom, logo } pour chaque organisation, dans un ORDRE ALÉATOIRE à chaque appel
 *    getOrganisationsParCategorie() (22/10) { institutions, ecoles, partenaires } : trois listes { nom, logo } pour la page « -2 »
 *
 *  RÈGLES (16/10, Bruno)
 *   - seules les organisations ayant donné leur accord (consentement_logo = true) sont renvoyées ;
 *   - le LOGO n'est renvoyé que si l'organisation a uploadé un logo valide ; sinon logo = null et la page affiche l'image par défaut.
 *   - aucun identifiant, aucun e-mail, aucune adresse, aucun autre champ.
 *   - suppressAuth : `Organisations` est en Admin only.
 */

const VERSION = '2026-10-23-a';
const LIMITE = 1000;

/** Mélange de Fisher-Yates (copie, ne modifie pas la liste d'origine). */
function melanger(liste) {
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Contrôle STRICT en JS : seule une image Wix (ou une URL https) est renvoyée.
const logoValide = (l) => typeof l === 'string' && /^(wix:image:\/\/|wix:\/\/|https?:\/\/)\S{8,}/.test(l.trim());

export const getOrganisationsPubliques = webMethod(Permissions.Anyone, async () => {
  try {
    const rows = (await wixData.query('Organisations')
      .limit(LIMITE)
      .find({ suppressAuth: true })).items;

    const items = melanger(rows.filter((o) => o.consentement_logo === true))
      .map((o, i) => {
        const nom = String(o.nom || '').trim().slice(0, 120);
        const logo = logoValide(o.logo) ? o.logo.trim() : null;
        return { _id: 'o' + i, nom, logo };             // numéro d'ordre : jamais l'identifiant de l'organisation
      })
      .filter((o) => o.nom);

    console.log('[LPC][organisations-public] version', VERSION, '· affichées :', items.length,
      '· avec logo :', items.filter((o) => o.logo).length, '/ lues :', rows.length);
    return { ok: true, items };
  } catch (e) {
    console.error('[LPC][organisations-public] erreur :', e && e.message);
    return { ok: false, items: [] };
  }
});

/* ------------------------------------------------------------------------------------------------------------------
 *  getOrganisationsParCategorie()  (22/10, page « ils-nous-font-confiance-2 »)
 *  Mêmes règles de confidentialité que ci-dessus (accord logo, nom + logo seulement), répartition en trois listes :
 *    - ÉCOLES        : type « Établissement d'enseignement », ou type « Autre » avec un membre Porteur lié
 *    - INSTITUTIONS  : type 1, 2 ou 4 (Institution de soins, Pouvoir public, Association) ET un membre lié au statut « Accueillant » (Bruno, 23/10)
 *    - PARTENAIRES   : type du Genre « Partenaire » (Entreprise, Média, Association, Pouvoir public, Autre…)
 *  Une organisation n'apparaît que dans UNE liste (priorité : écoles, puis institutions, puis partenaires).
 * ---------------------------------------------------------------------------------------------------------------- */
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const asArr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
const idsOf = (r) => asArr(r).map((x) => (typeof x === 'string' ? x : x && x._id)).filter(Boolean);

const TYPES_INSTITUTION = ["institution de soins ou d'hebergement", 'pouvoir public / collectivite', 'association / asbl'];   // types 1, 2 et 4 (colonne ordre)

export const getOrganisationsParCategorie = webMethod(Permissions.Anyone, async () => {
  const vide = { ok: false, institutions: [], ecoles: [], partenaires: [] };
  try {
    const orgs = (await wixData.query('Organisations')
      .include('types')
      .limit(LIMITE)
      .find({ suppressAuth: true })).items.filter((o) => o.consentement_logo === true);

    const membres = (await wixData.query('Membres')
      .include('type')
      .limit(LIMITE)
      .find({ suppressAuth: true })).items;

    // organisation -> ensemble des statuts de ses membres (libellés sans accents ; aucune donnée personnelle conservée)
    const statutsParOrg = new Map();
    membres.forEach((m) => {
      const orgId = idsOf(m.organisation_id)[0];
      if (!orgId) return;
      if (!statutsParOrg.has(orgId)) statutsParOrg.set(orgId, new Set());
      asArr(m.type).forEach((t) => { if (t && t.statut) statutsParOrg.get(orgId).add(sansAcc(t.statut)); });
    });

    const res = { institutions: [], ecoles: [], partenaires: [] };
    orgs.forEach((o) => {
      const nom = String(o.nom || '').trim().slice(0, 120);
      if (!nom) return;
      const types = asArr(o.types).filter(Boolean);
      const libTypes = types.map((t) => sansAcc(t.type));
      const genres = types.flatMap((t) => asArr(t.Genre)).map(sansAcc);
      const statuts = statutsParOrg.get(o._id) || new Set();
      const aPorteur = statuts.has('porteur');
      const aMembreAccueillant = statuts.has('accueillant');

      const estEcole = libTypes.some((l) => l.startsWith('etablissement d') ) || (libTypes.includes('autre') && aPorteur);
      const estInstitution = libTypes.some((l) => TYPES_INSTITUTION.includes(l)) && aMembreAccueillant;
      const estPartenaire = genres.includes('partenaire');

      const cat = estEcole ? 'ecoles' : estInstitution ? 'institutions' : estPartenaire ? 'partenaires' : null;
      if (cat) res[cat].push({ nom, logo: logoValide(o.logo) ? o.logo.trim() : null });
    });

    const sortie = {};
    ['institutions', 'ecoles', 'partenaires'].forEach((k) => {
      sortie[k] = melanger(res[k]).map((o, i) => ({ _id: k.charAt(0) + i, nom: o.nom, logo: o.logo }));   // numéro d'ordre, jamais l'identifiant
    });

    console.log('[LPC][organisations-public] version', VERSION, '· par catégorie : institutions', sortie.institutions.length,
      '· écoles', sortie.ecoles.length, '· partenaires', sortie.partenaires.length, '/ organisations avec accord', orgs.length);
    return { ok: true, ...sortie };
  } catch (e) {
    console.error('[LPC][organisations-public] erreur par catégorie :', e && e.message);
    return vide;
  }
});
