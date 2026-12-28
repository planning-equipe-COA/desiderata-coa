const test = require('node:test'), A = require('node:assert'), R = require('./logic.js');
const S = () => R.parsePaste('A ; 07/08/2027 ; 22/08/2027\nB\nC\nHORS ; Z', '2027-05-01', '2028-04-30');
test('ordre inversé aux tours 2 et 4', () => { const s = S(); A.equal(R.sequence(s).map(x => x.id).join(''), 'ABCCBAABCCBAABC'); A.equal(R.rank(s, 'A', 2), 3); A.equal(R.rank(s, 'A', 3), 1); A.equal(R.rank(s, 'Z', 1), null); });
test('chacun son tour', () => {
  let s = S(); A.deepEqual(R.current(s), { t: 1, id: 'B' });
  A.throws(() => R.apply(s, { type: 'pose', t: 1, id: 'C', a: '2027-06-01', b: '2027-06-02' }), /tour/);
  s = R.apply(s, { type: 'pose', t: 1, id: 'B', a: '2027-08-20', b: '2027-08-25' });
  A.throws(() => R.apply(s, { type: 'pose', t: 1, id: 'B', a: '2027-09-20', b: '2027-09-25' }), /tour/);
  s = R.apply(s, { type: 'pass', t: 1, id: 'C' }); A.deepEqual(R.current(s), { t: 2, id: 'C' });
  A.throws(() => R.apply(s, { type: 'clear', t: 1, id: 'B' }), /son-tour/);
  A.throws(() => R.apply(s, { type: 'clear', t: 1, id: 'C' }), /son-tour/);
  A.deepEqual(R.current(R.apply(s, { type: 'clear', t: 1, id: 'B' }, true)), { t: 1, id: 'B' });
  A.equal(R.overlap(s, '2027-08-22', '2027-08-30', 'C').max, 2);
  A.throws(() => R.apply(s, { type: 'extra', id: 'Z', a: '2027-06-01', b: '2027-06-02' }), /tour/);
});
test('dates', () => {
  const s = S(), p = (a, b) => () => R.apply(s, { type: 'pose', t: 1, id: 'B', a, b });
  A.throws(p('2027-04-30', '2027-05-02'), /hors-periode/); A.throws(p('2027-06-03', '2027-06-02'), /ordre/); A.throws(p('2027-02-30', '2027-06-02'), /dates/);
  A.equal(R.span('2027-08-07', '2027-08-22'), 16);
  A.throws(() => R.parsePaste('A ; 31/06/2027 ; 02/07/2027', '2027-05-01', '2028-04-30'), /ligne/);
});
test('hors priorités après les 5 tours', () => {
  let s = S(), c; while ((c = R.current(s))) s = R.apply(s, { type: 'pass', t: c.t, id: c.id });
  s = R.apply(s, { type: 'extra', id: 'Z', a: '2027-06-01', b: '2027-06-02' }); A.equal(s.extras.length, 1);
});
test('règles de Planning PCE', () => {
  const s = R.parsePaste('A [L4] ; 10/08/2027 ; 12/08/2027\nB', '2027-05-01', '2028-04-30');
  A.equal(s.people[0].line, 4); A.equal(R.code(4, '2026-12-07'), 'TN'); A.equal(R.code(1, '2026-12-14'), 'R'); A.equal(R.code(4, '2027-03-15'), 'TN');
  // semaine du 15/03/2027 (ligne 4) : TN R R RF M M M
  let c = R.count(s, 'A', '2027-03-15', '2027-03-21'); A.equal(c.n, 4);
  c = R.count(s, 'A', '2027-03-13', '2027-03-14'); A.equal(c.tn, '2027-03-15'); A.equal(c.n, 3); // N N + tombée de nuit
  A.equal(R.count(s, 'B', '2027-06-01', '2027-06-03'), null);
  const n = R.apply(s, { type: 'pose', t: 1, id: 'B', a: '2027-06-01', b: '2027-06-03', rc: 1 }); A.equal(n.entries[1].rc, 1);
  s.entries[0].rc = 1; A.deepEqual(R.totals(s, 'A'), {});
});
test('bac à sable', () => {
  const s = R.parsePaste('A [L4]\nB ; 01/08/2027 ; 20/08/2027\nC ; 01/08/2027 ; 20/08/2027\nD ; 01/08/2027 ; 20/08/2027', '2027-05-01', '2028-04-30');
  A.deepEqual(R.runs({ '2027-05-31': 1, '2027-06-01': 1, '2027-06-05': 1 }), [{ a: '2027-05-31', b: '2027-06-01' }, { a: '2027-06-05', b: '2027-06-05' }]);
  const l = R.suggest(s, 'A', 3, {}); A.equal(l.length, 4);
  l.forEach(x => { A.equal(x.len, R.span(x.from, x.to)); A.equal(R.count(s, 'A', x.a, x.b).n, x.cost); A.ok(R.stretch(s, 'A', x.a, x.b, {}).n === x.len); });
  // un essai voisin ne gonfle pas le repos annoncé
  R.suggest(s, 'A', 3, { [l[0].a]: 1 }).forEach(x => A.equal(x.len, R.stretch(s, 'A', x.a, x.b, null).n));
  A.equal(R.suggest(s, 'A', 3, {}, '2027-08').some(x => x.a <= '2027-08-20'), false); // 3 COA déjà en congé
  A.equal(R.suggest(s, 'A', 27, {}, '2027-05').length, 0); A.equal(R.suggest(s, 'B', 3, {}), null);
  A.deepEqual(R.tap('', '', '2027-06-02'), ['2027-06-02', '2027-06-02']); A.deepEqual(R.tap('2027-06-02', '2027-06-02', '2027-06-09'), ['2027-06-02', '2027-06-09']);
  A.deepEqual(R.tap('2027-06-02', '2027-06-09', '2027-06-09'), ['2027-06-02', '2027-06-08']);
});
test('couleurs, délai, roulement, zone B', () => {
  let s = R.apply(null, { type: 'setup', state: S(), at: '2026-12-28T23:30:00Z' }, true);
  A.equal(R.limit(s), '2027-01-03'); // 23 h 30 UTC = 29 déc. à Marseille, + 5 jours
  A.equal(new Set(Object.values(R.colors(s))).size, 4);
  s = R.apply(s, { type: 'color', id: 'C', color: 0, at: 'x' }); A.equal(R.colors(s).C, 0); A.notEqual(R.colors(s).A, 0); A.equal(s.since, '2026-12-28T23:30:00Z');
  A.throws(() => R.apply(s, { type: 'color', id: 'B', color: 0 }), /couleur/);
  A.throws(() => R.apply(s, { type: 'days', days: 3 }), /responsable/); s = R.apply(s, { type: 'days', days: 3 }, true); A.equal(R.limit(s), '2027-01-01');
  s = R.apply(s, { type: 'pose', t: 1, id: 'B', a: '2027-06-01', b: '2027-06-03', ca: 2, at: '2026-12-30T10:00:00Z' }); A.equal(R.limit(s), '2027-01-02'); A.deepEqual(R.totals(s, 'B'), { 2027: 2 });
  s = R.apply(s, { type: 'line', id: 'B', line: 5 }); A.equal(s.people[1].line, 5); A.equal(R.count(s, 'B', '2027-06-01', '2027-06-01') !== null, true);
  const z = R.apply(s, { type: 'setup', state: S(), replace: 1, at: 'y' }, true); A.equal(z.people[2].color, 0); A.equal(z.days, 3);
  A.ok(R.school('2027-07-14') && R.school('2028-02-20') && !R.school('2028-02-21') && !R.school('2027-05-05'));
  A.equal(new Set(R.COLORS.map(c => c[1])).size, 16);
});
test('ajouter et retirer une personne hors priorités', () => {
  const s = S(), n = R.apply(s, { type: 'add', id: ' moi ', at: 'x' }, true); A.equal(n.people.at(-1).id, 'MOI'); A.deepEqual(R.sequence(n), R.sequence(s)); A.equal(n.since, s.since);
  A.deepEqual(['A', 'B', 'C', 'Z'].map(i => R.colors(n)[i]), ['A', 'B', 'C', 'Z'].map(i => R.colors(s)[i]));
  A.throws(() => R.apply(s, { type: 'add', id: 'moi' }), /responsable/); A.throws(() => R.apply(s, { type: 'add', id: 'a' }, true), /noms/);
  A.equal(R.apply(n, { type: 'remove', id: 'MOI' }, true).people.length, 4); A.throws(() => R.apply(n, { type: 'remove', id: 'A' }, true), /action/);
});
test('fériés', () => { A.ok(R.holidays(2027)['2027-03-29']); A.ok(R.holidays(2028)['2028-04-17']); A.ok(R.holidays(2027)['2027-05-06']); });
test('responsable', () => { A.throws(() => R.apply(null, { type: 'setup', state: S() }), /responsable/); });

test('congé principal : 2 semaines civiles entre le 1er mai et le 31 octobre', () => {

  const set = (a, b) => { const o = {}; for (let d = a; d <= b; d = R.addDays(d, 1)) o[d] = 1; return o; };
  const no = () => false;
  // lundi 5 juillet → dimanche 18 juillet 2027
  let l = set('2027-07-05', '2027-07-18');
  A.deepEqual(R.principal('2027', no, d => !!l[d]), { a: '2027-07-05', b: '2027-07-18' });
  // un jour manque, pas couvert par un repos
  l = set('2027-07-05', '2027-07-17');
  A.equal(R.principal('2027', no, d => !!l[d]), null);
  // le dimanche manquant est un repos : OK
  A.ok(R.principal('2027', d => d === '2027-07-18', d => !!l[d]));
  // pas du lundi au dimanche
  l = set('2027-07-07', '2027-07-20');
  A.equal(R.principal('2027', no, d => !!l[d]), null);
  // hors période (fin octobre déborde en novembre)
  l = set('2027-10-25', '2027-11-07');
  A.equal(R.principal('2027', no, d => !!l[d]), null);
});
test('modifier ses dates seulement pendant son tour', () => {
  let s = S(); // A a posé du 07/08 au 22/08 ; tour : B (priorité 1)
  A.throws(() => R.apply(s, { type: 'myedit', t: 1, id: 'A', a: '2027-09-01', b: '2027-09-05' }), /son-tour/);
  s = R.apply(s, { type: 'pose', t: 1, id: 'B', a: '2027-06-01', b: '2027-06-05' });
  s = R.apply(s, { type: 'pass', t: 1, id: 'C' }); s = R.apply(s, { type: 'pass', t: 2, id: 'C' });
  A.deepEqual(R.current(s), { t: 2, id: 'B' });
  A.throws(() => R.apply(s, { type: 'myedit', t: 1, id: 'A', a: '2027-09-01', b: '2027-09-05' }), /son-tour/);
  A.throws(() => R.apply(s, { type: 'myedit', t: 1, id: 'C', a: '2027-09-01', b: '2027-09-05' }), /son-tour/);
  const n = R.apply(s, { type: 'myedit', t: 1, id: 'B', a: '2027-06-10', b: '2027-06-12', at: 'x' });
  const e = R.find(n, 1, 'B');
  A.equal(e.a, '2027-06-10'); A.deepEqual(e.prev, { a: '2027-06-01', b: '2027-06-05' });
  A.deepEqual(R.current(n), { t: 2, id: 'B' }); A.equal(n.since, s.since); // le tour et le délai ne bougent pas
  const back = R.apply(n, { type: 'myedit', t: 1, id: 'B', a: e.prev.a, b: e.prev.b });
  A.equal(R.find(back, 1, 'B').a, '2027-06-01');
  A.throws(() => R.apply(s, { type: 'myedit', t: 1, id: 'C', a: '2027-09-01', b: '2027-09-05' }, true), /action/); // priorité passée
});
