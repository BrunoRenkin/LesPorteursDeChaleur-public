// Formulaire d'inscription (pop-up) : popup système de Wix (Espace Membres).
// 19/11 (Bruno) : on ne crée plus de compte par cette popup. Toute personne sans compte passe par /participer
// (choix du profil, puis page de création de compte : Porteur, Accueillant ou Partenaire). La popup s'ouvre par
// le lien « S'inscrire » de la fenêtre de connexion (seule cible possible) ou sur une page réservée aux membres :
// dans les deux cas, on renvoie vers /participer.
// 18/11 : exception, après une déconnexion depuis une page réservée (drapeau de masterPage.js de moins de 60 s),
// retour à l'accueil.
// ⚠️ Une navigation lancée depuis une popup système n'a jamais été constatée : la console dit si elle est partie.

import wixLocation from 'wix-location-frontend';
import { session } from 'wix-storage-frontend';

const VERSION = '2026-11-19-a';
const P = '[LPC][PopupInscription]';
const CLE_DECONNEXION = 'lpc_redirection_apres_deconnexion';   // même clé que masterPage.js
const DUREE_DRAPEAU_MS = 60000;
const PAGE_APRES_DECONNEXION = '/';
const PAGE_INSCRIPTION = '/participer';

$w.onReady(function () {
  console.log(P + ' version du code : ' + VERSION);
  let drapeau = null;
  try { drapeau = session.getItem(CLE_DECONNEXION); } catch (e) { drapeau = null; }
  let dest = PAGE_INSCRIPTION;
  if (drapeau && Date.now() - Number(drapeau) <= DUREE_DRAPEAU_MS) {
    try { session.removeItem(CLE_DECONNEXION); } catch (e) { /* ignoré */ }
    dest = PAGE_APRES_DECONNEXION;
    console.log(P + ' ouverte juste après une déconnexion : retour vers ' + dest);
  } else {
    console.log(P + ' inscription par la popup désactivée : renvoi vers ' + dest);
  }
  try {
    wixLocation.to(dest);
  } catch (e) {
    console.warn(P + ' redirection impossible depuis la popup :', e && e.message);
  }
});
