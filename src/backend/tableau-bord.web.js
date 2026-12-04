import { Permissions, webMethod } from 'wix-web-module';
import { exigerAdmin } from 'backend/lpc-acces';
import { lireTableau, VERSION_TABLEAU } from 'backend/tableau-bord';

/*
 *  backend/tableau-bord.web.js — page /admintableaudebord (04/12/2026). Lecture seule, réservée aux admins.
 *  exigerAdmin() passe AVANT toute lecture : connaître l'adresse de la page ne donne accès à aucun chiffre.
 */
export const adminTableauBord = webMethod(Permissions.SiteMember, async () => {
  try { await exigerAdmin('tableau-bord:lire'); } catch (e) { if (e && e.message === 'acces-refuse') return { ok: false, refuse: true }; throw e; }
  try { return await lireTableau(); } catch (e) {
    console.error('[LPC][Tableau] version ' + VERSION_TABLEAU + ' ; lecture KO :', e && (e.message || e));
    return { ok: false, reason: 'erreur' };
  }
});
