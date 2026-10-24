import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';

/*
 *  backend/porteurs-public.web.js — page PUBLIQUE « Les porteurs » (mosaïque des visages).
 *  version du code : 2026-10-16-c  (-c : cartes = somme des nbResidentsMax des porteurs actifs qui cochent « Écrire », Bruno 16/10 ; -b : compteur cartes ; -a : porteurs avec consentement photo sans photo renvoyés, logo affiché)
 *    getPorteursMosaique()   prénoms des membres Porteur ayant le consentement image (avec leur photo, ou photo = null),
 *                            dans un ORDRE ALÉATOIRE à chaque appel
 *    getCompteursPublics()   (12/10) ENTIERS pour les compteurs de la page d'accueil : porteurs, institutions, résidents, cartes (16/10)
 *                            (aucune donnée personnelle, aucun identifiant)
 *
 *  SÉCURITÉ / RGPD (Bruno, 02/10 : prénom seul)
 *   - Appelable par tout visiteur (Permissions.Anyone) : la méthode ne renvoie QUE { photo, prenom }.
 *     Jamais d'identifiant de fiche (les _id renvoyés sont des numéros d'ordre), jamais d'e-mail ni d'autre champ.
 *   - Lecture en direct : décocher le consentement image (ou le retirer en admin) fait disparaître la photo
 *     au chargement suivant.
 *   - suppressAuth : `Membres` est en Admin only.
 */

const VERSION = '2026-10-24-a';

// Même définition que le back-office : « Écrire une carte » dans les capacités du membre.
const ecrit = (caps) => asArr(caps).some((c) => c && sansAccents(c.capacite).includes('ecrire'));
const STATUT = 'porteur';
const TYPES_INSTITUTION = ["institution de soins ou d'hebergement", 'pouvoir public / collectivite', 'association / asbl'];   // types 1, 2 et 4 (colonne ordre), libellés sans accents
const LIMITE = 1000;

const asArr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Mélange de Fisher-Yates (copie, ne modifie pas la liste d'origine). */
function melanger(liste) {
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const getPorteursMosaique = webMethod(Permissions.Anyone, async () => {
  try {
    const rows = (await wixData.query('Membres')
      .eq('consentement_photo', true)
      .include('type')
      .limit(LIMITE)
      .find({ suppressAuth: true })).items;

    // Contrôle STRICT en JS (02/10) : une photo absente ou invalide n'est pas une photo.
    // 16/10 (Bruno) : un porteur qui a donné son consentement photo apparaît même sans photo (photo = null) ;
    // la page affiche alors le logo à la place de la photo.
    const photoValide = (p) => typeof p === 'string' && /^(wix:image:\/\/|wix:\/\/|https?:\/\/)\S{8,}/.test(p.trim());
    const porteurs = rows.filter((r) => r.consentement_photo === true
      && asArr(r.type).some((t) => t && sansAccents(t.statut) === STATUT));
    const sansPhoto = porteurs.filter((r) => !photoValide(r.photo));
    if (sansPhoto.length) {
      console.log('[LPC][porteurs-public] consentement sans photo valide (logo affiché) :', sansPhoto.length,
        sansPhoto.filter((r) => r.photo).map((r) => r._id + ' => ' + JSON.stringify(r.photo)).join(' | '));
    }
    const items = melanger(porteurs).map((r, i) => ({
      _id: 'p' + i,                                  // numéro d'ordre : jamais l'identifiant du membre
      photo: photoValide(r.photo) ? r.photo.trim() : null,
      prenom: String(r.prenom || '').trim().slice(0, 60),
    }));
    console.log('[LPC][porteurs-public] version', VERSION, '· éligibles :', items.length,
      '· avec photo :', items.filter((i) => i.photo).length, '/ lus :', rows.length);
    return { ok: true, items };
  } catch (e) {
    console.error('[LPC][porteurs-public] erreur :', e && e.message);
    return { ok: false, items: [] };
  }
});

/**
 * Compteurs de la page d'accueil (Bruno, 12/10 : chiffres RÉELS du CMS). Définitions décidées par Bruno :
 *   porteurs     = membres ayant le statut Porteur (fiches actives)
 *   institutions = organisations (lieux d'accueil ET partenaires)
 *   residents    = résidents ACTIFS seulement
 * Ne renvoie que trois entiers : ni noms, ni identifiants, ni détail par organisation.
 */
export const getCompteursPublics = webMethod(Permissions.Anyone, async () => {
  try {
    const [membres, organisations, residents] = await Promise.all([
      wixData.query('Membres').include('type', 'capacites').limit(LIMITE).find({ suppressAuth: true }),
      wixData.query('Organisations').include('types').limit(LIMITE).find({ suppressAuth: true }),
      wixData.query('Residents').limit(LIMITE).find({ suppressAuth: true }),
    ]);
    const porteursActifs = membres.items.filter((m) => m.actif !== false
      && asArr(m.type).some((t) => t && sansAccents(t.statut) === STATUT));
    const porteurs = porteursActifs.length;
    // 16/10 (Bruno) : cartes promises = somme des nbResidentsMax des porteurs actifs qui cochent « Écrire » (un total renseigné)
    const cartes = porteursActifs.filter((m) => ecrit(m.capacites))
      .reduce((n, m) => n + (Number(m.nbResidentsMax) || 0), 0);
    const institutions = organisations.items.length;
    const residentsActifs = residents.items.filter((r) => r.actif !== false);
    const nbResidents = residentsActifs.length;
    // 24/10 (Bruno) : institutions « participantes » = organisations de type 1, 2 ou 4 (Institution de soins, Pouvoir public, Association) avec au moins un résident actif
    const orgAvecResident = new Set(residentsActifs.map((r) => (r.organisation_id && r.organisation_id._id) || r.organisation_id).filter(Boolean));
    const institutionsActives = organisations.items.filter((o) => orgAvecResident.has(o._id)
      && asArr(o.types).some((t) => t && TYPES_INSTITUTION.includes(sansAccents(t.type)))).length;
    console.log('[LPC][porteurs-public] compteurs · version', VERSION, '·', porteurs, 'porteurs,', institutions, 'institutions (dont', institutionsActives, 'de type 1/2/4 avec résident),', nbResidents, 'résidents,', cartes, 'cartes');
    return { ok: true, porteurs, institutions, institutionsActives, residents: nbResidents, cartes };
  } catch (e) {
    console.error('[LPC][porteurs-public] compteurs KO :', e && e.message);
    return { ok: false };
  }
});
