// Aufruf: node --test nachtrag/test/rechnen.test.js
const test = require('node:test'), a = require('node:assert'), R = require('../rechnen.js');
const s = { lohn: 58, bgk: 10, agk: 8, wg: 5, nachlass: 2, mwst: 19 };
const n = (o = {}) => ({ grund: 'zusatz', status: 'entwurf', positionen: [], fotos: [], saetze: s, ...o });

test('deutsche Zahlen', () => {
  a.equal(R.zahl('1.234,56'), 1234.56); a.equal(R.zahl('1.250'), 1250); a.equal(R.zahl('0.125'), 0.125);
  a.equal(R.zahl('-3,5'), -3.5); a.equal(R.zahl('12 €'), 12); a.equal(R.zahl(''), null); a.equal(R.zahl('abc'), null);
});
test('runden wie Excel', () => { a.equal(R.rund(1.005), 1.01); a.equal(R.rund(-2.345), -2.35); a.equal(R.rund(0), 0); });
test('Einheitspreis mit Zuschlägen', () => {
  // 0,5 x 58 + 20 = 49; x 1,23 = 60,27; x 10 = 602,70
  a.deepEqual(R.position({ menge: 10, std: 0.5, material: 20 }, s), { einzel: 49, ep: 60.27, gp: 602.7, fest: false });
});
test('fester EP geht vor, auch 0', () => { a.equal(R.position({ menge: 2, material: 20, epFest: 0 }, s).gp, 0); });
test('Summen', () => {
  a.deepEqual(R.summen(n({ positionen: [{ menge: 10, epFest: 100 }, { menge: -2, epFest: 50 }] })), { zwischen: 900, nachlass: 18, netto: 882, mwst: 167.58, brutto: 1049.58 });
});
test('Anzeige vor Beginn', () => {
  const rot = o => R.hinweise(n(o), '2027-03-10').filter(h => h.art === 'rot').length;
  a.equal(rot({ beginn: '2027-03-09' }), 1); a.equal(rot({ beginn: '2027-03-11' }), 0);
  a.equal(rot({ beginn: '2027-03-09', angezeigt: '2027-03-08' }), 0); a.equal(rot({ beginn: '2027-03-09', angezeigt: '2027-03-10' }), 1);
});
test('30 Tage über den Monatswechsel', () => { a.equal(R.plusTage('2027-01-31', 30), '2027-03-02'); });
