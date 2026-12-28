// Règles du tableau des priorités (aucun affichage, aucun nom). Testé par logic.test.js
(function (r, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else r.Regles = f(); })(this, function () {
  'use strict';
  const TOURS = 5;
  // Règles reprises de Planning PCE (onglet Congés) : 26 CA par année civile, RC et repos non décomptés, tombée de nuit
  // qui suit incluse d'office, 3 COA en congé le même jour (simple information)
  const CA_MAX = 26, COA_MAX = 3;
  // Trame des 14 semaines (reprise de Priorité COA) : sert d'estimation tant que les plannings 2027-2028 n'existent pas
  const TRAME = ['RF R J M M S S', 'R M M S J R RF', 'S S RF R S N N', 'TN R R RF M M M', 'S N N TN R R RF', 'M S S R RF M M', 'M J S S R R RF', 'M M M N N TN RF', 'R RF R M M S S', 'N TN R RF J M M', 'R M M M S R RF', 'J J J J J R RF', 'J J J J J R RF', 'J J J J J R RF'].map(x => x.split(' '));
  const ANCHOR = Date.parse('2026-12-07');
  const code = (line, d) => { const n = Math.round((Date.parse(d) - ANCHOR) / 864e5), w = Math.floor(n / 7); return TRAME[(((line - 1 + w) % 14) + 14) % 14][n - w * 7]; };

  const err = (m) => { throw new Error(m); };
  const isDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const span = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
  const ranked = s => s.people.filter(p => !p.hors);
  // Comme le tableau papier : ordre inversé aux priorités 2 et 4 (confirmé par Raph, 28 déc. 2026)
  const flip = t => t % 2 === 0;
  function rank(s, id, t) { const l = ranked(s), i = l.findIndex(p => p.id === id); return i < 0 ? null : flip(t) ? l.length - i : i + 1; }
  function sequence(s) {
    const out = [], l = ranked(s);
    for (let t = 1; t <= TOURS; t++) (flip(t) ? l.slice().reverse() : l).forEach(p => out.push({ t, id: p.id }));
    return out;
  }
  const find = (s, t, id) => s.entries.find(e => e.t === t && e.id === id) || null;
  // À qui le tour : première case vide dans l'ordre ; null = les 5 tours sont finis
  const current = s => sequence(s).find(x => !find(s, x.t, x.id)) || null;
  const upcoming = (s, n) => sequence(s).filter(x => !find(s, x.t, x.id)).slice(0, n);
  const periods = s => s.entries.filter(e => !e.pass).concat(s.extras || []);
  const offOn = (s, d) => [...new Set(periods(s).filter(e => e.a <= d && d <= e.b).map(e => e.id))];
  // Déjà posés par d'autres sur la période : nombre maximum le même jour, et qui
  function overlap(s, a, b, except) {
    const o = periods(s).filter(e => e.id !== except && e.a <= b && e.b >= a);
    let max = 0;
    for (let d = a; d <= b; d = addDays(d, 1)) max = Math.max(max, offOn(s, d).filter(i => i !== except).length);
    return { max, list: o };
  }
  function checkPeriod(s, id, a, b) {
    if (!isDate(a) || !isDate(b)) err('dates');
    if (b < a) err('ordre');
    if (a < s.start || b > s.end) err('hors-periode');
    if (periods(s).some(e => e.id === id && e.a <= b && e.b >= a)) err('deja');
  }
  // Décompte estimé d'une période : { ca: { année: n }, n, tn: date de la tombée de nuit ajoutée } ; null si la ligne de trame est inconnue
  function count(s, id, a, b) {
    const p = s.people.find(x => x.id === id); if (!p || !p.line) return null;
    const o = { ca: {}, n: 0, tn: null }, add = d => { const y = d.slice(0, 4); o.ca[y] = (o.ca[y] || 0) + 1; o.n++; };
    for (let d = a; d <= b; d = addDays(d, 1)) if (!/^RF?$/.test(code(p.line, d))) add(d);
    const n = addDays(b, 1); if (code(p.line, n) === 'TN') { o.tn = n; add(n); }
    return o;
  }
  // Congé principal (info RH du 28 déc. 2026, transmise par Raph) : au moins 2 semaines civiles d'affilée, du lundi au
  // dimanche de la semaine suivante, entre le 1er mai et le 31 octobre. Les repos (R, RF, TN…) peuvent en faire partie,
  // mais il faut au moins un jour posé. Simple information. off(d) = jour non travaillé, leave(d) = jour posé.
  function principal(y, off, leave) {
    const last = addDays(y + '-10-31', -13);
    let d = y + '-05-01'; while (new Date(d + 'T12:00:00Z').getUTCDay() !== 1) d = addDays(d, 1);
    for (; d <= last; d = addDays(d, 7)) {
      let ok = true, any = false;
      for (let i = 0; i < 14 && ok; i++) { const x = addDays(d, i); if (leave(x)) any = true; else if (!off(x)) ok = false; }
      if (ok && any) return { a: d, b: addDays(d, 13) };
    }
    return null;
  }
  // Vacances scolaires zone B (Aix-Marseille), jours inclus. Source : service-public.gouv.fr, F31952, lu le 28 déc. 2026
  const SCOLAIRE = [['2027-05-01', '2027-05-02'], ['2027-05-06', '2027-05-09'], ['2027-07-03', '2027-09-01'], ['2027-10-23', '2027-11-07'], ['2027-12-18', '2028-01-02'], ['2028-02-05', '2028-02-20'], ['2028-04-08', '2028-04-23']];
  const school = d => SCOLAIRE.some(([a, b]) => a <= d && d <= b);
  // Couleur de chacun : choisie (jamais deux fois la même), sinon la première libre
  const COLORS = [['Rouge', '#e6194b'], ['Orange', '#f58231'], ['Jaune', '#ffd21f'], ['Vert pomme', '#8bc34a'], ['Vert sapin', '#1b8a3a'], ['Turquoise', '#17b3a6'], ['Bleu ciel', '#4cc9f0'], ['Bleu', '#1f6feb'], ['Bleu nuit', '#1b2f8a'], ['Violet', '#8e44ad'], ['Fuchsia', '#e84fc4'], ['Rose', '#ff9eb5'], ['Marron', '#8b5a2b'], ['Gris', '#6b7280'], ['Sable', '#c9a66b'], ['Lavande', '#b9a5f5']];
  function colors(s) {
    const o = {}, used = new Set(s.people.filter(p => p.color != null).map(p => p.color));
    s.people.forEach((p, i) => { let c = p.color; if (c == null) { c = !used.has(i) && i < COLORS.length ? i : COLORS.findIndex((x, k) => !used.has(k)); if (c < 0) c = i % COLORS.length; used.add(c); } o[p.id] = c; });
    return o;
  }
  // Délai pour poser : jours pleins après le début du tour (heure de Marseille)
  const DAYS = 5;
  const limit = s => s.since && current(s) ? addDays(new Date(s.since).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), s.days || DAYS) : null;
  // CA posés ici par année civile (les congés de janvier à avril 2027 n'y sont pas)
  function totals(s, id, except) {
    const o = {}; periods(s).filter(e => e.id === id && !e.rc && e !== except).forEach(e => { const c = count(s, id, e.a, e.b); if (c) for (const y in c.ca) o[y] = (o[y] || 0) + c.ca[y]; else if (e.ca) { const y = e.a.slice(0, 4); o[y] = (o[y] || 0) + e.ca; } });
    return o;
  }
  // ── Bac à sable (même calcul que les propositions de Planning PCE) ──
  // days : { 'AAAA-MM-JJ': 1 } → périodes de jours qui se suivent
  function runs(days) {
    const out = []; Object.keys(days).sort().forEach(d => { const l = out[out.length - 1]; if (l && addDays(l.b, 1) === d) l.b = d; else out.push({ a: d, b: d }); });
    return out;
  }
  const mine = (s, id) => { const o = {}; periods(s).filter(e => e.id === id).forEach(e => { for (let d = e.a; d <= e.b; d = addDays(d, 1)) o[d] = 1; }); return o; };
  // Repos d'affilée obtenu : les repos du roulement et les congés collés à la période comptent
  // days = null : seulement les repos du roulement, sans les congés voisins
  function stretch(s, id, a, b, days) {
    const p = s.people.find(x => x.id === id), own = days ? Object.assign(mine(s, id), days) : {};
    if (p && p.line) {
      const off = d => own[d] || /^(RF?|TN)$/.test(code(p.line, d));
      for (let g = 0; g < 30 && off(addDays(a, -1)); g++) a = addDays(a, -1);
      for (let g = 0; g < 30 && off(addDays(b, 1)); g++) b = addDays(b, 1);
    }
    return { a, b, n: span(a, b) };
  }
  // n vacations travaillées posées à la suite ; jours déjà à 3 COA et dépassement des 26 CA écartés ; mois facultatif ('2027-08')
  function suggest(s, id, n, days, month) {
    const p = s.people.find(x => x.id === id); if (!p || !p.line) return null;
    const own = Object.assign(mine(s, id), days), work = d => !/^(RF?|TN)$/.test(code(p.line, d)), tot = totals(s, id), c = [];
    runs(days).forEach(r => { const k = count(s, id, r.a, r.b); for (const y in k.ca) tot[y] = (tot[y] || 0) + k.ca[y]; });
    for (let a = s.start; a <= s.end; a = addDays(a, 1)) {
      if (own[a] || !work(a) || (month && a.slice(0, 7) !== month)) continue;
      let k = 0, b = a, ok = true;
      for (let d = a; k < n; d = addDays(d, 1)) {
        if (d > s.end || own[d]) { ok = false; break; }
        if (work(d)) { k++; b = d; if (offOn(s, d).filter(i => i !== id).length >= COA_MAX) { ok = false; break; } }
      }
      if (!ok) continue;
      const q = count(s, id, a, b); if (Object.keys(q.ca).some(y => (tot[y] || 0) + q.ca[y] > CA_MAX)) continue;
      const r = stretch(s, id, a, b, null);
      c.push({ a, b, cost: q.n, from: r.a, to: r.b, len: r.n, ratio: r.n / q.n });
    }
    c.sort((x, y) => y.ratio - x.ratio || y.len - x.len || (x.a < y.a ? -1 : 1));
    const out = []; for (const x of c) { if (out.length < 4 && !out.some(o => x.from <= o.to && x.to >= o.from)) out.push(x); }
    return out;
  }
  // Toucher un jour quand on pose UNE période : premier jour, dernier jour, puis on ajuste
  function tap(a, b, d) {
    if (!a || !b) return [d, d];
    if (d < a) return [d, b];
    if (d > b) return [a, d];
    if (a === b) return ['', ''];
    return d === a ? [addDays(a, 1), b] : d === b ? [a, addDays(b, -1)] : [a, d];
  }
  // Dernière case remplie avant la case en cours (seule annulable par son auteur)
  function last(s) {
    const seq = sequence(s), c = current(s), i = c ? seq.findIndex(x => x.t === c.t && x.id === c.id) : seq.length;
    return i > 0 ? find(s, seq[i - 1].t, seq[i - 1].id) : null;
  }
  // Toute modification passe ici, rejouée sur la version la plus récente : si le tour a changé entre-temps, elle est refusée
  function apply(s, x, admin) {
    const n = change(s, x, admin), k = c => c ? c.t + c.id : '', a = s && s.people ? k(current(s)) : null;
    if (x.type === 'setup' || a !== k(current(n))) n.since = x.at || null; // un nouveau tour commence : le délai repart
    return n;
  }
  function change(s, x, admin) {
    if (x.type === 'setup') {
      if (!admin) err('responsable');
      const ids = new Set(x.state.people.map(p => p.id));
      if (ids.size !== x.state.people.length || !ids.size) err('noms');
      const n = JSON.parse(JSON.stringify(x.state));
      if (s) { if (s.days) n.days = s.days; n.people.forEach(p => { const o = s.people.find(q => q.id === p.id); if (o) { if (o.color != null) p.color = o.color; if (o.line && !p.line) p.line = o.line; } }); }
      if (s && !x.replace) { n.entries = s.entries.filter(e => ids.has(e.id)); n.extras = (s.extras || []).filter(e => ids.has(e.id)); }
      return n;
    }
    if (!s) err('vide');
    const n = JSON.parse(JSON.stringify(s)); n.extras = n.extras || [];
    if (x.type === 'days') { if (!admin) err('responsable'); if (!(x.days >= 1 && x.days <= 30)) err('delai'); n.days = Math.round(x.days); return n; }
    if (x.type === 'add') { // personne hors priorités : l'ordre des rangs ne bouge pas
      if (!admin) err('responsable'); const name = String(x.id || '').trim().toUpperCase();
      if (!name || name.length > 40 || n.people.some(q => q.id.toUpperCase() === name)) err('noms');
      n.people.push({ id: name, name, hors: 1 }); return n;
    }
    const p = n.people.find(q => q.id === x.id); if (!p) err('noms');
    if (x.type === 'remove') { if (!admin) err('responsable'); if (!p.hors) err('action'); n.people = n.people.filter(q => q !== p); n.extras = n.extras.filter(e => e.id !== x.id); return n; }
    if (x.type === 'color') { if (!COLORS[x.color]) err('action'); if (n.people.some(q => q !== p && q.color === x.color)) err('couleur'); p.color = x.color; return n; }
    if (x.type === 'line') { if (x.line && !(x.line >= 1 && x.line <= 14)) err('action'); if (x.line) p.line = x.line; else delete p.line; return n; }
    if (x.type === 'pose' || x.type === 'pass') {
      const c = current(n);
      if (!c || c.t !== x.t || c.id !== x.id) err('tour');
      if (x.type === 'pose') { checkPeriod(n, x.id, x.a, x.b); n.entries.push({ t: x.t, id: x.id, a: x.a, b: x.b, ...(x.rc ? { rc: 1 } : {}), ...(x.ca > 0 && !x.rc ? { ca: Math.min(60, Math.round(x.ca)) } : {}), at: x.at }); }
      else n.entries.push({ t: x.t, id: x.id, pass: 1, at: x.at });
    } else if (x.type === 'clear') { // vider une case : responsable seulement (Raph, 28 déc. : on ne touche pas aux autres hors de son tour)
      const e = find(n, x.t, x.id);
      if (!e) err('tour');
      if (!admin) err('son-tour');
      n.entries = n.entries.filter(k => k !== e);
    } else if (x.type === 'myedit') {
      // Changer les dates d'une priorité déjà posée : seulement pendant son propre tour (Raph, 28 déc. 2026), jamais une
      // priorité passée. Les dates d'avant sont gardées dans « prev » pour pouvoir y revenir.
      const c = current(n), e = find(n, x.t, x.id);
      if (!admin && !(c && c.id === x.id)) err('son-tour');
      if (!e || e.pass || (c && c.t === x.t && c.id === x.id)) err('action');
      n.entries = n.entries.filter(k => k !== e);
      checkPeriod(n, x.id, x.a, x.b);
      const keep = o => ({ a: o.a, b: o.b, ...(o.rc ? { rc: 1 } : {}), ...(o.ca ? { ca: o.ca } : {}) });
      n.entries.push({ t: x.t, id: x.id, a: x.a, b: x.b, ...(x.rc ? { rc: 1 } : {}), ...(x.ca > 0 && !x.rc ? { ca: Math.min(60, Math.round(x.ca)) } : {}), at: e.at, edited: x.at, prev: keep(e) });
    } else if (x.type === 'edit') {
      if (!admin) err('responsable');
      const e = find(n, x.t, x.id); if (!e) err('tour');
      n.entries = n.entries.filter(k => k !== e);
      checkPeriod(n, x.id, x.a, x.b);
      n.entries.push({ t: x.t, id: x.id, a: x.a, b: x.b, ...(x.rc ? { rc: 1 } : {}), ...(x.ca > 0 && !x.rc ? { ca: Math.min(60, Math.round(x.ca)) } : {}), at: x.at });
    } else if (x.type === 'extra') {
      if (current(n) && !admin) err('tour');
      checkPeriod(n, x.id, x.a, x.b); n.extras.push({ id: x.id, a: x.a, b: x.b, ...(x.rc ? { rc: 1 } : {}), ...(x.ca > 0 && !x.rc ? { ca: Math.min(60, Math.round(x.ca)) } : {}), at: x.at });
    } else if (x.type === 'extraDel') {
      n.extras = n.extras.filter(e => !(e.id === x.id && e.a === x.a && e.b === x.b));
    } else err('action');
    return n;
  }
  // Tableau papier collé : « NOM [L3] ; 07/08/2027 ; 22/08/2027 » ([L3] = ligne de trame de la semaine du 7 déc. 2026, facultatif), dans l'ordre des rangs ; « HORS ; NOM » = hors priorités
  function parsePaste(text, start, end) {
    const s = { v: 1, start, end, people: [], entries: [], extras: [] };
    const iso = d => { const m = /^(\d\d?)\/(\d\d?)\/(\d{4})$/.exec(d); const o = m && `${m[3]}-${m[2].padStart(2, 0)}-${m[1].padStart(2, 0)}`; return o && isDate(o) ? o : null; };
    String(text).split(/\n/).map(l => l.trim()).filter(Boolean).forEach((l, i) => {
      let line = 0; const c = l.replace(/\[L(\d+)\]/i, (m, n) => { line = +n; return ''; }).split(';').map(v => v.trim());
      const bad = () => { const e = new Error('ligne'); e.line = i + 1; e.text = l; throw e; };
      if (line > 14) bad();
      if (/^hors$/i.test(c[0])) { if (!c[1]) bad(); s.people.push({ id: c[1], name: c[1], hors: 1, ...(line ? { line } : {}) }); return; }
      if (!c[0] || c.length === 2 || c.length > 3) bad();
      if (s.people.some(p => p.id === c[0])) bad();
      s.people.push({ id: c[0], name: c[0], ...(line ? { line } : {}) });
      if (c.length === 3) {
        const a = iso(c[1]), b = iso(c[2]);
        if (!a || !b || b < a || a < start || b > end) bad();
        s.entries.push({ t: 1, id: c[0], a, b });
      }
    });
    if (!ranked(s).length) err('noms');
    return s;
  }
  function holidays(y) { // jours fériés français
    const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30,
      l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, q = h + l - 7 * m + 114;
    const e = `${y}-${String(q / 31 | 0).padStart(2, 0)}-${String(q % 31 + 1).padStart(2, 0)}`;
    const o = { '01-01': 'Jour de l’an', '05-01': 'Fête du Travail', '05-08': 'Victoire 1945', '07-14': 'Fête nationale', '08-15': 'Assomption', '11-01': 'Toussaint', '11-11': 'Armistice', '12-25': 'Noël' };
    const r = {}; for (const k in o) r[y + '-' + k] = o[k];
    r[addDays(e, 1)] = 'Lundi de Pâques'; r[addDays(e, 39)] = 'Ascension'; r[addDays(e, 50)] = 'Lundi de Pentecôte';
    return r;
  }
  return { principal, SCOLAIRE, school, COLORS, colors, DAYS, limit, TOURS, CA_MAX, COA_MAX, code, count, totals, runs, mine, stretch, suggest, tap, isDate, addDays, span, ranked, rank, sequence, find, current, upcoming, periods, offOn, overlap, last, apply, parsePaste, holidays };
});
