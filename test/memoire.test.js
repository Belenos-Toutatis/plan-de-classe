// La mémoire du projet reste d'accord avec le code (garde-fou, v2.180.1).
//
// CLAUDE.md et les fichiers de docs/memoire/ citent des centaines de noms de fonctions et
// de variables. Quand du code est retiré, la note qui en parle reste, et la session suivante
// s'appuie sur un nom qui n'existe plus (vécu le 2026-12-11 : un invariant de CLAUDE.md
// citait une fonction retirée le matin même, et 74 noms de la mémoire détaillée avaient
// disparu du code au fil des refontes).
//
// Ce test échoue si un de ces fichiers cite, entre accents graves, un nom de code qui
// n'existe plus dans le code, SAUF s'il figure dans la liste « noms disparus » du fichier,
// entre les repères  <!-- noms-disparus:début -->  et  <!-- noms-disparus:fin -->.
// Il échoue aussi si un nom de cette liste existe (de nouveau) dans le code : la liste
// mentirait.
//
// « Nom de code » : un identifiant d'au moins 5 caractères qui commence par « _ », ou
// contient un « _ », ou une minuscule suivie d'une majuscule (camelCase). Sont laissés de
// côté : les sigles tout en capitales, les noms qui commencent par une majuscule, ce qui
// suit un point, un dièse, un tiret ou une barre (propriétés, classes CSS, identifiants
// HTML, chemins). Heuristique volontairement large : un nom d'exemple inventé dans une note
// se range dans la liste (« jamais dans le code ») ou s'écrit sans accents graves.
//
// « Le code » : plan de classe.html, sw.js, index.html, outils/ et test/ (sauf ce fichier).
//
// QUE FAIRE QUAND IL ÉCHOUE
//   - la note est une CONSIGNE (invariant, convention, mode d'emploi) → la corriger : elle
//     doit décrire le code d'aujourd'hui ;
//   - la note est de l'HISTOIRE (texte d'origine d'un fichier de docs/memoire/) → ajouter
//     le nom à la liste du fichier, avec la version du retrait.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DEBUT = '<!-- noms-disparus:début -->';
const FIN = '<!-- noms-disparus:fin -->';

const read = f => fs.readFileSync(f, 'utf8');
const listDir = (dir, re) => fs.readdirSync(path.join(ROOT, dir)).filter(n => re.test(n)).sort().map(n => path.join(ROOT, dir, n));

// Tous les identifiants présents dans le code.
function codeTokens() {
  const files = [
    path.join(ROOT, 'plan de classe.html'), path.join(ROOT, 'sw.js'), path.join(ROOT, 'index.html'),
    ...listDir('outils', /\.(js|html)$/),
    ...listDir('test', /\.js$/).filter(f => path.basename(f) !== 'memoire.test.js'),
  ];
  const tokens = new Set();
  for (const f of files) for (const t of read(f).match(/[\p{L}\p{N}_$]+/gu) || []) tokens.add(t);
  return tokens;
}

function isCodeName(n) {
  if (/^[A-Z0-9_]+$/.test(n)) return false;      // sigles, constantes de l'environnement
  if (/^\p{Lu}/u.test(n)) return false;          // bouts de noms, types
  return n.startsWith('_') || /[a-z][A-Z]/.test(n) || n.includes('_');
}

// Noms de code cités entre accents graves dans un texte → Map nom → première ligne.
function citedNames(text) {
  const names = new Map();
  text.split('\n').forEach((line, i) => {
    for (const span of line.matchAll(/`([^`\n]+)`/g)) {
      for (const m of span[1].matchAll(/(?<![\p{L}\p{N}_.#$/-])([A-Za-z_$][\p{L}\p{N}_$]{4,})(?![\p{L}\p{N}_$-])/gu)) {
        if (isCodeName(m[1]) && !names.has(m[1])) names.set(m[1], i + 1);
      }
    }
  });
  return names;
}

// Le texte hors liste, et les noms rangés dans la liste « noms disparus ».
function splitDoc(text) {
  let body = '', listed = '', rest = text;
  for (;;) {
    const a = rest.indexOf(DEBUT);
    if (a < 0) { body += rest; break; }
    const b = rest.indexOf(FIN, a);
    assert.ok(b > a, 'repère « noms-disparus:début » sans son « noms-disparus:fin »');
    body += rest.slice(0, a);
    listed += rest.slice(a + DEBUT.length, b) + '\n';
    rest = rest.slice(b + FIN.length);
  }
  return { body, listed: new Set(citedNames(listed).keys()) };
}

// → { absents: [nom cité, absent du code, pas dans la liste], revenus: [nom listé, présent dans le code] }
function checkDoc(text, tokens) {
  const { body, listed } = splitDoc(text);
  const absents = [];
  for (const [n, line] of citedNames(body)) if (!tokens.has(n) && !listed.has(n)) absents.push(`${n} (l. ${line})`);
  const revenus = [...listed].filter(n => tokens.has(n));
  return { absents, revenus };
}

const DOCS = [path.join(ROOT, 'CLAUDE.md'), ...listDir(path.join('docs', 'memoire'), /\.md$/)];

test('Mémoire du projet : tout nom de code cité existe encore, ou figure dans la liste des noms disparus', () => {
  const tokens = codeTokens();
  const pbs = [];
  for (const f of DOCS) {
    const { absents, revenus } = checkDoc(read(f), tokens);
    const rel = path.relative(ROOT, f);
    if (absents.length) pbs.push(`${rel} cite ${absents.length} nom(s) absent(s) du code : ${absents.join(', ')}`);
    if (revenus.length) pbs.push(`${rel} range parmi les noms disparus ${revenus.length} nom(s) qui existe(nt) dans le code : ${revenus.join(', ')}`);
  }
  assert.equal(pbs.length, 0,
    '\n' + pbs.join('\n') +
    '\n→ Consigne (invariant, convention) : corrige la note, elle doit décrire le code d\'aujourd\'hui.' +
    '\n→ Histoire (texte d\'origine de docs/memoire/) : ajoute le nom à la liste du fichier, entre ' + DEBUT + ' et ' + FIN + ', avec la version du retrait.' +
    '\n→ Nom rangé à tort parmi les disparus : retire-le de la liste.');
});

test('Mémoire du projet : méta-test — un nom inventé est vu, sauf rangé dans la liste', () => {
  const tokens = codeTokens();
  const faux = '_nom' + 'Qui' + 'Nexiste' + 'Pas';                       // construit : absent de tout fichier
  assert.ok(!tokens.has(faux));
  const vrai = '_purgeStudentRefs';
  assert.ok(tokens.has(vrai), 'le nom témoin doit exister dans le code');
  const note = `Une note cite \`${faux}(id)\` et \`${vrai}\`, plus \`S.${faux}\` et \`.${faux}\` (propriété, classe : ignorés).`;
  assert.deepEqual(checkDoc(note, tokens).absents, [`${faux} (l. 1)`], 'le nom inventé doit être vu, une seule fois');
  const rangee = `${note}\n${DEBUT}\n- Retiré en v0.0.0 : \`${faux}\`.\n${FIN}\n`;
  assert.deepEqual(checkDoc(rangee, tokens), { absents: [], revenus: [] }, 'rangé dans la liste, il ne doit plus être signalé');
  const menteuse = `${DEBUT}\`${vrai}\`${FIN}`;
  assert.deepEqual(checkDoc(menteuse, tokens).revenus, [vrai], 'un nom listé comme disparu mais présent dans le code doit être signalé');
});
