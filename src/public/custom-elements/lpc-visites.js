// Élément personnalisé « lpc-visites » : interface de la page /adminvisites (prototype du 03/12/2026).
// Éditeur : Ajouter > Intégrer > Élément personnalisé ; source = fichier Velo lpc-visites.js ; balise = lpc-visites ; ID = visites.
// Reçoit l'attribut « etat » (JSON : { n, donnees, message, erreur, fermer }), émet l'événement « lpc-visites » ({ action, payload }).
// Aucune donnée n'est lue ni écrite ici : tout passe par la page (public/admin-visites.js), puis par le serveur.
(() => {
  const h = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const STATUTS = { brouillon: 'Brouillon, non envoyé', 'a-envoyer': 'En attente d\'envoi', envoyee: 'Envoyée', annulee: 'Annulée' };
  const REPONSES = { 'a-inviter': 'pas encore invité', invite: 'sans réponse', oui: 'oui', non: 'non', 'peut-etre': 'peut-être' };
  const DELAI_CONFIRMATION = 6000;

  const CSS = `
    :host { display: block; color: #2B312F; font: 15px/1.45 Poppins, system-ui, sans-serif; text-align: left; }
    * { box-sizing: border-box; }
    .tete { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
    h2 { font-size: 22px; margin: 0; flex: 1 1 200px; }
    h3 { font-size: 17px; margin: 0 0 12px; }
    a { color: #C61010; }
    button { font: inherit; font-size: 14px; padding: 7px 16px; border-radius: 20px; border: 1px solid #C61010; background: #fff; color: #C61010; cursor: pointer; }
    button.plein { background: #C61010; color: #fff; }
    button.confirme { background: #2B312F; border-color: #2B312F; color: #fff; box-shadow: 0 0 0 3px #F2C94C; }
    button:disabled { opacity: .5; cursor: default; }
    button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid #2B312F; outline-offset: 2px; }
    .msg { padding: 9px 14px; border-radius: 8px; background: #EEF5EE; margin-bottom: 14px; }
    .msg.err { background: #FBE9E7; color: #8E1B0E; }
    .carte { background: #fff; border: 1px solid #DDD9D2; border-radius: 12px; padding: 14px 18px; margin-bottom: 12px; }
    .ligne { display: flex; gap: 8px 14px; flex-wrap: wrap; align-items: baseline; }
    .quand { font-weight: 600; flex: 1 1 280px; }
    .badge { font-size: 12.5px; padding: 2px 10px; border-radius: 12px; background: #F2F0EB; white-space: nowrap; }
    .badge.envoyee { background: #E3F1E4; } .badge.a-envoyer { background: #FFF0D6; } .badge.annulee { background: #FBE9E7; }
    .gris { color: #66706C; font-size: 13.5px; }
    .chiffres { margin: 6px 0; }
    .chiffres b { font-weight: 600; }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
    details { margin-top: 6px; } summary { cursor: pointer; font-size: 14px; }
    ul { margin: 6px 0; padding-left: 20px; }
    .grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
    label.champ { display: block; font-size: 13.5px; }
    label.champ.large { grid-column: 1 / -1; }
    input:not([type=checkbox]), select, textarea { width: 100%; font: inherit; font-size: 15px; padding: 8px 10px; margin-top: 3px; border: 1px solid #B9B4AA; border-radius: 8px; background: #fff; color: inherit; }
    textarea { min-height: 74px; resize: vertical; }
    .filtres { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin: 18px 0 8px; }
    .liste { max-height: 340px; overflow: auto; border: 1px solid #DDD9D2; border-radius: 8px; }
    .p { display: flex; gap: 10px; padding: 7px 12px; border-bottom: 1px solid #EEEBE5; cursor: pointer; align-items: baseline; }
    .p:hover { background: #F8F6F2; } .p:last-child { border: 0; }
    .p .n { font-weight: 500; }
    .p > span { flex: 1; }
    .vide { padding: 20px; text-align: center; color: #66706C; }`;

  class LpcVisites extends HTMLElement {
    static get observedAttributes() { return ['etat']; }
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this.d = null; this.form = null; this.occupe = false; this.msg = ''; this.err = ''; this.anciennes = false; this.arme = null;
      this.shadowRoot.addEventListener('click', (e) => this.clic(e));
      this.shadowRoot.addEventListener('input', (e) => this.saisie(e));
      this.shadowRoot.addEventListener('change', (e) => this.saisie(e));
    }
    connectedCallback() { this.rendre(); }
    attributeChangedCallback(nom, ancien, valeur) {
      let s = null;
      try { s = JSON.parse(valeur); } catch (e) { return; }
      if (!s) return;
      if (s.donnees) this.d = s.donnees;
      if (s.fermer) this.form = null;
      this.occupe = false; this.msg = s.message || ''; this.err = s.erreur || '';
      this.rendre();
    }
    emettre(action, payload) {
      this.occupe = true; this.msg = ''; this.err = '';
      this.rendre();
      this.dispatchEvent(new CustomEvent('lpc-visites', { detail: { action, payload } }));
    }

    /* ----- affichage ----- */
    rendre() {
      const liste = this.shadowRoot.querySelector('.liste');
      const haut = liste ? liste.scrollTop : 0;
      let html = `<style>${CSS}</style><div class="tete"><h2>Visites</h2>`;
      if (this.d && !this.form) html += `<button data-a="actualiser" ${this.occupe ? 'disabled' : ''}>Actualiser</button><button class="plein" data-a="nouvelle" ${this.occupe ? 'disabled' : ''}>Nouvelle visite</button>`;
      html += '</div>';
      if (this.occupe) html += '<div class="msg" role="status">Un instant…</div>';
      if (this.msg) html += `<div class="msg" role="status">${h(this.msg)}</div>`;
      if (this.err) html += `<div class="msg err" role="alert">${h(this.err)}</div>`;
      if (!this.d) html += this.occupe || this.err ? '' : '<div class="vide">Chargement des visites…</div>';
      else html += this.form ? this.htmlForm() : this.htmlListe();
      this.shadowRoot.innerHTML = html;
      if (this.form) { this.majPorteurs(); this.shadowRoot.querySelector('.liste').scrollTop = haut; }
      if (this.d && !this.signale) { this.signale = true; setTimeout(() => this.signaler(), 500); }
    }
    /** Une fois : dit à la page que l'élément est affiché, et à quelle taille (diagnostic lu dans les journaux). */
    signaler() {
      const r = this.getBoundingClientRect();
      this.dispatchEvent(new CustomEvent('lpc-visites', { detail: { action: 'affiche', payload: { largeur: Math.round(r.width), hauteur: Math.round(r.height), haut: Math.round(r.top) } } }));
    }
    htmlListe() {
      const v = this.d.visites;
      const avenir = v.filter((x) => !x.passee && x.statut !== 'annulee').sort((a, b) => a.tri - b.tri);
      const autres = v.filter((x) => x.passee || x.statut === 'annulee').sort((a, b) => b.tri - a.tri);
      return (avenir.length ? avenir.map((x) => this.htmlVisite(x)).join('') : '<div class="carte vide">Aucune visite à venir. « Nouvelle visite » pour en préparer une.</div>') +
        (autres.length ? `<div class="actions"><button data-a="anciennes">${this.anciennes ? 'Masquer' : 'Afficher'} les visites passées ou annulées (${autres.length})</button></div><br>` : '') +
        (this.anciennes ? autres.map((x) => this.htmlVisite(x)).join('') : '');
    }
    htmlVisite(v) {
      const envoyee = v.statut !== 'brouillon';
      const chiffres = envoyee
        ? `<b>${v.oui}</b> oui sur ${v.places} souhaité${v.places > 1 ? 's' : ''} · <b>${v.peutEtre}</b> peut-être · <b>${v.non}</b> non · <b>${v.sansReponse}</b> sans réponse${v.aInviter ? ` · <b>${v.aInviter}</b> pas encore invité${v.aInviter > 1 ? 's' : ''}` : ''}`
        : `${v.participants.length} Porteur${v.participants.length > 1 ? 's' : ''} choisi${v.participants.length > 1 ? 's' : ''} pour ${v.places} place${v.places > 1 ? 's' : ''}`;
      const modifiable = !v.passee && v.statut !== 'annulee';
      return `<div class="carte"><div class="ligne"><span class="quand">${h(v.quand)}</span><span class="badge ${h(v.statut)}">${h(STATUTS[v.statut] || v.statut)}${v.attente && v.statut === 'annulee' ? ', invités à prévenir' : ''}</span></div>
        <div>${h(v.objet)}, ${h(v.organisme)}</div><div class="chiffres">${chiffres}</div>
        ${v.synchro ? `<div class="gris">${h(v.synchro)}${v.synchroQuand ? ' (' + h(v.synchroQuand) + ')' : ''}</div>` : ''}
        ${v.participants.length ? `<details><summary>Porteurs (${v.participants.length})</summary><ul>${v.participants.map((p) => `<li>${h(p.nom)} : ${h(REPONSES[p.statut] || p.statut)}</li>`).join('')}</ul></details>` : ''}
        ${modifiable ? `<div class="actions">${envoyee || !v.participants.length ? '' : `<button class="plein" data-a="envoyer-carte" data-id="${h(v.id)}" ${this.occupe ? 'disabled' : ''}>Envoyer les invitations</button>`}<button data-a="modifier" data-id="${h(v.id)}" ${this.occupe ? 'disabled' : ''}>Modifier</button><button data-a="annuler" data-id="${h(v.id)}" ${this.occupe ? 'disabled' : ''}>Annuler la visite</button></div>` : ''}</div>`;
    }
    htmlForm() {
      const f = this.form, deja = f.statut && f.statut !== 'brouillon', off = this.occupe ? 'disabled' : '';
      const org = this.d.organisations.find((o) => o.id === f.organisation);
      const dispos = [...new Set(this.d.porteurs.flatMap((p) => p.dispos))];
      const opt = (val, lib, choisi) => `<option value="${h(val)}" ${val === choisi ? 'selected' : ''}>${h(lib)}</option>`;
      return `<div class="carte"><h3>${f.id ? 'Modifier la visite' : 'Nouvelle visite'}</h3>
        ${deja ? '<p class="gris">Cette visite est déjà partie dans l\'agenda : enregistrer prévient les invités du changement.</p>' : ''}
        <div class="grille">
          <label class="champ large">Organisme<select data-f="organisation">${opt('', 'Choisir…', f.organisation)}${this.d.organisations.map((o) => opt(o.id, o.nom, f.organisation)).join('')}</select><span class="gris" data-z="adresse">${h(org ? org.adresse || 'Adresse absente de la fiche' : '')}</span></label>
          <label class="champ">Date<input type="date" data-f="date" value="${h(f.date)}"></label>
          <label class="champ">Début<input type="time" data-f="debut" value="${h(f.debut)}"></label>
          <label class="champ">Fin<input type="time" data-f="fin" value="${h(f.fin)}"></label>
          <label class="champ">Porteurs souhaités<input type="number" min="1" max="50" data-f="places" value="${h(f.places)}"></label>
          <label class="champ">Activité<input type="text" maxlength="80" data-f="objet" value="${h(f.objet)}"></label>
          <label class="champ large">Infos pratiques (lues par tous les invités : accueil, étage, personne de contact ; jamais de nom de résident)<textarea maxlength="1000" data-f="infos">${h(f.infos)}</textarea></label>
        </div>
        <div class="filtres">
          <label class="champ">Chercher un Porteur<input type="search" data-f="cherche" value="${h(f.cherche)}" placeholder="nom ou localité"></label>
          <label class="champ">Capacité<select data-f="cap">${opt('', 'Toutes', f.cap)}${['Lire', 'Activité', 'Talent', 'Transport', 'Écrire'].map((c) => opt(c, c, f.cap)).join('')}</select></label>
          <label class="champ">Disponibilité<select data-f="dispo">${opt('', 'Toutes', f.dispo)}${dispos.map((x) => opt(x, x, f.dispo)).join('')}</select></label>
        </div>
        <div class="ligne"><span data-z="compte" class="quand"></span></div>
        <div class="liste" data-z="porteurs"></div>
        <div class="actions"><button class="plein" data-a="envoyer" ${off}>${deja ? 'Enregistrer et prévenir' : 'Envoyer les invitations'}</button>
          ${deja ? '' : `<button data-a="brouillon" ${off}>Enregistrer le brouillon</button>`}<button data-a="fermer" ${off}>Fermer sans enregistrer</button></div></div>`;
    }
    /** Liste des Porteurs : seule partie redessinée pendant la saisie (les champs gardent le curseur). */
    majPorteurs() {
      const f = this.form, q = sansAccents(f.cherche).trim();
      const vus = this.d.porteurs.filter((p) => f.choisis.has(p.id) || ((!f.cap || p.caps.includes(f.cap)) && (!f.dispo || p.dispos.includes(f.dispo)) && (!q || sansAccents(p.nom + ' ' + p.localite).includes(q))))
        .sort((a, b) => Number(f.choisis.has(b.id)) - Number(f.choisis.has(a.id)) || a.invite - b.invite || a.nom.localeCompare(b.nom, 'fr'));
      this.shadowRoot.querySelector('[data-z=porteurs]').innerHTML = vus.length ? vus.map((p) =>
        `<label class="p"><input type="checkbox" data-p="${h(p.id)}" ${f.choisis.has(p.id) ? 'checked' : ''}><span><span class="n">${h(p.nom)}</span>${p.localite ? ' · ' + h(p.localite) : ''}<br>
        <span class="gris">${h(p.caps.join(', ') || 'aucune capacité')} · ${h(p.dispos.join(' ; ') || 'disponibilité inconnue')} · ${p.invite ? `invité ${p.invite} fois, ${p.oui} oui` : 'jamais invité'}</span></span></label>`).join('') : '<div class="vide">Aucun Porteur ne correspond à ces filtres.</div>';
      this.majCompte();
    }
    majCompte() { const n = this.form.choisis.size; this.shadowRoot.querySelector('[data-z=compte]').textContent = `${n} Porteur${n > 1 ? 's' : ''} choisi${n > 1 ? 's' : ''}`; }

    /* ----- actions ----- */
    ouvrir(v) {
      this.msg = ''; this.err = '';
      this.form = v
        ? { id: v.id, statut: v.statut, organisation: v.organisation, date: v.date, debut: v.debut, fin: v.fin, places: v.places, objet: v.objet, infos: v.infos, choisis: new Set(v.participants.map((p) => p.id)), cherche: '', cap: 'Lire', dispo: '' }
        : { id: '', statut: '', organisation: '', date: '', debut: '14:00', fin: '15:30', places: 3, objet: 'Lecture', infos: '', choisis: new Set(), cherche: '', cap: 'Lire', dispo: '' };
      this.rendre();
    }
    saisie(e) {
      const t = e.target, f = this.form;
      if (!f || !t || !t.dataset) return;
      if (t.dataset.p) { if (t.checked) f.choisis.add(t.dataset.p); else f.choisis.delete(t.dataset.p); this.majCompte(); return; }
      if (!t.dataset.f || f[t.dataset.f] === t.value) return;
      f[t.dataset.f] = t.value;
      if (['cherche', 'cap', 'dispo'].includes(t.dataset.f)) this.majPorteurs();
      if (t.dataset.f === 'organisation') { const o = this.d.organisations.find((x) => x.id === t.value); this.shadowRoot.querySelector('[data-z=adresse]').textContent = o ? o.adresse || 'Adresse absente de la fiche' : ''; }
    }
    /** Deux clics : le premier demande confirmation sur le bouton lui-même. */
    confirme(b, cle, texte) {
      if (this.arme && this.arme.cle === cle && Date.now() - this.arme.t < DELAI_CONFIRMATION && Date.now() - this.arme.t > 400) { this.arme = null; return true; }
      if (this.arme && this.arme.cle === cle && Date.now() - this.arme.t <= 400) return false;
      this.arme = { cle, t: Date.now() };
      const avant = b.textContent;
      b.textContent = texte; b.classList.add('confirme');
      setTimeout(() => { if (b.isConnected) { b.textContent = avant; b.classList.remove('confirme'); } }, DELAI_CONFIRMATION);
      return false;
    }
    clic(e) {
      const b = e.target && e.target.closest ? e.target.closest('button[data-a]') : null;
      if (!b || this.occupe) return;
      const a = b.dataset.a;
      if (a === 'actualiser') this.emettre('charger', { manuel: true });
      else if (a === 'nouvelle') this.ouvrir(null);
      else if (a === 'anciennes') { this.anciennes = !this.anciennes; this.rendre(); }
      else if (a === 'fermer') { this.form = null; this.err = ''; this.rendre(); }
      else if (a === 'modifier') this.ouvrir(this.d.visites.find((v) => v.id === b.dataset.id));
      else if (a === 'annuler') { if (this.confirme(b, 'annuler' + b.dataset.id, 'Confirmer l\'annulation ?')) this.emettre('annuler', { id: b.dataset.id }); }
      else if (a === 'envoyer-carte') {
        const v = this.d.visites.find((x) => x.id === b.dataset.id), n = v.participants.length;
        if (this.confirme(b, 'envoyer' + v.id, `Cliquer encore pour inviter ${n} Porteur${n > 1 ? 's' : ''}`)) {
          this.emettre('enregistrer', { id: v.id, organisation: v.organisation, date: v.date, debut: v.debut, fin: v.fin, places: v.places, objet: v.objet, infos: v.infos, participants: v.participants.map((p) => p.id), envoyer: true });
        }
      }
      else if (a === 'brouillon') this.envoyerForm(false);
      else if (a === 'envoyer') { const n = this.form.choisis.size; if (this.confirme(b, 'envoyer', `Cliquer encore pour inviter ${n} Porteur${n > 1 ? 's' : ''}`)) this.envoyerForm(true); }
    }
    envoyerForm(envoyer) {
      const f = this.form;
      this.emettre('enregistrer', { id: f.id || undefined, organisation: f.organisation, date: f.date, debut: f.debut, fin: f.fin, places: Number(f.places), objet: f.objet, infos: f.infos, participants: [...f.choisis], envoyer });
    }
  }
  if (!customElements.get('lpc-visites')) customElements.define('lpc-visites', LpcVisites);
})();
