/* Différentiel d'OPÉRATIONS — outil de preuve d'une réécriture (non chargé par l'application).

   Chaque opération (redimensionner une salle, annuler / rétablir, absents pré-remplis, groupes
   automatiques, export des notes, rappels…) est jouée sur la démo par l'ancienne version et par
   la nouvelle ; elles doivent laisser EXACTEMENT les mêmes données (JSON.stringify(S)) et rendre
   les mêmes valeurs. C'est ce que la comparaison d'écrans (empreinte-rendu.js) ne voit pas.

   MODE D'EMPLOI : comme outils/diff-calculs.js
     node outils/diff-operations.js --ref /tmp/ancien.html --donnees /tmp/avant.json.donnees.json

   OPTIONS
     --cur <fichier>     version à juger (défaut : ../plan de classe.html)
     --hors-correctif    retire des deux côtés ce qu'un correctif VOULU change, pour prouver que
                         rien d'autre ne bouge. Aujourd'hui : ce que _remapSalleKeys suit depuis
                         la v2.180.0 (AESH, AESH des instantanés, places exclues du QCM, ordres
                         de ramassage, plans figés des appels et des devoirs). À adapter au
                         correctif du jour.

   Le numéro de version écrit dans les données (S.appVersion) est neutralisé : il diffère
   forcément d'une version à l'autre.

   Une opération réécrite s'ajoute à la liste OPS plus bas. ⚠️ Données de démo uniquement. */
const fs = require('fs'), path = require('path');
const RACINE = path.join(__dirname, '..');
const { loadApp } = require(path.join(RACINE, 'test', 'harness.js'));
const opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const REF = opt('ref'), CUR = opt('cur', path.join(RACINE, 'plan de classe.html')), DONNEES = opt('donnees');
if (!REF || !DONNEES) { console.error('Il manque --ref <ancienne version .html> ou --donnees <démo .json> (mode d\'emploi en tête du fichier).'); process.exit(2); }
const DEMO = fs.readFileSync(DONNEES, 'utf8');

const PREP = `(() => {
  // De quoi exercer toutes les structures indexées par place
  let n = 0;
  for (const cls of Object.values(S.classes)) for (const [sid, room] of Object.entries(cls.rooms || {})) {
    const salle = S.salles[sid]; if (!salle) continue; const keys = Object.keys(room.seating || {});
    room.allowedFor = room.allowedFor || {}; if (keys[0]) room.allowedFor[room.seating[keys[0]]] = keys.slice(0, 5).concat(['0,0', (salle.rows - 1) + ',' + (salle.cols - 1)]);
    room.ipads = { '0,0': 3, [(salle.rows - 1) + ',' + (salle.cols - 1)]: 7 }; room.ipads_g1 = { '0,1': 1 }; room.ipads_g2 = { '1,0': 2 }; room.ipads_g3 = { '1,1': 5 };
    room.posTagId = Object.assign(room.posTagId || {}, { '0,0': 't1', [(salle.rows - 1) + ',0']: 't2' });
    S.movedHighlights = S.movedHighlights || {}; (S.movedHighlights[cls.id] = S.movedHighlights[cls.id] || {})[sid] = { keys: keys.slice(0, 4).concat(['0,0']), ts: 1 };
    salle.ilots = salle.ilots || {}; salle.ilots['il' + (n++)] = { cells: ['0,0', '0,1'], nom: 'A' }; salle.ilots['il' + (n++)] = { cells: [(salle.rows - 1) + ',' + (salle.cols - 1)], nom: 'B' };
  }
})()`;
const OPS = [];
for (const d of [1, -1, 3, -2, 0, -20]) OPS.push([`colonnes ${d > 0 ? '+' : ''}${d}`, `for (const [id, s] of Object.entries(S.salles)) { const nc = Math.max(1, s.cols + (${d})); _shiftSalleColumns(id, ${d}, nc); s.cols = nc; }`]);
for (const d of [1, 2, 99]) OPS.push([`rangées −${d}`, `for (const [id, s] of Object.entries(S.salles)) { const nr = Math.max(1, s.rows - ${d}); _truncateSalleRows(id, nr); s.rows = nr; }`]);
OPS.push(['salle inconnue', `_shiftSalleColumns('nope', 1, 5); _truncateSalleRows('nope', 2);`]);
OPS.push(['annuler / rétablir', `(() => { const ids = Object.keys(S.eleves); const log = [];
  log.push(undoLast(), redoLast());
  pushUndo(); S.eleves[ids[0]].nom = 'ZZ1'; save(); pushUndo(); S.eleves[ids[1]].nom = 'ZZ2'; save(); pushUndo(); delete S.eleves[ids[2]].prenom; save();
  undoLast(); log.push(S.eleves[ids[2]].prenom, undoStack.length, redoStack.length); undoLast(); log.push(S.eleves[ids[1]].nom); redoLast(); log.push(S.eleves[ids[1]].nom, undoStack.length, redoStack.length);
  redoLast(); redoLast(); log.push(undoStack.length, redoStack.length); undoLast(); undoLast(); undoLast(); undoLast(); log.push(S.eleves[ids[0]].nom, undoStack.length, redoStack.length);
  globalThis.__LOG = JSON.stringify(log); })()`]);
OPS.push(['absents pré-remplis', `(() => { const log = [];
  // Appels variés : par groupe, par créneau, sur les dates des questions et des passations
  const dates = new Set();
  for (const ev of Object.values(S.evaluations)) for (const c of _evalClassIds(ev)) {
    const d = _evalDateFor(ev, c); if (d) dates.add(c + '|' + d);
    for (const x of (ev.miniNotes || []).concat(ev.passations || [])) { const dd = (x.dates || {})[c] || x.date; if (dd) dates.add(c + '|' + dd); }
  }
  let i = 0; S.attendance = S.attendance || {};
  for (const cd of dates) { const [c, d] = cd.split('|'); const cls = S.classes[c]; if (!cls) continue; const el = cls.eleves || [];
    i++; (S.attendance[c] = S.attendance[c] || {})['att' + i] = { id: 'att' + i, date: d, slotId: i % 3 ? 'M1' : '', groupe: i % 4 === 0 ? 1 : 0, absents: el.filter((_, j) => (j + i) % 5 === 0), retards: {} }; }
  for (const ev of Object.values(S.evaluations)) { let k = 0; for (const c of _evalClassIds(ev)) {
    for (const mn of (ev.miniNotes || [])) { if (k++ % 3 === 0) { mn.datesByGroup = { [c]: { 1: _evalDateFor(ev, c) || '2026-01-15' } }; mn.slotIdsByGroup = { [c]: { 1: 'M1' } }; } log.push(_evalAutoFillAbsentsForMn(ev, mn, c)); }
    for (const p of (ev.passations || [])) { if (k++ % 3 === 0) { p.datesByGroup = { [c]: { 2: '2026-01-15' } }; } log.push(_evalAutoFillAbsentsForPass(ev, p, c)); }
  } }
  globalThis.__LOG = JSON.stringify(log) + ' · remplis : ' + log.reduce((x, y) => x + y, 0); })()`]);
OPS.push(['groupes et ordre de placement', `(() => { const log = [];
  for (const cls of Object.values(S.classes)) for (const sid of Object.keys(cls.rooms || {})) { cls.activeRoom = sid; if (!S.salles[sid]) continue;
    log.push(getPlacementOrder(cls), getEffectiveGroupes(cls)); const g = cls.rooms[sid].groupes; cls.rooms[sid].groupes = {}; log.push(getEffectiveGroupes(cls)); cls.rooms[sid].groupes = g;
    S.cur = cls.id; cfgSelectedSalle = sid; autoGroupConfig(); S.salles[sid].positions_vides = (S.salles[sid].positions_vides || []).concat(['0,1', '1,3', '2,2']); autoGroupConfig(); log.push(getPlacementOrder(cls)); }
  globalThis.__LOG = JSON.stringify(log); })()`]);
OPS.push(['export des notes', `(() => { const log = []; const B = globalThis.Blob; globalThis.Blob = function (parts) { log.push(parts.join('')); }; Blob = globalThis.Blob;
  const U = URL.createObjectURL; URL.createObjectURL = () => 'blob:x';
  for (const ev of Object.values(S.evaluations)) for (const c of _evalClassIds(ev)) for (let m = 0; m < 8; m++) {
    _evalExportColsState = { note: !!(m & 1), comps: !!(m & 2), remarque: !!(m & 4) }; _renduState.evalId = ev.id; _renduState.classId = c;
    if (m === 7) { const sid = (S.classes[c].eleves || [])[0]; if (sid) { ev.studentRemarks = ev.studentRemarks || {}; ev.studentRemarks[sid] = '=1+1 ; "soin"\\tfin\\nligne'; S.eleves[sid].nom = '+Dupont;"x"'; } }
    log.push(_evalExportToTSV(ev)); _evalExportDownloadCsv(); }
  URL.createObjectURL = U; globalThis.__LOG = JSON.stringify(log); })()`]);
OPS.push(['rappels', `(() => { const log = []; const ids = Object.keys(S.eleves).slice(0, 2);
  for (const sid of ids) { S.eleves[sid].reminders = [{ id: 'r1', label: 'Un', ts: 5 }, { id: 'r2', label: 'Deux', ts: 6 }, { id: 'r3', label: 'Trois' }]; document.getElementById('mrem-sid').value = sid;
    markReminderDone('r2'); markReminderDone('zz'); deleteReminder('r1'); log.push(JSON.stringify(S.eleves[sid].reminders), JSON.stringify(S.eleves[sid].history)); deleteReminder('r3'); markReminderDone('r3'); log.push(JSON.stringify(S.eleves[sid].reminders)); }
  globalThis.__LOG = JSON.stringify(log); })()`]);
function mesure(html) {
  const app = loadApp(html); const w = console.warn, l = console.log; console.warn = () => {}; console.log = () => {};
  const out = {}; const now = Date.now; let t = 1.8e12; Date.now = () => (t += 1000);
  try {
    for (const [nom, code] of OPS) {
      app.__D = DEMO; app.__LOG = ''; app.__TOASTS = [];
      app.__TESTEVAL(`S = JSON.parse(globalThis.__D); postLoadHook(); applyAccessorsAll(); undoStack.length = 0; redoStack.length = 0; ${PREP}; _uiConfirm = function (o) { o && o.onOk && o.onOk(); }; toast = function (m) { globalThis.__TOASTS.push(String(m)); }; renderConfigGrid = renderTeacherGrid = renderStudents = renderRemindersModal = function () {}; closeMod2 = function (id) { globalThis.__TOASTS.push('ferme ' + id); }; 0`);
      let err = ''; try { app.__TESTEVAL(code + '; 0'); } catch (e) { err = 'THROW ' + e.message; }
      const dev = app.__TESTEVAL(`String(_DEVICE_ID)`);
      // --hors-correctif : retire des deux côtés ce que la version courante fait désormais suivre
      // (AESH, AESH des instantanés, places exclues du QCM, ordres de ramassage, plans figés).
      if (process.argv.includes('--hors-correctif')) app.__TESTEVAL(`(() => {
        for (const s of Object.values(S.salles)) { delete s.qcmExcluded; for (const p of (s.collectPatterns || [])) delete p.order; }
        for (const c of Object.values(S.classes)) for (const r of Object.values(c.rooms || {})) delete r.aeshSeating;
        for (const n of Object.values(S.snapshots || {})) if (n && n.data) delete n.data.aeshSeating;
        S.seatingSnapshots = {};
        for (const recs of Object.values(S.attendance || {})) for (const r of Object.values(recs || {})) { delete r.seatingHash; delete r.aeshSeatingSnap; }
        for (const e of Object.values(S.evaluations || {})) { delete e.seatingHashes; delete e.seatingHash; }
      })()`);
      out[nom] = err + '|' + app.__LOG + '|' + JSON.stringify(app.__TOASTS) + '|' + app.__TESTEVAL(`JSON.stringify(S)`).split(dev).join('DEVICE').replace(/"appVersion":"[^"]*"/g, '"appVersion":"V"');
    }
  } finally { console.warn = w; console.log = l; Date.now = now; }
  return out;
}
const A = mesure(REF), B = mesure(CUR);
let bad = 0;
for (const [nom] of OPS) { const ok = A[nom] === B[nom]; if (!ok) bad++;
  let where = ''; if (!ok) { let i = 0; while (A[nom][i] === B[nom][i]) i++; where = `\n     avant : …${A[nom].slice(Math.max(0, i - 80), i + 120)}\n     après : …${B[nom].slice(Math.max(0, i - 80), i + 120)}`; }
  const rempl = (/remplis : (\d+)/.exec(A[nom]) || [])[1];
  console.log(`  ${ok ? '✓ ' : '❌'} ${nom.padEnd(30)} ${String(A[nom].length).padStart(8)} caractères${rempl ? ' · ' + rempl + ' cases « A » posées' : ''}${A[nom].startsWith('THROW') ? '  (' + A[nom].slice(0, 60) + ')' : ''}${where}`); }
console.log(bad ? `❌ ${bad} opération(s) diffèrent` : '✅ Opérations identiques à la référence.');
process.exit(bad ? 1 : 0);
