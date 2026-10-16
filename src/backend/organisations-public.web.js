import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';

/*
 *  backend/organisations-public.web.js — page PUBLIQUE « Ils nous font confiance » (logos des organisations).
 *  version du code : 2026-10-16-a
 *    getOrganisationsPubliques()   { nom, logo } pour chaque organisation, dans un ORDRE ALÉATOIRE à chaque appel
 *
 *  RÈGLES (16/10, Bruno)
 *   - seules les organisations ayant donné leur accord (consentement_logo = true) sont renvoyées ;
 *   - le LOGO n'est renvoyé que si l'organisation a uploadé un logo valide ; sinon logo = null et la page affiche l'image par défaut.
 *   - aucun identifiant, aucun e-mail, aucune adresse, aucun autre champ.
 *   - suppressAuth : `Organisations` est en Admin only.
 */

const VERSION = '2026-10-16-a';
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
