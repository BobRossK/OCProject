// Excel: Nachtrag und Übersicht schreiben (mit lebenden Formeln), Positionen einlesen.
(function (g) {
  'use strict';
  const R = typeof module !== 'undefined' && module.exports ? require('./rechnen.js') : g.Rechnen;
  const X = () => typeof module !== 'undefined' && module.exports ? require('exceljs') : g.ExcelJS;
  const EUR = '#,##0.00 "€"', MENGE = '#,##0.00#', ROT = 'FF9C2F1F', GRAU = 'FFF0EEEA';
  const STATUS = { entwurf: 'Entwurf', angezeigt: 'Angezeigt', angeboten: 'Angeboten', beauftragt: 'Beauftragt', abgelehnt: 'Abgelehnt', abgerechnet: 'Abgerechnet' };
  const tag = iso => iso ? new Date(iso + 'T00:00:00Z') : null;

  function kopfzeile(z) {
    z.eachCell(c => {
      c.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ROT } };
      c.alignment = { vertical: 'middle', wrapText: true, horizontal: /^(Menge|Std|Material|Gerät|Nachunternehmer|EP|GP|Einzelkosten|Netto|Brutto|Anzahl)/.test(c.value) ? 'right' : 'left' };
    });
    z.height = 32;
  }
  const seite = (quer) => ({ paperSize: 9, orientation: quer ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 });

  const SAETZE = [['Mittellohn je Stunde', 'lohn', EUR], ['Baustellengemeinkosten %', 'bgk'], ['Allgemeine Geschäftskosten %', 'agk'],
    ['Wagnis und Gewinn %', 'wg'], ['Nachlass %', 'nachlass'], ['Mehrwertsteuer %', 'mwst']];
  const SPALTEN = [['OZ', 9], ['Kurztext', 38], ['Menge', 11], ['Einheit', 9], ['Std je Einheit', 11], ['Material je Einheit', 13],
    ['Gerät je Einheit', 13], ['Nachunternehmer je Einheit', 16], ['EP fest', 12], ['Einzelkosten', 13], ['EP', 12], ['GP', 14], ['Langtext', 45]];

  // Blatt "Kalkulation": Sätze oben, Positionen darunter. leer = Zusatzzeilen für die Vorlage
  function kalkulation(wb, n, leer = 0) {
    const ws = wb.addWorksheet('Kalkulation', { pageSetup: seite(true) });
    ws.columns = SPALTEN.map(([, width]) => ({ width }));
    ws.getCell('A1').value = 'Kalkulation ' + (n.nummer ? 'Nachtrag ' + n.nummer : 'Nachtrag');
    ws.getCell('A1').font = { name: 'Calibri', bold: true, size: 14 };
    SAETZE.forEach(([name, k, fmt], i) => {
      ws.getCell(i + 2, 2).value = name;
      const c = ws.getCell(i + 2, 3);
      c.value = n.saetze[k] || 0; c.numFmt = fmt || '0.00';
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRAU } };
    });
    const kopf = ws.getRow(9); kopf.values = SPALTEN.map(s => s[0]); kopfzeile(kopf);
    const start = 10, zeilen = [...n.positionen, ...Array.from({ length: leer }, () => ({}))];
    zeilen.forEach((p, i) => {
      const r = start + i, w = R.position(p, n.saetze), z = ws.getRow(r);
      z.values = [p.oz || null, p.kurz || null, p.menge ?? null, p.einheit || null, p.std ?? null, p.material ?? null, p.geraet ?? null, p.nu ?? null, p.epFest ?? null,
        { formula: `ROUND(E${r}*$C$2+F${r}+G${r}+H${r},2)`, result: w.einzel },
        { formula: `IF(ISNUMBER(I${r}),ROUND(I${r},2),ROUND((E${r}*$C$2+F${r}+G${r}+H${r})*(1+($C$3+$C$4+$C$5)/100),2))`, result: w.ep },
        { formula: `ROUND(C${r}*K${r},2)`, result: w.gp }, p.lang || null];
      z.getCell(1).numFmt = '@'; z.getCell(3).numFmt = MENGE; z.getCell(5).numFmt = MENGE;
      for (const c of [6, 7, 8, 9, 10, 11, 12]) z.getCell(c).numFmt = EUR;
      for (const c of [2, 13]) z.getCell(c).alignment = { wrapText: true, vertical: 'top' };
    });
    const ende = start + Math.max(zeilen.length, 1) - 1, s = R.summen(n);
    const unten = [['Zwischensumme', `SUM(L${start}:L${ende})`, s.zwischen], ['Nachlass', `-ROUND(L${ende + 2}*$C$6/100,2)`, -s.nachlass],
      ['Summe netto', `L${ende + 2}+L${ende + 3}`, s.netto], ['Mehrwertsteuer', `ROUND(L${ende + 4}*$C$7/100,2)`, s.mwst], ['Summe brutto', `L${ende + 4}+L${ende + 5}`, s.brutto]];
    unten.forEach(([t, formula, result], i) => {
      const z = ws.getRow(ende + 2 + i);
      z.getCell(2).value = t; z.getCell(12).value = { formula, result }; z.getCell(12).numFmt = EUR;
      if (i % 2 === 0) z.font = { name: 'Calibri', size: 11, bold: true };
    });
    ws.views = [{ state: 'frozen', ySplit: 9, xSplit: 2 }];
    ws.pageSetup.printTitlesRow = '9:9';
    return { start, ende };
  }

  function angebot(wb, n, p, firma, k) {
    const ws = wb.addWorksheet('Angebot', { pageSetup: seite(false) });
    ws.columns = [{ width: 10 }, { width: 46 }, { width: 11 }, { width: 9 }, { width: 14 }, { width: 16 }];
    const zeile = (t, fett) => { const z = ws.addRow([t]); if (fett) z.font = { name: 'Calibri', bold: true, size: 14 }; return z; };
    zeile(firma.name || ''); zeile(firma.adresse.replace(/\n/g, ', ')); ws.addRow([]);
    zeile(p.auftraggeber || ''); zeile((p.agAdresse || '').replace(/\n/g, ', ')); ws.addRow([]);
    zeile(`Nachtragsangebot ${n.nummer}: ${n.titel}`, true);
    zeile(`Bauvorhaben: ${p.name}`);
    if (p.vertragNr) zeile(`Vertrag: ${p.vertragNr}`);
    zeile(`Grundlage: ${R.GRUENDE[n.grund].name}, ${R.GRUENDE[n.grund].norm}`);
    zeile(`Datum: ${R.datum(n.angebotAm)}`);
    if (n.begruendung) { const z = zeile(n.begruendung); ws.mergeCells(z.number, 1, z.number, 6); z.getCell(1).alignment = { wrapText: true, vertical: 'top' }; z.height = 15 * n.begruendung.split('\n').reduce((a, t) => a + Math.max(1, Math.ceil(t.length / 95)), 0); }
    ws.addRow([]);
    kopfzeile(ws.addRow(['OZ', 'Leistung', 'Menge', 'Einheit', 'EP', 'GP']));
    n.positionen.forEach((q, i) => {
      const r = k.start + i, w = R.position(q, n.saetze);
      const z = ws.addRow([q.oz || null, [q.kurz, q.lang].filter(Boolean).join('\n'),
        { formula: `Kalkulation!C${r}`, result: q.menge || 0 }, q.einheit || null, { formula: `Kalkulation!K${r}`, result: w.ep }, { formula: `Kalkulation!L${r}`, result: w.gp }]);
      z.getCell(2).alignment = { wrapText: true, vertical: 'top' };
      z.getCell(3).numFmt = MENGE; z.getCell(5).numFmt = EUR; z.getCell(6).numFmt = EUR;
    });
    ws.addRow([]);
    const s = R.summen(n), e = k.ende;
    const u = [['Summe netto', e + 4, s.netto], ['Mehrwertsteuer', e + 5, s.mwst], ['Summe brutto', e + 6, s.brutto]];
    if (s.nachlass) u.unshift(['Zwischensumme', e + 2, s.zwischen], ['Nachlass', e + 3, -s.nachlass]);
    u.forEach(([t, r, result]) => { const z = ws.addRow([null, t, null, null, null, { formula: `Kalkulation!L${r}`, result }]); z.getCell(6).numFmt = EUR; z.font = { name: 'Calibri', size: 11, bold: t.startsWith('Summe') }; });
  }

  function mappe() { const wb = new (X().Workbook)(); wb.calcProperties.fullCalcOnLoad = true; return wb; }

  async function nachtrag(n, p, firma) {
    const wb = mappe();
    // Das Angebot soll vorn stehen, braucht aber die Zeilennummern der Kalkulation
    const k = kalkulation(wb, n);
    angebot(wb, n, p, firma, k);
    wb.getWorksheet('Angebot').orderNo = 0; wb.getWorksheet('Kalkulation').orderNo = 1;
    wb.views = [{ activeTab: 0, firstSheet: 0, visibility: 'visible' }];
    if (n.fotos.length) {
      const ws = wb.addWorksheet('Fotos', { pageSetup: seite(false) });
      ws.columns = [{ width: 80 }];
      let r = 1;
      for (const f of n.fotos) {
        ws.getCell(r, 1).value = [R.datum(f.datum), f.text].filter(Boolean).join(': ');
        const breite = 520, hoehe = Math.round(breite * f.h / f.b);
        ws.addImage(wb.addImage({ base64: f.bild, extension: 'jpeg' }), { tl: { col: 0, row: r }, ext: { width: breite, height: hoehe } });
        r += Math.ceil(hoehe / 20) + 3;
      }
    }
    return wb.xlsx.writeBuffer();
  }

  async function uebersicht(projekte, nachtraege) {
    const wb = mappe(), ws = wb.addWorksheet('Nachträge', { pageSetup: seite(true) });
    const sp = [['Projekt', 28], ['Auftraggeber', 24], ['Nr.', 8], ['Titel', 36], ['Grundlage', 20], ['Status', 14], ['Gefordert von', 20], ['Angezeigt', 12], ['Beginn', 12], ['Angeboten', 12], ['Netto', 15], ['Brutto', 15]];
    ws.columns = sp.map(([, width]) => ({ width })); ws.getRow(1).values = sp.map(s => s[0]); kopfzeile(ws.getRow(1));
    for (const n of nachtraege) {
      const p = projekte.find(q => q.id === n.projekt) || {}, s = R.summen(n);
      const z = ws.addRow([p.name, p.auftraggeber, n.nummer, n.titel, R.GRUENDE[n.grund].norm, STATUS[n.status], n.angeordnetVon, tag(n.angezeigt), tag(n.beginn), tag(n.angebotAm), s.netto, s.brutto]);
      for (const c of [8, 9, 10]) z.getCell(c).numFmt = 'dd.mm.yyyy';
      for (const c of [11, 12]) z.getCell(c).numFmt = EUR;
    }
    const e = Math.max(2, nachtraege.length + 1);
    ws.autoFilter = `A1:L${e}`; ws.views = [{ state: 'frozen', ySplit: 1 }];
    const w2 = wb.addWorksheet('Summen'); w2.columns = [{ width: 18 }, { width: 10 }, { width: 18 }];
    w2.addRow(['Status', 'Anzahl', 'Netto']); kopfzeile(w2.getRow(1));
    Object.entries(STATUS).forEach(([k, t], i) => {
      const l = nachtraege.filter(n => n.status === k), r = i + 2;
      w2.addRow([t, { formula: `COUNTIF('Nachträge'!$F$2:$F$${e},A${r})`, result: l.length }, { formula: `SUMIF('Nachträge'!$F$2:$F$${e},A${r},'Nachträge'!$K$2:$K$${e})`, result: R.rund(l.reduce((a, n) => a + R.summen(n).netto, 0)) }]).getCell(3).numFmt = EUR;
    });
    return wb.xlsx.writeBuffer();
  }

  async function vorlage(saetze) {
    const wb = mappe();
    kalkulation(wb, { nummer: '', saetze, positionen: [] }, 30);
    return wb.xlsx.writeBuffer();
  }

  // ---- Einlesen ----
  const NAMEN = {
    epFest: ['ep fest', 'fester ep'], oz: ['oz', 'pos', 'pos nr', 'position', 'positionsnummer', 'ordnungszahl', 'nr', 'lfd nr'],
    kurz: ['kurztext', 'bezeichnung', 'leistung', 'beschreibung', 'text', 'leistungsbeschreibung', 'positionstext'], lang: ['langtext'],
    menge: ['menge', 'anzahl', 'mengenansatz'], einheit: ['einheit', 'me', 'eh', 'mengeneinheit'],
    std: ['std je einheit', 'stunden', 'std', 'zeitansatz', 'h', 'lohnstunden'], material: ['material je einheit', 'material', 'stoffe', 'stoffkosten', 'materialkosten'],
    geraet: ['gerät je einheit', 'gerät', 'geräte', 'gerätekosten'], nu: ['nachunternehmer je einheit', 'nachunternehmer', 'nu', 'fremdleistung', 'subunternehmer'],
    ep: ['ep', 'einheitspreis', 'einzelpreis', 'preis']
  };
  const norm = t => String(t ?? '').toLowerCase().replace(/\(.*?\)|€|eur\b/g, ' ').replace(/[^a-zäöüß0-9]+/g, ' ').trim();

  function wert(c) {
    let v = c.value;
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('richText' in v) v = v.richText.map(t => t.text).join('');
      else if ('formula' in v || 'sharedFormula' in v) v = v.result;
      else if ('text' in v) v = typeof v.text === 'object' ? wert({ value: v.text }) : v.text;
      else v = null;
      if (v && typeof v === 'object' && !(v instanceof Date)) v = null; // Fehlerwert wie #WERT!
    }
    return v;
  }
  const text = v => v === null || v === undefined ? '' : v instanceof Date ? '' : String(v).trim();

  function blattLesen(ws) {
    let kopf = 0, sp = {};
    for (let r = 1; r <= Math.min(40, ws.rowCount); r++) {
      const fund = {};
      ws.getRow(r).eachCell((c, i) => {
        const t = norm(wert(c));
        for (const k in NAMEN) if (!(k in fund) && NAMEN[k].includes(t)) { fund[k] = i; break; }
      });
      if ('kurz' in fund && ('menge' in fund || 'ep' in fund) && Object.keys(fund).length > Object.keys(sp).length) { kopf = r; sp = fund; }
    }
    if (!kopf) return null;
    // Eigene Dateien führen "EP fest"; dort ist "EP" nur das Rechenergebnis
    if ('epFest' in sp) delete sp.ep;
    const positionen = [], saetze = {}; let ausgelassen = 0;
    for (let r = kopf + 1; r <= ws.rowCount; r++) {
      const z = ws.getRow(r), h = k => k in sp ? wert(z.getCell(sp[k])) : null, num = k => R.zahl(h(k));
      const kurz = text(h('kurz')), menge = num('menge');
      if (!kurz && menge === null) continue;
      if (menge === null) { ausgelassen++; continue; } // Titel, Summen, reine Textzeilen
      const p = { oz: text(h('oz')), kurz, lang: text(h('lang')), menge, einheit: text(h('einheit')), std: num('std'), material: num('material'), geraet: num('geraet'), nu: num('nu'), epFest: num('epFest') };
      if ('ep' in sp && [p.std, p.material, p.geraet, p.nu].every(v => v === null)) p.epFest = num('ep');
      positionen.push(p);
    }
    for (let r = 1; r < kopf; r++) for (const [name, k] of SAETZE)
      if (text(wert(ws.getCell(r, 2))) === name) { const v = R.zahl(wert(ws.getCell(r, 3))); if (v !== null) saetze[k] = v; }
    return { name: ws.name, positionen, saetze: Object.keys(saetze).length ? saetze : null, ausgelassen };
  }

  async function lesen(buffer) {
    const wb = new (X().Workbook)();
    await wb.xlsx.load(buffer);
    const b = wb.worksheets.map(blattLesen).filter(b => b && b.positionen.length);
    return b.sort((a, c) => (c.name === 'Kalkulation') - (a.name === 'Kalkulation'));
  }

  const api = { nachtrag, uebersicht, vorlage, lesen, STATUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.Excel = api;
})(this);
