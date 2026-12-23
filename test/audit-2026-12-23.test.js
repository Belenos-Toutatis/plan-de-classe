// Défauts trouvés à l'audit du 2026-12-23 (v2.185.0) : un test par famille, pour qu'ils ne reviennent pas.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { loadApp } = require('./harness');
const app = loadApp();
const ev = c => app.__TESTEVAL(c);
const src = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
ev(`pushUndo=function(){}; refreshSelector=function(){}; renderClasses=function(){}; renderStudents=function(){}; renderTeacherGrid=function(){};
    renderTab=function(){}; toast=function(){}; _updateDirtyIndicator=function(){}; renderUserLinks=function(){}; updateUndoRedoUI=function(){};
    _applyFeatureFlags=function(){}; _refreshScreen=function(){}; _refreshHdrClassInfo=function(){}; _resyncPostAppel=function(){}; _uiConfirm=function(o){ o && o.onOk && o.onOk(); };`);
const setState = o => ev('S = ' + JSON.stringify(o) + '; applyAccessorsAll();');
const get = c => JSON.parse(ev('JSON.stringify(' + c + ')') ?? 'null');
const base = () => ({ classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2'], rooms: {} } }, salles: {}, evaluations: {},
  eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1', groupe: 1 }, s2: { id: 's2', nom: 'B', prenom: 'b', classe_id: 'c1', groupe: 2 } } });

test('note illisible : jamais lue à moitié', () => {
  setState(base());
  for (const [t, v] of [['1;5', null], ['1,5.', null], ['12x', null], ['1,5', 1.5], ['1 ,5', 1.5], ['.5', 0.5], ['-1', -1], ['abs', 'A'], ['n', 'NN'], ['', null]])
    assert.equal(ev(`_parseMiniNoteInput(${JSON.stringify(t)})`), v, t);
});

test('📥 Coller : une ligne vide garde sa place, « 14/20 » vaut 14', () => {
  assert.deepEqual(get(`_evalPasteParseLines('12\\n\\n14/20\\nx\\n\\n', 'note')`),
    [{ raw: '12', parsed: 12 }, { raw: '', parsed: null, blank: true }, { raw: '14/20', parsed: 14 }, { raw: 'x', parsed: null }]);
});

test('date d\'un devoir choisie à la main : type C, ses questions suivent, et elle ne redevient pas automatique', () => {
  setState(base());
  ev(`S.evaluations.e = { id: 'e', type: 'C', classId: 'c1', classIds: ['c1'], dates: { c1: '2026-10-01' }, miniNotes: [{ id: 'm', dates: { c1: '2026-10-01' } }], notes: {} };
      _evalSetDateManual(S.evaluations.e, 'c1', '2026-11-02');`);
  assert.deepEqual(get(`[S.evaluations.e.dates, S.evaluations.e.miniNotes[0].dates, S.evaluations.e.datesManual]`), [{ c1: '2026-11-02' }, { c1: '2026-11-02' }, { c1: true }]);
});

test('appel d\'un groupe : il ne couvre que les élèves du groupe', () => {
  setState(base());
  assert.deepEqual(get(`['s1', 's2'].map(s => [_attCovers({ groupe: 1 }, s, S.classes.c1), _attCovers({}, s, S.classes.c1)])`), [[true, true], [false, true]]);
});

test('absences : le total d\'un élève compte tous ses appels, classe recomposée comprise', () => {
  const s = base(); s.attendance = { c1: { a: { date: '2026-10-01', absents: ['s1', 's1'], retards: {} } }, v1: { b: { date: '2026-10-02', absents: ['s1'], retards: { s2: '08:10' } } } };
  setState(s);
  assert.deepEqual(get(`[_attTally().get('s1'), _attTally(null, ['c1']).get('s1'), _attTally().get('s2')]`), [{ abs: 2, ret: 0 }, { abs: 1, ret: 0 }, { abs: 0, ret: 1 }]);
});

test('données remplacées : la version en mémoire domine celle qu\'elle remplace', () => {
  setState({ ...base(), clock: { autre: 1 } });
  ev(`_clockDominate({ autre: 5, tiers: 2 })`);
  assert.equal(ev(`_clockCompare(S.clock, { autre: 5, tiers: 2 })`), 'ahead');
  // Tout chemin qui remplace S d'un bloc passe par la même sortie et la même remise à jour.
  for (const f of ['importJSON', 'loadFromHandle', '_applyReloadedData', '_lsAdopt']) {
    const b = src.slice(src.search(new RegExp('^(async )?function ' + f + '\\(', 'm'))); const corps = b.slice(0, b.indexOf('\n}'));
    assert.ok(corps.includes('_beforeDataReplaced()') && corps.includes('_afterDataReplaced()'), f);
  }
  for (const f of ['importJSON', 'loadFromHandle', '_doLoadDemoOnDemand']) {
    const b = src.slice(src.search(new RegExp('^(async )?function ' + f + '\\(', 'm')));
    assert.ok(b.slice(0, b.indexOf('\n}')).includes('_clockDominate('), f + ' : sans ça, la synchronisation propose de revenir en arrière');
  }
});

test('deux onglets : l\'autre onglet est suivi, la classe affichée reste, rien n\'est réécrit', () => {
  setState({ ...base(), cur: 'c2' });
  ev(`S.classes.c2 = { id: 'c2', nom: '6B', eleves: [], rooms: {} };`);
  const autre = JSON.parse(ev('JSON.stringify(S)')); autre.cur = 'c1'; autre.eleves.s1.notes = 'vu';
  ev(`_ecrits = 0; _save0 = save; save = function(){ _ecrits++; }; undoStack.push('{}');`);
  ev(`_lsAdopt(${JSON.stringify(JSON.stringify(autre))})`);
  assert.deepEqual(get(`[S.eleves.s1.notes, S.cur, undoStack.length, _ecrits, _savedJson === JSON.stringify(S)]`), ['vu', 'c2', 0, 0, true]);
  ev(`_lsAdopt('{"n\\'importe quoi'); clearTimeout(_lsAdoptTimer); save = _save0;`);
  assert.equal(ev('S.eleves.s1.notes'), 'vu', 'un contenu illisible est ignoré');
});

test('mémoire locale illisible : mise de côté avant d\'être écrasée', () => {
  ev(`_sto = {}; _ls0 = { g: localStorage.getItem, s: localStorage.setItem };
      localStorage.getItem = k => k === LS_KEY ? '{"classes":{"c1"' : (_sto[k] ?? null); localStorage.setItem = (k, v) => { _sto[k] = String(v); };
      S = { classes: {}, eleves: {}, salles: {} }; load();`);
  assert.deepEqual(get(`[_lsBroken, _sto[LS_RESCUE_KEY]]`), [true, '{"classes":{"c1"']);
  ev(`localStorage.getItem = _ls0.g; localStorage.setItem = _ls0.s; _lsBroken = false;`);
});

test('Ctrl+Z : toute fenêtre de liste modifiable se redessine', () => {
  const ids = get('Object.keys(_MODAL_RERENDER)');
  for (const id of ['mlinks', 'mrempresets', 'mcmsgpresets', 'mtimer', 'msettings', 'mbackup-settings', 'mnotes', 'mnotedet', 'mconseil-mentions']) assert.ok(ids.includes(id), id);
  // Une fenêtre est soit redessinée, soit fermée : jamais les deux.
  assert.deepEqual(get('_FORM_MODALS').filter(id => ids.includes(id)), []);
  for (const id of [...ids, ...get('_FORM_MODALS')]) assert.ok(src.includes(`id="${id}"`), id + ' n\'existe plus');
});

test('export : un nombre signé reste un nombre, une formule est neutralisée', () => {
  assert.deepEqual(get(`['-1,5', '+0.5', '-1+cmd', '=1', '@a'].map(_csvCellGuard)`), ['-1,5', '+0.5', "'-1+cmd", "'=1", "'@a"]);
});

test('QCMcam, ☰ Liste : l\'identifiant copié est le nom brut de la salle, comme dans l\'export complet', () => {
  assert.ok(!/const ident = [^\n]*_esc(Name|Attr)?\(/.test(src), 'échappé deux fois : « Salle d&#39;arts » dans le presse-papiers');
});

test('type D : aucune colonne de notes à coller', () => {
  assert.match(src.slice(src.indexOf('function _evalPasteOpen()')).slice(0, 260), /ev\.type === 'D'\) return/);
});
