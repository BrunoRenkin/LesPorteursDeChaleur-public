// Élément personnalisé « lpc-tableau » : affichage du tableau de bord du site (04/12/2026). version du code : 2026-12-04-b (b : tuile Résidents créés, inscriptions comptées par personne)
// SEULE source de l'affichage, utilisée à deux endroits :
//   - page Wix /admintableaudebord (vue simple : activité d'abord, partie technique repliée). Éditeur : Ajouter > Intégrer >
//     Élément personnalisé ; source = fichier Velo lpc-tableau.js ; balise = lpc-tableau ; ID = tableau
//   - page locale Tableau_de_bord_site.html (attribut vue="complete" : tout déplié), assemblée par .memory/logs/tableau_de_bord.mjs
// Reçoit l'attribut « etat » (JSON : { donnees } ou { erreur }). Ne lit ni n'écrit aucune donnée.
(() => {
  const CSS = `
  :host {
    display: block; color-scheme: light;
    --page: #f9f9f7; --surface: #fcfcfb; --ink: #0b0b0b; --ink2: #52514e; --muted: #7a7974;
    --grid: #e1e0d9; --axis: #c3c2b7; --serie: #C61010; --bord: #e1e0d9;
    --good: #0ca30c; --warning: #fab219; --critical: #d03b3b; --good-txt: #006300;
    --c1: #257de0; --c2: #f47230; --c3: #00b894; --c4: #f2a600;
  }
  @media (prefers-color-scheme: dark) {
    :host([vue="complete"]) {
      color-scheme: dark;
      --page: #0d0d0d; --surface: #1a1a19; --ink: #f0efec; --ink2: #c3c2b7; --muted: #9a998f;
      --grid: #2c2c2a; --axis: #383835; --serie: #f0625c; --bord: #2c2c2a; --good-txt: #0ca30c;
      --c1: #338ced; --c2: #e76624; --c3: #00a888; --c4: #d28e05;
    }
  }
  * { box-sizing: border-box; }
  .fond { background: var(--page); color: var(--ink); font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1180px; margin: 0 auto; padding: 24px 20px 48px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  h2 { font-size: 16px; margin: 32px 0 12px; }
  .sous { color: var(--ink2); margin: 0 0 20px; }
  .etat { display: flex; gap: 14px; align-items: center; padding: 14px 16px; border: 1px solid var(--bord); border-radius: 10px; background: var(--surface); }
  .voyant { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-size: 15px; }
  .pastille { width: 22px; height: 22px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; color: #fff; }
  .pastille.warning { color: #0b0b0b; }
  .etat .detail { color: var(--ink2); }
  .tuiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-top: 14px; }
  .tuile { background: var(--surface); border: 1px solid var(--bord); border-radius: 10px; padding: 12px 14px; }
  .tuile .lib { color: var(--ink2); font-size: 13px; }
  .tuile .val { font-size: 28px; font-weight: 650; font-variant-numeric: tabular-nums; }
  .tuile .delta { font-size: 12px; color: var(--muted); }
  .filtres { display: flex; gap: 6px; margin: 24px 0 4px; align-items: center; }
  .filtres span { color: var(--ink2); margin-right: 6px; }
  .filtres button { font: inherit; padding: 4px 12px; border-radius: 6px; border: 1px solid var(--bord); background: var(--surface); color: var(--ink); cursor: pointer; }
  .filtres button[aria-pressed="true"] { background: var(--ink); color: var(--surface); border-color: var(--ink); }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 12px; }
  .carte { background: var(--surface); border: 1px solid var(--bord); border-radius: 10px; padding: 12px 14px 8px; position: relative; }
  .carte h3 { font-size: 14px; margin: 0; font-weight: 600; }
  .carte .note { color: var(--muted); font-size: 12px; margin: 2px 0 6px; min-height: 16px; }
  .carte svg { display: block; width: 100%; height: 150px; overflow: visible; }
  .carte svg text { fill: var(--muted); font-size: 10.5px; }
  .tip { position: absolute; pointer-events: none; background: var(--ink); color: var(--surface); padding: 4px 8px; border-radius: 6px; font-size: 12px; white-space: nowrap; transform: translate(-50%, -110%); display: none; z-index: 2; }
  table { width: 100%; border-collapse: collapse; background: var(--surface); border: 1px solid var(--bord); border-radius: 10px; overflow: hidden; font-size: 13px; }
  th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--grid); vertical-align: top; }
  th { color: var(--ink2); font-weight: 600; background: var(--page); }
  td.n { text-align: right; font-variant-numeric: tabular-nums; }
  code { font-size: 12px; word-break: break-word; }
  .badge { display: inline-block; font-size: 11px; padding: 1px 7px; border-radius: 10px; border: 1px solid var(--bord); white-space: nowrap; }
  .badge.nouveau { border-color: var(--critical); color: var(--critical); font-weight: 600; }
  .badge.err { background: var(--critical); color: #fff; border-color: var(--critical); }
  details { margin-top: 12px; }
  summary { cursor: pointer; color: var(--ink2); }
  .pied { color: var(--muted); font-size: 12px; margin-top: 28px; }
  .tableau-defile { overflow-x: auto; }
  .legende { color: var(--ink2); font-size: 13px; margin: 0 0 10px; }
  .tableau-defile + .legende { margin-top: 8px; }
  .grille.deux { grid-template-columns: repeat(auto-fill, minmax(min(100%, 480px), 1fr)); }
  .camembert { display: flex; gap: 20px; align-items: center; flex-wrap: wrap; padding: 6px 0 8px; }
  .carte .camembert svg { width: 210px; height: 210px; flex: none; }
  .carte .camembert svg text { fill: var(--ink); font-size: 17px; font-weight: 650; }
  .camembert path { stroke: var(--surface); stroke-width: 2; }
  .camembert path:hover, .camembert path:focus { opacity: .82; outline: none; }
  .camembert table { flex: 1 1 210px; width: auto; border: 0; background: none; border-radius: 0; }
  .camembert td, .camembert th { padding: 5px 6px; background: none; }
  .puce { display: inline-block; width: 11px; height: 11px; border-radius: 3px; margin-right: 8px; vertical-align: -1px; }
  .carte svg text.radio { fill: var(--ink); font-size: 12px; font-weight: 700; }
  .alerte { padding: 10px 14px; border-radius: 8px; background: #FBE9E7; color: #8E1B0E; margin: 0 0 14px; }
  .attente { padding: 40px 20px; text-align: center; color: var(--ink2); }
  details.technique { margin-top: 36px; border-top: 1px solid var(--bord); padding-top: 14px; }
  details.technique > summary { font-size: 16px; font-weight: 600; color: var(--ink); margin-bottom: 12px; }
`;

  const FILTRES = `<div class="filtres" role="group" aria-label="Période"><span>Période</span>
    <button data-j="30" aria-pressed="false">30 jours</button><button data-j="90" aria-pressed="true">90 jours</button><button data-j="0" aria-pressed="false">Tout</button></div>`;
  const ETAT = '<div class="etat" id="etat"></div>';
  const TUILES = '<div class="tuiles" id="tuiles"></div>';
  const ACTIVITE = '<h2>Fréquentation et inscriptions</h2><p class="legende" id="legende-radio"></p><div class="grille" id="g-activite"></div>';
  const RADIO = '<h2>Passages en radio</h2><div class="tableau-defile"><table id="t-radio"></table></div><p class="legende" id="note-radio"></p>';
  const DISPO = '<h2>Disponibilités des Porteurs</h2><div class="grille deux" id="g-dispo"></div><p class="legende" id="note-dispo" style="margin-top:8px"></p>';
  const SANTE = '<h2>Santé technique</h2><div class="grille" id="g-sante"></div>';
  const PROGRESSION = '<h2>Progression (chiffres affichés sur l\'accueil)</h2><div class="grille" id="g-progression"></div>';
  const DETAILS = '<h2>Erreurs et avertissements des 7 derniers jours</h2><div class="tableau-defile"><table id="t-sig"></table></div>'
    + '<h2>Versions du code vues en ligne</h2><div class="tableau-defile"><table id="t-versions"></table></div>';
  const JOURS = '<details><summary>Données jour par jour (tableau)</summary><div class="tableau-defile"><table id="t-histo"></table></div></details>';
  const structure = (complete) => '<div class="fond"><main><h1>' + (complete ? 'Les Porteurs de Chaleur - état du site' : 'Tableau de bord du site') + '</h1><p class="sous" id="sous"></p><p class="alerte" id="alerte" role="status" hidden></p>'
    + (complete
      ? ETAT + TUILES + FILTRES + ACTIVITE + RADIO + DISPO + SANTE + PROGRESSION + DETAILS + JOURS
      : TUILES + FILTRES + ACTIVITE + PROGRESSION + RADIO + DISPO + JOURS + '<details class="technique"><summary>Partie technique</summary>' + ETAT + SANTE + DETAILS + '</details>')
    + '<p class="pied" id="pied"></p></main></div>';
  const bruxelles = (iso) => (iso ? new Date(iso).toLocaleString('fr-BE', { timeZone: 'Europe/Brussels', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'date inconnue');

  function peindre(racine, D, complete) {
    const $id = (id) => racine.getElementById(id);
    const E = D.etat || {};
    const L = D.lignes || [];
    const P = D.passages || [];
    const passagesDu = (d) => P.filter((p) => p.date === d);
    const num = (v) => (v === '' || v == null ? null : Number(v));
    const fmt = (n) => n == null ? '-' : Number(n).toLocaleString('de-DE');
    const jourFr = (d) => { const [a, m, j] = d.split('-'); return `${j}/${m}`; };
    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const hFr = (iso) => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + ' ' + iso.slice(11, 16) + ' UTC' : '-';

    // ----- état du jour -----
    (function etat() {
      const maintenant = Date.now();
      const releve = E.dernier_releve ? Date.parse(E.dernier_releve) : 0;
      const echec = E.dernier_echec && (!releve || Date.parse(E.dernier_echec.date) > releve);
      const sig = E.signatures_7j || [];
      const errNouv = sig.filter((s) => s.niveau === 'ERROR' && s.statut === 'nouveau');
      const errToutes = sig.filter((s) => s.niveau === 'ERROR');
      const warnNouv = sig.filter((s) => s.niveau === 'WARNING' && s.statut === 'nouveau');
      const vieux = releve && (maintenant - releve) > 48 * 3600e3;
      let niveau = 'good', icone = '✓', titre = 'Rien d\'anormal', detail = [];
      if (echec) { niveau = 'critical'; icone = '!'; titre = 'Dernier relevé en échec'; detail.push(esc(E.dernier_echec.message)); }
      else if (!releve) { niveau = 'critical'; icone = '!'; titre = 'Aucun relevé'; }
      else if (errNouv.length) { niveau = 'critical'; icone = '!'; titre = `${errNouv.length} erreur(s) nouvelle(s) sur 7 jours`; }
      else if (vieux || errToutes.length || warnNouv.length) {
        niveau = 'warning'; icone = '!';
        titre = vieux ? 'Relevé de plus de 48 h' : (errToutes.length ? `${errToutes.length} type(s) d'erreur sur 7 jours` : `${warnNouv.length} avertissement(s) nouveau(x)`);
      }
      if (!echec) {
        detail.push(`Dernier relevé : ${hFr(E.dernier_releve)}`);
        if (warnNouv.length && niveau !== 'warning') detail.push(`${warnNouv.length} avertissement(s) nouveau(x)`);
        if (E.tronque) detail.push('relevé tronqué');
      }
      const rev = [...L].reverse().find((l) => l.revision);
      if (rev) detail.push(`révision publiée : ${rev.revision}`);
      $id('etat').innerHTML =
        `<span class="voyant"><span class="pastille ${niveau}" style="background:var(--${niveau})">${icone}</span>${titre}</span>` +
        `<span class="detail">${detail.join(' · ')}</span>`;
    })();

    // ----- tuiles : 7 derniers jours complets contre les 7 précédents -----
    (function tuiles() {
      const complets = L.filter((l) => String(l.partiel) !== '1');
      const der = complets.slice(-7), avant = complets.slice(-14, -7);
      const som = (arr, c) => arr.reduce((a, l) => a + (num(l[c]) || 0), 0);
      const insc = (l) => (num(l.inscriptions_porteur) || 0) + (num(l.inscriptions_accueillant) || 0) + (num(l.inscriptions_partenaire) || 0);
      const t = [
        ['Pages chargées', som(der, 'chargements'), som(avant, 'chargements')],
        ['Comptes créés', som(der, 'comptes_crees'), som(avant, 'comptes_crees')],
        ['Inscriptions terminées', der.reduce((a, l) => a + insc(l), 0), avant.reduce((a, l) => a + insc(l), 0)],
        ['Résidents créés', som(der, 'residents_crees'), som(avant, 'residents_crees')],
        ...(complete ? [['Erreurs', som(der, 'erreurs'), som(avant, 'erreurs')]] : []),
      ];
      const periode = der.length ? `${jourFr(der[0].date)} au ${jourFr(der[der.length - 1].date)}` : '';
      $id('tuiles').innerHTML = t.map(([lib, v, p]) =>
        `<div class="tuile"><div class="lib">${lib}, 7 jours</div><div class="val">${fmt(v)}</div>` +
        `<div class="delta">${avant.length === 7 ? `7 jours précédents : ${fmt(p)}` : periode}</div></div>`).join('');
    })();

    // ----- graphiques -----
    const GRAPHES = {
      'g-activite': [
        { titre: 'Pages chargées par jour', col: 'chargements', type: 'barres', note: 'chargements du code du site, aperçu de l\'éditeur exclu' },
        { titre: 'Pages de création de compte affichées', col: 'pages_creation_compte', type: 'barres' },
        { titre: 'Comptes créés (fiche Membres créée)', col: 'comptes_crees', type: 'barres' },
        { titre: 'Inscriptions terminées', col: (l) => (num(l.inscriptions_porteur) || 0) + (num(l.inscriptions_accueillant) || 0) + (num(l.inscriptions_partenaire) || 0), type: 'barres', note: 'formulaires enregistrés, une fois par personne' + (E.inscriptions_depuis ? ' ; avant le ' + jourFr(E.inscriptions_depuis) + ' : pages de remerciement affichées' : '') },
        { titre: 'Résidents créés', col: 'residents_crees', type: 'barres', note: 'institutions et équipe' },
      ],
      'g-sante': [
        { titre: 'Erreurs (ERROR) par jour', col: 'erreurs', type: 'barres' },
        { titre: 'Avertissements (WARNING) par jour', col: 'avertissements', type: 'barres', note: 'messages affichés à l\'utilisateur exclus' },
        { titre: 'Publications du site', col: 'publications', type: 'barres', note: 'nouvelle révision Wix vue dans les journaux' },
      ],
      'g-progression': [
        { titre: 'Porteurs', col: 'porteurs', type: 'ligne' },
        { titre: 'Résidents actifs', col: 'residents', type: 'ligne' },
        { titre: 'Cartes promises', col: 'cartes', type: 'ligne' },
        { titre: 'Institutions actives', col: 'institutions', type: 'ligne' },
      ],
    };
    let periode = 90;
    const tip = document.createElement('div'); tip.className = 'tip';

    function valeur(g, l) { return typeof g.col === 'function' ? g.col(l) : num(l[g.col]); }

    function dessiner() {
      const lignes = periode ? L.slice(-periode) : L;
      for (const [id, liste] of Object.entries(GRAPHES)) {
        const conteneur = $id(id);
        const radio = id !== 'g-sante';
        conteneur.innerHTML = '';
        for (const g of liste) conteneur.appendChild(carte({ ...g, radio }, lignes));
      }
    }

    function carte(g, lignes) {
      const div = document.createElement('div'); div.className = 'carte';
      const vals = lignes.map((l) => valeur(g, l));
      const dernier = [...vals].reverse().find((v) => v != null);
      const total = vals.reduce((a, v) => a + (v || 0), 0);
      const resume = g.type === 'ligne' ? `dernière valeur : ${fmt(dernier)}` : `total sur la période : ${fmt(total)}`;
      div.innerHTML = `<h3>${g.titre}</h3><div class="note">${resume}${g.note ? ' · ' + g.note : ''}</div>`;
      const avecRadio = g.radio && lignes.some((l) => passagesDu(l.date).length);
      const W = 600, H = 150, mg = { g: 30, d: 6, h: avecRadio ? 18 : 8, b: 20 };
      const iw = W - mg.g - mg.d, ih = H - mg.h - mg.b;
      const defs = vals.filter((v) => v != null);
      let min = 0, max = Math.max(1, ...defs);
      if (g.type === 'ligne' && defs.length) { min = Math.min(...defs); max = Math.max(...defs); const pad = Math.max(1, (max - min) * 0.15); min = Math.max(0, Math.floor(min - pad)); max = Math.ceil(max + pad); }
      const y = (v) => mg.h + ih - ((v - min) / (max - min || 1)) * ih;
      const n = lignes.length || 1, pas = iw / n;
      let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(g.titre)}">`;
      // grille : 3 lignes
      for (let k = 0; k <= 2; k++) {
        const v = min + (max - min) * k / 2, yy = y(v);
        s += `<line x1="${mg.g}" x2="${W - mg.d}" y1="${yy}" y2="${yy}" stroke="var(${k ? '--grid' : '--axis'})" stroke-width="1"/>`;
        s += `<text x="${mg.g - 5}" y="${yy + 3.5}" text-anchor="end">${fmt(Math.round(v))}</text>`;
      }
      // étiquettes de dates : 5 au plus
      const tous = Math.max(1, Math.ceil(n / 5));
      lignes.forEach((l, i) => { if (i % tous === 0) s += `<text x="${mg.g + pas * i + pas / 2}" y="${H - 5}" text-anchor="middle">${jourFr(l.date)}</text>`; });
      if (g.type === 'barres') {
        const lb = Math.max(1, pas - 2);
        lignes.forEach((l, i) => {
          const v = vals[i]; if (!v) return;
          const yy = y(v), h = mg.h + ih - yy, x = mg.g + pas * i + 1, r = Math.min(4, lb / 2, h);
          s += `<path d="M${x},${mg.h + ih} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + lb - r} Q${x + lb},${yy} ${x + lb},${yy + r} V${mg.h + ih} Z" fill="var(--serie)" opacity="${String(l.partiel) === '1' ? 0.45 : 1}"/>`;
        });
      } else {
        let d = '';
        lignes.forEach((l, i) => { const v = vals[i]; if (v == null) return; d += (d ? 'L' : 'M') + (mg.g + pas * i + pas / 2) + ',' + y(v); });
        s += `<path d="${d}" fill="none" stroke="var(--serie)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;
      }
      // passages en radio : trait pointillé et numéro (renvoi au tableau « Passages en radio »)
      if (avecRadio) lignes.forEach((l, i) => {
        const ps = passagesDu(l.date); if (!ps.length) return;
        const x = mg.g + pas * i + pas / 2;
        s += `<line x1="${x}" x2="${x}" y1="${mg.h - 4}" y2="${mg.h + ih}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`;
        s += `<text class="radio" x="${x}" y="11" text-anchor="middle">${ps.map((p) => p.n).join(',')}</text>`;
      });
      s += `<line class="curseur" x1="0" x2="0" y1="${mg.h}" y2="${mg.h + ih}" stroke="var(--ink2)" stroke-width="1" vector-effect="non-scaling-stroke" style="display:none"/>`;
      s += `<rect x="${mg.g}" y="0" width="${iw}" height="${H}" fill="transparent"/></svg>`;
      div.insertAdjacentHTML('beforeend', s);
      const svg = div.querySelector('svg'), cur = svg.querySelector('.curseur');
      const t = tip.cloneNode(); div.appendChild(t);
      svg.addEventListener('mousemove', (ev) => {
        const r = svg.getBoundingClientRect();
        const xv = (ev.clientX - r.left) / r.width * W;
        const i = Math.min(n - 1, Math.max(0, Math.floor((xv - mg.g) / pas)));
        const l = lignes[i]; if (!l) return;
        const cx = mg.g + pas * i + pas / 2;
        cur.setAttribute('x1', cx); cur.setAttribute('x2', cx); cur.style.display = '';
        t.style.display = 'block';
        t.style.left = (cx / W * r.width + (r.left - div.getBoundingClientRect().left)) + 'px';
        t.style.top = (svg.offsetTop + 10) + 'px';
        t.textContent = `${jourFr(l.date)} : ${fmt(vals[i])}${String(l.partiel) === '1' ? ' (jour incomplet)' : ''}` +
          (g.radio ? passagesDu(l.date).map((p) => ` · radio : ${p.media}`).join('') : '');
      });
      svg.addEventListener('mouseleave', () => { t.style.display = 'none'; cur.style.display = 'none'; });
      return div;
    }

    racine.querySelectorAll('.filtres button').forEach((b) => b.addEventListener('click', () => {
      periode = Number(b.dataset.j);
      racine.querySelectorAll('.filtres button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dessiner();
    }));
    dessiner();

    // ----- passages en radio -----
    (function radio() {
      const t = $id('t-radio');
      if (!P.length) { t.innerHTML = '<tr><td>Aucun passage enregistré (passages_radio.csv).</td></tr>'; return; }
      const idx = (d) => L.findIndex((l) => l.date === d);
      const v = (i, c) => (i >= 0 && L[i] ? num(L[i][c]) : null);
      const moy = (i, c) => { const a = i > 0 ? L.slice(Math.max(0, i - 7), i).filter((l) => String(l.partiel) !== '1') : []; return a.length ? { m: a.reduce((s, l) => s + (num(l[c]) || 0), 0) / a.length, n: a.length } : null; };
      const aff = (m) => m ? m.m.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + (m.n < 7 ? ` (${m.n} j)` : '') : '-';
      t.innerHTML = '<tr><th>N°</th><th>Date</th><th>Radio</th><th>Passage</th><th>Pages chargées le jour même</th><th>Moyenne par jour, 7 jours avant</th><th>Comptes créés le jour même</th><th>Le lendemain</th><th>Moyenne par jour, 7 jours avant</th></tr>' +
        P.map((p) => { const i = p.date ? idx(p.date) : -1;
          return `<tr><td class="n">${p.date ? p.n : '-'}</td><td>${p.date ? jourFr(p.date) + '/' + p.date.slice(0, 4) : 'à compléter'}</td><td>${esc(p.media)}</td><td>${esc(p.titre)}</td>` +
            `<td class="n">${fmt(v(i, 'chargements'))}</td><td class="n">${aff(moy(i, 'chargements'))}</td><td class="n">${fmt(v(i, 'comptes_crees'))}</td><td class="n">${fmt(i >= 0 ? v(i + 1, 'comptes_crees') : null)}</td><td class="n">${aff(moy(i, 'comptes_crees'))}</td></tr>`; }).join('');
      $id('legende-radio').textContent = 'Traits pointillés numérotés : passages en radio (tableau plus bas).';
      $id('note-radio').textContent = 'Un pic le même jour ne prouve pas que la radio en est la cause : les pages chargées comptent aussi le travail de l\'équipe dans le back-office.';
    })();

    // ----- camemberts des disponibilités -----
    (function dispo() {
      const d = D.dispo, zone = $id('g-dispo'), note = $id('note-dispo');
      if (!d) { note.textContent = 'Aucun relevé (lancer disponibilites.mjs).'; return; }
      const R = 100, C = 105;
      const pt = (a, r) => [C + r * Math.sin(a), C - r * Math.cos(a)].map((x) => x.toFixed(2)).join(',');
      const camembert = (titre, x) => {
        const total = x.reponses.reduce((s, r) => s + r.n, 0);
        const pc = (n) => (total ? Math.round(n / total * 100) : 0) + '%';
        const div = document.createElement('div'); div.className = 'carte';
        let a = 0, parts = '', textes = '';
        x.reponses.forEach((r, i) => {
          if (!r.n) return;
          const b = a + r.n / total * 2 * Math.PI, m = (a + b) / 2;
          const forme = r.n === total ? `M${C},${C - R} A${R},${R} 0 1 1 ${C - 0.01},${C - R} Z` : `M${C},${C} L${pt(a, R)} A${R},${R} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(b, R)} Z`;
          parts += `<path d="${forme}" fill="var(--c${i % 4 + 1})" tabindex="0" data-t="${esc(r.libelle)} : ${r.n} Porteurs (${pc(r.n)} des réponses)"/>`;
          textes += `<text x="${(C + 62 * Math.sin(m)).toFixed(1)}" y="${(C - 62 * Math.cos(m) + 6).toFixed(1)}" text-anchor="middle" pointer-events="none" style="fill:#0b0b0b">${r.n}</text>`;
          a = b;
        });
        div.innerHTML = `<h3>${titre} : ${x.porteurs}</h3><div class="note">${total} réponses, ${x.plusieurs} Porteurs en ont donné plusieurs${x.sans ? `, ${x.sans} sans réponse` : ''}</div>` +
          `<div class="camembert"><svg viewBox="0 0 210 210" role="img" aria-label="${esc(titre)}, disponibilités">${parts}${textes}</svg>` +
          `<table><tr><th>Disponibilité</th><th style="text-align:right">Porteurs</th><th style="text-align:right">Part</th></tr>` +
          x.reponses.map((r, i) => `<tr><td><span class="puce" style="background:var(--c${i % 4 + 1})"></span>${esc(r.libelle)}</td><td class="n">${r.n}</td><td class="n">${pc(r.n)}</td></tr>`).join('') + '</table></div>';
        const t = tip.cloneNode(); div.appendChild(t);
        div.querySelectorAll('path').forEach((p) => {
          const voir = (ev) => { const r = div.getBoundingClientRect(), q = p.getBoundingClientRect();
            t.textContent = p.dataset.t; t.style.display = 'block';
            const gx = ev.clientX || (q.left + q.width / 2), gy = ev.clientY || (q.top + q.height / 2), demi = t.offsetWidth / 2 + 4;
            t.style.left = Math.max(demi, Math.min(r.width - demi, gx - r.left)) + 'px'; t.style.top = (gy - r.top - 6) + 'px'; };
          const fin = () => { t.style.display = 'none'; };
          p.addEventListener('mousemove', voir); p.addEventListener('focus', voir); p.addEventListener('mouseleave', fin); p.addEventListener('blur', fin);
        });
        zone.appendChild(div);
      };
      camembert('Tous les Porteurs', d.tous);
      camembert('Porteurs qui proposent la lecture', d.lecteurs);
      note.textContent = 'Plusieurs réponses sont possibles : la part est calculée sur les réponses, et la somme des nombres dépasse le nombre de Porteurs. Relevé du CMS du ' + hFr(d.releve) + '.';
    })();

    // ----- tableau des signatures -----
    (function sig() {
      const s = E.signatures_7j || [];
      const t = $id('t-sig');
      if (!s.length) { t.innerHTML = '<tr><td>Aucune erreur ni avertissement sur 7 jours (messages affichés à l\'utilisateur exclus).</td></tr>'; return; }
      t.innerHTML = '<tr><th>Niveau</th><th>Signature</th><th>Page</th><th>Nombre</th><th>Dernière</th><th>Statut</th></tr>' +
        s.map((x) => `<tr><td><span class="badge ${x.niveau === 'ERROR' ? 'err' : ''}">${x.niveau === 'ERROR' ? 'Erreur' : 'Avert.'}</span></td>` +
          `<td><code>${esc(x.signature)}</code></td><td>${esc(x.pages || '-')}</td><td class="n">${fmt(x.n)}</td>` +
          `<td>${esc(x.dernier)}</td><td><span class="badge ${x.statut === 'nouveau' ? 'nouveau' : ''}">${esc(x.statut)}</span></td></tr>`).join('');
    })();

    // ----- versions -----
    (function versions() {
      const v = Object.entries(E.versions || {}).sort((a, b) => a[0].localeCompare(b[0], 'fr'));
      const t = $id('t-versions');
      if (!v.length) { t.innerHTML = '<tr><td>Aucune ligne « version du code » lue.</td></tr>'; return; }
      t.innerHTML = '<tr><th>Page ou module</th><th>Version</th><th>Vue en ligne depuis</th><th>Dernière fois</th></tr>' +
        v.map(([k, x]) => `<tr><td>${esc(k)}</td><td><code>${esc(x.version)}</code></td><td>${hFr(x.premiere)}</td><td>${hFr(x.vu)}</td></tr>`).join('');
    })();

    // ----- tableau jour par jour -----
    (function histo() {
      const cols = [['date', 'Jour'], ['chargements', 'Pages'], ['pages_creation_compte', 'Création affichée'], ['comptes_crees', 'Comptes'],
        ['inscriptions_porteur', 'F1'], ['inscriptions_accueillant', 'F2'], ['inscriptions_partenaire', 'F3'], ['mises_a_jour_profil', 'Mises à jour'],
        ['residents_crees', 'Résidents créés'], ['erreurs', 'Erreurs'], ['avertissements', 'Avert.'], ['publications', 'Publications'],
        ['revision', 'Révision'], ['porteurs', 'Porteurs'], ['residents', 'Résidents'], ['cartes', 'Cartes'], ['institutions', 'Institutions']];
      $id('t-histo').innerHTML = '<tr>' + cols.map((c) => `<th>${c[1]}</th>`).join('') + '</tr>' +
        [...L].reverse().map((l) => '<tr>' + cols.map(([c], i) => i === 0
          ? `<td>${l.date}${String(l.partiel) === '1' ? ' (incomplet)' : ''}</td>`
          : `<td class="n">${esc(l[c])}</td>`).join('') + '</tr>').join('');
    })();

    const premier = L[0] ? L[0].date : '-';
    if (complete) $id('sous').textContent = `Journaux Wix (Google Cloud Logging), lecture seule. Historique depuis le ${premier}. Page générée le ${D.genere} UTC.`;
    if (complete) $id('pied').textContent = `Sources : historique.csv et etat_site.json (.memory/logs), script tableau_de_bord.mjs ${E.script || ''}. ` +
      `Jours en UTC ; barres claires = jour incomplet. Les chiffres de progression sont ceux que l'accueil calcule au chargement (lignes « compteurs ») : un jour sans visite de l'accueil reprend la dernière valeur.`;
    if (!complete) {
      const age = Date.now() - Date.parse(E.dernier_releve || 0);
      $id('sous').textContent = `Chiffres relevés le ${bruxelles(E.dernier_releve)}. Historique depuis le ${jourFr(premier)}/${premier.slice(0, 4)}.`;
      if (!(age < 48 * 3600e3)) { const a = $id('alerte'); a.textContent = 'Ces chiffres ont plus de 48 heures : la mise à jour quotidienne n\'a pas tourné.'; a.hidden = false; }
      $id('pied').textContent = 'Jours en heure universelle (UTC). Barres claires : jour incomplet. Les pages chargées comptent aussi le travail de l\'équipe dans le back-office.';
    }
  }

  class LpcTableau extends HTMLElement {
    static get observedAttributes() { return ['etat']; }
    constructor() { super(); this.attachShadow({ mode: 'open' }); }
    connectedCallback() { if (!this.getAttribute('etat')) this.message('Chargement des chiffres…'); }
    attributeChangedCallback(nom, ancien, valeur) {
      let s = null;
      try { s = JSON.parse(valeur); } catch (e) { return; }
      if (!s) return;
      if (!s.donnees) { this.message(s.erreur || 'Aucun chiffre à afficher.'); return; }
      const complete = this.getAttribute('vue') === 'complete';
      try {
        this.shadowRoot.innerHTML = '<style>' + CSS + '</style>' + structure(complete);
        peindre(this.shadowRoot, s.donnees, complete);
      } catch (e) { console.error('[LPC][Tableau] affichage KO :', e); this.message('Le tableau de bord n\'a pas pu être affiché.'); }
    }
    message(t) {
      this.shadowRoot.innerHTML = '<style>' + CSS + '</style><div class="fond"><p class="attente" role="status"></p></div>';
      this.shadowRoot.querySelector('.attente').textContent = t;
    }
  }
  if (!customElements.get('lpc-tableau')) customElements.define('lpc-tableau', LpcTableau);
})();
