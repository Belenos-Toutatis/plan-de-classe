// Suite de tests — logique pure de « plan de classe.html ».
// Lancer : node --test   (ou : npm test)
//
// Couvre les chemins à risque : suppression en cascade (la classe de bugs trouvée
// à l'audit), audit d'intégrité, dates/périodes, parseurs, validation d'import.
// Charge l'app une fois (harnais vm) et réinitialise S par test.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

const app = loadApp();
const ev = c => app.__TESTEVAL(c);

// Neutralise les effets de bord UI une fois pour toutes (les fonctions sont des
// déclarations hoistées → réassignables dans la portée du script).
ev(`pushUndo=function(){}; save=function(){}; refreshSelector=function(){};
    renderClasses=function(){}; renderStudents=function(){}; renderTeacherGrid=function(){};
    renderTab=function(){}; toast=function(){}; _updateDirtyIndicator=function(){};
    _uiConfirm=function(o){ o && o.onOk && o.onOk(); };`);

function setState(obj) {
  ev('S = ' + JSON.stringify(obj) + '; if (typeof applyAccessorsAll === "function") applyAccessorsAll();');
}
const get = c => JSON.parse(ev('JSON.stringify(' + c + ')') ?? 'null');

// ─────────────────────────────────────────────────────────────────────────────
// Calculatrice de cellule (_evalArithExpr) — parser maison, jamais d'eval JS.
// ─────────────────────────────────────────────────────────────────────────────
test('_evalArithExpr : opérations valides', () => {
  assert.equal(ev('_evalArithExpr("1+2*3")'), 7);
  assert.equal(ev('_evalArithExpr("(8+7)/2")'), 7.5);
  assert.equal(ev('_evalArithExpr("=5+3")'), 8);     // style tableur
  assert.equal(ev('_evalArithExpr("0,5*4")'), 2);    // virgule décimale FR
});
test('_evalArithExpr : cas invalides → null', () => {
  assert.equal(ev('_evalArithExpr("5/(2-2)")'), null); // division par zéro
  assert.equal(ev('_evalArithExpr("1++2-")'), null);   // mal formé
  assert.equal(ev('_evalArithExpr("(1+2")'), null);    // parenthèses déséquilibrées
  assert.equal(ev('_evalArithExpr("5")'), null);       // pas d'opérateur → laisse parseFloat agir
});

// ─────────────────────────────────────────────────────────────────────────────
// Dates / périodes
// ─────────────────────────────────────────────────────────────────────────────
test('_periodEndDate : semestres', () => {
  ev('S.evalPrefs = S.evalPrefs || {}; S.evalPrefs.periodMode = "semestre";');
  assert.match(ev('_periodEndDate("S1")'), /-01-31$/);
  assert.match(ev('_periodEndDate("S2")'), /-08-31$/);
});
test('_periodEndDate : T2 = dernier jour de février (gère bissextiles)', () => {
  ev('S.evalPrefs.periodMode = "trimestre";');
  assert.match(ev('_periodEndDate("T2")'), /-02-(28|29)$/);
  assert.match(ev('_periodEndDate("T1")'), /-11-30$/);
});

test('_periodStartDate / _prevPeriodeCode : bornes contiguës avec _periodEndDate', () => {
  ev('S.evalPrefs.periodMode = "semestre";');
  assert.match(ev('_periodStartDate("S1")'), /-09-01$/);
  assert.match(ev('_periodStartDate("S2")'), /-02-01$/);
  assert.equal(ev('_prevPeriodeCode("S2")'), 'S1');
  assert.equal(ev('_prevPeriodeCode("S1")'), null);
  ev('S.evalPrefs.periodMode = "trimestre";');
  assert.match(ev('_periodStartDate("T2")'), /-12-01$/);
  assert.match(ev('_periodStartDate("T3")'), /-03-01$/);
  assert.equal(ev('_prevPeriodeCode("T3")'), 'T2');
  ev('S.evalPrefs.periodMode = "semestre";');
});
test('_remMax : défaut 600, valeur réglée, valeurs absurdes ignorées', () => {
  ev('S.evalPrefs = S.evalPrefs || {}; delete S.evalPrefs.bulletinRemMax;');
  assert.equal(ev('_remMax()'), 600);
  ev('S.evalPrefs.bulletinRemMax = 400;');
  assert.equal(ev('_remMax()'), 400);
  for (const bad of ['10', '"x"', '99999', 'null']) {
    ev(`S.evalPrefs.bulletinRemMax = ${bad};`);
    assert.equal(ev('_remMax()'), 600, bad);
  }
  ev('delete S.evalPrefs.bulletinRemMax;');
});

test('_stuActiveOn / _stuDepartedOn : bornes arrivée / départ', () => {
  // Pas encore arrivé
  assert.equal(ev('_stuActiveOn({arrivalDate:"2099-01-01",departureDate:null},"2026-06-09")'), false);
  // Parti (departureDate = 1er jour d\'absence, exclusif)
  assert.equal(ev('_stuActiveOn({arrivalDate:null,departureDate:"2026-01-01"},"2026-06-09")'), false);
  assert.equal(ev('_stuDepartedOn({arrivalDate:null,departureDate:"2026-01-01"},"2026-06-09")'), true);
  // Présent (sans bornes)
  assert.equal(ev('_stuActiveOn({arrivalDate:null,departureDate:null},"2026-06-09")'), true);
  // Le jour du départ = absent
  assert.equal(ev('_stuActiveOn({arrivalDate:null,departureDate:"2026-06-09"},"2026-06-09")'), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// Parseurs
// ─────────────────────────────────────────────────────────────────────────────
test('parseUnavailableInput : tri, dédup, filtre hors borne', () => {
  assert.deepEqual(get('parseUnavailableInput("1, 7, 15, 7, 200", 20)'), [1, 7, 15]);
  assert.deepEqual(get('parseUnavailableInput("", 20)'), []);
});

test('_newRoomTemplate : structure complète', () => {
  const keys = get('Object.keys(_newRoomTemplate())');
  for (const k of ['seating', 'groupes', 'ipadsByPool', 'posTagId', 'allowedFor', 'aeshCount', 'aeshSeating', 'aeshLinks']) {
    assert.ok(keys.includes(k), `clé manquante : ${k}`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Validation d'import (prototype pollution récursive + clés + URL)
// ─────────────────────────────────────────────────────────────────────────────
test('_validateImport : données saines acceptées', () => {
  app.__OK = JSON.parse('{"classes":{"c1":{}},"eleves":{"s1":{}}}');
  assert.equal(ev('_validateImport(globalThis.__OK)'), null);
});
test('_validateImport : __proto__ en profondeur rejeté (vecteur JSON.parse)', () => {
  app.__PP = JSON.parse('{"eleves":{"s1":{"rooms":{"r":{"__proto__":1}}}}}');
  assert.match(ev('_validateImport(globalThis.__PP)'), /interdite|prototype/i);
});
test('_validateImport : clé d\'id invalide rejetée', () => {
  app.__BK = JSON.parse('{"classes":{"bad key!":{}}}');
  assert.match(ev('_validateImport(globalThis.__BK)'), /invalide/i);
});
test('_validateImport : URL javascript: rejetée', () => {
  app.__JU = { userLinks: [{ id: 'a', label: 'x', url: 'javascript:alert(1)' }] };
  assert.match(ev('_validateImport(globalThis.__JU)'), /refus|schéma/i);
});

// ─────────────────────────────────────────────────────────────────────────────
// Suppression en cascade — _purgeStudentRefs (source unique de vérité)
// ─────────────────────────────────────────────────────────────────────────────
function stateWithStudent() {
  setState({
    cur: 'c1',
    classes: { c1: {
      id: 'c1', nom: '6A', eleves: ['s1', 's2'], activeRoom: 'r1', activePool: 'p1',
      rooms: { r1: {
        seating: { '0,0': 's1', '0,1': 's2' },
        allowedFor: { s1: ['0,0'], s2: ['0,1'] },
        aeshLinks: { 0: ['s1', 's2'] },
        ipadsByPool: { p1: { ce: { '0,0': 3, '0,1': 4 }, g1: {}, g2: {} } },
        groupes: {}, posTagId: {}, aeshCount: 1, aeshSeating: { 0: '1,1' },
      } },
      noNeighbors: ['s1|s2'], membership: { s1: { fromPer: 'S1', toPer: null } },
    } },
    eleves: {
      s1: { id: 's1', nom: 'A', prenom: 'Al', classe_id: 'c1' },
      s2: { id: 's2', nom: 'B', prenom: 'Bo', classe_id: 'c1' },
    },
    evaluations: { e1: {
      id: 'e1', classIds: ['c1'], notes: { s1: { values: {} }, s2: { values: {} } },
      studentRemarks: { s1: 'note s1' }, passations: [{ id: 'p', niveaux: { s1: {}, s2: {} } }],
    } },
    conseilClasse: { c1: { disc1: { s1: { S1: { F: true } }, s2: {} } } },
    bulletinRemarques: { c1: { disc1: { s1: { S1: 'rem' }, s2: {} } } },
    salles: { r1: { nom: 'Salle', rows: 5, cols: 6, positions_vides: [] } },
    tabletPools: { p1: { id: 'p1', nom: 'CM1' } },
    attendance: {}, snapshots: {}, movedHighlights: {},
  });
}

test('_purgeStudentRefs : retire TOUTES les références sans supprimer l\'élève', () => {
  stateWithStudent();
  ev('_purgeStudentRefs("s1")');
  assert.deepEqual(get('S.classes.c1.eleves'), ['s2']);
  assert.deepEqual(get('S.classes.c1.rooms.r1.seating'), { '0,1': 's2' });
  assert.deepEqual(get('S.classes.c1.rooms.r1.ipadsByPool.p1.ce'), { '0,1': 4 });
  assert.equal(ev('"s1" in S.classes.c1.rooms.r1.allowedFor'), false);
  assert.deepEqual(get('S.classes.c1.rooms.r1.aeshLinks["0"]'), ['s2']);
  assert.deepEqual(get('S.classes.c1.noNeighbors'), []);
  assert.equal(ev('"s1" in S.classes.c1.membership'), false);
  assert.equal(ev('"s1" in S.evaluations.e1.notes'), false);
  assert.equal(ev('"s1" in S.evaluations.e1.studentRemarks'), false);
  assert.equal(ev('"s1" in S.evaluations.e1.passations[0].niveaux'), false);
  assert.equal(ev('"s1" in S.conseilClasse.c1.disc1'), false);
  assert.equal(ev('"s1" in S.bulletinRemarques.c1.disc1'), false);
  // _purgeStudentRefs NE supprime PAS l\'enregistrement élève (c\'est le rôle du caller)
  assert.equal(ev('"s1" in S.eleves'), true);
  // s2 intact
  assert.equal(ev('"s2" in S.eleves'), true);
  assert.deepEqual(get('S.evaluations.e1.passations[0].niveaux'), { s2: {} });
});

test('_deleteStudentInternal : purge + supprime l\'enregistrement', () => {
  stateWithStudent();
  ev('_deleteStudentInternal("s1")');
  assert.equal(ev('"s1" in S.eleves'), false);
  assert.equal(ev('"s2" in S.eleves'), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Suppression de classe réelle — cascade + évals orphelines
// ─────────────────────────────────────────────────────────────────────────────
test('deleteClass : purge stores indexés par classe + éval orpheline supprimée, multi-classes conservée', () => {
  setState({
    cur: 'c1',
    classes: {
      c1: { id: 'c1', nom: '6A', eleves: ['s1'], activeRoom: 'r1', activePool: 'p1',
            rooms: { r1: { seating: { '0,0': 's1' }, ipadsByPool: {}, allowedFor: {}, aeshLinks: {}, groupes: {}, posTagId: {} } } },
      c2: { id: 'c2', nom: '6B', eleves: ['s3'], activeRoom: 'r1', activePool: 'p1',
            rooms: { r1: { seating: {}, ipadsByPool: {}, allowedFor: {}, aeshLinks: {}, groupes: {}, posTagId: {} } } },
    },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'Al', classe_id: 'c1' }, s3: { id: 's3', nom: 'C', prenom: 'Ce', classe_id: 'c2' } },
    evaluations: {
      e1: { id: 'e1', classIds: ['c1'], notes: { s1: { values: {} } } },                    // orpheline après suppression
      e2: { id: 'e2', classIds: ['c1', 'c2'], notes: { s1: { values: {} }, s3: { values: {} } }, dates: { c1: '2026-01-01', c2: '2026-01-02' } },
    },
    attendance: { c1: { rec1: { id: 'rec1' } }, c2: {} },
    snapshots: { snap1: { id: 'snap1', classId: 'c1' }, snap2: { id: 'snap2', classId: 'c2' } },
    movedHighlights: { c1: {}, c2: {} },
    conseilClasse: { c1: { disc1: {} } }, bulletinRemarques: { c1: { disc1: {} } },
    bulletinClassRemarques: { c1: {} }, bulletinWorkedItems: { c1: {} },
    salles: { r1: { nom: 'Salle', rows: 5, cols: 6, positions_vides: [] } },
    tabletPools: { p1: { id: 'p1' } },
  });
  ev('deleteClass("c1")'); // _uiConfirm stubé → onOk immédiat

  assert.equal(ev('"c1" in S.classes'), false);
  assert.equal(ev('"c2" in S.classes'), true);
  assert.equal(ev('"s1" in S.eleves'), false, 'élève de la classe supprimé');
  assert.equal(ev('"s3" in S.eleves'), true);
  assert.equal(ev('"c1" in S.attendance'), false);
  assert.equal(ev('"snap1" in S.snapshots'), false);
  assert.equal(ev('"snap2" in S.snapshots'), true);
  assert.equal(ev('"c1" in S.movedHighlights'), false);
  assert.equal(ev('"c1" in S.conseilClasse'), false);
  assert.equal(ev('"c1" in S.bulletinRemarques'), false);
  // e1 (rattachée à c1 seule) supprimée ; e2 (multi) conservée sans c1
  assert.equal(ev('"e1" in S.evaluations'), false, 'éval orpheline supprimée');
  assert.equal(ev('"e2" in S.evaluations'), true);
  assert.deepEqual(get('S.evaluations.e2.classIds'), ['c2']);
  assert.equal(ev('"c1" in S.evaluations.e2.dates'), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit d'intégrité — détection + réparation des références orphelines
// ─────────────────────────────────────────────────────────────────────────────
test('_auditState : répare élève fantôme + pointeurs invalides', () => {
  setState({
    cur: 'CLASSE_MORTE',
    classes: { c1: {
      id: 'c1', nom: '6A', eleves: ['s1', 'FANTOME'],
      activeRoom: 'SALLE_MORTE', activePool: 'POOL_MORT',
      rooms: { r1: { seating: { '0,0': 's1', '0,1': 'FANTOME' }, ipadsByPool: {}, allowedFor: { FANTOME: ['0,1'] }, aeshLinks: {}, groupes: {}, posTagId: {} } },
    } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'Al', classe_id: 'c1' } },
    salles: { r1: { nom: 'Salle', rows: 5, cols: 6, positions_vides: [] } },
    tabletPools: { p1: { id: 'p1' } },
    evaluations: {}, attendance: {}, snapshots: {}, movedHighlights: {},
  });
  const res = get('_auditState({ repair: true })');
  assert.ok(res.issues.length >= 1, 'des problèmes doivent être détectés');
  assert.ok(res.repaired >= 1, 'des réparations doivent être appliquées');
  // Fantôme purgé du seating + allowedFor + roster
  assert.deepEqual(get('S.classes.c1.rooms.r1.seating'), { '0,0': 's1' });
  assert.equal(ev('"FANTOME" in S.classes.c1.rooms.r1.allowedFor'), false);
  assert.deepEqual(get('S.classes.c1.eleves'), ['s1']);
  // activeRoom pointe une salle existante, S.cur une classe existante
  assert.equal(ev('S.salles[S.classes.c1.activeRoom] ? true : false'), true);
  assert.equal(ev('S.classes[S.cur] ? true : false'), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Régressions de la passe d'audit exhaustif
// ─────────────────────────────────────────────────────────────────────────────
test('migrateEvalDefaults : préserve une config nbLevels≠4 (pas de reset destructeur)', () => {
  setState({
    classes: {}, eleves: {}, evaluations: {},
    evalPrefs: {
      nbLevels: 6,
      maitriseColors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'],
      maitrisePoints: [3, 6, 9, 12, 16, 20],
    },
  });
  ev('migrateEvalDefaults()');
  assert.equal(ev('S.evalPrefs.nbLevels'), 6);
  assert.equal(ev('S.evalPrefs.maitriseColors.length'), 6);
  assert.equal(ev('S.evalPrefs.maitrisePoints.length'), 6);
  assert.deepEqual(get('S.evalPrefs.maitrisePoints'), [3, 6, 9, 12, 16, 20], 'config utilisateur conservée');
});

test('migrateEvalDefaults : assainit une couleur forgée (anti-XSS)', () => {
  setState({
    classes: {}, eleves: {}, evaluations: {},
    evalPrefs: { nbLevels: 2, maitriseColors: ['#fff"><img onerror=alert(1)>', '#00ff00'], maitrisePoints: [10, 20] },
  });
  ev('migrateEvalDefaults()');
  const c0 = ev('S.evalPrefs.maitriseColors[0]');
  assert.ok(!/[<">]/.test(c0), 'couleur dangereuse neutralisée : ' + c0);
});

test('deleteClass (recomposée) : purge bulletins/conseil/évals SANS supprimer les élèves réels', () => {
  setState({
    cur: 'v1',
    classes: {
      v1: { id: 'v1', nom: 'DNL', virtual: true, eleves: ['s1'], activeRoom: 'r1', activePool: 'p1',
            rooms: { r1: { seating: {}, ipadsByPool: {}, allowedFor: {}, aeshLinks: {}, groupes: {}, posTagId: {} } } },
      c1: { id: 'c1', nom: '6A', eleves: ['s1'], activeRoom: 'r1', activePool: 'p1',
            rooms: { r1: { seating: {}, ipadsByPool: {}, allowedFor: {}, aeshLinks: {}, groupes: {}, posTagId: {} } } },
    },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'Al', classe_id: 'c1' } },
    evaluations: { ev1: { id: 'ev1', classIds: ['v1'], notes: { s1: { values: {} } } } },
    bulletinRemarques: { v1: { d1: {} } }, conseilClasse: { v1: { d1: {} } },
    salles: { r1: { nom: 'S', rows: 5, cols: 6, positions_vides: [] } }, tabletPools: { p1: { id: 'p1' } },
    attendance: {}, snapshots: {}, movedHighlights: {},
  });
  ev('deleteClass("v1")');
  assert.equal(ev('"v1" in S.classes'), false);
  assert.equal(ev('"s1" in S.eleves'), true, 'élève réel NON supprimé');
  assert.equal(ev('"c1" in S.classes'), true);
  assert.equal(ev('"v1" in S.bulletinRemarques'), false);
  assert.equal(ev('"v1" in S.conseilClasse'), false);
  assert.equal(ev('"ev1" in S.evaluations'), false, 'éval orpheline de la recomposée supprimée');
});

test('_escJsAttr : neutralise le breakout de chaîne JS dans un attribut inline', () => {
  app.__q = "x');alert(1)//";
  const out = ev('_escJsAttr(globalThis.__q)');
  // Aucune apostrophe non précédée d\'un backslash (sinon elle refermerait la chaîne JS)
  assert.ok(!/(^|[^\\])'/.test(out), 'apostrophe non échappée subsiste : ' + out);
});

// ─────────────────────────────────────────────────────────────────────────────
// Régressions — points traités après l'audit exhaustif
// ─────────────────────────────────────────────────────────────────────────────
test('improveOnly : déterministe et optimal (indépendant de l\'ordre des évals)', () => {
  // Isole la logique improveOnly en stubant le calcul de note (renvoie e.__note).
  ev('_evalNoteSur20Rounded = function(e){ return e.__note; }');
  const oblig = { e0: { id: 'e0', classIds: ['c1'], periode: 'S1', coef: 1, __note: 10 } };
  const facA  = { eA: { id: 'eA', classIds: ['c1'], periode: 'S1', coef: 10, facultative: { active: true, mode: 'improveOnly' }, __note: 11 } };
  const facB  = { eB: { id: 'eB', classIds: ['c1'], periode: 'S1', coef: 1,  facultative: { active: true, mode: 'improveOnly' }, __note: 10.5 } };
  const run = (evals) => {
    setState({ classes: { c1: { id: 'c1' } }, eleves: { s1: { id: 's1', classe_id: 'c1' } }, evalPrefs: {}, evaluations: evals });
    return ev('_computeStudentMeanForPeriod("c1","s1","S1",null)');
  };
  const r1 = run({ ...oblig, ...facA, ...facB });
  const r2 = run({ ...oblig, ...facB, ...facA });
  assert.ok(Math.abs(r1 - r2) < 1e-9, `dépend de l'ordre : ${r1} vs ${r2}`);
  // Optimal = inclure A (11, coef 10) seul : (10 + 11*10) / 11 = 120/11
  assert.ok(Math.abs(r1 - (120 / 11)) < 1e-9, `non optimal : ${r1}`);
});

test('_qcmcamMatchStudent : préfixe de nom contredisant → ambig (pas de match auto)', () => {
  app.__students = [{ id: 's1', prenom: 'Léo', nom: 'Martin' }];
  const res = get('_qcmcamMatchStudent("Léo DUR.", globalThis.__students)');
  assert.equal(res.status, 'ambig', 'doit demander confirmation, pas matcher Léo Martin');
});

test('_qcmDisplayLabel : place exclue (Cas 3) → 🚫 (pas de numéro legacy trompeur)', () => {
  setState({
    classes: { c1: { id: 'c1', activeRoom: 'r1' } }, eleves: {},
    // 16×15 → séquentiel (Cas 3) : trop de colonnes pour le Cas 1 (≤ 10) et trop de
    // rangées pour le Cas 2 (≤ 8). ⚠️ Ces bornes ont bougé avec le dictionnaire à 157
    // marqueurs : un 8×15 relevait du Cas 3 du temps des 125, il relève du Cas 2 depuis.
    salles: { r1: { nom: 'S', rows: 16, cols: 15, positions_vides: [], qcmExcluded: ['0,0'] } },
  });
  assert.equal(ev('_qcmDisplayLabel(S.classes.c1, 0, 0, 15)'), '🚫', 'place exclue → marqueur');
  assert.match(ev('_qcmDisplayLabel(S.classes.c1, 0, 1, 15)'), /^\d+$/, 'place numérotée → numéro');
});

// ─────────────────────────────────────────────────────────────────────────────
// Régressions — 2e passe d'audit (injection CSV, maps per-classe, GC, salles)
// ─────────────────────────────────────────────────────────────────────────────
test('_csvCellGuard : neutralise les préfixes de formule, laisse le reste intact', () => {
  app.__f = '=cmd|\'/c calc\'!A1';
  assert.equal(ev('_csvCellGuard(globalThis.__f)'), "'" + "=cmd|'/c calc'!A1");
  assert.equal(ev('_csvCellGuard("+2+5")'), "'+2+5");
  assert.equal(ev('_csvCellGuard("-2+5")'), "'-2+5");
  assert.equal(ev('_csvCellGuard("@SUM(A1)")'), "'@SUM(A1)");
  assert.equal(ev('_csvCellGuard("\\tpayload")'), "'\tpayload");
  // Valeurs normales inchangées
  assert.equal(ev('_csvCellGuard("Dupont")'), 'Dupont');
  assert.equal(ev('_csvCellGuard("12,5")'), '12,5');
  assert.equal(ev('_csvCellGuard("")'), '');
  assert.equal(ev('_csvCellGuard(null)'), '');
});

test('_forEachEvalPerClassMap : visite éval + mini-notes + passations', () => {
  app.__ev = {
    dates: { c1: '2026-01-01' }, slotIds: { c1: 'M1' }, datesManual: { c1: true },
    seatingHashes: { c1: 'h1' },
    miniNotes: [{ id: 'm1', dates: { c1: '2026-01-02' }, slotIds: { c1: 'M2' },
                  datesByGroup: { c1: { 1: '2026-01-03' } }, slotIdsByGroup: { c1: { 1: 'S1' } } }],
    passations: [{ id: 'p1', dates: { c1: '' }, slotIds: { c1: 'M3' },
                   datesByGroup: { c1: {} }, slotIdsByGroup: { c1: {} } }],
  };
  const n = ev('(() => { let i = 0; _forEachEvalPerClassMap(globalThis.__ev, () => i++); return i; })()');
  assert.equal(n, 12, '4 maps éval + 4 maps mn + 4 maps passation');
});

test('_purgeClassRefs : nettoie les maps per-classe mn/pass + seatingHashes + violationsAccepted', () => {
  setState({
    cur: 'c2',
    classes: { c2: { id: 'c2', nom: '6B', eleves: [], rooms: {} } },
    eleves: {},
    evaluations: { e1: {
      id: 'e1', classIds: ['c1', 'c2'],
      dates: { c1: '2026-01-01', c2: '2026-01-02' },
      seatingHashes: { c1: 'h1', c2: 'h2' },
      miniNotes: [{ id: 'm1', dates: { c1: '2026-01-05', c2: '2026-01-06' },
                    slotIds: { c1: 'M1' }, datesByGroup: { c1: { 1: '2026-01-07' } } }],
      passations: [{ id: 'p1', dates: { c1: '2026-01-08' }, slotIdsByGroup: { c1: { 2: 'S2' } } }],
    } },
    violationsAccepted: { c1: 'hashA', c2: 'hashB' },
    attendance: {}, snapshots: {}, movedHighlights: {}, salles: {}, tabletPools: {},
  });
  ev('_purgeClassRefs("c1")');
  assert.equal(ev('"e1" in S.evaluations'), true, 'éval multi-classes conservée');
  assert.deepEqual(get('S.evaluations.e1.classIds'), ['c2']);
  assert.equal(ev('"c1" in S.evaluations.e1.dates'), false);
  assert.equal(ev('"c1" in S.evaluations.e1.seatingHashes'), false);
  assert.equal(ev('"c1" in S.evaluations.e1.miniNotes[0].dates'), false);
  assert.equal(ev('"c1" in S.evaluations.e1.miniNotes[0].slotIds'), false);
  assert.equal(ev('"c1" in S.evaluations.e1.miniNotes[0].datesByGroup'), false);
  assert.equal(ev('"c1" in S.evaluations.e1.passations[0].dates'), false);
  assert.equal(ev('"c1" in S.evaluations.e1.passations[0].slotIdsByGroup'), false);
  assert.equal(ev('"c1" in S.violationsAccepted'), false);
  // c2 intact partout
  assert.equal(ev('S.evaluations.e1.dates.c2'), '2026-01-02');
  assert.equal(ev('S.evaluations.e1.seatingHashes.c2'), 'h2');
  assert.equal(ev('S.evaluations.e1.miniNotes[0].dates.c2'), '2026-01-06');
  assert.equal(ev('S.violationsAccepted.c2'), 'hashB');
});

test('_gcSeatingSnapshots : conserve les hashes référencés, supprime les orphelins', () => {
  setState({
    classes: {}, eleves: {}, salles: {}, tabletPools: {},
    attendance: { c1: { rec1: { id: 'rec1', seatingHash: 'hAtt' } } },
    evaluations: {
      e1: { id: 'e1', classIds: ['c1'], seatingHash: 'hEv' },
      e2: { id: 'e2', classIds: ['c1'], seatingHashes: { c1: 'hEvC' } },
    },
    seatingSnapshots: {
      hAtt: { '0,0': 's1' }, hEv: { '0,1': 's2' }, hEvC: { '0,2': 's3' },
      hOrphelin1: {}, hOrphelin2: { '1,1': 'sX' },
    },
    snapshots: {}, movedHighlights: {},
  });
  ev('_gcSeatingSnapshots()');
  assert.deepEqual(get('Object.keys(S.seatingSnapshots).sort()'), ['hAtt', 'hEv', 'hEvC']);
});

test('_auditState : répare des dimensions de salle invalides (NaN / 0 / hors borne)', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: '6A', eleves: [], activeRoom: 'r1', rooms: { r1: { seating: {}, ipadsByPool: {}, allowedFor: {}, aeshLinks: {}, groupes: {}, posTagId: {} } } } },
    eleves: {},
    salles: {
      r1: { nom: 'OK', rows: 5, cols: 6, positions_vides: [] },
      r2: { nom: 'Cassée', rows: null, cols: 0, positions_vides: 'pas-un-tableau' },
    },
    tabletPools: {}, evaluations: {}, attendance: {}, snapshots: {}, movedHighlights: {},
  });
  const res = get('_auditState({ repair: true })');
  assert.ok(res.issues.some(i => /Cassée/.test(i)), 'salle invalide détectée');
  assert.equal(ev('Number.isInteger(S.salles.r2.rows) && S.salles.r2.rows >= 1'), true);
  assert.equal(ev('Number.isInteger(S.salles.r2.cols) && S.salles.r2.cols >= 1'), true);
  assert.equal(ev('Array.isArray(S.salles.r2.positions_vides)'), true);
  // La salle saine n'est pas touchée
  assert.equal(ev('S.salles.r1.rows'), 5);
  assert.equal(ev('S.salles.r1.cols'), 6);
});

// ─────────────────────────────────────────────────────────────────────────────
// Conseil de classe — mentions configurables (catalogue + incompatibilités).
// Migration legacy {F,E,AT,AC} → {cm_*:true}, règles d'incompatibilité par paires,
// purge en cascade d'une mention supprimée.
// ─────────────────────────────────────────────────────────────────────────────
function _seedConseil() {
  setState({
    classes: {}, eleves: {}, salles: {}, tabletPools: {}, evaluations: {},
    attendance: {}, snapshots: {}, movedHighlights: {},
    conseilMentions: {
      cm_fel: { id: 'cm_fel', nom: 'Félicitations', abbr: 'F', color: '#2563eb', ord: 0 },
      cm_enc: { id: 'cm_enc', nom: 'Encouragements', abbr: 'E', color: '#16a34a', ord: 1 },
      cm_avt: { id: 'cm_avt', nom: 'Avertissement travail', abbr: 'AT', color: '#d97706', ord: 2 },
      cm_avc: { id: 'cm_avc', nom: 'Avertissement comportement', abbr: 'AC', color: '#dc2626', ord: 3 },
    },
    conseilIncompat: ['cm_enc|cm_fel', 'cm_avt|cm_enc', 'cm_avc|cm_enc'],
    conseilClasse: {},
  });
}

test('conseil : _migrateConseilValues remappe le legacy {F,E,AT,AC} et est idempotent', () => {
  _seedConseil();
  ev(`S.conseilClasse = { C1: { disc_main: { s1: { S1: { F: true, AT: true }, S2: { E: true } } } } };
      _migrateConseilValues();`);
  assert.deepEqual(get("S.conseilClasse.C1.disc_main.s1.S1"), { cm_fel: true, cm_avt: true });
  assert.deepEqual(get("S.conseilClasse.C1.disc_main.s1.S2"), { cm_enc: true });
  const before = get("S.conseilClasse.C1.disc_main.s1.S1");
  ev("_migrateConseilValues();");
  assert.deepEqual(get("S.conseilClasse.C1.disc_main.s1.S1"), before); // idempotent
});

test('conseil : incompatibilités par paires (E retire F et les avertissements ; AT+AC cumulables)', () => {
  _seedConseil();
  // F puis E → E retire F
  ev("_toggleConseilClasse('C1','sX','S1','cm_fel','disc_main'); _toggleConseilClasse('C1','sX','S1','cm_enc','disc_main');");
  assert.deepEqual(get("Array.from(_getConseilActive('C1','sX','S1','disc_main')).sort()"), ['cm_enc']);
  // AT + AC cumulables
  ev("_toggleConseilClasse('C1','sY','S1','cm_avt','disc_main'); _toggleConseilClasse('C1','sY','S1','cm_avc','disc_main');");
  assert.deepEqual(get("Array.from(_getConseilActive('C1','sY','S1','disc_main')).sort()"), ['cm_avc', 'cm_avt']);
  // E retire AT ET AC (défauts E⊗AT, E⊗AC)
  ev("_toggleConseilClasse('C1','sY','S1','cm_enc','disc_main');");
  assert.deepEqual(get("Array.from(_getConseilActive('C1','sY','S1','disc_main')).sort()"), ['cm_enc']);
  // Retrait du dernier marqueur → feuillet supprimé
  ev("_toggleConseilClasse('C1','sX','S1','cm_enc','disc_main');");
  assert.equal(ev("!!(S.conseilClasse.C1 && S.conseilClasse.C1.disc_main && S.conseilClasse.C1.disc_main.sX)"), false);
});

test('conseil : _conseilPurgeMention retire la mention partout + nettoie les paires', () => {
  _seedConseil();
  ev(`S.conseilClasse = { C1: { disc_main: { a: { S1: { cm_fel: true, cm_enc: true } }, b: { S1: { cm_fel: true } } } } };
      _conseilPurgeMention('cm_fel');`);
  assert.deepEqual(get("S.conseilClasse.C1.disc_main.a.S1"), { cm_enc: true });
  assert.equal(ev("!!(S.conseilClasse.C1.disc_main.b && S.conseilClasse.C1.disc_main.b.S1)"), false); // feuillet vidé
  assert.deepEqual(get("S.conseilIncompat"), ['cm_avt|cm_enc', 'cm_avc|cm_enc']); // cm_enc|cm_fel retiré
});

test('conseil : _conseilIncompatKey trié + _conseilAreIncompat symétrique', () => {
  _seedConseil();
  assert.equal(ev("_conseilIncompatKey('cm_fel','cm_enc')"), 'cm_enc|cm_fel');
  assert.equal(ev("_conseilAreIncompat('cm_fel','cm_enc')"), true);
  assert.equal(ev("_conseilAreIncompat('cm_enc','cm_fel')"), true);
  assert.equal(ev("_conseilAreIncompat('cm_fel','cm_avt')"), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// Horloge de version (socle multi-postes — étape 1). deviceId + horloge
// vectorielle monotone, base de chargement, classification disque/mémoire.
// ─────────────────────────────────────────────────────────────────────────────
test('clock : _clockBumpSelf incrémente mon compteur', () => {
  setState({ classes: {}, eleves: {}, salles: {}, clock: {} });
  const k = JSON.stringify(ev('_DEVICE_ID'));
  ev('_clockBumpSelf()'); assert.equal(get(`S.clock[${k}]`), 1);
  ev('_clockBumpSelf()'); assert.equal(get(`S.clock[${k}]`), 2);
});

test('clock : _clockBumpForward ne recule jamais (monotonie de l\'undo)', () => {
  const k = JSON.stringify(ev('_DEVICE_ID'));
  setState({ classes: {}, eleves: {}, salles: {}, clock: { [ev('_DEVICE_ID')]: 5 } });
  ev('_clockBumpForward(5)'); assert.equal(get(`S.clock[${k}]`), 6);
  // Simule un undo qui restaure un S.clock antérieur (sans mon entrée) :
  ev('S.clock = {}');
  ev('_clockBumpForward(6)'); assert.equal(get(`S.clock[${k}]`), 7, 'avance depuis le compteur pré-undo');
});

test('clock : _clockMergeMax fusionne élément par élément (max)', () => {
  assert.deepEqual(
    JSON.parse(ev('(function(){const t={A:2,B:1};_clockMergeMax(t,{A:1,B:5,C:3});return JSON.stringify(t)})()')),
    { A: 2, B: 5, C: 3 });
});

test('clock : _clockOnLoad init l\'horloge + mémorise la base, garde les autres', () => {
  const me = ev('_DEVICE_ID');
  const k = JSON.stringify(me);
  setState({ classes: {}, eleves: {}, salles: {}, clock: { [me]: 3, autreposte: 4 } });
  ev('_clockOnLoad()');
  assert.equal(get(`S.clock[${k}]`), 3, 'mon compteur inchangé');
  assert.equal(get('S.clock.autreposte'), 4, 'horloge des autres appareils préservée');
  assert.deepEqual(get('_baseClock'), get('S.clock'), '_baseClock = copie de l\'horloge chargée');
});

test('clock : _clockCompare classe equal / ahead / behind / diverged', () => {
  assert.equal(ev('_clockCompare({A:2,B:3},{A:2,B:3})'), 'equal');
  assert.equal(ev('_clockCompare({A:3,B:3},{A:2,B:3})'), 'ahead');
  assert.equal(ev('_clockCompare({A:2,B:3},{A:2,B:4})'), 'behind');
  assert.equal(ev('_clockCompare({A:3,B:2},{A:2,B:3})'), 'diverged');
  assert.equal(ev('_clockCompare({},{})'), 'equal');
  assert.equal(ev('_clockCompare({A:1},{})'), 'ahead');
  assert.equal(ev('_clockCompare({},{A:1})'), 'behind');
});

// ─────────────────────────────────────────────────────────────────────────────
// Détection de conflit (étape 2) — classification disque vs mémoire.
// ─────────────────────────────────────────────────────────────────────────────
test('versionRelation : chemin horloge (les deux ont une horloge)', () => {
  setState({ classes: {}, eleves: {}, salles: {}, clock: { A: 2, B: 3 } });
  assert.equal(ev('_versionRelation({clock:{A:2,B:3}})'), 'equal');
  assert.equal(ev('_versionRelation({clock:{A:3,B:3}})'), 'ahead');    // le disque domine
  assert.equal(ev('_versionRelation({clock:{A:2,B:2}})'), 'behind');   // je domine
  assert.equal(ev('_versionRelation({clock:{A:3,B:2}})'), 'diverged'); // divergence
});

test('versionRelation : fallback legacy (un côté sans horloge → savedAt + contenu)', () => {
  setState({ classes: {}, eleves: {}, salles: {}, clock: {}, savedAt: 5 });
  // Contenu identique (savedAt/clock ignorés) → equal, même si savedAt diffère :
  assert.equal(ev('_versionRelation({classes:{},eleves:{},salles:{},savedAt:9})'), 'equal');
  // Contenu différent + savedAt disque plus récent → ahead :
  assert.equal(ev('_versionRelation({classes:{c1:{}},eleves:{},salles:{},savedAt:9})'), 'ahead');
  // Contenu différent + savedAt disque plus ancien → behind :
  assert.equal(ev('_versionRelation({classes:{c1:{}},eleves:{},salles:{},savedAt:1})'), 'behind');
});

test('versionRelation : poste vierge (mémoire sans horloge) vs disque avec horloge → ahead', () => {
  // Un 2ᵉ poste fraîchement ouvert (démo/vierge, savedAt frais, aucun pushUndo) ne doit
  // JAMAIS écraser un fichier de sync réel : le disque porte une horloge, pas la mémoire.
  setState({ classes: {}, eleves: {}, salles: {}, clock: {}, savedAt: 9999999999999 });
  assert.equal(ev('_versionRelation({classes:{c1:{}},eleves:{},salles:{},savedAt:1,clock:{A:7}})'), 'ahead');
});

test('periodeForDate : bornes alignées sur _periodEndDate (S1→31/01, T1→30/11, T2→fin fév.)', () => {
  assert.equal(ev("_periodeForDate('2026-09-15','semestre')"), 'S1');
  assert.equal(ev("_periodeForDate('2026-01-31','semestre')"), 'S1');
  assert.equal(ev("_periodeForDate('2026-02-01','semestre')"), 'S2');
  assert.equal(ev("_periodeForDate('2026-11-30','trimestre')"), 'T1');
  assert.equal(ev("_periodeForDate('2026-12-01','trimestre')"), 'T2');
  assert.equal(ev("_periodeForDate('2026-01-15','trimestre')"), 'T2', 'janvier est en T2, pas T1');
  assert.equal(ev("_periodeForDate('2026-03-01','trimestre')"), 'T3');
  assert.equal(ev("_periodeForDate('','trimestre')"), null);
});

test('clock : valeurs string (JSON forgé/corrompu) normalisées, pas de concaténation', () => {
  const me = ev('_DEVICE_ID');
  const k = JSON.stringify(me);
  setState({ classes: {}, eleves: {}, salles: {}, clock: { [me]: '5', autreposte: 'x' } });
  ev('_clockBumpSelf()');
  assert.equal(get(`S.clock[${k}]`), 6, '"5"+1 doit donner 6, pas "51"');
  ev('_clockOnLoad()');
  assert.equal(get('S.clock.autreposte'), 0, 'valeur non numérique → 0 au chargement');
});

// ─────────────────────────────────────────────────────────────────────────────
// Dédup des backups + robustesse conflit (étape 3a).
// ─────────────────────────────────────────────────────────────────────────────
test('contentFingerprint : ignore savedAt/clock, distingue le contenu', () => {
  assert.equal(
    ev('_contentFingerprint({classes:{c1:{}},savedAt:1,clock:{A:1}})'),
    ev('_contentFingerprint({classes:{c1:{}},savedAt:999,clock:{A:5}})'),
    'même contenu, métadonnées différentes → même empreinte');
  assert.notEqual(
    ev('_contentFingerprint({classes:{c1:{}}})'),
    ev('_contentFingerprint({classes:{c2:{}}})'),
    'contenu différent → empreinte différente');
});

test('versionRelation : contenu identique → equal même si horloges divergentes', () => {
  setState({ classes: {}, eleves: {}, salles: {}, clock: { A: 3, B: 2 } });
  // Horloges divergentes ({A:2,B:3} vs {A:3,B:2}) MAIS contenu identique → equal :
  assert.equal(ev('_versionRelation({classes:{},eleves:{},salles:{},clock:{A:2,B:3}})'), 'equal');
  // Même horloge divergente mais contenu RÉELLEMENT différent → diverged :
  assert.equal(ev('_versionRelation({classes:{c1:{}},eleves:{},salles:{},clock:{A:2,B:3}})'), 'diverged');
});

// ─────────────────────────────────────────────────────────────────────────────
// Historique / checkpoints nommés (étape 3b).
// ─────────────────────────────────────────────────────────────────────────────
test('fileKind : catégorise auto / backup / checkpoint (label) / conflit / export', () => {
  assert.equal(get("_fileKind('plan-classe-auto.json').label"), 'Sync auto');
  assert.equal(get("_fileKind('plan-classe-bk-2026-06-17-14h30m.json').label"), 'Backup');
  assert.equal(get("_fileKind('plan-classe-checkpoint-avant_conseil_T2-2026-06-17-14h30m15s.json').label"), 'Point « avant conseil T2 »');
  assert.equal(get("_fileKind('plan-classe-conflit-autre-2026-06-17-14h30m15s.json').label"), 'Archive conflit');
  assert.equal(get("_fileKind('mon-export.json').label"), 'Export');
});

test('fmtBytes : o / Ko / Mo', () => {
  assert.equal(ev("_fmtBytes(500)"), '500 o');
  assert.equal(ev("_fmtBytes(2048)"), '2 Ko');
  assert.equal(ev("_fmtBytes(1572864)"), '1,5 Mo');
});

test('checkpointSafeLabel : nettoie les caractères de chemin + espaces, borne, défaut', () => {
  assert.equal(ev(`_checkpointSafeLabel('avant conseil/T2')`), 'avant_conseilT2');
  assert.equal(ev(`_checkpointSafeLabel('')`), 'point');
  assert.equal(ev(`_checkpointSafeLabel('a'.repeat(60)).length`), 40);
});

// ─────────────────────────────────────────────────────────────────────────────
// Résumé de version + copies de conflit Nextcloud (étape 3 — fin).
// ─────────────────────────────────────────────────────────────────────────────
test('versionSummary : compte classes/élèves/évals/salles/appels', () => {
  const s = get(`_versionSummary({classes:{a:{},b:{}},eleves:{s1:{}},evaluations:{},salles:{r:{}},attendance:{c1:{r1:{},r2:{}},c2:{r3:{}}},savedAt:123})`);
  assert.equal(s.classes, 2);
  assert.equal(s.eleves, 1);
  assert.equal(s.evaluations, 0);
  assert.equal(s.salles, 1);
  assert.equal(s.attendance, 3);  // somme des records sur toutes les classes
  assert.equal(s.savedAt, 123);
});

test('fileKind : distingue NOS archives conflit des copies Nextcloud', () => {
  assert.equal(get(`_fileKind('plan-classe-conflit-autre-2026-06-17-14h30m15s.json').label`), 'Archive conflit');
  assert.equal(get(`_fileKind('plan-classe-auto (conflicted copy 2026-06-17).json').label`), 'Conflit Nextcloud');
  assert.equal(get(`_fileKind('plan-classe-auto (copie en conflit 2026-06-17).json').label`), 'Conflit Nextcloud');
});

// ─────────────────────────────────────────────────────────────────────────────
// Niveaux configurables (nbLevels 2..6) — _noteToLevel généralisé.
// ─────────────────────────────────────────────────────────────────────────────
test('_noteToLevel : comportement inchangé pour nb=4 (défauts)', () => {
  setState({ evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], thresholdMode: 'midpoint' } });
  // Seuils midpoint : 6,5 / 11,5 / 17,5 (sur 20)
  assert.equal(ev('_noteToLevel(5, 20)'), 1);
  assert.equal(ev('_noteToLevel(7, 20)'), 2);
  assert.equal(ev('_noteToLevel(12, 20)'), 3);
  assert.equal(ev('_noteToLevel(18, 20)'), 4);
  setState({ evalPrefs: { nbLevels: 4, thresholdMode: 'percent', thresholdPercents: [40, 60, 85] } });
  assert.equal(ev('_noteToLevel(7, 20)'), 1);   // 35 %
  assert.equal(ev('_noteToLevel(10, 20)'), 2);  // 50 %
  assert.equal(ev('_noteToLevel(14, 20)'), 3);  // 70 %
  assert.equal(ev('_noteToLevel(18, 20)'), 4);  // 90 %
});

test('_noteToLevel : nb=2, nb=3 et nb=6 (percent et midpoint)', () => {
  // nb=2, percent : 1 seul seuil
  setState({ evalPrefs: { nbLevels: 2, thresholdMode: 'percent', thresholdPercents: [50] } });
  assert.equal(ev('_noteToLevel(9, 20)'), 1);
  assert.equal(ev('_noteToLevel(11, 20)'), 2);
  // nb=3, midpoint : pts [5, 12, 20] → seuils 8,5 / 16
  setState({ evalPrefs: { nbLevels: 3, thresholdMode: 'midpoint', maitrisePoints: [5, 12, 20] } });
  assert.equal(ev('_noteToLevel(8, 20)'), 1);
  assert.equal(ev('_noteToLevel(10, 20)'), 2);
  assert.equal(ev('_noteToLevel(17, 20)'), 3);
  // nb=6, percent : 5 seuils
  setState({ evalPrefs: { nbLevels: 6, thresholdMode: 'percent', thresholdPercents: [20, 40, 60, 80, 90] } });
  assert.equal(ev('_noteToLevel(2, 20)'), 1);   // 10 %
  assert.equal(ev('_noteToLevel(10, 20)'), 3);  // 50 %
  assert.equal(ev('_noteToLevel(17, 20)'), 5);  // 85 %
  assert.equal(ev('_noteToLevel(19, 20)'), 6);  // 95 %
});

// ─────────────────────────────────────────────────────────────────────────────
// deleteTag : purge complète (élèves + posTagId des places).
// ─────────────────────────────────────────────────────────────────────────────
test('deleteTag : purge stu.tags ET room.posTagId', () => {
  setState({
    tags: { t1: { id: 't1', abbr: 'DF' }, t2: { id: 't2', abbr: 'DNL' } },
    eleves: { s1: { id: 's1', tags: ['t1', 't2'] } },
    classes: {
      c1: {
        id: 'c1', eleves: ['s1'],
        rooms: { r1: { seating: {}, groupes: {}, posTagId: { '0,0': 't1', '0,1': 't2' } } },
      },
    },
  });
  ev("deleteTag('t1')");
  assert.equal(get('S.tags.t1'), null);
  assert.deepEqual(get('S.eleves.s1.tags'), ['t2']);
  assert.deepEqual(get("S.classes.c1.rooms.r1.posTagId"), { '0,1': 't2' });
});

// ─────────────────────────────────────────────────────────────────────────────
// Type D — sommative par compétences. Cas CANONIQUE arrêté avec l'utilisateur
// (2026-07-30) : Ex1(Q1: RAI×1=N3 ; Q2: RAI×2=N4 + COM×1=N2), Ex2(Q3: COM×1=N3),
// barème 1→0/2→1/3→2/4→3 → Ex1 9/12, Ex2 2/3, note 14,67/20, RAI→4, COM→3.
// Ces chiffres FONT FOI : un écart ici est une régression du moteur, pas du test.
// ─────────────────────────────────────────────────────────────────────────────
function seedTypeD() {
  setState({
    // Palette et seuils complets (tailles = nbLevels) : sans eux, migrateEvalDefaults
    // régénérerait les couleurs via _defaultColorsForNb, qui lit le thème du DOM —
    // absent du harnais vm. Artefact de test, pas un besoin du moteur D.
    evalPrefs: { nbLevels: 4, typeDPoints: [0, 1, 2, 3],
                 maitriseColors: ['#dc2626', '#f59e0b', '#16a34a', '#2563eb'],
                 maitrisePoints: [5, 8, 15, 20], thresholdPercents: [40, 60, 85],
                 maitriseColorsAuto: false, noteThresholdsAuto: false,
                 noteThresholds: [{ max: null, color: '#2563eb' }] },
    competences: { cmp_rai: { id: 'cmp_rai', code: 'RAI' }, cmp_com: { id: 'cmp_com', code: 'COM' } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1' } },
    classes: { c1: { id: 'c1', nom: '6e T', eleves: ['s1'] } },
    evaluations: {
      evd: {
        id: 'evd', type: 'D', nomCourt: 'TD', classIds: ['c1'], classId: 'c1',
        periode: 'S1', coef: 1, noteMax: 20, countsForMean: true,
        pointsParNiveau: [0, 1, 2, 3],
        exercices: [{ id: 'ex1', label: 'Ex1' }, { id: 'ex2', label: 'Ex2' }],
        miniNotes: [
          { id: 'q1', label: 'Q1', exerciceId: 'ex1', competenceIds: ['cmp_rai'], compWeights: {} },
          { id: 'q2', label: 'Q2', exerciceId: 'ex1', competenceIds: ['cmp_rai', 'cmp_com'], compWeights: { cmp_rai: 2 } },
          { id: 'q3', label: 'Q3', exerciceId: 'ex2', competenceIds: ['cmp_com'], compWeights: {} },
        ],
        notes: { s1: { levels: { q1: { cmp_rai: 3 }, q2: { cmp_rai: 4, cmp_com: 2 }, q3: { cmp_com: 3 } } } },
      },
    },
  });
}

test('Type D : cas canonique — note, sous-totaux par exercice, niveaux entiers', () => {
  seedTypeD();
  const info = get("_computeStudentEvalNoteDInfo(S.evaluations.evd, 's1')");
  assert.equal(info.perExo.ex1.brut, 9);
  assert.equal(info.perExo.ex1.max, 12);
  assert.equal(info.perExo.ex2.brut, 2);
  assert.equal(info.perExo.ex2.max, 3);
  // 11/15 × 20 = 14,666… (granulométrie par défaut : aucune)
  assert.ok(Math.abs(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')") - 14.6667) < 0.001);
  // Niveaux ENTIERS : RAI (3×1+4×2)/3 = 3,67 → 4 ; COM (2+3)/2 = 2,5 → 3 (arrondi au demi vers le haut)
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')"), 4);
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_com')"), 3);
  // Par exercice (informatif) : COM restreint à Ex1 = 2, à Ex2 = 3
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_com', 'ex1')"), 2);
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_com', 'ex2')"), 3);
});

test('Type D : A/NN sortent du barème — l\'exercice non noté disparaît', () => {
  seedTypeD();
  ev("S.evaluations.evd.notes.s1.levels.q3.cmp_com = 'NN'");
  const info = get("_computeStudentEvalNoteDInfo(S.evaluations.evd, 's1')");
  assert.equal(info.perExo.ex2, undefined);       // plus dans le barème
  assert.equal(info.brut, 9); assert.equal(info.max, 12);
  assert.ok(Math.abs(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')") - 15) < 0.001);
  // COM ne repose plus que sur Q2 (niveau 2)
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_com')"), 2);
  // Tout en A → aucune note (élève non évalué), mais _studentHasAnyDataInEval le voit
  ev("S.evaluations.evd.notes.s1.levels = { q1: { cmp_rai: 'A' } }");
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), null);
  assert.equal(ev("_studentHasAnyDataInEval(S.evaluations.evd, 's1')"), true);
});

test('Type D : agrégation de période — niveau entier par éval, pondéré par coef', () => {
  seedTypeD();
  // 2e éval D, coef 3, RAI = niveau 1 → période RAI = (4×1 + 1×3) / 4 = 1,75 → 2
  ev(`S.evaluations.evd2 = { id:'evd2', type:'D', nomCourt:'TD2', classIds:['c1'], classId:'c1',
      periode:'S1', coef:3, noteMax:20, countsForMean:true, pointsParNiveau:[0,1,2,3],
      exercices:[{id:'x',label:'X'}],
      miniNotes:[{ id:'qa', label:'QA', exerciceId:'x', competenceIds:['cmp_rai'], compWeights:{} }],
      notes:{ s1:{ levels:{ qa:{ cmp_rai:1 } } } } }`);
  const agg = get("_aggregateStudentCompetence('c1', 's1', 'cmp_rai', 'S1', 'all')");
  assert.equal(agg.levelMean, 2);
  assert.equal(agg.entries.length, 3);   // 2 saisies evd + 1 saisie evd2 (détail infobulle)
});

test('Type D : la garde de migration conserve le type et reconstruit le barème', () => {
  seedTypeD();
  ev('delete S.evaluations.evd.pointsParNiveau; S.evaluations.evd.miniNotes[0].compWeights = null;');
  ev('migrateEvalDefaults()');
  assert.equal(get('S.evaluations.evd.type'), 'D');            // pas converti en A
  assert.deepEqual(get('S.evaluations.evd.pointsParNiveau'), [0, 1, 2, 3]);
  assert.deepEqual(get('S.evaluations.evd.miniNotes[0].compWeights'), {});
  // Le calcul survit à la migration
  assert.ok(Math.abs(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')") - 14.6667) < 0.001);
});

test('Type D : question sans compétence ne compte nulle part', () => {
  seedTypeD();
  ev(`S.evaluations.evd.miniNotes.push({ id:'q4', label:'Q4', exerciceId:'ex2', competenceIds:[], compWeights:{} })`);
  // Aucun changement sur la note ni les niveaux
  assert.ok(Math.abs(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')") - 14.6667) < 0.001);
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_com')"), 3);
});

// ── Ajustement de la note finale (sanction / bonification, tous types) ──
// Remplace le bonus/malus par cellule, qui ne vaut plus que pour le Type A.

test('Ajustement : ×0,5 pour triche divise la note, sans toucher aux niveaux', () => {
  seedTypeD();
  const base = ev("_computeStudentEvalNoteRaw(S.evaluations.evd, 's1')");
  assert.ok(Math.abs(base - 14.6667) < 0.001, 'note calculée inchangée');
  const nivAvant = ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')");
  ev(`S.evaluations.evd.notes.s1.adjust = [{ id:'a1', op:'mul', v:0.5, label:'Triche' }]`);
  assert.ok(Math.abs(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')") - 7.3333) < 0.001);
  // ⚠️ invariant central : la sanction porte sur la note, jamais sur les compétences
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')"), nivAvant);
});

test('Ajustement : ordre fixe set → mul → add → cap, puis bornage', () => {
  seedTypeD();
  // set 10, puis ×2 = 20, puis −3 = 17, plafonné à 12
  ev(`S.evaluations.evd.notes.s1.adjust = [
    { id:'a1', op:'add', v:-3, label:'Retard' },
    { id:'a2', op:'cap', v:12, label:'Plafond' },
    { id:'a3', op:'set', v:10, label:'Base négociée' },
    { id:'a4', op:'mul', v:2,  label:'Double' }]`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), 12);
  // L'ordre ne dépend pas de la saisie : liste inversée, même résultat
  ev(`S.evaluations.evd.notes.s1.adjust.reverse()`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), 12);
});

test('Ajustement : la note reste bornée à [0, noteMax]', () => {
  seedTypeD();
  ev(`S.evaluations.evd.notes.s1.adjust = [{ id:'a1', op:'add', v:-99, label:'Malus' }]`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), 0);
  ev(`S.evaluations.evd.notes.s1.adjust = [{ id:'a1', op:'add', v:99, label:'Bonus' }]`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), 20);
});

test('Ajustement : sans note calculée (tout A/NN), rien à ajuster', () => {
  seedTypeD();
  ev(`S.evaluations.evd.notes.s1.levels = { q1:{cmp_rai:'NN'}, q2:{cmp_rai:'NN',cmp_com:'NN'}, q3:{cmp_com:'NN'} }`);
  ev(`S.evaluations.evd.notes.s1.adjust = [{ id:'a1', op:'mul', v:0.5, label:'Triche' }]`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), null);
});

test('Ajustement : la migration écarte les entrées invalides', () => {
  seedTypeD();
  ev(`S.evaluations.evd.notes.s1.adjust = [
    { id:'ok', op:'mul', v:0.5, label:'Triche' },
    { op:'inconnu', v:2, label:'X' },
    { op:'add', v:'abc', label:'Y' }]`);
  ev(`migrateEvalDefaults()`);
  assert.equal(ev("S.evaluations.evd.notes.s1.adjust.length"), 1);
  assert.equal(ev("S.evaluations.evd.notes.s1.adjust[0].op"), 'mul');
  // Liste vide ou non-tableau : le champ disparaît
  ev(`S.evaluations.evd.notes.s1.adjust = 'nawak'`);
  ev(`migrateEvalDefaults()`);
  assert.equal(ev("S.evaluations.evd.notes.s1.adjust"), undefined);
});

test('Bonus/malus par commentaire : ne vaut plus que pour le Type A', () => {
  seedTypeD();
  // Une éval Type C dont un commentaire porte « -1 pt » : la note ne doit PAS bouger
  ev(`S.evaluations.evc = { id:'evc', type:'C', nomCourt:'C1', periode:'S1', classIds:['c1'],
      noteMax:20, coef:1, countsForMean:true, exercices:[{id:'x1',label:'Ex1'}],
      miniNotes:[{id:'m1',label:'Q1',exerciceId:'x1',max:10,competenceIds:[]}],
      notes:{ s1:{ values:{m1:10}, comments:{ m1:['présentation, -1 pt'] } } } }`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evc, 's1')"), 20);
  // La même chose en Type A garde le comportement historique
  ev(`S.evaluations.evc.type = 'A'; delete S.evaluations.evc.exercices;`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evc, 's1')"), 18);
});

test('Copie annulée : les compétences tombent au minimum, pas la note seule', () => {
  seedTypeD();
  const nivAvant = ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')");
  assert.ok(nivAvant > 1, 'le cas canonique part d\'un niveau > 1');
  ev(`S.evaluations.evd.notes.s1.adjust = [{ id:'a1', op:'set', v:0, label:'Triche', voidComps:true }]`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), 0);
  // ⚠️ minimum = 1, PAS null : la compétence reste visible au bilan, sanctionnée
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')"), 1);
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_com')"), 1);
  assert.equal(ev("_evalCompetenceLevel(S.evaluations.evd, 's1', 'cmp_rai')"), 1);
  assert.equal(ev("_evalStudentLevelForComp(S.evaluations.evd, 's1', 'cmp_rai')"), 1);
});

test('Copie annulée : les exports d\'un devoir (MBN, ENT) sortent aussi le minimum — Type C', () => {
  seedTypeD();
  // Bug signalé : 0 pour triche en Type C → bilan au minimum, mais l'export vers MBN prenait
  // le niveau d'avant la triche (_evalStudentCompetenceLevel n'appliquait pas voidComps).
  ev(`S.evaluations.evc = { id:'evc', type:'C', nomCourt:'C1', periode:'S1', classIds:['c1'],
      noteMax:20, coef:1, countsForMean:true, exercices:[{id:'x1',label:'Ex1'}],
      miniNotes:[{id:'m1',label:'Q1',exerciceId:'x1',max:10,competenceIds:['cmp_rai']}],
      notes:{ s1:{ values:{m1:10} } } }`);
  const avant = ev("_evalStudentCompetenceLevel(S.evaluations.evc, 's1', 'cmp_rai')");
  assert.ok(avant > 1, 'le cas part d\'un niveau > 1');
  ev(`S.evaluations.evc.notes.s1.adjust = [{ id:'a1', op:'set', v:0, label:'Triche', voidComps:true }]`);
  assert.equal(ev("_evalStudentCompetenceLevel(S.evaluations.evc, 's1', 'cmp_rai')"), 1);
  assert.equal(ev("_evalCompetenceLevel(S.evaluations.evc, 's1', 'cmp_rai')"), 1);
  assert.equal(ev("_evalStudentLevelForComp(S.evaluations.evc, 's1', 'cmp_rai')"), 1);
  // Type A : même règle
  ev(`S.evaluations.evc.type = 'A'; delete S.evaluations.evc.exercices;`);
  assert.equal(ev("_evalStudentCompetenceLevel(S.evaluations.evc, 's1', 'cmp_rai')"), 1);
  // Sans le drapeau, l'export garde le niveau démontré
  ev(`S.evaluations.evc.type = 'C'; S.evaluations.evc.notes.s1.adjust = [{ id:'a1', op:'add', v:-99, label:'Retard' }]`);
  assert.equal(ev("_evalStudentCompetenceLevel(S.evaluations.evc, 's1', 'cmp_rai')"), avant);
});

test('Copie annulée : toute fonction de niveau par éval applique le drapeau', () => {
  // Garde-fou. Le drapeau est appliqué en DEUX endroits, et nulle part ailleurs :
  //   · _evalCompLevelRaw — types A, B, C ; source unique de _evalCompetenceLevel, de
  //     _evalStudentCompetenceLevel et de _evalStudentLevelForComp (C : par _evalCompetenceLevel) ;
  //   · _typeDCompLevel — type D.
  // (Jusqu'en 2.179.0, quatre fonctions recopiées devaient chacune y penser : la quatrième,
  // celle des exports, l'avait oublié ; et le type C de l'affichage avait encore sa règle à lui.)
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const bodyOf = fn => {
    const i = html.indexOf('function ' + fn + '(');
    assert.ok(i >= 0, fn + ' introuvable');
    return html.slice(i, html.indexOf('\n}\n', i));
  };
  for (const fn of ['_evalCompLevelRaw', '_typeDCompLevel']) {
    assert.ok(bodyOf(fn).includes('_evalCompsVoided('), fn + ' n\'applique pas la copie annulée');
  }
  // L'affichage n'a plus de règle à lui : aucun calcul de points, aucun seuil dans son corps.
  assert.ok(!/ratio|maxPts|_evalCompsVoided\(/.test(bodyOf('_evalStudentLevelForComp')), '_evalStudentLevelForComp recalcule un niveau à sa façon');
  for (const fn of ['_evalCompetenceLevel', '_evalStudentCompetenceLevel', '_evalStudentLevelForComp']) {
    assert.ok(bodyOf(fn).includes('_evalCompLevelRaw('), fn + ' ne passe plus par la source unique');
  }
});

test('Type C : la pastille du tableur donne le niveau du bilan, réglage des seuils compris', () => {
  // Jusqu'en 2.179.0 l'affichage (_evalStudentLevelForComp : tableur C, détail de la note,
  // 📊 Résultats du devoir) avait sa règle à lui pour le type C : total des points de la
  // compétence, seuils fixes 25 / 50 / 75 %, quatre niveaux. Elle ignorait le réglage
  // « Conversion note → niveau » — une pastille sur trois de la démo affichait un niveau de plus
  // que celui du bilan et de MBN.
  seedTypeD();
  ev(`S.evaluations.evc = { id:'evc', type:'C', nomCourt:'C1', periode:'S1', classIds:['c1'], noteMax:20, coef:1,
      exercices:[{id:'x1',label:'Ex1'}],
      miniNotes:[{id:'m1',label:'Q1',exerciceId:'x1',max:4,competenceIds:['cmp_rai']},
                 {id:'m2',label:'Q2',exerciceId:'x1',max:4,competenceIds:['cmp_rai']}],
      notes:{ s1:{ values:{ m1:3.1 } } } }`);
  const trois = () => ['_evalStudentLevelForComp', '_evalCompetenceLevel', '_evalStudentCompetenceLevel']
    .map(fn => Math.round(ev(`${fn}(S.evaluations.evc, 's1', 'cmp_rai')`)));
  // 3,1 / 4 = 78 % — « au milieu entre les points par niveau » (5, 8, 15, 20) : seuil du 4 à 87,5 %
  ev(`S.evalPrefs.thresholdMode = 'midpoint'`);
  assert.deepEqual(trois(), [3, 3, 3], 'écran, bilan et export : le même niveau (les seuils fixes donnaient 4 à l\'écran)');
  // « Par pourcentage du barème » : le réglage est suivi
  ev(`S.evalPrefs.thresholdMode = 'percent'; S.evalPrefs.thresholdPercents = [40, 60, 70]`);
  assert.deepEqual(trois(), [4, 4, 4]);
  ev(`S.evalPrefs.thresholdPercents = [40, 60, 85]`);
  assert.deepEqual(trois(), [3, 3, 3]);
  // Deux questions : moyenne des niveaux de question (4/4 → 4, 1,2/4 = 30 % → 1 : 2,5 → 3),
  // et non le niveau du total des points (5,2/8 = 65 % → 3 ici aussi, mais par accident).
  ev(`S.evaluations.evc.notes.s1.values = { m1: 4, m2: 1.2 }`);
  assert.deepEqual(trois(), [3, 3, 3]);
  // Question retirée à l'élève (aménagement) : elle ne compte pas — le total des points la comptait
  ev(`S.evaluations.evc.notes.s1.values = { m1: 4, m2: 0 }; S.evaluations.evc.notes.s1.excluded = ['m2']`);
  assert.deepEqual(trois(), [4, 4, 4], 'les seuils fixes sur le total donnaient 3 (4 / 8 = 50 %)');
  // Cinq niveaux : le cinquième est atteignable à l'écran (l'ancienne règle plafonnait à 4)
  ev(`delete S.evaluations.evc.notes.s1.excluded; S.evaluations.evc.notes.s1.values = { m1: 4, m2: 4 };
      S.evalPrefs.nbLevels = 5; S.evalPrefs.thresholdPercents = [20, 40, 60, 80]; S.evalPrefs.maitrisePoints = [4, 8, 12, 16, 20];
      S.evalPrefs.maitriseColors = ['#dc2626', '#f59e0b', '#eab308', '#16a34a', '#2563eb']`);
  assert.deepEqual(trois(), [5, 5, 5]);
  // Rien de saisi, ou seulement des absences : pas de niveau
  ev(`S.evaluations.evc.notes.s1.values = { m1: 'A' }`);
  assert.equal(ev(`_evalStudentLevelForComp(S.evaluations.evc, 's1', 'cmp_rai')`), null);
});

test('Copie annulée : types A, B, C et D, par les quatre fonctions de niveau', () => {
  seedTypeD();
  ev(`S.evaluations.evb = { id:'evb', type:'B', nomCourt:'B1', periode:'S1', classIds:['c1'], noteMax:20, coef:1,
      passations:[{ id:'p1', code:'TP1', date:'2026-01-10', competenceIds:['cmp_rai'], niveaux:{ s1:{ cmp_rai:4 } } }],
      notes:{ s1:{} } };
     S.evaluations.evc = { id:'evc', type:'C', nomCourt:'C1', periode:'S1', classIds:['c1'], noteMax:20, coef:1,
      exercices:[{id:'x1',label:'Ex1'}], miniNotes:[{id:'m1',label:'Q1',exerciceId:'x1',max:10,competenceIds:['cmp_rai']}],
      notes:{ s1:{ values:{m1:10} } } };
     S.evaluations.eva = { id:'eva', type:'A', nomCourt:'A1', periode:'S1', classIds:['c1'], noteMax:20, coef:1,
      miniNotes:[{id:'m1',label:'Q1',max:10,competenceIds:['cmp_rai']}], notes:{ s1:{ values:{m1:10} } } };`);
  const FNS = ['_evalCompetenceLevel', '_evalStudentCompetenceLevel', '_evalStudentLevelForComp', '_evalCompLevelRaw'];
  const lire = id => FNS.map(fn => ev(`${fn}(S.evaluations.${id}, 's1', 'cmp_rai')`));
  const avant = {};
  for (const id of ['eva', 'evb', 'evc', 'evd']) avant[id] = lire(id);
  // _evalStudentLevelForComp ne rend rien pour le type A (colonne absente du tableur A)
  assert.deepEqual(avant.eva, [4, 4, null, 4]);
  assert.deepEqual(avant.evb, [4, 4, 4, 4]);
  assert.deepEqual(avant.evc, [4, 4, 4, 4]);
  assert.ok(avant.evd.every(v => v > 1), 'type D : le cas part d\'un niveau > 1');
  for (const id of ['eva', 'evb', 'evc', 'evd']) {
    ev(`S.evaluations.${id}.notes.s1.adjust = [{ id:'a1', op:'set', v:0, label:'Triche', voidComps:true }]`);
    assert.deepEqual(lire(id), id === 'eva' ? [1, 1, null, 1] : [1, 1, 1, 1], 'type ' + id.slice(2).toUpperCase());
    // Un ajustement sans le drapeau ne touche pas aux compétences
    ev(`S.evaluations.${id}.notes.s1.adjust = [{ id:'a1', op:'add', v:-99, label:'Retard' }]`);
    assert.deepEqual(lire(id), avant[id]);
  }
});

test('Moyenne de période : la moyenne et les facultatives comptées sortent du même calcul', () => {
  seedTypeD();
  const mk = (id, v, fac) => `S.evaluations.${id} = { id:'${id}', type:'A', nomCourt:'${id}', periode:'S1', classIds:['c1'],
      noteMax:20, coef:1, __note:${v}, ${fac ? `facultative:{ active:true, mode:'${fac}' },` : ''}
      miniNotes:[{id:'m1',label:'Q1',max:20}], notes:{ s1:{ values:{m1:${v}} } } };`;   // __note : un test plus haut remplace _evalNoteSur20Rounded pour toute la suite
  ev(`S.evaluations = {}; ${mk('o1', 10)} ${mk('f1', 16, 'improveOnly')} ${mk('f2', 6, 'improveOnly')} ${mk('f3', 14, 'over10')} ${mk('f4', 8, 'over10')} ${mk('f5', 12, 'bonus')}`);
  const r = JSON.parse(ev(`(() => { const r = _studentPeriodMean('c1', 's1', 'S1', 'all0'); const m = _computeStudentMeanForPeriod('c1', 's1', 'S1', null);
      const c = _computeStudentFacultativeCounted('c1', 's1', 'S1', null); const k = _studentPeriodMean('c1', 's1', 'S1', null);
      return JSON.stringify({ m, c: [...c].sort(), km: k.mean, kc: [...k.counted].sort() }); })()`));
  // 10 (oblig.) + 14 (over10) → 24/2, bonus +2 → 26/2 = 13 ; f1 = 16 l'améliore → 42/3 = 14 ; f2 = 6 et f4 = 8 écartées
  assert.equal(r.m, 14);
  assert.deepEqual(r.c, ['f1', 'f3', 'f5']);
  assert.equal(r.km, r.m);
  assert.deepEqual(r.kc, r.c);
});

test('Bilan des compétences : le détail d\'une question de type C ignore le « −1 pt » d\'un commentaire', () => {
  seedTypeD();
  // Le bonus / malus lu dans le texte d'un commentaire ne vaut que pour le type A. Le niveau
  // de l'évaluation le respectait ; le détail de l'infobulle du bilan, lui, l'appliquait aussi
  // au type C (9/10 annoncé « niveau 3 » alors que le calcul retenait 4). Même source désormais.
  ev(`S.evaluations = { evc: { id:'evc', type:'C', nomCourt:'C1', periode:'S1', classIds:['c1'], noteMax:20, coef:1,
      exercices:[{id:'x1',label:'Ex1'}], miniNotes:[{id:'m1',label:'Q1',exerciceId:'x1',max:10,competenceIds:['cmp_rai']}],
      notes:{ s1:{ values:{m1:9}, comments:{ m1:['présentation, -1 pt'] } } } } };`);
  const lire = () => JSON.parse(ev(`JSON.stringify((() => { const a = _aggregateStudentCompetence('c1', 's1', 'cmp_rai', 'S1', 'all');
      return { detail: a.entries.map(e => e.niveau), bilan: a.levelMean, eval: _evalCompetenceLevel(S.evaluations.evc, 's1', 'cmp_rai') }; })())`));
  assert.deepEqual(lire(), { detail: [4], bilan: 4, eval: 4 });
  // En type A le malus compte, partout
  ev(`S.evaluations.evc.type = 'A'; delete S.evaluations.evc.exercices;`);
  assert.deepEqual(lire(), { detail: [3], bilan: 3, eval: 3 });
});

test('Copie annulée : sans le drapeau, les niveaux ne bougent pas', () => {
  seedTypeD();
  const nivAvant = ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')");
  // Un malus de retard qui met la note à 0 ne doit PAS effacer les acquis
  ev(`S.evaluations.evd.notes.s1.adjust = [{ id:'a1', op:'add', v:-99, label:'Retard' }]`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), 0);
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')"), nivAvant);
});

test('Copie annulée : une compétence non évaluée reste absente', () => {
  seedTypeD();
  ev(`S.evaluations.evd.notes.s1.adjust = [{ id:'a1', op:'set', v:0, label:'Triche', voidComps:true }]`);
  // cmp_zzz n'est évaluée par aucune question : rien à sanctionner
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_zzz')"), null);
});

test('Copie annulée : le drapeau survit à la migration', () => {
  seedTypeD();
  ev(`S.evaluations.evd.notes.s1.adjust = [{ op:'set', v:0, label:'Triche', voidComps:true }]`);
  ev(`migrateEvalDefaults()`);
  assert.equal(ev("S.evaluations.evd.notes.s1.adjust[0].voidComps"), true);
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')"), 1);
});

// ─── Audit Type D (2026-08-02) : surfaces annexes branchées sur le D ────────────

test('Type D : _studentNoteAbsenceReason distingue A / NN / none', () => {
  seedTypeD();
  // Tout-A → 'A' (avant le correctif : branche A/C lisait `values` → 'none' → « — »)
  ev(`S.evaluations.evd.notes.s1 = { levels: { q1:{cmp_rai:'A'}, q2:{cmp_rai:'A',cmp_com:'A'}, q3:{cmp_com:'A'} } }`);
  assert.equal(ev("_studentNoteAbsenceReason(S.evaluations.evd, 's1')"), 'A');
  assert.equal(ev("_studentNoteDisplay(S.evaluations.evd, 's1').kind"), 'A');
  // Tout-NN → 'NN'
  ev(`S.evaluations.evd.notes.s1 = { levels: { q1:{cmp_rai:'NN'}, q2:{cmp_rai:'NN',cmp_com:'NN'}, q3:{cmp_com:'NN'} } }`);
  assert.equal(ev("_studentNoteAbsenceReason(S.evaluations.evd, 's1')"), 'NN');
  // Une saisie numérique → null (note calculable)
  ev(`S.evaluations.evd.notes.s1 = { levels: { q1:{cmp_rai:3} } }`);
  assert.equal(ev("_studentNoteAbsenceReason(S.evaluations.evd, 's1')"), null);
  // Aucune saisie → 'none'
  ev(`S.evaluations.evd.notes.s1 = { levels: {} }`);
  assert.equal(ev("_studentNoteAbsenceReason(S.evaluations.evd, 's1')"), 'none');
});

test('Type D : export ENT — compétences listées et niveaux délégués', () => {
  seedTypeD();
  // _evalCompetencesEvaluated (jumeau export) doit voir les compétences du D…
  const codes = ev("_evalCompetencesEvaluated(S.evaluations.evd).map(c => c.code).sort().join(',')");
  assert.equal(codes, 'COM,RAI');
  // …et rester ALIGNÉ sur _evalListEvaluatedCompetences (les deux avaient divergé)
  const codes2 = ev("_evalListEvaluatedCompetences(S.evaluations.evd, 'code').map(c => c.code).sort().join(',')");
  assert.equal(codes, codes2);
  // Niveau par élève : délégué à _typeDCompLevel (avant : lecture de `values` → null)
  assert.equal(ev("_evalStudentCompetenceLevel(S.evaluations.evd, 's1', 'cmp_rai')"),
               ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')"));
});

test('Type D : barème décroissant borné par le max réel de la table', () => {
  seedTypeD();
  // Barème pathologique [0,3,2,1] : niveau 2 rapporte 3 pts. Avant le correctif,
  // ptsMax = dernière case (1) → note 60/20. Désormais max réel (3) → note ≤ noteMax.
  ev(`S.evaluations.evd.pointsParNiveau = [0, 3, 2, 1]`);
  ev(`S.evaluations.evd.notes.s1 = { levels: { q1: { cmp_rai: 2 } } }`);
  const note = ev("_computeStudentEvalNote(S.evaluations.evd, 's1')");
  assert.ok(note <= 20, `note ${note} doit rester ≤ noteMax`);
  assert.equal(note, 20); // 3 pts / max 3 → 20
});

test('Type D : l\'auto-remplissage des absents passe par le wrapper per-classe', () => {
  seedTypeD();
  ev(`S.attendance = { c1: { r1: { id:'r1', date:'2026-05-01', slotId:'M1', groupe:0,
      absents:['s1'], retards:{}, eleves:{} } } }`);
  ev(`S.evaluations.evd.dates = { c1: '2026-05-01' }; S.evaluations.evd.slotIds = { c1: 'M1' };`);
  ev(`S.evaluations.evd.notes = {}`);
  // Avant : le wrapper ne traitait que A/C et B → 0 rempli pour une éval D.
  const filled = ev("_evalAutoFillAbsentsForEvalClass(S.evaluations.evd, 'c1')");
  assert.equal(filled, 4); // 4 couples (question × compétence)
  assert.equal(ev("S.evaluations.evd.notes.s1.levels.q1.cmp_rai"), 'A');
  assert.equal(ev("S.evaluations.evd.notes.s1.levels.q2.cmp_com"), 'A');
});

test('Type D : un niveau stocké au-delà de nbLevels reste neutre à l\'affichage', () => {
  seedTypeD();
  // Niveau 5 hérité d'un réglage à 6 niveaux réduit à 4 : exclu du calcul, donc
  // la cellule ne doit PAS porter la couleur du niveau max (fausse impression de comptage).
  assert.equal(ev("_typeDCellBg(5, 4)"), '');
  // Sans le paramètre nb (pastilles alimentées par _typeDCompLevel ≤ nb) : comportement inchangé
  assert.notEqual(ev("_typeDCellBg(4, 4)"), '');
  assert.notEqual(ev("_typeDCellBg(4)"), '');
});

test('Type D : un commentaire de cellule ne touche pas la note', () => {
  seedTypeD();
  const avant = ev("_computeStudentEvalNote(S.evaluations.evd, 's1')");
  // Le motif « -1 pt » n'ajuste la note qu'en Type A : sur un D il reste du texte.
  ev(`S.evaluations.evd.notes.s1.comments = { 'q1|cmp_rai': ['-1 pt bavardage'] }`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evd, 's1')"), avant);
  assert.equal(ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')"),
               ev("_typeDCompLevel(S.evaluations.evd, 's1', 'cmp_rai')"));
});

test('Type D : les commentaires de cellule meurent avec leur question', () => {
  seedTypeD();
  assert.equal(ev("_cellComKey('q2','cmp_com')"), 'q2|cmp_com');
  ev(`S.evaluations.evd.notes.s1.comments = {
        'q1|cmp_rai': ['pas de justification'],
        'q2|cmp_rai': ['ok'],
        'q2|cmp_com': ['rédaction confuse'],
        'q3': ['clé simple, façon A/C'] }`);
  // Supprimer q2 doit emporter SES DEUX clés composites, et rien d'autre
  ev(`_evalDropCommentsForMn(S.evaluations.evd.notes.s1, 'q2')`);
  assert.equal(ev("Object.keys(S.evaluations.evd.notes.s1.comments).sort().join(',')"),
               'q1|cmp_rai,q3');
  // La clé simple (Type A/C) reste gérée par le même helper
  ev(`_evalDropCommentsForMn(S.evaluations.evd.notes.s1, 'q3')`);
  assert.equal(ev("Object.keys(S.evaluations.evd.notes.s1.comments).join(',')"), 'q1|cmp_rai');
  // La migration ré-emballe une string en tableau, clé composite comprise
  ev(`S.evaluations.evd.notes.s1.comments['q1|cmp_com'] = 'écrit en string (legacy)'`);
  ev(`migrateEvalDefaults()`);
  // Comparaison par JSON : l'objet vient du contexte `vm`, donc son Array.prototype n'est
  // pas celui du test — deepStrictEqual échouerait sur le prototype, pas sur le contenu.
  assert.equal(ev("JSON.stringify(S.evaluations.evd.notes.s1.comments['q1|cmp_com'])"),
               '["écrit en string (legacy)"]');
});

test('Type B : commentaire de cellule — sans effet sur la note, et lié à sa passation', () => {
  seedTypeD();  // fournit evalPrefs + compétences + la classe c1 et l'élève s1
  ev(`S.evaluations.evb = { id:'evb', type:'B', nomCourt:'B1', classIds:['c1'], classId:'c1',
      periode:'S1', coef:1, noteMax:20, countsForMean:true, weighting:'equal',
      passations:[
        { id:'p1', code:'P1', date:'2026-01-10', competenceIds:['cmp_rai','cmp_com'],
          niveaux:{ s1:{ cmp_rai:3, cmp_com:2 } } },
        { id:'p2', code:'P2', date:'2026-02-10', competenceIds:['cmp_rai'],
          niveaux:{ s1:{ cmp_rai:4 } } } ] }`);
  const avant = ev("_computeStudentEvalNote(S.evaluations.evb, 's1')");
  assert.ok(avant > 0, 'le socle du test doit produire une note');
  // Même mécanique de clé qu'en Type D : (porteur × compétence)
  assert.equal(ev("_cellComKey('p1','cmp_rai')"), 'p1|cmp_rai');
  // Le motif « -1 pt » ne vaut que pour le Type A : ici il reste du texte
  ev(`S.evaluations.evb.notes = { s1: { comments: {
        'p1|cmp_rai': ['-1 pt : hors sujet'], 'p2|cmp_rai': ['bien mieux'] } } }`);
  assert.equal(ev("_computeStudentEvalNote(S.evaluations.evb, 's1')"), avant);
  // ...et il ne crée pas de fausse « donnée » pour la détection d'éval orpheline
  ev(`S.evaluations.evb.passations.forEach(p => { p.niveaux = {}; })`);
  assert.equal(ev("_studentHasAnyDataInEval(S.evaluations.evb, 's1')"), false);
  // Supprimer une passation emporte SES commentaires, pas ceux des autres
  ev(`_evalDropCommentsForMn(S.evaluations.evb.notes.s1, 'p1')`);
  assert.equal(ev("Object.keys(S.evaluations.evb.notes.s1.comments).join(',')"), 'p2|cmp_rai');
});

test('Motifs d\'ajustement : amorçage, scrub, et liste vide respectée', () => {
  seedTypeD();
  // Clé absente → amorçage sur les défauts, chaque motif recevant un id
  ev(`delete S.evalPrefs.adjustPresets; migrateEvalDefaults();`);
  assert.equal(ev("S.evalPrefs.adjustPresets.length"), ev("ADJUST_PRESETS_DEFAULT.length"));
  assert.ok(ev("S.evalPrefs.adjustPresets.every(p => !!p.id)"), 'chaque motif doit recevoir un id');
  // ⚠️ Liste VIDE = choix de l'utilisateur (il les a tous supprimés) : ne PAS ré-amorcer,
  // sinon ses suppressions reviendraient à chaque chargement.
  ev(`S.evalPrefs.adjustPresets = []; migrateEvalDefaults();`);
  assert.equal(ev("S.evalPrefs.adjustPresets.length"), 0);
  assert.equal(ev("_adjustPresets().length"), 0);
  // Scrub : opération inconnue ou valeur non finie écartées, voidComps préservé
  ev(`S.evalPrefs.adjustPresets = [
        { op:'mul', v:0.5, label:'Triche' },
        { op:'nawak', v:2, label:'X' },
        { op:'add', v:'abc', label:'Y' },
        { op:'set', v:0, label:'Annulée', voidComps:true } ];
      migrateEvalDefaults();`);
  assert.equal(ev("S.evalPrefs.adjustPresets.length"), 2);
  assert.equal(ev("S.evalPrefs.adjustPresets[1].voidComps"), true);
  // Le repli ne joue que si la clé n'est pas un tableau (fichier chargé hors migration)
  ev(`S.evalPrefs.adjustPresets = 'nawak'`);
  assert.equal(ev("_adjustPresets().length"), ev("ADJUST_PRESETS_DEFAULT.length"));
});

test('Bibliothèque : amorçage unique du pack, et suppressions respectées', () => {
  seedTypeD();
  // Bibliothèque vide et jamais amorcée → le pack est posé
  ev(`S.evalCommentLibrary = { positive: [], negative: [] };
      delete S.evalPrefs.commentLibSeeded; delete S.evalPrefs.commentLibRev;
      migrateEvalDefaults();`);
  assert.equal(ev("S.evalCommentLibrary.positive.length"), ev("COMMENT_LIB_DEFAULT.positive.length"));
  assert.equal(ev("S.evalCommentLibrary.negative.length"), ev("COMMENT_LIB_DEFAULT.negative.length"));
  assert.equal(ev("S.evalPrefs.commentLibRev"), ev("COMMENT_LIB_REV"));
  // ⚠️ L'enseignant vide tout : la révision enregistrée doit empêcher le pack de revenir
  ev(`S.evalCommentLibrary = { positive: [], negative: [] }; migrateEvalDefaults();`);
  assert.equal(ev("S.evalCommentLibrary.positive.length"), 0);
  assert.equal(ev("S.evalCommentLibrary.negative.length"), 0);
  // Une bibliothèque déjà garnie n'est jamais écrasée
  ev(`S.evalCommentLibrary = { positive: ['à moi'], negative: [] };
      delete S.evalPrefs.commentLibSeeded; delete S.evalPrefs.commentLibRev;
      migrateEvalDefaults();`);
  assert.equal(ev("S.evalCommentLibrary.positive.join(',')"), 'à moi');
});

test('Bibliothèque : une révision du pack retire les sortants sans ressusciter les suppressions', () => {
  seedTypeD();
  // Bibliothèque de rév. 1 : le pack d'alors + un commentaire personnel, et une suppression
  // délibérée de l'enseignant (« Gants non mis », qui EST au pack courant).
  ev(`S.evalCommentLibrary = {
        positive: ['Manipulation soignée et sécurisée', 'Bonne coopération dans le groupe', 'À moi'],
        negative: ['Cheveux non attachés', 'N\\'a pas suivi le protocole'] };
      S.evalPrefs.commentLibSeeded = true; delete S.evalPrefs.commentLibRev;
      migrateEvalDefaults();`);
  const pos = ev("S.evalCommentLibrary.positive");
  const neg = ev("S.evalCommentLibrary.negative");
  // Les sortants du pack disparaissent…
  assert.ok(!pos.includes('Manipulation soignée et sécurisée'), 'un sortant doit être retiré');
  assert.ok(!neg.includes("N'a pas suivi le protocole"), 'un sortant doit être retiré');
  // …le commentaire personnel et les entrants du pack restent
  assert.ok(pos.includes('À moi'), 'le texte de l\'enseignant ne doit jamais être touché');
  assert.ok(pos.includes('A aidé au rangement'), 'l\'entrant de la révision doit être ajouté');
  // ⚠️ ET une suppression délibérée ne revient PAS (on ne re-pousse pas tout le pack)
  assert.ok(!neg.includes('Gants non mis'), 'une suppression de l\'enseignant doit être respectée');
  assert.equal(ev("S.evalPrefs.commentLibRev"), ev("COMMENT_LIB_REV"));
  // Rejouer la migration ne change plus rien (le mouvement est à sens unique)
  ev(`migrateEvalDefaults()`);
  assert.equal(ev("S.evalCommentLibrary.positive.join('|')"), pos.join('|'));
});

test('Bibliothèque : aucun commentaire type ne porte de motif de points', () => {
  seedTypeD();
  // Un motif « [+-]N pt » serait masqué sur les Types B/C/D (il n'y ajuste rien) : les
  // commentaires livrés doivent rester proposables partout.
  const avecPoints = ev(`[...COMMENT_LIB_DEFAULT.positive, ...COMMENT_LIB_DEFAULT.negative]
      .filter(c => _parseCommentsAdjustment([c]).hasAdj)`);
  assert.equal(avecPoints.length, 0, 'aucun commentaire type ne doit ajuster de points');
});

test('Bibliothèque : déplacement à une position quelconque (chemin du glisser)', () => {
  seedTypeD();
  ev(`S.evalCommentLibrary = { positive: ['a', 'b', 'c', 'd', 'e'], negative: [] };`);
  // Le glisser saute des positions : remonter la dernière tout en haut, puis redescendre
  ev(`_comLibMoveTo('positive', 4, 0)`);
  assert.equal(ev("S.evalCommentLibrary.positive.join('')"), 'eabcd');
  ev(`_comLibMoveTo('positive', 0, 3)`);
  assert.equal(ev("S.evalCommentLibrary.positive.join('')"), 'abced');
  // Un glisser relâché sur place (to === from) ou hors bornes ne doit RIEN changer —
  // il re-rend seulement, pour remettre le DOM en accord avec le modèle.
  const avant = ev("S.evalCommentLibrary.positive.join('')");
  ev(`_comLibMoveTo('positive', 2, 2); _comLibMoveTo('positive', 1, -1); _comLibMoveTo('positive', 1, 9)`);
  assert.equal(ev("S.evalCommentLibrary.positive.join('')"), avant);
  // Aucune de ces trois passes ne doit avoir empilé d'undo
  const n = ev("undoStack.length");
  ev(`_comLibMoveTo('positive', 0, 0)`);
  assert.equal(ev("undoStack.length"), n, 'un déplacement nul ne doit pas polluer la pile d\'undo');
});

test('Fin d\'année : les données de l\'année partent, les réglages restent', () => {
  seedTypeD();
  // État maximal : une section de chaque camp est remplie, pour qu'un oubli se voie.
  ev(`S.snapshots = { sn1: { id: 'sn1', type: 'positions', classId: 'c1' } };
      S.attendance = { c1: { a1: { id: 'a1', date: '2026-01-12', absents: [] } } };
      S.movedHighlights = { c1: { s1: { keys: ['0,0'] } } };
      S.bulletinRemarques = { c1: { disc_main: { e1: { S1: 'texte' } } } };
      S.bulletinClassRemarques = { c1: { disc_main: { S1: 'texte' } } };
      S.bulletinWorkedItems = { c1: { disc_main: { S1: ['item'] } } };
      S.conseilClasse = { c1: { disc_main: { e1: { S1: { cm_fel: true } } } } };
      S.seatingSnapshots = { h1: { '0,0': 'e1' } };
      S.tags = { t1: { id: 't1', abbr: 'DF', name: 'Devoirs faits', color: '#123456' } };
      S.userLinks = [{ label: 'ENT', url: 'https://ent.example', icon: '🔗' }];
      S.salles = { sa1: { nom: 'Salle 102', rows: 4, cols: 5, positions_vides: [] } };
      S.disciplines = { disc_main: { id: 'disc_main', nom: 'Physique-chimie', isPrimary: true } };
      S.conseilMentions = { cm_fel: { id: 'cm_fel', nom: 'Félicitations', abbr: 'F', color: '#2563eb', ord: 0 } };
      S.evalPrefs.adjustPresets = [{ id: 'p1', op: 'add', v: -2, label: 'Rendu en retard' }];
      S.evalCommentLibrary = { positive: ['A aidé au rangement'], negative: ['Blouse non fermée'] };
      S.memoProgress = { e1: { b: 3, ok: 4, ko: 1, t: '2026-10-01' } };
      S.reunions = { r1: { id: 'r1', date: '2026-11-03', first: '16:35', last: '19:30', step: 5, classIds: ['c1'], slots: { '16:35': { sid: 'e1' } } } };
      globalThis.__undoSpy = 0; pushUndo = function () { globalThis.__undoSpy++; };
      _doResetEndOfYear(false);`);
  // — Camp « données de l'année » : tout doit être vide —
  for (const k of ['classes', 'eleves', 'evaluations', 'snapshots', 'attendance', 'seatingSnapshots',
                   'movedHighlights', 'bulletinRemarques', 'bulletinIA', 'bulletinClassRemarques',
                   'bulletinWorkedItems', 'conseilClasse', 'memoProgress', 'reunions']) {
    assert.equal(ev(`Object.keys(S.${k} || {}).length`), 0, `S.${k} doit être vidé en fin d'année`);
  }
  assert.equal(ev('S.cur'), null);
  // — Camp « réglages et personnalisation » : tout doit survivre —
  assert.ok(ev('Object.keys(S.salles).length') > 0, 'les salles doivent survivre');
  assert.ok(ev('Object.keys(S.competences).length') > 0, 'le référentiel doit survivre');
  assert.ok(ev('Object.keys(S.disciplines).length') > 0, 'les disciplines doivent survivre');
  assert.ok(ev('Object.keys(S.conseilMentions).length') > 0, 'les mentions de conseil doivent survivre');
  assert.ok(ev('S.evalPrefs.adjustPresets.length') > 0, 'les motifs d\'ajustement doivent survivre');
  assert.ok(ev('S.evalCommentLibrary.negative.length') > 0, 'les commentaires types doivent survivre');
  assert.equal(ev('Object.keys(S.tags).length'), 1, 'le catalogue de tags doit survivre');
  assert.equal(ev('S.userLinks.length'), 1, 'les liens perso doivent survivre');
  // Annulable : pushUndo est appelé AVANT la purge (la pile réelle est neutralisée pour
  // toute la suite, on espionne donc l'appel plutôt que son effet).
  assert.equal(ev('globalThis.__undoSpy'), 1, 'la réinitialisation doit être annulable');
  ev('pushUndo = function () {};');
});

test('Motifs d\'ajustement : réordonnancement, et la constante par défaut reste intacte', () => {
  seedTypeD();
  ev(`S.evalPrefs.adjustPresets = [
        { id: 'p1', op: 'add', v: -2, label: 'un' },
        { id: 'p2', op: 'add', v: -1, label: 'deux' },
        { id: 'p3', op: 'add', v: 1,  label: 'trois' }];`);
  ev(`_adjLibMoveTo(2, 1)`);
  assert.equal(ev("S.evalPrefs.adjustPresets.map(p => p.id).join('')"), 'p1p3p2');
  // ⚠️ Sans liste dans S, _adjustPresets() renvoie la CONSTANTE partagée : la déplacer
  // corromprait les défauts pour toute la session (et le bouton « ↺ défauts »).
  const avant = ev("ADJUST_PRESETS_DEFAULT.map(p => p.label).join('|')");
  ev(`delete S.evalPrefs.adjustPresets; _adjLibMoveTo(0, 1);`);
  assert.equal(ev("ADJUST_PRESETS_DEFAULT.map(p => p.label).join('|')"), avant,
    'ADJUST_PRESETS_DEFAULT ne doit jamais être muté');
});

// ─────────────────────────────────────────────────────────────────────────────
// QCMCam v2 — dictionnaire ArUco 157 et bornes de numérotation
// ─────────────────────────────────────────────────────────────────────────────
test('ArUco : dictionnaire QCMCAM_4X4_157h3 complet, 16 bits, sans doublon', () => {
  assert.equal(ev('ARUCO_MAX'), 157);
  assert.equal(ev('_ARUCO_CODES.length'), 157);
  assert.equal(ev('_ARUCO_CODES.every(c => Number.isInteger(c) && c >= 0 && c < 65536)'), true);
  assert.equal(ev('new Set(_ARUCO_CODES).size'), 157, 'codes en double = deux places au même marqueur');
  // Ancrages sur la source (src/lib/js/aruco.js de QCMcam 2) : 1er, 2e et dernier.
  assert.equal(ev('_ARUCO_CODES[0]'), 47103);
  assert.equal(ev('_ARUCO_CODES[1]'), 18431);
  assert.equal(ev('_ARUCO_CODES[156]'), 18995);
});

test('_qcmNumbering : bornes des 3 stratégies, recalées sur ARUCO_MAX = 157', () => {
  const mk = (rows, cols) => {
    setState({
      classes: { c1: { id: 'c1', activeRoom: 'r1' } }, eleves: {},
      salles: { r1: { nom: 'S', rows, cols, positions_vides: [] } },
    });
    return get('(()=>{const q=_qcmNumbering(S.classes.c1,"r1");return {s:q.strategy,max:q.max,of:q.overflowCount};})()');
  };
  // Cas 1 (pas 10) — la borne rows passe de 12 à 15 : max 14×10+10 = 150 ≤ 157
  assert.deepEqual(mk(15, 10), { s: 'lisible-10', max: 150, of: 0 });
  // Cas 2 (pas 20) — la borne rows passe de 6 à 8 : max 7×20+15 = 155 ≤ 157
  assert.deepEqual(mk(8, 15), { s: 'lisible-20', max: 155, of: 0 });
  // Au-delà → séquentiel, tronqué à ARUCO_MAX
  const seq = mk(16, 15);
  assert.equal(seq.s, 'sequential');
  assert.equal(seq.max, 157);
  assert.equal(seq.of, 16 * 15 - 157);
});

// ─────────────────────────────────────────────────────────────────────────────
// QCMCam — import des résultats (formats v1 TSV et v2 CSV « ; »)
// ─────────────────────────────────────────────────────────────────────────────
const V2_CSV = [
  'Session 10;;;;;;;',
  'Date;30/08/2026 16:39:58;;;;;;',
  'Groupe;6A-Sc1;;;;;;',
  'QCM;5e - a1 - chgt etats;;;;;;',
  'Participant;Q1;Q2;Q3;Q4;Q5;Q6;Scores',
  'Bonnes réponses;D;C;C;A;B;C;--',
  'Ambre;-;-;-;-;C;B;0/6',
  'Chloé;-;B;-;B;B;-;1/6',
  'Manon;-;-;-;-;-;-;0/6',
].join('\n');

test('QCMCam v2 : bloc d\'en-tête (date, heure, groupe) lu dans le fichier', () => {
  const m = get(`_qcmcamExtractMeta(_qcmcamParseCsv(${JSON.stringify(V2_CSV)}))`);
  assert.equal(m.date, '2026-08-30');
  assert.equal(m.time, '16:39');
  assert.equal(m.groupe, '6A-Sc1');
});

test('QCMCam v2 : lignes élèves, « - » = pas de réponse, absent, barème = dénominateur', () => {
  const r = get(`_qcmcamExtractRows(_qcmcamParseCsv(${JSON.stringify(V2_CSV)}))`);
  // La ligne « Bonnes réponses » ne doit pas devenir un élève
  assert.deepEqual(r.rows.map(x => x.nom), ['Ambre', 'Chloé', 'Manon']);
  assert.equal(r.rows[0].score, 0);
  assert.equal(r.rows[1].score, 1);
  // Manon n'a répondu à rien → absente (et pas 0, qui vaut « a répondu faux »)
  assert.equal(r.rows[2].score, 'A');
  // ⚠️ Le dénominateur prime sur le max de réponses par élève : personne n'a répondu
  // à Q1, le max de réponses vaut 3 — le QCM comptait pourtant bien 6 questions.
  assert.equal(r.maxPoints, 6);
});

test('QCMCam v1 : le format TSV historique reste lu à l\'identique', () => {
  const v1 = [
    'id\tNom\tQ1\tQ2\tQ3\tScore',
    '\tBonne réponse\tA\tB\tC\t',
    '1\tLéa\tA\tB\t\t2',
    '2\tHugo\t\t\t\t0',
  ].join('\n');
  const r = get(`_qcmcamExtractRows(_qcmcamParseCsv(${JSON.stringify(v1)}))`);
  assert.deepEqual(r.rows.map(x => x.nom), ['Léa', 'Hugo']);
  assert.equal(r.rows[0].score, 2);
  assert.equal(r.rows[1].score, 'A', 'aucune réponse → absent');
  assert.equal(r.maxPoints, 2, 'pas de dénominateur en v1 → max de réponses par élève');
});

test('QCMCam : l\'en-tête d\'export est celui qu\'auto-détecte l\'assistant de QCMcam 2', () => {
  // normalizeHeader() de QCMcam 2 : minuscules + accents retirés, comparé à
  // { prenom, nom, groupe, marqueur }. Le nom affiché part en « Prénom » (colonne
  // unique), et surtout PAS en « Nom ».
  const cols = ev('QCM_EXPORT_HEADER').split('\t');
  const norm = c => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  assert.deepEqual(cols.map(norm), ['marqueur', 'prenom', 'groupe']);
});

test('Marqueurs ArUco : deux places voisines d\'une rangée n\'ont jamais la même orientation', () => {
  // Salle avec une allée centrale (colonnes 4 et 5 vides) et une place manquante,
  // pour vérifier que le voisinage est bien calculé sur les places RÉELLES.
  const vides = ['0,4', '1,4', '2,4', '3,4', '0,5', '1,5', '2,5', '3,5', '2,7'];
  setState({
    classes: { c1: { id: 'c1', activeRoom: 'r1' } }, eleves: {},
    salles: { r1: { nom: 'S', rows: 4, cols: 10, positions_vides: vides } },
  });
  const res = get(`(()=>{
    const q = _qcmNumbering(S.classes.c1, 'r1');
    const rot = _arucoRotationsForRoom('r1', q.numToKey);
    // Reconstruit les rangées : num -> 'r,c'
    const byRow = {};
    for (const [num, key] of q.numToKey) {
      const [r, c] = key.split(',').map(Number);
      (byRow[r] = byRow[r] || []).push({ c, rot: rot.get(num) });
    }
    const collisions = [], deltaRuns = [];
    let count = 0;
    for (const r in byRow) {
      const seats = byRow[r].sort((a, b) => a.c - b.c);
      let last = null;
      for (let i = 1; i < seats.length; i++) {
        count++;
        if (seats[i].rot === seats[i-1].rot) collisions.push(r + ':' + seats[i].c);
        const d = ((seats[i].rot - seats[i-1].rot) + 4) % 4;
        if (last !== null && d === last) deltaRuns.push(r + ':' + seats[i].c);
        last = d;
      }
    }
    return { collisions, deltaRuns, count, size: rot.size,
             values: [...new Set([...rot.values()])].sort() };
  })()`);
  assert.equal(res.size, 4 * 10 - vides.length, 'une orientation par place utile');
  assert.ok(res.count > 20, 'assez de paires voisines testées');
  assert.deepEqual(res.collisions, [], 'deux voisins de rangée partagent une orientation');
  assert.deepEqual(res.deltaRuns, [], 'deux écarts consécutifs identiques (série de 180°…)');
  // Les 4 orientations doivent réellement être utilisées (sinon ce n'est plus du hasard)
  assert.deepEqual(res.values, [0, 1, 2, 3]);
});

test('Marqueurs ArUco : orientations déterministes (une carte perdue se réimprime à l\'identique)', () => {
  setState({
    classes: { c1: { id: 'c1', activeRoom: 'r1' } }, eleves: {},
    salles: { r1: { nom: 'S', rows: 3, cols: 6, positions_vides: [] } },
  });
  const snap = () => get(`(()=>{
    const q = _qcmNumbering(S.classes.c1, 'r1');
    return [..._arucoRotationsForRoom('r1', q.numToKey)];
  })()`);
  assert.deepEqual(snap(), snap(), 'deux impressions doivent donner les mêmes orientations');
  // ...et une AUTRE salle doit donner un motif différent (l'empreinte inclut salleId)
  const other = get(`(()=>{
    const q = _qcmNumbering(S.classes.c1, 'r1');
    return [..._arucoRotationsForRoom('r2-autre-salle', q.numToKey)];
  })()`);
  assert.notDeepEqual(other, snap(), 'le motif doit dépendre de la salle');
});

test('Marqueurs ArUco : les trois écarts 90/180/270 sont équilibrés (pas de 180° dominant)', () => {
  // Régression sur un défaut signalé en usage réel : l'empreinte FNV non brassée
  // rendait le `% 3` biaisé (180° à 38,5 %, 270° à 26 % sur 7 000 paires) alors que
  // le tirage était uniforme sur le papier. On mesure sur un échantillon large.
  const tally = { 1: 0, 2: 0, 3: 0 };
  let pairs = 0;
  for (let i = 0; i < 60; i++) {
    setState({
      classes: { c1: { id: 'c1', activeRoom: 'r' + i } }, eleves: {},
      salles: { ['r' + i]: { nom: 'S', rows: 5, cols: 8, positions_vides: [] } },
    });
    const rows = get(`(()=>{
      const q = _qcmNumbering(S.classes.c1, 'r${i}');
      const rot = _arucoRotationsForRoom('r${i}', q.numToKey);
      const byRow = {};
      for (const [num, key] of q.numToKey) {
        const [r, c] = key.split(',').map(Number);
        (byRow[r] = byRow[r] || []).push({ c, rot: rot.get(num) });
      }
      return Object.values(byRow).map(a => a.sort((x, y) => x.c - y.c).map(x => x.rot));
    })()`);
    for (const row of rows) {
      for (let k = 1; k < row.length; k++) {
        tally[((row[k] - row[k - 1]) + 4) % 4]++;
        pairs++;
      }
    }
  }
  assert.ok(pairs > 1500, 'échantillon suffisant');
  for (const d of [1, 2, 3]) {
    const pct = 100 * tally[d] / pairs;
    assert.ok(Math.abs(pct - 33.3) < 3,
      `écart ${d * 90}° à ${pct.toFixed(1)} % (attendu ~33,3 %)`);
  }
});

test('QCMCam v2 : un export dans une autre langue reste lisible (en-têtes traduits)', () => {
  // QCMcam 2 traduit ses en-têtes : 'Q{n}' devient 'F{n}' en allemand, le libellé du
  // corrigé « Bonnes réponses » devient « Richtige Antworten ». Seuls le « -- » du
  // score du corrigé et le « - » des non-réponses sont écrits en dur dans son code.
  const de = [
    'Sitzung 10;;;;',
    'Date;30/08/2026 16:39:58;;;;',
    'Groupe;6A-Sc1;;;;',
    'Teilnehmer;F1;F2;F3;Punktzahlen',
    'Richtige Antworten;D;C;A;--',
    'Léa D.;D;C;-;2/3',
    'Hugo P.;-;-;-;0/3',
  ].join('\n');
  const r = get(`_qcmcamExtractRows(_qcmcamParseCsv(${JSON.stringify(de)}))`);
  assert.deepEqual(r.rows.map(x => x.nom), ['Léa D.', 'Hugo P.'],
    'le corrigé traduit ne doit pas passer pour un élève');
  assert.equal(r.rows[0].score, 2);
  assert.equal(r.rows[1].score, 'A');
  assert.equal(r.maxPoints, 3);
});

test('_qcmClearExclusions : réintègre les places « sans marqueur » d\'une salle', () => {
  setState({
    classes: { c1: { id: 'c1', activeRoom: 'r1' } }, eleves: {},
    salles: { r1: { nom: 'S', rows: 8, cols: 15, positions_vides: [], qcmExcluded: ['0,0', '0,1'] } },
  });
  // 8×15 relevait du Cas 3 quand le dictionnaire comptait 125 marqueurs ; il relève du
  // Cas 2 depuis les 157, où qcmExcluded n'est plus lu : la place a déjà un numéro.
  assert.equal(ev('_qcmNumbering(S.classes.c1, "r1").strategy'), 'lisible-20');
  assert.ok(ev('_qcmNumbering(S.classes.c1, "r1").keyToNum.get("0,0")') > 0,
    'la place exclue a retrouvé un numéro toute seule');
  ev('_qcmClearExclusions("r1")');
  assert.deepEqual(get('S.salles.r1.qcmExcluded'), [], 'la liste dormante doit être vidée');
});

test('Tablettes : l\'affectation auto peut se limiter à un lot de la classe mobile', () => {
  setState({
    tabletPools: { p1: { id: 'p1', nom: 'CM1', count: 31, unavailable: [7],
      lots: [{ nom: '3', from: 1, to: 15 }, { nom: '4', from: 16, to: 31 }] } },
  });
  const stubBoxes = checked => ev(`document.querySelectorAll = function (sel) {
    if (sel !== '.ipm-lot-cb') return [];
    return ${JSON.stringify(checked)}.map((on, i) => ({
      checked: on,
      dataset: { from: String(i === 0 ? 1 : 16), to: String(i === 0 ? 15 : 31) },
      closest: () => ({ querySelector: () => ({ textContent: i === 0 ? '3' : '4' }) }),
    }));
  };`);

  // Aucun lot coché → toute la classe mobile (31 moins la tablette 7 hors service)
  stubBoxes([false, false]);
  assert.equal(ev('_ipmSelectedNumbers(S.tabletPools.p1).length'), 30);
  assert.equal(ev('_ipmSelectedLotLabel()'), null, 'pas de lot → pas de libellé');

  // Lot 3 seul → 1..15, la 7 restant exclue car indisponible
  stubBoxes([true, false]);
  assert.deepEqual(get('_ipmSelectedNumbers(S.tabletPools.p1)'),
    [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.equal(ev('_ipmSelectedLotLabel()'), '3');

  // Les deux lots cochés → équivalent à toute la classe mobile
  stubBoxes([true, true]);
  assert.equal(ev('_ipmSelectedNumbers(S.tabletPools.p1).length'), 30);
  assert.equal(ev('_ipmSelectedLotLabel()'), '3 + 4');
});

test('Tablettes : l\'affectation auto applique les modes cochés, et eux seuls', () => {
  setState({
    classes: { c1: { id: 'c1', activeRoom: 'r1', activePool: 'p1', eleves: ['a', 'b', 'c'],
      rooms: { r1: { seating: { '0,0': 'a', '0,1': 'b', '0,2': 'c' }, ipadsByPool: {} } } } },
    eleves: { a: { id: 'a', groupe: 1 }, b: { id: 'b', groupe: 2 }, c: { id: 'c', groupe: 1 } },
    salles: { r1: { nom: 'S', rows: 1, cols: 3, positions_vides: [] } },
    tabletPools: { p1: { id: 'p1', nom: 'CM1', count: 10, unavailable: [], lots: [] } },
  });
  ev(`const seats = _collectSeats(S.classes.c1);
      _applyAssignmentFor(S.classes.c1, [0, 1], seats, new Set(), [1,2,3,4,5], null);`);
  const pool = get('S.classes.c1.rooms.r1.ipadsByPool.p1');
  assert.equal(Object.keys(pool.ce).length, 3, 'classe entière : une tablette par table');
  assert.deepEqual(Object.keys(pool.g1).sort(), ['0,0', '0,2'], 'G1 : les deux élèves du groupe');
  assert.equal(pool.g2 === undefined || Object.keys(pool.g2).length, 0,
    'G2 non coché ne doit rien recevoir');
  // Chaque mode repart de 1 : les numérotations sont indépendantes, pas cumulées
  assert.deepEqual([...new Set(Object.values(pool.g1))].sort(), [1, 2]);
});

// ─────────────────────────────────────────────────────────────────────────────
// Tablettes — en classe entière, le numéro est une propriété de la TABLE
// ─────────────────────────────────────────────────────────────────────────────
function _ceRun({ aeshKey = null, excl = [], keepKeys = null, nums = [1,2,3,4,5,6,7,8,9,10] } = {}) {
  setState({
    classes: { c1: { id: 'c1', activeRoom: 'r1', activePool: 'p1', eleves: [],
      rooms: { r1: { seating: {}, ipadsByPool: {},
        aeshCount: aeshKey ? 1 : 0, aeshSeating: aeshKey ? { 0: aeshKey } : {} } } } },
    eleves: {},
    salles: { r1: { nom: 'S', rows: 1, cols: 5, positions_vides: [] } },
    tabletPools: { p1: { id: 'p1', nom: 'CM1', count: 10, unavailable: [], lots: [] } },
  });
  ev(`globalThis.__keep = ${keepKeys ? JSON.stringify(keepKeys) : 'null'};
      const seats = _collectSeats(S.classes.c1);
      _applyAssignmentFor(S.classes.c1, [0], seats, new Set(${JSON.stringify(excl)}),
        ${JSON.stringify(nums)}, globalThis.__keep ? new Set(globalThis.__keep) : null);`);
  return get('S.classes.c1.rooms.r1.ipadsByPool.p1.ce');
}

test('Tablettes CE : une place AESH consomme son numéro, les autres tables ne bougent pas', () => {
  const sans = _ceRun();
  const avec = _ceRun({ aeshKey: '0,3' });
  // Ordre vue prof : la colonne la plus à droite (c=4) est servie en premier
  assert.deepEqual(sans, { '0,4': 1, '0,3': 2, '0,2': 3, '0,1': 4, '0,0': 5 });
  // La table de l'AESH ne reçoit rien, et surtout AUCUNE autre ne se décale.
  assert.equal(avec['0,3'], undefined, "la place AESH n'a pas de tablette");
  for (const k of ['0,0', '0,1', '0,2', '0,4']) {
    assert.equal(avec[k], sans[k], `la table ${k} doit garder son numéro`);
  }
  // C'était le bug : sans le rang, la classe entière se compactait sur 1..4.
  assert.ok(!Object.values(avec).includes(2), 'le n° 2 reste inutilisé, réservé à la place AESH');
});

test('Tablettes CE : les tables déclarées « sans tablette » ne consomment PAS de numéro', () => {
  // Contrairement à l'AESH : le champ d'exclusion sort la table de la disposition,
  // ce qui est justement son but (libérer des tablettes).
  const r = _ceRun({ excl: [ev('seatLabel(0, 3, 5)').toUpperCase()] });
  assert.equal(r['0,3'], undefined);
  assert.deepEqual(Object.values(r).sort((a, b) => a - b), [1, 2, 3, 4],
    'les numéros restent contigus');
});

test('Tablettes CE : tables choisies à la main → distribution à la suite', () => {
  // Cas de débordement : il n'y a par définition pas assez de numéros pour couvrir
  // tous les rangs, donc on sert les tables cochées dans l'ordre.
  const r = _ceRun({ keepKeys: ['0,0', '0,1'], nums: [1, 2] });
  assert.deepEqual(Object.keys(r).sort(), ['0,0', '0,1']);
  assert.deepEqual(Object.values(r).sort((a, b) => a - b), [1, 2]);
});

// ─────────────────────────────────────────────────────────────────────────────
// Import d'élèves — tableau à colonnes, en-têtes, valeurs, aperçu
// ─────────────────────────────────────────────────────────────────────────────
function _impSetup() {
  setState({
    classes: { '3A': { id: '3A', nom: '3ème A', eleves: [] }, '4B': { id: '4B', nom: '4B', eleves: [] } },
    eleves: {}, tags: {},
  });
}
const _impRun = (txt, o = {}) => get(`_impAnalyze(${JSON.stringify(txt)}, ${JSON.stringify({ mode: 'auto', skipDup: true, defaultClassId: '3A', ...o })})`);

test('Import : en-têtes reconnus (synonymes, accents, casse) → bon champ', () => {
  const g = h => ev(`_impGuessField(${JSON.stringify(h)})`);
  assert.equal(g('Nom'), 'nom');            assert.equal(g('NOM DE FAMILLE'), 'nom');
  assert.equal(g('Prénom'), 'prenom');      assert.equal(g('prenom'), 'prenom');
  assert.equal(g('Classe'), 'classe');      assert.equal(g('Division'), 'classe');
  assert.equal(g('Groupes'), 'groupe');     assert.equal(g('Groupe TP'), 'groupe');
  assert.equal(g('Sexe'), 'civilite');      assert.equal(g('Genre'), 'civilite'); assert.equal(g('Civilité'), 'civilite');
  assert.equal(g('Élève'), 'fullname');     assert.equal(g('Nom Prénom'), 'fullname');
  assert.equal(g('Prénom Nom'), 'fullname_pn');
  assert.equal(g('Aménagements'), 'amen');  assert.equal(g('PPRE'), 'ppre'); assert.equal(g('ULIS+'), 'ulis_incl');
  assert.equal(g("Date d'arrivée"), 'arrivee'); assert.equal(g('Remarques'), 'notes');
  assert.equal(g('DUPONT'), null, 'un nom de famille ne doit pas passer pour un titre');
});

test('Import : sélection des classes du fichier — décochées ignorées, non créées', () => {
  _impSetup();
  const txt = 'Nom;Prénom;Classe\nDUPONT;Martin;3A\nMARTIN;Sophie;5C\nLEROY;Léa;4B\nPETIT;Zoé;';
  const all = _impRun(txt);
  assert.deepEqual(all.classGroups.map(g => [g.key, g.status, g.count, g.excluded]), [
    ['3A', 'existing', 1, false], ['4B', 'existing', 1, false], ['5C', 'new', 1, false], ['', 'none', 1, false]]);
  const r = _impRun(txt, { excludeClasses: ['5C', ''] });
  assert.deepEqual(r.records.map(x => [x.nom, x.ok, !!x.excluded]),
    [['DUPONT', true, false], ['MARTIN', false, true], ['LEROY', true, false], ['PETIT', false, true]]);
  assert.deepEqual(r.newClasses, {}, 'une classe décochée ne doit pas être créée');
  assert.equal(r.classGroups.find(g => g.key === '5C').excluded, true);
  // Création décochée : la classe inconnue est regroupée sous son libellé brut
  const off = _impRun(txt, { createClasses: false, excludeClasses: ['?5C'] });
  assert.equal(off.classGroups.find(g => g.key === '?5C').status, 'unknown');
  assert.equal(off.records[1].ok, false);
});

test('Import : valeurs — groupe GP1, civilités, aménagements, dates', () => {
  for (const [v, exp] of [['1', 1], ['G2', 2], ['GP3', 3], ['Gr1', 1], ['groupe 2', 2], ['Groupe3', 3], ['4', null], ['A', null]])
    assert.equal(ev(`_impNormGroupe(${JSON.stringify(v)})`), exp, `groupe ${v}`);
  for (const [v, exp] of [['M', 'M'], ['F', 'F'], ['Masculin', 'M'], ['Féminin', 'F'], ['Garçon', 'M'], ['Fille', 'F'],
                          ['Mme', 'F'], ['M.', 'M'], ['(Mlle)', 'F'], ['1', 'M'], ['2', 'F'], ['?', null]])
    assert.equal(ev(`_impNormCiv(${JSON.stringify(v)})`), exp, `civilité ${v}`);
  assert.deepEqual(get(`_impNormAmen('PAP + PAI')`), { pap: true, pai: true });
  assert.deepEqual(get(`_impNormAmen('ULIS+')`), { ulis_incl: true }, 'ULIS+ = inclusion, pas ULIS hors inclusion');
  assert.deepEqual(get(`_impNormAmen('ULIS')`), { ulis: true });
  assert.deepEqual(get(`_impNormAmen('PPRE, -A')`), { ppre: true, agrandissement: true });
  // Tiers-temps : « 1/3 » contient le séparateur « / », « +⅓ » le « + » — ramenés à un jeton avant découpe.
  assert.deepEqual(get(`_impNormAmen('PAP + tiers temps')`), { pap: true, tiers_temps: true });
  assert.deepEqual(get(`_impNormAmen('PAP-A+⅓')`), { pap: true, agrandissement: true, tiers_temps: true });
  assert.deepEqual(get(`_impNormAmen('1/3 temps, PAI')`), { tiers_temps: true, pai: true });
  assert.deepEqual(get(`_impNormAmen('TT')`), { tiers_temps: true });
  assert.equal(ev(`_impNormDate('12/01/2026')`), '2026-01-12');
  assert.equal(ev(`_impNormDate('2026-01-12')`), '2026-01-12');
  assert.equal(ev(`_impNormDate('janvier')`), null);
});

test('Import : CSV « ; » avec en-têtes → colonnes mappées, classe par id OU par nom', () => {
  _impSetup();
  const r = _impRun('Nom;Prénom;Classe;Groupes;Sexe\nDUPONT;Martin;3A;GP1;M\nMARTIN;Sophie;3ème A;GP2;Féminin\nLEROY;Léa;5C;groupe 3;2');
  assert.equal(r.mode, 'table'); assert.equal(r.sep, ';'); assert.equal(r.header, true);
  assert.deepEqual(r.mapping, ['nom', 'prenom', 'classe', 'groupe', 'civilite']);
  assert.equal(r.records.length, 3);
  assert.deepEqual(r.records.map(x => [x.nom, x.prenom, x.targetClassId, x.groupe, x.civilite, x.ok]), [
    ['DUPONT', 'Martin', '3A', 1, 'M', true],
    ['MARTIN', 'Sophie', '3A', 2, 'F', true],     // « 3ème A » = nom de la classe 3A
    ['LEROY',  'Léa',    '5C', 3, 'F', true],     // 5C inconnue → créée à l'import (défaut)
  ]);
  assert.equal(r.records[2].classeNew, true);
  assert.deepEqual(r.newClasses, { '5C': '5C' });
});

test('Import : TSV SANS en-tête → colonnes devinées d\'après les valeurs', () => {
  _impSetup();
  const r = _impRun('DUPONT\tMartin\t1\nMARTIN\tSophie\t2\nBERNARD\tLucas\t2');
  assert.equal(r.header, false);
  assert.deepEqual(r.mapping, ['nom', 'prenom', 'groupe']);
  assert.equal(r.records.filter(x => x.ok).length, 3);
});

test('Import : « Élève » en une colonne → nom = mots en majuscules, quel que soit l\'ordre', () => {
  _impSetup();
  const r = _impRun('Élève,Aménagements,PAI,Date d\'arrivée\n"DE LA TOUR Jean",PAP + -A,x,12/01/2026\n"Marie DUBOIS",ULIS+,,\nDURAND,,,');
  assert.deepEqual(r.mapping, ['fullname', 'amen', 'pai', 'arrivee']);
  const [a, b, c] = r.records;
  assert.deepEqual([a.nom, a.prenom], ['DE LA TOUR', 'Jean'], 'nom composé en majuscules');
  assert.deepEqual(a.statuses, { pap: true, agrandissement: true, pai: true });
  assert.equal(a.arrivalDate, '2026-01-12');
  assert.deepEqual([b.nom, b.prenom], ['DUBOIS', 'Marie'], 'ordre Prénom NOM accepté grâce aux majuscules');
  assert.deepEqual(b.statuses, { ulis_incl: true });
  assert.equal(c.ok, false); assert.match(c.warnings[0], /prénom manquant/);
});

test('Import : mappage corrigé à la main → pris en compte, et un champ unique ne vient que d\'une colonne', () => {
  _impSetup();
  // Titres dans une langue inconnue : la détection ne voit PAS d'en-tête, la 1re ligne
  // deviendrait un élève. L'utilisateur coche « 1re ligne = en-tête » et corrige les colonnes.
  const auto = _impRun('Nome;Cognome\nMartin;DUPONT\nSophie;MARTIN');
  assert.equal(auto.header, false, 'titres inconnus → pas d\'en-tête détecté');
  assert.equal(auto.records.length, 3, 'sans correction, la ligne de titres passe pour un élève');
  const r = _impRun('Nome;Cognome\nMartin;DUPONT\nSophie;MARTIN', { header: true, mapping: ['prenom', 'nom'] });
  assert.equal(r.header, true);
  assert.deepEqual(r.mapping, ['prenom', 'nom']);
  assert.equal(r.records.length, 2);
  assert.deepEqual([r.records[0].nom, r.records[0].prenom], ['DUPONT', 'Martin']);
});

test('Import : texte libre inchangé, doublons dans le fichier et dans la classe', () => {
  _impSetup();
  const t = _impRun('M. DURAND Lucas G1 [DF]\nLEROY Antoine (M.) 4B\nlucas');
  assert.equal(t.mode, 'text');
  assert.deepEqual(t.records.map(x => [x.ok, x.targetClassId, x.groupe, x.civilite]), [[true, '3A', 1, 'M'], [true, '4B', null, 'M'], [false, '3A', null, null]]);
  assert.deepEqual(t.records[0].tagAbbrs, ['DF']);
  // doublon interne (casse et accents ignorés)
  const d = _impRun('Nom;Prénom\nDUPONT;Martin\nDupont;martin');
  assert.equal(d.records[1].ok, false); assert.match(d.records[1].warnings[0], /doublon de la ligne 2/);
  // déjà présent dans la classe : ignoré si skipDup, gardé (mais signalé) sinon
  ev(`S.eleves.e1 = { id: 'e1', nom: 'DUPONT', prenom: 'Martin', classe_id: '3A' }; S.classes['3A'].eleves.push('e1');`);
  assert.equal(_impRun('Nom;Prénom\nDUPONT;Martin').records[0].ok, false);
  const kept = _impRun('Nom;Prénom\nDUPONT;Martin', { skipDup: false }).records[0];
  assert.equal(kept.ok, true); assert.equal(kept.dup, true);
});

test('Import : codes de groupes Pronote — préfixe de classe retiré, GPn = groupe, le reste = tag abrégé', () => {
  _impSetup();
  const strip = c => ev(`_impStripClassPrefix(${JSON.stringify(c)})`);
  assert.equal(strip('3A-GP1'), 'GP1', 'préfixe = id de classe connu');
  assert.equal(strip('3ABC-CATHO'), 'CATHO', 'préfixe générique chiffre + lettres');
  assert.equal(strip('3B-BIL-LCE'), 'BIL-LCE', 'un seul préfixe retiré, le reste du code intact');
  assert.equal(strip('LATIN'), 'LATIN', 'sans préfixe : inchangé');
  const d = c => get(`_impDefaultCodeInterp(${JSON.stringify(c)})`);
  assert.deepEqual(d('GP1'), { kind: 'grp', n: 1 });
  assert.deepEqual(d('G2'), { kind: 'grp', n: 2 });
  assert.deepEqual(d('BIL-LCE'), { kind: 'tag', abbrs: ['BIL'] }, 'abrégé au 1er segment');
  assert.deepEqual(d('NBIL-DNL'), { kind: 'tag', abbrs: ['NBIL'] });
  assert.deepEqual(d('LATIN'), { kind: 'tag', abbrs: ['LATIN'] });
});

test('Import : colonne « Groupes » à la Pronote → groupe + tags, panneau des codes, corrections', () => {
  _impSetup();
  const csv = 'Nom;Prénom;Groupes\nMARTIN;Léa;3A-GP1,3A-LATIN,3ABC-CATHO\nROUX;Inès;3A-BIL-LCE,3A-GP2,3A-NBIL-DNL\nDURAND;Zoé;2';
  const r = _impRun(csv);
  assert.deepEqual(r.mapping, ['nom', 'prenom', 'groupe']);
  const [lea, ines, zoe] = r.records;
  assert.equal(lea.groupe, 1);  assert.deepEqual(lea.tagAbbrs, ['LATIN', 'CATHO']);
  assert.equal(ines.groupe, 2); assert.deepEqual(ines.tagAbbrs, ['BIL', 'NBIL']);
  assert.equal(zoe.groupe, 2, 'un nombre nu reste un groupe direct');
  assert.deepEqual(r.codes.map(c => c.code).sort(), ['BIL-LCE', 'CATHO', 'GP1', 'GP2', 'LATIN', 'NBIL-DNL']);
  // L'utilisateur ignore NBIL-DNL, renomme CATHO en KT, et fait de LATIN un groupe 3
  const r2 = _impRun(csv, { codeMap: { 'NBIL-DNL': { kind: 'ignore' }, CATHO: { kind: 'tag', abbrs: ['KT'] }, LATIN: { kind: 'grp', n: 3 } } });
  assert.deepEqual(r2.records[0].tagAbbrs, ['KT']);
  assert.equal(r2.records[0].groupe, 3, 'un code peut être reclassé en groupe');
  assert.deepEqual(r2.records[1].tagAbbrs, ['BIL']);
  // Un même code peut poser DEUX tags : « BIL-LCE » → BIL et LCE
  const r3 = _impRun(csv, { codeMap: { 'BIL-LCE': { kind: 'tag', abbrs: ['BIL', 'LCE'] } } });
  assert.deepEqual(r3.records[1].tagAbbrs, ['BIL', 'LCE', 'NBIL']);
  // Saisie libre de la liste : espace, virgule ou + ; casse et doublons neutralisés ; 6 car. max
  assert.deepEqual(get(`_impParseAbbrs('bil lce')`), ['BIL', 'LCE']);
  assert.deepEqual(get(`_impParseAbbrs('BIL, LCE+bil')`), ['BIL', 'LCE']);
  assert.deepEqual(get(`_impParseAbbrs('BILINGUE')`), ['BILING']);
  // L'ancienne forme { abbr } reste comprise
  const r4 = _impRun(csv, { codeMap: { CATHO: { kind: 'tag', abbr: 'kt' } } });
  assert.deepEqual(r4.records[0].tagAbbrs, ['LATIN', 'KT']);
});

test('Import : sans en-tête, une colonne de listes de codes est devinée « groupe »', () => {
  _impSetup();
  const r = _impRun('DUPONT\tMartin\t3A-GP1,3A-LATIN\nMARTIN\tSophie\t3A-GP2');
  assert.deepEqual(r.mapping, ['nom', 'prenom', 'groupe']);
  assert.equal(r.records[0].groupe, 1); assert.deepEqual(r.records[0].tagAbbrs, ['LATIN']);
});

test('Import : classes inconnues créées à l\'import, id compacté, nom conservé', () => {
  _impSetup();
  for (const [lab, id] of [['3B', '3B'], ['3ème C', '3C'], ['3EME C', '3C'], ['2nde 3', '23'], ['1ère S2', '1S2'], ['Terminale', 'TERMINALE'], ['Terminale B', 'TB'], ['Seconde 3', '23'], ['Première A', '1A']])
    assert.equal(ev(`_impClassIdFromLabel(${JSON.stringify(lab)})`), id, `id pour « ${lab} »`);
  const r = _impRun('Nom;Prénom;Classe\nROUX;Inès;3B\nLENOIR;Tom;3ème C\nDUPONT;Zoé;3A');
  assert.deepEqual(r.newClasses, { '3B': '3B', '3C': '3ème C' });
  assert.equal(r.records[0].targetClassId, '3B'); assert.equal(r.records[0].classeNew, true);
  assert.equal(r.records[0].ok, true);
  assert.equal(r.records[0].warnings.length, 0, 'une classe à créer n\'est pas un avertissement');
  assert.equal(r.records[2].classeNew, undefined, 'classe existante : rien à créer');
  // Case décochée → repli sur la classe courante, avec avertissement
  const off = _impRun('Nom;Prénom;Classe\nROUX;Inès;3B', { createClasses: false });
  assert.equal(off.records[0].targetClassId, '3A'); assert.match(off.records[0].warnings[0], /inconnue/);
  assert.deepEqual(off.newClasses, {});
  // _createClassBare : classe + salle 4×10 + accesseurs
  ev(`pushUndo = function(){}; save = function(){}; _createClassBare('3C', '3ème C');`);
  const c = get('S.classes["3C"]');
  assert.equal(c.nom, '3ème C'); assert.ok(c.activeRoom); assert.deepEqual(c.eleves, []);
  assert.equal(get('S.salles[S.classes["3C"].activeRoom].rows'), 4);
});

test('Import : sans AUCUNE classe (premier lancement), le fichier crée les classes et la 1re est sélectionnée', () => {
  setState({ classes: {}, eleves: {}, tags: {}, salles: {}, cur: null });
  const csv = 'Nom;Prénom;Classe;Groupes\nROUX;Inès;3B;3B-GP1\nPETIT;Noé;3B;3B-GP2\nLENOIR;Tom;3ème C;3C-GP1\nSANS;Classe;;';
  // L'analyse seule : 3 élèves à importer, 1 rejeté (aucune classe cible), 2 classes à créer
  const r = _impRun(csv, { defaultClassId: null });
  assert.equal(r.records.filter(x => x.ok).length, 3);
  assert.match(r.records[3].warnings[0], /aucune classe cible/);
  assert.deepEqual(r.newClasses, { '3B': '3B', '3C': '3ème C' });
  // Le parcours complet du bouton, avec le DOM minimal dont importStudents a besoin
  ev(`globalThis.__toast = null; toast = m => { globalThis.__toast = m; };
      pushUndo = function(){}; save = function(){}; renderStudents = function(){}; renderUnplaced = function(){};
      refreshSelector = function(){}; closeMod2 = function(){}; renderTab = function(){}; renderTeacherGrid = function(){};
      _imp.sig = ''; _imp.mapping = null; _imp.header = null; _imp.codeMap = {};
      const __els = { 'imp-txt': { value: ${JSON.stringify(csv)} }, 'imp-mode': { value: 'auto' },
                      'imp-skip-dup': { checked: true }, 'imp-create-cls': { checked: true } };
      document.getElementById = id => __els[id] || { value: '', checked: false, style: {}, innerHTML: '', classList: { add(){}, remove(){}, toggle(){} }, textContent: '' };
      importStudents();`);
  assert.deepEqual(Object.keys(get('S.classes')).sort(), ['3B', '3C'], 'les deux classes ont été créées');
  assert.equal(get('S.classes["3C"].nom'), '3ème C');
  assert.equal(Object.keys(get('S.eleves')).length, 3);
  assert.equal(get('S.classes["3B"].eleves.length'), 2);
  assert.equal(get('S.cur'), '3B', 'la première classe servie devient la classe courante');
  assert.match(ev('__toast'), /3 élève.*2 classe/s);
});

test('Import : les classes créées partagent une salle existante ou une nouvelle salle commune', () => {
  setState({ classes: { '3A': { id: '3A', nom: '3A', eleves: [], rooms: { r1: {} }, activeRoom: 'r1' } },
             eleves: {}, salles: { r1: { nom: 'A101', rows: 5, cols: 8, positions_vides: [] } }, cur: '3A' });
  // Choix par défaut : la salle de la classe courante
  assert.deepEqual(get('_impDefaultRoomChoice(S.classes["3A"])'), { mode: 'existing', salleId: 'r1', name: '' });
  // Sans aucune salle : une nouvelle salle commune à nommer
  assert.deepEqual(get('(()=>{const k=S.salles; S.salles={}; const r=_impDefaultRoomChoice(null); S.salles=k; return r;})()'),
    { mode: 'shared', salleId: null, name: 'Salle 1' });
  // _createClassBare avec une salle existante : pas de salle créée, la classe la partage
  ev(`pushUndo = function(){}; save = function(){}; _createClassBare('3B', '3B', null, 'r1'); _createClassBare('3C', '3ème C', null, 'r1');`);
  assert.equal(Object.keys(get('S.salles')).length, 1, 'aucune salle supplémentaire');
  assert.deepEqual(get('Object.keys(S.classes["3B"].rooms)'), ['r1']);
  assert.equal(get('S.classes["3C"].activeRoom'), 'r1');
  assert.deepEqual(get('classesUsingSalle("r1").map(c => c.id).sort()'), ['3A', '3B', '3C']);
  // Sans salle indiquée : l'ancien comportement, une salle 4×10 par classe
  ev(`_createClassBare('3D', '3D');`);
  assert.equal(Object.keys(get('S.salles')).length, 2);
});

test('Config Salle : rattacher / détacher n\'importe quelle classe, avec garde de la dernière salle', () => {
  setState({ classes: { '3A': { id: '3A', nom: '3A', eleves: [], rooms: { r1: { seating: {} } }, activeRoom: 'r1' },
                        '3B': { id: '3B', nom: '3B', eleves: [], rooms: { r2: { seating: {} } }, activeRoom: 'r2' } },
             eleves: {}, salles: { r1: { nom: 'A101', rows: 4, cols: 10, positions_vides: [] }, r2: { nom: 'B202', rows: 4, cols: 10, positions_vides: [] } }, cur: '3A' });
  assert.equal(ev('_attachSalleToClass(S.classes["3B"], "r1", false)'), true);
  assert.deepEqual(get('Object.keys(S.classes["3B"].rooms).sort()'), ['r1', 'r2']);
  assert.equal(get('S.classes["3B"].activeRoom'), 'r2', 'la salle active ne change pas si on ne le demande pas');
  assert.equal(ev('_attachSalleToClass(S.classes["3B"], "r1", false)'), false, 'déjà rattachée : rien à faire');
  // Détacher la dernière salle est refusé
  assert.deepEqual(get('_detachSalleFromClass(S.classes["3A"], "r1")'), { ok: false, reason: 'derniere' });
  assert.deepEqual(get('Object.keys(S.classes["3A"].rooms)'), ['r1']);
  // Détacher une salle active parmi deux : la classe bascule sur l'autre
  ev(`S.classes["3B"].rooms.r2.seating = { '0,0': 'x' };`);
  assert.deepEqual(get('_detachSalleFromClass(S.classes["3B"], "r2")'), { ok: true, placed: 1 });
  assert.deepEqual(get('Object.keys(S.classes["3B"].rooms)'), ['r1']);
  assert.equal(get('S.classes["3B"].activeRoom'), 'r1');
});

test('tiers-temps : suffixe +⅓ en miroir de -A, cumulable, pastille seule sinon', () => {
  const r = get(`(() => {
    const a = { pap: true, agrandissement: true, tiers_temps: true };
    const b = { ppre: true, tiers_temps: true };
    const c = { tiers_temps: true };
    const d = { agrandissement: true, tiers_temps: true };
    const e = { pap: true };
    const t = { pap: true }; _setStudentStatusExclusive(t, 'tiers_temps'); // le groupe E doit être connu du setter
    return [t.tiers_temps && t.pap, _agrSuffix(a,'pap',false), _agrSuffix(a,'ppre',false), _agrSuffix(b,'ppre',false), _agrStandalone(b), _agrStandalone(c), _agrExamSuffix(c,false), _agrExamSuffix(d,false), _agrStandalone(d), _agrSuffix(e,'pap',false), STUDENT_STATUSES.includes('tiers_temps'),
      _agrExamSuffix(c) === '+<span class="frac">⅓</span>', _amenagementsLabel({ pap: true, tiers_temps: true }), _amenagementsLabel(c)];
  })()`);
  assert.deepEqual(r, [true, '-A+⅓', '', '+⅓', false, true, '+⅓', '-A+⅓', true, '', true, true, 'PAP+⅓', '+⅓']);
});

test('raccourcis clavier : Ctrl+Z laissé au navigateur seulement dans une SAISIE de texte', () => {
  const r = get(`(() => {
    const mk = (tag, type) => ({ tagName: tag, type, isContentEditable: false });
    return [
      _isTextEntryTarget(mk('INPUT', 'text')), _isTextEntryTarget(mk('INPUT', 'number')), _isTextEntryTarget(mk('INPUT', 'date')),
      _isTextEntryTarget(mk('INPUT', undefined)), _isTextEntryTarget(mk('TEXTAREA')), _isTextEntryTarget({ tagName: 'DIV', isContentEditable: true }),
      _isTextEntryTarget(mk('INPUT', 'checkbox')), _isTextEntryTarget(mk('INPUT', 'radio')), _isTextEntryTarget(mk('INPUT', 'range')),
      _isTextEntryTarget(mk('SELECT')), _isTextEntryTarget(mk('BUTTON')), _isTextEntryTarget(null),
      Object.keys(_MODAL_RERENDER).every(id => typeof _MODAL_RERENDER[id] === 'function'),
    ];
  })()`);
  assert.deepEqual(r, [true, true, true, true, true, true, false, false, false, false, false, false, true]);
});

// ─── Cohérence des colonnes de bilan de compétences (tableurs B / C / D) ─────
// Le rendu initial et le rafraîchissement en place ciblent les mêmes cellules :
// ils doivent produire le MÊME balisage, sinon la colonne change d'apparence
// entre la saisie et la réouverture du tableur (défaut vu en usage réel sur le
// Type B, qui peignait le fond du <td> là où le rafraîchissement posait une
// pastille). La couleur doit vivre dans .comp-pill — c'est ce que neutralise le
// mode Sobriété.
test('Bilan de compétences : toute cellule calculée passe par _compPillHTML', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const lines = src.split(/\r?\n/);
  // Marqueurs des cellules de bilan calculé, tous types confondus.
  const MARK = /data-row-comp=|class="d-comp-cell"|class="d-exocomp"|data-cid="\$\{_esc\(c\.id\)\}"/;
  const offenders = [];
  lines.forEach((l, i) => {
    if (!MARK.test(l)) return;
    if (!/<td\b/.test(l)) return;          // seulement les fabrications de cellule
    if (l.includes('_compPillHTML')) return;
    offenders.push(`ligne ${i + 1} : ${l.trim().slice(0, 140)}`);
  });
  assert.deepStrictEqual(
    offenders, [],
    'Cellule de bilan de compétences sans _compPillHTML (aplat sur le <td> ?) :\n' + offenders.join('\n'),
  );
});

// ─── Lint contraste : pas de blanc figé sur une couleur de niveau ─────────────
// « Texte sur fond coloré → toujours _contrastTextColor(bg), jamais color:#fff »
// (cf. CLAUDE.md). Le blanc tient sur le bleu du niveau 4, pas sur l'orange du
// niveau 2 (2,15:1 mesuré) ni sur le vert du niveau 3 (3,30) — et la palette est
// réglable, donc aucune valeur figée ne peut être sûre. Défaut trouvé dans
// l'onglet Bilan des compétences, invisible aux tests qui ne lisent que le modèle.
test('Contraste : aucune couleur de texte figée sur un fond de palette de niveaux', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const lines = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8').split(/\r?\n/);
  const offenders = [];
  lines.forEach((l, i) => {
    // fond pris dans la palette de niveaux (colors[...] / maitriseColors[...])
    if (!/background:\$\{(colors|colorsB|_?maitriseColors)\[/.test(l)) return;
    const m = l.match(/color:\s*(#[0-9a-fA-F]{3,6}|white|black)\b/);
    if (!m) return;
    offenders.push(`ligne ${i + 1} : ${m[1]} figé — ${l.trim().slice(0, 120)}`);
  });
  assert.deepStrictEqual(
    offenders, [],
    'Couleur de texte figée sur un fond de palette (utiliser _contrastTextColor) :\n' + offenders.join('\n'),
  );
});

// Les index de palette ne doivent pas être figés à 4 niveaux : nbLevels va de 2 à 6.
test('Palette de niveaux : aucun index figé à 4 (clamp sur colors.length)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const bad = src.split(/\r?\n/)
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => /Math\.min\(\s*[34]\s*,\s*Math\.round\(/.test(l))
    .map(({ l, i }) => `ligne ${i + 1} : ${l.trim().slice(0, 120)}`);
  assert.deepStrictEqual(bad, [], 'Clamp de palette figé :\n' + bad.join('\n'));
});

// ─── Étiquette du plan : le bandeau d'en-tête de la cellule reste réservé ─────
// Le N° (à gauche) et le ✕ (à droite) sont en position:absolute, alors que la rangée
// de puces et le nom sont dans le flux et centrés verticalement : sans bandeau réservé,
// le contenu remonte SOUS eux dès qu'il grandit (81 chevauchements mesurés le 2026-10-12
// sur une 6e A chargée, dont le ✕ par-dessus une puce et le nom sous le N° dans 20
// cellules sur 30). Trois invariants, tous invisibles à un test qui ne lit que le modèle.
test("Plan Prof : le bandeau d'en-tête de la cellule est réservé (--cell-head)", () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const lines = src.split(/\r?\n/);

  // 1. le bandeau est réservé, et le contenu s'ancre en haut s'il déborde
  assert.match(src, /\.cell\{--cell-head:\d+px\}/,
    "La variable --cell-head a disparu : le bandeau d'en-tête n'est plus dimensionné.");
  assert.match(src, /#tg:not\(\.tg-trombi\) \.cell\.oc\{padding-top:var\(--cell-head\);justify-content:safe center\}/,
    'La réservation du bandeau a disparu (padding-top + justify-content: safe center).');

  // 2. --cell-head est calibré sur le ✕, que le bloc tactile agrandit : il doit y suivre
  const iCoarse = src.indexOf('@media (pointer: coarse) {');
  const jCoarse = src.indexOf('.cell-unplace { padding: 4px 9px', iCoarse);
  assert.ok(iCoarse > 0 && jCoarse > 0, 'Bloc @media (pointer: coarse) du plan introuvable.');
  const coarse = src.slice(iCoarse, src.indexOf('\n}', jCoarse));
  assert.ok(/--cell-head:\s*\d+px/.test(coarse),
    "Le bloc tactile agrandit .cell-unplace sans remonter --cell-head : le ✕ repasserait par-dessus les puces.");

  // 3. le badge de groupe est une puce de la rangée, plus un élément épinglé
  const gRule = lines.find(l => /^\.gbadge\{/.test(l)) || '';
  assert.ok(gRule && !/position:\s*absolute/.test(gRule),
    '.gbadge est repassé en position:absolute : il chevaucherait la 1re ligne de puces.');
  const orphans = [];
  lines.forEach((l, i) => {
    if (!/class="gbadge/.test(l)) return;
    // Contexte BORNÉ : on remonte jusqu'au `cell.innerHTML =` qui ouvre le gabarit — sans
    // cette borne, le `const specBadges = … "spec-badges" …` qui le précède fait passer
    // pour valide un badge posé en vrac dans le gabarit (cas vérifié par méta-test).
    const ctx = [];
    for (let k = i; k >= 0 && i - k < 10; k--) { ctx.push(lines[k]); if (/cell\.innerHTML\s*=/.test(lines[k])) break; }
    ctx.push(...lines.slice(i + 1, i + 7));
    if (!/class="spec-badges"|const specList = \[/.test(ctx.join('\n'))) {
      orphans.push('ligne ' + (i + 1) + ' : ' + l.trim().slice(0, 110));
    }
  });
  assert.deepStrictEqual(orphans, [],
    'Badge de groupe émis hors de la rangée .spec-badges :\n' + orphans.join('\n'));
});

// ─── Le papier est blanc : tout token redéfini en thème sombre doit être neutralisé ──
// Règle du design system : le bloc `@media print { html[data-theme="dark"] { … } }`
// rétablit les valeurs du thème clair. Un token ajouté au mode nuit et oublié là
// s'imprimerait en couleurs de nuit sur du papier blanc (244 écarts mesurés en 2026-07).
test('Impression : tout token du thème sombre est neutralisé dans le bloc @media print', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const grab = (startRe) => {
    const i = src.search(startRe);
    assert.ok(i >= 0, 'bloc introuvable : ' + startRe);
    // du '{' ouvrant jusqu'à son '}' fermant
    const open = src.indexOf('{', i);
    let depth = 0, j = open;
    for (; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') { depth--; if (depth === 0) break; }
    }
    return src.slice(open, j);
  };
  const names = blk => new Set([...blk.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]));
  const dark  = names(grab(/^html\[data-theme="dark"\] \{/m));
  const print = names(grab(/@media print \{\s*\n\s*html\[data-theme="dark"\] \{/));
  const oublies = [...dark].filter(n => !print.has(n)).sort();
  assert.deepStrictEqual(
    oublies, [],
    'Token(s) du thème sombre absent(s) de la neutralisation @media print :\n' + oublies.join(', '),
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Tri « pattern de ramassage » — quel placement fait foi ?
// Régression du 2026-09-09, signalée en usage réel : une éval Type B saisie au
// fil des rangs le jour même retombait sur le seating figé à la CRÉATION de
// l'éval, donc sur le plan d'avant les derniers déplacements d'élèves. On
// saisissait le niveau d'un élève sur la ligne de son voisin.
// ─────────────────────────────────────────────────────────────────────────────
function _patternFixture(evalDate) {
  // seating « d'avant » figé à la création, seating « courant » différent.
  setState({
    salles: { sa: { nom: 'S1', rows: 1, cols: 2, positions_vides: [], schedule: {},
                    collectPatterns: [{ id: 'p1', nom: 'Rang', order: ['0,0', '0,1'] }] } },
    classes: { c1: { id: 'c1', nom: '5C', année: '2025-26', eleves: ['s1', 's2'],
                     activeRoom: 'sa',
                     rooms: { sa: { seating: { '0,0': 's2', '0,1': 's1' }, groupes: {},
                                    ipadsByPool: {}, posTagId: {}, allowedFor: {},
                                    aeshCount: 0, aeshSeating: {}, aeshLinks: {} } } } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'Un', classe_id: 'c1' },
              s2: { id: 's2', nom: 'B', prenom: 'Deux', classe_id: 'c1' } },
    evaluations: {}, attendance: {}, seatingSnapshots: {}, cur: 'c1',
  });
  // Photo « à la création » : l'ordre inverse du placement courant.
  const hash = ev(`_registerSeatingSnapshot({ '0,0': 's1', '0,1': 's2' })`);
  ev(`S.evaluations.e1 = { id:'e1', type:'B', nomCourt:'Éval', classIds:['c1'],
        passations: [], notes: {}, periode: 'S1', noteMax: 20, coef: 1,
        dates: { c1: ${JSON.stringify(evalDate)} },
        seatingHashes: { c1: ${JSON.stringify(hash)} } };`);
  return hash;
}

test('pattern de ramassage : une éval du JOUR suit le placement courant, pas la photo de création', () => {
  _patternFixture(ev('todayKey()'));
  const snap = get(`_evalPatternSeatingFor(S.evaluations.e1, 'c1')`);
  assert.equal(snap, null, 'doit retomber sur le seating courant (null = le caller le prend)');
  const order = get(`_sidsOrderedByPattern(S.classes.c1, 'p1', null)`);
  assert.deepEqual(order, ['s2', 's1'], 'ordre du plan COURANT');
});

test('pattern de ramassage : une éval sans date suit aussi le placement courant', () => {
  _patternFixture('');
  assert.equal(get(`_evalPatternSeatingFor(S.evaluations.e1, 'c1')`), null);
});

test('pattern de ramassage : une éval PASSÉE garde la photo d\'alors', () => {
  _patternFixture('2020-01-06');
  const snap = get(`_evalPatternSeatingFor(S.evaluations.e1, 'c1')`);
  assert.deepEqual(snap, { '0,0': 's1', '0,1': 's2' }, 'photo figée à la création');
  const order = get(`_sidsOrderedByPattern(S.classes.c1, 'p1', ${JSON.stringify(snap)})`);
  assert.deepEqual(order, ['s1', 's2'], 'ordre du plan de CE jour-là');
});

// Mini-plan du tableur : salle et plan DU DEVOIR (_mnpEvalSeating).
function _mnpFixture(evalDate) {
  _patternFixture(evalDate);
  // Seconde salle « sb », devenue la salle active ; le devoir a eu lieu en « sa ».
  ev(`S.salles.sb = { nom: 'S2', rows: 1, cols: 2, positions_vides: [], schedule: {} };
      S.classes.c1.rooms.sb = _newRoomTemplate(); S.classes.c1.rooms.sb.seating = { '0,1': 's1' };
      S.classes.c1.activeRoom = 'sb';
      S.evaluations.e1.seatingRoomIds = { c1: 'sa' };`);
}
test('mini-plan : éval passée → salle enregistrée sur le devoir et sa photo, pas la salle active', () => {
  _mnpFixture('2020-01-06');
  const r = get(`_mnpEvalSeating(S.evaluations.e1, S.classes.c1)`);
  assert.equal(r.roomId, 'sa');
  assert.deepEqual(r.seating, { '0,0': 's1', '0,1': 's2' });
});
test('mini-plan : éval du jour → salle active et plan courant', () => {
  _mnpFixture(ev('todayKey()'));
  const r = get(`_mnpEvalSeating(S.evaluations.e1, S.classes.c1)`);
  assert.equal(r.roomId, 'sb');
  assert.deepEqual(r.seating, { '0,1': 's1' });
});
test('mini-plan : salle du devoir retirée de la classe → salle active', () => {
  _mnpFixture('2020-01-06');
  ev(`delete S.classes.c1.rooms.sa;`);
  assert.equal(get(`_mnpEvalSeating(S.evaluations.e1, S.classes.c1)`).roomId, 'sb');
});

// ─────────────────────────────────────────────────────────────────────────────
// Mode auto : le créneau doit suivre la date.
// Régression du 2026-09-09 : _evalAutoUpdateDate ne dérivait que la date, donc
// l'éval restait rattachée au créneau d'un réglage antérieur — l'auto-remplissage
// des absents lisait le mauvais appel.
// ─────────────────────────────────────────────────────────────────────────────
function _autoSlotFixture(passations, extra) {
  setState({
    salles: {}, eleves: {}, attendance: {}, seatingSnapshots: {},
    classes: { c1: { id: 'c1', nom: '5C', eleves: [], activeRoom: null, rooms: {} } },
    evaluations: { e1: Object.assign({
      id: 'e1', type: 'B', nomCourt: 'Éval', classIds: ['c1'],
      passations, notes: {}, periode: 'S1', noteMax: 20, coef: 1,
    }, extra || {}) },
    cur: 'c1',
  });
}

test('date auto : le créneau est repris de la passation qui porte la date retenue', () => {
  _autoSlotFixture([
    { id: 'p1', code: 'P1', dates: { c1: '2026-03-02' }, slotIds: { c1: 'M1' }, competenceIds: [], niveaux: {} },
    { id: 'p2', code: 'P2', dates: { c1: '2026-03-09' }, slotIds: { c1: 'S2' }, competenceIds: [], niveaux: {} },
  ]);
  ev('_evalAutoUpdateDate(S.evaluations.e1)');
  assert.equal(get(`_evalDateFor(S.evaluations.e1, 'c1')`), '2026-03-09');
  assert.equal(get(`_evalSlotIdFor(S.evaluations.e1, 'c1')`), 'S2',
    'le créneau suit la date retenue, il ne se calcule pas de son côté');
});

test('date auto : à égalité de date, le créneau de la DERNIÈRE passation gagne', () => {
  _autoSlotFixture([
    { id: 'p1', code: 'P1', dates: { c1: '2026-03-09' }, slotIds: { c1: 'M1' }, competenceIds: [], niveaux: {} },
    { id: 'p2', code: 'P2', dates: { c1: '2026-03-09' }, slotIds: { c1: 'S2' }, competenceIds: [], niveaux: {} },
  ]);
  ev('_evalAutoUpdateDate(S.evaluations.e1)');
  assert.equal(get(`_evalSlotIdFor(S.evaluations.e1, 'c1')`), 'S2');
});

test('date auto : une passation sans créneau n\'EFFACE pas le créneau de l\'éval', () => {
  _autoSlotFixture(
    [{ id: 'p1', code: 'P1', dates: { c1: '2026-03-09' }, competenceIds: [], niveaux: {} }],
    { slotIds: { c1: 'M3' } });
  ev('_evalAutoUpdateDate(S.evaluations.e1)');
  assert.equal(get(`_evalSlotIdFor(S.evaluations.e1, 'c1')`), 'M3',
    'un créneau posé à la main sur un fichier antérieur ne doit pas disparaître sans un mot');
});

test('date auto : une classe en mode MANUEL ne voit ni sa date ni son créneau réécrits', () => {
  _autoSlotFixture(
    [{ id: 'p1', code: 'P1', dates: { c1: '2026-03-09' }, slotIds: { c1: 'S2' }, competenceIds: [], niveaux: {} }],
    { dates: { c1: '2026-01-05' }, slotIds: { c1: 'M1' }, datesManual: { c1: true } });
  ev('_evalAutoUpdateDate(S.evaluations.e1)');
  assert.equal(get(`_evalDateFor(S.evaluations.e1, 'c1')`), '2026-01-05');
  assert.equal(get(`_evalSlotIdFor(S.evaluations.e1, 'c1')`), 'M1');
});

// ─────────────────────────────────────────────────────────────────────────────
// Pattern de ramassage et CHANGEMENT DE SALLE (2.49.0).
// Une photo de placement n'a de sens qu'avec la géométrie où elle a été prise :
// deux salles se recouvrent largement en coordonnées 'r,c', donc une photo prise
// ailleurs produit un ordre plausible mais faux, sans un mot.
// ─────────────────────────────────────────────────────────────────────────────
function _twoRoomFixture(recordRoom) {
  setState({
    salles: {
      sA: { nom: '102', rows: 5, cols: 8, positions_vides: [], schedule: {}, collectPatterns: [] },
      sB: { nom: '105', rows: 4, cols: 9, positions_vides: [], schedule: {},
            collectPatterns: [{ id: 'pB', nom: 'B', order: ['0,0', '0,1'] }] },
    },
    classes: { c1: { id: 'c1', nom: '5C', eleves: ['s1', 's2'], activeRoom: 'sB', rooms: {
      sA: { seating: { '4,0': 's1', '0,1': 's2' }, groupes: {}, ipadsByPool: {}, posTagId: {},
            allowedFor: {}, aeshCount: 0, aeshSeating: {}, aeshLinks: {} },
      sB: { seating: { '0,0': 's2', '0,1': 's1' }, groupes: {}, ipadsByPool: {}, posTagId: {},
            allowedFor: {}, aeshCount: 0, aeshSeating: {}, aeshLinks: {} } } } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'Un', classe_id: 'c1' },
              s2: { id: 's2', nom: 'B', prenom: 'Deux', classe_id: 'c1' } },
    evaluations: {}, attendance: {}, seatingSnapshots: {}, cur: 'c1',
  });
  // Photo prise EN SALLE A (clé '4,0' hors des 4 rangées de la salle B).
  const hash = ev(`_registerSeatingSnapshot({ '4,0': 's1', '0,1': 's2' })`);
  const rid = recordRoom ? `, seatingRoomIds: { c1: 'sA' }` : '';
  ev(`S.evaluations.e1 = { id:'e1', type:'B', nomCourt:'É', classIds:['c1'], passations: [],
        notes:{}, periode:'S1', noteMax:20, coef:1, dates:{ c1:'2020-01-06' },
        seatingHashes: { c1: ${JSON.stringify(hash)} }${rid} };`);
}

test('pattern : une photo prise dans une AUTRE salle est écartée (salle mémorisée)', () => {
  _twoRoomFixture(true);
  assert.equal(get(`_evalPatternSeatingFor(S.evaluations.e1, 'c1')`), null,
    'salle enregistrée ≠ salle courante → on retombe sur le placement courant');
});

test('pattern : fichier ancien sans salle mémorisée — une clé hors bornes trahit la photo', () => {
  _twoRoomFixture(false);
  assert.equal(get(`_evalPatternSeatingFor(S.evaluations.e1, 'c1')`), null,
    "'4,0' est hors des 4 rangées de la salle B → photo d'ailleurs");
});

test('pattern : une photo de la BONNE salle reste utilisée', () => {
  _twoRoomFixture(false);
  const h = ev(`_registerSeatingSnapshot({ '0,0': 's1', '0,1': 's2' })`);
  ev(`S.evaluations.e1.seatingHashes.c1 = ${JSON.stringify(h)};`);
  assert.deepEqual(get(`_evalPatternSeatingFor(S.evaluations.e1, 'c1')`),
    { '0,0': 's1', '0,1': 's2' });
});

test('renommage/purge de classe : seatingRoomIds suit les autres maps per-classe', () => {
  const keys = get(`(function(){ const seen=[]; _forEachEvalPerClassMap(
      { dates:{}, slotIds:{}, datesManual:{}, seatingHashes:{}, seatingRoomIds:{} },
      m => seen.push(m)); return seen.length; })()`);
  assert.equal(keys, 5, 'les 5 maps per-classe de niveau éval sont visitées');
});

// ─────────────────────────────────────────────────────────────────────────────
// Photo du plan prise LE JOUR de l'éval (2.51.0).
// Sans appel enregistré, la seule photo d'une éval passée était celle de sa
// création. On la remplace le jour même, tant que la vérité est disponible.
// ─────────────────────────────────────────────────────────────────────────────
function _captureFixture(evalDate, seatingNow) {
  setState({
    salles: { sa: { nom: 'S1', rows: 2, cols: 2, positions_vides: [], schedule: {},
                    collectPatterns: [{ id: 'p1', nom: 'Rang', order: ['0,0', '0,1'] }] } },
    classes: { c1: { id: 'c1', nom: '5C', eleves: ['s1', 's2'], activeRoom: 'sa',
                     rooms: { sa: { seating: seatingNow, groupes: {}, ipadsByPool: {},
                                    posTagId: {}, allowedFor: {}, aeshCount: 0,
                                    aeshSeating: {}, aeshLinks: {} } } } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'Un', classe_id: 'c1' },
              s2: { id: 's2', nom: 'B', prenom: 'Deux', classe_id: 'c1' } },
    evaluations: {}, attendance: {}, seatingSnapshots: {}, cur: 'c1',
  });
  const old = ev(`_registerSeatingSnapshot({ '0,0': 's1', '0,1': 's2' })`);
  ev(`S.evaluations.e1 = { id:'e1', type:'B', nomCourt:'É', classIds:['c1'], passations: [],
        notes:{}, periode:'S1', noteMax:20, coef:1,
        dates: { c1: ${JSON.stringify(evalDate)} },
        seatingHashes: { c1: ${JSON.stringify(old)} }, seatingRoomIds: { c1: 'sa' } };`);
  return old;
}
const _capture = () => ev(`_evalCaptureTodaySeating(S.evaluations.e1, S.classes.c1)`);

test('photo du jour : une éval datée d\'AUJOURD\'HUI fige le plan courant', () => {
  const old = _captureFixture(ev('todayKey()'), { '0,0': 's2', '0,1': 's1' });
  assert.equal(_capture(), true, 'la photo doit être remplacée');
  const h = get(`S.evaluations.e1.seatingHashes.c1`);
  assert.notEqual(h, old);
  assert.deepEqual(get(`_getSeatingSnapshot(${JSON.stringify(h)})`), { '0,0': 's2', '0,1': 's1' });
  assert.equal(get(`S.evaluations.e1.seatingRoomIds.c1`), 'sa');
});

test('photo du jour : une éval PASSÉE garde la sienne', () => {
  const old = _captureFixture('2020-01-06', { '0,0': 's2', '0,1': 's1' });
  assert.equal(_capture(), false);
  assert.equal(get(`S.evaluations.e1.seatingHashes.c1`), old);
});

test('photo du jour : une éval à VENIR n\'est pas photographiée', () => {
  const old = _captureFixture('2099-06-01', { '0,0': 's2', '0,1': 's1' });
  assert.equal(_capture(), false);
  assert.equal(get(`S.evaluations.e1.seatingHashes.c1`), old);
});

test('photo du jour : une salle VIDE ne remplace pas une photo existante', () => {
  const old = _captureFixture(ev('todayKey()'), {});
  assert.equal(_capture(), false, 'sinon ouvrir depuis une salle non placée effacerait la photo');
  assert.equal(get(`S.evaluations.e1.seatingHashes.c1`), old);
});

test('photo du jour : à plan inchangé, aucune réécriture (donc aucun save)', () => {
  _captureFixture(ev('todayKey()'), { '0,0': 's1', '0,1': 's2' });
  assert.equal(_capture(), false, 'même contenu → même hash → rien à faire');
});

test('photo du jour : le tri par pattern retrouve l\'ordre du jour une semaine après', () => {
  // Jour J : l'éval est datée d'aujourd'hui, on ouvre le tableur → photo prise.
  _captureFixture(ev('todayKey()'), { '0,0': 's2', '0,1': 's1' });
  assert.equal(_capture(), true);
  // Plus tard : la date est passée ET le plan a changé depuis.
  ev(`S.evaluations.e1.dates.c1 = '2020-01-06';
      S.classes.c1.rooms.sa.seating = { '0,0': 's1', '0,1': 's2' };`);
  const snap = get(`_evalPatternSeatingFor(S.evaluations.e1, 'c1')`);
  assert.deepEqual(snap, { '0,0': 's2', '0,1': 's1' }, 'la photo du jour J fait foi');
  assert.deepEqual(get(`_sidsOrderedByPattern(S.classes.c1, 'p1', ${JSON.stringify(snap)})`),
    ['s2', 's1'], 'ordre de la pile de copies, pas du plan actuel');
});

// ─────────────────────────────────────────────────────────────────────────────
// 🗳 Délégué·es + 👩‍🏫 professeur·e principal·e (v2.52.0)
// ─────────────────────────────────────────────────────────────────────────────
function stateWithDelegues() {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2', 's3', 's4'], activeRoom: 'r1', rooms: { r1: { seating: {} } }, profPrincipal: 42 } },
    eleves: {
      s1: { id: 's1', nom: 'ZOLA',   prenom: 'Al', classe_id: 'c1', delegue: 'T' },
      s2: { id: 's2', nom: 'ARNAUD', prenom: 'Bo', classe_id: 'c1', delegue: 'T' },
      s3: { id: 's3', nom: 'CROZ',   prenom: 'Cy', classe_id: 'c1', delegue: 'X' },                            // code inconnu (JSON forgé)
      s4: { id: 's4', nom: 'DUC',    prenom: 'Di', classe_id: 'c1', delegue: 'S', departureDate: '2000-01-01' }, // parti·e
    },
    salles: { r1: { nom: 'S', rows: 2, cols: 2, positions_vides: [] } },
    evaluations: {}, attendance: {}, snapshots: {}, movedHighlights: {},
  });
}

test('délégués : postLoadHook assainit stu.delegue (T|S|null) et cls.profPrincipal (string|null)', () => {
  stateWithDelegues();
  ev('postLoadHook()');
  assert.equal(get('S.eleves.s1.delegue'), 'T');
  assert.equal(get('S.eleves.s3.delegue'), null, 'un code inconnu retombe sur null');
  assert.equal(get('S.eleves.s4.delegue'), 'S');
  assert.equal(get('S.classes.c1.profPrincipal'), null, 'un PP non-string retombe sur null');
});

test('délégués : helpers de rendu (classe CSS du nom, pastille)', () => {
  stateWithDelegues();
  ev('postLoadHook()');
  assert.equal(ev("_delegueNameCls(S.eleves.s1)"), ' dlg-t');
  assert.equal(ev("_delegueNameCls(S.eleves.s3)"), '');
  assert.match(ev("_delegueBadge(S.eleves.s4)"), /dlg-badge dlg-s/);
  assert.equal(ev("_delegueBadge(S.eleves.s3)"), '');
});

test('délégués : _setDelegue mute, ignore les codes inconnus et est un no-op si inchangé', () => {
  stateWithDelegues();
  ev('postLoadHook()');
  ev('globalThis._pushes = 0; pushUndo = function(){ globalThis._pushes++; };');
  ev("_setDelegue('s3', 'S')");
  assert.equal(get('S.eleves.s3.delegue'), 'S');
  ev("_setDelegue('s3', 'S')");                       // inchangé → pas d'entrée d'undo
  ev("_setDelegue('s3', 'BIDON')");                   // code inconnu → retire le rôle
  assert.equal(get('S.eleves.s3.delegue'), null);
  assert.equal(get('globalThis._pushes'), 2);
  ev('pushUndo = function(){};');
});

// ─────────────────────────────────────────────────────────────────────────────
function stateWithDelegues() {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2', 's3', 's4'], activeRoom: 'r1', rooms: { r1: { seating: {} } }, profPrincipal: 42 } },
    eleves: {
      s1: { id: 's1', nom: 'ZOLA',   prenom: 'Al', classe_id: 'c1', delegue: 'T' },
      s2: { id: 's2', nom: 'ARNAUD', prenom: 'Bo', classe_id: 'c1', delegue: 'T' },
      s3: { id: 's3', nom: 'CROZ',   prenom: 'Cy', classe_id: 'c1', delegue: 'X' },                            // code inconnu (JSON forgé)
      s4: { id: 's4', nom: 'DUC',    prenom: 'Di', classe_id: 'c1', delegue: 'S', departureDate: '2000-01-01' }, // parti·e
    },
    salles: { r1: { nom: 'S', rows: 2, cols: 2, positions_vides: [] } },
    evaluations: {}, attendance: {}, snapshots: {}, movedHighlights: {},
  });
}

test('délégués : postLoadHook assainit stu.delegue (T|S|null) et cls.profPrincipal (string|null)', () => {
  stateWithDelegues();
  ev('postLoadHook()');
  assert.equal(get('S.eleves.s1.delegue'), 'T');
  assert.equal(get('S.eleves.s3.delegue'), null, 'un code inconnu retombe sur null');
  assert.equal(get('S.eleves.s4.delegue'), 'S');
  assert.equal(get('S.classes.c1.profPrincipal'), null, 'un PP non-string retombe sur null');
});

test('délégués : _setDelegue mute, ignore les codes inconnus et est un no-op si inchangé', () => {
  stateWithDelegues();
  ev('postLoadHook()');
  ev('globalThis._pushes = 0; pushUndo = function(){ globalThis._pushes++; };');
  ev("_setDelegue('s3', 'S')");
  assert.equal(get('S.eleves.s3.delegue'), 'S');
  ev("_setDelegue('s3', 'S')");                       // inchangé → pas d'entrée d'undo
  ev("_setDelegue('s3', 'BIDON')");                   // code inconnu → retire le rôle
  assert.equal(get('S.eleves.s3.delegue'), null);
  assert.equal(get('globalThis._pushes'), 2);
  ev('pushUndo = function(){};');
});

// ─────────────────────────────────────────────────────────────────────────────
// 📣 Message à la classe — cls.classMessages (lecture défensive, ✓ Fait, purge
// avec la classe). L'UI est neutralisée : on teste le modèle.
// ─────────────────────────────────────────────────────────────────────────────
test('classMessages : lecture défensive, ajout, ✓ Fait, disparaît avec la classe', () => {
  setState({ classes: { c1: { id: 'c1', nom: 'X', eleves: [], rooms: {} } }, eleves: {}, salles: {}, cur: 'c1' });
  ev(`_renderClassMsgBanner=function(){}; renderClassMsgModal=function(){};
      closeMod2=function(){}; document.getElementById=function(){ return null; };`);
  assert.deepEqual(get('_clsMessages(S.classes.c1)'), [], 'absent → tableau vide, jamais undefined');
  assert.deepEqual(get('_clsMessages(null)'), []);
  ev(`_clsMessages(S.classes.c1).push({ id: 'm1', text: 'Rendre les copies', ts: 1 },
                                      { id: 'm2', text: 'Blouse jeudi', ts: 2 });`);
  ev(`markClassMsgDone('m1')`);
  assert.deepEqual(get('S.classes.c1.classMessages.map(m => m.id)'), ['m2']);
  ev(`markClassMsgDone('inconnu')`); // id inexistant : no-op, ne lève pas
  assert.equal(get('S.classes.c1.classMessages.length'), 1);
  // Le message vit SUR la classe : supprimer la classe l'emporte, sans purge dédiée.
  ev(`_purgeClassRefs('c1'); delete S.classes.c1;`);
  assert.equal(get('JSON.stringify(S).includes("Blouse jeudi")'), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// ⊘ « Non faite par cette classe » — mini-note (A/C) ou passation (B) sautée pour
// UNE classe d'une éval multi-classes (sub.skippedClasses[classId]). Hors note,
// hors niveaux, hors pré-remplissage des absents, hors date auto ; les autres
// classes ne bougent pas.
// ─────────────────────────────────────────────────────────────────────────────
test('skippedClasses : helpers, purge par _forEachEvalPerClassMap, résumé', () => {
  app.__sub = { id: 'm1' };
  ev(`_subSetSkipped(globalThis.__sub, 'c1', true)`);
  assert.equal(ev(`_subSkippedFor(globalThis.__sub, 'c1')`), true);
  assert.equal(ev(`_subSkippedFor(globalThis.__sub, 'c2')`), false);
  assert.equal(ev(`_subSkippedFor(globalThis.__sub, null)`), false, 'sans classe → jamais sautée');
  ev(`_subSetSkipped(globalThis.__sub, 'c1', false)`);
  assert.equal(ev(`'skippedClasses' in globalThis.__sub`), false, 'map vide → supprimée');
  // La map est visitée par _forEachEvalPerClassMap (purge et renommage de classe en héritent)
  const seen = get(`(function(){ const seen=[]; _forEachEvalPerClassMap(
      { miniNotes: [{ skippedClasses: { c1: true } }], passations: [{ skippedClasses: { c1: true } }] },
      m => seen.push(Object.keys(m))); return seen; })()`);
  assert.deepEqual(seen, [['c1'], ['c1']]);
});

test('skippedClasses : Type A — la question sautée sort du barème de SA classe seulement', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1'], rooms: {} }, c2: { id: 'c2', nom: 'B', eleves: ['s2'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'X', prenom: 'x', classe_id: 'c1' }, s2: { id: 's2', nom: 'Y', prenom: 'y', classe_id: 'c2' } },
    salles: {}, evalPrefs: {},
    evaluations: { e1: { id: 'e1', type: 'A', nomCourt: 'E', classIds: ['c1', 'c2'], noteMax: 20,
      miniNotes: [{ id: 'q1', label: 'Q1', max: 10 }, { id: 'q2', label: 'Q2', max: 10 }],
      notes: { s1: { values: { q1: 10, q2: 0 } }, s2: { values: { q1: 10, q2: 0 } } } } },
  });
  assert.equal(get(`_computeStudentEvalNote(S.evaluations.e1, 's1')`), 10);
  ev(`_subSetSkipped(S.evaluations.e1.miniNotes[1], 'c1', true)`);
  assert.equal(get(`_computeStudentEvalNote(S.evaluations.e1, 's1')`), 20, 'c1 : noté sur Q1 seule, ramené /20');
  assert.equal(get(`_computeStudentEvalNote(S.evaluations.e1, 's2')`), 10, 'c2 : inchangé');
  assert.equal(get(`_studentHasAnyDataInEval(S.evaluations.e1, 's1')`), true);
  // Une valeur restée dans une colonne sautée ne compte plus comme « donnée »
  ev(`S.evaluations.e1.notes.s1.values = { q2: 5 }`);
  assert.equal(get(`_studentHasAnyDataInEval(S.evaluations.e1, 's1')`), false);
  assert.equal(get(`_computeStudentEvalNote(S.evaluations.e1, 's1')`), null);
  // Pré-remplissage des absents : la question sautée ne reçoit jamais de « A »
  ev(`S.attendance = { c1: { r1: { id: 'r1', date: '2026-01-10', slotId: 'M1', absents: ['s1'], retards: {} } } };
      S.evaluations.e1.miniNotes[1].dates = { c1: '2026-01-10' }; S.evaluations.e1.miniNotes[1].slotIds = { c1: 'M1' };`);
  assert.equal(get(`_evalAutoFillAbsentsForMn(S.evaluations.e1, S.evaluations.e1.miniNotes[1], 'c1')`), 0);
  // Date auto : la question sautée ne porte pas la date de la classe
  ev(`S.evaluations.e1.miniNotes[0].dates = { c1: '2026-01-05' }; S.evaluations.e1.dates = {}; _evalAutoUpdateDate(S.evaluations.e1)`);
  assert.equal(get(`S.evaluations.e1.dates.c1`), '2026-01-05');
  ev(`_subSetSkipped(S.evaluations.e1.miniNotes[1], 'c1', false); _evalAutoUpdateDate(S.evaluations.e1)`);
  assert.equal(get(`S.evaluations.e1.dates.c1`), '2026-01-10', 'réactivée : la date la plus récente reprend');
});

test('skippedClasses : Type B — passation sautée hors note et hors niveaux, compétences listées par classe', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1'], rooms: {} }, c2: { id: 'c2', nom: 'B', eleves: ['s2'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'X', prenom: 'x', classe_id: 'c1' }, s2: { id: 's2', nom: 'Y', prenom: 'y', classe_id: 'c2' } },
    salles: {}, competences: { k1: { id: 'k1', code: 'K1' }, k2: { id: 'k2', code: 'K2' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], meanRule: 'arithmetic' },
    evaluations: { e1: { id: 'e1', type: 'B', nomCourt: 'E', classIds: ['c1', 'c2'], noteMax: 20, weighting: 'equal',
      passations: [
        { id: 'p1', code: 'P1', date: '2026-01-05', competenceIds: ['k1'], niveaux: { s1: { k1: 4 }, s2: { k1: 4 } } },
        { id: 'p2', code: 'P2', date: '2026-01-12', competenceIds: ['k2'], niveaux: { s1: { k2: 1 }, s2: { k2: 1 } } },
      ] } },
  });
  assert.equal(get(`_computeStudentEvalNoteB(S.evaluations.e1, 's1')`), 12.5, '(20+5)/2');
  ev(`_subSetSkipped(S.evaluations.e1.passations[1], 'c1', true)`);
  assert.equal(get(`_computeStudentEvalNoteB(S.evaluations.e1, 's1')`), 20, 'c1 : P2 hors calcul');
  assert.equal(get(`_computeStudentEvalNoteB(S.evaluations.e1, 's2')`), 12.5, 'c2 : inchangé');
  assert.equal(get(`_evalCompetenceLevel(S.evaluations.e1, 's1', 'k2')`), null, 'niveau K2 non évalué pour c1');
  assert.equal(get(`_evalCompetenceLevel(S.evaluations.e1, 's2', 'k2')`), 1);
  assert.deepEqual(get(`_evalListEvaluatedCompetences(S.evaluations.e1, 'code', 'c1').map(c => c.code)`), ['K1']);
  assert.deepEqual(get(`_evalListEvaluatedCompetences(S.evaluations.e1, 'code').map(c => c.code)`), ['K1', 'K2'], 'sans classe : tout');
  assert.equal(get(`_studentNoteAbsenceReason(S.evaluations.e1, 's1')`), null);
  // Bascule depuis l'UI : une entrée d'undo, no-op si inchangé
  ev('globalThis._pushes = 0; pushUndo = function(){ globalThis._pushes++; }; save = function(){};');
  ev(`_evalToggleSubSkipped('e1', 'p2', 'c1', true)`);   // déjà sautée → rien
  ev(`_evalToggleSubSkipped('e1', 'p2', 'c1', false)`);
  assert.equal(get('globalThis._pushes'), 1);
  assert.equal(get(`_subSkippedFor(S.evaluations.e1.passations[1], 'c1')`), false);
  ev('pushUndo = function(){};');
});

test('skippedComps : Type B — UNE compétence d\'une passation non travaillée par une classe', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1'], rooms: {} }, c2: { id: 'c2', nom: 'B', eleves: ['s2'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'X', prenom: 'x', classe_id: 'c1' }, s2: { id: 's2', nom: 'Y', prenom: 'y', classe_id: 'c2' } },
    salles: {}, competences: { k1: { id: 'k1', code: 'K1' }, k2: { id: 'k2', code: 'K2' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], meanRule: 'arithmetic' },
    evaluations: { e1: { id: 'e1', type: 'B', nomCourt: 'E', classIds: ['c1', 'c2'], noteMax: 20, weighting: 'equal',
      passations: [
        { id: 'p1', code: 'P1', date: '2026-01-05', competenceIds: ['k1', 'k2'], niveaux: { s1: { k1: 4, k2: 1 }, s2: { k1: 4, k2: 1 } } },
      ] } },
  });
  assert.equal(get(`_computeStudentEvalNoteB(S.evaluations.e1, 's1')`), 12.5, '(20+5)/2');
  ev(`_passCompSetSkipped(S.evaluations.e1.passations[0], 'c1', 'k2', true)`);
  assert.deepEqual(get(`_passComps(S.evaluations.e1.passations[0], 'c1')`), ['k1']);
  assert.deepEqual(get(`_passComps(S.evaluations.e1.passations[0], 'c2')`), ['k1', 'k2'], 'c2 inchangée');
  assert.deepEqual(get(`_passComps(S.evaluations.e1.passations[0], null)`), ['k1', 'k2'], 'sans classe : tout');
  assert.equal(get(`_computeStudentEvalNoteB(S.evaluations.e1, 's1')`), 20, 'c1 : K2 hors calcul');
  assert.equal(get(`_computeStudentEvalNoteB(S.evaluations.e1, 's2')`), 12.5, 'c2 : inchangé');
  assert.equal(get(`_evalCompetenceLevel(S.evaluations.e1, 's1', 'k2')`), null, 'niveau K2 non évalué pour c1');
  assert.equal(get(`_evalCompetenceLevel(S.evaluations.e1, 's2', 'k2')`), 1);
  assert.deepEqual(get(`_evalListEvaluatedCompetences(S.evaluations.e1, 'code', 'c1').map(c => c.code)`), ['K1']);
  // Une valeur restée dans la case ne compte plus comme « donnée »
  ev(`S.evaluations.e1.passations[0].niveaux.s1 = { k2: 3 }`);
  assert.equal(get(`_studentHasAnyDataInEval(S.evaluations.e1, 's1')`), false);
  // Pré-remplissage des absents : la compétence non travaillée ne reçoit pas de « A »
  ev(`S.attendance = { c1: { r1: { id: 'r1', date: '2026-01-05', absents: ['s1'], retards: {} } } };
      S.evaluations.e1.passations[0].niveaux.s1 = {}; S.evaluations.e1.passations[0].dates = { c1: '2026-01-05' };`);
  assert.equal(get(`_evalAutoFillAbsentsForPass(S.evaluations.e1, S.evaluations.e1.passations[0], 'c1')`), 1);
  assert.deepEqual(get(`S.evaluations.e1.passations[0].niveaux.s1`), { k1: 'A' });
  // La map est visitée par _forEachEvalPerClassMap (purge et renommage de classe)
  const seen = get(`(function(){ const seen=[]; _forEachEvalPerClassMap(S.evaluations.e1, m => seen.push(Object.keys(m))); return seen; })()`);
  assert.ok(seen.some(k => k.length === 1 && k[0] === 'c1'), 'skippedComps visitée');
  ev(`_passCompSetSkipped(S.evaluations.e1.passations[0], 'c1', 'k2', false)`);
  assert.equal(get(`'skippedComps' in S.evaluations.e1.passations[0]`), false, 'map vide → supprimée');
});

// ─────────────────────────────────────────────────────────────────────────────
// Filtre de groupe du tableur d'éval (Tous / G1 / G2 / G3) — passations par
// demi-groupe. Un groupe vide dans la classe ramène sur « Tous ».
// ─────────────────────────────────────────────────────────────────────────────
test('tableur : filtre de groupe — comptes, repli sur Tous si le groupe est vide, filtrage des lignes', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1', 's2', 's3'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1', groupe: 1 },
              s2: { id: 's2', nom: 'B', prenom: 'b', classe_id: 'c1', groupe: 2 },
              s3: { id: 's3', nom: 'C', prenom: 'c', classe_id: 'c1', groupe: null } },
    salles: {}, evalPrefs: {},
    evaluations: { e1: { id: 'e1', type: 'A', classIds: ['c1'], noteMax: 20, miniNotes: [{ id: 'q1', max: 10 }], notes: {} } },
  });
  assert.deepEqual(get(`_evalTableurGroupCounts(S.classes.c1)`), { 1: 1, 2: 1, 3: 0 });
  ev(`localStorage.setItem('planClasse_evalTableurGroup', '3')`);
  assert.equal(get(`_evalTableurGroup(S.classes.c1)`), 0, 'G3 vide → Tous');
  ev(`localStorage.setItem('planClasse_evalTableurGroup', '2')`);
  assert.equal(get(`_evalTableurGroup(S.classes.c1)`), 2);
  // _evalTableurSortedSids lit l'éval et le tri dans le DOM stubé : on les fournit
  ev(`document.getElementById = (id) => id === 'meval-tableur-evalid' ? { value: 'e1' } : { value: 'nom-prenom' };`);
  assert.deepEqual(get(`_evalTableurSortedSids(S.classes.c1)`), ['s2']);
  ev(`localStorage.setItem('planClasse_evalTableurGroup', '0')`);
  assert.deepEqual(get(`_evalTableurSortedSids(S.classes.c1)`), ['s1', 's2', 's3']);
});

// « Non évalué » explicite : un 0 STOCKÉ (tapé par l'enseignant) se réaffiche à la
// réouverture, mais reste hors calcul, hors niveaux et hors « données saisies ».
test('niveau 0 explicite (non évalué) : conservé à l\'affichage, ignoré par les calculs', () => {
  setState({
    cur: 'c1', classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'X', prenom: 'x', classe_id: 'c1' } }, salles: {},
    competences: { k1: { id: 'k1', code: 'K1' }, k2: { id: 'k2', code: 'K2' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], zeroLabel: 'NE' },
    evaluations: { e1: { id: 'e1', type: 'B', classIds: ['c1'], noteMax: 20,
      passations: [{ id: 'p1', code: 'P1', date: '2026-01-05', competenceIds: ['k1', 'k2'], niveaux: { s1: { k1: 0, k2: 4 } } }] } },
  });
  assert.equal(get(`_computeStudentEvalNoteB(S.evaluations.e1, 's1')`), 20, 'le 0 ne pèse pas');
  assert.equal(get(`_evalCompetenceLevel(S.evaluations.e1, 's1', 'k1')`), null);
  assert.equal(get(`_formatNiveau(0)`), 'NE');
  assert.equal(get(`_typeDDisplayVal(0)`), 'NE');
  assert.equal(get(`_typeDDisplayVal(null)`), '', 'vide ≠ non évalué');
  ev(`S.evaluations.e1.passations[0].niveaux.s1 = { k1: 0 }`);
  assert.equal(get(`_studentHasAnyDataInEval(S.evaluations.e1, 's1')`), false, 'un 0 seul n\'est pas une donnée');
  assert.equal(get(`_computeStudentEvalNoteB(S.evaluations.e1, 's1')`), null);
});

test('AESH : élèves liés à côté, sinon devant/derrière (diagonales), l\'allée en dernier recours', () => {
  // Salle 5×8, allée en colonne 4 ; AESH en 2,5 → côté gauche = allée.
  const salle = { rows: 5, cols: 8, positions_vides: ['0,4', '1,4', '2,4', '3,4', '4,4'] };
  const t = get(`_aeshAdjacentKeysPriority(${JSON.stringify(salle)}, '2,5', { tiers: true })`);
  assert.deepEqual(t.side, ['2,6']);
  assert.deepEqual(t.near, ['3,5', '3,6', '1,5', '1,6'], 'derrière puis devant, même colonne puis diagonales');
  assert.deepEqual(t.far, ['2,3', '3,3', '1,3'], 'au-delà de l\'allée seulement en dernier');
  const flat = get(`_aeshAdjacentKeysPriority(${JSON.stringify(salle)}, '2,5')`);
  assert.deepEqual(flat, [...t.side, ...t.near, ...t.far]);
  assert.ok(flat.indexOf('3,5') < flat.indexOf('2,3'), 'la place derrière passe avant celle de l\'autre côté de l\'allée');
});

test('Paires à séparer : 2 rangs max devant/derrière, rangées de séparation non comptées', () => {
  // 7 rangées × 3 colonnes, rangée 3 vide (séparation entre îlots)
  const salle = { rows: 7, cols: 3, positions_vides: ['3,0', '3,1', '3,2'], ilots: {} };
  setState({ salles: { s1: salle }, classes: { c1: { id: 'c1', eleves: [], noNeighbors: [] } }, eleves: {} });
  const adj = get(`_pairAdjacentKeys(S.classes.c1, S.salles.s1, '0,1')`);
  assert.ok(adj.includes('2,1'), '2 rangs derrière → trop proche');
  assert.ok(!adj.includes('4,1'), '3 rangs de tables d\'écart (4 physiques, dont la séparation) → autorisé');
  const adj2 = get(`_pairAdjacentKeys(S.classes.c1, S.salles.s1, '2,1')`);
  assert.ok(adj2.includes('4,1'), 'de part et d\'autre de la séparation = 1 rang effectif → trop proche');
  assert.ok(adj2.includes('5,1') && !adj2.includes('6,1'));
  // Sans rangée vide : 3 rangs derrière → autorisé
  const adj3 = get(`_pairAdjacentKeys(S.classes.c1, { rows: 5, cols: 3, positions_vides: [], ilots: {} }, '0,1')`);
  assert.ok(adj3.includes('2,1') && !adj3.includes('3,1'));
});

test('_stuOutOnSubDate : élève parti / pas encore arrivé à la date d\'une passation', () => {
  const stu = { groupe: 1, arrivalDate: '2026-10-01', departureDate: '2027-03-16' };
  const call = (sub, isPass) => get(`_stuOutOnSubDate(${JSON.stringify(stu)}, ${JSON.stringify(sub)}, 'c1', ${isPass})`);
  assert.equal(call({ dates: { c1: '2027-03-20' } }, true), 'left');
  assert.equal(call({ dates: { c1: '2027-03-16' } }, true), 'left', 'le jour du départ = 1er jour d\'absence');
  assert.equal(call({ dates: { c1: '2027-03-15' } }, true), null);
  assert.equal(call({ dates: { c1: '2026-09-20' } }, false), 'notyet');
  assert.equal(call({ dates: { c1: '' }, date: '2027-04-01' }, true), null, 'date vidée pour la classe → pas de verdict');
  assert.equal(call({ dates: { c1: '2027-01-10' }, datesByGroup: { c1: { 1: '2027-04-01' } } }, true), 'left', 'date du groupe de l\'élève prioritaire');
});

test('classe recomposée : filtres (cycle exiger/exclure sur tags et aménagements, civilité)', () => {
  const r = get(`(() => {
    const st = (id, o) => Object.assign({ id, nom: id, prenom: id, classe_id: 'c1', tags: [] }, o);
    const E = {
      a: st('a', { tags: ['t1'], groupe: 1, civilite: 'F', ppre: true }),
      b: st('b', { tags: ['t1', 't2'], groupe: 2, civilite: 'M' }),
      c: st('c', { groupe: 0, civilite: 'F', ulis_incl: true }),
    };
    const F = () => _mvcEmptyFilters();
    const pick = f => Object.keys(E).filter(s => _mvcStuMatches(E[s], f)).join('');
    const out = {};
    let f = F(); f.tagExcl.add('t2'); out.excl = pick(f);
    const _fc = _mvcFiltersChanged; _mvcFiltersChanged = () => {};
    f = F(); _mvcFilters = f; mvcToggleFilterTag('t2'); mvcToggleFilterTag('t2'); mvcToggleFilterAmen('ppre'); mvcToggleFilterAmen('ppre'); _mvcFiltersChanged = _fc;
    out.cycleAmen = pick(f); out.viaBtn = [...f.tagExcl].join() + '|' + [...f.tagIds].join();
    f = F(); f.tagIds.add('t1'); f.tagIds.add('t2'); f.tagMode = 'and'; out.and = pick(f);
    f = F(); f.civ.add('F'); out.civ = pick(f);
    f = F(); f.amen.add('ulis'); out.ulis = pick(f);
    f = F(); f.amen.add('none'); out.none = pick(f);
    f = F(); f.civ.add('F'); f.tagIds.add('t1'); out.combo = pick(f);
    out.has0 = _mvcHasFilter(F());
    return out;
  })()`);
  assert.deepEqual(r, { excl: 'ac', viaBtn: 't2|', cycleAmen: 'c', and: 'b', civ: 'ac', ulis: 'c', none: 'b', combo: 'a', has0: false });
});

test('classe recomposée : bornes de présence — seules les bornes utiles, 1re/dernière période = pas de limite', () => {
  const r = get(`(() => {
    const prev = S.evalPrefs && S.evalPrefs.periodMode;
    S.evalPrefs = S.evalPrefs || {}; S.evalPrefs.periodMode = 'semestre';
    const vals = h => [...h.matchAll(/value="([^"]*)"[^>]*>([^<]*)</g)].map(x => x[1] + '=' + x[2]);
    const out = {
      from: vals(_mvcPerSelectOptions('fromPer', null, false)),
      to:   vals(_mvcPerSelectOptions('toPer', null, false)),
      norm: _mvcNormBounds('S1', 'S2'),
      keep: _mvcNormBounds('S2', 'S1'),
      selLast: /value="" selected/.test(_mvcPerSelectOptions('toPer', 'S2', true)),
    };
    S.evalPrefs.periodMode = 'trimestre';
    out.triTo = vals(_mvcPerSelectOptions('toPer', null, true));
    S.evalPrefs.periodMode = prev;
    return out;
  })()`);
  assert.deepEqual(r.from, ["=début d'année", 'S2=début du semestre 2']);
  assert.deepEqual(r.to, ['S1=fin du semestre 1', "=fin d'année"]);
  assert.deepEqual(r.norm, { fromPer: null, toPer: null });
  assert.deepEqual(r.keep, { fromPer: 'S2', toPer: 'S1' });
  assert.equal(r.selLast, true);
  assert.deepEqual(r.triTo, ['T1=fin T1', 'T2=fin T2', "=fin d'année"]);
});

test('Remise à zéro des compteurs : les rappels traités restent dans l\'historique (audit 2026-10-03)', () => {
  ev(`S.eleves = { z1: { id: 'z1', nom: 'Z', prenom: 'Zoé', oublis: 2, non_travail: 1,
        history: [{ ts: 1, type: 'oubli' }, { ts: 2, type: 'nt' }, { ts: 3, type: 'rappel_fait', label: 'Mot signé' }, { ts: 4, type: 'oubli' }] } };
      _clearIncidents(S.eleves.z1);`);
  assert.equal(ev('S.eleves.z1.oublis'), 0);
  assert.equal(ev('S.eleves.z1.non_travail'), 0);
  assert.equal(ev('JSON.stringify(S.eleves.z1.history.map(h => h.type))'), '["rappel_fait"]');
  ev(`S.eleves.z1.history = null; _clearIncidents(S.eleves.z1);`);
  assert.equal(ev('JSON.stringify(S.eleves.z1.history)'), '[]', 'historique absent : tableau vide, pas d\'erreur');
});

// ─────────────────────────────────────────────────────────────────────────────
// Niveau de classe réglable (v2.70.0, audit 2026-10-03 § 2.3)
// ─────────────────────────────────────────────────────────────────────────────
test('niveau de classe : cls.niveau prime sur le nom, valeur inconnue purgée au chargement', () => {
  setState({
    cur: 'c1',
    classes: {
      c1: { id: 'c1', nom: 'Sixième A', eleves: [], activeRoom: 'r1', rooms: { r1: { seating: {} } } },
      c2: { id: 'c2', nom: 'Bilingue', eleves: [], activeRoom: 'r1', rooms: { r1: { seating: {} } }, niveau: 60 },
      c3: { id: 'c3', nom: '5B', eleves: [], activeRoom: 'r1', rooms: { r1: { seating: {} } }, niveau: 42 },
    },
    eleves: {}, salles: { r1: { nom: 'S', rows: 2, cols: 2, positions_vides: [] } },
    evaluations: {}, attendance: {}, snapshots: {}, movedHighlights: {},
  });
  ev('postLoadHook()');
  assert.equal(get('clsLevel(S.classes.c1)'), 999, 'nom non reconnu, pas de réglage → Autre');
  assert.equal(get('clsLevel(S.classes.c2)'), 60, 'le réglage prime sur le nom');
  assert.equal(get("'niveau' in S.classes.c3"), false, 'niveau inconnu supprimé');
  assert.equal(get('clsLevel(S.classes.c3)'), 70, 'puis déduit du nom');
  assert.equal(get('clsLevel(null)'), 999);
});

// ─────────────────────────────────────────────────────────────────────────────
// Groupes propres aux classes recomposées (v2.73.0, audit 2026-10-03 § 1.7)
// ─────────────────────────────────────────────────────────────────────────────
test('groupes recomposée : initialisés depuis l\'origine, indépendants ensuite, purgés à la suppression', () => {
  setState({
    cur: 'v1',
    classes: {
      c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2'], activeRoom: 'r1', rooms: { r1: { seating: {} } } },
      v1: { id: 'v1', nom: 'DNL', virtual: true, eleves: ['s1', 's2'], activeRoom: 'r1', rooms: { r1: { seating: {} } } },
    },
    eleves: {
      s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1', groupe: 1 },
      s2: { id: 's2', nom: 'B', prenom: 'b', classe_id: 'c1', groupe: 2 },
    },
    salles: { r1: { nom: 'S', rows: 2, cols: 2, positions_vides: [] } },
    evaluations: {}, attendance: {}, snapshots: {}, movedHighlights: {},
  });
  ev('postLoadHook()');
  assert.deepEqual(get('S.classes.v1.stuGroups'), { s1: 1, s2: 2 }, 'migration : copie du groupe d\'origine');
  assert.equal(get("'stuGroups' in S.classes.c1"), false, 'pas de table sur une classe réelle');
  ev("_setGroupe('s1', 3)");                          // classe affichée = la recomposée
  assert.equal(get("_grp('s1', S.classes.v1)"), 3);
  assert.equal(get('S.eleves.s1.groupe'), 1, 'la classe d\'origine garde G1');
  assert.equal(get("_grp('s1', S.classes.c1)"), 1);
  ev("S.cur = 'c1'; _setGroupe('s2', null)");
  assert.equal(get('S.eleves.s2.groupe'), null, 'dans la classe réelle on règle stu.groupe');
  assert.equal(get("_grp('s2', S.classes.v1)"), 2, 'la recomposée garde son G2');
  ev("_purgeStudentRefs('s1')");
  assert.equal(get("'s1' in S.classes.v1.stuGroups"), false, 'purge');
});

// ─────────────────────────────────────────────────────────────────────────────
// Import de la structure d'une évaluation Type C (format docs/format-import-evaluation.md).
// ─────────────────────────────────────────────────────────────────────────────
const _fs = require('fs'), _path = require('path');
const _IMPORT_SAMPLE = {
  format: 'plan-de-classe/evaluation', version: 1, type: 'C',
  nomCourt: 'DS3', nomLong: 'Lumière', noteMax: 20, coef: 2,
  competences: [{ code: 'RAI', nom: 'Raisonner', domaine: 'D4' }],
  exercices: [
    { titre: 'Ex1', description: 'Propagation', questions: [
      { titre: '1a', points: 1, competences: ['c1'] },
      { titre: '1b', points: 2.5, competences: ['C1', 'RAI'], description: 'Justifier' } ] },
    { titre: 'Ex2', questions: [ { titre: '2a', points: '3,5', competences: [] } ] },
  ],
};
function _importState() {
  setState({ classes: {}, eleves: {}, salles: {}, evaluations: {},
    competences: { cmp_C1: { id: 'cmp_C1', code: 'C1', name: 'Connaissances', domainId: 'D4' } },
    competenceDomains: { D4: { id: 'D4', code: 'D4', name: 'Systèmes' } } });
}
test('import éval C : analyse tolérante (bloc ```json, virgule décimale, total des points)', () => {
  _importState();
  const txt = 'Voici :\n```json\n' + JSON.stringify(_IMPORT_SAMPLE) + '\n```\nBonne correction';
  const r = get(`_evalImportParse(${JSON.stringify(txt)})`);
  assert.deepEqual(r.errors, []);
  assert.equal(r.spec.nomCourt, 'DS3');
  assert.equal(r.spec.coef, 2);
  assert.equal(r.spec.totalPoints, 7);
  assert.equal(r.spec.exercices[1].questions[0].points, 3.5);
});
test('import éval C : erreurs bloquantes nommées', () => {
  _importState();
  const bad = JSON.parse(JSON.stringify(_IMPORT_SAMPLE));
  bad.type = 'B'; delete bad.nomCourt; bad.exercices[0].questions[0].points = 0;
  const r = get(`_evalImportParse(${JSON.stringify(JSON.stringify(bad))})`);
  assert.equal(r.errors.length, 3);
  assert.ok(r.errors.some(e => e.includes('Ex1, question 1')));
  assert.ok(get(`_evalImportParse('pas de json')`).errors.length === 1);
});
test('import éval C : compétences connues (casse ignorée) et inconnues créées, structure posée', () => {
  _importState();
  ev(`globalThis.__sp = _evalImportParse(${JSON.stringify(JSON.stringify(_IMPORT_SAMPLE))}).spec;
      globalThis.__ev = { id:'e1', type:'C', miniNotes:[], exercices:[] };
      globalThis.__n = _evalImportApply(__ev, __sp);`);
  assert.equal(get('__n'), 1);
  const rai = get(`Object.values(S.competences).find(c => c.code === 'RAI')`);
  assert.equal(rai.name, 'Raisonner');
  assert.equal(rai.domainId, 'D4');
  const e = get('__ev');
  assert.equal(e.exercices.length, 2);
  assert.equal(e.exercices[0].name, 'Propagation');
  assert.equal(e.miniNotes.length, 3);
  assert.deepEqual(e.miniNotes[0].competenceIds, ['cmp_C1']);
  assert.deepEqual(e.miniNotes[1].competenceIds, ['cmp_C1', rai.id]);
  assert.equal(e.miniNotes[1].max, 2.5);
  assert.equal(e.miniNotes[1].name, 'Justifier');
  assert.equal(e.miniNotes[2].exerciceId, e.exercices[1].id);
  assert.equal(new Set(e.miniNotes.map(m => m.id)).size, 3, 'ids de questions uniques');
});
test('import éval C : la copie embarquée du format est identique à docs/format-import-evaluation.md', () => {
  const html = _fs.readFileSync(_path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const m = html.match(/<script type="text\/markdown" id="eval-import-spec">\n([\s\S]*?)<\/script>/);
  assert.ok(m, 'bloc eval-import-spec introuvable');
  const doc = _fs.readFileSync(_path.join(__dirname, '..', 'docs', 'format-import-evaluation.md'), 'utf8');
  assert.equal(m[1], doc, 'mettre à jour la copie embarquée dans plan de classe.html (ou le fichier docs)');
});
test('import éval D : poids, barème, bilan par exercice, compétence obligatoire', () => {
  _importState();
  ev(`S.evalPrefs = Object.assign({}, S.evalPrefs || {}, { nbLevels: 4 });`);
  const d = { type: 'D', nomCourt: 'DS4', bareme: [0, 1, 2, 3], bilanParExercice: true,
    exercices: [{ titre: 'Ex1', questions: [
      { titre: '1a', competences: ['C1'] },
      { titre: '1b', competences: [{ code: 'C1', poids: 2 }, 'RAI'] } ] }],
    competences: [{ code: 'RAI', nom: 'Raisonner' }] };
  const r = get(`_evalImportParse(${JSON.stringify(JSON.stringify(d))})`);
  assert.deepEqual(r.errors, []);
  assert.equal(r.spec.type, 'D');
  assert.deepEqual(r.spec.bareme, [0, 1, 2, 3]);
  assert.equal(r.spec.totalPoints, 12, 'max = (1 + 2 + 1) × 3');
  ev(`globalThis.__sp = _evalImportParse(${JSON.stringify(JSON.stringify(d))}).spec;
      globalThis.__ev = { id:'e2', type:'D', miniNotes:[], exercices:[] };
      _evalImportApply(globalThis.__ev, globalThis.__sp);`);
  const e = get('__ev');
  assert.equal(e.miniNotes[0].max, undefined, 'pas de points par question en D');
  assert.deepEqual(e.miniNotes[0].compWeights, {});
  assert.deepEqual(e.miniNotes[1].compWeights, { cmp_C1: 2 });
  // question sans compétence → erreur ; barème de mauvaise taille → avertissement
  const bad = JSON.parse(JSON.stringify(d));
  bad.exercices[0].questions[0].competences = []; bad.bareme = [0, 1, 2];
  const rb = get(`_evalImportParse(${JSON.stringify(JSON.stringify(bad))})`);
  assert.ok(rb.errors.some(x => x.includes('au moins une compétence')));
  assert.ok(rb.warnings.some(x => x.includes('3 valeur')));
});
test('import éval D : les points du sujet deviennent des poids (partage, points par compétence prioritaires)', () => {
  _importState();
  ev(`S.evalPrefs = Object.assign({}, S.evalPrefs || {}, { nbLevels: 4 });`);
  const d = { type: 'D', nomCourt: 'X', exercices: [{ titre: 'Ex1', questions: [
    { titre: 'a', points: 3, competences: ['C1', 'C3'] },                               // partage 1,5 / 1,5
    { titre: 'b', competences: [{ code: 'C1', points: 2 }, { code: 'C3', points: 1 }] }, // fixés par le sujet
    { titre: 'c', points: 4, competences: [{ code: 'C1', points: 1 }, 'C3', 'C2'] },     // reste 3 partagé
    { titre: 'd', competences: ['C2'] },                                                 // ni l'un ni l'autre → 1
    { titre: 'e', points: 0.5, competences: ['C1', 'C3'] },                              // 0,25 → ramené à 0,5
  ] }] };
  const r = get(`_evalImportParse(${JSON.stringify(JSON.stringify(d))})`);
  assert.deepEqual(r.errors, []);
  const w = r.spec.exercices[0].questions.map(q => q.weights);
  assert.deepEqual(w[0], { C1: 1.5, C3: 1.5 });
  assert.deepEqual(w[1], { C1: 2 });
  assert.deepEqual(w[2], { C3: 1.5, C2: 1.5 });
  assert.deepEqual(w[3], {});
  assert.deepEqual(w[4], { C1: 0.5, C3: 0.5 });
  assert.ok(r.warnings.some(x => x.includes('ramené')));
});

// ─────────────────────────────────────────────────────────────────────────────
// Bilans — bandeau de synthèse + filtres de lignes (v2.85.0)
// ─────────────────────────────────────────────────────────────────────────────
test('_bsynthHistBins : 5 tranches de 4 points, 20 dans la dernière, non-nombres ignorés', () => {
  assert.deepEqual(get('_bsynthHistBins([0, 3.9, 4, 10, 19.99, 20, null, NaN, "x"])'), [2, 1, 1, 0, 2]);
  assert.deepEqual(get('_bsynthHistBins([])'), [0, 0, 0, 0, 0]);
});
test('_bsynthNotes : drapeaux en baisse / sous 10 / sans remarque / mention', () => {
  setState({ classes: { C: { id: 'C', nom: 'C', eleves: ['a', 'b', 'c'], rooms: {} } }, eleves: {},
             evalPrefs: { periodMode: 'semestre' } });
  const r = get(`(() => {
    const o = { m: _computeStudentMeanForPeriod, r: _getBulletinRemarque, c: _getConseilActive };
    const prev = { a: 14, b: 12, c: 9 };   // S1
    _computeStudentMeanForPeriod = (cid, sid, per) => per === 'S1' ? prev[sid] : null;
    _getBulletinRemarque = (cid, sid) => sid === 'a' ? 'Bien.' : '';
    _getConseilActive = (cid, sid) => new Set(sid === 'b' ? ['cm_enc'] : []);
    try {
      const synth = [{ perCode: 'S2', studentMoy: new Map([['a', 15], ['b', 9.5], ['c', 8]]) }];
      const out = _bsynthNotes(S.classes.C, 'S2', ['a', 'b', 'c'], synth, undefined);
      const f = {}; for (const [sid, set] of out.flags) f[sid] = [...set].sort();
      return { f, chips: out.chips.map(c => [c.v, c.n ?? null]) };
    } finally { _computeStudentMeanForPeriod = o.m; _getBulletinRemarque = o.r; _getConseilActive = o.c; }
  })()`);
  assert.deepEqual(r.f.a, []);                                  // 15 ↑ depuis 14, remarque écrite
  assert.deepEqual(r.f.b, ['down', 'low', 'mention', 'norem']); // 12 → 9,5 : −2,5
  assert.deepEqual(r.f.c, ['low', 'norem']);                    // 9 → 8 : −1, pas « en baisse »
  assert.deepEqual(r.chips, [['all', null], ['norem', 2], ['down', 1], ['low', 2], ['mention', 1]]);
});
test('_bsynthGetFilter : « Tous » forcé en mode confidentiel', () => {
  ev(`localStorage.setItem('planClasse_bilanFilter_bilan', 'low')`);
  assert.equal(ev(`_bsynthGetFilter('bilan')`), 'low');
  ev(`_conf.on = true`);
  try { assert.equal(ev(`_bsynthGetFilter('bilan')`), 'all'); }
  finally { ev(`_conf.on = false; localStorage.removeItem('planClasse_bilanFilter_bilan')`); }
});

// ─────────────────────────────────────────────────────────────────────────────
// Jeux de couleurs des niveaux et des notes (v2.88.0)
// ─────────────────────────────────────────────────────────────────────────────
test('_colorSetColors : tailles 2..6, même ordre de progression jour/nuit', () => {
  for (const id of get('_colorSetDefs().map(x => x.id)')) {
    for (let nb = 2; nb <= 6; nb++) {
      const d = get(`_colorSetColors('${id}', ${nb}, false)`), n = get(`_colorSetColors('${id}', ${nb}, true)`);
      assert.equal(d.length, nb, id + nb); assert.equal(n.length, nb, id + nb);
      for (const c of d.concat(n)) assert.match(c, /^#[0-9a-f]{6}$/i, id);
    }
  }
  assert.deepEqual(get(`_colorSetColors('lsu', 3, false)`), ['#d43d39', '#f2c94c', '#2e7d32']);
});
test('migration : ancien mode auto → Classique ; couleurs classiques → Classique ; autres → Personnalisé', () => {
  const run = ep => { setState({ classes: {}, eleves: {}, evalPrefs: ep }); ev('migrateEvalDefaults()'); return get('S.evalPrefs'); };
  let ep = run({ nbLevels: 4, maitriseColorsAuto: true, maitriseColors: ['#a83232', '#b8782a', '#3f7a4e', '#3b5a8c'] });
  assert.equal(ep.colorSet, 'classic');
  assert.deepEqual(ep.maitriseColors, ['#dc2626', '#f59e0b', '#16a34a', '#2563eb']);   // copie stockée = jour
  ep = run({ nbLevels: 4, maitriseColorsAuto: false, maitriseColors: ['#dc2626', '#f59e0b', '#16a34a', '#2563eb'] });
  assert.equal(ep.colorSet, 'classic');
  ep = run({ nbLevels: 4, maitriseColorsAuto: false, maitriseColors: ['#111111', '#222222', '#333333', '#444444'] });
  assert.equal(ep.colorSet, 'custom');
  assert.equal(ep.maitriseColorsAuto, false);
  ep = run({ nbLevels: 4, noteThresholdsAuto: true });
  assert.equal(ep.noteColorSet, 'levels');
  ep = run({ nbLevels: 4, colorSet: 'blue', noteColorSet: 'cb' });
  assert.equal(ep.colorSet, 'blue'); assert.equal(ep.noteColorSet, 'cb');
  assert.deepEqual(ep.maitriseColors, get(`_colorSetColors('blue', 4, false)`));
});
test('_maitriseColors / _noteThresholdsEff : version nuit à l\'écran, jour quand demandée ; personnalisé inchangé', () => {
  setState({ classes: {}, eleves: {}, evalPrefs: { nbLevels: 4, colorSet: 'lsu', noteColorSet: 'levels', maitrisePoints: [5, 8, 15, 20] } });
  assert.deepEqual(get('_maitriseColors(S.evalPrefs, true)'), get(`_colorSetColors('lsu', 4, true)`));
  assert.deepEqual(get('_maitriseColors(S.evalPrefs, false)'), get(`_colorSetColors('lsu', 4, false)`));
  const th = get('_noteThresholdsEff(S.evalPrefs, true)');
  assert.deepEqual(th.map(t => t.max), [6.5, 11.5, 17.5, null]);
  assert.deepEqual(th.map(t => t.color), get(`_colorSetColors('lsu', 4, true)`));
  ev(`S.evalPrefs.colorSet = 'custom'; S.evalPrefs.maitriseColors = ['#010101','#020202','#030303','#040404']`);
  assert.deepEqual(get('_maitriseColors(S.evalPrefs, true)'), ['#010101', '#020202', '#030303', '#040404']);
});
test('jeux de couleurs : chaque couleur porte l\'encre sombre ou le blanc à 4,5:1', () => {
  const bad = get(`(() => {
    const out = [];
    for (const id of _colorSetDefs().map(x => x.id)) for (let nb = 2; nb <= 6; nb++) for (const dark of [false, true])
      for (const c of _colorSetColors(id, nb, dark)) {
        const h = c.slice(1), rgb = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16));
        const ink = [0x1a, 0x25, 0x2f];
        const r = _wcagContrast(rgb[0], rgb[1], rgb[2], ink[0], ink[1], ink[2]);
        const w = _wcagContrast(rgb[0], rgb[1], rgb[2], 255, 255, 255);
        if (Math.max(r, w) < 4.5) out.push(id + '/' + nb + (dark ? '/nuit ' : '/jour ') + c);
      }
    return out;
  })()`);
  assert.deepEqual(bad, []);
});

// ─────────────────────────────────────────────────────────────────────────────
// AESH par classe (v2.93.0)
// ─────────────────────────────────────────────────────────────────────────────
test('AESH : conversion d\'un fichier antérieur (réglage par salle) vers la classe', () => {
  setState({ classes: { C: { id: 'C', nom: 'C', eleves: ['a', 'b', 'c'], activeRoom: 'R1', rooms: {
      R1: { seating: {}, aeshCount: 1, aeshSeating: { 0: '0,1' }, aeshLinks: { 0: ['a'] } },
      R2: { seating: {}, aeshCount: 2, aeshSeating: { 1: '2,2' }, aeshLinks: { 0: ['a', 'b'], 1: ['c', 'zz'] } } } } },
    eleves: { a: { id: 'a' }, b: { id: 'b' }, c: { id: 'c' } }, salles: {} });
  ev(`_aeshMigrateClass(S.classes.C)`);
  const c = get('S.classes.C');
  assert.equal(c.aesh.length, 2);
  assert.deepEqual(c.aesh.map(a => a.sids), [['a', 'b'], ['c']]);          // union, sid inconnu écarté
  assert.deepEqual(c.rooms.R1.aeshSeating, { 0: '0,1' });                  // positions conservées par salle
  assert.deepEqual(c.rooms.R2.aeshSeating, { 1: '2,2' });
  assert.equal(c.rooms.R1.aeshCount, 2);                                   // copies alignées
  assert.deepEqual(c.rooms.R1.aeshLinks, { 0: ['a', 'b'], 1: ['c'] });
});
test('AESH : un élève n\'a qu\'une AESH ; suppression = positions décalées ; purge élève', () => {
  setState({ classes: { C: { id: 'C', nom: 'C', eleves: ['a', 'b'], activeRoom: 'R', rooms: { R: { seating: {}, aeshSeating: { 0: '0,0', 1: '0,1', 2: '0,2' } } },
      aesh: [{ id: 'x', nom: 'Mme <b>X\'Y</b>', sids: ['a'] }, { id: 'y', nom: '', sids: [] }, { id: 'z', nom: '', sids: ['b'] }] } },
    eleves: { a: { id: 'a' }, b: { id: 'b' } }, salles: {} });
  ev(`_aeshMigrateClass(S.classes.C)`);
  assert.equal(get('S.classes.C.aesh[0].nom'), 'Mme bX’Y/b');              // nom assaini
  ev(`_aeshSetLink(S.classes.C, 'a', 2)`);
  assert.deepEqual(get('S.classes.C.aesh.map(a => a.sids)'), [[], [], ['b', 'a']]);
  ev(`_aeshRemoveAt(S.classes.C, 1)`);
  assert.deepEqual(get('S.classes.C.rooms.R.aeshSeating'), { 0: '0,0', 1: '0,2' });
  assert.deepEqual(get('S.classes.C.rooms.R.aeshLinks'), { 0: [], 1: ['b', 'a'] });
  ev(`_purgeStudentRefs('a')`);
  assert.deepEqual(get('S.classes.C.aesh[1].sids'), ['b']);
  assert.equal(get(`aeshLabel(1, 2, S.classes.C)`), 'AESH2');
});

// ─────────────────────────────────────────────────────────────────────────────
// Export ENT (fenêtre « Résultats du devoir », v2.131.0) : une compétence JAMAIS remplie
// part VIDE, plus « 0 » (l'ENT y lisait un niveau zéro). Mais une compétence « non évaluée »
// — 0 tapé ou élève absent — part en « 0 », le code de MBN (v2.162.1 / v2.162.2, demande de
// l'utilisateur), et le favori « Vers MBN » reçoit 0.
// ─────────────────────────────────────────────────────────────────────────────
test('Export ENT : jamais rempli = case vide ; absent ou 0 tapé = « 0 » (non évalué)', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1', 's2', 's3', 's4'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'Alpha', prenom: 'a', classe_id: 'c1' }, s2: { id: 's2', nom: 'Beta', prenom: 'b', classe_id: 'c1' },
              s3: { id: 's3', nom: 'Gamma', prenom: 'c', classe_id: 'c1' }, s4: { id: 's4', nom: 'Delta', prenom: 'd', classe_id: 'c1' } },
    salles: {}, competences: { k1: { id: 'k1', code: 'K1' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], meanRule: 'arithmetic', codeAbsent: 'A', codeNonNote: 'NN' },
    evaluations: { e1: { id: 'e1', type: 'B', nomCourt: 'E', classIds: ['c1'], noteMax: 20, weighting: 'equal',
      passations: [{ id: 'p1', code: 'P1', date: '2026-01-05', competenceIds: ['k1'], niveaux: { s1: { k1: 3 }, s2: { k1: 'A' }, s4: { k1: 0 } } }] } },
  });
  ev(`_renduState.evalId = 'e1'; _renduState.classId = 'c1'; _evalExportColsState = { note: true, comps: true, remarque: false };`);
  const rows = get(`_evalExportToTSV(S.evaluations.e1).split('\\n')`).slice(1).map(l => l.split('\t'));
  const by = Object.fromEntries(rows.map(r => [r[0], r]));
  assert.equal(rows.length, 4);
  assert.equal(by['ALPHA a'][2], '3', 'niveau saisi');
  assert.equal(by['BETA b'][1], 'A', 'absent : note A');
  assert.equal(by['BETA b'][2], '0', 'absent → non évalué « 0 »');
  assert.equal(by['DELTA d'][2], '0', '0 tapé → « 0 »');
  assert.equal(by['GAMMA c'][2], '', 'jamais rempli → case vide, pas 0');
  const mbn = JSON.parse(ev(`JSON.stringify(_mbnPayload(S.evaluations.e1).eleves.map(e => [e.nom, e.comps]))`));
  const m = Object.fromEntries(mbn);
  assert.deepEqual(m.Alpha, { K1: 3 });
  assert.deepEqual(m.Beta, {}, 'absente à TOUT le devoir : motif Abs, MBN verrouille ses compétences → aucun 0 envoyé');
  assert.deepEqual(m.Delta, { K1: 0 });
  assert.deepEqual(m.Gamma, {}, 'jamais rempli : rien envoyé à MBN');
});

test('Vers MBN : élève sous motif (absent ou non noté à tout le devoir) — aucun 0, types C et D', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1', 's2', 's3'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'Alpha', prenom: 'a', classe_id: 'c1' }, s2: { id: 's2', nom: 'Beta', prenom: 'b', classe_id: 'c1' },
              s3: { id: 's3', nom: 'Gamma', prenom: 'c', classe_id: 'c1' } },
    salles: {}, competences: { k1: { id: 'k1', code: 'K1' }, k2: { id: 'k2', code: 'K2' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], meanRule: 'arithmetic', codeAbsent: 'A', codeNonNote: 'NN' },
    evaluations: { e1: { id: 'e1', type: 'C', nomCourt: 'E', classIds: ['c1'], noteMax: 20,
      miniNotes: [{ id: 'm1', max: 4, competenceIds: ['k1'] }, { id: 'm2', max: 4, competenceIds: ['k2'] }],
      notes: { s1: { values: { m1: 'A', m2: 3 } }, s2: { values: { m1: 'A', m2: 'A' } }, s3: { values: { m1: 'NN', m2: 'NN' } } } } },
  });
  ev(`_renduState.evalId = 'e1'; _renduState.classId = 'c1';`);
  const P = JSON.parse(ev(`JSON.stringify(_mbnPayload(S.evaluations.e1).eleves.map(e => [e.nom, { m: e.motif, c: e.comps }]))`));
  const m = Object.fromEntries(P);
  assert.equal(m.Alpha.m, null); assert.equal(m.Alpha.c.K1, 0, 'absent à une seule question : 0 sur sa compétence');
  assert.equal(m.Beta.m, 'Abs'); assert.deepEqual(m.Beta.c, {}, 'absent partout : rien');
  assert.equal(m.Gamma.m, 'NoN'); assert.deepEqual(m.Gamma.c, {}, 'non noté partout : rien');
  // Type D : même règle (niveaux A sur toutes les questions).
  ev(`const e = S.evaluations.e1; e.type = 'D';
      e.notes = { s1: { levels: { m1: { k1: 'A' }, m2: { k2: 3 } } }, s2: { levels: { m1: { k1: 'A' }, m2: { k2: 'A' } } } };`);
  const D = Object.fromEntries(JSON.parse(ev(`JSON.stringify(_mbnPayload(S.evaluations.e1).eleves.map(e => [e.nom, { m: e.motif, c: e.comps }]))`)));
  assert.equal(D.Alpha.c.K1, 0, 'type D, absent à une question : 0');
  assert.equal(D.Beta.m, 'Abs', 'type D, absent partout : motif');
  assert.deepEqual(D.Beta.c, {}, 'type D sous motif : aucun 0');
  // Le favori ne pose pas non plus de 0 sous motif (filet pour un ancien presse-papiers).
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  assert.match(html, /if \(a\.motif \|\| sel\.disabled \|\| sel\.readOnly\) continue;/);
});

test('Non évalué (MBN 0) : absence dans une question de type C, niveau ≥ 1 ailleurs l\'emporte', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'Alpha', prenom: 'a', classe_id: 'c1' } },
    salles: {}, competences: { k1: { id: 'k1', code: 'K1' }, k2: { id: 'k2', code: 'K2' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], meanRule: 'arithmetic', codeAbsent: 'A', codeNonNote: 'NN' },
    evaluations: { e1: { id: 'e1', type: 'C', nomCourt: 'E', classIds: ['c1'], noteMax: 20,
      miniNotes: [{ id: 'm1', max: 4, competenceIds: ['k1'] }, { id: 'm2', max: 4, competenceIds: ['k2'] }],
      notes: { s1: { values: { m1: 'A', m2: 3 } } } } },
  });
  assert.equal(ev(`_evalCompExplicitZero(S.evaluations.e1, 's1', 'k1')`), true, 'question absente → non évalué');
  assert.equal(ev(`_evalCompExplicitZero(S.evaluations.e1, 's1', 'k2')`), false, 'pas d\'absence sur K2');
  assert.ok(ev(`_evalStudentCompetenceLevel(S.evaluations.e1, 's1', 'k2')`) > 0, 'K2 a un niveau');
});

test('Non évalué (MBN 0) : élève arrivée en cours d\'année — compétences des passations d\'avant son arrivée', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: 'A', eleves: ['s1', 's2'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'Alpha', prenom: 'a', classe_id: 'c1' },
              s2: { id: 's2', nom: 'Beta', prenom: 'b', classe_id: 'c1', arrivalDate: '2026-01-12' } },
    salles: {}, competences: { k1: { id: 'k1', code: 'K1' }, k2: { id: 'k2', code: 'K2' }, k3: { id: 'k3', code: 'K3' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], meanRule: 'arithmetic', codeAbsent: 'A', codeNonNote: 'NN' },
    evaluations: {
      eB: { id: 'eB', type: 'B', nomCourt: 'B', classIds: ['c1'], noteMax: 20, weighting: 'equal', passations: [
        { id: 'p1', code: 'P1', date: '2025-10-13', competenceIds: ['k1', 'k2'], niveaux: { s1: { k1: 3, k2: 2 } } },
        { id: 'p2', code: 'P2', date: '2026-02-02', competenceIds: ['k1', 'k3'], niveaux: { s1: { k1: 3, k3: 4 }, s2: { k1: 2 } } }] },
      eA: { id: 'eA', type: 'A', nomCourt: 'A', classIds: ['c1'], noteMax: 20, miniNotes: [
        { id: 'm1', max: 4, date: '2025-10-13', competenceIds: ['k2'] },
        { id: 'm2', max: 4, date: '2026-02-02', competenceIds: ['k1'] }],
        notes: { s1: { values: { m1: 3, m2: 3 } }, s2: { values: { m2: 2 } } } },
    },
  });
  ev(`_renduState.classId = 'c1';`);
  const comps = (id) => Object.fromEntries(JSON.parse(ev(`JSON.stringify(_mbnPayload(S.evaluations.${id}).eleves.map(e => [e.nom, e.comps]))`)));
  const b = comps('eB');
  assert.deepEqual(b.Beta, { K1: 2, K2: 0 }, 'K2 seulement avant son arrivée → 0 ; K3 jamais rempli après son arrivée → rien');
  assert.deepEqual(b.Alpha, { K1: 3, K2: 2, K3: 4 });
  const a = comps('eA');
  assert.deepEqual(a.Beta, { K1: 2, K2: 0 }, 'type A : mini-note datée avant son arrivée → 0');
});

test('Réunions parents-profs : créneaux, purge d\'un élève et d\'une classe, nettoyage au chargement', () => {
  // Le modèle de l'établissement : 16h35 → 19h30, de 5 en 5 = 36 créneaux sur deux colonnes de 18.
  const times = JSON.parse(ev(`JSON.stringify(_reuTimes({ first: '16:35', last: '19:30', step: 5 }))`));
  assert.equal(times.length, 36);
  assert.equal(times[0], '16:35'); assert.equal(times[17], '18:00'); assert.equal(times[35], '19:30');
  assert.equal(ev(`_reuTimes({ first: '17:00', last: '18:00', step: 10 }).length`), 7);
  assert.equal(ev(`_reuTimes({ first: '18:00', last: '17:00', step: 5 }).length`), 0);
  // Dernier rendez-vous qui ne tombe pas sur la grille : on s'arrête avant.
  assert.equal(ev(`_reuTimes({ first: '16:30', last: '16:52', step: 10 }).slice(-1)[0]`), '16:50');
  ev(`S.classes = { c1: { id: 'c1', nom: '3A', eleves: ['e1', 'e2'], rooms: {} }, c2: { id: 'c2', nom: '3B', eleves: ['e3'], rooms: {} } };
      S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1' }, e2: { id: 'e2', nom: 'Deux', prenom: 'B', classe_id: 'c1' }, e3: { id: 'e3', nom: 'Trois', prenom: 'C', classe_id: 'c2' } };
      S.reunions = { r1: { id: 'r1', date: '2026-11-03', first: '16:35', last: '19:30', step: 5, classIds: ['c1', 'c2'],
        slots: { '16:35': { sid: 'e1' }, '16:40': { sid: 'e1' }, '16:45': { sid: 'e2', note: 'venue de la mère' } },
        bilans: { e1: 'à dire', e2: 'à dire aussi' } } };`);
  assert.equal(ev(`_reuAutoTitle(['c1','c2'])`), 'Niveau 3ème');
  assert.deepEqual(JSON.parse(ev(`JSON.stringify([..._reuBooked(S.reunions.r1).get('e1')])`)), ['16:35', '16:40']);
  ev(`_purgeStudentRefs('e1')`);
  assert.deepEqual(JSON.parse(ev(`JSON.stringify(Object.keys(S.reunions.r1.slots))`)), ['16:45']);
  assert.deepEqual(JSON.parse(ev(`JSON.stringify(Object.keys(S.reunions.r1.bilans))`)), ['e2'], 'le mini bilan de l\'élève supprimé part avec lui');
  ev(`_purgeClassRefs('c2')`);
  assert.deepEqual(JSON.parse(ev(`JSON.stringify(S.reunions.r1.classIds)`)), ['c1']);
});

test('Réunions parents-profs : parent sans rendez-vous intercalé entre deux créneaux', () => {
  ev(`S.classes = { c1: { id: 'c1', nom: '3A', eleves: ['e1', 'e2', 'e3'], rooms: {} } };
      S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1' }, e2: { id: 'e2', nom: 'Deux', prenom: 'B', classe_id: 'c1' }, e3: { id: 'e3', nom: 'Trois', prenom: 'C', classe_id: 'c1' } };
      S.reunions = { r1: { id: 'r1', date: '2026-11-03', first: '17:00', last: '17:20', step: 5, classIds: ['c1'], pauses: ['17:15'],
        slots: { '17:00': { sid: 'e1' }, '17:05': { sid: 'e2' } } } };`);
  const key = t => JSON.parse(ev(`JSON.stringify(_reuWalkKey(S.reunions.r1, '${t}'))`));
  assert.deepEqual(key('17:10'), { t: '17:10', x: false }, 'créneau libre de la grille : rendez-vous ordinaire');
  assert.deepEqual(key('17:15'), { t: '17:15', x: false }, 'la pause cède');
  assert.deepEqual(key('17:03'), { t: '17:03', x: true }, 'entre deux rendez-vous : heure intercalée');
  assert.deepEqual(key('17:05'), { t: '17:06', x: true }, 'créneau pris : minute libre suivante');
  assert.equal(key('25:00'), null);
  ev(`S.reunions.r1.slots['17:03'] = { sid: 'e3', note: '', st: '', x: true }`);
  assert.deepEqual(JSON.parse(ev(`JSON.stringify(_reuAllTimes(S.reunions.r1))`)), ['17:00', '17:03', '17:05', '17:10', '17:15', '17:20']);
  assert.deepEqual(JSON.parse(ev(`JSON.stringify(_reuTimes(S.reunions.r1))`)), ['17:00', '17:05', '17:10', '17:15', '17:20'], 'la feuille imprimée garde sa grille');
});

test('Historique : corriger une entrée (oubli ↔ travail non fait, date) suit les compteurs', () => {
  ev(`S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1', oublis: 2, non_travail: 1,
        history: [{ ts: 1000, type: 'oubli' }, { ts: 2000, type: 'oubli' }, { ts: 3000, type: 'nt' }, { ts: 4000, type: 'rappel_fait', label: 'carnet' }] } };`);
  const st = () => JSON.parse(ev(`JSON.stringify({ o: S.eleves.e1.oublis, n: S.eleves.e1.non_travail, h: S.eleves.e1.history.map(h => h.type + '@' + h.ts) })`));
  assert.equal(ev(`_histApplyEdit(S.eleves.e1, 0, 'nt', 5000)`), true);
  assert.deepEqual(st(), { o: 1, n: 2, h: ['nt@5000', 'oubli@2000', 'nt@3000', 'rappel_fait@4000'] });
  assert.equal(ev(`_histApplyEdit(S.eleves.e1, 3, 'oubli', 4000)`), false, 'un rappel traité ne devient pas un oubli');
  assert.equal(ev(`_histApplyEdit(S.eleves.e1, 3, 'rappel_fait', 6000)`), true, 'mais sa date se corrige');
  assert.equal(ev(`_histApplyEdit(S.eleves.e1, 'new', 'oubli', 7000)`), true);
  assert.deepEqual(st(), { o: 2, n: 2, h: ['nt@5000', 'oubli@2000', 'nt@3000', 'rappel_fait@6000', 'oubli@7000'] });
  assert.equal(ev(`_histApplyEdit(S.eleves.e1, 1, 'oubli', NaN)`), false);
});

test('Moyenne affichée : arrondie comme le Bilan des notes (Arrondi de la moyenne)', () => {
  ev(`S.evalPrefs.meanGranularity = 0.5`);
  assert.equal(ev(`_fmtMean(12.3)`), '12,5');
  assert.equal(ev(`_fmtMean(12.2)`), '12');
  ev(`S.evalPrefs.meanGranularity = 1`);
  assert.equal(ev(`_fmtMean(12.6)`), '13');
  ev(`S.evalPrefs.meanGranularity = 0`);
  assert.equal(ev(`_fmtMean(12.345)`), '12,35', 'toutes décimales : deux chiffres, comme _fmtNote');
  assert.equal(ev(`_fmtMean(null)`), '—');
  ev(`S.evalPrefs.meanGranularity = 0.01`);
});

test('Réunions parents-profs : toute fonction appelée depuis les gestionnaires du module existe', () => {
  // Régression v2.135.2 : un bloc retiré trop largement avait emporté _reuTogglePause,
  // appelée par le clic droit (pause) — ReferenceError au clic, rien ne le signalait avant.
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const names = new Set([...src.matchAll(/\b(_reu[A-Za-z0-9_]*)\s*\(/g)].map(m => m[1]));
  const missing = [...names].filter(n => ev(`typeof ${n}`) !== 'function');
  assert.deepEqual(missing, [], 'fonctions appelées mais non définies : ' + missing.join(', '));
});

test('Fichier pour un collègue : code autonome valide, sans </script>, et données réduites à nom / prénom / classe', () => {
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const js = /<script type="text\/plain" id="rdv-standalone-js">([\s\S]*?)<\/script>/.exec(html);
  const css = /<script type="text\/plain" id="rdv-standalone-css">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(js && css, 'les deux modèles du fichier autonome doivent être présents');
  new vm.Script(js[1]);   // lève si le code ne se compile pas
  assert.ok(!/<\/script/i.test(js[1]) && !/<!--/.test(js[1]), 'le code embarqué ne doit contenir ni </script ni <!--');
  ev(`S.classes = { c1: { id: 'c1', nom: '6A', eleves: ['e1', 'e2'], rooms: {} }, c2: { id: 'c2', nom: '6B', eleves: ['e3'], rooms: {} } };
      S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1', ppre: true, notes: 'santé', oublis: 4 },
                   e2: { id: 'e2', nom: 'Deux', prenom: 'B', classe_id: 'c1', departureDate: '2000-01-01' },
                   e3: { id: 'e3', nom: 'Trois', prenom: 'C', classe_id: 'c2' } };
      _rex = { cls: new Set(['c1']), photos: false, reus: new Set(), added: {} };`);
  const st = JSON.parse(ev('JSON.stringify(_rexStudents())'));
  assert.deepEqual(Object.keys(st), ['e1'], 'seulement les élèves présents des classes cochées');
  assert.deepEqual(Object.keys(st.e1).sort(), ['cls', 'nom', 'prenom'], 'rien d\'autre que nom, prénom, classe');
});

test('Fichier pour un collègue : parent sans rendez-vous, mêmes règles que le logiciel ; la discipline ne se recopie pas', () => {
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const js = /<script type="text\/plain" id="rdv-standalone-js">([\s\S]*?)<\/script>/.exec(html)[1];
  const fn = n => { const m = new RegExp('^function ' + n + '\\(.*$', 'm').exec(js); assert.ok(m, n + ' doit exister, sur une ligne, dans le code autonome'); return m[0]; };
  const box = {};
  vm.runInNewContext(['mins', 'tOf', 'times', 'allTimes', 'walkKey'].map(fn).join('\n') + '\nthis.times = times; this.allTimes = allTimes; this.walkKey = walkKey;', box);
  const r = { first: '17:00', last: '17:20', step: 5, pauses: ['17:15'], slots: { '17:00': { sid: 'e1' }, '17:05': { sid: 'e2' } } };
  const key = t => JSON.parse(JSON.stringify(box.walkKey(r, t)));
  assert.deepEqual(key('17:10'), { t: '17:10', x: false }, 'créneau libre de la grille : rendez-vous ordinaire');
  assert.deepEqual(key('17:15'), { t: '17:15', x: false }, 'la pause cède');
  assert.deepEqual(key('17:03'), { t: '17:03', x: true }, 'entre deux rendez-vous : heure intercalée');
  assert.deepEqual(key('17:05'), { t: '17:06', x: true }, 'créneau pris : minute libre suivante');
  assert.equal(box.walkKey(r, '25:00'), null);
  assert.equal(box.walkKey(r, ''), null);
  r.slots['17:03'] = { sid: 'e3', note: '', st: '', x: true };
  assert.deepEqual([...box.allTimes(r)], ['17:00', '17:03', '17:05', '17:10', '17:15', '17:20'], 'la soirée compte les intercalés, dans l\'ordre');
  assert.deepEqual([...box.times(r)], ['17:00', '17:05', '17:10', '17:15', '17:20'], 'la feuille imprimée garde sa grille');
  assert.ok(/var lost = r \? Object\.keys\(r\.slots\)\.filter\(function \(t\) \{ return ts\.indexOf\(t\) < 0 && !r\.slots\[t\]\.x; \}\)/.test(js), 'changer les horaires ne doit pas effacer les parents intercalés');
  // Un professeur peut enseigner le français à un niveau et les LCA à un autre : la discipline d'une réunion n'est jamais écrite dans une autre.
  assert.ok(!/x\.discipline\s*=/.test(js), 'la discipline ne se recopie pas d\'une réunion à l\'autre');
  assert.ok(/if \(!x\.prof\) x\.prof = nr\.prof;/.test(js), 'le nom, lui, est repris');
});

test('Réunions, vue du soir : l\'horloge ne tourne que sur cette vue ; « prochain » et le créneau en cours suivent l\'heure', () => {
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  assert.ok(/<h2>🤝 Réunions parents-professeurs<\/h2><span id="reu-clock"[^>]* hidden>/.test(html), 'à côté du titre de l\'onglet, hors de #reu-wrap, masquée au départ');
  // Centrée entre le titre et les boutons : trois marges automatiques la décaleraient au premier tiers.
  assert.ok(/\.reu-clock\{margin:0 auto;/.test(html) && /\.reu-clock:not\(\[hidden\]\) \+ #reu-sh-right\{margin-left:0\}/.test(html), 'centrée dans l\'espace vide, deux marges automatiques seulement');
  ev(`S.classes = { c1: { id: 'c1', nom: '3A', eleves: ['e1', 'e2'], rooms: {} } };
      S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1' }, e2: { id: 'e2', nom: 'Deux', prenom: 'B', classe_id: 'c1' } };
      S.reunions = { r1: { id: 'r1', titre: 'Niveau 3ème', date: todayKey(), first: '17:00', last: '17:20', step: 5, classIds: ['c1'], pauses: [], bilans: {},
        slots: { '17:00': { sid: 'e1', note: '', st: 'vu' }, '17:10': { sid: 'e2', note: '', st: '' } } } };
      _reu.parent = false;`);
  const txt = hm => ev(`(() => { const o = _hhmmOf; _hhmmOf = () => '${hm}'; try { return _reuSoirNowTxt(S.reunions.r1); } finally { _hhmmOf = o; } })()`);
  assert.equal(txt('17:07'), 'prochain : 17h10 DEUX B (dans 3 min)', 'plus de « il est » : l\'heure est dans l\'horloge');
  assert.equal(txt('17:10'), 'prochain : 17h10 DEUX B');
  assert.equal(txt('17:12'), 'prochain : 17h10 DEUX B (en retard de 2 min)');
  assert.equal(txt('17:15'), '', 'créneau passé : plus de prochain');
  ev(`_reu.parent = true`);
  assert.equal(txt('17:07'), '', 'Écran parent : le nom du prochain ne s\'affiche pas');
  ev(`_reu.parent = false`);
  assert.equal(ev(`_reuSlotIsNow(S.reunions.r1, '17:10', 17 * 60 + 14)`), true);
  assert.equal(ev(`_reuSlotIsNow(S.reunions.r1, '17:10', 17 * 60 + 15)`), false, 'le créneau s\'arrête à la fin de sa durée');
  const clock = JSON.parse(ev(`(() => {
    const el = { hidden: true, innerHTML: '', dataset: {}, children: [], setAttribute() {} }, g = document.getElementById, out = {};
    document.getElementById = id => id === 'reu-clock' ? el : id === 'tab-reunions' ? { classList: { contains: () => true } } : g.call(document, id);
    try {
      _reu.id = 'r1'; _reu.view = 'soir'; _reuClockTick(); out.soir = [el.hidden, el.innerHTML.replace(/<[^>]+>/g, '')];
      _reu.view = 'prep'; _reuClockTick(); out.prep = [el.hidden, el.dataset.txt === undefined];   // ce second appel annule aussi le minuteur du premier
    } finally { document.getElementById = g; _reu.id = null; _reu.view = 'list'; }
    return JSON.stringify(out);
  })()`));
  assert.equal(clock.soir[0], false, 'visible sur la vue du soir');
  assert.match(clock.soir[1], /^\d\d:\d\d:\d\d$/, 'heures, minutes, secondes');
  assert.deepEqual(clock.prep, [true, true], 'masquée sur les autres vues, et au retour l\'heure se pose sans rouler');
  // Rouleau : seuls les chiffres qui changent roulent, et l'animation ne touche que transform.
  const rolled = JSON.parse(ev(`(() => {
    const el = { innerHTML: '', dataset: { txt: '08:17:59' }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, children: Array.from({ length: 8 }, () => ({ innerHTML: '' })) };
    _reuClockPaint(el, '08:18:00');
    const once = el.children.map(c => c.innerHTML), label = el.attrs['aria-label'];
    el.children.forEach(c => { c.innerHTML = 'inchangé'; });
    _reuClockPaint(el, '08:18:00');
    return JSON.stringify({ once, label, again: el.children.every(c => c.innerHTML === 'inchangé') });
  })()`));
  assert.deepEqual(rolled.once.map((h, i) => h ? i : -1).filter(i => i >= 0), [4, 6, 7], '08:17:59 → 08:18:00 : trois chiffres roulent, pas les autres');
  assert.equal(rolled.once[4], '<span class="out">7</span><span class="in">8</span>', 'l\'ancien part, le nouveau arrive');
  assert.equal(rolled.label, 'Heure actuelle : 08:18:00', 'le nom accessible suit l\'heure');
  assert.equal(rolled.again, true, 'même heure : rien n\'est réécrit, donc rien ne rejoue');
  assert.ok(/@keyframes reuRollIn\{from\{transform:translateY\(100%\)\}\}/.test(html) && /@keyframes reuRollOut\{to\{transform:translateY\(-100%\)\}\}/.test(html), 'rien que du transform : aucun recalcul de la page');
  assert.ok(/@media \(prefers-reduced-motion:reduce\)\{\.reu-d>\.in\{animation:none\}/.test(html), 'coupé si le système demande de réduire les animations');
  assert.ok(/\.reu-clock\[hidden\]\{display:none\}/.test(html), 'display:inline-flex ne doit pas faire réapparaître l\'horloge masquée');
  // La date, les autres jours.
  ev(`S.reunions.r1.date = '2020-01-06'`);
  assert.match(txt('17:07'), /janvier 2020/);
  assert.equal(ev(`_reuSlotIsNow(S.reunions.r1, '17:10', 17 * 60 + 12)`), false, 'pas de créneau en cours un autre jour');
});

test('Réunions, fichier du collègue : la même horloge, et le même « prochain » que dans le logiciel', () => {
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const js = /<script type="text\/plain" id="rdv-standalone-js">([\s\S]*?)<\/script>/.exec(html)[1];
  assert.ok(/\+ \(V\.view === 'soir' && cur\(\) \? clockSpan\(\) : '<span style="margin-left:auto"><\/span>'\)/.test(js), 'dans l\'espace vide de l\'en-tête, sur la vue du soir seulement');
  assert.ok(/\.clock\{margin:0 auto;/.test(html), 'centrée dans cet espace');
  assert.ok(/\n  clockTick\(\);\n\}\n/.test(js), 'render relance l\'horloge');
  assert.ok(!/'il est '/.test(js), 'plus de « il est » figé : l\'heure est dans l\'horloge');
  const fn = n => { const m = new RegExp('^function ' + n + '\\(.*$', 'm').exec(js); assert.ok(m, n + ' doit exister, sur une ligne'); return m[0]; };
  const code = ['mins', 'tOf', 'fmt', 'times', 'allTimes', 'dateLong', 'stu', 'nameTxt', 'today', 'clockTxt', 'slotIsNow', 'soirNowTxt'].map(fn).join('\n');
  ev(`S.classes = { c1: { id: 'c1', nom: '3A', eleves: ['e1', 'e2', 'e3'], rooms: {} } };
      S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1' }, e2: { id: 'e2', nom: 'Deux', prenom: 'B', classe_id: 'c1' }, e3: { id: 'e3', nom: 'Trois', prenom: 'C', classe_id: 'c1' } };
      S.reunions = { r1: { id: 'r1', titre: 'Niveau 3ème', date: todayKey(), first: '17:00', last: '17:20', step: 5, classIds: ['c1'], pauses: [], bilans: {},
        slots: { '17:00': { sid: 'e1', note: '', st: 'vu' }, '17:03': { sid: 'e3', note: '', st: '', x: true }, '17:10': { sid: 'e2', note: '', st: '' } } } };
      _reu.parent = false;`);
  const D = { eleves: JSON.parse(ev('JSON.stringify(S.eleves)')) };
  const compare = hm => {
    const r = JSON.parse(ev('JSON.stringify(S.reunions.r1)')), box = { D, r, hm };
    vm.runInNewContext(code + `\nfunction hhmm() { return hm; }\nthis.out = soirNowTxt(r);\nthis.now = ['17:03', '17:05', '17:10'].filter(function (t) { return slotIsNow(r, t, mins(hm)); });`, box);
    const logiciel = ev(`(() => { const o = _hhmmOf; _hhmmOf = () => '${hm}'; try { return _reuSoirNowTxt(S.reunions.r1); } finally { _hhmmOf = o; } })()`);
    assert.equal(box.out, logiciel, `à ${hm} : même texte que le logiciel`);
    const nowM = +hm.slice(0, 2) * 60 + +hm.slice(3);
    const logicielNow = JSON.parse(ev(`JSON.stringify(['17:03', '17:05', '17:10'].filter(t => _reuSlotIsNow(S.reunions.r1, t, ${nowM})))`));
    assert.deepEqual(JSON.parse(JSON.stringify(box.now)), logicielNow, `à ${hm} : même créneau en cours que le logiciel`);
    return box.out;
  };
  assert.equal(compare('16:50'), 'prochain : 17h03 TROIS C (dans 13 min)');
  assert.equal(compare('17:06'), 'prochain : 17h03 TROIS C (en retard de 3 min)');
  assert.equal(compare('17:10'), 'prochain : 17h10 DEUX B');
  assert.equal(compare('17:15'), '');
  ev(`S.reunions.r1.date = '2020-01-06'`);
  assert.match(compare('17:07'), /janvier 2020/, 'un autre jour : la date');
  const box = {};
  vm.runInNewContext(fn('hhmm') + '\n' + fn('clockTxt') + `\nthis.out = clockTxt(new Date(2026, 10, 20, 7, 5, 9));`, box);
  assert.equal(box.out, '07:05:09', 'heures, minutes, secondes, sur deux chiffres');
  // Rouleau : les mêmes chiffres roulent que dans le logiciel.
  const paint = { };
  vm.runInNewContext(fn('clockPaint') + `
    var attrs = { 'data-txt': '08:17:59' }, el = { getAttribute: function (k) { return attrs[k]; }, setAttribute: function (k, v) { attrs[k] = v; }, children: [] };
    for (var i = 0; i < 8; i++) el.children.push({ innerHTML: '' });
    clockPaint(el, '08:18:00');
    this.out = JSON.stringify({ cells: el.children.map(function (c) { return c.innerHTML; }), label: attrs['aria-label'] });`, paint);
  const logicielPaint = ev(`(() => { const el = { dataset: { txt: '08:17:59' }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, children: Array.from({ length: 8 }, () => ({ innerHTML: '' })) };
    _reuClockPaint(el, '08:18:00'); return JSON.stringify({ cells: el.children.map(c => c.innerHTML), label: el.attrs['aria-label'] }); })()`);
  assert.deepEqual(JSON.parse(paint.out), JSON.parse(logicielPaint), 'mêmes chiffres, même nom accessible');
  assert.ok(/@keyframes clkIn\{from\{transform:translateY\(100%\)\}\}/.test(html) && /@keyframes clkOut\{to\{transform:translateY\(-100%\)\}\}/.test(html), 'rien que du transform');
  assert.ok(/@media \(prefers-reduced-motion:reduce\)\{\.clk-d>\.in\{animation:none\}/.test(html), 'coupé si le système demande de réduire les animations');
});

test('Réunions : un parent sans rendez-vous est coché Vu d\'office ; le compte rendu reprend les rendez-vous et les notes', () => {
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const js = /<script type="text\/plain" id="rdv-standalone-js">([\s\S]*?)<\/script>/.exec(html)[1];
  ev(`S.classes = { c1: { id: 'c1', nom: '3A', eleves: ['e1', 'e2', 'e3', 'e4', 'e5'], rooms: {} } };
      S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1' }, e2: { id: 'e2', nom: 'Deux', prenom: 'B', classe_id: 'c1' }, e3: { id: 'e3', nom: 'Trois', prenom: 'C', classe_id: 'c1' },
                   e4: { id: 'e4', nom: 'Quatre', prenom: 'D', classe_id: 'c1' }, e5: { id: 'e5', nom: 'Cinq', prenom: 'E', classe_id: 'c1' } };
      S.reunions = { r1: { id: 'r1', titre: 'Niveau 3ème', date: '2026-11-03', first: '17:00', last: '17:20', step: 5, classIds: ['c1'], pauses: [], bilans: {},
        slots: { '17:00': { sid: 'e1', note: ' Note un ', st: 'vu' }, '17:05': { sid: 'e1', note: 'Suite', st: '' }, '17:10': { sid: 'e2', note: '', st: 'absent' }, '17:20': { sid: 'e4', note: '', st: '' } } } };
      const _gebi = document.getElementById; document.getElementById = () => ({ value: '', innerHTML: '', textContent: '', style: {}, dataset: {}, focus() {}, remove() {}, setAttribute() {}, getAttribute() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} } });
      try { _reu.id = 'r1'; _reu.wkT = '17:03'; _reuWkPick('e3');
            _reu.wkT = '17:15'; _reuWkPick('e5'); } finally { document.getElementById = _gebi; }`);
  const slot = t => JSON.parse(ev(`JSON.stringify(S.reunions.r1.slots['${t}'])`));
  assert.deepEqual([slot('17:03').st, slot('17:03').x], ['vu', true], 'intercalé : Vu d\'office');
  assert.deepEqual([slot('17:15').st, slot('17:15').x], ['vu', undefined], 'sur un créneau libre de la grille : Vu d\'office aussi');
  assert.ok((js.match(/st: 'vu'/g) || []).length === 2, 'le fichier des collègues aussi, dans ses deux branches');
  const rows = JSON.parse(ev('JSON.stringify(_reuReportRows(S.reunions.r1))'));
  assert.deepEqual(rows, [
    { sid: 'e1', ts: ['17:00', '17:05'], st: 'vu', x: false, note: 'Note un\nSuite' },
    { sid: 'e3', ts: ['17:03'], st: 'vu', x: true, note: '' },
    { sid: 'e2', ts: ['17:10'], st: 'absent', x: false, note: '' },
    { sid: 'e5', ts: ['17:15'], st: 'vu', x: false, note: '' },
    { sid: 'e4', ts: ['17:20'], st: '', x: false, note: '' },
  ], 'un élève par ligne, dans l\'ordre, créneaux réunis et toutes ses notes reprises');
  // Mini bilans imprimés : la note de chaque créneau de l'élève, pas seulement celle du premier.
  ev(`globalThis.__pa = { innerHTML: '', style: {} }; window.print = () => {};
      { const _g = document.getElementById; document.getElementById = id => id === 'pa' ? globalThis.__pa : _g.call(document, id);
        try { printReunionBilans(); } finally { document.getElementById = _g; } }`);
  const paBil = ev('globalThis.__pa.innerHTML');
  assert.ok(paBil.includes('Note un') && paBil.includes('Suite'), 'mini bilans : les notes des deux créneaux de l\'élève');
  assert.ok(!/r\.slots\[ts\[0\]\]/.test(js), 'mini bilans du fichier des collègues : pas seulement le premier créneau');
  // Même résultat dans le fichier des collègues, à partir des mêmes données.
  const fn = n => { const m = new RegExp('^function ' + n + '\\(.*$', 'm').exec(js); assert.ok(m, n + ' doit exister, sur une ligne'); return m[0]; };
  const box = { D: { eleves: JSON.parse(ev('JSON.stringify(S.eleves)')) }, r: JSON.parse(ev('JSON.stringify(S.reunions.r1)')) };
  vm.runInNewContext(['stu', 'booked', 'reportRows'].map(fn).join('\n') + '\nthis.out = JSON.stringify(reportRows(r));', box);
  assert.deepEqual(JSON.parse(box.out), rows, 'le fichier des collègues doit donner le même compte rendu');
});

test('Fichier pour un collègue : plusieurs réunions de départ, grilles vides, classes qui suivent la sélection', () => {
  ev(`S.classes = { c1: { id: 'c1', nom: '6A', eleves: [], rooms: {} }, c2: { id: 'c2', nom: '6B', eleves: [], rooms: {} }, c3: { id: 'c3', nom: '5A', eleves: [], rooms: {} },
                    v1: { id: 'v1', nom: 'Latin', eleves: [], rooms: {}, virtual: true } };
      S.reunions = {
        a: { id: 'a', titre: 'Niveau 6ème', date: '2026-12-01', first: '16:30', last: '19:00', step: 5, classIds: ['c1', 'c2'], prof: 'M. Secret', discipline: 'SVT',
             pauses: ['17:00'], slots: { '16:30': { sid: 'e1', note: 'privé' } }, bilans: { e1: 'privé' } },
        b: { id: 'b', titre: 'Niveau 5ème', date: '2026-11-10', first: '17:00', last: '18:00', step: 10, classIds: ['c3'], pauses: [], slots: {}, bilans: {} },
        l: { id: 'l', titre: 'Latin', date: '2026-11-20', first: '17:00', last: '18:00', step: 10, classIds: ['v1'], pauses: [], slots: {}, bilans: {} } };
      _rex = { cls: new Set(['c1']), photos: false, reus: new Set(), added: {} };`);
  const cls = () => JSON.parse(ev('JSON.stringify([..._rex.cls].sort())'));
  const reus = () => JSON.parse(ev('JSON.stringify([..._rex.reus].sort())'));
  // Une partie de ses classes est cochée : le choix est gardé, la réunion ne porte que celles-là.
  ev(`_rexToggleReu('a')`);
  assert.deepEqual(cls(), ['c1'], 'une réunion partiellement cochée ne rajoute pas de classe');
  // Aucune de ses classes n'est cochée : la cocher les ajoute…
  ev(`_rexToggleReu('b')`);
  assert.deepEqual(cls(), ['c1', 'c3'], 'une réunion sans aucune classe cochée ajoute les siennes');
  const m = JSON.parse(ev('JSON.stringify(_rexReunions())'));
  assert.deepEqual(Object.keys(m), ['r1', 'r2']);
  assert.equal(m.r1.titre, 'Niveau 5ème', 'dans l\'ordre des dates');
  assert.equal(m.r2.titre, 'Niveau 6ème');
  assert.deepEqual(m.r2.classIds, ['c1'], 'seulement les classes du fichier');
  for (const [k, r] of Object.entries(m)) {
    assert.equal(r.id, k, 'la clé et l\'identifiant concordent');
    assert.deepEqual([r.slots, r.pauses, r.bilans, r.prof, r.discipline], [{}, [], {}, '', ''], 'grille entièrement vide, rien de personnel');
  }
  assert.ok(!/Secret|privé/.test(JSON.stringify(m)), 'ni le nom du prof, ni les rendez-vous, ni les mini bilans ne partent');
  // … et un second clic défait le premier.
  ev(`_rexToggleReu('b')`);
  assert.deepEqual(cls(), ['c1'], 'décocher la réunion retire les classes qu\'elle avait ajoutées');
  assert.deepEqual(reus(), ['a']);
  ev(`_rexToggleReu('a')`);
  assert.deepEqual(cls(), ['c1'], 'une classe cochée à la main reste');
  // Décocher la dernière classe d'une réunion la retire ; une réunion en classes recomposées reste.
  ev(`_rexToggleReu('a'); _rexToggleReu('l'); _rexToggleCls('c1');`);
  assert.deepEqual(reus(), ['l'], 'plus aucune classe de la réunion dans le fichier : elle est décochée');
  ev(`_rexToggleCls('c3')`);
  assert.deepEqual(JSON.parse(ev('JSON.stringify(_rexReunions())')).r1.classIds, ['c3'], 'réunion en classes recomposées : les classes cochées');
  // Le mail passe au pluriel et nomme les réunions.
  ev(`_rex = { cls: new Set(['c1', 'c3']), photos: false, reus: new Set(['a', 'b']), added: {} };`);
  const several = JSON.parse(ev('JSON.stringify(_rexMailText(_rexMailCtx(null)))'));
  assert.ok(several.subject.startsWith('📅 Réunions parents-professeurs :'), several.subject);
  assert.ok(several.text.includes('« Niveau 5ème »') && several.text.includes('« Niveau 6ème »'), 'les réunions sont nommées');
  assert.ok(several.text.includes('peut changer d\'une réunion à l\'autre'), 'le mail ne promet pas de reprendre la discipline');
  ev(`_rex.reus = new Set(['b']);`);
  const one = JSON.parse(ev('JSON.stringify(_rexMailText(_rexMailCtx(null)))'));
  assert.ok(/^📅 Réunion parents-professeurs du /.test(one.subject), one.subject);
  assert.ok(one.text.includes('Cliquez sur la réunion « Niveau 5ème »'));
  ev(`_rex.reus = new Set();`);
  assert.ok(JSON.parse(ev('JSON.stringify(_rexMailText(_rexMailCtx(null)))')).text.includes('Nouvelle réunion'));
});

test('Vers MBN : favori embarqué valide, niveaux ramenés sur 4, résultats d\'un devoir', () => {
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const js = /<script type="text\/plain" id="mbn-fill-src">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(js, 'le code du favori doit être présent');
  new vm.Script(js[1]);
  assert.ok(!/<!--/.test(js[1]), 'pas de <!-- dans le code embarqué');
  assert.ok(!/Array\.prototype\.\w+\.call/.test(js[1]), 'MBN charge Prototype.js : pas de Array.prototype.xxx.call');
  assert.deepEqual(JSON.parse(ev('JSON.stringify([1,2,3,4,0,null,3.4].map(l => _mbnLevel(l, 4)))')), [1, 2, 3, 4, null, null, 3]);
  assert.deepEqual(JSON.parse(ev('JSON.stringify([1,2].map(l => _mbnLevel(l, 2)))')), [1, 4]);
  assert.deepEqual(JSON.parse(ev('JSON.stringify([1,3,5].map(l => _mbnLevel(l, 5)))')), [1, 3, 4]);
  ev(`S.classes = { c1: { id: 'c1', nom: '6A', eleves: ['e1', 'e2', 'e3'], rooms: {} } };
      S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1' }, e2: { id: 'e2', nom: 'Deux', prenom: 'B', classe_id: 'c1' }, e3: { id: 'e3', nom: 'Trois', prenom: 'C', classe_id: 'c1' } };
      S.competences = { k1: { id: 'k1', code: 'C3', name: 'Pratiquer' } };
      S.evalPrefs = Object.assign({}, S.evalPrefs || {}, { nbLevels: 4 });
      S.evaluations = { v1: { id: 'v1', type: 'A', nomCourt: 'DS1', classIds: ['c1'], noteMax: 20, coef: 1, periode: 'S1',
        miniNotes: [{ id: 'm1', label: 'Q1', max: 20, competenceIds: ['k1'] }],
        notes: { e1: { values: { m1: 15 } }, e2: { values: { m1: 'A' } } }, studentRemarks: { e1: ' Bien ' } } };
      _renduState.evalId = 'v1'; _renduState.classId = 'c1';`);
  const P = JSON.parse(ev('JSON.stringify(_mbnPayload(S.evaluations.v1))'));
  assert.equal(P.app, 'plan-de-classe'); assert.equal(P.type, 'mbn-notes'); assert.equal(P.devoir.bareme, 20);
  const by = Object.fromEntries(P.eleves.map(e => [e.nom, e]));
  assert.equal(by.Un.note, 15); assert.equal(by.Un.motif, null); assert.equal(by.Un.appr, 'Bien');
  assert.ok(by.Un.comps.C3 >= 1 && by.Un.comps.C3 <= 4, 'niveau de compétence 1..4');
  assert.equal(by.Deux.note, null); assert.equal(by.Deux.motif, 'Abs');
  assert.equal(by.Trois.note, null); assert.equal(by.Trois.motif, null); assert.deepEqual(by.Trois.comps, {});
});

test('Vers MBN · Bulletin : favori embarqué valide, remarques / remarque de classe / éléments travaillés de la période', () => {
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const js = /<script type="text\/plain" id="mbn-bul-src">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(js, 'le code du favori bulletin doit être présent');
  new vm.Script(js[1]);
  assert.ok(!/<!--/.test(js[1]), 'pas de <!-- dans le code embarqué');
  assert.ok(!/Array\.prototype\.\w+\.call/.test(js[1]), 'MBN charge Prototype.js');
  ev(`S.classes = { c1: { id: 'c1', nom: '6A', eleves: ['e1', 'e2'], rooms: {} } };
      S.eleves = { e1: { id: 'e1', nom: 'Un', prenom: 'A', classe_id: 'c1' }, e2: { id: 'e2', nom: 'Deux', prenom: 'B', classe_id: 'c1' } };
      _bilanSidsFor = function () { return ['e1', 'e2']; };
      const ch = _currentDiscipline('c1');
      S.bulletinRemarques = { c1: { [ch]: { e1: { S1: ' Très bien ' } } } };
      S.bulletinClassRemarques = { c1: { [ch]: { S1: 'Bonne classe' } } };
      S.bulletinWorkedItems = { c1: { [ch]: { S1: ['Énergie', ' ', 'Circuits'] } } };`);
  const P = JSON.parse(ev(`JSON.stringify(_mbnBulPayload(S.classes.c1, 'S1'))`));
  assert.equal(P.app, 'plan-de-classe'); assert.equal(P.type, 'mbn-bulletin');
  assert.deepEqual(P.eleves.map(e => e.appr), ['Très bien', '']);
  assert.equal(P.classe_appr, 'Bonne classe');
  assert.deepEqual(P.elements, ['Énergie', 'Circuits']);
  assert.equal(P.contexte.classe, '6A');
  assert.equal(ev(`_mbnBookmarkletCode('bulletin').indexOf('javascript:')`), 0);
});

test('Vers MBN : empreinte du favori — mêmes valeurs dans le lien et dans les résultats copiés', () => {
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  for (const id of ['mbn-fill-src', 'mbn-bul-src']) {
    const js = new RegExp('<script type="text/plain" id="' + id + '">([\\s\\S]*?)</script>').exec(html)[1];
    // Une marque de chaque, sinon le contrôle disparaît en silence (ou le test « marque restée » se fait remplacer).
    assert.equal(js.split('__FAV_FP__').length - 1, 1, id + ' : une seule marque __FAV_FP__');
    assert.equal(js.split('__FAV_V__').length - 1, 1, id + ' : une seule marque __FAV_V__');
    assert.ok(/BODY\.innerHTML = favWarn\(DATA\) \+ html;/.test(js), id + ' : l\'aperçu affiche l\'avertissement');
  }
  ev(`_mbnFavSrc = function (m) { return m === 'bulletin' ? "var FAV_FP = '__FAV_FP__', FAV_V = '__FAV_V__'; /*b*/" : "var FAV_FP = '__FAV_FP__', FAV_V = '__FAV_V__'; /*d*/"; };`);
  const st = JSON.parse(ev(`JSON.stringify([_mbnFavStamp('devoir'), _mbnFavStamp('bulletin'), APP_VERSION])`));
  assert.notEqual(st[0].fp, st[1].fp, 'une empreinte par favori');
  assert.equal(st[0].v, st[2]);
  const code = decodeURIComponent(ev(`_mbnBookmarkletCode('devoir')`));
  assert.ok(code.includes(`FAV_FP = '${st[0].fp}', FAV_V = '${st[2]}'`), code);
  assert.ok(!code.includes('__FAV_'), 'marques remplacées dans le lien');
  assert.equal(JSON.parse(ev(`JSON.stringify(_mbnBulPayload(S.classes.c1, 'S1').fav)`)).fp, st[1].fp);
  assert.equal(JSON.parse(ev(`JSON.stringify(_mbnPayload(S.evaluations.v1).fav)`)).fp, st[0].fp);
});

// ─────────────────────────────────────────────────────────────────────────────
// v2.147.0 — profil de l'enseignant, aménagement retiré annoncé, marques des devoirs.
// ─────────────────────────────────────────────────────────────────────────────
test('profil : le nom local de la fiche de prêt passe dans le fichier, une seule fois', () => {
  setState({ classes: {}, eleves: {}, salles: {} });
  ev(`localStorage.setItem('iprint-prof', '  M. Dupont  '); postLoadHook()`);
  assert.equal(get('S.profile.nom'), 'M. Dupont');
  assert.equal(ev(`localStorage.getItem('iprint-prof')`), null);
  // Un nom déjà dans le fichier n'est pas remplacé par une clé locale résiduelle.
  ev(`localStorage.setItem('iprint-prof', 'Mme Autre'); postLoadHook()`);
  assert.equal(get('S.profile.nom'), 'M. Dupont');
  // Valeur absurde → chaîne vide, pas d'exception.
  setState({ classes: {}, eleves: {}, salles: {}, profile: { nom: 42 } });
  ev('postLoadHook()');
  assert.equal(get('S.profile.nom'), '');
  assert.equal(ev(`_validateImport({ classes: {}, eleves: {}, profile: { nom: 'X' } })`), null);
});
test('aménagement exclusif : la clé retirée est renvoyée et annoncée', () => {
  assert.deepEqual(get(`(() => { const s = { ppre: true, pai: true }; return _setStudentStatusExclusive(s, 'pap'); })()`), ['ppre']);
  assert.deepEqual(get(`(() => { const s = { pai: true }; return _setStudentStatusExclusive(s, 'pap'); })()`), []);
  assert.equal(ev(`_statusRemovedNote(['ppre'])`), ' (PPRE retiré)');
  assert.equal(ev(`_statusRemovedNote([])`), '');
});
test('liste des devoirs : diagnostique, facultative et notes ajustées sont signalés', () => {
  const h = ev(`_evalListFlagsHTML({ countsForMean: false, facultative: { active: true, mode: 'bonus' },
    notes: { a: { adjust: [{ op: 'add', v: -2, label: 'retard' }] }, b: { adjust: [] }, z: { adjust: [{ op: 'set', v: 0 }] } } },
    { eleves: ['a', 'b'] })`);
  assert.match(h, /diagnostique/);
  assert.match(h, /★ facultative/);
  assert.match(h, /⚖ 1 note ajustée/);          // z n'est pas dans la classe
  assert.equal(ev(`_evalListFlagsHTML({ notes: {} }, { eleves: [] })`), '');
});

// v2.149.0 — croix de saisie en cases pleines : couleur pâlie (jeu intense) ou avivée (jeu pastel).
test('croix de saisie : pâlir un jeu intense, aviver un jeu pastel', () => {
  ev(`S.evalPrefs = Object.assign({}, S.evalPrefs || {}, { nbLevels: 4, colorSet: 'classic', noteColorSet: 'levels' })`);
  assert.equal(ev(`_crossPaletteIsPastel('levels')`), false);
  const soft = get(`_crossColor('rgb(37, 99, 235)', 'levels')`);
  assert.ok(_lumOf(soft.bg) > 0.4, 'une couleur intense est pâlie');
  ev(`S.evalPrefs.colorSet = 'classic-pastel'`);
  assert.equal(ev(`_crossPaletteIsPastel('levels')`), true);
  const strong = get(`_crossColor('#a9c8ef', 'levels')`);
  assert.ok(_lumOf(strong.bg) < 0.25, 'une couleur pastel est avivée');
  // Encre choisie par contraste réel : au moins 4,5:1 sur la couleur obtenue.
  for (const x of [soft, strong]) assert.ok(_contrast(x.bg, x.ink) >= 4.5, x.bg + ' / ' + x.ink);
  assert.equal(ev(`_crossColor('transparent', 'levels')`), null);
});
function _lumOf(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function _contrast(a, b) { b = b === '#fff' ? '#ffffff' : b; const x = _lumOf(a), y = _lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
test('croix de saisie : aviver garde l\'ordre des niveaux d\'un dégradé d\'une seule teinte', () => {
  ev(`S.evalPrefs = Object.assign({}, S.evalPrefs || {}, { nbLevels: 4, colorSet: 'classic-pastel' })`);
  const out = get(`['#c9d9ea', '#8fb1d4', '#4677aa', '#1f4e85'].map(c => _crossColor(c, 'levels').bg)`);
  const l = out.map(_lumOf);
  for (let i = 1; i < l.length; i++) assert.ok(l[i] < l[i - 1] - 0.01, 'niveau ' + (i + 1) + ' plus sombre que le ' + i + ' : ' + out.join(' '));
});

// v2.152.0 — recherche d'un élève dans toutes les classes (onglet Élèves).
test('recherche d\'un élève : mots dans n\'importe quel ordre, sans accents, classes réelles, partis en dernier', () => {
  setState({
    classes: {
      '5A': { id: '5A', nom: '5e A', eleves: ['a', 'b'], rooms: {} },
      '6B': { id: '6B', nom: '6e B', eleves: ['c', 'd'], rooms: {} },
      'DNL': { id: 'DNL', nom: 'DNL', virtual: true, eleves: ['a', 'c'], rooms: {} },
    },
    eleves: {
      a: { id: 'a', nom: 'MARTIN', prenom: 'Léo', classe_id: '5A' },
      b: { id: 'b', nom: 'LEBLANC', prenom: 'Mathis', classe_id: '5A' },
      c: { id: 'c', nom: 'MARCHAND', prenom: 'Léa', classe_id: '6B', departureDate: '2000-01-10' },
      d: { id: 'd', nom: 'DE LA TOUR-DUVAL', prenom: 'Anne-Sophie', classe_id: '6B' },
      x: { id: 'x', nom: 'ORPHELIN', prenom: 'Zoé', classe_id: 'ABSENTE' },
    },
  });
  // « lé ma » : Léo MARTIN, Mathis LEBLANC, et Léa MARCHAND (partie, donc en dernier).
  assert.deepEqual(get(`_elFindMatches('lé ma')`), ['b', 'a', 'c']);
  assert.deepEqual(get(`_elFindMatches('LEO')`), ['a']);                 // accents et casse ignorés
  assert.deepEqual(get(`_elFindMatches('tour sophie')`), ['d']);         // nom et prénom composés
  assert.deepEqual(get(`_elFindMatches('artin')`), []);                  // début de mot seulement
  assert.deepEqual(get(`_elFindMatches('zoé')`), []);                    // classe inexistante : écarté
  assert.deepEqual(get(`_elFindMatches('   ')`), []);
});
test('recherche d\'un élève : une ligne de résultat (parti, recomposée, nom échappé)', () => {
  setState({
    classes: {
      '6B': { id: '6B', nom: '6e B', eleves: ['c', 'z'], rooms: {} },
      'DNL': { id: 'DNL', nom: 'DNL', virtual: true, eleves: ['c'], rooms: {} },
    },
    eleves: {
      c: { id: 'c', nom: 'MARCHAND', prenom: 'Léa', classe_id: '6B', departureDate: '2000-01-10' },
      z: { id: 'z', nom: '<img src=x onerror=alert(1)>', prenom: 'Zoé', classe_id: '6B' },
    },
  });
  const h = ev(`_elFindRowHTML('c', 0, true, _elFindRecompMap())`);
  assert.match(h, /🚪 parti le 10\/01\/2000/);
  assert.match(h, /6e B · .+ DNL/);                      // classe réelle, puis la recomposée
  assert.match(h, /class="el-find-it on gone"/);
  const z = ev(`_elFindRowHTML('z', 1, false, _elFindRecompMap())`);
  assert.doesNotMatch(z, /<img src=x/);                  // le nom est échappé
  assert.doesNotMatch(z, / gone/);
});

test('tableur : la case active sort de sous le pied figé, barres de défilement comprises', () => {
  // Conteneur : bordure 1 + 400 de zone client + barre horizontale 17 + bordure 1 ; pied de 46.
  // Le pied se cale au-dessus de la barre : il commence à 401 - 46 = 355, pas à 419 - 46 = 373.
  const run = (cell) => get(`(() => {
    const rect = (top, bottom, left, right) => ({ top, bottom, left, right, width: right - left, height: bottom - top });
    const wrap = { scrollTop: 100, scrollLeft: 50, clientTop: 1, clientLeft: 1, clientHeight: 400, clientWidth: 800,
      getBoundingClientRect: () => rect(0, 419, 0, 819) };
    const sticky = { getBoundingClientRect: () => rect(0, 0, 0, 120) };
    const row = { querySelector: () => sticky };
    const table = { tHead: { getBoundingClientRect: () => rect(0, 60, 0, 0) }, tFoot: { getBoundingClientRect: () => rect(0, 46, 0, 0) } };
    const td = { getBoundingClientRect: () => rect(${cell.join(',')}) };
    const input = { closest: sel => sel === 'tr' ? row : sel === 'td, th' ? td : table };
    const orig = document.getElementById;
    document.getElementById = id => id === 'meval-tableur-wrap' ? wrap : orig(id);
    try { _evalTableurEnsureInputVisible(input); } finally { document.getElementById = orig; }
    return { top: wrap.scrollTop, left: wrap.scrollLeft };
  })()`);
  assert.deepEqual(run([340, 375, 200, 300]), { top: 124, left: 50 });   // bas : 375 ramené à 355 - 4
  assert.deepEqual(run([300, 335, 200, 300]), { top: 100, left: 50 });   // déjà visible : rien ne bouge
  assert.deepEqual(run([50, 85, 200, 300]),   { top: 85,  left: 50 });   // haut : 50 ramené à 1 + 60 + 4
  assert.deepEqual(run([200, 235, 700, 810]), { top: 100, left: 63 });   // droite : 810 ramené à 801 - 4
  assert.deepEqual(run([200, 235, 100, 190]), { top: 100, left: 25 });   // gauche : 100 ramené à 1 + 120 + 4
});

test('tableur : un appel fait après le réglage de la date pose les « A » à l\'ouverture', () => {
  const etat = () => setState({
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2', 's3'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1' }, s2: { id: 's2', nom: 'B', prenom: 'b', classe_id: 'c1' }, s3: { id: 's3', nom: 'C', prenom: 'c', classe_id: 'c1' } },
    evaluations: { e1: { id: 'e1', type: 'C', classId: 'c1', date: '2026-01-10', dates: { c1: '2026-01-10' }, slotIds: { c1: 'M1' },
      miniNotes: [{ id: 'q1', max: 5 }, { id: 'q2', max: 5 }], notes: { s2: { values: { q1: 3 } } } } },
    attendance: {},
  });
  const sync = () => get(`(() => {
    let undos = 0, saves = 0;
    const pu = pushUndo, sv = save;
    pushUndo = () => { undos++; }; save = () => { saves++; };
    try { _evalTableurSyncAbsents(S.evaluations.e1, 'c1'); } finally { pushUndo = pu; save = sv; }
    return { undos, saves };
  })()`);
  const appel = (slotId) => ev(`S.attendance = { c1: { r1: { id: 'r1', date: '2026-01-10', slotId: '${slotId}', absents: ['s1', 's2'], retards: {} } } }`);

  // Pas encore d'appel : rien à poser, donc ni annulation ni sauvegarde.
  etat();
  assert.deepEqual(sync(), { undos: 0, saves: 0 });
  assert.equal(get('S.evaluations.e1.notes.s1'), null);

  // Appel d'un autre créneau : ce n'est pas cette séance.
  appel('M2');
  assert.deepEqual(sync(), { undos: 0, saves: 0 });
  assert.equal(get('S.evaluations.e1.notes.s1'), null);

  // Appel de la séance : les cases vides des absents reçoivent A, une seule annulation.
  appel('M1');
  assert.deepEqual(sync(), { undos: 1, saves: 1 });
  assert.deepEqual(get('S.evaluations.e1.notes.s1.values'), { q1: 'A', q2: 'A' });
  assert.deepEqual(get('S.evaluations.e1.notes.s2.values'), { q1: 3, q2: 'A' }, 'une note saisie n\'est pas écrasée');
  assert.equal(get('S.evaluations.e1.notes.s3'), null, 'un élève présent n\'est pas touché');

  // Ouverture suivante : plus rien à poser.
  assert.deepEqual(sync(), { undos: 0, saves: 0 });

  // Les deux chemins d'affichage d'une classe passent par là, AVANT le rendu.
  for (const fn of ['_evalOpenTableur', '_evalTableurSwitchClass']) {
    const src = ev(`${fn}.toString()`);
    const i = src.indexOf('_evalTableurSyncAbsents('), j = src.lastIndexOf('_evalTableurRender()');
    assert.ok(i >= 0 && i < j, `${fn} doit reprendre les absents avant de dessiner le tableur`);
  }
});

test('plan du type B : clic droit sur le nom = commentaires de la compétence évaluée', () => {
  setState({
    cur: 'c1',
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2'], activeRoom: 'r1', rooms: { r1: { seating: { '0,0': 's1', '0,1': 's2' } } } } },
    eleves: { s1: { id: 's1', nom: 'Un', prenom: 'Ana', classe_id: 'c1' }, s2: { id: 's2', nom: 'Deux', prenom: 'Bea', classe_id: 'c1' } },
    salles: { r1: { nom: 'A', rows: 1, cols: 2, positions_vides: [] } },
    competences: { k1: { id: 'k1', code: 'C2', name: 'Démarche' }, k2: { id: 'k2', code: 'C5', name: 'Sécurité' } },
    evaluations: { e1: { id: 'e1', type: 'B', classId: 'c1', date: '2026-01-10',
      passations: [{ id: 'p1', code: 'TP1', date: '2026-01-10', competenceIds: ['k1', 'k2'], niveaux: {} }],
      notes: { s2: { comments: { 'p1|k2': ['Blouse non fermée'] } } } } },
  });
  // DOM minimal et fonctions d'affichage neutralisées, remis en place à la fin.
  const avecDom = code => ev(`(() => {
    const sav = { gebi: document.getElementById, fit: _evpFit, brush: _evpBrushRender, grp: _evpGroupRender, open: _evalCommentsOpen, render: _evalPlanOverlayRender, cRender: _evalCommentsRender };
    const el = o => ({ value: '', innerHTML: '', style: {}, dataset: {}, classList: { contains: () => false }, focus() {}, ...o });
    const grid = el({});
    const els = {
      'meval-tableur-evalid': el({ value: 'e1' }),
      'meval-tableur': el({ dataset: { classid: 'c1' } }),
      'meval-plan-overlay': el({ dataset: { passDate: '2026-01-10' }, classList: { contains: () => true } }),
      'meval-plan-overlay-grid': grid,
    };
    document.getElementById = id => els[id] || (els[id] = el({}));
    _evpFit = () => {}; _evpBrushRender = () => {}; _evpGroupRender = () => {};
    try { ${code} } finally {
      document.getElementById = sav.gebi; _evpFit = sav.fit; _evpBrushRender = sav.brush; _evpGroupRender = sav.grp;
      _evalCommentsOpen = sav.open; _evalPlanOverlayRender = sav.render; _evalCommentsRender = sav.cRender;
    }
  })()`);

  // Le geste est posé sur le prénom et le nom de chaque élève ; le coin rouge ne marque que
  // la compétence commentée, et l'infobulle reprend le commentaire.
  const html = avecDom(`_evalPlanOverlayRender(); return grid.innerHTML;`);
  for (const sid of ['s1', 's2']) assert.ok(html.includes(`class="evp-name" oncontextmenu="event.preventDefault();_evpCommentsOpen('${sid}')"`), sid);
  assert.equal(html.split('tcom-corner').length - 1, 1, 'un seul coin rouge : la case commentée');
  assert.ok(html.includes('💬 Blouse non fermée'));

  // Quelle compétence ouvrir : celle du pinceau, sinon la dernière évaluée pour CET élève, sinon la première.
  const cas = (sid, brush, last) => ev(`(() => {
    const b = _evpBrush, l = _evpLastPill;
    _evpBrush = { pair: ${JSON.stringify(brush)}, v: null }; _evpLastPill = ${JSON.stringify(last)};
    try { return _evpCommentCase('${sid}', ['p1|k1', 'p1|k2']); } finally { _evpBrush = b; _evpLastPill = l; }
  })()`);
  assert.equal(cas('s1', null, null), 'p1|k1');
  assert.equal(cas('s1', null, { sid: 's1', key: 'p1|k2' }), 'p1|k2', 'la dernière pastille cliquée pour cet élève');
  assert.equal(cas('s2', null, { sid: 's1', key: 'p1|k2' }), 'p1|k1', 'celle d\'un autre élève ne compte pas');
  assert.equal(cas('s1', 'p1|k2', { sid: 's1', key: 'p1|k1' }), 'p1|k2', 'le pinceau passe avant');
  assert.equal(cas('s1', 'p9|k9', null), 'p1|k1', 'un pinceau d\'une autre passation est ignoré');

  // Une pastille cliquée est retenue comme compétence évaluée.
  const last = avecDom(`
    _evalArmUndo = () => {};
    _evalPlanOverlayPill({ parentElement: null, getAttribute: k => ({ 'data-passid': 'p1', 'data-sid': 's1', 'data-cid': 'k2', 'data-niveau': '3' })[k] });
    return JSON.stringify(_evpLastPill);`);
  assert.deepEqual(JSON.parse(last), { sid: 's1', key: 'p1|k2' });
  assert.equal(get('S.evaluations.e1.passations[0].niveaux.s1.k2'), 3);

  // Ouverture : la fenêtre reçoit les compétences au choix, et sa fermeture redessine le tableur ET le plan.
  const ouvre = JSON.parse(avecDom(`
    _evalPlanOverlayRender();
    let args = null, tableur = 0, plan = 0;
    _evalCommentsOpen = (...a) => { args = a; _modalReturnTo['meval-comments'] = () => { tableur++; }; };
    _evalPlanOverlayRender = () => { plan++; };
    _evpLastPill = null;
    _evpCommentsOpen('s2');
    _afterModalClose('meval-comments');
    return JSON.stringify({ args, tableur, plan, reste: typeof _modalReturnTo['meval-comments'] });`));
  assert.equal(ouvre.args[0], 'p1|k1');
  assert.equal(ouvre.args[1], 's2');
  assert.deepEqual(ouvre.args[3].map(c => c.label), ['C2', 'C5']);
  assert.deepEqual([ouvre.tableur, ouvre.plan, ouvre.reste], [1, 1, 'undefined']);

  // Le sélecteur n'apparaît que depuis le plan : une ouverture du tableur (sans « cases ») l'efface.
  const ctx = JSON.parse(avecDom(`
    _evalCommentsRender = () => {};
    const openMod0 = openMod, st0 = globalThis.setTimeout; openMod = () => {}; globalThis.setTimeout = () => 0;   // le focus différé viendrait après la remise en place du DOM
    try {
      _evalCommentsOpen('p1|k1', 's1', 'e1', [{ key: 'p1|k1', label: 'C2', tip: '' }, { key: 'p1|k2', label: 'C5', tip: '' }]);
      const avec = _commentsCtx.cases.length;
      _evalCommentsSetCase('p1|k2');
      const apres = _commentsCtx.mnId;
      _evalCommentsOpen('p1|k1', 's1', 'e1');
      return JSON.stringify({ avec, apres, sans: _commentsCtx.cases });
    } finally { openMod = openMod0; globalThis.setTimeout = st0; delete _modalReturnTo['meval-comments']; }`));
  assert.deepEqual(ctx, { avec: 2, apres: 'p1|k2', sans: null });

  // Ctrl+Z redessine le plan : son pied le promet, et le modèle revenait sans que l'écran suive.
  assert.ok(ev('_refreshOpenEvalModals.toString()').includes('_evalPlanOverlayRender()'));
});

test('note hors barème : Annuler par défaut, retour sur la case avec la valeur refusée sélectionnée', () => {
  // Un faux champ et le journal de ce qui lui arrive, dans l'ordre.
  const scenario = code => JSON.parse(ev(`(() => {
    const sav = { conf: _uiConfirm, upd: _evalTableurUpdate, expr: _evalTableurMaybeApplyExpr };
    const log = []; let opts = null;
    _evalTableurMaybeApplyExpr = () => {};
    _uiConfirm = o => { opts = o; log.push('fenêtre'); };
    _evalTableurUpdate = e => { log.push('note=' + e.value); };
    const el = { value: '4', dataset: { prevValue: '2' }, style: {}, title: '',
      getAttribute: k => (k === 'data-mnmax' ? '3' : null),
      focus() { log.push('focus:' + this.value); this.dataset.prevValue = this.value; },   // comme le onfocus de la case
      select() { log.push('sélection:' + this.value); } };
    const suivante = { isConnected: true, focus() { log.push('suivante:focus'); }, select() { log.push('suivante:sélection'); } };
    const blur = next => _evalTableurConfirmIfOutOfRange(el, { relatedTarget: next });
    try { ${code} } finally { _uiConfirm = sav.conf; _evalTableurUpdate = sav.upd; _evalTableurMaybeApplyExpr = sav.expr; }
    return JSON.stringify({ log, value: el.value, prev: el.dataset.prevValue, refusee: el.dataset.oorRefused ?? null, defaut: !!opts?.defaultCancel });
  })()`));

  // Annuler : la note revient à la valeur précédente AVANT le focus (qui capture prevValue), puis
  // la valeur refusée revient à l'écran, sélectionnée.
  const annule = scenario(`blur(); opts.onCancel();`);
  assert.equal(annule.defaut, true, 'Annuler est le choix par défaut');
  assert.deepEqual(annule.log, ['fenêtre', 'note=2', 'focus:2', 'sélection:4']);
  assert.deepEqual([annule.value, annule.prev, annule.refusee], ['4', '2', '4']);

  // Quitter la case sans rien taper : l'ancienne valeur réapparaît, sans seconde fenêtre.
  const quitte = scenario(`blur(); opts.onCancel(); log.length = 0; blur();`);
  assert.deepEqual(quitte.log, []);
  assert.deepEqual([quitte.value, quitte.refusee], ['2', null]);

  // Taper une valeur correcte : elle reste, sans fenêtre.
  const corrige = scenario(`blur(); opts.onCancel(); log.length = 0; el.value = '1'; delete el.dataset.oorRefused; blur();`);
  assert.deepEqual(corrige.log, []);
  assert.equal(corrige.value, '1');

  // Retaper la même valeur hors barème : c'est une frappe, la fenêtre revient (la saisie efface le repère).
  const retape = scenario(`blur(); opts.onCancel(); log.length = 0; delete el.dataset.oorRefused; blur();`);
  assert.deepEqual(retape.log, ['fenêtre']);
  assert.ok(ev('_evalTableurUpdate.toString()').includes('delete inputEl.dataset.oorRefused'), 'la saisie efface le repère');

  // Conserver garde la valeur, ne revient pas sur la case, et la saisie continue là où elle allait.
  const garde = scenario(`blur(suivante); opts.onOk();`);
  assert.deepEqual(garde.log, ['fenêtre', 'suivante:focus', 'suivante:sélection']);
  assert.deepEqual([garde.value, garde.refusee], ['4', null]);
  // Rien à reprendre : sortie vers une zone sans focus, ou case disparue entre-temps. Un bouton n'a pas de select().
  assert.deepEqual(scenario(`blur(null); opts.onOk();`).log, ['fenêtre']);
  assert.deepEqual(scenario(`blur({ ...suivante, isConnected: false }); opts.onOk();`).log, ['fenêtre']);
  assert.deepEqual(scenario(`blur({ isConnected: true, focus() { log.push('bouton:focus'); } }); opts.onOk();`).log, ['fenêtre', 'bouton:focus']);
  // Annuler, lui, revient sur la case et n'y va pas.
  assert.ok(!scenario(`blur(suivante); opts.onCancel();`).log.some(l => l.startsWith('suivante')));

  // Valeur inchangée depuis l'arrivée sur la case : pas de question, même hors barème (déjà conservée).
  assert.deepEqual(scenario(`el.dataset.prevValue = '4'; blur(suivante);`).log, []);

  // Le vrai _uiConfirm (neutralisé en tête de ce fichier, d'où une seconde instance) : le choix par
  // défaut ne vaut que pour la fenêtre qui le demande, et ne déteint pas sur la suivante.
  const app2 = loadApp();
  const ouvre = o => JSON.parse(app2.__TESTEVAL(`(() => {
    let focus = null;
    const el = id => ({ textContent: '', className: '', style: {}, focus() { focus = id; } });
    const els = { 'mconfirm2-ok': el('ok'), 'mconfirm2-cancel': el('cancel') };
    const gebi = document.getElementById, om = openMod, st = globalThis.setTimeout;
    document.getElementById = id => els[id] || el(id);
    openMod = () => {}; globalThis.setTimeout = f => { f(); return 0; };
    try { _uiConfirm(${JSON.stringify(o)}); } finally { document.getElementById = gebi; openMod = om; globalThis.setTimeout = st; }
    return JSON.stringify({ focus, annuler: els['mconfirm2-cancel'].className });
  })()`));
  assert.deepEqual(ouvre({ defaultCancel: true }), { focus: 'cancel', annuler: 'btn btn-p' });
  assert.deepEqual(ouvre({}), { focus: 'ok', annuler: 'btn btn-g' });
});

// Dossier « mort » (Chrome 158, 2026-11-22) : queryPermission ne répond JAMAIS. L'app ne doit
// plus l'attendre sans fin — délai dépassé → dossier oublié en mémoire, photos vides, pas de blocage.
test('dossier mémorisé qui ne répond plus : délai, puis oublié (démarrage et photos)', async () => {
  const r = await ev(`(async () => {
    const out = {};
    out.fast = await _fsaWithin(Promise.resolve('granted'), 50);
    out.slow = await _fsaWithin(new Promise(() => {}), 20) === _FSA_STALL;
    const dead = { name: 'Plan de classe json', kind: 'directory',
      queryPermission: () => new Promise(() => {}), requestPermission: () => new Promise(() => {}),
      getDirectoryHandle: () => new Promise(() => {}) };
    const _fw = _fsaWithin; _fsaWithin = (p, ms) => _fw(p, 10);
    const _al = appAlert; let alerts = 0; appAlert = () => { alerts++; };
    const _sdp = window.showDirectoryPicker; window.showDirectoryPicker = () => {};
    const _ld = idbLoadHandle; idbLoadHandle = async () => dead;
    try {
      await tryRestoreDirHandle();
      out.afterRestore = dirHandle;
      dirHandle = dead; _dirStalledNoticed = false;
      out.photosDir = await _photosDir(false, false);
      out.afterPhotos = dirHandle;
      out.alerts = alerts;
    } finally {
      _fsaWithin = _fw; appAlert = _al; window.showDirectoryPicker = _sdp; idbLoadHandle = _ld;
      dirHandle = null; _dirStalledNoticed = false;
    }
    return JSON.stringify(out);
  })()`);
  assert.deepEqual(JSON.parse(r), { fast: 'granted', slow: true, afterRestore: null, photosDir: null, afterPhotos: null, alerts: 2 });
});

// Suite, 2026-11-23 : les AUTRES dossiers mémorisés (import QCMcam, export QCMcam, export des
// notes) n'étaient pas bornés — la fenêtre « Importer QCMcam » restait vide, sans message.
test('import QCMcam : dossier qui ne répond plus → le dire et offrir de le choisir de nouveau', async () => {
  const r = await ev(`(async () => {
    const out = {};
    const wrap = { innerHTML: '' };
    const _ge = document.getElementById; document.getElementById = id => id === 'meval-qcmcam-picker' ? wrap : null;
    const _fw = _fsaWithin; _fsaWithin = (p, ms) => _fw(p, 10);
    const _sdp = window.showDirectoryPicker; window.showDirectoryPicker = () => {};
    const never = () => new Promise(() => {});
    const dead = { name: 'QCM <mort>', kind: 'directory', queryPermission: never, requestPermission: never, values: () => ({ next: never }) };
    const file = (name, ts) => ({ kind: 'file', name, getFile: async () => ({ name, lastModified: ts }) });
    const dir = (name, entries) => ({ name, kind: 'directory', queryPermission: async () => 'granted',
      values: async function* () { for (const e of entries) yield e; } });
    let loads = 0;
    const _ld = idbLoadHandleKey; idbLoadHandleKey = async () => { loads++; return dead; };
    const reset = () => { _qcmcamState.dirHandle = null; _qcmcamState.deadName = null; _qcmcamState.files = []; wrap.innerHTML = ''; };
    try {
      // 1. Le dossier relu dans l'IndexedDB ne répond jamais
      reset();
      await _evalQcmcamRefreshPicker(); await new Promise(r => setTimeout(r, 30));
      out.dead = /Chrome ne répond plus/.test(wrap.innerHTML) && /_evalQcmcamPickDir/.test(wrap.innerHTML) && /file-fallback/.test(wrap.innerHTML);
      out.escaped = wrap.innerHTML.includes('QCM &lt;mort&gt;');
      out.forgotten = _qcmcamState.dirHandle === null && _qcmcamState.deadName === 'QCM <mort>';
      // 2. Rouvrir la fenêtre n'attend pas de nouveau : le dossier n'est pas relu dans la session
      await _evalQcmcamRefreshPicker();
      out.loads = loads; out.again = /Chrome ne répond plus/.test(wrap.innerHTML);
      // 3. Choisi de nouveau pendant que l'ancien est encore attendu : l'ancien n'efface pas le nouveau
      reset(); _qcmcamState.dirHandle = dead;
      const late = _evalQcmcamRefreshPicker();
      _qcmcamState.dirHandle = dir('Neuf', [file('Session-1-resultats.csv', 2), file('photo.png', 3), file('b.TSV', 1)]);
      await _evalQcmcamRefreshPicker(); await late; await new Promise(r => setTimeout(r, 30));
      out.names = _qcmcamState.files.map(f => f.name);
      out.kept = _qcmcamState.dirHandle.name;
      out.listed = wrap.innerHTML.includes('Session-1-resultats.csv');
      // 4. Le dossier répond mais sa lecture s'arrête en route
      reset(); _qcmcamState.dirHandle = Object.assign(dir('Coincé', []), { values: () => ({ next: never }) });
      await _evalQcmcamRefreshPicker(); await new Promise(r => setTimeout(r, 30));
      out.stuck = /Chrome ne répond plus/.test(wrap.innerHTML);
      // 5. Une date qui ne vient pas : le fichier reste listé
      reset(); _qcmcamState.dirHandle = dir('Dates', [{ kind: 'file', name: 'x.csv', getFile: never }, file('y.csv', 5)]);
      await _evalQcmcamRefreshPicker();
      out.noDates = _qcmcamState.files.map(f => f.name + ':' + f.lastModified);
    } finally {
      document.getElementById = _ge; _fsaWithin = _fw; window.showDirectoryPicker = _sdp; idbLoadHandleKey = _ld; reset();
    }
    return JSON.stringify(out);
  })()`);
  assert.deepEqual(JSON.parse(r), { dead: true, escaped: true, forgotten: true, loads: 1, again: true,
    names: ['Session-1-resultats.csv', 'b.TSV'], kept: 'Neuf', listed: true,
    stuck: true, noDates: ['x.csv:0', 'y.csv:0'] });
});

// L'écriture automatique ne doit pas garder son verrou : sans cela la synchronisation ne repartait
// pas, même une fois le dossier choisi de nouveau.
test('sync auto : un dossier qui ne répond plus ne bloque pas les écritures suivantes', async () => {
  const r = await ev(`(async () => {
    const out = {};
    const _fw = _fsaWithin; _fsaWithin = (p, ms) => _fw(p, 10);
    const _al = appAlert; let alerts = 0; appAlert = () => { alerts++; };
    _showAutoSyncStatus = m => { out.statut = m; };
    const _en = autoSyncEnabled; autoSyncEnabled = true;
    try {
      _dirStalledNoticed = false;
      dirHandle = { name: 'mort', queryPermission: () => new Promise(() => {}) };
      await autoSaveDoIt();
      out.freed = _autoSaveInFlight === false; out.dir = dirHandle; out.alerts = alerts;
      let asked = 0;
      dirHandle = { name: 'neuf', queryPermission: async () => { asked++; return 'denied'; }, requestPermission: async () => 'denied' };
      await autoSaveDoIt();
      out.asked = asked;
    } finally {
      _fsaWithin = _fw; appAlert = _al; autoSyncEnabled = _en; dirHandle = null; _dirStalledNoticed = false;
    }
    return JSON.stringify(out);
  })()`);
  assert.deepEqual(JSON.parse(r), { freed: true, dir: null, alerts: 1, asked: 1, statut: '⏸ sync suspendue' }, 'un accès refusé se dit, il ne se tait pas');
});

// Aucun dossier mémorisé ne doit être interrogé sans délai : un « await x.queryPermission( » nu
// attend sans fin quand Chrome ne répond plus.
test('lint : toute autorisation de dossier passe par _fsaWithin', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const all = html.split('\n').map((l, i) => [i + 1, l.trim()]).filter(([, l]) => /\.queryPermission(\?\.)?\(/.test(l));
  assert.ok(all.length >= 10, 'le motif ne trouve plus rien : le lint serait vide de sens');
  assert.deepEqual(all.filter(([, l]) => !/_fsaWithin\(/.test(l)), []);
});

// Rappels et motifs de rappel : 120 caractères étaient trop courts (demande du 2026-11-25).
test('rappels : 500 caractères dans les quatre champs, et une seule ligne', async () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const max = await ev('REMINDER_MAX');
  assert.equal(max, 500);
  for (const id of ['mrem-custom', 'mrempresets-add'])
    assert.match(html, new RegExp('<textarea id="' + id + '"[^>]*maxlength="' + max + '"'), id);
  assert.equal((html.match(/rem-txt" rows="1" maxlength="\$\{REMINDER_MAX\}"/g) || []).length, 2, 'modification sur place et liste des motifs');
  assert.deepEqual(JSON.parse(await ev(`JSON.stringify([_remClean('a \\n\\n  b\\r\\nc'), _remClean(null), _remShort('x'.repeat(90)).length, _remShort('x'.repeat(91)).length, _remShort(null)])`)),
    ['a b c', '', 90, 90, '']);
});

// ─────────────────────────────────────────────────────────────────────────────
// Récupérer ce qui manque (_mergeRun) — fusion à deux versions : on AJOUTE ce qui manque,
// on ne remplace jamais une valeur présente, et seules les lignes cochées s'appliquent.
// ─────────────────────────────────────────────────────────────────────────────
const _mgBase = () => ({
  classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2'] } },
  eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1' }, s2: { id: 's2', nom: 'B', prenom: 'b', classe_id: 'c1' } },
  attendance: { c1: { r1: { id: 'r1', date: '2026-11-18', slotId: 'm1', absents: [] } } },
  evaluations: { e1: { id: 'e1', type: 'A', classId: 'c1', nomCourt: 'DS1', miniNotes: [{ id: 'q1', max: 5 }, { id: 'q2', max: 5 }],
    notes: { s1: { values: { q1: 4, q2: 0 } }, s2: { values: { q1: null } } } } },
  seatingSnapshots: {},
});
const _mgOther = () => ({
  classes: { c1: { id: 'c1', nom: '6A' }, c9: { id: 'c9', nom: '5Z' } },
  eleves: { s1: {}, s2: {}, s9: {} },
  attendance: {
    c1: {
      r1: { id: 'r1', date: '2026-11-18', slotId: 'm1', absents: ['s2'] },             // même id : rien
      r2: { id: 'r2', date: '2026-11-20', slotId: 'm2', absents: ['s1'], seatingHash: 'h1' }, // à reprendre
      r3: { id: 'r3', date: '2026-11-18', slotId: 'm1', absents: [] },                // même créneau qu'ici : gardé ici
    },
    c9: { r4: { id: 'r4', date: '2026-11-20', absents: [] } },                         // classe absente ici
  },
  evaluations: {
    e1: { id: 'e1', type: 'A', classId: 'c1', nomCourt: 'DS1', miniNotes: [{ id: 'q1', max: 5 }, { id: 'q2', max: 5 }, { id: 'q3', max: 2 }],
      notes: { s1: { values: { q1: 3, q2: 5, q3: 2 } }, s2: { values: { q1: 5, q2: 1 } }, s9: { values: { q1: 1 } } } },
    e2: { id: 'e2', type: 'A', classId: 'c1', nomCourt: 'DS2', miniNotes: [{ id: 'q1', max: 5 }], notes: { s1: { values: { q1: 2 } }, s9: { values: { q1: 1 } } } },
    e3: { id: 'e3', type: 'A', classId: 'c9', nomCourt: 'DS3', miniNotes: [], notes: {} },
  },
  bulletinRemarques: { c1: { s1: { T1: 'Bon trimestre' } }, c9: { s9: { T1: 'x' } } },
  seatingSnapshots: { h1: { 'x': 's1' } },
  clock: { autre: 7 },
});

test('fusion : aperçu — ce qui manque, ce qui est gardé, ce qui est hors champ', () => {
  setState(_mgBase());
  const plan = get(`_mergeRun(JSON.parse(JSON.stringify(S)), ${JSON.stringify(_mgOther())}, null)`);
  assert.deepEqual(plan.items.map(i => i.key).sort(), ['att:c1:r2', 'ev:e1', 'evnew:e2', 'rem']);
  const e1 = plan.items.find(i => i.key === 'ev:e1');
  // s1.q3 (2) + s2.q2 (1) + s2.q1 (null ici → 5) = 3 saisies ; q3 = 1 question ; s1.q1 et s1.q2 diffèrent (4≠3, 0≠5)
  assert.match(e1.detail, /3 saisies/); assert.match(e1.detail, /1 question/); assert.match(e1.detail, /2 cases différentes/);
  assert.ok(plan.info.some(t => /même créneau/.test(t)));
  assert.ok(plan.info.some(t => /DS3/.test(t)));
  assert.ok(plan.info.some(t => /1 élève/.test(t)) && plan.info.some(t => /1 classe/.test(t)));
  assert.equal(get('S.evaluations.e1.notes.s2.values.q1'), null, "l'aperçu ne touche pas S");
});

test('fusion : seules les lignes cochées sont appliquées, sans rien remplacer', () => {
  setState(_mgBase());
  ev(`_mergeRun(S, ${JSON.stringify(_mgOther())}, new Set(['att:c1:r2', 'ev:e1']))`);
  const s = get('S');
  assert.deepEqual(Object.keys(s.attendance.c1).sort(), ['r1', 'r2']);
  assert.deepEqual(s.attendance.c1.r1.absents, [], "l'appel d'ici n'est pas remplacé");
  assert.deepEqual(s.seatingSnapshots.h1, { x: 's1' }, "le plan figé de l'appel repris suit");
  assert.deepEqual(s.evaluations.e1.notes.s1.values, { q1: 4, q2: 0, q3: 2 }, '4 et 0 gardés, q3 ajouté');
  assert.deepEqual(s.evaluations.e1.notes.s2.values, { q1: 5, q2: 1 });
  assert.equal(s.evaluations.e1.notes.s9, undefined, 'élève inconnu ici : ignoré');
  assert.deepEqual(s.evaluations.e1.miniNotes.map(q => q.id), ['q1', 'q2', 'q3']);
  assert.equal(s.evaluations.e2, undefined, 'devoir non coché : pas ajouté');
  assert.equal(s.bulletinRemarques, undefined, 'remarques non cochées');
});

test('fusion : devoir absent d\'ici ajouté sans les élèves inconnus ; remarques des seules classes connues', () => {
  setState(_mgBase());
  ev(`_mergeRun(S, ${JSON.stringify(_mgOther())}, new Set(['evnew:e2', 'rem']))`);
  const s = get('S');
  assert.deepEqual(Object.keys(s.evaluations.e2.notes), ['s1']);
  assert.deepEqual(s.bulletinRemarques, { c1: { s1: { T1: 'Bon trimestre' } } });
});

test('fusion : clés piégées ignorées, rien à récupérer entre deux versions identiques', () => {
  setState(_mgBase());
  const evil = '{"attendance":{"__proto__":{"x":{"date":"2026-01-01"}}},"evaluations":{},"bulletinRemarques":{"c1":{"__proto__":{"p":"x"}}}}';
  const plan = get(`_mergeRun(JSON.parse(JSON.stringify(S)), JSON.parse(${JSON.stringify(evil)}), null)`);
  assert.deepEqual(plan.items, []);
  assert.equal(ev('({}).x'), undefined);
  const same = get(`_mergeRun(JSON.parse(JSON.stringify(S)), JSON.parse(JSON.stringify(S)), null)`);
  assert.deepEqual(same, { items: [], info: [] });
});

test('fusion : une note de rattrapage remplace un « A » (absent), jamais l\'inverse', () => {
  const base = _mgBase();
  base.evaluations.e1.notes = { s1: { values: { q1: 'A', q2: 'A' } }, s2: { values: { q1: 4 } } };
  base.evaluations.e4 = { id: 'e4', type: 'B', classId: 'c1', nomCourt: 'Oral', passations: [{ id: 'p1', competenceIds: ['k1'], niveaux: { s1: { k1: 'A' } } }] };
  setState(base);
  const o = _mgOther();
  o.evaluations.e1.notes = { s1: { values: { q1: 3, q2: 'A' } }, s2: { values: { q1: 'A' } } };
  o.evaluations.e4 = { id: 'e4', type: 'B', classId: 'c1', nomCourt: 'Oral', passations: [{ id: 'p1', competenceIds: ['k1'], niveaux: { s1: { k1: 3 } } }] };
  const plan = get(`_mergeRun(JSON.parse(JSON.stringify(S)), ${JSON.stringify(o)}, null)`);
  const e1 = plan.items.find(i => i.key === 'ev:e1');
  assert.match(e1.detail, /1 note de rattrapage à la place d'un « A »/);
  assert.match(e1.detail, /1 case différente/, "la note d'ici face à un « A » là-bas est gardée");
  assert.match(plan.items.find(i => i.key === 'ev:e4').detail, /1 note de rattrapage/);
  ev(`_mergeRun(S, ${JSON.stringify(o)}, new Set(['ev:e1', 'ev:e4']))`);
  assert.deepEqual(get('S.evaluations.e1.notes.s1.values'), { q1: 3, q2: 'A' });
  assert.deepEqual(get('S.evaluations.e1.notes.s2.values'), { q1: 4 });
  assert.equal(get('S.evaluations.e4.passations[0].niveaux.s1.k1'), 3);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit du 2026-11-22 — non-régression des défauts corrigés.
// ─────────────────────────────────────────────────────────────────────────────
test('audit 2026-11-22 : aucun code vivant après un commentaire // dans les blocs embarqués', () => {
  // Fichier du collègue : « …; // il est là : déjà vu r.pauses = …; touched(); » — le commentaire
  // inséré au milieu de la ligne avait rendu mort tout ce qui le suivait.
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  for (const id of ['rdv-standalone-js', 'mbn-fill-src', 'mbn-bul-src']) {
    const js = new RegExp('<script type="text/plain" id="' + id + '">([\\s\\S]*?)</script>').exec(html)[1];
    const bad = js.split('\n').filter(l => /[;}\s]\/\/[^\n]*;\s*[A-Za-z_$][\w$.]*\s*(\(|=[^=])/.test(l));
    assert.deepEqual(bad.map(l => l.trim().slice(0, 90)), [], id + ' : du code suit un commentaire // sur la même ligne');
  }
  const js = /<script type="text\/plain" id="rdv-standalone-js">([\s\S]*?)<\/script>/.exec(html)[1];
  const wk = /^function wkPick\([\s\S]*?^}/m.exec(js)[0];
  assert.match(wk.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''), /r\.pauses = [\s\S]*touched\(\);/, 'parent sans rendez-vous : la pause cède et le fichier est marqué à enregistrer');
});

test('audit 2026-11-22 : type A — une question sans date ne prend pas les « A » d\'une autre séance', () => {
  const etat = (extra) => setState({
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1' }, s2: { id: 's2', nom: 'B', prenom: 'b', classe_id: 'c1' } },
    evaluations: { e1: Object.assign({ id: 'e1', type: 'A', classId: 'c1', date: '2026-01-17', dates: { c1: '2026-01-17' },
      miniNotes: [{ id: 'i1', max: 5, dates: { c1: '2026-01-10' } }, { id: 'i2', max: 5, dates: { c1: '2026-01-17' } }, { id: 'i3', max: 5 }],
      notes: { s2: { values: { i1: 3, i2: 4 } } } }, extra || {}) },
    attendance: { c1: { r1: { id: 'r1', date: '2026-01-17', absents: ['s1'], retards: {} } } },
  });
  etat();
  assert.equal(get(`_evalAutoFillAbsentsForEvalClass(S.evaluations.e1, 'c1')`), 1);
  assert.deepEqual(get('S.evaluations.e1.notes.s1.values'), { i2: 'A' }, 'absent le 17 : « A » en I2 seulement, pas en I3 (sans date)');
  // Devoir d'un seul jour (aucune question datée) : la date du devoir vaut pour toutes.
  etat({ miniNotes: [{ id: 'i1', max: 5 }, { id: 'i2', max: 5 }] });
  assert.equal(get(`_evalAutoFillAbsentsForEvalClass(S.evaluations.e1, 'c1')`), 2);
});

test('audit 2026-11-22 : type B — un 0 tapé (vu, non évalué) ne devient pas « A »', () => {
  setState({
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1' } },
    evaluations: { e1: { id: 'e1', type: 'B', classId: 'c1', passations: [{ id: 'p1', competenceIds: ['k1', 'k2'], dates: { c1: '2026-01-05' }, niveaux: { s1: { k1: 0 } } }] } },
    attendance: { c1: { r1: { id: 'r1', date: '2026-01-05', absents: ['s1'], retards: {} } } },
  });
  assert.equal(get(`_evalAutoFillAbsentsForPass(S.evaluations.e1, S.evaluations.e1.passations[0], 'c1')`), 1);
  assert.deepEqual(get('S.evaluations.e1.passations[0].niveaux.s1'), { k1: 0, k2: 'A' });
});

test('classeur des notes : aucun calcul de niveau à lui, il lit le bilan (types A à D, copie annulée comprise)', () => {
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const x = src.slice(src.indexOf('const _NotesExport = (function'));
  const mod = x.slice(0, x.indexOf('\n})();'));
  assert.ok(mod.length > 5000 && mod.includes('_aggregateStudentCompetence('), 'le module d\'export n\'a pas été trouvé');
  assert.ok(!/_computeStudentCompetenceLevel\(|_evalCompetenceLevel\(/.test(mod), 'le classeur recalcule un niveau au lieu de lire celui du bilan');
  assert.ok(/_computeStudentMeanForPeriod\(/.test(mod));
});

test('audit 2026-11-22 : fusion — deux appels hors créneau du même jour sont distincts', () => {
  const base = _mgBase();
  base.attendance.c1 = { a0: { id: 'a0', date: '2026-11-21', slotId: null, label: 'Matin', absents: ['s1'] } };
  setState(base);
  const o = _mgOther();
  o.attendance = { c1: {
    am: { id: 'am', date: '2026-11-21', slotId: null, label: 'Matin', absents: ['s1'] },        // le même qu'ici (autre id) : gardé ici
    pm: { id: 'pm', date: '2026-11-21', slotId: null, label: 'Après-midi', absents: ['s2'] },   // un autre : à reprendre
    p2: { id: 'p2', date: '2026-11-21', slotId: null, label: 'Soir', absents: [] },
  } };
  const plan = get(`_mergeRun(JSON.parse(JSON.stringify(S)), ${JSON.stringify(o)}, null)`);
  assert.deepEqual(plan.items.filter(i => i.key.startsWith('att:')).map(i => i.key).sort(), ['att:c1:p2', 'att:c1:pm']);
  assert.ok(plan.info.some(t => /le même appel existe déjà ici/.test(t)));
});

test('audit 2026-11-22 : fusion — devoir étendu à une autre classe, la classe et ses dates suivent', () => {
  const base = _mgBase();
  base.classes.c2 = { id: 'c2', nom: '6B', eleves: ['s3'] };
  base.eleves.s3 = { id: 's3', nom: 'C', prenom: 'c', classe_id: 'c2' };
  base.evaluations.e1.classIds = ['c1']; base.evaluations.e1.dates = { c1: '2026-11-10' };
  setState(base);
  const o = JSON.parse(JSON.stringify(base));
  o.evaluations.e1.classIds = ['c1', 'c2']; o.evaluations.e1.dates = { c1: '2026-11-10', c2: '2026-11-12' };
  o.evaluations.e1.miniNotes[0].dates = { c2: '2026-11-12' };
  o.evaluations.e1.notes.s3 = { values: { q1: 5 } };
  const plan = get(`_mergeRun(JSON.parse(JSON.stringify(S)), ${JSON.stringify(o)}, null)`);
  assert.match(plan.items.find(i => i.key === 'ev:e1').detail, /étendu à 6B/);
  ev(`_mergeRun(S, ${JSON.stringify(o)}, new Set(['ev:e1']))`);
  assert.deepEqual(get('S.evaluations.e1.classIds'), ['c1', 'c2']);
  assert.deepEqual(get('S.evaluations.e1.dates'), { c1: '2026-11-10', c2: '2026-11-12' });
  assert.deepEqual(get('S.evaluations.e1.miniNotes[0].dates'), { c2: '2026-11-12' });
  assert.equal(get(`_evalIncludesClass(S.evaluations.e1, 'c2')`), true);
  assert.equal(get('S.evaluations.e1.notes.s3.values.q1'), 5);
});

test('audit 2026-11-22 : fusion — ce qui diffère hors appels et devoirs est signalé, jamais « tout est déjà ici »', () => {
  const base = _mgBase();
  setState(base);
  const o = JSON.parse(JSON.stringify(base));
  o.eleves.s1.oublis = 3; o.reunions = { r1: { id: 'r1', titre: 'Sixièmes' } };
  const plan = get(`_mergeRun(JSON.parse(JSON.stringify(S)), ${JSON.stringify(o)}, null)`);
  assert.deepEqual(plan.items, []);
  const line = plan.info.find(t => /diffère aussi sur/.test(t));
  assert.ok(line, 'une ligne dit ce qui diffère');
  assert.match(line, /1 fiche d'élève/); assert.match(line, /les réunions/);
  // Deux versions identiques (ordre des clés différent) : rien à signaler.
  const same = { seatingSnapshots: {}, evaluations: base.evaluations, attendance: base.attendance, eleves: base.eleves, classes: base.classes };
  assert.deepEqual(get(`_mergeRun(JSON.parse(JSON.stringify(S)), ${JSON.stringify(same)}, null)`), { items: [], info: [] });
});

test('audit 2026-11-22 : fusion — clés héritées, doublon de devoir, barème, expression, élève fantôme', () => {
  const base = _mgBase();
  base.evaluations.e1.notes = { s1: { values: { q1: 4 } }, s2: { values: {} } };
  setState(base);
  const o = _mgOther();
  // Classe « toString » : ni existante ici, ni créée dans Object.prototype.
  o.attendance.toString = { rT: { id: 'rT', date: '2026-01-01', absents: [] } };
  // Même devoir créé séparément là-bas (autre id, même nom, même type, même classe) : décoché.
  o.evaluations.eX = { id: 'eX', type: 'A', classId: 'c1', nomCourt: 'ds1 ', miniNotes: [{ id: 'q1', max: 5 }], notes: { s1: { values: { q1: 1 } } } };
  // Barème réduit ici (q2 sur 5 ici, 9 saisi là-bas) et expression d'une case gardée.
  o.evaluations.e1.notes = { s1: { values: { q1: 3, q2: 9 }, exprs: { q1: '2+1', q2: '4+5' } } };
  // Remarque d'un élève qui n'existe que là-bas, dans une classe connue.
  o.bulletinRemarques = { c1: { d1: { s9: { T1: 'fantôme' }, s1: { T1: 'Bien' } } } };
  const plan = get(`_mergeRun(JSON.parse(JSON.stringify(S)), ${JSON.stringify(o)}, null)`);
  assert.equal(ev('Object.prototype.hasOwnProperty.call(Object.prototype.toString, "rT")'), false);
  assert.ok(!plan.items.some(i => /toString/.test(i.key)));
  assert.ok(plan.info.some(t => /sa classe n'existe pas ici/.test(t)));
  const dup = plan.items.find(i => i.key === 'evnew:eX');
  assert.equal(dup.unchecked, true); assert.match(dup.detail, /même nom existe déjà ici/);
  assert.match(plan.items.find(i => i.key === 'ev:e1').detail, /1 note au-dessus du barème d'ici/);
  ev(`_mergeRun(S, ${JSON.stringify(o)}, new Set(['ev:e1', 'rem']))`);
  assert.deepEqual(get('S.evaluations.e1.notes.s1.values'), { q1: 4, q2: 9 });
  assert.deepEqual(get('S.evaluations.e1.notes.s1.exprs'), { q2: '4+5' }, "l'expression de la case gardée (q1) ne vient pas de l'autre version");
  assert.deepEqual(get('S.bulletinRemarques'), { c1: { d1: { s1: { T1: 'Bien' } } } });
});

test('audit 2026-11-22 : fusion — compétence et discipline créées là-bas suivent le devoir repris', () => {
  const base = _mgBase();
  base.competences = { k1: { id: 'k1', code: 'K1', name: '', domainId: '' } }; base.competenceDomains = {}; base.disciplines = { d0: { id: 'd0', nom: 'PC', isPrimary: true } };
  setState(base);
  const o = _mgOther();
  o.competences = { k1: { id: 'k1', code: 'K1' }, k7: { id: 'k7', code: 'K7', name: 'Mesurer', domainId: 'dm' } };
  o.competenceDomains = { dm: { id: 'dm', code: 'D4', name: 'Domaine 4' } };
  o.disciplines = { d0: { id: 'd0', nom: 'PC', isPrimary: true }, d5: { id: 'd5', nom: 'EPI', isPrimary: true } };
  o.evaluations.e2 = { id: 'e2', type: 'D', classId: 'c1', nomCourt: 'TP', disciplineId: 'd5', miniNotes: [{ id: 'q1', competenceIds: ['k1', 'k7'] }], notes: {} };
  const plan = get(`_mergeRun(JSON.parse(JSON.stringify(S)), ${JSON.stringify(o)}, null)`);
  assert.match(plan.items.find(i => i.key === 'evnew:e2').detail, /1 compétence créée là-bas et sa discipline/);
  ev(`_mergeRun(S, ${JSON.stringify(o)}, new Set(['evnew:e2']))`);
  assert.equal(get('S.competences.k7.code'), 'K7'); assert.equal(get('S.competenceDomains.dm.code'), 'D4');
  assert.equal(get('S.disciplines.d5.isPrimary'), false, 'une seule discipline principale');
});

test('audit 2026-11-22 : Export ENT — la copie et le fichier gardent nom et remarque contre les formules', () => {
  // Par le résultat, plus par le texte du code : la copie (tabulations) et le fichier (CSV)
  // sortent du même tableau (_evalExportTable), chacun avec son échappement.
  setState({
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: '=SOMME(A1)', prenom: 'Zoé', classe_id: 'c1' }, s2: { id: 's2', nom: 'Martin', prenom: 'Ali', classe_id: 'c1' } },
    competences: { k1: { id: 'k1', code: 'K1', name: '', domainId: '' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], codeAbsent: 'A', codeNonNote: 'NN' },
    evaluations: { e1: { id: 'e1', type: 'A', classId: 'c1', noteMax: 20, nomCourt: 'DS',
      miniNotes: [{ id: 'q1', max: 4, competenceIds: ['k1'] }],
      notes: { s1: { values: { q1: 4 } }, s2: { values: { q1: 2 } } },
      studentRemarks: { s1: '+ de soin\tici\nlà ; "bien"', s2: 'ok' } } },
  });
  ev(`migrateEvalDefaults(); _renduState.evalId = 'e1'; _renduState.classId = 'c1'; _evalExportColsState = { note: true, comps: true, remarque: true };`);
  const tsv = ev(`_evalExportToTSV(S.evaluations.e1)`).split('\n').map(l => l.split('\t'));
  assert.deepEqual(tsv[0], ['Élève', 'Note /20', 'K1', 'Remarque']);
  assert.equal(tsv.length, 3, 'une remarque sur deux lignes ne coupe pas la ligne de la copie');
  const l1 = tsv.find(l => l[0].includes('SOMME'));
  assert.ok(l1[0].startsWith("'="), 'un nom qui commence par = est neutralisé à la copie');
  assert.equal(l1[3], `'+ de soin ici là ; "bien"`, 'remarque : gardée contre la formule, tabulation et retour remplacés par une espace');
  const csv = ev(`_evalExportToCSV(S.evaluations.e1)`);
  assert.ok(csv.startsWith('Élève;Note /20;K1;Remarque\n'));
  assert.ok(csv.includes(`'=SOMME(A1)`), 'un nom qui commence par = est neutralisé dans le fichier');
  assert.ok(csv.includes(`"'+ de soin\tici\nlà ; ""bien"""`), 'remarque du fichier : gardée, entre guillemets, guillemets doublés');
  // Colonnes décochées : la copie et le fichier suivent ensemble
  ev(`_evalExportColsState = { note: false, comps: true, remarque: false };`);
  assert.equal(ev(`_evalExportToTSV(S.evaluations.e1)`).split('\n')[0], 'Élève\tK1');
  assert.equal(ev(`_evalExportToCSV(S.evaluations.e1)`).split('\n')[0], 'Élève;K1');
  ev(`_evalExportColsState = { note: true, comps: true, remarque: true };`);
});

test('types A et C : la règle « Dernier / Meilleur » ne change ni l\'export ni le bilan (la moyenne fait foi)', () => {
  // Arbitrage de l'utilisateur (2026-11-22). Avant : 4/4, 4/4, 0/4 → l'Export ENT et MBN
  // recevaient 1 (« dernier ») ou 4 (« meilleur ») quand le bilan affichait 3.
  for (const type of ['A', 'C']) for (const rule of ['arithmetic', 'last', 'best', 'weightedRecency']) for (const where of ['ev', 'prefs']) {
    setState({
      classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1'], rooms: {} } },
      eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1' } },
      competences: { k1: { id: 'k1', code: 'K1', name: '', domainId: '' } },
      evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], meanRule: where === 'prefs' ? rule : 'arithmetic', codeAbsent: 'A', codeNonNote: 'NN' },
      evaluations: { e1: Object.assign({ id: 'e1', type, classId: 'c1', noteMax: 20,
        miniNotes: [{ id: 'q1', max: 4, competenceIds: ['k1'] }, { id: 'q2', max: 4, competenceIds: ['k1'] }, { id: 'q3', max: 4, competenceIds: ['k1'] }],
        notes: { s1: { values: { q1: 4, q2: 4, q3: 0 } } } }, where === 'ev' ? { meanRule: rule } : {}) },
    });
    ev('migrateEvalDefaults()');
    const bilan = get(`_evalCompetenceLevel(S.evaluations.e1, 's1', 'k1')`);
    const exp = get(`Math.round(_evalStudentCompetenceLevel(S.evaluations.e1, 's1', 'k1'))`);
    assert.equal(exp, bilan, `type ${type}, règle ${rule} (${where}) : export ${exp}, bilan ${bilan}`);
  }
  // La règle reste appliquée au type B (passations dans le temps).
  setState({
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'A', prenom: 'a', classe_id: 'c1' } },
    competences: { k1: { id: 'k1', code: 'K1', name: '', domainId: '' } },
    evalPrefs: { nbLevels: 4, maitrisePoints: [5, 8, 15, 20], meanRule: 'arithmetic', codeAbsent: 'A', codeNonNote: 'NN' },
    evaluations: { e1: { id: 'e1', type: 'B', classId: 'c1', meanRule: 'best', passations: [
      { id: 'p1', competenceIds: ['k1'], date: '2026-01-05', niveaux: { s1: { k1: 4 } } }, { id: 'p2', competenceIds: ['k1'], date: '2026-01-12', niveaux: { s1: { k1: 1 } } }] } },
  });
  ev('migrateEvalDefaults()');
  assert.equal(get(`_evalStudentCompetenceLevel(S.evaluations.e1, 's1', 'k1')`), 4);
  // Les réglages d'un devoir ne proposent la règle qu'au type B.
  const src = ev('_evalNewOnTypeChange.toString()');
  assert.match(src, /mr\.style\.display = \(type === 'B'\) \? '' : 'none'/);
});

// ─────────────────────────────────────────────────────────────────────────────
// Alternance fille-garçon le long d'un ordre de ramassage (v2.169.0) — contrainte :
// deux élèves qui se suivent dans l'ordre sont de sexes différents, alerte dès le 1er doublon.
// ─────────────────────────────────────────────────────────────────────────────
function seedGenderAlt({ nF, nM, roomGa, salleGa, seating }) {
  const eleves = {}, ids = [];
  for (let i = 0; i < nF + nM; i++) {
    const id = 'e' + i;
    eleves[id] = { id, nom: 'N' + i, prenom: 'P' + i, classe_id: 'c1', civilite: i < nF ? 'F' : 'M', tags: [] };
    ids.push(id);
  }
  // Serpentin d'une salle 3 × 4 (rangée 0 = devant), et un ordre « rangée par rangée »
  const snake = [], rows = [];
  for (let r = 0; r < 3; r++) {
    const cs = [3, 2, 1, 0];
    (r % 2 ? cs.slice().reverse() : cs).forEach(c => snake.push(`${r},${c}`));
    cs.forEach(c => rows.push(`${r},${c}`));
  }
  setState({
    eleves,
    salles: { r1: { id: 'r1', nom: 'B12', rows: 3, cols: 4, positions_vides: [], ilots: {},
      collectPatterns: [{ id: 'pS', nom: 'Serpentin', order: snake }, { id: 'pR', nom: 'Rangées', order: rows }],
      ...(salleGa ? { genderAlt: salleGa } : {}) } },
    classes: { c1: { id: 'c1', nom: '6A', eleves: ids, activeRoom: 'r1', noNeighbors: [],
      rooms: { r1: { seating: seating || {}, ipadsByPool: {}, allowedFor: {}, aeshLinks: {}, groupes: {}, posTagId: {}, aeshCount: 0,
        ...(roomGa ? { genderAlt: roomGa } : {}) } } } },
  });
  return { ids, snake };
}

test('alternance : doublons comptés dès le premier, réglage de la salle prioritaire', () => {
  const { snake } = seedGenderAlt({ nF: 2, nM: 2, roomGa: 'pS' });
  // F F M M le long du serpentin → 2 doublons
  ev(`S.classes.c1.seating = ${JSON.stringify({ [snake[0]]: 'e0', [snake[1]]: 'e1', [snake[2]]: 'e2', [snake[3]]: 'e3' })}`);
  const items = get('collectAllViolations(S.classes.c1).filter(it => it.gender).map(it => it.sid)');
  assert.deepEqual(items.sort(), ['e1', 'e3']);
  assert.equal(ev('_countPlacementViolations(S.classes.c1)'), 2);
  assert.equal(ev('_countPlacementViolations(S.classes.c1, null)'), 0);
  assert.equal(get('getPlacementViolations(S.classes.c1, "e0", ' + JSON.stringify(snake[0]) + ').length'), 1);
  // Élève sans civilité ignoré : F F (?) M → seul le doublon e0-e1 reste
  ev(`S.eleves.e2.civilite = null`);
  assert.equal(get('_genderAltDoublets(S.classes.c1, "pS").length'), 1);
  // Réglage de la salle : l'emporte sur celui de la classe ; ordre absent ou vide → aucun
  ev(`S.salles.r1.genderAlt = 'pR'`);
  assert.deepEqual(get('_genderAltSetting(S.classes.c1)'), { patternId: 'pR', scope: 'salle' });
  ev(`S.salles.r1.genderAlt = 'inconnu'; S.classes.c1.rooms.r1.genderAlt = 'pS'`);
  assert.deepEqual(get('_genderAltSetting(S.classes.c1)'), { patternId: 'pS', scope: 'classe' });
  ev(`S.salles.r1.collectPatterns[0].order = []`);
  assert.equal(get('_genderAltSetting(S.classes.c1)'), null);
});

test('alternance : le mélange atteint le minimum de doublons (6/6 → 0, 7/5 → 1, 9/3 → 5)', () => {
  for (const [nF, nM, min] of [[6, 6, 0], [7, 5, 1], [9, 3, 5]]) {
    seedGenderAlt({ nF, nM, roomGa: 'pS' });
    for (let t = 0; t < 15; t++) {
      const res = get(`(() => { const cls = S.classes.c1; const o = _defaultShuffleOptions(cls);
        const b = _computeRandomPlacement(cls, Object.assign({}, o, { reshuffle: true, pinned: {} }));
        return { v: b.violations, d: _genderAltDoublets(cls, 'pS', b.seating).length, n: Object.keys(b.seating).length }; })()`);
      assert.equal(res.n, nF + nM);
      assert.equal(res.d, min, `${nF} F / ${nM} M, tirage ${t}`);
      assert.equal(res.v, min);
    }
  }
  // Serpentin sur des rangées de 4 = damier : aucun voisin de rangée ni de colonne du même sexe
  seedGenderAlt({ nF: 6, nM: 6, roomGa: 'pS' });
  const seat = get(`_computeRandomPlacement(S.classes.c1, Object.assign({}, _defaultShuffleOptions(S.classes.c1), { reshuffle: true })).seating`);
  const civ = get('Object.fromEntries(Object.values(S.eleves).map(e => [e.id, e.civilite]))');
  const g = k => civ[seat[k]];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    if (c < 3) assert.notEqual(g(`${r},${c}`), g(`${r},${c + 1}`));
    if (r < 2) assert.notEqual(g(`${r},${c}`), g(`${r + 1},${c}`));
  }
});

test('alternance : les autres contraintes et les épingles passent avant', () => {
  const { snake } = seedGenderAlt({ nF: 6, nM: 6, roomGa: 'pS' });
  // e0 (fille) n'a droit qu'à deux places, e6 (garçon) est épinglé en tête du serpentin
  ev(`S.classes.c1.rooms.r1.allowedFor = { e0: ['${snake[0]}', '${snake[1]}'] }`);
  for (let t = 0; t < 10; t++) {
    const res = get(`(() => { const cls = S.classes.c1;
      const b = _computeRandomPlacement(cls, Object.assign({}, _defaultShuffleOptions(cls), { reshuffle: true, pinned: { e6: '${snake[0]}' } }));
      const where = {}; for (const [k, v] of Object.entries(b.seating)) where[v] = k;
      return { e0: where.e0, e6: where.e6, d: _genderAltDoublets(cls, 'pS', b.seating).length }; })()`);
    assert.equal(res.e6, snake[0]);
    assert.equal(res.e0, snake[1]);
    assert.equal(res.d, 0);
  }
  // Sans réglage (« Aucune » dans l'aperçu) : rien n'est imposé ni compté
  const v = get(`_computeRandomPlacement(S.classes.c1, Object.assign({}, _defaultShuffleOptions(S.classes.c1), { reshuffle: true, genderAlt: null })).violations`);
  assert.equal(v, 0);
});

test('alternance : la solution minimale retire les doublons évitables', () => {
  const { snake } = seedGenderAlt({ nF: 3, nM: 3, roomGa: 'pS' });
  // F F F M M M → 4 doublons ; 0 possible
  const seat = {}; ['e0', 'e1', 'e2', 'e3', 'e4', 'e5'].forEach((sid, i) => { seat[snake[i]] = sid; });
  ev(`S.classes.c1.seating = ${JSON.stringify(seat)}`);
  assert.equal(get('collectAllViolations(S.classes.c1).length'), 4);
  const fix = get('_computeMinimalFix(S.classes.c1, new Set())');
  assert.equal(fix.before, 4);
  assert.equal(fix.after, 0);
  assert.deepEqual(get('S.classes.c1.seating'), seat); // calculée sans être appliquée
  // Cas vu dans l'app : une fille glissée sur la place d'un garçon voisin → M M F F M F,
  // 2 doublons qu'UN échange retire. Les échanges « au premier mieux » s'arrêtaient à 1 sur 2.
  const seat2 = {}; ['e3', 'e4', 'e0', 'e1', 'e5', 'e2'].forEach((sid, i) => { seat2[snake[i]] = sid; });
  ev(`S.classes.c1.seating = ${JSON.stringify(seat2)}`);
  for (let t = 0; t < 20; t++) {
    const f = get('_computeMinimalFix(S.classes.c1, new Set())');
    assert.equal(f.before, 2);
    assert.equal(f.after, 0, `tirage ${t}`);
    assert.equal(f.swaps.length, 1, `tirage ${t}`);
  }
  // Un élève épinglé n'est pas déplacé (e4, garçon en 2e position) : il faut alors bouger les autres
  const f = get('_computeMinimalFix(S.classes.c1, new Set(["e4"]))');
  assert.equal(f.after, 0);
  assert.equal(f.seating[snake[1]], 'e4');
});

test('alternance : portée classe ou salle à l’écriture', () => {
  seedGenderAlt({ nF: 2, nM: 2, roomGa: 'pR' });
  ev(`S.classes.c2 = { id: 'c2', nom: '6B', eleves: [], activeRoom: 'r1', rooms: { r1: { seating: {}, genderAlt: 'pR' } } }`);
  ev(`_genderAltWrite(S.classes.c1, 'pS', true)`);
  assert.equal(get('S.salles.r1.genderAlt'), 'pS');
  assert.equal(get('S.classes.c1.rooms.r1.genderAlt'), null); // réglages propres effacés
  assert.equal(get('S.classes.c2.rooms.r1.genderAlt'), null);
  assert.deepEqual(get('_genderAltSetting(S.classes.c2)'), { patternId: 'pS', scope: 'salle' });
  ev(`_genderAltWrite(S.classes.c1, 'pR', false)`);
  assert.equal(get('S.salles.r1.genderAlt'), null);
  assert.equal(get('S.classes.c1.rooms.r1.genderAlt'), 'pR');
  assert.equal(get('_genderAltSetting(S.classes.c2)'), null);
  ev(`_genderAltWrite(S.classes.c1, null, false)`);
  assert.equal(get('_genderAltSetting(S.classes.c1)'), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// ⤵ Décalage le long d'un ordre de ramassage (v2.170.0) : chaque élève avance d'une ou deux
// places, les derniers repassent en tête ; proposé toutes les N semaines de cours.
// ─────────────────────────────────────────────────────────────────────────────
function seedRot({ seat, rot, aesh, attendance, vacances } = {}) {
  const order = ['0,0', '0,1', '0,2', '0,3', '0,4'];   // une rangée de 5 tables ; '1,0' hors de l'ordre
  const eleves = {};
  for (const id of ['A', 'B', 'C', 'D', 'X']) eleves[id] = { id, nom: id, prenom: id, classe_id: 'c1', civilite: 'F', tags: [] };
  setState({
    eleves,
    ...(vacances ? { vacances } : {}),
    attendance: attendance ? { c1: attendance } : {},
    salles: { r1: { id: 'r1', nom: 'B12', rows: 2, cols: 5, positions_vides: [], ilots: {},
      collectPatterns: [{ id: 'pS', nom: 'Serpentin', order }] } },
    classes: { c1: { id: 'c1', nom: '6A', eleves: Object.keys(eleves), activeRoom: 'r1', noNeighbors: [],
      rooms: { r1: { seating: seat || {}, ipadsByPool: {}, allowedFor: {}, aeshLinks: {}, groupes: {}, posTagId: {},
        aeshCount: aesh ? 1 : 0, aeshSeating: aesh ? { 0: aesh } : {}, ...(rot ? { rotation: rot } : {}) } } } },
  });
}

test('décalage : tables occupées, toutes les tables, deux places, AESH et tables hors de l’ordre', () => {
  // A B · C D  (+ X hors de l'ordre)
  const seat = { '0,0': 'A', '0,1': 'B', '0,3': 'C', '0,4': 'D', '1,0': 'X' };
  seedRot({ seat });
  const run = o => get(`_rotCompute(S.classes.c1, ${JSON.stringify(o)})`);
  let r = run({ patternId: 'pS', step: 1, mode: 'occupied' });
  assert.deepEqual(r.seating, { '0,0': 'D', '0,1': 'A', '0,3': 'B', '0,4': 'C', '1,0': 'X' });
  assert.equal(r.moved, 4);
  r = run({ patternId: 'pS', step: 1, mode: 'all' });
  assert.deepEqual(r.seating, { '0,0': 'D', '0,1': 'A', '0,2': 'B', '0,4': 'C', '1,0': 'X' });
  r = run({ patternId: 'pS', step: 2, mode: 'occupied' });
  assert.deepEqual(r.seating, { '0,0': 'C', '0,1': 'D', '0,3': 'A', '0,4': 'B', '1,0': 'X' });
  assert.deepEqual(get('S.classes.c1.seating'), seat);   // calculé sans être appliqué
  // La table de l'AESH est sautée : elle garde sa place
  seedRot({ seat: { '0,0': 'A', '0,1': 'B', '0,3': 'C', '0,4': 'D' }, aesh: '0,2' });
  r = run({ patternId: 'pS', step: 1, mode: 'all' });
  assert.deepEqual(r.seating, { '0,0': 'D', '0,1': 'A', '0,3': 'B', '0,4': 'C' });
  // Ordre inconnu : rien ne bouge
  assert.equal(run({ patternId: 'zz', step: 1, mode: 'all' }).moved, 0);
});

test('décalage : semaines de cours comptées par les appels ou hors vacances', () => {
  // Dernier décalage le mercredi 2026-11-04 (semaine du lundi 02/11)
  const rot = { patternId: 'pS', step: 1, mode: 'occupied', every: 3, count: 'appel', since: '2026-10-01', last: '2026-11-04' };
  const att = { a1: { date: '2026-11-10' }, a2: { date: '2026-11-12' }, a3: { date: '2026-11-24' }, a4: { date: '2026-11-30' } };
  seedRot({ rot, attendance: att });
  // Lundi 30/11 : semaine du 02/11 + semaines du 09/11 et du 23/11 (appels) = 3 ; celle du 16/11 sans appel ne compte pas
  assert.equal(ev(`_rotWeeksSince(S.classes.c1, S.classes.c1.rooms.r1.rotation, '2026-11-30')`), 3);
  assert.ok(get(`_rotDue(S.classes.c1, '2026-11-30')`));
  assert.equal(get(`_rotDue(S.classes.c1, '2026-11-27')`), null);   // la semaine du 23/11 n'est pas finie
  // « Plus tard » : plus proposé ce jour-là, de nouveau le lendemain
  ev(`S.classes.c1.rooms.r1.rotation.snooze = '2026-11-30'`);
  assert.equal(get(`_rotDue(S.classes.c1, '2026-11-30')`), null);
  assert.ok(get(`_rotDue(S.classes.c1, '2026-12-01')`));
  // Hors vacances : 02/11, 09/11, 16/11, 23/11 → 4 semaines ; vacances du 14 au 22/11 (semaine du 16/11 entière) → 3
  ev(`S.classes.c1.rooms.r1.rotation.count = 'cal'`);
  assert.equal(ev(`_rotWeeksSince(S.classes.c1, S.classes.c1.rooms.r1.rotation, '2026-11-30')`), 4);
  ev(`S.vacances = [{ debut: '2026-11-14', fin: '2026-11-22', nom: 'Test' }, { debut: 'n/importe', fin: '2026-01-01' }]`);
  assert.equal(ev(`_rotWeeksSince(S.classes.c1, S.classes.c1.rooms.r1.rotation, '2026-11-30')`), 3);
  // Vacances qui ne couvrent qu'une partie de la semaine : elle compte
  ev(`S.vacances = [{ debut: '2026-11-16', fin: '2026-11-18' }]`);
  assert.equal(ev(`_rotWeeksSince(S.classes.c1, S.classes.c1.rooms.r1.rotation, '2026-11-30')`), 4);
  // « À la main seulement » : jamais proposé
  ev(`S.classes.c1.rooms.r1.rotation.every = 0`);
  assert.equal(get(`_rotDue(S.classes.c1, '2027-06-30')`), null);
});

test('décalage : import et chargement de S.vacances', () => {
  assert.equal(ev(`_validateImport({ classes: {}, eleves: {}, vacances: [{ debut: '2026-10-17', fin: '2026-11-02', nom: 'Toussaint' }] })`), null);
  setState({ classes: {}, eleves: {}, vacances: { pas: 'un tableau' } });
  ev('postLoadHook()');
  assert.equal(get('S.vacances'), null);
});

test('Résultats d\'un devoir (type A) : la question montre la valeur comptée, malus ou bonus d\'un commentaire compris', () => {
  setState({
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2', 's3'], rooms: {} } },
    eleves: { s1: { id: 's1', nom: 'Alpha', prenom: 'a', classe_id: 'c1' },
              s2: { id: 's2', nom: 'Beta', prenom: 'b', classe_id: 'c1' },
              s3: { id: 's3', nom: 'Gamma', prenom: 'c', classe_id: 'c1' } },
    salles: {}, competences: {},
    evalPrefs: { nbLevels: 4, codeAbsent: 'A', codeNonNote: 'NN' },
    evaluations: { eA: { id: 'eA', type: 'A', nomCourt: 'A', classIds: ['c1'], noteMax: 20,
      miniNotes: [{ id: 'm1', label: 'Q1', max: 4 }],
      notes: { s1: { values: { m1: 4 }, comments: { m1: ['-1 pt bavardage'] } },
               s2: { values: { m1: 4 }, comments: { m1: ['+1 pt soin'] } },   // borné au maximum : rien à signaler
               s3: { values: { m1: 2 }, comments: { m1: ['+1 pt soin'] } } } } },
  });
  for (const mode of ['bilan', 'proj']) {
    ev(`_renduState = { evalId: 'eA', classId: 'c1', mode: '${mode}', sort: 'nom', names: 'full', groups: { ${mode}: new Set(['q', 'note']) } };
      { const _g = document.getElementById; document.getElementById = () => document.createElement('div');
        try { _renduRender(); } finally { document.getElementById = _g; } }`);
    const tsv = JSON.parse(ev('JSON.stringify(_renduState.lastTsv)'));
    const iQ = tsv[0].indexOf('Q1');
    const byName = Object.fromEntries(tsv.slice(1).map(r => [r[0].split(' ')[0], r]));
    assert.equal(byName.ALPHA[iQ], '3', `${mode} : 4 − 1 pt = 3, comme la note`);
    assert.equal(byName.BETA[iQ], '4', `${mode} : bonus borné au maximum`);
    assert.equal(byName.GAMMA[iQ], '3', `${mode} : 2 + 1 pt = 3`);
    assert.equal(byName.ALPHA[tsv[0].indexOf('Note /20')], '15');
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Sonneries (v2.171.0) : chaque son du catalogue se joue « à blanc » (blip sans contexte audio),
// chaque note a une fréquence valide, et les deux menus proposent exactement le catalogue.
// ─────────────────────────────────────────────────────────────────────────────
test('sonneries : chaque son se joue, notes valides, durées raisonnables', () => {
  const r = JSON.parse(ev(`(() => {
    const bad = [], _h = _sndHz;
    _sndHz = sp => { const f = _h(sp); if (!(f > 0) && sp !== 0 && sp !== '0' && sp !== '' && sp != null) bad.push(String(sp)); return f; };
    const out = {};
    try {
      for (const t of new Set([..._TIMER_SOUND_TYPES, ..._NOISE_SOUND_TYPES])) {
        if (t.endsWith('-random')) continue;
        const calls = []; const blip = (f, st, d, p) => calls.push([f, st, d, p]);
        const len = _noiseBuildPattern(t, blip);
        out[t] = { len, n: calls.length, badF: calls.filter(c => !(c[0] > 20 && c[0] < 20000) || !(c[1] >= 0) || !(c[2] > 0) || !(c[3] > 0)).length };
      }
    } finally { _sndHz = _h; }
    return JSON.stringify({ out, bad, A4: _h('A4'), Bb4: _h('Bb4'), Cs5: _h('C#5'), long: [..._SND_LONG_TYPES] });
  })()`));
  assert.deepEqual(r.bad, [], 'notes illisibles : ' + r.bad.join(', '));
  assert.equal(r.A4, 440); assert.ok(Math.abs(r.Bb4 - 466.16) < .01); assert.ok(Math.abs(r.Cs5 - 554.37) < .01);
  for (const [t, o] of Object.entries(r.out)) {
    assert.ok(o.len > 0 && Number.isFinite(o.len), t + ' : durée ' + o.len);
    assert.ok(o.n > 0, t + ' : aucune note');
    assert.equal(o.badF, 0, t + ' : note hors gamme');
  }
  for (const t of r.long.filter(t => t !== 'westminster' && !t.endsWith('-random') && t !== 'saison-auto')) assert.ok(r.out[t] && r.out[t].len >= 5 && r.out[t].len <= 12, t + ' : ' + (r.out[t] ? r.out[t].len.toFixed(1) + ' s' : 'absent des menus'));
});

// Sonneries des saisons (v2.174.0) : la période du jour suit les dates réglées, Pâques et Mardi gras
// sont calculés, chaque période se désactive, le reste de l'année tire les jeux vidéo rétro, et chaque
// période ne propose que des airs qui existent.
test('sonneries des saisons : période du jour, Pâques, Carnaval, réglages', () => {
  const r = JSON.parse(ev(`(() => {
    const def = { starts: {}, ends: {}, off: {} };
    for (const S0 of _SND_SEASONS) { def.starts[S0.k] = _sndParseDM(S0.start); def.ends[S0.k] = _sndParseDM(S0.end); }
    const at = (y, m, d, pr, vac) => _sndSeasonOf(new Date(y, m - 1, d, 10), pr || def, vac || []).k;
    const toussaint = [{ debut: '2026-10-17', fin: '2026-11-01' }];
    const easter = [2024, 2025, 2026, 2027, 2038].map(y => { const e = _sndEaster(y); return y + '-' + (e.getMonth() + 1) + '-' + e.getDate(); });
    const days = {
      rentree: at(2026, 9, 1), finAout: at(2026, 8, 24), automne: at(2026, 10, 10), halloween: at(2026, 10, 31), toussaint: at(2026, 11, 4), novembre: at(2026, 11, 5),
      noel: at(2026, 12, 2), nouvelan: at(2026, 12, 30), janvier: at(2027, 1, 10), hiver: at(2027, 1, 25), carnaval: at(2026, 2, 17), cendres: at(2026, 2, 18),
      printemps: at(2026, 3, 25), paques: at(2026, 4, 2), poisson: at(2026, 4, 1), apresPaques: at(2026, 4, 12), avril: at(2026, 4, 13), mai: at(2026, 5, 9), musique: at(2026, 6, 19), dimanche21: at(2026, 6, 21), ete: at(2026, 6, 20), juin: at(2026, 6, 10), juillet: at(2026, 7, 20),
    };
    const off = { starts: def.starts, ends: def.ends, off: { halloween: true, poisson: true } };
    const moved = { starts: { ...def.starts, rentree: 901 }, ends: def.ends, off: {} };
    const unknown = [];
    for (const P of [..._SND_SEASONS, ..._SND_FEASTS]) for (const t of P.types) if (!_SND_PATTERNS[t] || !_TIMER_SOUND_TYPES.includes(t) || !_NOISE_SOUND_TYPES.includes(t)) unknown.push(t);
    const used = new Set([..._SND_SEASONS, ..._SND_FEASTS].flatMap(P => P.types));
    const unused = _SND_SEASON_TYPES.filter(t => !used.has(t));
    const picks = new Set(); for (let i = 0; i < 100; i++) picks.add(_sndSeasonPick(new Date(2026, 9, 31)));
    const vacs = { avant: at(2026, 10, 9, null, toussaint), semaineAvant: at(2026, 10, 12, null, toussaint), vendredi: at(2026, 10, 16, null, toussaint), retour: at(2026, 11, 3, null, toussaint), sansVac: at(2026, 10, 12),
      poissonSamedi: at(2028, 4, 1), poissonVendredi: at(2028, 3, 31) };
    return JSON.stringify({ easter, days, vacs, offH: at(2026, 10, 31, off), offP: at(2026, 4, 1, off), moved: [at(2026, 8, 28, moved), at(2026, 9, 2, moved)],
      parse: ['25/08', '1/9', '31/02', '00/05', 'abc', '15.06'].map(_sndParseDM), fmt: _sndFmtDM(825), unknown, unused, picks: [...picks],
      resolved: _TIMER_SOUND_TYPES.includes(_resolveTimerSoundType('saison-auto')) ? 'ok' : 'ko',
      ordinary: [...new Set(Array.from({ length: 60 }, () => _sndSeasonPick(new Date(2026, 10, 10))))].sort(),
      noiseLen: _noiseBuildPattern('saison-auto', () => {}) });
  })()`));
  assert.deepEqual(r.easter, ['2024-3-31', '2025-4-20', '2026-4-5', '2027-3-28', '2038-4-25']);
  assert.deepEqual(r.days, { rentree: 'rentree', finAout: 'ordinaire', automne: 'automne', halloween: 'halloween', toussaint: 'halloween', novembre: 'ordinaire',
    noel: 'noel', nouvelan: 'nouvelan', janvier: 'nouvelan', hiver: 'hiver', carnaval: 'carnaval', cendres: 'ordinaire',
    printemps: 'printemps', paques: 'paques', poisson: 'poisson', apresPaques: 'paques', avril: 'printemps', mai: 'mai', musique: 'musique', dimanche21: 'ete', ete: 'ete', juin: 'ordinaire', juillet: 'ordinaire' });
  assert.deepEqual(r.vacs, { avant: 'automne', semaineAvant: 'halloween', vendredi: 'halloween', retour: 'halloween', sansVac: 'automne', poissonSamedi: 'printemps', poissonVendredi: 'poisson' },
    'Halloween presque entier pendant la Toussaint : la semaine de classe avant ; 1er avril un samedi : le vendredi');
  assert.equal(r.offH, 'ordinaire'); assert.equal(r.offP, 'paques');
  assert.deepEqual(r.moved, ['ordinaire', 'rentree']);
  assert.deepEqual(r.parse, [825, 901, null, null, null, 615]); assert.equal(r.fmt, '25/08');
  assert.deepEqual(r.unknown, []);
  assert.deepEqual(r.unused, ['anniversaire'], 'seul « Joyeux anniversaire » est hors calendrier');
  assert.ok(r.picks.length >= 3 && r.picks.every(t => t.startsWith('halloween-')), r.picks.join(', '));
  assert.equal(r.resolved, 'ok');
  assert.deepEqual(r.ordinary, ['mario', 'pacman', 'tetris'], 'en période ordinaire : les jeux vidéo rétro');
  assert.ok(r.noiseLen > 0);
});

// Réunions (v2.176.0) : les trois zones de texte grandissent avec leur contenu, à la saisie et au rendu.
test('réunions : « ce que je veux dire » et les notes d\'entretien suivent la longueur du texte', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  for (const id of ['rw-reu-ta', 'reu-prep-ta', 'reu-note']) {
    const m = new RegExp('<textarea id="' + id + '"[^>]*>').exec(html);
    assert.ok(m, id + ' introuvable');
    assert.match(m[0], /class="[^"]*\bta-auto\b/, id + ' : classe ta-auto');
    assert.match(m[0], /oninput="[^"]*_taGrow\(this\)/, id + ' : _taGrow(this) à la saisie');
  }
  assert.match(html, /_navBadgeRender\(\);\n  _reuClockTick\(\);\n  _taGrowAll\(wrap\);/, 'renderReunions mesure ses zones au rendu');
  assert.match(html, /_taGrowAll\(body\);\n  if \(_isFicheWin\(\)\)/, 'la fiche élève mesure ses zones au rendu');
});

test('erreurs : l\'avertissement « ResizeObserver loop » du navigateur n\'est pas une erreur', () => {
  const r = JSON.parse(ev(`JSON.stringify(['ResizeObserver loop completed with undelivered notifications.', 'ResizeObserver loop limit exceeded', 'TypeError: x is undefined'].map(m => _BENIGN_ERROR_RE.test(m)))`));
  assert.deepEqual(r, [true, true, false]);
});

// Vacances officielles (v2.175.0) : la zone scolaire suffit — calendrier du ministère embarqué, jours fériés.
test('vacances officielles : zone scolaire, jours fériés, chargement, calendrier à jour', () => {
  setState({ classes: {}, eleves: {}, vacancesZone: 'A', vacances: [{ debut: '2026-06-05', fin: '2026-06-05', nom: 'Pont' }] });
  const r = JSON.parse(ev(`(() => {
    const L = _vacList();
    const tous = L.find(v => v.debut === '2026-10-17');
    const school = (y, m, d) => _sndSchoolDay(new Date(y, m - 1, d), L);
    return JSON.stringify({ n: L.length, tous, manual: L.some(v => v.nom === 'Pont'), sorted: L.every((v, i) => !i || L[i - 1].debut <= v.debut),
      halloween: _sndSeasonOf(new Date(2026, 9, 13), { starts: Object.fromEntries(_SND_SEASONS.map(S0 => [S0.k, _sndParseDM(S0.start)])), ends: Object.fromEntries(_SND_SEASONS.map(S0 => [S0.k, _sndParseDM(S0.end)])), off: {} }).k,
      days: [school(2026, 10, 16), school(2026, 10, 19), school(2026, 11, 11), school(2027, 5, 6), school(2027, 5, 7), school(2027, 5, 17), school(2026, 6, 5), school(2026, 6, 8)],
      zones: _VAC_ZONES.map(z => z[0]).filter(z => !_VAC_OFFICIAL[z] || !_VAC_OFFICIAL[z].length),
      bad: Object.entries(_VAC_OFFICIAL).flatMap(([z, l]) => l.filter(([a, b]) => !(_rotDate(a) && _rotDate(b) && a <= b)).map(v => z + ' ' + v.join(' '))),
      lastABC: ['A', 'B', 'C'].map(z => _VAC_OFFICIAL[z][_VAC_OFFICIAL[z].length - 1][1]) });
  })()`));
  assert.deepEqual(r.tous, { debut: '2026-10-17', fin: '2026-11-01', nom: 'Toussaint', officiel: true });
  assert.ok(r.manual && r.sorted && r.n > 15);
  assert.equal(r.halloween, 'halloween', 'zone A : la semaine avant la Toussaint joue Halloween');
  assert.deepEqual(r.days, [true, false, false, false, false, false, false, true], 'vendredi avant la Toussaint en classe ; Toussaint, 11 novembre, Ascension et son pont, lundi de Pentecôte, pont saisi à la main : pas de classe');
  assert.deepEqual(r.zones, []); assert.deepEqual(r.bad, []);
  // Le calendrier embarqué doit couvrir au moins huit mois devant nous : sinon, le relever à nouveau sur
  // data.education.gouv.fr (jeu « fr-en-calendrier-scolaire ») — cf. _VAC_OFFICIAL.
  const horizon = new Date(Date.now() + 240 * 864e5).toISOString().slice(0, 10);
  for (const last of r.lastABC) assert.ok(last >= horizon, 'calendrier officiel à rafraîchir : il s\'arrête au ' + last);
  // Une zone inconnue est retirée au chargement ; l'import l'accepte (texte simple).
  setState({ classes: {}, eleves: {}, vacancesZone: 'Atlantide' });
  ev('postLoadHook()');
  assert.equal(get('S.vacancesZone'), null);
  assert.equal(ev(`_validateImport({ classes: {}, eleves: {}, vacancesZone: 'B' })`), null);
});

test('sonneries : les menus du sonomètre et du minuteur proposent exactement le catalogue', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const opts = id => { const m = new RegExp('<select id="' + id + '"[\\s\\S]*?</select>').exec(html); return [...m[0].matchAll(/<option value="([^"]+)"/g)].map(x => x[1]); };
  assert.deepEqual(opts('noise-sound-type').sort(), JSON.parse(ev('JSON.stringify(_NOISE_SOUND_TYPES)')).sort());
  assert.deepEqual(opts('timer-sound-type').sort(), JSON.parse(ev('JSON.stringify(_TIMER_SOUND_TYPES)')).sort());
});

test('sonneries : anciens sons classiques convertis, tirage au hasard parmi les sons classiques', () => {
  const r = JSON.parse(ev(`(() => {
    const keepT = _timerSettings.soundType, keepN = _noiseSettings.soundType, out = {};
    for (const t of ['bell', 'beep', 'chime', 'alarm', 'digital', 'gong', 'cuckoo']) { timerSetSoundType(t); noiseSetSoundType(t); out[t] = [_timerSettings.soundType, _noiseSettings.soundType]; }
    _timerSettings.soundType = keepT; _noiseSettings.soundType = keepN;
    const picks = new Set(); for (let i = 0; i < 200; i++) picks.add(_resolveTimerSoundType('classic-random'));
    return JSON.stringify({ out, picks: [...picks], classic: _SND_CLASSIC_TYPES, def: NOISE_DEFAULTS.soundType,
      len: _noiseBuildPattern('classic-random', () => {}), unknown: _noiseBuildPattern('inconnu', () => {}) });
  })()`));
  for (const [old, [t, n]] of Object.entries(r.out)) {
    assert.ok(r.classic.includes(t) && t === n, old + ' → ' + t + ' / ' + n);
  }
  assert.ok(r.picks.every(p => r.classic.includes(p)) && r.picks.length >= 5, 'tirage : ' + r.picks.join(', '));
  assert.equal(r.def, 'tubular');
  assert.ok(r.len > 0 && r.unknown > 0);
});

test('voix du minuteur : noms de fichier reconnus, une phrase pour chaque moment et chaque fin', () => {
  const k = JSON.parse(ev(`JSON.stringify(['r900.ogg', 'fin-tt.mp3', 'fin-tiers.wav', 'r10.opus', 'R900.ogg', 'r900.txt', 'r45.ogg', '__proto__.ogg', 'constructor.wav', 'fin'].map(_voiceKeyOf))`));
  assert.deepEqual(k, ['r900', 'fin-tt', 'fin-tiers', 'r10', null, null, null, null, null, null]);
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const box = /<div class="timer-ann-opts" id="timer-announce-opts">([\s\S]*?)<\/div>/.exec(html)[1];
  const secs = [...box.matchAll(/value="(\d+)"/g)].map(m => m[1]);
  const phrases = JSON.parse(ev('JSON.stringify(_VOICE_PHRASES)'));
  assert.ok(secs.length >= 8);
  for (const s of secs) {
    assert.ok(phrases['r' + s], 'pas de phrase pour ' + s + ' s');
    assert.equal(phrases['r' + s], ev('_timerAnnounceText(' + s + ')'), 'la phrase enregistrée doit dire la même chose que la voix du navigateur');
  }
  // Chaque appel de _timerSpeak porte la clé de sa phrase
  const calls = [...html.matchAll(/_timerSpeak\(([^;]*?)\);/g)].map(m => m[1]).filter(a => !a.startsWith('text'));
  for (const c of calls) assert.match(c, /,\s*('[a-z0-9-]+'|'r' \+ toSpeak)\s*$/, 'appel sans clé : _timerSpeak(' + c + ')');
});

test('voix du minuteur : la phrase enregistrée passe avant la voix du navigateur, et seulement si le réglage le permet', () => {
  const r = JSON.parse(ev(`(() => {
    const played = [], keep = _voicePlay, keepM = _timerSettings.voiceMine;
    _voicePlay = key => { played.push(key); return key === 'r300'; };
    try {
      _timerSettings.voiceMine = true; _timerSpeak('Il reste 5 minutes', 'r300'); _timerSpeak('Il reste 10 secondes', 'r10');
      _timerSettings.voiceMine = false; _timerSpeak('Il reste 5 minutes', 'r300');
    } finally { _voicePlay = keep; _timerSettings.voiceMine = keepM; }
    return JSON.stringify(played);
  })()`));
  assert.deepEqual(r, ['r300', 'r10']);
});

// ─────────────────────────────────────────────────────────────────────────────
// Redimensionner une salle — _remapSalleKeys, source unique de ce qui est indexé
// par place « r,c ». Jusqu'en 2.179.0 la liste existait deux fois (colonnes, rangées)
// et les mêmes structures manquaient aux deux : AESH, places exclues du QCM, ordres
// de ramassage, AESH des instantanés.
// ─────────────────────────────────────────────────────────────────────────────
function salleState() {
  return {
    eleves: { e1: { id: 'e1', nom: 'A', prenom: 'a', classe_id: 'A' }, e2: { id: 'e2', nom: 'B', prenom: 'b', classe_id: 'A' } },
    classes: { A: { id: 'A', nom: 'A', eleves: ['e1', 'e2'], activeRoom: 's1', rooms: { s1: {
      seating: { '0,0': 'e1', '1,2': 'e2' }, groupes: { '0,0': 1 }, posTagId: { '1,0': 't1' },
      ipads: { '0,0': 4 }, ipads_g1: { '1,0': 1 }, ipads_g2: { '0,0': 2 }, ipads_g3: { '1,0': 3 },
      ipadsByPool: { p1: { ce: { '0,0': 9 }, g1: { '1,0': 8 }, g2: { '0,0': 7 }, g3: { '1,0': 6 } } },
      allowedFor: { e1: ['0,0', '1,0'], e2: ['2,0'] },
      aeshCount: 2, aeshSeating: { 0: '0,1', 1: '2,0' }, aeshLinks: { 0: ['e1'] },
    } } } },
    salles: { s1: { nom: 'S', rows: 3, cols: 3, positions_vides: ['2,2', '0,0'], qcmExcluded: ['1,0', '2,1'],
      ilots: { i1: { cells: ['0,0', '0,1'] }, i2: { cells: ['2,0'] } },
      collectPatterns: [{ id: 'p', nom: 'Serpent', order: ['0,0', '0,1', '0,2', '1,2', '1,1', '1,0', '2,0'] }] } },
    snapshots: { n1: { id: 'n1', type: 'positions', classId: 'A', salleId: 's1',
      data: { seating: { '0,0': 'e1', '2,0': 'e2' }, aeshCount: 1, aeshSeating: { 0: '1,0' }, aeshLinks: {} } } },
    movedHighlights: { A: { s1: { keys: ['0,0', '1,2'], ts: 1 } } },
    // Plans figés : un appel et un devoir pris dans la salle (photos rangées par empreinte)
    attendance: { A: { r1: { id: 'r1', date: '2020-01-06', absents: [], retards: {}, seatingHash: 'aaaaaaaa',
      aeshSalleIdSnap: 's1', aeshSeatingSnap: { 0: '1,0', 1: '2,2' } } } },
    evaluations: { ev1: { id: 'ev1', type: 'A', classId: 'A', classIds: ['A'], date: '2020-01-06', miniNotes: [], notes: {},
      seatingHashes: { A: 'bbbbbbbb' }, seatingHash: 'bbbbbbbb', seatingRoomIds: { A: 's1' } } },
    seatingSnapshots: { aaaaaaaa: { '0,0': 'e1', '1,2': 'e2' }, bbbbbbbb: { '0,0': 'e2', '2,0': 'e1' } },
  };
}
// Toutes les chaînes « r,c » (clés ET valeurs) de ce qui dépend de la salle s1.
function placeKeys() {
  const roots = get(`[S.salles.s1, Object.values(S.classes).map(c => c.rooms && c.rooms.s1), ` +
    `Object.values(S.snapshots || {}).filter(n => n && n.salleId === 's1'), Object.values(S.movedHighlights || {}).map(b => b && b.s1), ` +
    `S.seatingSnapshots, Object.values(S.attendance || {}).map(recs => Object.values(recs).map(r => r.aeshSeatingSnap))]`);
  const out = [];
  (function walk(v) {
    if (typeof v === 'string') { if (/^\d+,\d+$/.test(v)) out.push(v); return; }
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v) && /^\d+,\d+$/.test(k)) out.push(k); walk(x); }
  })(roots);
  return out;
}

test('Redimensionner une salle : une colonne de plus décale TOUT, AESH, QCM et ordres de ramassage compris', () => {
  setState(salleState());
  ev(`S.salles.s1.cols = 4; _shiftSalleColumns('s1', 1, 4);`);
  const room = get(`S.classes.A.rooms.s1`), salle = get(`S.salles.s1`), snap = get(`S.snapshots.n1.data`);
  assert.deepEqual(room.seating, { '0,1': 'e1', '1,3': 'e2' });
  assert.deepEqual(room.aeshSeating, { 0: '0,2', 1: '2,1' }, 'les AESH suivent leurs voisins');
  assert.deepEqual(room.aeshLinks, { 0: ['e1'] }, 'les liens AESH → élèves ne sont pas des places');
  assert.deepEqual(room.allowedFor, { e1: ['0,1', '1,1'], e2: ['2,1'] });
  assert.deepEqual(room.ipadsByPool.p1, { ce: { '0,1': 9 }, g1: { '1,1': 8 }, g2: { '0,1': 7 }, g3: { '1,1': 6 } });
  assert.deepEqual(salle.positions_vides, ['2,3', '0,1']);
  assert.deepEqual(salle.qcmExcluded, ['1,1', '2,2'], 'les places exclues du QCM suivent');
  assert.deepEqual(salle.collectPatterns[0].order, ['0,1', '0,2', '0,3', '1,3', '1,2', '1,1', '2,1'], "l'ordre de ramassage suit");
  assert.deepEqual(snap.seating, { '0,1': 'e1', '2,1': 'e2' });
  assert.deepEqual(snap.aeshSeating, { 0: '1,1' }, "l'AESH d'un instantané suit le plan de l'instantané");
  assert.deepEqual(get(`S.movedHighlights.A.s1.keys`), ['0,1', '1,3']);
});

test('Redimensionner une salle : colonnes et rangées retirées emportent leurs occupants, AESH rendues aux non placés', () => {
  setState(salleState());
  ev(`S.salles.s1.cols = 2; _shiftSalleColumns('s1', -1, 2);`);
  let room = get(`S.classes.A.rooms.s1`), salle = get(`S.salles.s1`);
  assert.deepEqual(room.seating, { '1,1': 'e2' });
  assert.deepEqual(room.aeshSeating, { 0: '0,0' }, "l'AESH de la colonne retirée n'a plus de place (plus de clé fantôme)");
  assert.deepEqual(room.allowedFor, {}, 'un élève sans place autorisée restante perd sa contrainte');
  assert.deepEqual(salle.qcmExcluded, ['2,0']);
  assert.deepEqual(Object.keys(salle.ilots), ['i1'], "l'îlot vidé disparaît");
  assert.deepEqual(salle.ilots.i1.cells, ['0,0']);
  assert.deepEqual(salle.collectPatterns[0].order, ['0,0', '0,1', '1,1', '1,0']);
  assert.deepEqual(get(`S.snapshots.n1.data.aeshSeating`), {});

  setState(salleState());
  ev(`S.salles.s1.rows = 2; _truncateSalleRows('s1', 2);`);
  room = get(`S.classes.A.rooms.s1`); salle = get(`S.salles.s1`);
  assert.deepEqual(room.seating, { '0,0': 'e1', '1,2': 'e2' });
  assert.deepEqual(room.aeshSeating, { 0: '0,1' }, "l'AESH de la rangée retirée n'a plus de place");
  assert.deepEqual(room.allowedFor, { e1: ['0,0', '1,0'] });
  assert.deepEqual(salle.positions_vides, ['0,0']);
  assert.deepEqual(salle.qcmExcluded, ['1,0']);
  assert.deepEqual(salle.collectPatterns[0].order, ['0,0', '0,1', '0,2', '1,2', '1,1', '1,0']);
  assert.deepEqual(get(`S.snapshots.n1.data`).seating, { '0,0': 'e1' });
  // Salle inconnue, décalage nul : rien ne bouge, rien ne plante
  const avant = ev(`JSON.stringify(S)`);
  ev(`_shiftSalleColumns('s1', 0, 3); _shiftSalleColumns('nope', 1, 4); _truncateSalleRows('nope', 1);`);
  assert.equal(ev(`JSON.stringify(S)`), avant);
});

test('Redimensionner une salle : balayage — après +1 colonne, plus aucune place de la colonne 0 ne subsiste', () => {
  setState(salleState());
  assert.ok(placeKeys().some(k => k.endsWith(',0')), 'le jeu de départ doit porter des places en colonne 0');
  ev(`S.salles.s1.cols = 4; _shiftSalleColumns('s1', 1, 4);`);
  const restes = placeKeys().filter(k => k.endsWith(',0'));
  assert.deepEqual(restes, [], 'structure indexée par place oubliée par _remapSalleKeys : ajoute-la à cette fonction (colonnes ET rangées en héritent)');
  // Méta-test : une structure que _remapSalleKeys ne connaît pas DOIT être vue par le balayage.
  setState(salleState());
  ev(`S.classes.A.rooms.s1.structureOubliee = { '1,0': 1 }; S.salles.s1.cols = 4; _shiftSalleColumns('s1', 1, 4);`);
  assert.deepEqual(placeKeys().filter(k => k.endsWith(',0')), ['1,0'], 'le balayage ne voit plus un oubli : il ne prouve plus rien');
});

test('Redimensionner une salle : les plans figés des appels et des devoirs suivent, les autres salles ne bougent pas', () => {
  setState(salleState());
  // Un appel pris dans une AUTRE salle, deux appels sans salle retenue (classe dont la salle
  // active est s1, puis s2), et un plan partagé par empreinte entre un appel de s1 et un de s2.
  ev(`S.salles.s2 = { nom: 'T', rows: 3, cols: 3, positions_vides: [] };
      S.classes.B = { id: 'B', nom: 'B', eleves: [], activeRoom: 's2', rooms: { s1: { seating: {} }, s2: { seating: {} } } };
      S.attendance.A.r2 = { id: 'r2', date: '2020-01-07', seatingHash: 'cccccccc', aeshSalleIdSnap: 's2', aeshSeatingSnap: { 0: '1,0' } };
      S.attendance.A.r3 = { id: 'r3', date: '2020-01-08', seatingHash: 'aaaaaaaa', aeshSalleIdSnap: 's2' };
      S.attendance.A.r4 = { id: 'r4', date: '2019-01-08', seatingHash: 'dddddddd' };
      S.attendance.B = { r5: { id: 'r5', date: '2019-01-08', seatingHash: 'eeeeeeee' } };
      S.seatingSnapshots.cccccccc = { '0,0': 'e1' }; S.seatingSnapshots.dddddddd = { '2,0': 'e2' }; S.seatingSnapshots.eeeeeeee = { '0,0': 'x' };
      S.salles.s1.cols = 4; _shiftSalleColumns('s1', 1, 4);`);
  const plan = h => get(`_getSeatingSnapshot(${JSON.stringify(h)})`);
  const att = get(`S.attendance`), evl = get(`S.evaluations.ev1`);
  assert.deepEqual(plan(att.A.r1.seatingHash), { '0,1': 'e1', '1,3': 'e2' }, "le plan de l'appel suit la salle");
  assert.deepEqual(att.A.r1.aeshSeatingSnap, { 0: '1,1', 1: '2,3' }, "les AESH de l'appel suivent");
  assert.deepEqual(plan(evl.seatingHashes.A), { '0,1': 'e2', '2,1': 'e1' }, 'le plan du devoir suit');
  assert.equal(evl.seatingHash, evl.seatingHashes.A, "l'ancien champ à une classe, posé en double, suit aussi");
  assert.deepEqual(plan(att.A.r4.seatingHash), { '2,1': 'e2' }, "appel sans salle retenue : celle de la classe (salle active), où il est redessiné");
  assert.equal(get(`S.seatingSnapshots[${JSON.stringify(att.A.r1.seatingHash)}] !== undefined && _hashString(_serializeSeating(S.seatingSnapshots[${JSON.stringify(att.A.r1.seatingHash)}]))`),
    att.A.r1.seatingHash, 'le plan décalé est rangé sous sa propre empreinte');
  // Autre salle : rien ne bouge, y compris quand le plan est partagé avec un appel de s1
  assert.equal(att.A.r2.seatingHash, 'cccccccc');
  assert.deepEqual(att.A.r2.aeshSeatingSnap, { 0: '1,0' });
  assert.equal(att.A.r3.seatingHash, 'aaaaaaaa');
  assert.deepEqual(plan('aaaaaaaa'), { '0,0': 'e1', '1,2': 'e2' }, "le plan d'origine reste pour l'appel de l'autre salle");
  assert.deepEqual(plan('cccccccc'), { '0,0': 'e1' });
  // Appel sans salle retenue d'une classe dont la salle active est une autre : pas touché
  assert.equal(att.B.r5.seatingHash, 'eeeeeeee');
  assert.deepEqual(plan('eeeeeeee'), { '0,0': 'x' });
  // Les anciennes photos qui ne servent plus quittent le pool
  assert.equal(plan('bbbbbbbb'), null);
  assert.equal(plan('dddddddd'), null);

  // Colonne retirée : ses occupants quittent aussi la photo ; s'il ne reste personne, plus de photo
  setState(salleState());
  ev(`S.seatingSnapshots.bbbbbbbb = { '0,0': 'e2' }; S.salles.s1.cols = 2; _shiftSalleColumns('s1', -1, 2);`);
  assert.deepEqual(get(`_getSeatingSnapshot(S.attendance.A.r1.seatingHash)`), { '1,1': 'e2' });
  assert.deepEqual(get(`S.attendance.A.r1.aeshSeatingSnap`), { 1: '2,1' });
  assert.deepEqual(get(`S.evaluations.ev1.seatingHashes`), {}, 'devoir dont tous les élèves étaient dans la colonne retirée');
  assert.equal(get(`S.evaluations.ev1.seatingHash`), null, "et l'ancien champ ne garde pas le plan d'avant");
  assert.deepEqual(get(`Object.keys(S.seatingSnapshots)`), [get(`S.attendance.A.r1.seatingHash`)]);
  // Rangée retirée
  setState(salleState());
  // (empreinte réelle pour l'appel : dans les vraies données, la clé EST l'empreinte du contenu)
  const vraie = ev(`S.attendance.A.r1.seatingHash = _registerSeatingSnapshot({ '0,0': 'e1', '1,2': 'e2' })`);
  ev(`S.salles.s1.rows = 2; _truncateSalleRows('s1', 2);`);
  assert.deepEqual(get(`_getSeatingSnapshot(S.evaluations.ev1.seatingHashes.A)`), { '0,0': 'e2' });
  assert.deepEqual(get(`S.attendance.A.r1.aeshSeatingSnap`), { 0: '1,0' });
  assert.equal(get(`S.attendance.A.r1.seatingHash`), vraie, "plan sans élève dans la rangée retirée : inchangé, même empreinte");
  assert.deepEqual(get(`_getSeatingSnapshot(S.attendance.A.r1.seatingHash)`), { '0,0': 'e1', '1,2': 'e2' });
});

test("Redimensionner une salle : l'ordre de ramassage d'un devoir PASSÉ et celui du jour restent les mêmes", () => {
  // Régression évitée de justesse : en décalant les ordres de ramassage avec la salle (2.180.0)
  // sans décaler les plans figés, le plan du jour était réparé (3 élèves sur 30 au bon rang
  // jusque-là) mais les devoirs passés déréglés (0 sur 30). Les deux doivent tenir ensemble.
  const depart = () => {
    setState(salleState());
    // ev1 : un autre jour que l'appel → lit son propre plan figé ; ev2 : le jour de l'appel → lit
    // la photo de l'appel. Deux plans choisis pour qu'un décalage oublié change l'ordre.
    ev(`S.evaluations.ev1.date = '2020-01-09';
        S.evaluations.ev2 = { id: 'ev2', type: 'A', classId: 'A', classIds: ['A'], date: '2020-01-06', miniNotes: [], notes: {} };
        S.seatingSnapshots.aaaaaaaa = { '0,0': 'e2', '0,1': 'e1' };`);
  };
  const ordres = () => get(`({ propre: _sidsOrderedByPattern(S.classes.A, 'p', _evalPatternSeatingFor(S.evaluations.ev1, 'A')),
    appel: _sidsOrderedByPattern(S.classes.A, 'p', _evalPatternSeatingFor(S.evaluations.ev2, 'A')),
    jour: _sidsOrderedByPattern(S.classes.A, 'p') })`);
  depart();
  assert.ok(get(`_evalPatternSeatingFor(S.evaluations.ev1, 'A') && _evalPatternSeatingFor(S.evaluations.ev2, 'A')`), 'les deux devoirs passés doivent lire un plan figé');
  const avant = ordres();
  assert.deepEqual(avant, { propre: ['e2', 'e1'], appel: ['e2', 'e1'], jour: ['e1', 'e2'] });
  ev(`S.salles.s1.cols = 4; _shiftSalleColumns('s1', 1, 4);`);
  assert.deepEqual(ordres(), avant, '+1 colonne');
  ev(`S.salles.s1.cols = 5; _shiftSalleColumns('s1', 1, 5); S.salles.s1.cols = 3; _shiftSalleColumns('s1', -2, 3);`);
  assert.deepEqual(ordres(), avant, 'encore +1, puis −2 colonnes');
  // Méta-test : si les plans figés ne suivaient plus, ce test DOIT le voir.
  depart();
  const vraie = ev(`_forEachFrozenSeating`);
  try {
    ev(`_forEachFrozenSeating = function () {}; S.salles.s1.cols = 4; _shiftSalleColumns('s1', 1, 4);`);
    const sans = ordres();
    assert.deepEqual(sans.jour, avant.jour);
    assert.notDeepEqual(sans.propre, avant.propre, "le test ne voit plus un plan de devoir resté sur place : il ne prouve plus rien");
    assert.notDeepEqual(sans.appel, avant.appel, "le test ne voit plus un plan d'appel resté sur place : il ne prouve plus rien");
  } finally { app.__f = vraie; ev(`_forEachFrozenSeating = globalThis.__f`); }
});

test("Dernier fichier : seule l'étiquette est gardée, l'ancienne copie des données est retirée une fois", async () => {
  // Jusqu'en 2.179.0, chaque export, import ou restauration rangeait une copie intégrale de S
  // dans IndexedDB, pour un bouton « Recharger le dernier fichier » qui n'existe plus.
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'plan de classe.html'), 'utf8');
  assert.ok(!/saveLastFile|loadLastFile|_idbPut\(/.test(html), 'la copie intégrale du dernier fichier est de retour');
  ev(`globalThis.__vraies = [idbLoadHandleKey, _idbDelete, toast];
      globalThis.__idb = {}; globalThis.__lus = 0; globalThis.__retraits = 0; globalThis.__toasts = [];
      idbLoadHandleKey = async k => { globalThis.__lus++; return globalThis.__idb[k] || null; };
      _idbDelete = async k => { globalThis.__retraits++; delete globalThis.__idb[k]; return true; };
      toast = m => { globalThis.__toasts.push(m); }; 0`);
  const meta = () => get(`_getLastFileMeta()`), compte = () => get(`[globalThis.__lus, globalThis.__retraits]`);
  const copie = `{ label: 'a.json', date: '2026-01-01T00:00:00.000Z', data: { gros: 1 } }`;
  try {
    // 1. Venant de la 2.179.0 : étiquette avec la taille de la copie, copie dans IndexedDB
    ev(`localStorage.removeItem(LS_LAST_KEY); globalThis.__idb.lastfile = ${copie};
        localStorage.setItem(LS_LAST_META_KEY, JSON.stringify({ label: 'a.json', date: '2026-01-01T00:00:00.000Z', bytes: 123456 })); 0`);
    await ev(`_dropLastFileCopy()`);
    assert.deepEqual(get(`globalThis.__idb`), {}, 'la copie quitte IndexedDB');
    assert.deepEqual(meta(), { label: 'a.json', date: '2026-01-01T00:00:00.000Z' }, "l'étiquette reste, sans la taille");
    assert.deepEqual(compte(), [0, 1], 'sans relire le mégaoctet');
    // 2. Lancements suivants : plus rien à faire, IndexedDB n'est même pas touché
    await ev(`_dropLastFileCopy()`);
    assert.deepEqual(compte(), [0, 1]);
    // 3. Version plus ancienne : copie sans étiquette → on lui prend son nom et sa date
    ev(`localStorage.removeItem(LS_LAST_META_KEY); globalThis.__idb.lastfile = ${copie}; 0`);
    await ev(`_dropLastFileCopy()`);
    assert.deepEqual(get(`globalThis.__idb`), {});
    assert.deepEqual(meta(), { label: 'a.json', date: '2026-01-01T00:00:00.000Z' });
    // 4. Avant la 2.25.0 : la copie est dans la mémoire locale, qu'elle encombrait
    ev(`localStorage.removeItem(LS_LAST_META_KEY);
        localStorage.setItem(LS_LAST_KEY, JSON.stringify({ label: 'vieux.json', date: '2025-09-01T00:00:00.000Z', data: 'x'.repeat(200 * 1024) })); 0`);
    await ev(`_dropLastFileCopy()`);
    assert.equal(get(`localStorage.getItem(LS_LAST_KEY)`), null, "l'ancienne clé de la mémoire locale est retirée");
    assert.equal(meta().label, 'vieux.json');
    assert.equal(get(`globalThis.__toasts.length`), 1, 'la place libérée est annoncée');
    // 5. Jamais eu de copie : rien n'est écrit
    ev(`localStorage.removeItem(LS_LAST_META_KEY); globalThis.__retraits = 0; 0`);
    await ev(`_dropLastFileCopy()`);
    assert.equal(meta(), null);
    assert.equal(get(`globalThis.__retraits`), 0);
    // 6. IndexedDB refuse : rien n'est noté, on retentera
    ev(`globalThis.__idb.lastfile = ${copie}; _idbDelete = async () => { throw new Error('refus'); };
        localStorage.setItem(LS_LAST_META_KEY, JSON.stringify({ label: 'a.json', date: 'd', bytes: 9 })); 0`);
    const w = console.warn; console.warn = () => {};
    try { await ev(`_dropLastFileCopy()`); } finally { console.warn = w; }
    assert.equal(meta().bytes, 9, 'le ménage ne se note pas fait quand il a échoué');
    // 7. Un export ne note que le nom et la date
    ev(`_noteLastFile('plan-classe-2026.json')`);
    assert.deepEqual(Object.keys(meta()).sort(), ['date', 'label']);
    assert.equal(meta().label, 'plan-classe-2026.json');
  } finally {
    ev(`[idbLoadHandleKey, _idbDelete, toast] = globalThis.__vraies; localStorage.removeItem(LS_LAST_META_KEY); localStorage.removeItem(LS_LAST_KEY); 0`);
  }
});

test('_renderMemo : une valeur par couple, calculée une seule fois — null compris, et (a) distinct de (a, b)', () => {
  const r = get(`(() => {
    let n = 0;
    const f = _renderMemo((a, b) => { n++; return a === 'vide' ? null : a + '/' + b; });
    const out = [f('e1', 'c1'), f('e1', 'c1'), f('e1', 'c2'), f('e1'), f('e1'), f('vide'), f('vide'), f('e1', 0)];
    return { out, n };
  })()`);
  assert.deepEqual(r.out, ['e1/c1', 'e1/c1', 'e1/c2', 'e1/undefined', 'e1/undefined', null, null, 'e1/0']);
  assert.equal(r.n, 5, 'cinq couples distincts : cinq calculs, pas huit (un résultat null est gardé aussi)');
});

test('Note sur 20 : une seule règle, que la note soit calculée sur place ou déjà connue', () => {
  assert.deepEqual(get(`[_noteSur20({ noteMax: 10 }, 5), _noteSur20({ noteMax: 40 }, 30), _noteSur20({}, 13.5), _noteSur20({ noteMax: 10 }, null), _noteSur20({ noteMax: 10 }, 0)]`),
    [10, 15, 13.5, null, 0]);
  assert.deepEqual(get(`['toutes décimales', 'entier', 'demi-point', 'quart de point', 'dixième', 'centième'].map((t, i) => _meanGranLabel([0, 1, 0.5, 0.25, 0.1, 0.01][i]) === t)`),
    [true, true, true, true, true, true]);
});

test('Annuler / Rétablir : une seule opération dans les deux sens (piles, horloge qui ne recule pas)', () => {
  setState({ eleves: { e1: { id: 'e1', nom: 'Un', prenom: 'u' } }, classes: {}, salles: {}, clock: { autre: 7 } });
  // Dernier test du fichier : l'habillage d'écran peut être neutralisé sans gêner personne.
  ev(`closeCtxMenu=function(){}; _applyFeatureFlags=function(){}; updateUndoRedoUI=function(){}; renderUserLinks=function(){};
      _refreshOpenEvalModals=function(){}; _refreshOpenConsultModals=function(){};`);
  const r = get(`(() => {
    undoStack.length = 0; redoStack.length = 0;
    undoStack.push(JSON.stringify(S)); S.eleves.e1.nom = 'Deux'; S.clock.autre = 9;
    const log = [];
    undoLast(); log.push(S.eleves.e1.nom, undoStack.length, redoStack.length, S.clock.autre);
    redoLast(); log.push(S.eleves.e1.nom, undoStack.length, redoStack.length, S.clock.autre);
    redoLast(); log.push(S.eleves.e1.nom, undoStack.length, redoStack.length);
    return log;
  })()`);
  assert.deepEqual(r, ['Un', 0, 1, 9, 'Deux', 1, 0, 9, 'Deux', 1, 0], "le compteur d'un autre appareil ne recule ni à l'annulation ni au rétablissement");
});

test('📤 Exporter un bilan : colonnes cochées, copie et CSV gardés contre les formules (v2.181.0)', () => {
  ev(`_bilanExportState = { quoi: 'notes', vue: 'table', checked: [false, true, true],
    data: { head: ['Civilité', 'Élève', 'Remarque'], kinds: ['stu', 'stu', 'syn'],
      body: [['M.', '=SOMME(A1)', '+ de soin\\tici ; "bien"']], foot: [['', 'μ classe', '']] } };`);
  assert.deepEqual(ev(`_bilanExportText('\\t')`).split('\n').slice(-2), [`'=SOMME(A1)\t'+ de soin ici ; "bien"`, 'μ classe\t']);
  assert.ok(ev(`_bilanExportText(';')`).includes(`'=SOMME(A1);"'+ de soin\tici ; ""bien"""`));
  // Une ligne d'export a toujours autant de cases que de titres, dans les deux contenus.
  setState({
    classes: { c1: { id: 'c1', nom: '6A', eleves: ['s1', 's2'], rooms: {} } }, cur: 'c1',
    eleves: { s1: { id: 's1', nom: 'Zola', prenom: 'Zoé', classe_id: 'c1' }, s2: { id: 's2', nom: 'Aron', prenom: 'Ali', classe_id: 'c1' } },
  });
  ev(`_bilanCompState = { cls: S.classes.c1, periode: '', comps: [{ id: 'k1', code: 'K1' }], cols: [{ code: 'K1', compIds: ['k1'] }], sids: ['s1', 's2'] };
    _agg = _aggregateStudentCompetence; _aggregateStudentCompetence = (c, sid) => ({ levelMean: sid === 's1' ? 3 : 2 });`);
  const t = ev(`_bilanCompData()`), e = ev(`_bilanCompEntData()`);
  for (const d of [t, e]) assert.ok([d.kinds, ...d.body, ...d.foot].every(r => r.length === d.head.length));
  assert.equal(t.body[0][0], 'ZOLA Zoé', 'tableau affiché : ordre affiché');
  assert.equal(e.body.map(r => r.join('|')).join(' / '), 'ARON Ali|2 / ZOLA Zoé|3', 'ENT : ordre alphabétique');
  assert.equal(t.foot[0][1], '2,5', 'μ classe = moyenne des élèves affichés');
  ev(`_aggregateStudentCompetence = () => ({ levelMean: null })`);
  assert.equal(ev(`_bilanCompEntData()`).body[0][1], '—', '— = non évalué');
  ev(`_aggregateStudentCompetence = _agg`);
  ev(`_bilanCompState.cls = { id: 'autre' };`);
  assert.equal(ev(`_bilanCompData()`), null, 'jamais le tableau d\'une autre classe');
});
