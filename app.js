// Interface de Desiderata COA. Les règles sont dans logic.js, l'envoi chiffré dans team.js.
(function () {
  'use strict';
  const R = window.Regles, T = window.TeamSync, DEMO = window.DEMO || null;
  const START = '2027-05-01', END = '2028-04-30'; 
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const load = k => { try { return localStorage.getItem('dsd_' + k); } catch (e) { return null; } };
  const save = (k, v) => { if (DEMO || st.test) return; try { v == null ? localStorage.removeItem('dsd_' + k) : localStorage.setItem('dsd_' + k, v); } catch (e) { /* stockage plein ou bloqué */ } };
  const st = { s: null, code: null, token: null, me: null, admin: false, tab: 'tour', busy: false, at: null, ready: false, view: 'mois', part: 'pose', test: false, sug: false, who: null, look: null, tv: 'an', m: START.slice(0, 7), pm: null, n: 5, mo: '', pre: null };
  if (DEMO) Object.assign(st, { s: DEMO.state, me: DEMO.me, admin: true, code: 'x', ready: true });
  else {
    st.code = load('code'); st.me = load('me'); st.admin = load('admin') === '1';
    try { st.s = JSON.parse(load('state')); } catch (e) { st.s = null; }
    st.ready = !!st.s;
  }
  const COL = t => `var(--t${t})`;
  const swatch = id => { const c = R.COLORS[R.colors(st.s)[id]]; return `<i class="sw" style="--p:${c ? c[1] : '#888'}"></i>`; };
  const APP_URL = 'https://planning-equipe-coa.github.io/desiderata-coa/';
  const PLANNING_URL = 'https://planning-equipe-coa.github.io/horaires/'; // Planning PCE : ?desi=1 reprend, ?desi=0 retire
  const NOTIF_URL = 'https://desiderata-coa-notif.k8ggjsddnp.workers.dev'; // relais notif/worker.js, à créer par Raph
  const nm = id => { const p = st.s.people.find(x => x.id === id); return p ? p.name : id; };
  const fr = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', Object.assign({ timeZone: 'UTC' }, o));
  const short = d => d.slice(8) + '/' + d.slice(5, 7);
  const per = e => e.pass ? 'Passe son tour' : `${short(e.a)} au ${short(e.b)}/${e.b.slice(0, 4)}${e.rc ? ' (RC)' : ''}`;
  // Personne affichée dans « Mes congés » : moi, ou celle que regarde le responsable (sans devenir « Je suis »)
  const seen = () => (st.admin && st.look) || st.me;
  const isMe = id => st.me === id;
  const can = id => st.admin || isMe(id);
  const ERR = {
    tour: 'Ce n’est plus ce tour : le tableau vient de changer. Vérifie à qui c’est.', 'son-tour': 'Tu peux modifier tes dates seulement pendant ton tour.',
    dates: 'Indique une date de début et une date de fin.', ordre: 'La fin est avant le début.', 'hors-periode': 'Les dates doivent aller du 1er mai 2027 au 30 avril 2028.',
    couleur: 'Cette couleur vient d’être prise. Choisis-en une autre.', delai: 'Le délai doit être de 1 à 30 jours.',
    deja: 'Cette personne a déjà posé des jours dans cette période.', code: 'Code d’équipe incorrect.', cle: 'GitHub refuse la clé de l’équipe. Préviens le responsable.',
    depot: 'Le dépôt des données est introuvable.', conflit: 'Quelqu’un a enregistré en même temps. Réessaie.', responsable: 'Réservé au responsable.', noms: 'La liste des noms est vide ou contient un doublon.',
    action: 'Action impossible : le tableau a peut-être changé. Vérifie et réessaie.', vide: 'Le tableau n’est pas encore créé.'
  };
  const msg = e => ERR[e.message] || 'Pas de connexion. Rien n’a été enregistré, réessaie.';
  let tt; const toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, 4500); };

  // ── Partage ──
  async function connect(code) {
    const r = await T.checkCode(code);
    if (r.status !== 'ok') throw new Error('depot');
    st.code = code; st.token = r.token; save('code', code);
  }
  function keep(state, at) {
    st.s = state; st.at = at; st.ready = true; save('state', JSON.stringify(state));
    if (state && st.me && !state.people.some(p => p.id === st.me)) { st.me = null; save('me', null); }
    if (state && !state.people.some(p => p.id === st.look)) st.look = null;
  }
  async function sync(loud) {
    if (DEMO || st.test || !st.code || st.busy) return;
    st.busy = true; $('sync').textContent = 'Vérification…';
    let changed = false;
    try {
      if (!st.token) await connect(st.code);
      const cur = await T.readWithKey(T.PLAN_FILE, st.token);
      const at = cur && T.envelopeAt(cur.text);
      if (!cur) { changed = !st.ready; st.ready = true; st.s = null; }
      else if (at !== st.at || !st.s) { const was = turnKey(); keep(await T.decrypt(cur.text, st.code), at); changed = true; if (load('push') && was !== turnKey()) pushTurn(); }
      $('sync').textContent = 'À jour, ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      if (e.message === 'code') { st.code = null; save('code', null); changed = true; }
      $('sync').textContent = 'Hors ligne'; if (loud) toast(msg(e));
    }
    st.busy = false;
    // ne pas effacer une saisie en cours si rien n'a changé
    if (changed) render();
  }
  async function send(x, ok) {
    if (st.busy) { toast('Vérification en cours, réessaie dans un instant.'); return false; }
    st.busy = true; x.at = new Date().toISOString(); const before = turnKey();
    try {
      if (DEMO || st.test) keep(R.apply(st.s, x, st.admin), x.at);
      else {
        $('sync').textContent = 'Envoi…';
        if (!st.token) await connect(st.code);
        let out;
        const r = await T.publishPlan(st.code, st.token, st.me || 'responsable', remote => { out = R.apply(remote, x, st.admin); return { plan: out }; }, undefined, 'Desiderata mis à jour');
        keep(Object.assign({}, out, { at: r.at }), r.at); $('sync').textContent = 'Enregistré';
        if (before !== turnKey() || x.type === 'days') pushTurn();
      }
      st.busy = false; st.pre = null; closeDlg(); render(); if (ok) toast(ok); return true;
    } catch (e) {
      st.busy = false; if (!DEMO) $('sync').textContent = ''; toast(msg(e));
      if (e.message === 'tour') sync(); return false;
    }
  }

  // ── Notifications : le relais ne reçoit que des empreintes, jamais un nom ──
  const turnKey = () => { const c = st.s && R.current(st.s); return c ? c.t + '|' + c.id : ''; };
  const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const hash = async x => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const whoKey = id => hash('desiderata-qui|' + T.normCode(st.code) + '|' + id);
  async function relay(path, body) {
    const r = await fetch(NOTIF_URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ key: await hash('desiderata-coa-notif|' + T.normCode(st.code)) }, body)) });
    if (!r.ok) throw new Error('relais'); return r.json();
  }
  async function pushTurn() { // jamais bloquant : le congé est déjà enregistré
    try { const c = R.current(st.s); await relay('/turn', c ? { who: await whoKey(c.id), t: c.t, limit: R.limit(st.s) } : {}); } catch (e) { /* relais absent : bouton « Prévenir » */ }
  }
  async function mySub() { try { return await (await navigator.serviceWorker.ready).pushManager.getSubscription(); } catch (e) { return null; } }
  const sendSub = async sub => { await relay('/subscribe', { sub: sub.toJSON(), who: st.me ? await whoKey(st.me) : null, resp: st.admin }); save('push', String(Date.now())); };
  async function resub() { if (DEMO || st.test || !load('push') || !st.code) return; const s = await mySub(); if (s) sendSub(s).catch(() => { /* réessai à la prochaine ouverture */ }); }
  async function enablePush() {
    if (await Notification.requestPermission() !== 'granted') throw new Error('refus');
    let s = await mySub();
    if (!s) {
      const v = await (await fetch(NOTIF_URL + '/vapid')).json(), k = v.key.replace(/-/g, '+').replace(/_/g, '/');
      s = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(k + '==='.slice((k.length + 3) % 4)), c => c.charCodeAt(0)) });
    }
    await sendSub(s); await relay('/test', { endpoint: s.endpoint });
    pushTurn(); // relais tout neuf : lui donner le tour en cours (ignoré s'il le connaît déjà)
  }

  // ── Fenêtre ──
  let back = null;
  const openDlg = h => { back = document.activeElement; $('dlgBox').innerHTML = h; $('dlg').hidden = false; const f = $('dlgBox').querySelector('input,button'); if (f) f.focus({ preventScroll: true }); };
  const closeDlg = () => { $('dlg').hidden = true; $('dlgBox').innerHTML = ''; if (back && back.isConnected) back.focus({ preventScroll: true }); };
  $('dlg').addEventListener('click', e => { if (e.target.id === 'dlg' || e.target.closest('[data-close]')) closeDlg(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeDlg(); });
  const CLOSE = '<button class="btn" type="button" data-close>Fermer</button>';

  // ── Bac à sable : gardé sur ce téléphone seulement, jamais envoyé. 3 essais par personne ──
  let sand = {}; try { sand = JSON.parse(load('sand')) || {}; } catch (e) { sand = {}; }
  const box = id => sand[id] || (sand[id] = { cur: 0, t: [{}, {}, {}] });
  const trial = id => box(id).t[box(id).cur];
  const keepSand = () => save('sand', JSON.stringify(sand));
  function setDays(id, a, b, add) { // les jours déjà posés pour de vrai ne bougent pas
    const own = R.mine(st.s, id), t = trial(id);
    for (let d = a; d <= b; d = R.addDays(d, 1)) { if (add && !own[d]) t[d] = 1; else if (!add) delete t[d]; }
    keepSand();
  }

  // ── Calendrier d'une personne : mois (touchable) et année ──
  const HOL = Object.assign({}, R.holidays(2027), R.holidays(2028));
  const MONTHS = []; for (let y = 2027, m = 5; MONTHS.length < 12; m === 12 ? (y++, m = 1) : m++) MONTHS.push(`${y}-${String(m).padStart(2, '0')}`);
  const LEGEND = '<span class="lsco">Trait bleu</span> : vacances scolaires, zone B. Jour souligné : férié.';
  const mName = m => fr(m + '-01', { month: 'long', year: 'numeric' });
  function days(m, cell) {
    const lead = (new Date(m + '-01T12:00:00Z').getUTCDay() + 6) % 7; let g = '';
    for (let d = m + '-01'; d.slice(0, 7) === m; d = R.addDays(d, 1)) g += cell(d, g ? '' : `grid-column:${lead + 1};`);
    return `<div class="days">${[...'LMMJVSD'].map(x => `<i>${x}</i>`).join('')}${g}</div>`;
  }
  const tourOf = (id, d) => { const e = st.s.entries.find(x => x.id === id && !x.pass && x.a <= d && d <= x.b); return e ? e.t : (st.s.extras || []).some(x => x.id === id && x.a <= d && d <= x.b) ? 0 : null; };
  function monthGrid(id, m, on, live) { // on(d) : jour choisi (essai ou période en cours) ; live = touchable
    const p = st.s.people.find(x => x.id === id), i = MONTHS.indexOf(m);
    return `<div class="mnav"><button type="button" class="btn small" data-mv="-1" ${i ? '' : 'disabled'} aria-label="Mois précédent">‹</button><b aria-live="polite">${mName(m)}</b><button type="button" class="btn small" data-mv="1" ${i < 11 ? '' : 'disabled'} aria-label="Mois suivant">›</button></div>` + days(m, (d, css) => {
      const t = tourOf(id, d), n = R.offOn(st.s, d).filter(x => x !== id).length, c = p && p.line ? R.code(p.line, d) : '', o = on(d);
      return `<${live ? 'button type="button"' : 'div'} class="d p ${t !== null ? 'posed' : ''} ${o ? 'on' : ''} ${HOL[d] ? 'f' : ''} ${R.school(d) ? 'sco' : ''} ${/^RF?$/.test(c) ? 'rest' : ''}" style="${css}${t !== null ? `--c:${COL(t)}` : ''}" data-d="${d}" ${live ? `aria-pressed="${!!o}"` : ''} aria-label="${fr(d, { day: 'numeric', month: 'long' })}${c ? ', ' + c : ''}${n ? `, ${n} collègues en congé` : ''}${t ? ', priorité ' + t : ''}">${+d.slice(8)}<small>${c}</small>${n ? `<u class="${n >= R.COA_MAX ? 'full' : ''}">${n}</u>` : ''}</${live ? 'button' : 'div'}>`;
    });
  }
  const yearGrid = (id, on) => `<div class="year">${MONTHS.map(m => `<button type="button" class="mini" data-act="goto" data-m="${m}" aria-label="Ouvrir ${mName(m)}"><b>${mName(m)}</b>${days(m, (d, css) => { const t = tourOf(id, d); return `<span class="${t !== null ? 'posed' : on(d) ? 'on' : ''} ${HOL[d] ? 'f' : ''} ${R.school(d) ? 'sco' : ''}" style="${css}${t !== null ? `--c:${COL(t)}` : ''}">${+d.slice(8)}</span>`; })}</button>`).join('')}</div>`;

  // Gestes repris de Planning PCE : toucher un jour, appui long (300 ms) puis glisser pour plusieurs, geste vif pour changer de mois
  function wire(el, h) {
    let timer = null, s = null, drag = null, skip = false;
    const at = (x, y) => { const c = document.elementFromPoint(x, y), k = c && c.closest('.d[data-d]'); return k && el.contains(k) ? k.dataset.d : null; };
    const paint = () => { const [a, b] = [drag.a, drag.b].sort(); el.querySelectorAll('.d[data-d]').forEach(c => c.classList.toggle('drag', c.dataset.d >= a && c.dataset.d <= b)); };
    const stop = () => { clearTimeout(timer); timer = null; };
    const begin = (x, y, touch) => {
      stop(); s = { x, y, t: Date.now(), touch }; const k = at(x, y); if (!k) return;
      timer = setTimeout(() => { timer = null; drag = { a: k, b: k }; if (navigator.vibrate) navigator.vibrate(15); paint(); }, 300);
    };
    const move = (x, y) => { if (timer && Math.hypot(x - s.x, y - s.y) > 12) stop(); if (!drag) return; const k = at(x, y); if (k && k !== drag.b) { drag.b = k; paint(); } };
    const end = (x, y) => {
      stop(); const d = drag, q = s; drag = null; s = null;
      if (d) { skip = true; setTimeout(() => { skip = false; }, 450); const [a, b] = [d.a, d.b].sort(); if (a === b) h.tap(a); else h.range(a, b, d.a); return; }
      if (q && q.touch && x != null && Date.now() - q.t < 300 && Math.abs(x - q.x) > 70 && Math.abs(x - q.x) > 2 * Math.abs(y - q.y)) { skip = true; setTimeout(() => { skip = false; }, 450); h.month(x < q.x ? 1 : -1); }
    };
    el.addEventListener('touchstart', e => { if (e.touches.length === 1) begin(e.touches[0].clientX, e.touches[0].clientY, true); else stop(); }, { passive: true });
    el.addEventListener('touchmove', e => { const t = e.touches[0]; move(t.clientX, t.clientY); if (drag) e.preventDefault(); }, { passive: false });
    el.addEventListener('touchend', e => { const t = e.changedTouches[0]; end(t.clientX, t.clientY); });
    el.addEventListener('touchcancel', () => { stop(); drag = null; s = null; el.querySelectorAll('.drag').forEach(c => c.classList.remove('drag')); });
    el.addEventListener('mousedown', e => {
      if (e.button) return; begin(e.clientX, e.clientY, false);
      const mm = v => move(v.clientX, v.clientY), mu = v => { removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); end(v.clientX, v.clientY); };
      addEventListener('mousemove', mm); addEventListener('mouseup', mu);
    });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('click', e => {
      if (skip) { e.preventDefault(); return; }
      const v = e.target.closest('[data-mv]'), c = e.target.closest('button.d[data-d]');
      if (v) h.month(+v.dataset.mv); else if (c) h.tap(c.dataset.d);
    });
  }
  const shiftMonth = (m, n) => MONTHS[Math.max(0, Math.min(11, MONTHS.indexOf(m) + n))];
  // Calendrier du formulaire : une seule période, toujours d'accord avec les champs de dates
  function wireForm(f) {
    const el = f.querySelector('.pick'), A = f.querySelector('#fa'), B = f.querySelector('#fb'), id = f.dataset.id;
    const draw = () => { el.innerHTML = monthGrid(id, st.pm, d => A.value && B.value && A.value <= d && d <= B.value, true); info(f); };
    const put = (a, b) => { const own = R.mine(st.s, id); A.value = a; B.value = b; if (f.unconfirm) f.unconfirm(); draw(); if (a) for (let d = a; d <= b; d = R.addDays(d, 1)) if (own[d] && !/edit/.test(f.dataset.type)) { toast('Attention : des jours sont déjà posés dans cette période.'); break; } };
    f.put = (a, b) => { st.pm = a.slice(0, 7); put(a, b); };
    if (A.value) st.pm = A.value.slice(0, 7); else st.pm = st.pm || START.slice(0, 7);
    wire(el, { tap: d => put(...R.tap(A.value, B.value, d)), range: put, month: n => { st.pm = shiftMonth(st.pm, n); draw(); } });
    f.unconfirm = () => unconfirm(f);
    f.addEventListener('change', e => { unconfirm(f); if (e.target === A && MONTHS.includes(A.value.slice(0, 7))) st.pm = A.value.slice(0, 7); if (e.target !== f) draw(); });
    draw();
  }

  // ── Propositions (comme Planning PCE) : dans le formulaire, « Choisir » remplit les dates ; ailleurs, « Essayer » va au bac à sable ──
  const sugBox = (id, mode) => `<details class="sug" data-id="${esc(id)}" data-mode="${mode}" ${st.sug ? 'open' : ''}><summary>Propositions pour maximiser ${isMe(id) ? 'tes' : 'les'} vacances</summary><div></div></details>`;
  function fillSug(el) {
    const id = el.dataset.id, form = el.dataset.mode === 'form', t = !form && st.part === 'sand' ? trial(id) : {}, g = R.suggest(st.s, id, st.n, t, st.mo);
    const long = d => fr(d, { weekday: 'short', day: 'numeric', month: 'short' });
    el.lastElementChild.innerHTML = !g ? `<p>Il faut d’abord indiquer le roulement : l’appli s’en sert pour coller les congés aux repos. À mi-temps, ce calcul n’est pas possible.</p><button type="button" class="btn small" data-act="lines" data-id="${esc(id)}">Renseigner le roulement</button>`
      : `<p class="muted">Le plus de jours de repos à la suite pour le moins de CA. Les jours où 3 COA sont déjà en congé sont écartés.</p><p class="lab">Jours de travail à poser</p>${sel('n', [[1, 1], [3, 3], [5, 5], [10, 10], [15, 15]], st.n)}<label for="mo">Quand</label><select id="mo"><option value="">Toute l’année</option>${MONTHS.map(m => `<option value="${m}" ${m === st.mo ? 'selected' : ''}>${mName(m)}</option>`).join('')}</select>
      ${g.length ? `<ol class="next">${g.map(x => `<li><span class="grow"><b>${x.len} jours de repos pour ${x.cost} CA</b><br>Libre du ${long(x.from)} au ${long(x.to)}<br><span class="muted">À poser : ${x.a === x.b ? long(x.a) : `${long(x.a)} au ${long(x.b)}`}</span></span><button type="button" class="btn small" data-act="${form ? 'wish' : 'sadd'}" data-a="${x.a}" data-b="${x.b}">${form ? 'Choisir' : 'Essayer'}</button></li>`).join('')}</ol><p class="muted">Estimation d’après ton roulement théorique : à vérifier quand le planning sortira.</p>` : '<p>Aucune proposition ici : trop de collègues déjà en congé, ou plus assez de CA. Essaie moins de jours ou un autre mois.</p>'}`;
  }
  const refreshSug = () => document.querySelectorAll('details.sug').forEach(el => { if (el.open) fillSug(el); });
  document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.sug')) { st.sug = e.target.open; if (st.sug) fillSug(e.target); } }, true);

  // ── Formulaire de pose ──
  const wishes = id => { // périodes préparées dans le bac à sable de cette personne
    const seen = {}, l = []; if (sand[id]) sand[id].t.forEach(t => R.runs(t).forEach(r => { const k = r.a + r.b; if (!seen[k]) { seen[k] = 1; l.push(r); } }));
    return l.length ? `<p class="lab">Reprendre du bac à sable</p><div class="chips">${l.map(r => `<button type="button" class="btn small" data-act="wish" data-a="${r.a}" data-b="${r.b}">${short(r.a)} au ${short(r.b)}</button>`).join('')}</div>` : '';
  };
  const poseForm = (id, t, title, e, extraBtn, type) => `<form class="pose" data-id="${esc(id)}" data-t="${t}" data-type="${type || (e ? 'edit' : t ? 'pose' : 'extra')}">
    <h2>${title}</h2>${t && !e ? `<p class="muted">${esc(nm(id))}, priorité ${t}</p>` : ''}<div class="two"><div><label for="fa">Du</label><input id="fa" type="date" min="${st.s.start}" max="${st.s.end}" value="${e && e.a || (t && st.pre || {}).a || ''}" required></div>
    <div><label for="fb">Au (inclus)</label><input id="fb" type="date" min="${st.s.start}" max="${st.s.end}" value="${e && e.b || (t && st.pre || {}).b || ''}" required></div></div>
    <p class="muted hint">Ou au doigt : touche le premier puis le dernier jour. Appui long puis glisser pour prendre plusieurs jours d’un coup.</p><div class="pick"></div>
    ${!e && t ? wishes(id) : ''}${!e ? sugBox(id, 'form') : ''}<label for="ft">Type de jours</label><select id="ft"><option value="">CA, congés annuels</option><option value="1" ${e && e.rc ? 'selected' : ''}>RC, récupérations (non décomptées)</option></select>
    ${st.s.people.find(p => p.id === id).line ? '' : `<label for="fc">Nombre de CA décomptés, si tu le connais</label><input id="fc" type="number" inputmode="numeric" min="0" max="60" value="${e && e.ca || ''}">`}
    <div class="info" aria-live="polite"></div><div class="acts"><button class="btn go">Enregistrer</button>${extraBtn || ''}</div></form>`;
  function info(f) {
    const a = f.querySelector('#fa').value, b = f.querySelector('#fb').value, o = f.querySelector('.info');
    if (!a || !b) { o.innerHTML = ''; return; }
    if (b < a) { o.innerHTML = '<span class="warn">La fin est avant le début.</span>'; return; }
    if (a < st.s.start || b > st.s.end) { o.innerHTML = `<span class="warn">${ERR['hors-periode']}</span>`; return; }
    const v = R.overlap(st.s, a, b, f.dataset.id), n = R.span(a, b);
    const id = f.dataset.id, rc = !!f.querySelector('#ft').value, k = R.count(st.s, id, a, b), old = /edit/.test(f.dataset.type) ? R.find(st.s, +f.dataset.t, id) : null, tot = R.totals(st.s, id, old);
    let ca = '';
    if (rc) ca = ' RC : non décomptées des CA.';
    else if (k) {
      for (const y in k.ca) tot[y] = (tot[y] || 0) + k.ca[y];
      ca = ` Environ <b>${k.n} CA</b> décompté${k.n > 1 ? 's' : ''}, sans les repos${k.tn ? `, tombée de nuit du ${short(k.tn)} incluse` : ''}.` + Object.keys(k.ca).map(y => `<br><span class="${tot[y] > R.CA_MAX ? 'warn' : ''}">Total posé ici pour ${y} : ${tot[y]} sur ${R.CA_MAX}${tot[y] > R.CA_MAX ? ', c’est trop' : ''}.</span>`).join('');
    } else ca = ' CA à compter soi-même : roulement non renseigné.';
    o.innerHTML = `<b>${n} jour${n > 1 ? 's' : ''}</b> de date à date.${ca}<br>` + (v.list.length
      ? ` <span class="${v.max >= R.COA_MAX ? 'warn' : ''}">Jusqu’à ${v.max} collègue${v.max > 1 ? 's' : ''} déjà en congé le même jour${v.max >= R.COA_MAX ? ' (repère : 3 COA)' : ''} :</span><ul>${v.list.map(e => `<li>${esc(nm(e.id))}, ${per(e)}</li>`).join('')}</ul>`
      : ' Personne d’autre n’a posé sur ces dates.');
  }
  const unconfirm = f => { if (!f.dataset.ok) return; delete f.dataset.ok; f.querySelector('.go').textContent = 'Enregistrer'; const n = f.querySelector('.confirm'); if (n) n.remove(); };
  document.addEventListener('input', e => { const f = e.target.closest('form.pose[data-id]'); if (!f) return; unconfirm(f); if (e.target.id === 'fa' && !f.querySelector('#fb').value) f.querySelector('#fb').value = e.target.value; info(f); });
  document.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target;
    if (f.matches('form.pose[data-id]')) {
      const b = f.querySelector('.go');
      if (!f.dataset.ok) { // 1er appui : récapitulatif, 2e appui : enregistrement
        const a = f.querySelector('#fa').value, z = f.querySelector('#fb').value;
        if (!a || !z || z < a) { info(f); return; }
        f.dataset.ok = '1'; b.textContent = `Confirmer du ${short(a)} au ${short(z)}`;
        const n = f.querySelector('.confirm') || f.querySelector('.acts').insertAdjacentElement('beforebegin', Object.assign(document.createElement('p'), { className: 'confirm' }));
        n.textContent = f.dataset.type === 'pose' ? 'Vérifie bien : ensuite, tu ne pourras changer ces dates qu’à ton prochain tour.' : 'Vérifie les dates, puis confirme.';
        return;
      }
      b.disabled = true;
      await send({ type: f.dataset.type, t: +f.dataset.t, id: f.dataset.id, a: f.querySelector('#fa').value, b: f.querySelector('#fb').value, rc: f.querySelector('#ft').value ? 1 : 0, ca: f.querySelector('#fc') ? +f.querySelector('#fc').value : 0 }, f.dataset.type === 'myedit' ? 'Dates modifiées. Le tour reste à toi.' : 'Congés enregistrés.');
      if (b.isConnected) b.disabled = false;
    } else if (f.id === 'join') {
      const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Vérification…';
      try { await connect($('code').value); await sync(true); render(); } catch (x) { toast(msg(x)); b.disabled = false; b.textContent = 'Entrer'; }
    } else if (f.id === 'unlock') {
      const b = f.querySelector('button'); b.disabled = true;
      try {
        if (!st.token) await connect(st.code);
        const p = await T.readWithKey('planning.enc', st.token), d = p && await T.decrypt(p.text, st.code);
        if (!d || !d.admin) toast('Aucun code responsable n’est défini dans Planning PCE.');
        else if (await T.checkSecret($('secret').value, d.admin)) { st.admin = true; save('admin', '1'); render(); resub(); toast('Mode responsable activé.'); }
        else toast('Code responsable incorrect.');
      } catch (x) { toast(msg(x)); }
      if (b.isConnected) b.disabled = false;
    } else if (f.id === 'add') { await send({ type: 'add', id: $('an').value }, 'Personne ajoutée. Elle peut choisir son nom dans « Je suis ».');
    } else if (f.id === 'delay') { await send({ type: 'days', days: +$('nd').value }, 'Délai enregistré.');
    } else if (f.id === 'paste') {
      let s; try { s = R.parsePaste($('txt').value, START, END); } catch (x) { toast(x.message === 'ligne' ? `Ligne ${x.line} à corriger : « ${x.text} »` : msg(x)); return; }
      const c = R.current(s);
      st.draft = s;
      openDlg(`<h2>Vérifie avant d’enregistrer</h2><p>${R.ranked(s).length} rangs, ${s.people.length - R.ranked(s).length} hors priorités, ${s.entries.length} périodes déjà posées. ${c ? `Prochain : <b>${esc(c.id)}</b> (priorité ${c.t}).` : ''}</p>${st.s ? '<p class="warn">Tout le tableau actuel sera remplacé, y compris les congés déjà posés dans l’appli.</p>' : ''}<div class="acts"><button class="btn go" data-act="setup">Enregistrer le tableau</button>${CLOSE}</div>`);
    }
  });

  // ── Écrans ──
  function hero() {
    $('testNote').hidden = !st.test;
    const h = $('hero'), root = document.documentElement;
    if (!st.s) { h.innerHTML = '<h1>Congés 2027-2028</h1><p>Du 1er mai 2027 au 30 avril 2028, chacun son tour.</p>'; root.style.setProperty('--now', COL(1)); return; }
    const c = R.current(st.s), n = R.ranked(st.s).length;
    root.style.setProperty('--now', COL(c ? c.t : 0));
    const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = ['#d9dcd6', '#a9d08e', '#9bc2e6', '#ffe94d', '#f4a460', '#c39bd3'][c ? c.t : 0];
    if (!c) { h.innerHTML = '<h1>Les 5 priorités sont posées</h1><p>Chacun peut encore poser des jours hors priorités.</p>'; return; }
    const r = R.rank(st.s, c.id, c.t), done = R.sequence(st.s).filter(x => x.t === c.t);
    h.innerHTML = `<p class="pre">${isMe(c.id) ? 'C’est ton tour' : 'C’est au tour de'}</p><h1>${esc(nm(c.id))}</h1><p>Priorité ${c.t}, rang ${r} sur ${n}${deadline()}</p>
      <div class="prog" role="img" aria-label="${r - 1} sur ${n} ont posé en priorité ${c.t}">${done.map(x => `<i class="${x.id === c.id ? 'cur' : R.find(st.s, x.t, x.id) ? 'ok' : ''}"></i>`).join('')}</div>`;
  }
  function deadline() {
    const l = R.limit(st.s); if (!l) return '';
    const n = R.span(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), l) - 1;
    return n < 0 ? `<br><b>Délai dépassé depuis le ${short(l)}</b>` : `<br>À poser avant le <b>${fr(l, { weekday: 'long', day: 'numeric', month: 'long' })}</b> au soir`;
  }
  const PASS = '<button class="btn" type="button" data-act="askpass">Passer ce tour</button>';
  function tour() {
    const s = st.s, c = R.current(s); let h = '';
    if (!st.me && !st.admin) h += `<h2>Qui es-tu ?</h2>${who()}<p class="muted">Il faut choisir ton nom pour pouvoir poser.</p>`;
    if (c && can(c.id)) h += poseForm(c.id, c.t, 'Poser les congés', null, PASS);
    if (!c && st.me) h += poseForm(st.me, 0, 'Poser hors priorités');
    if (c && st.me && !isMe(c.id)) {
      const seq = R.upcoming(s, 999), i = seq.findIndex(x => x.id === st.me), hors = (s.people.find(p => p.id === st.me) || {}).hors;
      h += `<h2>Et toi ?</h2><p>${hors ? 'Tu es hors priorités : tu poseras quand les 5 tours seront finis.' : i < 0 ? 'Tu as posé toutes tes priorités.' : `Encore <b>${i} personne${i > 1 ? 's' : ''}</b> avant ta priorité ${seq[i].t}.`}</p>`;
    }
    if (c && can(c.id)) h += mineToEdit(c.id);
    const l = R.last(s);
    if (l && st.admin) h += `<p>Dernier passage : <b>${esc(nm(l.id))}</b>, ${per(l)}.</p><button class="btn small" data-act="clear" data-t="${l.t}" data-id="${esc(l.id)}">Annuler ce passage</button>`;
    if (c) h += `<h2>Les suivants</h2><ol class="next">${R.upcoming(s, 7).slice(1).map(x => `<li><span class="rk" style="--c:${COL(x.t)}">${R.rank(s, x.id, x.t)}</span><span><b>${esc(nm(x.id))}</b><br><span class="muted">Priorité ${x.t}</span></span></li>`).join('')}</ol>
      ${DEMO || st.test ? '' : '<div class="acts"><button class="btn" data-act="share">Prévenir la personne dont c’est le tour</button></div>'}`;
    return h;
  }
  // Pendant son tour : changer les dates d'une priorité déjà posée, ou revenir aux dates d'avant (Raph, 28 déc. 2026)
  function mineToEdit(id) {
    const c = R.current(st.s), l = st.s.entries.filter(e => e.id === id && !e.pass && !(c && c.t === e.t)).sort((x, y) => x.t - y.t);
    if (!l.length) return '';
    return `<h2>Mes priorités déjà posées</h2><p class="muted">Pendant ton tour, tu peux encore changer leurs dates. Après, elles ne bougent plus jusqu’à ton prochain tour.</p><ol class="next">${l.map(e => `<li><span class="rk" style="--c:${COL(e.t)}">${e.t}</span><span class="grow"><b>${per(e)}</b>${e.prev ? `<br><span class="muted">Avant : ${per(e.prev)}</span>` : ''}</span><button type="button" class="btn small" data-act="myedit" data-t="${e.t}" data-id="${esc(id)}">Modifier</button>${e.prev ? `<button type="button" class="btn small" data-act="myback" data-t="${e.t}" data-id="${esc(id)}">Revenir avant</button>` : ''}</li>`).join('')}</ol>`;
  }
  const who = () => `<label for="me">Je suis</label><select id="me"><option value="">Choisir mon nom</option>${st.s.people.map(p => `<option value="${esc(p.id)}" ${isMe(p.id) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
  const extras = id => (st.s.extras || []).filter(e => e.id === id);
  function table() {
    const s = st.s, c = R.current(s), ts = [1, 2, 3, 4, 5];
    const x = id => `<td><div class="pad">${extras(id).map(e => can(id) ? `<button class="btn small" data-act="xdel" data-id="${esc(id)}" data-a="${e.a}" data-b="${e.b}">${per(e)}</button>` : per(e)).join('<br>')}</div></td>`;
    const row = p => `<tr class="${isMe(p.id) ? 'me' : ''}"><th class="name" scope="row">${swatch(p.id)}${esc(p.name)}</th>${ts.map(t => {
      if (p.hors) return '<td></td>';
      const e = R.find(s, t, p.id), cur = c && c.t === t && c.id === p.id, tag = e && st.admin ? 'button' : 'div';
      return `<td><${tag} class="cell ${cur ? 'cur' : ''}" style="--c:${COL(t)}" ${tag === 'button' ? `data-act="cell" data-t="${t}" data-id="${esc(p.id)}"` : ''}><b>${R.rank(s, p.id, t)}</b><span>${e ? per(e) : cur ? '<strong>À son tour</strong>' : ''}</span></${tag}></td>`;
    }).join('')}${x(p.id)}</tr>`;
    return `<h2>Tableau des priorités, 1er mai 2027 au 30 avril 2028</h2><p class="muted noprint">Fais glisser vers la gauche pour voir les 5 priorités.${st.admin ? ' Touche une période pour la corriger.' : ''}</p>
      <div class="scroll"><table class="tbl"><thead><tr><th class="name">Nom</th>${ts.map(t => `<th style="--c:${COL(t)}">Priorité ${t}</th>`).join('')}<th style="--c:var(--t0)">Hors priorités</th></tr></thead><tbody>${s.people.map(row).join('')}</tbody></table></div>
      ${DEMO ? '' : '<div class="acts"><button class="btn" data-act="print">Imprimer ou PDF</button></div>'}`;
  }
  function teamYear() {
    const s = st.s, col = R.colors(s);
    return `<div class="year">${MONTHS.map(m => `<button type="button" class="mini tm" data-act="tgoto" data-m="${m}" aria-label="Ouvrir ${mName(m)}"><b>${mName(m)}</b>${days(m, (d, css) => {
      const off = R.offOn(s, d).filter(i => !st.who || st.who === i), n = R.offOn(s, d).length;
      return `<span class="${HOL[d] ? 'f' : ''} ${R.school(d) ? 'sco' : ''} ${n >= R.COA_MAX ? 'full' : ''}" style="${css}">${+d.slice(8)}<em>${off.map(i => `<i style="--p:${R.COLORS[col[i]][1]}"></i>`).join('')}</em></span>`; })}</button>`).join('')}</div>`;
  }
  function cal() {
    const s = st.s, hol = Object.assign({}, R.holidays(2027), R.holidays(2028)), col = R.colors(s); let h = '', d = s.start;
    while (d <= s.end) {
      const m = d.slice(0, 7), lead = (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7; let g = '';
      for (; d.slice(0, 7) === m; d = R.addDays(d, 1)) {
        const off = R.offOn(s, d), n = off.length;
        g += `<button class="d t ${hol[d] ? 'f' : ''} ${R.school(d) ? 'sco' : ''} ${n >= 4 ? 'over' : ''}" ${g ? '' : `style="grid-column:${lead + 1}"`} data-act="day" data-d="${d}" aria-label="${fr(d, { day: 'numeric', month: 'long' })}, ${n} en congé">${+d.slice(8)}${n ? `<u class="${n >= R.COA_MAX ? 'full' : ''}">${n}</u>` : ''}<em>${off.map(i => `<i class="${st.who && st.who !== i ? 'dim' : ''}" style="--p:${R.COLORS[col[i]][1]}"></i>`).join('')}</em></button>`;
      }
      h += `<section class="month" data-month="${m}"><h3>${fr(m + '-01', { month: 'long', year: 'numeric' })}</h3><div class="days">${[...'LMMJVSD'].map(x => `<i>${x}</i>`).join('')}${g}</div></section>`;
    }
    return `<h2>Qui est en congé</h2><p class="muted noprint">Touche un nom pour ne voir que lui, puis touche-le encore pour revoir tout le monde.</p><div class="names">${s.people.map(p => `<button type="button" data-act="who" data-id="${esc(p.id)}" aria-pressed="${st.who === p.id}">${swatch(p.id)}${esc(p.name)}</button>`).join('')}</div>${st.admin || st.me ? `<div class="acts noprint"><button class="btn small" data-act="colors">${st.admin ? 'Changer les couleurs' : 'Changer ma couleur'}</button></div>` : ''}${sel('tv', [['mois', 'Mois'], ['an', 'Année']], st.tv)}<p class="muted">${LEGEND} ${st.tv === 'an' ? 'Date en rouge : 3 COA ou plus en congé. Touche un mois pour l’ouvrir.' : 'Chiffre : nombre de COA en congé, rouge à partir de 3. Case bordée de rouge : 4 ou plus. Touche un jour pour voir les noms.'}</p>${st.tv === 'an' ? teamYear() : `<div class="months">${h}</div>`}`;
  }
  // ── Mes congés ──
  function counters(id, extra) {
    const p = st.s.people.find(x => x.id === id); const t = R.totals(st.s, id);
    if (!p.line) return `<p class="muted">${t['2027'] || t['2028'] ? `CA indiqués à la main : ${t['2027'] || 0} en 2027, ${t['2028'] || 0} en 2028. ` : ''}Sans ton roulement, pas de décompte ni de propositions. À mi-temps, indique toi-même le nombre de CA en posant.</p><button class="btn small" data-act="lines">Renseigner mon roulement</button>${principalLine(id, extra)}`; R.runs(extra).forEach(r => { const k = R.count(st.s, id, r.a, r.b); for (const y in k.ca) t[y] = (t[y] || 0) + k.ca[y]; });
    return `<div class="cnt">${['2027', '2028'].map(y => `<div><b class="${(t[y] || 0) > R.CA_MAX ? 'warn' : ''}">${t[y] || 0}</b> CA sur ${R.CA_MAX}<br><span class="muted">${y === '2027' ? 'mai à décembre 2027' : 'janvier à avril 2028'}</span></div>`).join('')}</div>${principalLine(id, extra)}`;
  }
  // Congé principal 2027 (info RH) : 2 semaines civiles d'affilée entre le 1er mai et le 31 octobre — simple information
  function principalLine(id, extra) {
    const p = st.s.people.find(x => x.id === id), own = Object.assign(R.mine(st.s, id), extra || {});
    const off = d => !!p.line && /^(RF?|TN)$/.test(R.code(p.line, d));
    const r = R.principal('2027', off, d => !!own[d]);
    return `<p class="princ ${r ? 'ok' : ''}"><b>Congé principal 2027 : ${r ? `fait, du ${fr(r.a, { weekday: 'short', day: 'numeric', month: 'short' })} au ${fr(r.b, { weekday: 'short', day: 'numeric', month: 'short' })}` : 'pas encore posé'}</b><br><span class="muted">2 semaines du lundi au dimanche de la semaine suivante, entre le 1er mai et le 31 octobre. Les repos du roulement en font partie.</span></p>`;
  }
  function status(id) {
    if (st.s.people.find(p => p.id === id).hors) return `<h2>Hors priorités</h2><p>${R.current(st.s) ? 'Tu poseras quand les 5 tours seront finis. En attendant, le bac à sable est ouvert.' : 'Les 5 tours sont finis : pose tes jours dans l’onglet « Tour ».'}</p>`;
    const s = st.s, c = R.current(s), up = R.upcoming(s, 999);
    return `<h2>Mes 5 priorités</h2><ol class="next">${[1, 2, 3, 4, 5].map(t => {
      const e = R.find(s, t, id), i = up.findIndex(x => x.t === t && x.id === id), now = c && c.t === t && c.id === id;
      const mod = e && !e.pass && c && c.id === id && can(id);
      return `<li class="${e || now ? '' : 'lock'}"><span class="rk" style="--c:${COL(t)}">${t}</span><span class="grow"><b>${e ? per(e) : now ? 'C’est à toi de poser' : 'Verrouillée'}</b><br><span class="muted">${e ? 'Priorité ' + t + ' enregistrée' + (e.prev ? `, avant : ${per(e.prev)}` : '') : now ? 'Priorité ' + t : `Priorité ${t}, encore ${i} passage${i > 1 ? 's' : ''} avant`}</span></span>${now ? '<button class="btn go small" data-act="totour">Poser</button>' : ''}${mod ? `<button type="button" class="btn small" data-act="myedit" data-t="${t}" data-id="${esc(id)}">Modifier</button>` : ''}</li>`;
    }).join('')}</ol>`;
  }
  // Palette : chacun sa couleur, celles des autres sont marquées prises
  function palette(id) {
    const s = st.s, col = R.colors(s), own = s.people.find(p => p.id === id);
    return `<h2>${isMe(id) ? 'Ma couleur' : 'Couleur de ' + esc(nm(id))}</h2><p class="muted">Elle sert dans le calendrier de l’équipe et le tableau.</p><div class="pal">${R.COLORS.map(([n, h], i) => {
      const by = s.people.find(p => p.id !== id && p.color === i);
      return `<button type="button" style="--p:${h}" data-act="color" data-id="${esc(id)}" data-v="${i}" ${by ? 'disabled' : ''} aria-pressed="${col[id] === i}" aria-label="${n}${by ? ', prise par ' + esc(by.name) : ''}"><i></i>${by ? esc(by.name.slice(0, 9)) : n}</button>`; }).join('')}</div>${own.color == null ? '<p class="muted">Couleur donnée par défaut : touche celle à garder.</p>' : ''}`;
  }
  // Responsable : la couleur de n'importe qui ; les autres : la leur
  function colorDlg() {
    const id = st.admin ? st.pc : st.me;
    openDlg(`${st.admin ? `<label for="pc">COA</label><select id="pc">${st.s.people.map(p => `<option value="${esc(p.id)}" ${p.id === id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : ''}${palette(id)}<div class="acts">${CLOSE}</div>`);
  }
  const monday = () => { const d = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); return R.addDays(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7)); };
  const week = (l, d) => [0, 1, 2, 3, 4, 5, 6].map(i => R.code(l, R.addDays(d, i))).join(' ');
  function lines(id) {
    const m = monday(), w = [0, 7, 14].map(n => R.addDays(m, n)), p = st.s.people.find(x => x.id === id);
    openDlg(`<h2>Roulement de ${esc(p.name)}</h2><p>Choisis la ligne qui correspond au planning <b>théorique</b> des semaines du ${w.map(short).join(', ')}, du lundi au dimanche. À mi-temps, ne choisis rien : le décompte serait faux.</p><div class="lines">${[...Array(14)].map((_, i) => `<button type="button" data-act="line" data-v="${i + 1}" data-id="${esc(id)}" aria-pressed="${p.line === i + 1}">${w.map(d => `<span>${short(d)}</span> ${week(i + 1, d)}`).join('<br>')}</button>`).join('')}</div><div class="acts">${p.line ? `<button class="btn small" data-act="line" data-v="0" data-id="${esc(id)}">Effacer</button>` : ''}${CLOSE}</div>`);
  }
  function trialStats(id, t) {
    const l = R.runs(t), k = l.map(r => R.count(st.s, id, r.a, r.b)), z = Object.keys(t).filter(d => R.offOn(st.s, d).filter(x => x !== id).length >= R.COA_MAX).length;
    return { l, ca: k[0] ? k.reduce((a, x) => a + x.n, 0) : l.length ? null : 0, best: Math.max(0, ...l.map(r => R.stretch(st.s, id, r.a, r.b, t).n)), z };
  }
  const sel = (act, list, v) => `<div class="seg" role="group">${list.map(([k, n]) => `<button type="button" data-act="${act}" data-v="${k}" aria-pressed="${String(k) === String(v)}">${n}</button>`).join('')}</div>`;
  const lookSel = id => `<label for="look">Voir les congés de</label><select id="look"><option value="">Choisir un COA</option>${st.s.people.map(p => `<option value="${esc(p.id)}" ${id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
  function moi() {
    const id = seen(), pick = st.admin ? lookSel(id) : ''; if (!id) return `<h2>Mes congés</h2>${st.admin ? `${pick}<p class="muted">Choisis un COA pour voir ses congés au mois ou à l’année, sa couleur et le bac à sable.</p>` : `${who()}<p class="muted">Choisis ton nom pour voir tes congés, ta couleur et ton bac à sable.</p>`}`;
    const try_ = st.part === 'sand', b = box(id), t = try_ ? trial(id) : {}, on = d => t[d];
    const c = R.current(st.s), turn = c && c.id === id;
    let h = `${pick}<h2 class="who">${esc(nm(id))}</h2>${sel('part', [['pose', 'Mes desiderata'], ['sand', 'Bac à sable']], st.part)}`;
    if (try_) h += `<p class="muted">Teste librement : rien n’est envoyé, toi seul vois ces essais, sur ce téléphone.</p>${sel('trial', [[0, 'Essai A'], [1, 'Essai B'], [2, 'Essai C']], b.cur)}`;
    h += counters(id, t) + sel('view', [['mois', 'Mois'], ['an', 'Année']], st.view);
    h += st.view === 'an' ? yearGrid(id, on) : `${try_ ? '<p class="muted hint">Touche un jour pour l’ajouter ou le retirer. Appui long puis glisser pour plusieurs jours.</p>' : ''}<div class="pick" id="myMonth">${monthGrid(id, st.m, on, try_)}</div><p class="muted">Petit chiffre en haut : collègues déjà en congé. Lettre : ton roulement prévu. ${LEGEND}</p>`;
    if (!try_) return h + status(id) + planningCard(id) + sugBox(id, 'sand') + palette(id);
    h += sugBox(id, 'sand');
    const q = trialStats(id, t);
    h += `<h2>Périodes de l’essai ${'ABC'[b.cur]}</h2>${q.l.length ? `<ol class="next">${q.l.map(r => { const k = R.count(st.s, id, r.a, r.b), x = R.stretch(st.s, id, r.a, r.b, t), v = R.overlap(st.s, r.a, r.b, id).max;
      return `<li><span class="grow"><b>${short(r.a)} au ${short(r.b)}</b><br><span class="muted">${k ? `${k.n} CA${k.tn ? ', tombée de nuit incluse' : ''}, ${x.n} jours d’affilée (${short(x.a)} au ${short(x.b)})` : R.span(r.a, r.b) + ' jours de date à date'}</span>${v >= R.COA_MAX ? `<br><span class="warn">Déjà ${v} COA en congé</span>` : ''}</span>${turn ? `<button class="btn go small" data-act="use" data-a="${r.a}" data-b="${r.b}">Poser</button>` : ''}<button class="btn small" data-act="sdel" data-a="${r.a}" data-b="${r.b}" aria-label="Retirer du ${short(r.a)} au ${short(r.b)}">Retirer</button></li>`; }).join('')}</ol><div class="acts"><button class="btn small" data-act="sclear">Vider l’essai</button></div>` : '<p>Aucun jour pour l’instant. Touche le calendrier ou prends une proposition.</p>'}`;
    const all = b.t.map(x => trialStats(id, x));
    if (all.filter(x => x.l.length).length > 1) h += `<h2>Comparer mes essais</h2><table class="cmp"><thead><tr><th>Essai</th><th>CA</th><th>Plus long repos</th><th>Jours à 3 COA</th></tr></thead><tbody>${all.map((x, i) => `<tr><th scope="row">${'ABC'[i]}</th><td>${x.ca === null ? '?' : x.ca}</td><td>${x.best} j</td><td class="${x.z ? 'warn' : ''}">${x.z}</td></tr>`).join('')}</tbody></table>`;
    return h;
  }
  // Lien avec Planning PCE (28 déc. 2026, demandé) : Planning lit lui-même desiderata.enc (même code d'équipe) ;
  // ces boutons l'ouvrent sur l'onglet Congés pour reprendre (?desi=1) ou retirer (?desi=0) mes congés.
  const planningCard = id => DEMO || st.test || !isMe(id) ? '' : `<h2>Planning PCE</h2><p>Une fois tes congés validés, mets-les dans l’onglet Congés de Planning PCE. En cas de changement, recommence : les anciens jours sont remplacés.</p><div class="acts"><button class="btn go small" data-act="planin">Mettre dans Planning PCE</button><button class="btn small" data-act="planout">Retirer de Planning PCE</button></div><p class="muted">Sur iPhone, si Planning s’ouvre dans Safari, ouvre-le plutôt depuis son icône : onglet Congés, « Reprendre mes desiderata ».</p>`;
  // Mes desiderata s'ouvre sur le mois de la première période posée
  function showMine() { const l = st.s && seen() && st.part === 'pose' ? Object.keys(R.mine(st.s, seen())).sort() : []; if (l.length) st.m = l[0].slice(0, 7); }
  function wireAll(root) {
    root.querySelectorAll('form.pose[data-id]').forEach(wireForm);
    const el = root.querySelector('#myMonth'); if (!el) return;
    const step = n => { st.m = shiftMonth(st.m, n); render(); };
    const no = () => { /* consultation : rien à poser */ };
    if (st.part !== 'sand') { wire(el, { tap: no, range: no, month: step }); return; }
    const own = d => tourOf(seen(), d) !== null;
    wire(el, { month: step,
      tap: d => { if (own(d)) { toast('Ce jour est déjà posé pour de vrai.'); return; } setDays(seen(), d, d, !trial(seen())[d]); render(); },
      range: (a, b, first) => { setDays(seen(), a, b, !trial(seen())[first]); render(); } });
  }
  function pasteBox() {
    const s = st.s, dmy = d => `${short(d)}/${d.slice(0, 4)}`;
    const v = s && !s.entries.some(e => e.t > 1) ? s.people.map(p => { const e = R.find(s, 1, p.id), l = p.line ? ` [L${p.line}]` : ''; return p.hors ? `HORS ; ${p.name}${l}` : e && !e.pass ? `${p.name}${l} ; ${dmy(e.a)} ; ${dmy(e.b)}` : p.name + l; }).join('\n') : '';
    return `<form id="paste"><label for="txt">Un nom par ligne, dans l’ordre des rangs</label><textarea id="txt" spellcheck="false" placeholder="NOM ; 07/08/2027 ; 22/08/2027&#10;NOM SANS DATE&#10;HORS ; NOM">${esc(v)}</textarea><div class="acts"><button class="btn go">Vérifier</button></div></form>`;
  }
  const RULES = () => `<h2>Règles</h2><ul><li>5 priorités. L’ordre s’inverse aux priorités 2 et 4. La priorité 2 commence quand tout le monde a passé la première.</li><li>26 CA par année civile. Les repos et les RC ne sont pas décomptés.</li><li>Une tombée de nuit qui suit des congés en fait partie.</li><li>3 COA en congé le même jour : l’appli prévient, elle ne bloque pas.</li><li>Tes dates déjà posées ne se changent que pendant ton tour : personne ne touche à celles des autres. Les dates d’avant restent gardées, tu peux y revenir.</li><li>Congé principal : au moins 2 semaines d’affilée, du lundi au dimanche de la semaine suivante, entre le 1er mai et le 31 octobre. Les repos (R, RF, ATT) en font partie et ne sont pas décomptés. L’appli indique s’il est posé, sans bloquer.</li><li>Délai pour poser : ${st.s ? st.s.days || R.DAYS : R.DAYS} jours. Une fois dépassé, le responsable décide de faire passer le tour.</li></ul><p class="muted">Le décompte est une estimation d’après le roulement de 14 semaines. Les CA posés avant mai 2027 n’y figurent pas.</p>`;
  function pushCard() {
    if (st.test) return '';
    if (DEMO) return '<h2>Notifications</h2><p>Dans la vraie appli, un bouton ici active « C’est ton tour » et le rappel la veille.</p>';
    const ios = (/iP(hone|ad)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && !navigator.standalone;
    const why = ios ? 'Sur iPhone, ajoute d’abord l’appli à l’écran d’accueil (Partager, puis « Sur l’écran d’accueil »), puis ouvre-la depuis l’icône.' : !canPush() ? 'Ce navigateur ne permet pas les notifications.' : Notification.permission === 'denied' ? 'Les notifications sont bloquées dans les réglages du téléphone.' : !st.me && !st.admin ? 'Choisis d’abord ton nom.' : '';
    return `<h2>Notifications</h2><p>Reçois un message quand c’est ton tour, puis un rappel la veille.</p>${why ? `<p class="muted">${why}</p>` : load('push') ? '<p><b>Activées sur ce téléphone.</b></p><button class="btn small" data-act="pushoff">Désactiver</button>' : '<button class="btn go small" data-act="pushon">Activer les notifications</button>'}`;
  }
  const shareCard = () => DEMO ? '' : `<h2>Partager l’appli</h2><p>Un collègue peut scanner ce code avec l’appareil photo, ou recevoir le lien. Il lui faudra aussi le code d’équipe, à donner de vive voix.</p><img class="qr" src="qr.svg" alt="QR code vers l’appli" width="200" height="200"><p><a href="${APP_URL}">${APP_URL}</a></p><div class="acts"><button class="btn go small" data-act="shareapp">Envoyer le lien</button><button class="btn small" data-act="copyapp">Copier le lien</button></div>`;
  const testCard = () => DEMO || st.test ? '' : '<h2>Mode essai</h2><p>Pour s’entraîner à poser sur une copie du tableau. Rien n’est envoyé et tout s’efface quand tu quittes.</p><button class="btn small" data-act="teston">Commencer un essai</button>';
  const addForm = () => `<form id="add"><label for="an">Ajouter une personne hors priorités</label><div class="two"><input id="an" autocapitalize="characters" autocomplete="off" maxlength="40" placeholder="NOM" required><button class="btn">Ajouter</button></div></form>${st.s.people.filter(p => p.hors).map(p => `<p>${esc(p.name)} <button class="btn small" data-act="askremove" data-id="${esc(p.id)}">Retirer</button></p>`).join('')}`;
  const daysForm = () => `<form id="delay"><label for="nd">Délai pour poser, en jours</label><div class="two"><input id="nd" type="number" inputmode="numeric" min="1" max="30" value="${st.s.days || R.DAYS}" required><button class="btn">Enregistrer</button></div></form>`;
  function settings() {
    return `<h2>Mon nom</h2>${who()}${st.me ? '<div class="acts"><button class="btn small" data-act="lines">Mon roulement</button></div>' : ''}${testCard()}${pushCard()}${shareCard()}<h2>Bêta test</h2>${st.admin
      ? `<p>Mode responsable activé : tu peux poser pour les autres, corriger et faire passer un tour.</p>${DEMO ? '' : '<button class="btn small" data-act="lock">Quitter le mode responsable</button>'}${addForm()}${daysForm()}<h2>Remplacer tout le tableau</h2>${pasteBox()}`
      : unlock()}${RULES()}<h2>Équipe</h2><p class="muted">Les congés sont chiffrés avec le code d’équipe avant l’envoi.</p>${DEMO || st.test ? '' : '<div class="acts"><button class="btn small" data-act="sync">Vérifier maintenant</button><button class="btn small" data-act="leave">Oublier le code sur ce téléphone</button></div>'}`;
  }
  const unlock = () => '<form id="unlock"><label for="secret">Code responsable (le même que Planning PCE)</label><input id="secret" type="password" autocomplete="off" required><div class="acts"><button class="btn">Déverrouiller</button></div></form>';
  function render() {
    hero();
    const m = $('main'); $('tabs').hidden = !st.s || !st.code;
    if (!st.code) {
      let c = ''; try { c = localStorage.getItem('mh_team_code') || ''; } catch (e) { /* */ }
      m.innerHTML = `<form id="join" class="pose"><h2>Entrer dans l’équipe</h2><label for="code">Code d’équipe (le même que Planning PCE)</label><input id="code" autocapitalize="none" autocorrect="off" autocomplete="off" value="${esc(c)}" required><div class="acts"><button class="btn go">Entrer</button></div></form>`;
      return;
    }
    if (!st.s) { m.innerHTML = !st.ready ? '<p>Chargement du tableau…</p>' : st.admin ? `<h2>Créer le tableau</h2>${pasteBox()}` : `<h2>Le tableau n’est pas encore créé</h2><p>Le responsable doit d’abord entrer les noms.</p>${unlock()}`; return; }
    document.querySelectorAll('nav button').forEach(b => { b.classList.toggle('on', b.dataset.tab === st.tab); b.setAttribute('aria-current', b.dataset.tab === st.tab ? 'page' : 'false'); });
    const sc = m.querySelector('.scroll'), x = sc ? sc.scrollLeft : 0;
    m.innerHTML = { tour, moi, table, cal, set: settings }[st.tab]();
    const s2 = m.querySelector('.scroll'); if (s2) s2.scrollLeft = x;
    wireAll(m); refreshSug();
  }

  // ── Actions ──
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { st.tab = b.dataset.tab; st.pre = null; if (st.tab === 'moi') showMine(); render(); if (scrollY > $('top').offsetHeight) scrollTo(0, $('top').offsetHeight); } });
  document.addEventListener('change', e => { if (e.target.id === 'me') { st.me = e.target.value || null; save('me', st.me); showMine(); render(); resub(); } if (e.target.id === 'look') { st.look = e.target.value || null; showMine(); render(); } if (e.target.id === 'pc') { st.pc = e.target.value; colorDlg(); } if (e.target.id === 'mo') { st.mo = e.target.value; refreshSug(); } });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const d = b.dataset, t = +d.t, c = st.s && R.current(st.s);
    const go = tab => { st.tab = tab; render(); scrollTo(0, 0); };
    const act = {
      part: () => { st.part = d.v; if (d.v === 'pose') showMine(); render(); }, view: () => { st.view = d.v; render(); }, n: () => { st.n = +d.v; refreshSug(); },
      trial: () => { box(seen()).cur = +d.v; keepSand(); render(); },
      goto: () => { st.m = d.m; st.view = 'mois'; render(); },
      who: () => { st.who = st.who === d.id ? null : d.id; const y = scrollY; render(); scrollTo(0, y); },
      color: () => send({ type: 'color', id: d.id, color: +d.v }, 'Couleur enregistrée.'),
      lines: () => lines(d.id || (st.tab === 'moi' ? seen() : st.me)),
      tv: () => { st.tv = d.v; render(); }, tgoto: () => { st.tv = 'mois'; render(); document.querySelector(`[data-month="${d.m}"]`).scrollIntoView(); },
      colors: () => { st.pc = st.pc || seen() || st.s.people[0].id; colorDlg(); }, line: () => send({ type: 'line', id: d.id, line: +d.v }, 'Roulement enregistré.'),
      pushon: async () => { b.disabled = true; try { await enablePush(); toast('Notifications activées, un essai arrive.'); render(); } catch (x) { b.disabled = false; toast(x.message === 'refus' ? 'Notifications refusées.' : 'Le relais de notifications ne répond pas encore.'); } },
      pushoff: async () => { const s = await mySub(); save('push', null); if (s) { await relay('/unsubscribe', { endpoint: s.endpoint }).catch(() => { /* oublié au prochain envoi */ }); await s.unsubscribe().catch(() => { /* déjà fait */ }); } render(); },
      askremove: () => openDlg(`<h2>Retirer ${esc(nm(d.id))} ?</h2><p>Ses jours hors priorités seront effacés aussi.</p><div class="acts"><button class="btn go" data-act="remove" data-id="${esc(d.id)}">Retirer</button>${CLOSE}</div>`),
      remove: () => send({ type: 'remove', id: d.id }, 'Personne retirée.'),
      teston: () => { if (st.busy) { toast('Vérification en cours, réessaie dans un instant.'); return; } st.test = true; st.s = JSON.parse(JSON.stringify(st.s)); sand = JSON.parse(JSON.stringify(sand)); go('tour'); toast('Mode essai : pose librement.'); },
      testoff: () => { // retour au vrai tableau, tel qu'il était enregistré sur ce téléphone, puis vérification
        st.test = false; st.me = load('me'); st.look = null; st.pre = null; st.at = null;
        try { st.s = JSON.parse(load('state')); } catch (x) { st.s = null; } try { sand = JSON.parse(load('sand')) || {}; } catch (x) { sand = {}; }
        closeDlg(); go('tour'); sync(true); toast('Essai effacé, retour au vrai tableau.');
      },
      totour: () => go('tour'),
      use: () => { st.pre = { a: d.a, b: d.b }; go('tour'); },
      wish: () => { const f = b.closest('form'); f.put(d.a, d.b); f.scrollIntoView({ block: 'start' }); toast('Dates remplies : vérifie, puis touche « Enregistrer ».'); },
      sadd: () => { st.part = 'sand'; setDays(seen(), d.a, d.b, true); st.m = d.a.slice(0, 7); st.view = 'mois'; render(); $('myMonth').scrollIntoView({ block: 'center' }); toast('Ajouté à ton essai.'); },
      sdel: () => { setDays(seen(), d.a, d.b, false); render(); },
      sclear: () => { const x = box(seen()); x.t[x.cur] = {}; keepSand(); render(); },
      setup: () => send({ type: 'setup', state: st.draft, replace: 1 }, 'Tableau enregistré.').then(ok => { if (ok) { st.tab = 'table'; render(); } }),
      askpass: () => openDlg(`<h2>Passer la priorité ${c.t} de ${esc(nm(c.id))} ?</h2><p>Aucune date ne sera posée et ce sera à la personne suivante.</p><div class="acts"><button class="btn go" data-act="pass">Passer ce tour</button>${CLOSE}</div>`),
      pass: () => send({ type: 'pass', t: c.t, id: c.id }, 'Tour passé.'),
      clear: () => openDlg(`<h2>Annuler le passage de ${esc(nm(d.id))} ?</h2><p>Priorité ${t} : la case redevient vide et le tour revient à ${esc(nm(d.id))}.</p><div class="acts"><button class="btn go" data-act="doclear" data-t="${t}" data-id="${esc(d.id)}">Annuler ce passage</button>${CLOSE}</div>`),
      doclear: () => send({ type: 'clear', t, id: d.id }, 'Passage annulé.'),
      myedit: () => { const x = R.find(st.s, t, d.id); openDlg(poseForm(d.id, t, `Modifier ma priorité ${t}`, x, CLOSE, 'myedit') + `<p class="muted">Actuellement : ${per(x)}. Le tour reste à toi.</p>`); wireAll($('dlgBox')); },
      myback: () => { const x = R.find(st.s, t, d.id); openDlg(`<h2>Revenir aux dates d’avant ?</h2><p>Priorité ${t} : ${per(x.prev)} au lieu de ${per(x)}.</p><div class="acts"><button class="btn go" data-act="domyback" data-t="${t}" data-id="${esc(d.id)}">Revenir avant</button>${CLOSE}</div>`); },
      domyback: () => { const x = R.find(st.s, t, d.id).prev; send({ type: 'myedit', t, id: d.id, a: x.a, b: x.b, rc: x.rc ? 1 : 0, ca: x.ca || 0 }, 'Dates d’avant remises.'); },
      cell: () => { const x = R.find(st.s, t, d.id); openDlg(poseForm(d.id, t, `${esc(nm(d.id))}, priorité ${t}`, x) + `<div class="acts"><button class="btn small" data-act="clear" data-t="${t}" data-id="${esc(d.id)}">Vider la case</button>${CLOSE}</div>`); wireAll($('dlgBox')); },
      xdel: () => openDlg(`<h2>Retirer ces jours ?</h2><p>${esc(nm(d.id))}, du ${short(d.a)} au ${short(d.b)}.</p><div class="acts"><button class="btn go" data-act="doxdel" data-id="${esc(d.id)}" data-a="${d.a}" data-b="${d.b}">Retirer</button>${CLOSE}</div>`),
      doxdel: () => send({ type: 'extraDel', id: d.id, a: d.a, b: d.b }, 'Jours retirés.'),
      day: () => { const o = R.periods(st.s).filter(x => x.a <= d.d && d.d <= x.b); openDlg(`<h2>${fr(d.d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>${o.length ? `<ul class="plain">${o.map(x => `<li>${swatch(x.id)}<b>${esc(nm(x.id))}</b>, ${per(x)}</li>`).join('')}</ul>` : '<p>Personne n’a posé ce jour.</p>'}<div class="acts">${CLOSE}</div>`); },
      share: async () => {
        const text = `${nm(c.id)}, c’est ton tour de poser tes congés 2027-2028 (priorité ${c.t}) : ${APP_URL}`;
        try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Message copié.'); } } catch (x) { if (x.name !== 'AbortError') toast('Le message n’a pas pu être préparé.'); }
      },
      shareapp: async () => {
        if (!navigator.share) { act.copyapp(); return; }
        try { await navigator.share({ title: 'Desiderata COA', text: 'Desiderata COA, pour poser nos congés 2027-2028 chacun à son tour. Ouvre le lien dans Safari ou Chrome, puis ajoute l’appli à ton écran d’accueil.', url: APP_URL }); } catch (x) { if (x.name !== 'AbortError') act.copyapp(); }
      },
      planin: () => { window.open(PLANNING_URL + '?desi=1', '_blank', 'noopener'); },
      planout: () => { window.open(PLANNING_URL + '?desi=0', '_blank', 'noopener'); },
      copyapp: async () => { try { await navigator.clipboard.writeText(APP_URL); toast('Lien copié : colle-le dans un message.'); } catch (x) { toast('Copie impossible : appuie longtemps sur le lien.'); } },
      print: () => window.print(),
      lock: () => { st.admin = false; save('admin', null); render(); resub(); },
      sync: () => sync(true),
      leave: async () => { if (load('push')) { const s = await mySub(); if (s) { await relay('/unsubscribe', { endpoint: s.endpoint }).catch(() => { /* */ }); await s.unsubscribe().catch(() => { /* */ }); } } ['push', 'code', 'state', 'me', 'admin', 'sand'].forEach(k => save(k, null)); Object.assign(st, { code: null, token: null, s: null, me: null, admin: false, at: null, ready: false, tab: 'tour' }); sand = {}; render(); }
    };
    if (act[d.act]) act[d.act]();
  });
  if (DEMO) { $('demoNote').hidden = false; st.s.since = st.s.since || new Date().toISOString(); }
  render(); sync();
  if (!DEMO) {
    if (Date.now() - (+load('push') || 0) > 7 * 864e5) resub(); // abonnement redonné au relais chaque semaine
    // pas de rafraîchissement pendant une saisie : l'enregistrement revérifie toujours le tour
    const idle = () => document.visibilityState === 'visible' && $('dlg').hidden && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && ![...document.querySelectorAll('form.pose input,#txt')].some(i => i.value && i.value !== i.defaultValue);
    document.addEventListener('visibilitychange', () => { if (idle()) sync(); });
    setInterval(() => { if (idle()) sync(); }, 60000);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* hors ligne indisponible */ });
  }
})();
