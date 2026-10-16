// Code de PAGE — « Ils nous font confiance » (page PUBLIQUE, logos des organisations), 16/10/2026.
// Éléments : répéteur #mosaique contenant l'image #logoInstitution et le texte #nomInsitutition.
// Les données viennent de backend/organisations-public.web.js : nom pour toutes les organisations,
// logo seulement si l'organisation a donné son accord ; sinon le logo de repli est affiché.

import { getOrganisationsPubliques } from 'backend/organisations-public.web';

const VERSION = '2026-10-16-a';

// Image affichée quand l'organisation n'a pas de logo (ou pas d'accord pour l'afficher).
const LOGO_REPLI = 'https://static.wixstatic.com/media/f1b9fc_142831a2675745c4b34b571a51eda029~mv2.avif';

const EL = { repeteur: '#mosaique', logo: '#logoInstitution', nom: '#nomInsitutition' };

function el(id) {
  try { const e = $w(id); return e && e.length !== 0 ? e : null; } catch (err) { return null; }
}

$w.onReady(async () => {
  console.log('[LPC][Organisations] version du code : ' + VERSION);

  const rep = el(EL.repeteur);
  if (!rep) { console.error('[LPC][Organisations] répéteur introuvable :', EL.repeteur); return; }

  // Dans onItemReady AVANT d'affecter les données.
  rep.onItemReady(($item, d) => {
    try {
      $item(EL.logo).src = d.logo || LOGO_REPLI;
      $item(EL.logo).alt = d.nom ? 'Logo de ' + d.nom : '';
    }
    catch (e) { console.error('[LPC][Organisations] logo :', e && e.message); }
    try { $item(EL.nom).text = d.nom || ''; }
    catch (e) { /* #nomInsitutition absent */ }
  });

  let res;
  try { res = await getOrganisationsPubliques(); }
  catch (e) { console.error('[LPC][Organisations] appel serveur :', e && e.message); res = { ok: false, items: [] }; }

  const items = (res && res.items) || [];
  console.log('[LPC][Organisations] organisations reçues :', items.length);
  if (items.length === 0) { try { rep.collapse(); } catch (e) { /* ignore */ } return; }
  rep.data = items;
});
