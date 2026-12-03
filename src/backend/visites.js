import wixData from 'wix-data';

/*
 *  backend/visites.js — VISITES de lecture en institution (prototype du 03/12/2026, demande de Bruno).
 *
 *  Module backend ordinaire (.js, PAS .web.js) : rien n'est appelable depuis le navigateur. Utilisé par
 *    - visites.web.js      : page /adminvisites (chaque méthode passe par exigerAdmin)
 *    - http-functions.js   : échange avec le script Google « Visites » (secret LPC_SECRET_VISITES)
 *    - mon-profil.web.js   : « Mes visites » du Porteur connecté
 *
 *  Déroulement : l'admin crée une visite et choisit des Porteurs (brouillon) ; « Envoyer » la marque à transmettre ;
 *  le script Google la lit, crée l'événement, invite, puis rapporte les réponses ici. Le site n'envoie rien lui-même.
 *
 *  Collections (droits Admin uniquement) :
 *    Visites               statut : brouillon | a-envoyer | envoyee | annulee ; `revision` augmente à chaque enregistrement
 *    Visites_Participants  statut : a-inviter | invite | oui | non | peut-etre | retire (une ligne par Porteur et par visite, jamais supprimée)
 *
 *  Données personnelles : le script ne reçoit que l'adresse e-mail des invités ; jamais de nom de résident, de chambre ni d'infosimportantes.
 *  MODE TEST (défini dans le script) : le serveur ne transmet que les adresses de la liste de test ; les autres ne quittent pas le site.
 */

export const VERSION_VISITES = '2026-12-03-a';

const SA = { suppressAuth: true };
const COL_VISITES = 'Visites';
const COL_PARTICIPANTS = 'Visites_Participants';
const LIMITE = 1000;
const FUSEAU = 'Europe/Brussels';
const CONTACT = 'lesporteursdechaleur@gmail.com';
const INVITES = ['invite', 'oui', 'non', 'peut-etre'];   // une invitation Google est partie
const REPONSES_GOOGLE = { accepted: 'oui', declined: 'non', tentative: 'peut-etre', needsAction: 'invite' };
const DUREE_MAX_MS = 12 * 3600 * 1000;
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const clean = (s, m) => (typeof s === 'string' ? s.trim().slice(0, m) : '');
const asArr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
const idsOf = (r) => asArr(r).map((x) => (typeof x === 'string' ? x : x && x._id)).filter(Boolean);
const idDe = (r) => idsOf(r)[0] || '';
const libelles = (refs, champ) => asArr(refs).map((r) => r && r[champ]).filter(Boolean);
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const deux = (n) => String(n).padStart(2, '0');

/* ---------- dates (saisie et affichage en heure belge, stockage en UTC) ---------- */

function partiesBruxelles(d) {
  const p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: FUSEAU, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(d).forEach((x) => { p[x.type] = Number(x.value); });
  return p;
}
const decalage = (t) => { const p = partiesBruxelles(new Date(t)); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000; };

/** '2026-12-10' + '14:00' (heure belge) -> Date ; null si la saisie est invalide. */
export function versDate(jour, heure) {
  const j = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(jour || ''));
  const h = /^(\d{2}):(\d{2})$/.exec(String(heure || ''));
  if (!j || !h || Number(h[1]) > 23 || Number(h[2]) > 59) return null;
  const naif = Date.UTC(Number(j[1]), Number(j[2]) - 1, Number(j[3]), Number(h[1]), Number(h[2]));
  if (new Date(naif).getUTCDate() !== Number(j[3])) return null;   // 31 février
  let t = naif - decalage(naif);
  t = naif - decalage(t);   // passage à l'heure d'été ou d'hiver
  return new Date(t);
}
const jourSaisie = (d) => { const p = partiesBruxelles(d); return p.year + '-' + deux(p.month) + '-' + deux(p.day); };
const heureSaisie = (d) => { const p = partiesBruxelles(d); return deux(p.hour) + ':' + deux(p.minute); };

/** « jeudi 10 décembre 2026, de 14:00 à 15:30 » */
export function quand(debut, fin) {
  const p = partiesBruxelles(debut);
  const semaine = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  return JOURS[semaine] + ' ' + (p.day === 1 ? '1er' : p.day) + ' ' + MOIS[p.month - 1] + ' ' + p.year + ', de ' + heureSaisie(debut) + ' à ' + heureSaisie(fin);
}

/* ---------- lectures communes ---------- */

const trouver = async (q) => (await q.limit(LIMITE).find(SA)).items;
const idParticipant = (visite, porteur) => String(visite).replace(/-/g, '').slice(0, 16) + '-' + String(porteur).replace(/-/g, '').slice(0, 16);   // une seule ligne possible par visite et Porteur
const adresseDe = (o) => clean(o && o.adresse, 200) || clean(o && o.localite, 80);
const idGoogle = (visite) => 'lpc' + String(visite).replace(/-/g, '').toLowerCase();   // identifiant d'événement fixe : un second passage ne crée pas de doublon

async function participantsDe(idsVisites) {
  if (!idsVisites.length) return new Map();
  const par = new Map(idsVisites.map((id) => [id, []]));
  for (let i = 0; i < idsVisites.length; i += 50) {
    (await trouver(wixData.query(COL_PARTICIPANTS).hasSome('visite', idsVisites.slice(i, i + 50)))).forEach((p) => { const l = par.get(idDe(p.visite)); if (l) l.push(p); });
  }
  return par;
}
async function parIds(col, ids) {
  const uniques = [...new Set(ids.filter(Boolean))];
  const out = new Map();
  for (let i = 0; i < uniques.length; i += 50) (await trouver(wixData.query(col).hasSome('_id', uniques.slice(i, i + 50)))).forEach((x) => out.set(x._id, x));
  return out;
}

/* ---------- page /adminvisites ---------- */

/** Porteurs invitables : fiche active, statut Porteur, adresse e-mail. */
async function porteursInvitables() {
  const membres = await trouver(wixData.query('Membres').include('type', 'capacites', 'disponibilites'));
  return membres.filter((m) => m.actif !== false && m.email && libelles(m.type, 'statut').some((s) => sansAccents(s) === 'porteur'));
}

export async function donneesAdmin(maintenant = new Date()) {
  const [visites, orgs, porteurs] = await Promise.all([
    trouver(wixData.query(COL_VISITES).descending('debut')),
    trouver(wixData.query('Organisations')),
    porteursInvitables(),
  ]);
  const parVisite = await participantsDe(visites.map((v) => v._id));
  const orgPar = new Map(orgs.map((o) => [o._id, o]));
  const nomDe = new Map(porteurs.map((m) => [m._id, ((m.prenom || '') + ' ' + (m.nom || '')).trim() || m.email]));
  const invitations = new Map();   // Porteur -> nombre de visites où il a été invité ou accepté
  const actives = new Set(visites.filter((v) => v.statut !== 'annulee').map((v) => v._id));
  parVisite.forEach((liste, id) => { if (actives.has(id)) liste.forEach((p) => { if (INVITES.includes(p.statut)) { const c = invitations.get(idDe(p.porteur)) || { invite: 0, oui: 0 }; c.invite++; if (p.statut === 'oui') c.oui++; invitations.set(idDe(p.porteur), c); } }); });

  return {
    version: VERSION_VISITES,
    visites: visites.filter((v) => v.debut && v.fin).map((v) => {
      const debut = new Date(v.debut), fin = new Date(v.fin);
      const participants = (parVisite.get(v._id) || []).filter((p) => p.statut !== 'retire')
        .map((p) => ({ id: idDe(p.porteur), nom: nomDe.get(idDe(p.porteur)) || '(fiche supprimée ou inactive)', statut: p.statut }))
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      const n = (s) => participants.filter((p) => p.statut === s).length;
      return {
        id: v._id, organisation: idDe(v.organisation), organisme: (orgPar.get(idDe(v.organisation)) || {}).nom || '(organisme supprimé)',
        date: jourSaisie(debut), debut: heureSaisie(debut), fin: heureSaisie(fin), quand: quand(debut, fin), tri: debut.getTime(), passee: fin < maintenant,
        places: Number(v.places) || 0, objet: v.objet || '', infos: v.infos || '', statut: v.statut || 'brouillon', attente: v.aSynchroniser === true,
        synchro: v.synchro || '', synchroQuand: v.synchroDate ? jourSaisie(new Date(v.synchroDate)).split('-').reverse().join('/') + ' ' + heureSaisie(new Date(v.synchroDate)) : '',
        participants, oui: n('oui'), non: n('non'), peutEtre: n('peut-etre'), sansReponse: n('invite'), aInviter: n('a-inviter'),
      };
    }),
    organisations: orgs.map((o) => ({ id: o._id, nom: o.nom || '(sans nom)', adresse: adresseDe(o) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    porteurs: porteurs.map((m) => {
      const caps = libelles(m.capacites, 'capacite').map(sansAccents);
      const c = invitations.get(m._id) || { invite: 0, oui: 0 };
      return {
        id: m._id, nom: nomDe.get(m._id), localite: m.localite || '', dispos: libelles(m.disponibilites, 'disponibilite'),
        caps: [['lecture', 'Lire'], ['activite', 'Activité'], ['talent', 'Talent'], ['transport', 'Transport'], ['ecrire', 'Écrire']].filter(([r]) => caps.some((x) => x.includes(r))).map(([, l]) => l),
        invite: c.invite, oui: c.oui,
      };
    }).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
  };
}

/**
 * Crée ou modifie une visite. p = { id?, organisation, date, debut, fin, places, objet, infos, participants: [id], envoyer }
 * Une visite déjà transmise à Google est toujours retransmise (les invités reçoivent la mise à jour).
 */
export async function enregistrerVisite(p, maintenant = new Date()) {
  const refus = (reason) => ({ ok: false, reason });
  const data = p || {};
  const existante = data.id ? await wixData.get(COL_VISITES, String(data.id), SA) : null;
  if (data.id && !existante) return refus('visite-introuvable');
  if (existante && existante.statut === 'annulee') return refus('visite-annulee');
  const envoyer = data.envoyer === true || Boolean(existante && existante.statut !== 'brouillon');

  const org = data.organisation ? await wixData.get('Organisations', String(data.organisation), SA) : null;
  if (!org) return refus('organisme');
  const debut = versDate(data.date, data.debut), fin = versDate(data.date, data.fin);
  if (!debut || !fin) return refus('date');
  if (fin <= debut || fin - debut > DUREE_MAX_MS) return refus('horaire');
  if (envoyer && debut <= maintenant) return refus('date-passee');
  const places = Math.round(Number(data.places));
  if (!(places >= 1 && places <= 50)) return refus('places');
  const choisis = [...new Set(asArr(data.participants).map(String))];
  if (choisis.length > 100) return refus('trop-de-participants');
  if (choisis.length) {
    const permis = new Set((await porteursInvitables()).map((m) => m._id));
    const dejaLa = new Set(existante ? (await participantsDe([existante._id])).get(existante._id).map((x) => idDe(x.porteur)) : []);
    if (choisis.some((id) => !permis.has(id) && !dejaLa.has(id))) return refus('participant-invalide');
  }
  if (envoyer && !choisis.length && !(existante && existante.statut !== 'brouillon')) return refus('aucun-participant');

  const objet = clean(data.objet, 80) || 'Lecture';
  const champs = {
    title: objet + ' · ' + (org.nom || '') + ' · ' + data.date, organisation: org._id, debut, fin, places, objet, infos: clean(data.infos, 1000),
    revision: (Number(existante && existante.revision) || 0) + 1,
    statut: envoyer ? 'a-envoyer' : 'brouillon', aSynchroniser: envoyer,
  };
  const visite = existante
    ? await wixData.update(COL_VISITES, Object.assign({}, existante, champs, envoyer ? { aSynchroniser: false } : {}), SA)
    : await wixData.insert(COL_VISITES, Object.assign({}, champs, { aSynchroniser: false }), SA);

  // Participants d'abord, transmission ensuite : le script ne doit pas lire une liste à moitié écrite
  const actuels = new Map(((await participantsDe([visite._id])).get(visite._id) || []).map((x) => [idDe(x.porteur), x]));
  const ecrire = [];
  choisis.forEach((porteur) => {
    const x = actuels.get(porteur);
    if (!x) ecrire.push({ _id: idParticipant(visite._id, porteur), title: champs.title, visite: visite._id, porteur, statut: 'a-inviter' });
    else if (x.statut === 'retire') ecrire.push(Object.assign({}, x, { statut: 'a-inviter', dateReponse: null }));
  });
  actuels.forEach((x, porteur) => { if (!choisis.includes(porteur) && x.statut !== 'retire') ecrire.push(Object.assign({}, x, { statut: 'retire' })); });
  if (ecrire.length) {
    const r = await wixData.bulkSave(COL_PARTICIPANTS, ecrire, SA);
    if (r && r.errors && r.errors.length) { console.error('[LPC][Visites] participants non enregistrés :', r.errors.length); return { ok: false, reason: 'participants-ko', id: visite._id }; }
  }
  if (envoyer) await wixData.update(COL_VISITES, Object.assign({}, visite, { aSynchroniser: true }), SA);
  return { ok: true, id: visite._id, statut: champs.statut, participants: choisis.length };
}

/** Annule une visite. Jamais transmise à Google : simple changement de statut ; sinon le script supprime l'événement et prévient les invités. */
export async function annulerVisite(id) {
  const v = id ? await wixData.get(COL_VISITES, String(id), SA) : null;
  if (!v) return { ok: false, reason: 'visite-introuvable' };
  if (v.statut === 'annulee') return { ok: true, deja: true };
  const transmise = v.statut !== 'brouillon';
  await wixData.update(COL_VISITES, Object.assign({}, v, { statut: 'annulee', revision: (Number(v.revision) || 0) + 1, aSynchroniser: transmise }), SA);
  return { ok: true, transmise };
}

/* ---------- échange avec le script Google ---------- */

/** Texte de l'invitation (lu par les Porteurs) : institution, date, lieu, infos pratiques. */
export function evenement(v, org, debut, fin) {
  const nom = (org && org.nom) || '';
  const adresse = adresseDe(org);
  const places = Number(v.places) || 0;
  return {
    titre: 'Les Porteurs de Chaleur : ' + (v.objet || 'Lecture').toLowerCase() + ', ' + nom,
    lieu: [nom, adresse].filter(Boolean).join(', '),
    description: ['Bonjour,', '', 'Les Porteurs de Chaleur te proposent une visite.', '',
      'Activité : ' + (v.objet || 'Lecture'), 'Établissement : ' + nom].concat(adresse ? ['Adresse : ' + adresse] : [])
      .concat(['Date : ' + quand(debut, fin), 'Nombre de Porteurs souhaité : ' + places])
      .concat(v.infos ? ['', 'Infos pratiques :', v.infos] : [])
      .concat(['', 'Merci de répondre Oui, Non ou Peut-être à cette invitation.', 'Une question ? ' + CONTACT, '', 'L\'équipe des Porteurs de chaleur']).join('\n'),
    debut: debut.toISOString(), fin: fin.toISOString(), fuseau: FUSEAU,
  };
}

const modeDe = (p) => (p && p.mode === 'reel' ? 'reel' : 'test');   // tout ce qui n'est pas explicitement « reel » est un test
const adressesTest = (p) => new Set(asArr(p && p.adresses).map((x) => String(x).trim().toLowerCase()).filter(Boolean));

/** Visites à transmettre et visites à venir dont les réponses sont à relever. */
export async function lirePourGoogle(p, maintenant = new Date()) {
  const mode = modeDe(p);
  const permis = adressesTest(p);
  const aFaire = await trouver(wixData.query(COL_VISITES).eq('aSynchroniser', true));
  const suivies = (await trouver(wixData.query(COL_VISITES).eq('statut', 'envoyee').ge('fin', new Date(maintenant.getTime() - 24 * 3600 * 1000)))).filter((v) => v.googleId && !v.aSynchroniser);
  const parVisite = await participantsDe(aFaire.map((v) => v._id));
  const tousParticipants = [...parVisite.values()].flat();
  const membres = await parIds('Membres', tousParticipants.map((x) => idDe(x.porteur)));
  const orgs = await parIds('Organisations', aFaire.map((v) => idDe(v.organisation)));
  const emailDe = (x) => String((membres.get(idDe(x.porteur)) || {}).email || '').trim().toLowerCase();

  const visites = [];
  for (const v of aFaire) {
    const liste = parVisite.get(v._id) || [];
    const base = { id: v._id, googleId: v.googleId || idGoogle(v._id), revision: Number(v.revision) || 0 };
    // Garde-fou : en mode test, ne jamais toucher à une visite dont de vrais Porteurs ont déjà reçu l'invitation (ils recevraient une annulation)
    if (mode === 'test' && liste.some((x) => INVITES.includes(x.statut) && !permis.has(emailDe(x)))) { visites.push(Object.assign(base, { action: 'ignorer' })); continue; }
    if (v.statut === 'annulee') { visites.push(Object.assign(base, { action: 'annuler' })); continue; }
    const org = orgs.get(idDe(v.organisation));
    const emails = [...new Set(liste.filter((x) => x.statut !== 'retire').map(emailDe).filter(Boolean))];
    const invites = mode === 'test' ? emails.filter((e) => permis.has(e)) : emails;
    visites.push(Object.assign(base, { action: 'publier', evenement: evenement(v, org, new Date(v.debut), new Date(v.fin)), invites, nonInvites: emails.length - invites.length }));
  }
  return { ok: true, version: VERSION_VISITES, mode, visites, suivies: suivies.map((v) => ({ id: v._id, googleId: v.googleId })) };
}

/**
 * Résultats du script. p = { mode, resultats: [{ id, revision, action, ok, erreur, googleId, invites: [email], nonInvites }],
 *                            reponses: [{ id, etats: [{ email, reponse }], absent }] }
 */
export async function ecrireDepuisGoogle(p, maintenant = new Date()) {
  const mode = modeDe(p);
  let visites = 0, reponses = 0;
  for (const r of asArr(p && p.resultats).slice(0, 200)) {
    const v = r && r.id ? await wixData.get(COL_VISITES, String(r.id), SA) : null;
    if (!v) continue;
    const aJour = (Number(v.revision) || 0) === Number(r.revision);   // modifiée pendant le passage : elle reste à transmettre
    const maj = Object.assign({}, v, { synchroDate: maintenant });
    if (r.action === 'ignorer') maj.synchro = 'Non transmis : le script est en mode test et de vrais Porteurs sont déjà invités à cette visite';
    else if (!r.ok) maj.synchro = 'Erreur Google, nouvel essai au prochain passage : ' + clean(String(r.erreur || ''), 250);
    else {
      maj.googleId = clean(String(r.googleId || ''), 100) || v.googleId;
      if (aJour) maj.aSynchroniser = false;
      if (r.action === 'annuler') maj.synchro = 'Visite annulée dans l\'agenda';
      else {
        if (v.statut === 'a-envoyer' && aJour) maj.statut = 'envoyee';
        const n = asArr(r.invites).length, non = Number(r.nonInvites) || 0;
        maj.synchro = (mode === 'test' ? 'MODE TEST : ' : '') + n + (n > 1 ? ' invitations envoyées' : ' invitation envoyée') + (non ? ', ' + non + ' Porteur(s) non invité(s)' : '');
        await majParticipants(v._id, asArr(r.invites).map((email) => ({ email, reponse: 'invitation' })), maintenant);
      }
    }
    await wixData.update(COL_VISITES, maj, SA);
    visites++;
  }
  for (const r of asArr(p && p.reponses).slice(0, 200)) {
    if (!r || !r.id) continue;
    if (r.absent) {
      const v = await wixData.get(COL_VISITES, String(r.id), SA);
      const texte = 'Événement introuvable dans l\'agenda (supprimé à la main ?)';
      if (v && v.synchro !== texte) await wixData.update(COL_VISITES, Object.assign({}, v, { synchro: texte, synchroDate: maintenant }), SA);
      continue;
    }
    reponses += await majParticipants(String(r.id), asArr(r.etats), maintenant);
  }
  return { ok: true, version: VERSION_VISITES, visites, reponses };
}

/** Reporte l'état des invités (par adresse e-mail) ; ne touche jamais à un participant retiré. Renvoie le nombre de lignes modifiées. */
async function majParticipants(visite, etats, maintenant) {
  const liste = ((await participantsDe([visite])).get(visite) || []).filter((x) => x.statut !== 'retire');
  const membres = await parIds('Membres', liste.map((x) => idDe(x.porteur)));
  const par = new Map(etats.map((e) => [String((e && e.email) || '').trim().toLowerCase(), e && e.reponse]));
  const modifies = [];
  liste.forEach((x) => {
    const brut = par.get(String((membres.get(idDe(x.porteur)) || {}).email || '').trim().toLowerCase());
    const statut = brut === 'invitation' ? (x.statut === 'a-inviter' ? 'invite' : x.statut) : REPONSES_GOOGLE[brut];
    if (statut && statut !== x.statut) modifies.push(Object.assign({}, x, { statut, dateReponse: ['oui', 'non', 'peut-etre'].includes(statut) ? maintenant : x.dateReponse || null }));
  });
  if (modifies.length) await wixData.bulkSave(COL_PARTICIPANTS, modifies, SA);
  return modifies.length;
}

/* ---------- /mon-profil ---------- */

/** Visites à venir du Porteur connecté : celles où une invitation est réellement partie. Aucun nom d'autre Porteur ni de résident. */
export async function visitesDuPorteur(porteurId, maintenant = new Date()) {
  const lignes = await trouver(wixData.query(COL_PARTICIPANTS).eq('porteur', porteurId).hasSome('statut', INVITES));
  const visites = [...(await parIds(COL_VISITES, lignes.map((x) => idDe(x.visite)))).values()].filter((v) => v.statut !== 'brouillon' && v.fin && new Date(v.fin) >= maintenant);
  const orgs = await parIds('Organisations', visites.map((v) => idDe(v.organisation)));
  const statutDe = new Map(lignes.map((x) => [idDe(x.visite), x.statut]));
  return visites.sort((a, b) => new Date(a.debut) - new Date(b.debut)).map((v) => {
    const org = orgs.get(idDe(v.organisation));
    return { quand: quand(new Date(v.debut), new Date(v.fin)), objet: v.objet || 'Lecture', organisme: (org && org.nom) || '', adresse: adresseDe(org), infos: v.infos || '', reponse: v.statut === 'annulee' ? 'annulee' : statutDe.get(v._id) };
  });
}
