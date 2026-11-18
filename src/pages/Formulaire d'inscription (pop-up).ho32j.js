// Formulaire d'inscription (pop-up) : popup système de Wix (Espace Membres).
// 18/11 (Bruno) : après une déconnexion depuis une page réservée aux membres (/mon-profil…), Wix reste sur la page
// et ouvre cette popup au lieu de suivre la redirection vers l'accueil lancée par masterPage.js (onLogout).
// Si masterPage.js a posé le drapeau de déconnexion il y a moins de 60 s, on quitte la popup pour l'accueil.
// Sans drapeau (visiteur arrivé directement sur une page réservée), la popup reste normale.

import wixLocation from 'wix-location-frontend';
import { session } from 'wix-storage-frontend';

const VERSION = '2026-11-18-a';
const P = '[LPC][PopupInscription]';
const CLE_DECONNEXION = 'lpc_redirection_apres_deconnexion';   // même clé que masterPage.js
const DUREE_DRAPEAU_MS = 60000;
const PAGE_APRES_DECONNEXION = '/';

$w.onReady(function () {
  console.log(P + ' version du code : ' + VERSION);
  let drapeau = null;
  try { drapeau = session.getItem(CLE_DECONNEXION); } catch (e) { drapeau = null; }
  if (!drapeau || Date.now() - Number(drapeau) > DUREE_DRAPEAU_MS) return;
  try { session.removeItem(CLE_DECONNEXION); } catch (e) { /* ignoré */ }
  console.log(P + ' ouverte juste après une déconnexion : retour vers ' + PAGE_APRES_DECONNEXION);
  wixLocation.to(PAGE_APRES_DECONNEXION);
});
