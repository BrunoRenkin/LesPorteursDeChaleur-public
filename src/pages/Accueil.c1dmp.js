// Code de PAGE : Accueil (/).
// 12/10 : compteurs publics (porteurs, institutions, résidents) sous les boutons du hero, valeurs RÉELLES du CMS.
// Éléments TEXTE à créer dans l'éditeur (le chiffre seul ; le libellé « porteurs », « institutions »… est un texte à côté) :
//   #compteurPorteurs  #compteurInstitutions  #compteurResidents
// Un élément absent est ignoré (avertissement en console) ; en cas d'échec du serveur, le texte de l'éditeur reste affiché.
// 16/10 (Bruno) : #promessesDeCartes = « Ensemble, faisons circuler la chaleur des XX cartes promises » (XX = total des cartes promises, porteurs qui écrivent).
// 24/10 (Bruno) : … « par XX bénévoles aux résidents de YY institutions participantes » (bénévoles = porteurs actifs, institutions = YY institutions de type 1, 2 ou 4 hors noms commençant par « Test », r.institutionsActives).
// 31/10 (Bruno) : #compteur = phrase chiffrée écrite dans `.html` ; police, taille et couleur de base = celles de l’éditeur (H3, repris par gabaritEditeur) ; seul « N cartes » est chiffré et en rouge #C61010 (consigne du 31/10 : plus de porteurs, résidents ni institutions) ; signature en italique.

import { getCompteursPublics } from 'backend/porteurs-public.web';

const VERSION = '2026-10-31-f';
const COMPTEURS = [
  { cle: 'porteurs', id: '#compteurPorteurs' },
  { cle: 'institutions', id: '#compteurInstitutions' },
  { cle: 'residents', id: '#compteurResidents' },
];

/** 1234 -> « 1.234 » (point comme séparateur de milliers). */
const formater = (n) => String(Number(n) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const ROUGE = '#C61010';
/** Gabarit repris du contenu posé dans l’éditeur (31/10, Bruno : style H3 réglé dans l’éditeur) : balise de bloc et ouverture de span telles que Wix les rend, sans imposer police, taille ni couleur (le réglage mobile reste celui de l’éditeur). */
function gabaritEditeur(brut) {
  const s = String(brut || '');
  const bloc = s.match(/^\s*<(p|h[1-6])\b[^>]*>/i);
  const span = s.match(/<span\b[^>]*>/i);
  // Wix ajoute lui-même `wixui-rich-text__text` au rendu : la recopier la ferait apparaître deux fois (31/10), on la retire du gabarit
  const sansClasseWix = (tag) => tag.replace(/\sclass="([^"]*)"/i, (m, c) => {
    const k = c.split(/\s+/).filter((x) => x && x !== 'wixui-rich-text__text').join(' ');
    return k ? ' class="' + k + '"' : '';
  });
  return { ouv: bloc ? sansClasseWix(bloc[0].trim()) : '<h3>', fer: bloc ? '</' + bloc[1].toLowerCase() + '>' : '</h3>', span: span ? sansClasseWix(span[0]) : '' };
}

/** « 37 Porteurs de chaleur » en rouge (accord selon le nombre ; les valeurs sont des entiers formatés, rien à échapper). */
const rouge = (n, singulier, pluriel) => '<span style="color:' + ROUGE + ';">' + formater(n) + ' ' + (Number(n) > 1 ? pluriel : singulier) + '</span>';

/** Contenu HTML de #compteur : phrase chiffrée, devise, signature en italique. */
function htmlCompteur(r, g) {
  const enveloppe = (contenu) => g.ouv + g.span + contenu + (g.span ? '</span>' : '') + g.fer;
  const cartes = Number(r.cartes) || 0;
  const phrase = 'La chaleur circule déjà, ' + rouge(cartes, 'carte', 'cartes') + (cartes > 1 ? ' sont déjà promises' : ' est déjà promise');
  return enveloppe(phrase)
    + enveloppe('&nbsp;')   // ligne vide de la consigne du 31/10
    + enveloppe('Parce que la solitude ne connaît pas de saison, la solidarité ne devrait pas en avoir non plus<br><em>Les Porteurs de chaleur</em>');
}

$w.onReady(async () => {
  console.log('[LPC][Accueil] version du code :', VERSION);
  try {
    const r = await getCompteursPublics();
    if (!r || r.ok !== true) { console.warn('[LPC][Accueil] compteurs indisponibles', r); return; }
    COMPTEURS.forEach((c) => {
      let e = null;
      try { e = $w(c.id); } catch (err) { e = null; }
      if (!e || typeof e.type !== 'string') { console.warn('[LPC][Accueil] ' + c.id + ' introuvable : compteur non affiché (à créer dans l’éditeur)'); return; }
      try { e.text = formater(r[c.cle]); } catch (err) { console.warn('[LPC][Accueil] ' + c.id + ' : écriture KO', err && err.message); }
    });
    try {
      const p = $w('#promessesDeCartes');
      if (p && typeof p.type === 'string') p.text = 'Ensemble, faisons circuler la chaleur des ' + formater(r.cartes) + ' cartes promises par ' + formater(r.porteurs) + (Number(r.porteurs) > 1 ? ' bénévoles' : ' bénévole') + ' aux résidents de ' + formater(r.institutionsActives) + (Number(r.institutionsActives) > 1 ? ' institutions participantes' : ' institution participante');
      else console.warn('[LPC][Accueil] #promessesDeCartes introuvable : texte non affiché (à créer dans l’éditeur)');
    } catch (err) { console.warn('[LPC][Accueil] #promessesDeCartes : écriture KO', err && err.message); }
    try {
      let c = null;
      try { c = $w('#compteur'); } catch (err) { c = null; }
      if (!c || typeof c.type !== 'string') {
        // Repli (31/10) : l’ID Velo n’est pas posé sur le texte ; on le retrouve par son contenu et on journalise son ID réel
        c = null;
        try {
          $w('Text').forEach((e) => {
            if (!c && /La chaleur circule/i.test(String(e.text || ''))) {
              c = e;
              console.warn('[LPC][Accueil] #compteur introuvable : repli sur le texte « La chaleur circule », ID réel :', e.id);
            }
          });
        } catch (err) { c = null; }
      }
      if (c && typeof c.type === 'string') {
        const g = gabaritEditeur(c.html);
        console.log('[LPC][Accueil] #compteur gabarit de l’éditeur :', JSON.stringify(g));
        c.html = htmlCompteur(r, g);
      }
      else console.warn('[LPC][Accueil] #compteur introuvable : texte non affiché (à créer dans l’éditeur)');
    } catch (err) { console.warn('[LPC][Accueil] #compteur : écriture KO', err && err.message); }
    console.log('[LPC][Accueil] compteurs', { porteurs: r.porteurs, institutions: r.institutions, institutionsActives: r.institutionsActives, residents: r.residents, cartes: r.cartes });
  } catch (e) {
    console.error('[LPC][Accueil] getCompteursPublics KO :', e);
  }
});
