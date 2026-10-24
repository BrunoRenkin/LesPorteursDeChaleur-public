// Code de PAGE — « Ils nous font confiance 2 » (page PUBLIQUE, /ils-nous-font-confiance-2), 22/10/2026.
// Adapté de « Ils nous font confiance » (un seul répéteur #mosaique) : trois répéteurs, un par catégorie.
//   #ListeInstitutions : institutions d'accueil   #ListeEcoles : écoles   #ListePartenaires : partenaires
// Chaque répéteur contient l'image #logoInstitution et le texte #nomInsitutition (mêmes ID que la page d'origine).
// Données : backend/organisations-public.web.js, getOrganisationsParCategorie (nom pour toutes les organisations
// ayant donné leur accord, logo seulement s'il existe ; sinon le logo de repli est affiché).

import { getOrganisationsParCategorie } from 'backend/organisations-public.web';

const VERSION = '2026-10-24-a';

// Image affichée quand l'organisation n'a pas de logo.
const LOGO_REPLI = 'https://static.wixstatic.com/media/f1b9fc_142831a2675745c4b34b571a51eda029~mv2.avif';

const EL = { logo: '#logoInstitution', nom: '#nomInsitutition' };
const LISTES = [
  { cle: 'institutions', id: '#ListeInstitutions', sections: ['#sectionListeInstitutions', '#sectionListeIntitutions'] },
  { cle: 'ecoles', id: '#ListeEcoles', sections: ['#sectionListeEcoles'] },
  { cle: 'partenaires', id: '#ListePartenaires', sections: ['#sectionListePartenaires'] },
];

// Texte pour l'attribut ALT : les guillemets droits (") cassent l'attribut HTML, on les remplace par des guillemets typographiques (ouvrant puis fermant).
function pourAlt(t) {
  let ouvert = false;
  return String(t || '').replace(/["“”«»]/g, () => { ouvert = !ouvert; return ouvert ? '“' : '”'; }).replace(/[<>&]/g, ' ').replace(/\s+/g, ' ').trim();
}

function el(id) {
  try { const e = $w(id); return e && e.length !== 0 ? e : null; } catch (err) { return null; }
}

$w.onReady(async () => {
  console.log('[LPC][Organisations2] version du code : ' + VERSION);

  // Dans onItemReady AVANT d'affecter les données.
  const reps = LISTES.map((l) => ({ ...l, rep: el(l.id) }));
  const absents = reps.filter((r) => !r.rep).map((r) => r.id);
  if (absents.length) console.error('[LPC][Organisations2] répéteur(s) introuvable(s) :', absents.join(', '));

  reps.forEach((r) => {
    if (!r.rep || typeof r.rep.onItemReady !== 'function') return;
    r.rep.onItemReady(($item, d) => {
      try {
        $item(EL.logo).src = d.logo || LOGO_REPLI;
        $item(EL.logo).alt = pourAlt(d.nom);
      }
      catch (e) { console.error('[LPC][Organisations2] logo :', e && e.message); }
      try { $item(EL.nom).text = d.nom || ''; }
      catch (e) { /* #nomInsitutition absent */ }
    });
  });

  let res;
  try { res = await getOrganisationsParCategorie(); }
  catch (e) { console.error('[LPC][Organisations2] appel serveur :', e && e.message); res = { ok: false }; }

  reps.forEach((r) => {
    const items = (res && res[r.cle]) || [];
    console.log('[LPC][Organisations2] ' + r.cle + ' reçues :', items.length);
    if (!r.rep) return;
    if (items.length === 0) {
      // Liste vide : on replie la section entière (ID candidats), à défaut le seul répéteur.
      const sec = r.sections.map(el).find((x) => x && typeof x.collapse === 'function');
      try { (sec || r.rep).collapse(); } catch (e) { /* ignore */ }
      if (!sec) console.warn('[LPC][Organisations2] section de ' + r.cle + ' introuvable (' + r.sections.join(', ') + ') : seul le répéteur est replié');
      return;
    }
    r.rep.data = items;
  });
});
