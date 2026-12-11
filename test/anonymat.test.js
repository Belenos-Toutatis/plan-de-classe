// 🔢 Copies anonymes d'une évaluation de type C (brevet blanc, v2.178.0) : lecture des
// tableurs (CSV, TSV, XLSX, ODS, ODT — fixtures aux noms inventés, fabriquer.py), table de
// correspondance, noms approchants, saisie par numéro, levée de l'anonymat, purge.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadApp } = require('./harness');

const sb = loadApp();
const ev = c => sb.__TESTEVAL(c);
const get = c => JSON.parse(ev('JSON.stringify(' + c + ')') ?? 'null');
ev(`save=function(){}; refreshSelector=function(){}; renderClasses=function(){}; renderStudents=function(){};
    toast=function(m){ globalThis.__lastToast = m; }; _updateDirtyIndicator=function(){}; renderAnon=function(){};
    _uiConfirm=function(o){ globalThis.__lastConfirm = o.message; o && o.onOk && o.onOk(); };`);
const DIR = path.join(__dirname, 'fixtures', 'anonymat');
const ROWS = [['3001', 'DURAND', 'Léa', 'F', '3EME A'], ['3002', 'LEFÈVRE', 'Noé', 'M', '3EME A'], ['3003', 'DE LA ROCHE', 'Jean-Marc', 'M', '3EME B'],
  ['3004', "N'DIAYE", 'Inès', 'F', '3EME B'], ['3005', 'MARTINEZ', 'Zoe', 'F', '3EME C'], ['3006', 'INCONNU', 'Paul', 'M', '3EME C']];

test('anonymat : les tableurs CSV, TSV, XLSX, ODS et ODT sont lus pareil', async () => {
  const files = { 'correspondance.csv': 'CSV', 'correspondance-1252.csv': 'CSV', 'correspondance.tsv': 'TSV',
    'correspondance-openpyxl.xlsx': 'XLSX', 'correspondance-lo.xlsx': 'XLSX', 'correspondance-lo.ods': 'ODS', 'correspondance-lo.odt': 'ODT' };
  for (const [f, kind] of Object.entries(files)) {
    sb.__u8 = new Uint8Array(fs.readFileSync(path.join(DIR, f))); sb.__n = f;
    const r = JSON.parse(await ev(`_sheetRead(__u8, __n).then(r => { const t = _anonParseTable(r.rows); return JSON.stringify({ kind: r.kind, rows: t.rows.map(x => [x.num, x.nom, x.prenom, x.civ, x.classe]) }); })`));
    assert.strictEqual(r.kind, kind, f);
    assert.deepStrictEqual(r.rows, ROWS, f);
  }
  // Ancien .xls : message clair.
  sb.__u8 = new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0, 0]);
  await assert.rejects(ev(`_sheetRead(__u8, 'x.xls')`), /XLSX, ODS ou CSV/);
});

test('anonymat : en-têtes variés, colonne « Nom Prénom », numéros en double', () => {
  const t = get(`_anonParseTable([['Liste du brevet blanc'], ['Numéro', 'Élève', 'Genre', 'Division'], ['12', 'DURAND Léa', 'Féminin', '3A'], ['13', 'Noé LEFÈVRE', 'Masculin', '3A'], ['12', 'AUTRE Bob', 'M', '3B'], ['', '', '', '']])`);
  assert.strictEqual(t.header, 1);
  assert.deepStrictEqual(t.rows.map(r => [r.num, r.nom, r.prenom, r.civ, r.classe]), [['12', 'DURAND', 'Léa', 'F', '3A'], ['13', 'LEFÈVRE', 'Noé', 'M', '3A']]);
  assert.strictEqual(t.skipped, 1, 'le numéro 12 en double est écarté');
  assert.match(get(`_anonParseTable([['Nom', 'Prénom'], ['A', 'B']])`).error, /N° d'anonymat/);
});

function state() {
  ev(`S = { classes: {
      '3A': { id: '3A', nom: '3e A', eleves: ['a1', 'a2', 'a3'], rooms: {} }, '3B': { id: '3B', nom: '3e B', eleves: ['b1', 'b2'], rooms: {} },
      '3C': { id: '3C', nom: '3e C', eleves: ['c1'], rooms: {} } },
    eleves: { a1: { id: 'a1', nom: 'DURAND', prenom: 'Léa', classe_id: '3A', civilite: 'F' }, a2: { id: 'a2', nom: 'LEFEVRE', prenom: 'Noé', classe_id: '3A', civilite: 'M' },
      a3: { id: 'a3', nom: 'DURAND', prenom: 'Lena', classe_id: '3A', civilite: 'F' }, b1: { id: 'b1', nom: 'DE LA ROCHE', prenom: 'Jean Marc', classe_id: '3B', civilite: 'M' },
      b2: { id: 'b2', nom: 'NDIAYE', prenom: 'Ines', classe_id: '3B', civilite: 'F' }, c1: { id: 'c1', nom: 'MARTINES', prenom: 'Zoé', classe_id: '3C', civilite: 'F' } },
    salles: {}, evaluations: { bb: { id: 'bb', type: 'C', nomCourt: 'Brevet blanc', classId: '3A', classIds: ['3A'], noteMax: 50, periode: 'S1',
      exercices: [{ id: 'x1', label: 'Ex. 1' }, { id: 'x2', label: 'Ex. 2' }],
      miniNotes: [{ id: 'q1', label: '1a', max: 10, exerciceId: 'x1' }, { id: 'q2', label: '1b', max: 15, exerciceId: 'x1' }, { id: 'q3', label: '2', max: 25, exerciceId: 'x2' }],
      notes: { a2: { values: { q1: 3 } } } } }, cur: '3A', seatingSnapshots: {} };
    undoStack = []; redoStack = []; if (typeof applyAccessorsAll === 'function') applyAccessorsAll();`);
}

test('anonymat : noms approchants, classe et sexe départagent, un élève par numéro', () => {
  state();
  const m = get(`_anonMatch(_anonParseTable(${JSON.stringify([["N° d'anonymat", 'Nom', 'Prénom', 'Sexe', 'Classe'], ...ROWS])}).rows).map(r => [r.num, r.sid, r.score])`);
  assert.deepStrictEqual(m.map(x => x[1]), ['a1', 'a2', 'b1', 'b2', 'c1', null]);
  assert.ok(m[3][2] < 100 && m[3][2] >= 70, "« N'DIAYE Inès » ≈ « NDIAYE Ines » : proche, à vérifier");
  // Deux lignes pour le même élève : aucune proposition à égalité.
  const d = get(`_anonMatch([{ num: '1', nom: 'DURAND', prenom: 'Lea' }, { num: '2', nom: 'DURAND', prenom: 'Léa' }]).map(r => r.sid)`);
  assert.deepStrictEqual(d, [null, null]);
  // Le sexe contredit un nom identique : associé quand même, mais à vérifier (score < 100).
  const cv = get(`_anonMatch([{ num: '1', nom: 'DURAND', prenom: 'Lea', civ: 'M' }])[0]`);
  assert.strictEqual(cv.sid, 'a1'); assert.ok(cv.score < 100);
  // Nom approchant ET sexe contraire : trop de doutes, aucune proposition.
  assert.strictEqual(get(`_anonMatch([{ num: '1', nom: 'DURANT', prenom: 'Lia', civ: 'M' }])[0].sid`), null);
  // Une faute de frappe sur le nom de famille.
  assert.strictEqual(get(`_anonMatch([{ num: '1', nom: 'LEFEBVRE', prenom: 'Noé', classe: '3EME A' }])[0].sid`), 'a2');
});

test('anonymat : copies saisies par numéro, note sur le barème, levée de l\'anonymat, Ctrl+Z', () => {
  state();
  ev(`const e = S.evaluations.bb, a = _anonState(e);
      a.copies['3001'] = { values: { q1: 8, q2: 12, q3: 20 } }; a.copies['3004'] = { values: { q1: 5, q2: 'A', q3: 10 } };
      a.copies['3002'] = { values: { q1: 6 } }; a.copies['9999'] = { values: { q1: 1 } }; a.order = ['3001', '3004', '3002', '9999'];`);
  assert.strictEqual(ev(`_anonCopyNote(S.evaluations.bb, S.evaluations.bb.anon.copies['3001'].values)`), 40);
  assert.strictEqual(ev(`_anonCopyNote(S.evaluations.bb, S.evaluations.bb.anon.copies['3004'].values)`), 15 / 35 * 50, 'A : la question sort du barème');
  ev(`S.evaluations.bb.anon.table = _anonMatch(_anonParseTable(${JSON.stringify([["N° d'anonymat", 'Nom', 'Prénom', 'Sexe', 'Classe'], ...ROWS])}).rows); _anonEvId = 'bb';`);
  const plan = get(`_anonLiftPlan(S.evaluations.bb)`);
  assert.deepStrictEqual(plan.plan.map(p => [p.num, p.sid]), [['3001', 'a1'], ['3004', 'b2'], ['3002', 'a2']]);
  assert.deepStrictEqual(plan.noStudent, ['9999']);
  assert.strictEqual(plan.overwrite, 1, 'la note de a2 déjà saisie (q1 : 3) serait remplacée');
  ev(`_anonLift()`);
  assert.match(ev('globalThis.__lastConfirm'), /3 copies[\s\S]*1 note déjà saisie[\s\S]*1 copie reste ici/);
  assert.deepStrictEqual(get(`S.evaluations.bb.notes.a1.values`), { q1: 8, q2: 12, q3: 20 });
  assert.deepStrictEqual(get(`S.evaluations.bb.notes.b2.values`), { q1: 5, q2: 'A', q3: 10 });
  assert.strictEqual(get(`S.evaluations.bb.notes.a2.values.q1`), 6);
  assert.deepStrictEqual(get(`S.evaluations.bb.classIds`), ['3A', '3B'], 'la classe de l\'élève est ajoutée à l\'évaluation');
  assert.strictEqual(ev(`_computeStudentEvalNote(S.evaluations.bb, 'a1')`), 40);
  assert.deepStrictEqual(get(`S.evaluations.bb.anon.lifted`), { '3001': 'a1', '3004': 'b2', '3002': 'a2' });
  assert.match(ev('globalThis.__lastToast'), /3 copies rattachées[\s\S]*3e B/);
  ev(`undoLast()`);
  assert.strictEqual(get(`S.evaluations.bb.notes.a1 || null`), null, 'Ctrl+Z défait la levée');
  assert.deepStrictEqual(get(`S.evaluations.bb.classIds`), ['3A']);
  assert.strictEqual(get(`S.evaluations.bb.anon.copies['3001'].values.q1`), 8, 'les copies restent');
});

test('anonymat : purge d\'un élève supprimé, JSON forgé assaini au chargement', () => {
  state();
  ev(`const a = _anonState(S.evaluations.bb); a.copies['1'] = { values: { q1: 2 } }; a.order = ['1'];
      a.table = [{ num: '1', nom: 'DURAND', prenom: 'Léa', sid: 'a1', auto: true, score: 100 }]; a.lifted = { '1': 'a1' };
      _purgeStudentRefs('a1');`);
  assert.strictEqual(get(`S.evaluations.bb.anon.table[0].sid`), null);
  assert.deepStrictEqual(get(`S.evaluations.bb.anon.lifted`), {});
  ev(`S.evaluations.bb.anon = { copies: { '7': 'x', '8': { values: { q1: 1 } } }, order: 'n', table: [null, { num: ' 8 ', sid: 'zz' }], lifted: { '8': 'zz' } }; postLoadHook();`);
  const a = get(`S.evaluations.bb.anon`);
  assert.deepStrictEqual(a.copies, { '8': { values: { q1: 1 } } });
  assert.deepStrictEqual(a.order, ['8']);
  assert.deepStrictEqual(a.table.map(r => [r.num, r.sid]), [['8', null]]);
  assert.deepStrictEqual(a.lifted, {});
  ev(`S.evaluations.bb.anon = 'texte'; postLoadHook();`);
  assert.strictEqual(get(`S.evaluations.bb.anon || null`), null);
});
