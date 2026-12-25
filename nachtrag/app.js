'use strict';
const { zahl, position, summen, datum, hinweise, GRUENDE } = Rechnen;
const STATUS = Excel.STATUS, app = document.getElementById('app'), dialog = document.getElementById('dialog');
const $ = (s, w = document) => w.querySelector(s), $$ = (s, w = document) => [...w.querySelectorAll(s)];
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eur = x => x.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const de = x => x === null || x === undefined ? '' : x.toLocaleString('de-DE', { maximumFractionDigits: 4 });
const heute = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const SAETZE0 = { lohn: 58, bgk: 10, agk: 8, wg: 5, nachlass: 0, mwst: 19 };
const FIRMA0 = { id: 'firma', name: '', adresse: '', kontakt: '', ort: '' };
const leerePos = oz => ({ oz, kurz: '', lang: '', menge: null, einheit: '', std: null, material: null, geraet: null, nu: null, epFest: null });

// ---------- Speicher: IndexedDB im Browser, je Datensatz ein Eintrag ----------
let db, D = { projekte: [], nachtraege: [], firma: { ...FIRMA0 } };
const kanal = 'BroadcastChannel' in window ? new BroadcastChannel('nachtragsbuch') : null;
const warte = r => new Promise((ja, nein) => { r.onsuccess = () => ja(r.result); r.onerror = () => nein(r.error); });
const fertig = t => new Promise((ja, nein) => { t.oncomplete = ja; t.onerror = t.onabort = () => nein(t.error); });
async function oeffnen() {
  const r = indexedDB.open('nachtragsbuch', 1);
  r.onupgradeneeded = () => ['projekte', 'nachtraege', 'meta'].forEach(n => r.result.createObjectStore(n, { keyPath: 'id' }));
  db = await warte(r);
}
async function laden() {
  const t = db.transaction(['projekte', 'nachtraege', 'meta']);
  const [p, n, f] = await Promise.all([warte(t.objectStore('projekte').getAll()), warte(t.objectStore('nachtraege').getAll()), warte(t.objectStore('meta').get('firma'))]);
  D = { projekte: p.sort((a, b) => a.name.localeCompare(b.name, 'de')), nachtraege: n, firma: { ...FIRMA0, ...f } };
}
async function schreiben(store, ...saetze) {
  try {
    const t = db.transaction(store, 'readwrite'); saetze.forEach(s => t.objectStore(store).put(s));
    await fertig(t); kanal?.postMessage(1); return true;
  } catch (e) { melde('Speichern fehlgeschlagen: ' + (e?.message || e) + '. Bitte jetzt eine Sicherung anlegen.', 9000); return false; }
}
let offen = null, uhr;
function spaeter(store, satz) {
  if (offen && offen[1] !== satz) jetztSichern();
  offen = [store, satz]; clearTimeout(uhr); uhr = setTimeout(jetztSichern, 350);
}
async function jetztSichern() { clearTimeout(uhr); if (offen) { const o = offen; offen = null; return schreiben(...o); } return true; }
addEventListener('pagehide', jetztSichern);
document.addEventListener('visibilitychange', () => document.hidden && jetztSichern());

let mUhr;
function melde(t, ms = 3500) { const m = $('#meldung'); m.textContent = t; m.classList.add('an'); clearTimeout(mUhr); mUhr = setTimeout(() => m.classList.remove('an'), ms); }
function speichereDatei(inhalt, name, typ) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([inhalt], { type: typ })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const dateiname = t => t.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
const optionen = (o, w) => Object.entries(o).map(([k, t]) => `<option value="${esc(k)}"${k === w ? ' selected' : ''}>${esc(t)}</option>`).join('');
const feld = (id, name, wert, typ = 'text', extra = '') => `<label>${name}<input id="${id}" type="${typ}" value="${esc(wert)}" ${extra}></label>`;
const zfeld = (id, name, wert) => feld(id, name, de(wert), 'text', 'inputmode="decimal" data-zahl');
const bereich = (id, name, wert) => `<label class="breit">${name}<textarea id="${id}">${esc(wert)}</textarea></label>`;
const projektVon = n => D.projekte.find(p => p.id === n.projekt);

// ---------- Übersicht ----------
const filter = { suche: '', projekt: '', status: '' };
function seiteNachtraege() {
  if (!D.projekte.length) {
    app.innerHTML = `<div class="leer"><h1>Noch kein Projekt</h1><p>Legen Sie das erste Bauvorhaben an. Danach erfassen Sie Nachträge mit Begründung, Fotos und Kalkulation und geben sie als Excel oder PDF aus.</p>
      <div class="knoepfe"><button class="haupt" data-tu="projekt-neu">Projekt anlegen</button><button data-tu="beispiel">Beispiel laden</button><a class="knopf" href="#einstellungen">Sicherung einspielen</a></div></div>`;
    return;
  }
  app.innerHTML = `<div class="kopf"><h1>Nachträge</h1><div class="knoepfe"><button class="haupt" data-tu="nachtrag-neu">Neuer Nachtrag</button><button data-tu="excel-uebersicht">Liste als Excel</button></div></div>
    <dl class="zahlen" id="zahlen"></dl>
    <div class="filter"><input id="suche" type="search" placeholder="Suchen" aria-label="Suchen" value="${esc(filter.suche)}">
      <select id="f-projekt" aria-label="Projekt"><option value="">Alle Projekte</option>${optionen(Object.fromEntries(D.projekte.map(p => [p.id, p.name])), filter.projekt)}</select>
      <select id="f-status" aria-label="Status"><option value="">Jeder Status</option>${optionen(STATUS, filter.status)}</select></div>
    <table class="liste"><thead><tr><th>Nr.</th><th>Titel und Projekt</th><th>Status</th><th>Zu beachten</th><th class="r">Netto</th></tr></thead><tbody id="zeilen"></tbody></table>`;
  const setzen = () => {
    filter.suche = $('#suche').value; filter.projekt = $('#f-projekt').value; filter.status = $('#f-status').value;
    const l = gefiltert(), su = (...s) => eur(Rechnen.rund(l.filter(n => s.includes(n.status)).reduce((a, n) => a + summen(n).netto, 0)));
    $('#zahlen').innerHTML = [['In Vorbereitung', su('entwurf', 'angezeigt')], ['Angeboten', su('angeboten')], ['Beauftragt', su('beauftragt')], ['Abgerechnet', su('abgerechnet')]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    $('#zeilen').innerHTML = l.map(n => {
      const w = hinweise(n, heute()).filter(h => h.art === 'rot');
      return `<tr><td>${esc(n.nummer)}</td><td><a href="#nachtrag-${n.id}">${esc(n.titel || 'Ohne Titel')}</a><br><span class="leise">${esc(projektVon(n)?.name)}</span></td>
        <td><span class="status s-${n.status}">${STATUS[n.status]}</span></td><td class="lang warn">${w.map(h => esc(h.text)).join('<br>')}</td><td class="r">${eur(summen(n).netto)}</td></tr>`;
    }).join('') || '<tr><td colspan="5" class="lang leise">Keine Nachträge gefunden.</td></tr>';
  };
  $('.filter').oninput = setzen; setzen();
}
function gefiltert() {
  const s = filter.suche.toLowerCase();
  return D.nachtraege.filter(n => (!filter.projekt || n.projekt === filter.projekt) && (!filter.status || n.status === filter.status)
    && (!s || [n.nummer, n.titel, n.begruendung, n.angeordnetVon, projektVon(n)?.name, projektVon(n)?.auftraggeber].join(' ').toLowerCase().includes(s)))
    .sort((a, b) => b.erstellt - a.erstellt);
}

// ---------- Projekte ----------
function seiteProjekte() {
  app.innerHTML = `<div class="kopf"><h1>Projekte</h1><button class="haupt" data-tu="projekt-neu">Projekt anlegen</button></div>
    <table class="liste"><thead><tr><th>Projekt</th><th>Vertrag</th><th class="r">Auftragssumme</th><th class="r">Nachträge beauftragt</th></tr></thead><tbody>${D.projekte.map(p => {
    const b = D.nachtraege.filter(n => n.projekt === p.id && ['beauftragt', 'abgerechnet'].includes(n.status)).reduce((a, n) => a + summen(n).netto, 0);
    return `<tr><td><a href="#projekt-${p.id}">${esc(p.name)}</a><br><span class="leise">${esc(p.auftraggeber)}</span></td><td>${p.vertrag === 'BGB' ? 'BGB' : 'VOB/B'}</td><td class="r">${p.summe === null ? '' : eur(p.summe)}</td>
      <td class="r">${eur(b)}${p.summe ? `<br><span class="leise">${(b / p.summe * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %</span>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="4" class="lang leise">Noch kein Projekt angelegt.</td></tr>'}</tbody></table>`;
}
const SATZNAMEN = { lohn: 'Mittellohn, € je Stunde', bgk: 'Baustellengemeinkosten, %', agk: 'Allgemeine Geschäftskosten, %', wg: 'Wagnis und Gewinn, %', nachlass: 'Nachlass, %', mwst: 'Mehrwertsteuer, %' };
const satzfelder = s => Object.entries(SATZNAMEN).map(([k, t]) => zfeld('satz-' + k, t, s[k])).join('');
function seiteProjekt(p) {
  app.innerHTML = `<div class="kopf"><h1 id="titel">${esc(p.name || 'Neues Projekt')}</h1><div class="knoepfe"><button class="haupt" data-tu="nachtrag-neu" data-projekt="${p.id}">Neuer Nachtrag</button><button class="gefahr" data-tu="projekt-weg" data-id="${p.id}">Projekt löschen</button></div></div>
    <div class="felder">${feld('p-name', 'Bauvorhaben', p.name)}${feld('p-auftraggeber', 'Auftraggeber', p.auftraggeber)}${feld('p-vertragNr', 'Auftrags- oder Vertragsnummer', p.vertragNr)}
      ${zfeld('p-summe', 'Auftragssumme netto, €', p.summe)}<label>Vertragsart<select id="p-vertrag">${optionen({ VOB: 'VOB/B vereinbart', BGB: 'BGB-Bauvertrag' }, p.vertrag)}</select></label>${bereich('p-agAdresse', 'Anschrift des Auftraggebers', p.agAdresse)}</div>
    <h2>Sätze aus der ursprünglichen Kalkulation</h2><p class="leise">Neue Nachträge übernehmen diese Sätze. Bestehende Nachträge bleiben unverändert.</p><div class="felder">${satzfelder(p.saetze)}</div>`;
  binden(p, 'projekte', 'p-', () => $('#titel').textContent = p.name || 'Neues Projekt');
}

// Felder mit id "<vorsatz><name>" an den Datensatz binden
function binden(satz, store, vorsatz, danach) {
  app.oninput = app.onchange = e => {
    const el = e.target; let z = satz, k;
    if (el.id.startsWith(vorsatz)) k = el.id.slice(vorsatz.length);
    else if (el.id.startsWith('satz-')) { z = satz.saetze; k = el.id.slice(5); } else return;
    z[k] = 'zahl' in el.dataset ? zahlfeld(el) : el.value;
    danach?.(k, e); spaeter(store, satz);
  };
}
function zahlfeld(el) {
  const w = zahl(el.value), falsch = w === null && el.value.trim() !== '';
  el.setAttribute('aria-invalid', falsch); el.title = falsch ? 'Keine gültige Zahl' : ''; return w;
}

// ---------- Nachtrag ----------
const POS = [['std', 'Stunden'], ['material', 'Material €'], ['geraet', 'Gerät €'], ['nu', 'Nach&shy;unter&shy;nehmer €'], ['epFest', 'Fester EP €']];
function seiteNachtrag(n) {
  const p = projektVon(n);
  const g = Object.fromEntries(Object.entries(GRUENDE).filter(([k, x]) => x.vertrag === p.vertrag || k === n.grund).map(([k, x]) => [k, `${x.name} (${x.norm})`]));
  const d = (k, t) => feld('n-' + k, t, n[k], 'date');
  app.innerHTML = `<div class="kopf"><div><h1 id="titel"></h1><a class="leise" href="#projekt-${p.id}">${esc(p.name)}</a></div>
      <div class="knoepfe"><button class="haupt" data-tu="excel">Excel-Datei</button><button data-tu="druck-angebot">Angebot als PDF</button><button data-tu="druck-anzeige">Mehrkostenanzeige</button></div></div>
    <ul class="hinweise" id="hinweise"></ul>
    <div class="felder">${feld('n-nummer', 'Nummer', n.nummer)}${feld('n-titel', 'Titel', n.titel).replace('<label>', '<label class="weit">')}<label>Status<select id="n-status">${optionen(STATUS, n.status)}</select></label>
      <label>Grundlage<select id="n-grund">${optionen(g, n.grund)}</select></label>${feld('n-angeordnetVon', 'Gefordert von', n.angeordnetVon)}
      ${d('begehrt', 'Gefordert am')}${d('angezeigt', 'Mehrkosten angezeigt am')}${d('beginn', 'Beginn der Ausführung')}${d('angebotAm', 'Angebot vom')}${feld('n-verzug', 'Auswirkung auf die Bauzeit', n.verzug)}
      ${bereich('n-begruendung', 'Begründung: Was war vereinbart, was ist jetzt anders?', n.begruendung)}</div>
    <h2>Positionen</h2>
    <div class="knoepfe"><button data-tu="pos-neu">Position hinzufügen</button><label class="knopf" for="excel-datei" tabindex="0" role="button">Aus Excel einlesen</label><input type="file" id="excel-datei" accept=".xlsx,.xlsm"><button data-tu="vorlage">Leere Excel-Vorlage</button></div>
    <p class="leise">Stunden und Kosten gelten je Einheit. Entfallene Leistungen mit negativer Menge eintragen. Ein fester EP, etwa aus dem Hauptvertrag, ersetzt die Berechnung.</p>
    <div class="scroll"><table id="pos"><thead><tr><th style="width:80px">OZ</th><th>Leistung</th><th style="width:90px">Menge</th><th style="width:80px">Einheit</th>${POS.map(x => `<th style="width:84px">${x[1]}</th>`).join('')}<th class="r" style="width:95px">EP</th><th class="r" style="width:115px">GP</th><th style="width:95px"></th></tr></thead></table></div>
    <table class="summe" id="summe"></table>
    <h2>Kalkulationssätze dieses Nachtrags</h2><div class="felder">${satzfelder(n.saetze)}</div>
    <h2>Fotos</h2><div class="knoepfe"><label class="knopf" for="foto-datei" tabindex="0" role="button">Fotos hinzufügen</label><input type="file" id="foto-datei" accept="image/*" multiple></div><p></p><div class="fotos" id="fotos"></div>
    <h2>Nachtrag verwalten</h2><div class="knoepfe"><button data-tu="kopie">Duplizieren</button><button class="gefahr" data-tu="nachtrag-weg">Nachtrag löschen</button></div>`;

  const rechnen = () => {
    $('#titel').textContent = `${n.nummer} ${n.titel || 'Ohne Titel'}`;
    $('#hinweise').innerHTML = hinweise(n, heute()).map(h => `<li class="${h.art}">${esc(h.text)}</li>`).join('');
    n.positionen.forEach((q, i) => { const w = position(q, n.saetze), b = $(`#pos tbody[data-i="${i}"]`); $('.ep', b).textContent = eur(w.ep); $('.gp', b).textContent = eur(w.gp); });
    const s = summen(n);
    $('#summe').innerHTML = [...(s.nachlass ? [['Zwischensumme', s.zwischen], ['Nachlass', -s.nachlass]] : []), ['Summe netto', s.netto, 1], ['Mehrwertsteuer', s.mwst], ['Summe brutto', s.brutto, 1]].map(([a, b, c]) => `<tr${c ? ' class="gross"' : ''}><td>${a}</td><td>${eur(b)}</td></tr>`).join('');
  };
  const zeichnePos = () => {
    $$('#pos tbody').forEach(b => b.remove());
    $('#pos').insertAdjacentHTML('beforeend', n.positionen.map((q, i) => {
      const f = (k, t, z) => `<input id="q-${i}-${k}" aria-label="${t.replaceAll('&shy;', '')}, Position ${i + 1}" value="${esc(z ? de(q[k]) : q[k])}" ${z ? 'class="z" inputmode="decimal" data-zahl' : ''}>`;
      return `<tbody data-i="${i}"><tr><td>${f('oz', 'OZ')}</td><td>${f('kurz', 'Kurztext')}</td><td>${f('menge', 'Menge', 1)}</td><td>${f('einheit', 'Einheit')}</td>${POS.map(([k, t]) => `<td>${f(k, t, 1)}</td>`).join('')}<td class="r ep"></td><td class="r gp"></td><td><button class="gefahr" data-tu="pos-weg" data-i="${i}" aria-label="Position ${i + 1} löschen">Löschen</button></td></tr>
        <tr><td></td><td colspan="8"><textarea id="q-${i}-lang" rows="1" placeholder="Langtext" aria-label="Langtext, Position ${i + 1}">${esc(q.lang)}</textarea></td></tr></tbody>`;
    }).join(''));
  };
  const zeichneFotos = () => $('#fotos').innerHTML = n.fotos.map((f, i) => `<figure><img src="${esc(f.bild)}" alt="${esc(f.text || 'Foto ' + (i + 1))}">${feld(`foto-${i}-datum`, 'Datum', f.datum, 'date')}${feld(`foto-${i}-text`, 'Was ist zu sehen?', f.text)}<button class="gefahr" data-tu="foto-weg" data-i="${i}">Foto löschen</button></figure>`).join('');
  const alles = () => { zeichnePos(); zeichneFotos(); rechnen(); };
  alles();

  binden(n, 'nachtraege', 'n-', (k, e) => {
    // Datum beim Statuswechsel vorbelegen, wenn noch keines eingetragen ist
    if (k === 'status' && e.type === 'change') for (const [s, f] of [['angezeigt', 'angezeigt'], ['angeboten', 'angebotAm']]) if (n.status === s && !n[f]) { n[f] = heute(); $('#n-' + f).value = n[f]; }
    rechnen();
  });
  const basis = app.oninput;
  app.oninput = app.onchange = e => {
    const el = e.target, m = /^(q|foto)-(\d+)-(\w+)$/.exec(el.id);
    if (el.id === 'excel-datei') { if (e.type === 'change' && el.files[0]) einlesen(el.files[0], n, () => { seiteNachtrag(n); }); return; }
    if (el.id === 'foto-datei') { if (e.type === 'change' && el.files.length) fotosDazu([...el.files], n, () => { zeichneFotos(); rechnen(); }); return; }
    if (!m) return basis(e);
    (m[1] === 'q' ? n.positionen : n.fotos)[m[2]][m[3]] = 'zahl' in el.dataset ? zahlfeld(el) : el.value;
    rechnen(); spaeter('nachtraege', n);
  };
  aktionen['pos-neu'] = () => { n.positionen.push(leerePos(naechsteOz(n))); zeichnePos(); rechnen(); spaeter('nachtraege', n); $(`#q-${n.positionen.length - 1}-kurz`).focus(); };
  aktionen['pos-weg'] = b => { const q = n.positionen[b.dataset.i]; if ((q.kurz || q.menge !== null) && !confirm(`Position „${q.kurz || q.oz}“ löschen?`)) return; n.positionen.splice(b.dataset.i, 1); zeichnePos(); rechnen(); spaeter('nachtraege', n); };
  aktionen['foto-weg'] = b => { if (!confirm('Dieses Foto löschen?')) return; n.fotos.splice(b.dataset.i, 1); zeichneFotos(); rechnen(); spaeter('nachtraege', n); };
  aktionen.excel = async () => { speichereDatei(await Excel.nachtrag(n, p, D.firma), dateiname(`Nachtrag ${n.nummer} ${n.titel}`) + '.xlsx', XLSX); };
  aktionen.vorlage = async () => speichereDatei(await Excel.vorlage(n.saetze), 'Vorlage Nachtrag.xlsx', XLSX);
  aktionen['druck-angebot'] = () => drucken(angebotHtml(n, p), `Nachtragsangebot ${n.nummer} ${n.titel}`);
  aktionen['druck-anzeige'] = () => drucken(anzeigeHtml(n, p), `Mehrkostenanzeige ${n.nummer} ${n.titel}`);
  aktionen.kopie = async () => { const k = { ...structuredClone(n), id: neueId(), nummer: naechsteNummer(n.projekt), erstellt: Date.now(), status: 'entwurf', angezeigt: '', angebotAm: '', begehrt: '', beginn: '', fotos: [] }; if (await schreiben('nachtraege', k)) { D.nachtraege.push(k); location.hash = 'nachtrag-' + k.id; } };
  aktionen['nachtrag-weg'] = async () => { if (confirm(`Nachtrag ${n.nummer} mit allen Positionen und Fotos löschen?`)) { await loeschen([], [n]); location.hash = 'nachtraege'; } };
}
const naechsteNummer = pid => 'N' + String(Math.max(0, ...D.nachtraege.filter(n => n.projekt === pid).map(n => Number(/\d+/.exec(n.nummer)?.[0] || 0))) + 1).padStart(2, '0');
const naechsteOz = n => `${n.nummer}.${String(n.positionen.length + 1).padStart(2, '0')}`;
async function loeschen(projekte, nachtraege) {
  await jetztSichern();
  const t = db.transaction(['projekte', 'nachtraege'], 'readwrite');
  projekte.forEach(p => t.objectStore('projekte').delete(p.id)); nachtraege.forEach(n => t.objectStore('nachtraege').delete(n.id));
  await fertig(t); kanal?.postMessage(1); await laden();
}
function neuerNachtrag(p) {
  const n = { id: neueId(), projekt: p.id, erstellt: Date.now(), nummer: naechsteNummer(p.id), titel: '', status: 'entwurf', grund: p.vertrag === 'BGB' ? 'bgb' : 'zusatz', angeordnetVon: '', begehrt: '', angezeigt: '', beginn: '', angebotAm: '', verzug: '', begruendung: '', positionen: [], fotos: [], saetze: { ...p.saetze } };
  n.positionen.push(leerePos(naechsteOz(n))); return n;
}

// ---------- Excel einlesen ----------
async function einlesen(datei, n, danach) {
  let b;
  try { b = await Excel.lesen(await datei.arrayBuffer()); } catch { return melde('Die Datei lässt sich nicht lesen. Bitte in Excel als .xlsx speichern.', 7000); }
  finally { $('#excel-datei').value = ''; }
  if (!b.length) return melde('Keine Positionen gefunden. Nötig ist eine Kopfzeile mit Kurztext und Menge.', 7000);
  const zeige = i => {
    const x = b[i];
    dialog.innerHTML = `<h2>Aus Excel einlesen</h2>${b.length > 1 ? `<label>Tabellenblatt<select id="blatt">${optionen(Object.fromEntries(b.map((y, j) => [j, y.name])), String(i))}</select></label>` : ''}
      <p>${x.positionen.length} Positionen gefunden.${x.ausgelassen ? ` ${x.ausgelassen} Zeilen ohne Menge werden ausgelassen, zum Beispiel Titel und Summen.` : ''}</p>
      <div class="scroll" style="max-height:38vh;overflow-y:auto"><table><thead><tr><th>OZ</th><th>Leistung</th><th class="r">Menge</th><th class="r">EP</th></tr></thead><tbody>${x.positionen.map(q => `<tr><td>${esc(q.oz)}</td><td>${esc(q.kurz)}</td><td class="r">${de(q.menge)} ${esc(q.einheit)}</td><td class="r">${eur(position(q, x.saetze ? { ...n.saetze, ...x.saetze } : n.saetze).ep)}</td></tr>`).join('')}</tbody></table></div>
      ${x.saetze ? '<p><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="mit-saetzen" checked style="width:22px;min-height:22px;margin:0">Auch Lohn, Zuschläge und Steuersatz aus der Datei übernehmen</label></p>' : ''}
      <div class="knoepfe" style="margin-top:16px"><button class="haupt" data-w="ersetzen">Positionen ersetzen</button><button data-w="dazu">Anhängen</button><button data-w="">Abbrechen</button></div>`;
    if ($('#blatt')) $('#blatt').onchange = e => zeige(Number(e.target.value));
    $$('[data-w]', dialog).forEach(k => k.onclick = () => {
      const w = k.dataset.w;
      if (w) {
        const alt = w === 'dazu' ? n.positionen.filter(q => q.kurz || q.menge !== null) : [];
        n.positionen = [...alt, ...x.positionen.map(q => ({ ...q }))];
        if ($('#mit-saetzen')?.checked) Object.assign(n.saetze, x.saetze);
        spaeter('nachtraege', n); danach(); melde(`${x.positionen.length} Positionen übernommen.`);
      }
      dialog.close();
    });
  };
  zeige(0); dialog.showModal();
}

// ---------- Fotos: verkleinern, damit Speicher und Excel-Datei handlich bleiben ----------
async function fotosDazu(dateien, n, danach) {
  let fehler = 0;
  for (const d of dateien) {
    try {
      const b = await createImageBitmap(d), f = Math.min(1, 1400 / Math.max(b.width, b.height));
      const c = document.createElement('canvas'); c.width = Math.round(b.width * f); c.height = Math.round(b.height * f);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
      const t = new Date(d.lastModified), iso = [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(y => String(y).padStart(2, '0')).join('-');
      n.fotos.push({ bild: c.toDataURL('image/jpeg', .8), b: c.width, h: c.height, datum: iso, text: '' });
    } catch { fehler++; }
  }
  const el = $('#foto-datei'); if (el) el.value = '';
  spaeter('nachtraege', n); danach();
  if (fehler) melde(`${fehler} Datei(en) konnten nicht als Bild gelesen werden.`, 6000);
}

// ---------- Schreiben ----------
function drucken(html, titel) {
  const alt = document.title; $('#druck').innerHTML = html; document.title = dateiname(titel);
  const zurueck = () => { document.title = alt; removeEventListener('afterprint', zurueck); };
  addEventListener('afterprint', zurueck);
  Promise.all($$('#druck img').map(i => i.decode().catch(() => {}))).then(() => print());
}
function briefkopf(p, tag) {
  const f = D.firma;
  return `<div class="absender"><strong>${esc(f.name)}</strong><br>${esc(f.adresse.replace(/\n/g, ', '))}<br>${esc(f.kontakt)}</div><div class="adresse">${esc(p.auftraggeber)}\n${esc(p.agAdresse)}</div><p class="ort">${esc([f.ort, datum(tag)].filter(Boolean).join(', '))}</p>`;
}
const bezug = p => `<p>Bauvorhaben: ${esc(p.name)}${p.vertragNr ? `<br>Vertrag: ${esc(p.vertragNr)}` : ''}</p>`;
function angebotHtml(n, p) {
  const s = summen(n), g = GRUENDE[n.grund];
  return `${briefkopf(p, n.angebotAm || heute())}<h1>Nachtragsangebot ${esc(n.nummer)}: ${esc(n.titel)}</h1>${bezug(p)}
    <p>Grundlage: ${g.name}, ${g.norm}${n.angeordnetVon ? `<br>Gefordert von ${esc(n.angeordnetVon)}${n.begehrt ? ' am ' + datum(n.begehrt) : ''}` : ''}</p><p class="vor">${esc(n.begruendung)}</p>
    <table><thead><tr><th>OZ</th><th>Leistung</th><th class="r">Menge</th><th class="r">EP</th><th class="r">GP</th></tr></thead><tbody>${n.positionen.map(q => { const w = position(q, n.saetze); return `<tr><td>${esc(q.oz)}</td><td><strong>${esc(q.kurz)}</strong>${q.lang ? `<div class="vor">${esc(q.lang)}</div>` : ''}</td><td class="r">${de(q.menge)} ${esc(q.einheit)}</td><td class="r">${eur(w.ep)}</td><td class="r">${eur(w.gp)}</td></tr>`; }).join('')}</tbody></table>
    <div class="zusammen"><table class="summe">${$('#summe').innerHTML}</table>${n.verzug ? `<p>Auswirkung auf die Bauzeit: ${esc(n.verzug)}</p>` : ''}
    <p>Wir bitten um schriftliche Beauftragung vor Beginn der Ausführung.</p><div class="unterschrift"><div>Datum, Unterschrift Auftragnehmer</div><div>Beauftragt: Datum, Unterschrift Auftraggeber</div></div></div>
    ${n.fotos.length ? `<h1 style="break-before:page">Fotos zum Nachtrag ${esc(n.nummer)}</h1>${n.fotos.map(f => `<figure><img src="${esc(f.bild)}" alt=""><figcaption>${esc([datum(f.datum), f.text].filter(Boolean).join(': '))}</figcaption></figure>`).join('')}` : ''}`;
}
function anzeigeHtml(n, p) {
  const s = summen(n), satz = {
    zusatz: 'die nachfolgend beschriebene Leistung ist im Vertrag nicht vorgesehen. Wir kündigen hiermit unseren Anspruch auf besondere Vergütung nach § 2 Abs. 6 VOB/B an.',
    aenderung: 'durch die nachfolgend beschriebene Anordnung ändern sich die Grundlagen des Preises für die vertragliche Leistung. Wir zeigen Mehrkosten an und bitten nach § 2 Abs. 5 VOB/B um Vereinbarung eines neuen Preises.',
    menge: 'die ausgeführte Menge weicht um mehr als 10 % von der vertraglichen Menge ab. Wir verlangen nach § 2 Abs. 3 VOB/B die Vereinbarung eines neuen Preises.',
    ohne: 'die nachfolgend beschriebene Leistung ist zur Erfüllung des Vertrags notwendig, aber nicht beauftragt. Wir zeigen sie hiermit nach § 2 Abs. 8 VOB/B an und bitten um Ihre Anerkennung.',
    bgb: 'Sie wünschen eine Änderung der vereinbarten Leistung. Dadurch entstehen Mehrkosten. Wir erstellen dazu ein Angebot nach § 650b BGB.'
  }[n.grund];
  return `${briefkopf(p, n.angezeigt || heute())}<h1>${n.grund === 'ohne' ? 'Anzeige einer notwendigen Leistung' : 'Mehrkostenanzeige'} ${esc(n.nummer)}: ${esc(n.titel)}</h1>${bezug(p)}<p>Sehr geehrte Damen und Herren,</p><p>${satz}</p>
    ${n.angeordnetVon ? `<p>Gefordert von: ${esc(n.angeordnetVon)}${n.begehrt ? ', ' + datum(n.begehrt) : ''}</p>` : ''}<p class="vor">${esc(n.begruendung)}</p>
    ${s.netto > 0 ? `<p>Voraussichtliche Mehrkosten: ${eur(s.netto)} netto, ${eur(s.brutto)} brutto. Die genaue Höhe weisen wir im Nachtragsangebot nach.</p>` : '<p>Die Höhe der Mehrkosten weisen wir im Nachtragsangebot nach.</p>'}
    ${n.verzug ? `<p>Auswirkung auf die Bauzeit: ${esc(n.verzug)}</p>` : ''}<p>Bitte bestätigen Sie uns die Leistung schriftlich${n.beginn ? ' vor dem geplanten Beginn am ' + datum(n.beginn) : ''}.</p><p>Mit freundlichen Grüßen</p><div class="unterschrift"><div>${esc(D.firma.name || 'Auftragnehmer')}</div><div>Erhalten: Datum, Unterschrift Auftraggeber</div></div>`;
}

// ---------- Einstellungen und Sicherung ----------
function seiteEinstellungen() {
  const f = D.firma;
  app.innerHTML = `<h1>Einstellungen</h1><h2>Ihr Betrieb</h2><p class="leise">Erscheint im Briefkopf von Angebot und Anzeige.</p><div class="felder">${feld('f-name', 'Firma', f.name)}${feld('f-kontakt', 'Telefon und E-Mail', f.kontakt)}${feld('f-ort', 'Ort für das Briefdatum', f.ort)}${bereich('f-adresse', 'Anschrift', f.adresse)}</div>
    <h2>Sicherung</h2><p>Alle Daten liegen nur in diesem Browser auf diesem Gerät. Nichts wird an den Server geschickt. Wer die Browserdaten löscht, löscht auch die Nachträge. Sichern Sie deshalb regelmäßig, auch zum Umzug auf ein anderes Gerät.</p>
    <p class="leise">${f.gesichert ? 'Letzte Sicherung: ' + datum(f.gesichert) : 'Noch keine Sicherung angelegt.'}</p>
    <div class="knoepfe"><button class="haupt" data-tu="sichern">Sicherung herunterladen</button><label class="knopf" for="sicherung" tabindex="0" role="button">Sicherung einspielen</label><input type="file" id="sicherung" accept=".json"></div>
    <h2>Rechtlicher Hinweis</h2><p class="leise">Fristen und Schreiben sind Arbeitshilfen und ersetzen keine Rechtsberatung. Maßgeblich ist Ihr Vertrag.</p>`;
  binden(f, 'meta', 'f-');
  $('#sicherung').onchange = async e => {
    e.stopPropagation(); const d = e.target.files[0]; e.target.value = ''; if (!d) return;
    let s; try { s = pruefen(JSON.parse(await d.text())); } catch { return melde('Das ist keine gültige Sicherung dieser App.', 6000); }
    if (!confirm(`Sicherung mit ${s.projekte.length} Projekten und ${s.nachtraege.length} Nachträgen einspielen? Einträge mit gleicher Kennung werden durch den Stand der Sicherung ersetzt, alle anderen bleiben.`)) return;
    await jetztSichern();
    if (await schreiben('projekte', ...s.projekte) && await schreiben('nachtraege', ...s.nachtraege) && await schreiben('meta', { ...FIRMA0, ...s.firma, id: 'firma' })) { await laden(); seiteEinstellungen(); melde('Sicherung eingespielt.'); }
  };
}
// Fremde Datei auf die erwartete Form bringen
function pruefen(s) {
  if (s.app !== 'nachtragsbuch' || !Array.isArray(s.projekte) || !Array.isArray(s.nachtraege)) throw 0;
  const id = x => { if (!/^[a-z0-9]+$/i.test(x)) throw 0; return x; }, t = x => typeof x === 'string' ? x : '', z = x => typeof x === 'number' && Number.isFinite(x) ? x : null;
  const tag = x => /^\d{4}-\d\d-\d\d$/.test(x) ? x : '', sz = x => Object.fromEntries(Object.keys(SAETZE0).map(k => [k, z(x?.[k])]));
  const projekte = s.projekte.map(p => ({ id: id(p.id), name: t(p.name), auftraggeber: t(p.auftraggeber), agAdresse: t(p.agAdresse), vertragNr: t(p.vertragNr), vertrag: p.vertrag === 'BGB' ? 'BGB' : 'VOB', summe: z(p.summe), saetze: sz(p.saetze) }));
  const da = new Set([...projekte, ...D.projekte].map(p => p.id));
  const nachtraege = s.nachtraege.map(n => {
    if (!da.has(n.projekt)) throw 0;
    return { id: id(n.id), projekt: n.projekt, erstellt: z(n.erstellt) || 0, nummer: t(n.nummer), titel: t(n.titel), status: Object.hasOwn(STATUS, n.status) ? n.status : 'entwurf', grund: Object.hasOwn(GRUENDE, n.grund) ? n.grund : 'zusatz',
      angeordnetVon: t(n.angeordnetVon), verzug: t(n.verzug), begruendung: t(n.begruendung), begehrt: tag(n.begehrt), angezeigt: tag(n.angezeigt), beginn: tag(n.beginn), angebotAm: tag(n.angebotAm), saetze: sz(n.saetze),
      positionen: (n.positionen || []).map(q => ({ oz: t(q.oz), kurz: t(q.kurz), lang: t(q.lang), einheit: t(q.einheit), menge: z(q.menge), std: z(q.std), material: z(q.material), geraet: z(q.geraet), nu: z(q.nu), epFest: z(q.epFest) })),
      fotos: (n.fotos || []).filter(f => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.bild) && f.b > 0 && f.h > 0).map(f => ({ bild: f.bild, b: Number(f.b), h: Number(f.h), datum: tag(f.datum), text: t(f.text) })) };
  });
  const f = s.firma || {};
  return { projekte, nachtraege, firma: { name: t(f.name), adresse: t(f.adresse), kontakt: t(f.kontakt), ort: t(f.ort), gesichert: tag(f.gesichert) } };
}

// ---------- Aktionen ----------
const aktionen = {
  async 'projekt-neu'() {
    const p = { id: neueId(), name: '', auftraggeber: '', agAdresse: '', vertragNr: '', vertrag: 'VOB', summe: null, saetze: { ...(D.projekte.at(-1)?.saetze || SAETZE0) } };
    if (await schreiben('projekte', p)) { D.projekte.push(p); location.hash = 'projekt-' + p.id; }
  },
  async 'nachtrag-neu'(b) {
    const anlegen = async p => { const n = neuerNachtrag(p); if (await schreiben('nachtraege', n)) { D.nachtraege.push(n); location.hash = 'nachtrag-' + n.id; } };
    const pid = b.dataset.projekt || filter.projekt || (D.projekte.length === 1 && D.projekte[0].id);
    if (pid) return anlegen(D.projekte.find(p => p.id === pid));
    dialog.innerHTML = `<h2>Für welches Projekt?</h2><label>Projekt<select id="wahl">${optionen(Object.fromEntries(D.projekte.map(p => [p.id, p.name || 'Ohne Namen'])))}</select></label><div class="knoepfe" style="margin-top:16px"><button class="haupt" id="ja">Nachtrag anlegen</button><button id="nein">Abbrechen</button></div>`;
    $('#nein').onclick = () => dialog.close();
    $('#ja').onclick = () => { const p = D.projekte.find(q => q.id === $('#wahl').value); dialog.close(); anlegen(p); };
    dialog.showModal();
  },
  async 'projekt-weg'(b) {
    const p = D.projekte.find(q => q.id === b.dataset.id), l = D.nachtraege.filter(n => n.projekt === p.id);
    if (confirm(`Projekt „${p.name}“ und ${l.length} zugehörige Nachträge löschen?`)) { await loeschen([p], l); location.hash = 'projekte'; }
  },
  async 'excel-uebersicht'() { speichereDatei(await Excel.uebersicht(D.projekte, gefiltert()), `Nachtragsliste ${heute()}.xlsx`, XLSX); },
  async sichern() {
    await jetztSichern(); D.firma.gesichert = heute();
    speichereDatei(JSON.stringify({ app: 'nachtragsbuch', version: 1, ...D }), `Nachtragsbuch Sicherung ${heute()}.json`, 'application/json');
    await schreiben('meta', D.firma); seiteEinstellungen();
  },
  async beispiel() {
    const p = { id: neueId(), name: 'Beispiel: Neubau Garage Musterweg', auftraggeber: 'Familie Muster', agAdresse: 'Musterweg 1\n12345 Musterstadt', vertragNr: '2027-014', vertrag: 'VOB', summe: 48500, saetze: { ...SAETZE0 } };
    const n = { ...neuerNachtrag(p), titel: 'Bodenaustausch unter der Bodenplatte', angeordnetVon: 'Bauleitung, Baubesprechung', begehrt: heute(), beginn: Rechnen.plusTage(heute(), 3),
      begruendung: 'Vereinbart war eine Gründung auf tragfähigem Boden. Beim Aushub zeigte sich auf ganzer Fläche weicher Lehm. Der Boden muss 40 cm tief gegen Frostschutzkies getauscht werden.', verzug: '2 Arbeitstage' };
    n.positionen = [{ ...leerePos('N01.01'), kurz: 'Nicht tragfähigen Boden ausheben und abfahren', menge: 18, einheit: 'm³', std: .25, geraet: 14, nu: 19.5 }, { ...leerePos('N01.02'), kurz: 'Frostschutzkies 0/32 liefern und verdichten', menge: 18, einheit: 'm³', std: .35, material: 31, geraet: 9 }];
    if (await schreiben('projekte', p) && await schreiben('nachtraege', n)) { await laden(); location.hash = 'nachtrag-' + n.id; }
  }
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-tu]'); if (!b || b.disabled) return;
  b.disabled = true;
  try { await aktionen[b.dataset.tu](b); } catch (f) { console.error(f); melde('Das hat nicht geklappt: ' + f.message, 7000); } finally { b.disabled = false; }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('label.knopf')) { e.preventDefault(); $('#' + e.target.htmlFor).click(); } });

function zeigen() {
  app.oninput = app.onchange = null;
  const h = location.hash.slice(1), [, art, id] = /^(projekt|nachtrag)-(\w+)$/.exec(h) || [];
  const satz = art && D[art === 'projekt' ? 'projekte' : 'nachtraege'].find(x => x.id === id);
  if (satz) art === 'projekt' ? seiteProjekt(satz) : seiteNachtrag(satz);
  else ({ projekte: seiteProjekte, einstellungen: seiteEinstellungen })[h]?.() ?? (['projekte', 'einstellungen'].includes(h) || seiteNachtraege());
  $$('nav a').forEach(a => a.hash === '#' + (art === 'projekt' ? 'projekte' : ['projekte', 'einstellungen'].includes(h) ? h : 'nachtraege') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
addEventListener('hashchange', async () => { await jetztSichern(); if (dialog.open) dialog.close(); zeigen(); scrollTo(0, 0); });
// Zweiter Tab hat gespeichert: Listen auffrischen, offene Formulare nicht stören
if (kanal) kanal.onmessage = async () => { if (/^#(projekt|nachtrag)-|^#einstellungen/.test(location.hash)) return; await laden(); zeigen(); };

(async () => {
  try { await oeffnen(); await laden(); } catch (e) { app.innerHTML = '<div class="leer"><h1>Speicher nicht verfügbar</h1><p>Der Browser erlaubt hier keine lokale Speicherung, etwa im privaten Modus. Bitte in einem normalen Fenster öffnen.</p></div>'; return; }
  navigator.storage?.persist?.().catch(() => {});
  zeigen();
})();
