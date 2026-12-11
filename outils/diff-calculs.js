/* Différentiel de CALCULS — outil de preuve d'une réécriture (non chargé par l'application).

   L'ancienne version sert d'arbitre : l'ancienne et la nouvelle sont chargées côte à côte dans
   Node (test/harness.js), et chaque fonction de calcul (notes, moyennes, niveaux, agrégations,
   infobulles) est appelée pour chaque (évaluation, élève, compétence, période), sur la démo et
   sur N variantes MUTÉES au hasard (graine fixe, donc rejouable). Toute valeur qui diffère est
   listée — NaN, undefined et exceptions compris.

   MODE D'EMPLOI
     1. L'ancienne version :   git show HEAD~1:"plan de classe.html" > /tmp/ancien.html
     2. Les données de démo :  node outils/empreinte-rendu.js --html /tmp/ancien.html --sortie /tmp/avant.json
                               (écrit /tmp/avant.json.donnees.json)
     3. node outils/diff-calculs.js --ref /tmp/ancien.html --donnees /tmp/avant.json.donnees.json
        → code de sortie 0 si tout est identique, 1 sinon.

   OPTIONS
     --cur <fichier>     version à juger (défaut : ../plan de classe.html)
     --scenarios N       nombre de variantes mutées (défaut 12 ; ~70 s)
     --fns a,b           ne comparer que ces fonctions

   Une NOUVELLE fonction de calcul s'ajoute à la liste des fonctions mesurées plus bas — sinon
   elle passe pour vérifiée. ⚠️ Données de démo uniquement : jamais les données réelles. */
const fs = require('fs'), path = require('path');
const RACINE = path.join(__dirname, '..');
const { loadApp } = require(path.join(RACINE, 'test', 'harness.js'));
const opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const REF = opt('ref'), CUR = opt('cur', path.join(RACINE, 'plan de classe.html')), DONNEES = opt('donnees');
if (!REF || !DONNEES) { console.error('Il manque --ref <ancienne version .html> ou --donnees <démo .json> (mode d\'emploi en tête du fichier).'); process.exit(2); }
const DEMO = fs.readFileSync(DONNEES, 'utf8');
const N = parseInt(opt('scenarios', '12'), 10);

const MUT = `(function (seed) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const evs = Object.values(S.evaluations);
  const clsIds = Object.keys(S.classes);
  if (rnd() < .6) S.evalPrefs.meanRule = pick(['arithmetic', 'last', 'best', 'weightedRecency']);
  if (rnd() < .3) S.evalPrefs.defaultGranularity = pick([0, .5, .25, 1, .1]);
  if (rnd() < .25) { const nb = pick([2, 3, 5, 6]); S.evalPrefs.nbLevels = nb; delete S.evalPrefs.maitriseColors; delete S.evalPrefs.maitrisePoints; delete S.evalPrefs.thresholdPercents; migrateEvalDefaults(); }
  if (rnd() < .3) S.evalPrefs.thresholdMode = pick(['midpoint', 'percent', 'custom']);
  for (const ev of evs) {
    if (rnd() < .35) ev.facultative = { active: true, mode: pick(['improveOnly', 'over10', 'bonus', undefined]) };
    if (rnd() < .08) ev.countsForMean = false;
    if (rnd() < .3) ev.coef = pick([0, .5, 1, 2, 3, null]);
    if (rnd() < .2) ev.granularity = pick([0, .5, .25, 1]);
    if (rnd() < .15) ev.noteMax = pick([10, 20, 40, 5]);
    if (rnd() < .2) ev.periode = pick(['T1', 'T2', 'T3', 'S1', 'S2', '', undefined]);
    if (ev.type === 'B') {
      if (rnd() < .6) ev.weighting = pick(['equal', 'coef', 'perCompetence']);
      if (rnd() < .5) ev.meanRule = pick(['arithmetic', 'last', 'best', 'weightedRecency', undefined]);
      for (const p of (ev.passations || [])) {
        if (rnd() < .3) p.coef = pick([0, 1, 2, .5, -1, null]);
        if (rnd() < .3) { p.dates = p.dates || {}; p.dates[pick(_evalClassIds(ev))] = pick(['2025-09-01', '2026-01-15', '2026-05-30', '']); }
        if (rnd() < .2) { p.skippedClasses = p.skippedClasses || {}; p.skippedClasses[pick(_evalClassIds(ev))] = true; }
        if (rnd() < .2 && (p.competenceIds || []).length) { const c = pick(_evalClassIds(ev)); p.skippedComps = p.skippedComps || {}; (p.skippedComps[c] = p.skippedComps[c] || {})[pick(p.competenceIds)] = true; }
        for (const sid of Object.keys(p.niveaux || {})) if (rnd() < .15) { const m = p.niveaux[sid]; const cid = pick(Object.keys(m)); if (cid) m[cid] = pick([0, 1, 2, 3, 4, 5, 6, 7, 'A', 'NN', '', null, 2.5]); }
      }
    } else {
      for (const mn of (ev.miniNotes || [])) {
        if (rnd() < .12) { mn.skippedClasses = mn.skippedClasses || {}; mn.skippedClasses[pick(_evalClassIds(ev))] = true; }
        if (rnd() < .1 && ev.type !== 'D') mn.max = pick([0, 1, 2, 4, 10]);
        if (rnd() < .15 && ev.type === 'D' && (mn.competenceIds || []).length) { mn.compWeights = mn.compWeights || {}; mn.compWeights[pick(mn.competenceIds)] = pick([0, 1, 2, 3, .5]); }
        if (rnd() < .2 && ev.type === 'A') mn.competenceIds = [pick(Object.keys(S.competences))];
      }
      for (const sid of Object.keys(ev.notes || {})) {
        const n = ev.notes[sid]; if (!n) continue;
        if (n.values) for (const k of Object.keys(n.values)) if (rnd() < .12) n.values[k] = pick(['NN', 'A', '', null, 0, 1, 2.5, '3', 'x', 99, -1]);
        if (rnd() < .08 && (ev.miniNotes || []).length) n.excluded = [pick(ev.miniNotes).id];
        if (n.levels) for (const k of Object.keys(n.levels)) if (rnd() < .1) { const cid = pick(Object.keys(n.levels[k])); if (cid) n.levels[k][cid] = pick([0, 1, 2, 3, 4, 5, 9, 'A', null]); }
        if (rnd() < .06 && ev.type === 'A' && (ev.miniNotes || []).length) { n.comments = n.comments || {}; n.comments[pick(ev.miniNotes).id] = [pick(['Bien (+1)', 'Soin -0.5', 'Rien', '+2', '-3 hors sujet'])]; }
      }
    }
    for (const sid of Object.keys(ev.notes || {})) if (rnd() < .06 && ev.notes[sid]) ev.notes[sid].adjust = [pick([{ op: 'set', v: 0, label: 'Triche', voidComps: true }, { op: 'mul', v: .5, label: 'x' }, { op: 'add', v: -2, label: 'retard' }, { op: 'add', v: 30, label: 'trop' }])];
  }
  // Élève transféré : ses notes restent dans une éval que sa nouvelle classe n'a pas (orpheline)
  const real = clsIds.filter(c => !S.classes[c].virtual);
  for (let i = 0; i < 3; i++) { const a = pick(real), b = pick(real); if (a === b) continue; const sid = pick(S.classes[a].eleves); if (!sid) continue;
    S.classes[a].eleves = S.classes[a].eleves.filter(x => x !== sid); S.classes[b].eleves.push(sid); S.eleves[sid].classe_id = b; }
})`;

const PROBE = `(function (only) {
  const out = {}; const norm = v => v instanceof Set ? [...v].sort() : (v === undefined ? '∅' : (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v));
  const has = n => { try { return typeof eval(n) === 'function'; } catch (e) { return false; } };
  const call = (n, k, f) => { if (only && !only.includes(n)) return; if (!has(n)) { out['!absent ' + n] = 1; return; } let v; try { v = norm(f()); } catch (e) { v = 'THROW ' + e.message; } out[n + ' ' + k] = v; };
  const comps = Object.keys(S.competences || {}); const doms = Object.keys(S.competenceDomains || {});
  for (const ev of Object.values(S.evaluations)) {
    const sids = new Set(); for (const c of _evalClassIds(ev)) for (const s of (S.classes[c]?.eleves || [])) sids.add(s);
    for (const s of Object.keys(ev.notes || {})) sids.add(s);
    for (const p of (ev.passations || [])) for (const s of Object.keys(p.niveaux || {})) sids.add(s);
    const evComps = new Set(comps.slice(0, 2)); for (const mn of (ev.miniNotes || [])) for (const c of (mn.competenceIds || [])) evComps.add(c);
    for (const p of (ev.passations || [])) for (const c of (p.competenceIds || [])) evComps.add(c);
    const exos = [...new Set((ev.miniNotes || []).map(m => m.exerciceId))].concat(['nope']);
    for (const sid of sids) {
      const k = ev.id + ' ' + sid;
      call('_computeStudentEvalNote', k, () => _computeStudentEvalNote(ev, sid));
      call('_computeStudentEvalNoteRaw', k, () => _computeStudentEvalNoteRaw(ev, sid));
      call('_evalNoteSur20Rounded', k, () => _evalNoteSur20Rounded(ev, sid));
      call('_computeStudentNoteBrut', k, () => _computeStudentNoteBrut(ev, sid));
      call('_studentHasAnyDataInEval', k, () => _studentHasAnyDataInEval(ev, sid));
      call('_evalStuClassId', k, () => _evalStuClassId(ev, sid));
      call('_evalCompsVoided', k, () => _evalCompsVoided(ev, sid));
      for (const x of exos) call('_computeStudentExoSum', k + ' ' + x, () => _computeStudentExoSum(ev, sid, x));
      if (ev.type === 'B') { call('_computeStudentEvalNoteB', k, () => _computeStudentEvalNoteB(ev, sid)); call('_evalNoteTipB', k, () => _evalNoteTipB(ev, sid)); }
      if (ev.type === 'D') { call('_computeStudentEvalNoteDInfo', k, () => _computeStudentEvalNoteDInfo(ev, sid)); if (has('_evalNoteTipD')) call('_evalNoteTipD', k, () => _evalNoteTipD(ev, sid)); }
      if (has('_evalNoteTip')) call('_evalNoteTip', k, () => _evalNoteTip(ev, sid));
      for (const c of evComps) {
        const kc = k + ' ' + c;
        call('_evalCompetenceLevel', kc, () => _evalCompetenceLevel(ev, sid, c));
        call('_evalStudentCompetenceLevel', kc, () => _evalStudentCompetenceLevel(ev, sid, c));
        call('_evalStudentLevelForComp', kc, () => _evalStudentLevelForComp(ev, sid, c));
        call('_typeDCompLevel', kc, () => _typeDCompLevel(ev, sid, c));
        call('_computeStudentCompetenceLevel', kc, () => _computeStudentCompetenceLevel(ev, sid, c));
        if (ev.type === 'D') for (const x of exos.slice(0, 2)) call('_typeDCompLevel', kc + ' exo ' + x, () => _typeDCompLevel(ev, sid, c, x));
      }
    }
  }
  const pers = [undefined, '', 'T1', 'T2', 'T3', 'S1', 'S2'];
  for (const cid of Object.keys(S.classes)) {
    const cls = S.classes[cid]; const dids = [undefined, 'primary', 'secondary', null, ...(_clsDisciplineIds(cls) || []), 'disc_nope'];
    for (const sid of (cls.eleves || [])) for (const per of pers) {
      for (const d of dids) { const k = [cid, sid, per, d].join(' ');
        call('_computeStudentMeanForPeriod', k, () => _computeStudentMeanForPeriod(cid, sid, per, d));
        call('_computeStudentFacultativeCounted', k, () => _computeStudentFacultativeCounted(cid, sid, per, d)); }
      for (const c of comps) { call('_aggregateStudentCompetence', [cid, sid, c, per].join(' '), () => _aggregateStudentCompetence(cid, sid, c, per)); }
      for (const dm of doms) call('_computeStudentDomainLevel', [cid, sid, dm, per].join(' '), () => _computeStudentDomainLevel(cid, sid, dm, per));
    }
  }
  return JSON.stringify(out);
})`;

function mesure(html, only) {
  const app = loadApp(html); const w = console.warn, l = console.log; console.warn = () => {}; console.log = () => {};
  const res = [];
  try {
    for (let i = 0; i <= N; i++) {
      app.__D = DEMO;
      app.__TESTEVAL(`S = JSON.parse(globalThis.__D); postLoadHook(); applyAccessorsAll(); 0`);
      if (i > 0) app.__TESTEVAL(`${MUT}(${1000 + i * 7919}); 0`);
      res.push(JSON.parse(app.__TESTEVAL(`${PROBE}(${only ? JSON.stringify(only) : 'null'})`)));
    }
  } finally { console.warn = w; console.log = l; }
  return res;
}
const only = opt('fns') ? opt('fns').split(',') : null;
const t0 = Date.now();
const A = mesure(REF, only), B = mesure(CUR, only);
let nb = 0, diff = 0; const parFn = {}; const ex = [];
for (let i = 0; i <= N; i++) {
  const keys = new Set([...Object.keys(A[i]), ...Object.keys(B[i])]);
  for (const k of keys) { nb++; const a = JSON.stringify(A[i][k]), b = JSON.stringify(B[i][k]);
    const fn = k.split(' ')[0] === '!absent' ? k : k.split(' ')[0]; parFn[fn] = parFn[fn] || [0, 0, 0]; parFn[fn][0]++;
    if (A[i][k] != null && A[i][k] !== '∅' && A[i][k] !== 0 && A[i][k] !== false) parFn[fn][2]++;
    if (a !== b) { diff++; parFn[fn][1]++; if (ex.length < 12) ex.push(`  scénario ${i} · ${k}\n      avant : ${a && a.slice(0, 300)}\n      après : ${b && b.slice(0, 300)}`); } }
}
console.log(`${N + 1} scénarios · ${nb} valeurs comparées · ${Date.now() - t0} ms`);
for (const [f, [n, d, nn]] of Object.entries(parFn)) console.log(`  ${d ? '❌' : '✓ '} ${f.padEnd(36)} ${String(n).padStart(8)} valeurs, ${String(nn).padStart(7)} non vides${d ? ' — ' + d + ' DIFFÉRENCES' : ''}`);
if (diff) { console.log(ex.join('\n')); console.log(`❌ ${diff} différences`); process.exit(1); }
console.log('✅ Calculs identiques à la référence.');
