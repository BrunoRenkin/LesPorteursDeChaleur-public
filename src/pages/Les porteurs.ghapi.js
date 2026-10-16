// Code de PAGE — « Les porteurs » (page PUBLIQUE, mosaïque des visages), décidé par Bruno le 02/10/2026.
// Éléments : répéteur #mosaique (grille) contenant l'image #photo et le texte #prenom ;
// texte #vide (facultatif), affiché seulement s'il n'y a aucune photo.
// Les données viennent de backend/porteurs-public.web.js : ordre aléatoire à chaque chargement,
// prénom + photo seulement, membres Porteur ayant le consentement image.
// 16/10 (Bruno) : sans photo, le LOGO est affiché à la place et le prénom passe en noir (classe lpc-prenom-noir).

import { getPorteursMosaique } from 'backend/porteurs-public.web';

const VERSION = '2026-10-16-a';

// Logo affiché à la place de la photo (porteur avec consentement mais sans photo).
// Fichier : Logo-Les-Porteurs-de-Chaleur-rouge-fond-blanc-carré.svg, téléversé dans le Media Manager de Wix.
// Vide = pas de logo : la photo n'est pas remplacée.
const LOGO_URL = 'https://static.wixstatic.com/shapes/b5dab0_13575a9d41ec46f9aa54beb6889c15f6.svg';
const CLASSE_NOM_NOIR = 'lpc-prenom-noir';

const EL = { repeteur: '#mosaique', photo: '#photo', prenom: '#prenom', vide: '#vide' };

function el(id) {
  try { const e = $w(id); return e && e.length !== 0 ? e : null; } catch (err) { return null; }
}

$w.onReady(async () => {
  console.log('[LPC][Porteurs] version du code : ' + VERSION);

  const rep = el(EL.repeteur);
  if (!rep) { console.error('[LPC][Porteurs] répéteur introuvable :', EL.repeteur); return; }

  const vide = el(EL.vide);
  if (vide) { try { vide.collapse(); } catch (e) { /* ignore */ } }

  if (!LOGO_URL) console.warn('[LPC][Porteurs] LOGO_URL vide : pas de logo pour les porteurs sans photo');

  // Dans onItemReady AVANT d'affecter les données.
  rep.onItemReady(($item, d) => {
    const avecPhoto = !!d.photo;
    try {
      if (avecPhoto || LOGO_URL) {
        $item(EL.photo).src = avecPhoto ? d.photo : LOGO_URL;
        $item(EL.photo).alt = d.prenom ? 'Porteur de chaleur : ' + d.prenom : 'Porteur de chaleur';
      }
    }
    catch (e) { console.error('[LPC][Porteurs] image :', e && e.message); }
    try {
      const nom = $item(EL.prenom);
      nom.text = d.prenom || '';
      // Le nom passe en noir quand c'est le logo (classe posée par le code, les styles inline ne sont pas rendus).
      if (nom.customClassList) {
        if (avecPhoto) nom.customClassList.remove(CLASSE_NOM_NOIR);
        else nom.customClassList.add(CLASSE_NOM_NOIR);
      }
    }
    catch (e) { /* #prenom absent : mosaïque sans nom */ }
  });

  let res;
  try { res = await getPorteursMosaique(); }
  catch (e) { console.error('[LPC][Porteurs] appel serveur :', e && e.message); res = { ok: false, items: [] }; }

  const items = (res && res.items) || [];
  console.log('[LPC][Porteurs] photos reçues :', items.length);
  if (items.length === 0) {
    try { rep.collapse(); } catch (e) { /* ignore */ }
    if (vide) { try { vide.expand(); } catch (e) { /* ignore */ } }
    return;
  }
  rep.data = items;
});
