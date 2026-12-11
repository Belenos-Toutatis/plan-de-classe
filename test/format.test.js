// Numéro de FORMAT des données (S.dataFormat) et version de l'app qui les a écrites
// (S.appVersion) — v2.179.0. On vérifie :
//   • un fichier d'avant (sans le champ) vaut 0, n'avertit pas, et reçoit le tampon ;
//   • des données d'un format PLUS RÉCENT que l'app sont signalées (fenêtre bloquante) et
//     leur numéro n'est jamais rabaissé par une sauvegarde ;
//   • des données d'une VERSION plus récente (même format) sont signalées par un message,
//     sauf si seul le numéro de correctif diffère ;
//   • des valeurs invalides ou forgées sont écartées ;
//   • l'import accepte les deux champs (une ancienne version aussi : même fonction) ;
//   • l'état de session est déclaré AVANT l'appel de init() (piège du chargement).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadApp } = require('./harness');

const FIX = fs.readFileSync(path.join(__dirname, 'fixtures', 'compat', 'v2026-08-02.json'), 'utf8');
// Charge `json` comme le ferait une ouverture de fichier, SANS laisser partir le minuteur
// d'avertissement (il ouvrirait une vraie fenêtre sur le faux DOM, après la fin du test).
const boot = (app, json) => {
  app.__J = json;
  app.__TESTEVAL(`S = JSON.parse(globalThis.__J); postLoadHook(); clearTimeout(_dataNewerTimer); _dataNewerTimer = 0; _dataNewerShown = '';`);
};
const withFields = (extra) => JSON.stringify({ ...JSON.parse(FIX), ...extra });
const ev = (app, code) => app.__TESTEVAL(code);
const bump = (v, i) => { const p = v.split('.').map(Number); p[i]++; for (let k = i + 1; k < 3; k++) p[k] = 0; return p.join('.'); };

test('format : DATA_FORMAT est un entier ≥ 1 et APP_VERSION un semver', () => {
  const app = loadApp();
  assert.ok(Number.isInteger(ev(app, 'DATA_FORMAT')) && ev(app, 'DATA_FORMAT') >= 1);
  assert.ok(ev(app, '_semverParts(APP_VERSION)'), 'APP_VERSION doit être de la forme x.y.z');
});

test('format : fichier d’avant la 2.179.0 → 0, aucun avertissement, tampon posé', () => {
  const app = loadApp();
  assert.equal(JSON.parse(FIX).dataFormat, undefined, 'la fixture ne doit pas porter le champ');
  app.__J = FIX;
  assert.equal(ev(app, 'S = JSON.parse(globalThis.__J); _dataFormatRead()'), 0);
  boot(app, FIX);
  assert.equal(ev(app, '_dataNewer'), null);
  assert.equal(ev(app, 'S.dataFormat'), ev(app, 'DATA_FORMAT'));
  assert.equal(ev(app, 'S.appVersion'), ev(app, 'APP_VERSION'));
});

test('format : save() écrit le tampon dans localStorage', () => {
  const app = loadApp();
  boot(app, FIX);
  ev(app, 'delete S.dataFormat; delete S.appVersion; save();');
  const stored = JSON.parse(ev(app, 'localStorage.getItem(LS_KEY)'));
  assert.equal(stored.dataFormat, ev(app, 'DATA_FORMAT'));
  assert.equal(stored.appVersion, ev(app, 'APP_VERSION'));
});

test('format : données d’un format plus récent → signalées, numéro jamais rabaissé', () => {
  const app = loadApp();
  const newer = ev(app, 'DATA_FORMAT') + 1;
  boot(app, withFields({ dataFormat: newer, appVersion: '9.0.0' }));
  assert.deepEqual(JSON.parse(JSON.stringify(ev(app, '_dataNewer'))), { kind: 'format', format: newer, version: '9.0.0' });
  ev(app, 'pushUndo(); save();');
  assert.equal(ev(app, 'S.dataFormat'), newer, 'une ancienne version ne doit pas rabaisser le numéro');
  assert.equal(ev(app, 'S.appVersion'), '9.0.0');
  // Un second passage par postLoadHook (rechargement) garde le constat.
  ev(app, 'postLoadHook(); clearTimeout(_dataNewerTimer); _dataNewerTimer = 0;');
  assert.equal(ev(app, '_dataNewer.kind'), 'format');
  // Un format plus récent SANS version lisible est signalé quand même.
  boot(app, withFields({ dataFormat: newer }));
  assert.equal(ev(app, '_dataNewer.kind'), 'format');
  assert.equal(ev(app, '_dataNewer.version'), '');
});

test('format : version plus récente → signalée ; simple correctif → rien', () => {
  const app = loadApp();
  const cur = ev(app, 'APP_VERSION');
  boot(app, withFields({ dataFormat: ev(app, 'DATA_FORMAT'), appVersion: bump(cur, 1) }));
  assert.equal(ev(app, '_dataNewer.kind'), 'version');
  assert.equal(ev(app, 'S.appVersion'), bump(cur, 1), 'la version la plus récente est conservée');
  boot(app, withFields({ appVersion: bump(cur, 0) }));
  assert.equal(ev(app, '_dataNewer.kind'), 'version');
  boot(app, withFields({ appVersion: bump(cur, 2) }));
  assert.equal(ev(app, '_dataNewer'), null, 'un écart de correctif ne touche pas aux données');
  assert.equal(ev(app, 'S.appVersion'), bump(cur, 2), 'mais la version la plus récente reste notée');
  boot(app, withFields({ appVersion: '1.0.0' }));
  assert.equal(ev(app, '_dataNewer'), null);
  assert.equal(ev(app, 'S.appVersion'), cur, 'une version plus ancienne est remplacée par la nôtre');
});

test('format : valeurs invalides ou forgées écartées', () => {
  const app = loadApp();
  for (const bad of ['abc', -1, 1.5, 0, 99999, null, {}, [3]]) {
    boot(app, withFields({ dataFormat: bad }));
    assert.equal(ev(app, '_dataNewer'), null, `dataFormat ${JSON.stringify(bad)}`);
    assert.equal(ev(app, 'S.dataFormat'), ev(app, 'DATA_FORMAT'));
  }
  for (const bad of ['<img src=x onerror=alert(1)>', 'v2', '2.179', '99999.0.0', 42, null, {}]) {
    boot(app, withFields({ appVersion: bad }));
    assert.equal(ev(app, '_dataNewer'), null, `appVersion ${JSON.stringify(bad)}`);
    assert.equal(ev(app, 'S.appVersion'), ev(app, 'APP_VERSION'));
  }
});

test('format : l’import accepte un fichier qui porte les deux champs', () => {
  const app = loadApp();
  app.__J = withFields({ dataFormat: 7, appVersion: '9.9.9' });
  assert.ok(!ev(app, '_validateImport(JSON.parse(globalThis.__J))'));
});

test('format : avertissement — fenêtre pour le format, message pour la version, une fois', () => {
  const app = loadApp();
  ev(app, `globalThis.__C = []; globalThis.__T = [];
           _uiConfirm = o => { globalThis.__C.push(o); }; toast = (m, d) => { globalThis.__T.push([m, d]); };`);
  const newer = ev(app, 'DATA_FORMAT') + 1;
  boot(app, withFields({ dataFormat: newer, appVersion: '9.0.0' }));
  ev(app, '_dataNewerNotify(); _dataNewerNotify();');
  assert.equal(app.__C.length, 1, 'une seule fenêtre par session pour le même cas');
  assert.equal(app.__T.length, 0);
  assert.match(app.__C[0].message, /9\.0\.0/);
  assert.match(app.__C[0].message, new RegExp('n° ' + newer));
  assert.ok(app.__C[0].cancelLabel, 'le refus doit dire ce qui se passe, pas « Annuler »');
  assert.equal(typeof app.__C[0].onOk, 'function');
  const v = bump(ev(app, 'APP_VERSION'), 1);
  boot(app, withFields({ appVersion: v }));
  ev(app, '_dataNewerNotify(); _dataNewerNotify();');
  assert.equal(app.__C.length, 1);
  assert.equal(app.__T.length, 1);
  assert.ok(app.__T[0][0].includes(v));
  // Données à jour : rien.
  boot(app, FIX);
  ev(app, '_dataNewerNotify();');
  assert.equal(app.__C.length + app.__T.length, 2);
});

test('format : l’état de session est déclaré avant l’appel de init()', () => {
  // postLoadHook tourne depuis init(), au milieu du script : une constante ou un `let`
  // déclaré plus bas serait encore inaccessible (app plantée au démarrage, v2.178.0).
  const html = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  const iInit = html.search(/^init\(\);$/m);
  assert.ok(iInit > 0, 'appel de init() introuvable');
  for (const decl of ['const DATA_FORMAT', 'let _dataNewer ', 'let _dataNewerTimer', 'let _dataNewerShown']) {
    const i = html.indexOf(decl);
    assert.ok(i > 0 && i < iInit, `« ${decl} » doit précéder init()`);
  }
  for (const fn of ['_semverParts', '_semverCmp', '_dataFormatRead', '_dataFormatStamp', '_dataNewerNotify', '_dataNewerSchedule']) {
    assert.ok(new RegExp(`^function ${fn}\\(`, 'm').test(html), `${fn} doit être une déclaration « function »`);
  }
});
