// Rechenkern: Zahlen, Preise, Fristen. Ohne Browser nutzbar (siehe test/rechnen.test.js).
(function (g) {
  'use strict';

  // Kaufmännisch runden, auch negativ (wie RUNDEN in Excel)
  function rund(x, stellen = 2) {
    const f = 10 ** stellen;
    return Math.sign(x) * Math.round(Math.abs(x) * f * (1 + Number.EPSILON * 4)) / f || 0;
  }

  // "1.234,56" -> 1234.56; leer oder unlesbar -> null
  function zahl(t) {
    if (typeof t === 'number') return Number.isFinite(t) ? t : null;
    let s = String(t ?? '').replace(/[\s€%\u00a0]/g, '').replace(/^\u2212/, '-');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
  }

  // Einheitspreis: fester EP hat Vorrang, sonst Einzelkosten plus Zuschläge
  function position(p, s) {
    const einzel = (p.std || 0) * (s.lohn || 0) + (p.material || 0) + (p.geraet || 0) + (p.nu || 0);
    const fest = p.epFest !== null && p.epFest !== undefined;
    const ep = fest ? rund(p.epFest) : rund(einzel * (1 + ((s.bgk || 0) + (s.agk || 0) + (s.wg || 0)) / 100));
    return { einzel: rund(einzel), ep, gp: rund((p.menge || 0) * ep), fest };
  }

  function summen(n) {
    const zwischen = rund(n.positionen.reduce((a, p) => a + position(p, n.saetze).gp, 0));
    const nachlass = rund(zwischen * (n.saetze.nachlass || 0) / 100);
    const netto = rund(zwischen - nachlass);
    const mwst = rund(netto * (n.saetze.mwst || 0) / 100);
    return { zwischen, nachlass, netto, mwst, brutto: rund(netto + mwst) };
  }

  function plusTage(iso, tage) {
    const [j, m, t] = iso.split('-').map(Number);
    return new Date(Date.UTC(j, m - 1, t + tage)).toISOString().slice(0, 10);
  }
  const datum = iso => iso ? iso.split('-').reverse().join('.') : '';

  const GRUENDE = {
    zusatz: { name: 'Zusätzliche Leistung', norm: '§ 2 Abs. 6 VOB/B', vertrag: 'VOB' },
    aenderung: { name: 'Geänderte Leistung', norm: '§ 2 Abs. 5 VOB/B', vertrag: 'VOB' },
    menge: { name: 'Mengenabweichung über 10 %', norm: '§ 2 Abs. 3 VOB/B', vertrag: 'VOB' },
    ohne: { name: 'Notwendige Leistung ohne Auftrag', norm: '§ 2 Abs. 8 VOB/B', vertrag: 'VOB' },
    bgb: { name: 'Änderung auf Wunsch des Bestellers', norm: '§ 650b BGB', vertrag: 'BGB' }
  };

  // Hinweise zu Fristen und Nachweisen; art: rot | gelb | ok
  function hinweise(n, heute) {
    const h = [], add = (art, text) => h.push({ art, text });
    const erledigt = ['beauftragt', 'abgelehnt', 'abgerechnet'].includes(n.status);
    const begonnen = n.beginn && n.beginn <= heute;
    if (n.grund === 'zusatz' || n.grund === 'aenderung') {
      if (!n.angezeigt) {
        if (begonnen) add('rot', 'Die Ausführung hat begonnen, aber es ist keine Mehrkostenanzeige eingetragen. Jetzt sofort anzeigen.');
        else add('gelb', 'Mehrkosten vor Beginn der Ausführung anzeigen' + (n.beginn ? ', also vor dem ' + datum(n.beginn) + '.' : '.'));
      } else if (n.beginn && n.angezeigt > n.beginn) add('rot', 'Die Anzeige vom ' + datum(n.angezeigt) + ' kam nach dem Ausführungsbeginn. Der Anspruch kann gefährdet sein.');
      else add('ok', 'Mehrkosten angezeigt am ' + datum(n.angezeigt) + '.');
    }
    if (n.grund === 'ohne' && !n.angezeigt) add('rot', 'Leistungen ohne Auftrag unverzüglich anzeigen.');
    if (n.grund === 'menge' && !erledigt) add('gelb', 'Ein neuer Preis gilt nur auf Verlangen und nur für die Menge jenseits der 10 %.');
    if (n.grund === 'bgb') {
      if (!n.begehrt) add('gelb', 'Eintragen, wann der Änderungswunsch eingegangen ist. Ab dann laufen 30 Tage.');
      else if (!erledigt) {
        const ende = plusTage(n.begehrt, 30);
        add(ende < heute ? 'rot' : 'gelb', ende < heute
          ? 'Die 30 Tage zur Einigung sind seit ' + datum(ende) + ' vorbei. Der Besteller kann die Änderung jetzt in Textform anordnen.'
          : 'Einigung möglichst bis ' + datum(ende) + '. Danach kann der Besteller die Änderung in Textform anordnen.');
      }
    }
    if (n.status !== 'beauftragt' && n.status !== 'abgerechnet' && begonnen) add('gelb', 'Die Arbeit läuft ohne schriftlichen Auftrag für diesen Nachtrag.');
    if (n.status === 'angeboten' && n.angebotAm && plusTage(n.angebotAm, 14) <= heute) add('gelb', 'Das Angebot liegt seit ' + datum(n.angebotAm) + ' beim Auftraggeber. Nachfassen.');
    if (!n.angeordnetVon) add('gelb', 'Eintragen, wer die Leistung gefordert hat.');
    if (!n.fotos.length) add('gelb', 'Noch kein Foto als Nachweis.');
    if (n.positionen.some(p => p.kurz && p.menge === null)) add('gelb', 'Mindestens eine Position hat keine Menge.');
    return h;
  }

  const api = { rund, zahl, position, summen, plusTage, datum, hinweise, GRUENDE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.Rechnen = api;
})(this);
