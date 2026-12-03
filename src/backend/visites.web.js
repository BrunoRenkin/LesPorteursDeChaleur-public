import { Permissions, webMethod } from 'wix-web-module';
import { exigerAdmin, journaliser } from 'backend/lpc-acces';
import { donneesAdmin, enregistrerVisite, annulerVisite, VERSION_VISITES } from 'backend/visites';

/*
 *  backend/visites.web.js — page /adminvisites (prototype du 03/12/2026). Règles et données : backend/visites.js.
 *  Chaque méthode appelle exigerAdmin() en premier ; chaque écriture est journalisée (comptes seulement, aucun nom).
 *  Le site n'envoie aucune invitation : il marque la visite à transmettre, le script Google fait le reste.
 */

const REFUSE = { ok: false, refuse: true };

async function pourAdmin(action, fn) {
  let admin;
  try { admin = await exigerAdmin(action); } catch (e) { if (e && e.message === 'acces-refuse') return REFUSE; throw e; }
  try { return await fn(admin); } catch (e) {
    console.error('[LPC][Visites] version ' + VERSION_VISITES + ' ; ' + action + ' KO :', e && (e.message || e));
    return { ok: false, reason: 'erreur' };
  }
}

export const adminVisitesDonnees = webMethod(Permissions.SiteMember, () => pourAdmin('visites:liste', async () => Object.assign({ ok: true }, await donneesAdmin())));

export const adminVisiteEnregistrer = webMethod(Permissions.SiteMember, (p) => pourAdmin('visites:enregistrer', async (admin) => {
  const r = await enregistrerVisite(p);
  if (r.ok) await journaliser(admin, 'visites:' + (r.statut === 'a-envoyer' ? 'envoyer' : 'brouillon'), r.id, r.participants + ' participant(s)');
  return r;
}));

export const adminVisiteAnnuler = webMethod(Permissions.SiteMember, (p) => pourAdmin('visites:annuler', async (admin) => {
  const id = String((p && p.id) || '');
  const r = await annulerVisite(id);
  if (r.ok && !r.deja) await journaliser(admin, 'visites:annuler', id, r.transmise ? 'transmise à Google' : 'brouillon');
  return r;
}));
