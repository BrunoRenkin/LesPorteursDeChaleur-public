// Logique de la page « AdminTableaudeBord » (/admintableaudebord, 04/12/2026). Le fichier de la page ne contient que :
//   import { demarrerTableau } from 'public/admin-tableau';
//   $w.onReady(() => demarrerTableau($w));
// Sections de la page : Header et NavAdmin (section globale Navigation), conservées telles quelles ; #Hero, qui contient l'élément
// personnalisé #tableau (balise « lpc-tableau », fichier public/custom-elements/lpc-tableau.js), seul élément à poser.
// La page ne décide de rien : le serveur contrôle les droits (backend/tableau-bord.web.js).
import { authentication } from 'wix-members-frontend';
import wixLocation from 'wix-location';
import { adminTableauBord } from 'backend/tableau-bord.web';
import { cablerNavigationAdmin } from 'public/admin-nav';

const VERSION = '2026-12-06-a';   // 06/12 a : navigation par le module commun public/admin-nav.js (boutons « Visites » et « Tableau de bord ») ; 04/12 b : section Navigation câblée comme sur les autres pages admin
const IDS = ['#tableau', '#Tableau', '#lpcTableau', '#customElement1'];
export async function demarrerTableau($w) {
  console.log('[LPC][AdminTableau] version du code :', VERSION);
  const un = (id) => { try { const e = $w(id); return e && typeof e.type === 'string' ? e : null; } catch (e) { return null; } };
  try { cablerNavigationAdmin($w, 'tableau', '[LPC][AdminTableau]'); } catch (e) { console.error('[LPC][AdminTableau] navigation KO :', e); }
  if (!authentication.loggedIn()) { wixLocation.to('/participer'); return; }
  const el = IDS.map(un).find((e) => e && typeof e.setAttribute === 'function');
  if (!el) { console.error('[LPC][AdminTableau] élément personnalisé introuvable (ID attendu : #tableau, balise « lpc-tableau », dans la section #Hero)'); return; }
  const envoyer = (etat) => el.setAttribute('etat', JSON.stringify(etat));
  try {
    const r = await adminTableauBord();
    if (r && r.refuse) { wixLocation.to('/'); return; }
    if (!r || !r.ok) {
      envoyer({ erreur: r && r.reason === 'vide' ? 'Aucun chiffre reçu pour le moment.' : 'Le tableau de bord n\'a pas pu être chargé. Rechargez la page.' });
      return;
    }
    console.log('[LPC][AdminTableau] jours :', r.donnees.lignes.length, '| backend', r.version);
    envoyer({ donnees: r.donnees });
  } catch (e) {
    console.error('[LPC][AdminTableau] chargement KO :', e);
    envoyer({ erreur: 'Le tableau de bord n\'a pas pu être chargé. Rechargez la page.' });
  }
}
