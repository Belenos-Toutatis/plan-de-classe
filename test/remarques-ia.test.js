// 🤖 Remarques du bulletin par une IA (v2.181.0) : niveaux et évolution, infos par élève,
// anonymisation (aucun nom ne part), texte envoyé, requête, lecture de la réponse, purge.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadApp } = require('./harness');

const sb = loadApp();
const ev = c => sb.__TESTEVAL(c);
const get = c => JSON.parse(ev('JSON.stringify(' + c + ')') ?? 'null');
ev(`save=function(){}; toast=function(m){ globalThis.__toast = m; }; _updateDirtyIndicator=function(){};
    _uiConfirm=function(o){ globalThis.__conf = o; }; renderRia=function(){}; _riaBarre=function(){}; _riaLigne=function(){};`);

function classe() {
  ev(`S = { classes: { c1: { id: 'c1', nom: '3A', eleves: ['e1','e2','e3','e4'], rooms: {}, aesh: [{ nom: 'Mme Pichon' }] }, c2: { id: 'c2', nom: '4B', eleves: ['x1'], rooms: {} } },
      eleves: { e1: { id: 'e1', nom: 'MARTIN', prenom: 'Élise', civilite: 'F', classe_id: 'c1', gevasco: true, notes: 'secret' },
                e2: { id: 'e2', nom: 'DE LA ROCHE', prenom: 'Jean-Édouard', civilite: 'M', classe_id: 'c1' },
                e3: { id: 'e3', nom: 'PETIT', prenom: 'Constant', civilite: 'M', classe_id: 'c1' },
                e4: { id: 'e4', nom: 'MOYEN', prenom: 'Lucas', civilite: 'M', classe_id: 'c1' },
                x1: { id: 'x1', nom: 'BERNARD', prenom: 'Zoé', civilite: 'F', classe_id: 'c2' } },
      salles: {}, evaluations: {}, evalPrefs: { periodMode: 'semestre' }, profile: { nom: 'M. Dupuis' } };
    postLoadHook(); S.cur = 'c1';
    globalThis.__D = _curCh('c1'); globalThis.__M = { S1: {}, S2: {} };
    _computeStudentMeanForPeriod = (c, s, p) => __M[p]?.[s] ?? null;`);
}
const ctx = codes => ev(`globalThis.__C = _riaContexte(S.classes.c1, ${JSON.stringify(codes || { e1: 1, e2: 2, e3: 3, e4: 4 })}); globalThis.__T = _riaTable();`);
const masque = (t, sid) => ev(`_riaMasque(${JSON.stringify(t)}, __C, __T, ${JSON.stringify(sid || null)})`);
const rest = t => ev(`_riaRestaure(${JSON.stringify(t)}, __T)`);

test('remarques IA : niveau des résultats — borne basse incluse, haute exclue, 20 compris', () => {
  classe();
  const n = v => ev(`_riaNiveau(${v})`);
  for (const [v, t] of [[0, 'Résultats catastrophiques'], [5.99, 'Résultats catastrophiques'], [6, 'Résultats décevants'], [8, 'Résultats insuffisants'], [9.99, 'Résultats insuffisants'], [10, 'Résultats juste corrects'],
    [11, 'Résultats corrects'], [12, 'Assez bons résultats'], [14, 'Bons résultats'], [16, 'Très bons résultats'], [17.99, 'Très bons résultats'], [18, 'Excellents résultats'], [20, 'Excellents résultats']]) assert.equal(n(v), t, String(v));
  assert.equal(n('null'), '');
  // Le niveau suit la moyenne AFFICHÉE : arrondi au demi-point, 9,8 se lit 10.
  ev('S.evalPrefs.meanGranularity = 0.5'); assert.equal(n(9.8), 'Résultats juste corrects'); ev('delete S.evalPrefs.meanGranularity');
  ev(`S.evalPrefs.remIA = { niveaux: [[10, 'Haut'], [0, 'Bas']] }`); assert.equal(n(9), 'Bas'); assert.equal(n(10), 'Haut');
});

test('remarques IA : évolution — mots selon la moyenne, seuil de deux points, choix de l\'enseignant', () => {
  classe();
  const e = (a, b) => get(`_riaEvo(${a}, ${b})`);
  assert.equal(e(13, 15.5).txt, 'mais en baisse'); assert.equal(e(8, 11).txt, 'et en baisse');
  assert.equal(e(14, 11).txt, 'et en progrès'); assert.equal(e(8, 5).txt, 'mais en progrès');
  assert.equal(e(12, 10).auto, true); assert.equal(e(12, 10.1).auto, false);
  assert.equal(e(8, 13).ampleur, 'nette'); assert.equal(e(12, 11).ampleur, 'légère');
  assert.equal(e(12, null), null);
  assert.equal(ev('_riaParler(_riaEvo(12, 10.5), { prog: true })'), true);
  assert.equal(ev('_riaParler(_riaEvo(12, 8), { prog: false })'), false);
  assert.equal(ev('_riaParler(_riaEvo(12, 8), { prog: null })'), true);
  assert.equal(ev('_riaParler(null, { prog: true })'), false, 'rien à comparer : on n\'en parle pas');
});

test('remarques IA : infos — par période, entrée vide retirée, purge élève et classe', () => {
  classe();
  ev(`_riaInfoEcrire('c1','e1','S1',null,{ pos: ['sérieux'], txt: ' ok ' }); _riaInfoEcrire('c1','e1','S2',null,{ prog: false });`);
  assert.deepEqual(get(`_riaInfo('c1','e1','S1')`), { pos: ['sérieux'], neg: [], cons: [], fort: [], leger: [], txt: ' ok ', prog: null });
  assert.equal(get(`_riaInfo('c1','e1','S2')`).prog, false);
  ev(`_riaInfoEcrire('c1','e1','S1',null,{ pos: [], txt: '' })`);
  assert.deepEqual(Object.keys(get(`S.bulletinIA.c1[__D].e1`)), ['S2']);
  ev(`_purgeStudentRefs('e1')`); assert.equal(get(`S.bulletinIA.c1[__D].e1 || null`), null);
  ev(`_riaInfoEcrire('c1','e2','S1',null,{ txt: 'x' }); _purgeClassRefs('c1')`); assert.equal(get('S.bulletinIA.c1 || null'), null);
});

test('remarques IA : masquage — noms, prénoms composés, accents, camarades, adultes, courriels', () => {
  classe(); ctx();
  assert.equal(masque('Elise MARTIN bavarde avec Jean Edouard', 'e1'), '[Élève 1] bavarde avec [Élève 2]');
  assert.equal(masque('élise travaille avec zoé'), '[Élève 1] travaille avec [Camarade 1]');
  assert.equal(masque('vu avec Mme Pichon et M. Dupuis'), 'vu avec [Adulte 1] et [Professeur]'.replace('[Adulte 1]', masque('Mme Pichon')).replace('[Professeur]', masque('M. Dupuis')));
  assert.doesNotMatch(masque('Mme Pichon, M. Dupuis, Madame Lefort'), /Pichon|Dupuis|Lefort/);
  assert.equal(masque('elise.martin@exemple.fr ou 06 12 34 56 78'), '[courriel] ou [téléphone]');
  assert.doesNotMatch(masque('le meilleur de la 3A, mieux que la 4e B'), /3A|4e B/);
  // Mots courants qui sont aussi des noms : masqués seulement avec une majuscule.
  assert.equal(masque('petit groupe, constant dans l\'effort, niveau moyen'), 'petit groupe, constant dans l\'effort, niveau moyen');
  assert.equal(masque('Constant progresse'), '[Élève 3] progresse');
  assert.equal(masque('Élisée'), 'Élisée', 'pas au milieu d\'un mot');
});

test('remarques IA : retour des prénoms, avec l\'élision', () => {
  classe(); ctx(); masque('Élise, Jean-Édouard, Lucas');
  assert.equal(rest('Le travail de [Élève 1] est sérieux.'), 'Le travail d\'Élise est sérieux.');
  assert.equal(rest('Il faut que [Élève 1] ose.'), 'Il faut qu\'Élise ose.');
  assert.equal(rest('Les efforts d\'[Élève 4] paient.'), 'Les efforts de Lucas paient.');
  assert.equal(rest('[élève 2] obtient'), 'Jean-Édouard obtient');
  assert.equal(rest('[Élève 9] obtient'), '[Élève 9] obtient', 'repère inconnu laissé');
});

test('remarques IA : le texte envoyé ne contient aucun nom ni aménagement', () => {
  classe();
  ev(`Object.assign(__M.S1, { e1: 9, e2: 15, e3: 12 }); Object.assign(__M.S2, { e1: 13.5, e2: 7, e3: 12.5 });
      _riaInfoEcrire('c1','e1','S2',null,{ pos: ['sérieux'], cons: ['poursuivre ainsi'], txt: 'Élise aide Zoé BERNARD' });
      _riaInfoEcrire('c1','e2','S2',null,{ neg: ['bavard'] });
      _setBulletinRemarque('c1','e2','S1','Jean-Édouard obtient de bons résultats.');
      _rwVieEvents = s => ({ oubli: Array(s.id === 'e2' ? 5 : 1).fill(0), nt: Array(s.id === 'e2' ? 4 : 3).fill(0), rem: [], abs: [], ret: [] });`);
  const t = ev(`_riaTexte(S.classes.c1, 'S2', null, ['e1','e2','e3','e4'], { e1: 3, e2: 1, e3: 4, e4: 2 }, globalThis.__T = _riaTable()).texte`);
  for (const mot of ['Élise', 'MARTIN', 'Édouard', 'ROCHE', 'PETIT', 'Constant', 'Lucas', 'MOYEN', 'Zoé', 'BERNARD', 'Dupuis', 'Pichon', '3A', 'secret', 'PPS', 'evasco']) assert.ok(!t.includes(mot), mot);
  assert.match(t, /^Bulletin du second semestre, le dernier de l'année : applique la partie « Dernier bulletin de l'année »/);
  const s = Object.fromEntries(get(`_riaSections(${JSON.stringify(t)})`).eleves.map(x => [x.eleve, x.donnees]));
  assert.deepEqual(s['[Élève 3]'], ['Accord : féminin', 'Résultats : Assez bons résultats, et en progrès (évolution nette)', 'Moyenne : 13,5/20 (premier semestre : 9/20)', 'Points positifs : sérieux', 'Précisions de l\'enseignant : [Élève 3] aide [Camarade 1]']);
  assert.deepEqual(s['[Élève 1]'], ['Accord : masculin', 'Résultats : Résultats décevants, et en baisse (évolution nette)', 'Moyenne : 7/20 (premier semestre : 15/20)', 'Travail non fait : 4 fois', 'Matériel oublié : 5 fois', 'Points à améliorer : bavard', 'Remarque du premier semestre : [Élève 1] obtient de bons résultats.']);
  assert.ok(s['[Élève 4]'].includes('Résultats : Assez bons résultats'), 'petite variation : pas dite');
  assert.ok(s['[Élève 2]'].includes('Résultats : pas de moyenne'));
  // Premier semestre : les conseils partent, aucune évolution.
  ev(`_riaInfoEcrire('c1','e1','S1',null,{ cons: ['participer davantage'] })`);
  const t1 = ev(`_riaTexte(S.classes.c1, 'S1', null, ['e1'], { e1: 1 }, _riaTable()).texte`);
  assert.match(t1, /premier semestre : applique la partie « En cours d'année »/); assert.match(t1, /Conseils à donner : participer davantage/); assert.doesNotMatch(t1, /progrès|baisse/);
  // Le contenu envoyé est un JSON complet, avec consignes et forme de la réponse.
  const c = JSON.parse(ev(`_riaContenu(${JSON.stringify(t)}, false)`));
  assert.equal(c.eleves.length, 4); assert.match(c.consignes, /En cours d'année/); assert.match(c.consignes, /jamais plus de 600/);
});

test('remarques IA : la relecture voit un nom oublié, un mot suspect, la santé', () => {
  classe(); ctx();
  const v = t => get(`_riaVerifie(${JSON.stringify(t)}, __C, globalThis.__I)`);
  ev('globalThis.__I = new Set()');
  assert.deepEqual(v('### [Élève 1]\nRésultats : Bons résultats'), { noms: [], mots: [], sante: [] });
  assert.equal(v('### [Élève 1]\naide Zoé en cours').noms.length, 1);
  assert.deepEqual(v('### [Élève 1]\nparle avec Kévin').mots, ['Kévin']);
  assert.deepEqual(v('### [Élève 1]\nsuivi PAP et dyslexique').sante, ['PAP', 'dyslexique']);
  ev(`__I.add('kevin')`); assert.deepEqual(v('### [Élève 1]\nparle avec Kévin').mots, []);
});

test('remarques IA : lecture de la réponse — JSON, JSON coupé, texte', () => {
  classe();
  const lire = t => get(`[..._riaLire(${JSON.stringify(t)})]`);
  assert.deepEqual(lire('{"remarques":[{"eleve":"[Élève 2]","remarque":"A"},{"eleve":"[Élève 1]","remarque":"B } \\" ok"}]}'), [[2, 'A'], [1, 'B } " ok']]);
  assert.deepEqual(lire('{"remarques":[{"eleve":"[Élève 2]","remarque":"A"},{"eleve":"[Élève 1]","rema'), [[2, 'A']]);
  assert.deepEqual(lire('### [Élève 3]\n[Élève 3] obtient de bons résultats.\n\n**[Élève 4]** : [Élève 4] doit…'), [[3, '[Élève 3] obtient de bons résultats.'], [4, '[Élève 4] doit…']]);
});

test('remarques IA : repères tirés au hasard, un par élève', () => {
  classe();
  const s = Array.from({ length: 30 }, (_, i) => 'z' + i), c = get(`_riaCodes(${JSON.stringify(s)})`);
  assert.deepEqual(Object.values(c).sort((a, b) => a - b), s.map((_, i) => i + 1));
  assert.notDeepEqual(s.map(x => c[x]), s.map((_, i) => i + 1), 'pas l\'ordre alphabétique');
});

test('remarques IA : requête, flux et messages d\'erreur', () => {
  classe();
  const r = get(`_riaRequete('x', { modele: 'claude-opus-5-6', espace: 'wrkspc_1' }, 'sk-ant-cle', false)`);
  assert.equal(r.url, 'https://api.anthropic.com/v1/messages'); assert.equal(r.headers['x-api-key'], 'sk-ant-cle'); assert.equal(r.headers['anthropic-workspace-id'], 'wrkspc_1');
  assert.equal(r.body.fallbacks, 'default'); assert.equal(r.body.output_config.effort, 'medium'); assert.ok(!('temperature' in r.body) && !('thinking' in r.body));
  const h = get(`_riaRequete('x', { modele: 'claude-haiku-5-5' }, 'k', true)`);
  assert.ok(!('fallbacks' in h.body) && !('anthropic-beta' in h.headers)); assert.equal(h.body.output_config.effort, 'low');
  const flux = ['data: {"type":"message_start","message":{"model":"claude-opus-5-6","usage":{"input_tokens":100}}}\n\ndata: {"type":"content_block_del', 'ta","delta":{"type":"text_delta","text":"ab"}}\n\n',
    'data: {"type":"content_block_start","content_block":{"type":"fallback"}}\n\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"cd"}}\n\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":50}}\n\n'];
  ev(`globalThis.__f = _riaFluxInit(); globalThis.__s = _riaSSE();`);
  flux.forEach(m => ev(`for (const e of __s.pousse(${JSON.stringify(m)})) __f = _riaFlux(__f, e)`));
  const f = get('__f'); assert.equal(f.texte, 'cd'); assert.equal(f.stop, 'end_turn'); assert.equal(f.sortie, 50);
  assert.ok(Math.abs(ev(`_riaCout('claude-opus-5-6', { entree: 1e6, sortie: 1e5 })`) - 6) < 1e-9);
  assert.match(ev(`_riaErreur(401, null)`), /clé est refusée/); assert.match(ev(`_riaErreur(400, { error: { message: 'credit balance is too low' } })`), /Crédit épuisé/);
});

test('remarques IA : consignes gardées par l\'API — à part, identiques, et comptées au bon prix', () => {
  classe();
  const envoi = (sids, codes, dem) => { const t = ev(`_riaTexte(S.classes.c1, 'S2', null, ${JSON.stringify(sids)}, ${JSON.stringify(codes)}, _riaTable(), ${JSON.stringify(dem || null)}).texte`);
    return get(`_riaRequete(_riaContenu(${JSON.stringify(t)}, ${!!dem}, true), { modele: 'claude-opus-5-6' }, 'k', ${!!dem}, _riaConsignes().trim(), ${sids.length === 1})`).body; };
  const dem = { actuelle: 'A', quoi: 'B' }, un = envoi(['e1'], { e1: 1 }, dem), autre = envoi(['e2'], { e2: 1 }), cl = envoi(['_classe'], { _classe: 0 }, dem), tous = envoi(['e1', 'e2'], { e1: 1, e2: 2 });
  assert.equal(un.system[0].text, ev('_riaConsignes().trim()')); assert.deepEqual(un.system[0].cache_control, { type: 'ephemeral' });
  assert.deepEqual(autre.system, un.system, 'un autre élève, une première rédaction : même bloc'); assert.deepEqual(cl.system, un.system, 'la classe aussi');
  assert.ok(!tous.system[0].cache_control, 'toute la classe : un seul envoi, rien à garder');
  const c = JSON.parse(un.messages[0].content); assert.ok(!('consignes' in c)); assert.match(c.forme, /Réécris la « Remarque actuelle »/);
  assert.ok(!un.messages[0].content.includes(ev('_riaConsignes().trim().slice(0, 60)')), 'pas envoyées deux fois');
  for (const mot of ['Élise', 'MARTIN', '[Élève 1]\n']) assert.ok(!un.system[0].text.includes(mot), 'aucune donnée d\'élève gardée : ' + mot);
  const cout = (m, u) => ev(`_riaCout('${m}', ${JSON.stringify(u)})`), pres = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' / ' + b);
  pres(cout('claude-opus-5-6', { cacheW: 1e6 }), 5); pres(cout('claude-opus-5-6', { cacheR: 1e6 }), 0.2); pres(cout('claude-sonnet-5-6', { cacheR: 1e6 }), 0.1); pres(cout('claude-haiku-5-5', { cacheR: 1e6 }), 0.01);
  // Estimation : moins chère tant que les consignes sont gardées, pas après 5 minutes ni pour un autre modèle.
  const est = () => ev(`_riaEstime('x'.repeat(12000), 'claude-opus-5-6', 1)`), froid = est();
  ev(`_riaGardees = { cle: _riaCleGardees('claude-opus-5-6'), ts: Date.now() }`); assert.ok(est() < froid);
  ev(`_riaGardees.ts -= 6 * 6e4`); assert.equal(est(), froid); ev(`_riaGardees = { cle: _riaCleGardees('claude-haiku-5-5'), ts: Date.now() }`); assert.equal(est(), froid); ev('_riaGardees = null');
});

test('remarques IA : rien n\'est enregistré sans ✓ ; une seule annulation pour toute la classe', () => {
  classe();
  ev(`_setBulletinRemarque('c1','e1','S1','Ancienne remarque.'); _evalFlushUndo();
      _bilanSidsFor = () => ['e1','e2','e3','e4'];
      globalThis.__L = { codes: null, table: null, props: {} };
      _ria = { cid: 'c1', did: __D, per: 'S1', seul: null, lot: __L };
      _riaLot = () => __L;
      globalThis.__st = { cle: _riaCleLot('c1', __D, 'S1'), sids: ['e1','e2'], codes: { e1: 2, e2: 1 }, table: { jetons: { '[Élève 2]': 'Élise', '[Élève 1]': 'Jean-Édouard' }, par: {} }, recus: new Set() };
      _riaRecevoir(__st, '{"remarques":[{"eleve":"[Élève 2]","remarque":"[Élève 2] obtient de bons résultats."},{"eleve":"[Élève 1]","remarque":"[Élève 1] progresse."}]}');`);
  assert.equal(ev(`_getBulletinRemarque('c1','e1','S1')`), 'Ancienne remarque.');
  assert.deepEqual(get(`__L.props.e1.h`), ['Ancienne remarque.', 'Élise obtient de bons résultats.'], 'l\'ancienne reste accessible');
  ev(`globalThis.__n = undoStack.length; globalThis.__conf = null; _riaEnregistrer();`);
  assert.match(ev('__conf.message'), /1 remplace une remarque déjà enregistrée/);
  ev('__conf.onOk()');
  assert.equal(ev(`_getBulletinRemarque('c1','e2','S1')`), 'Jean-Édouard progresse.');
  assert.equal(ev('undoStack.length - __n'), 1);
  assert.equal(ev(`_riaAttend('e1')`), false);
  ev('_ria = null');
});

test('remarques IA : alertes — longueur, prénom, formulations interdites lues dans les consignes', () => {
  classe();
  const i = get(`_riaInterdits(_riaModele())`);
  assert.ok(i.includes('dans cette matiere') && i.includes('performances') && !i.includes('il doit'), i.join('|'));
  const a = t => get(`_riaAlertes(${JSON.stringify(t)}, 'e1', _riaInterdits(_riaModele()))`);
  assert.deepEqual(a('Élise obtient de bons résultats.'), []);
  assert.deepEqual(a('Ses performances sont bonnes.'), ['prénom absent', '« performances »']);
  assert.match(a('Élise ' + 'a'.repeat(700))[0], /trop longue/);
  assert.deepEqual(a('Élise aide [Camarade 9].'), ['repère resté dans le texte']);
});

test('remarques IA : la clé reste hors des données ; clé d\'administration refusée', () => {
  classe();
  ev(`globalThis.__ls = {}; _riaLs = (k, v) => { if (v === undefined) return __ls[k] ?? null; if (v === null) delete __ls[k]; else __ls[k] = v; return true; }; renderRiaReg = function(){};
      _riaRegCle('sk-ant-admin01-abcdefghijkl')`);
  assert.equal(ev('_riaCle()'), '');
  ev(`_riaRegCle('sk-ant-api03-abcdefghijkl')`);
  assert.equal(ev('_riaCle()'), 'sk-ant-api03-abcdefghijkl'); assert.ok(!ev('JSON.stringify(S)').includes('sk-ant'));
});

test('remarques IA : passage trimestres → semestres, les infos de T1 et T2 se rejoignent', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'plan de classe.html'), 'utf8');
  assert.match(src, /Object\.values\(S\.bulletinIA \|\| \{\}\)/);
  const m = /const mergeVals = \(a, b\) => \{[\s\S]*?\n    \};/.exec(src)[0];
  const f = new Function(m + '; return mergeVals;')();
  assert.deepEqual(f({ pos: ['a'], txt: 'x' }, { pos: ['a', 'b'], neg: ['c'], txt: 'y' }), { pos: ['a', 'b'], txt: 'x\ny', neg: ['c'] });
  assert.deepEqual(f({ F: true }, { E: true }), { F: true, E: true });
});

test('remarques IA : le modèle de consignes de l\'app est celui de docs/', () => {
  assert.equal(ev('_riaModele()'), fs.readFileSync(path.join(__dirname, '..', 'docs', 'consignes-remarques-modele.md'), 'utf8').replace(/\r\n/g, '\n'));
});

// ── v2.182.0 : remarque de la classe entière, nuances des mots ──
test('remarques IA : nuances — normal, très marqué, léger, décoché ; un conseil n\'en a pas', () => {
  classe();
  ev(`renderRiaInfo = function(){}; globalThis.CSS = globalThis.CSS || { escape: x => x }; _riaI = { cid: 'c1', did: __D, per: 'S1', sid: 'e1', list: ['e1'] };`);
  const clic = (k, w) => { ev(`_riaMot('${k}','${w}')`); return get(`_riaInfo('c1','e1','S1')`); };
  let i = clic('neg', 'bavard'); assert.deepEqual([i.neg, i.fort, i.leger], [['bavard'], [], []]);
  i = clic('neg', 'bavard'); assert.deepEqual([i.neg, i.fort, i.leger], [['bavard'], ['bavard'], []]);
  assert.deepEqual(get(`_riaMotsDits(_riaInfo('c1','e1','S1'), 'neg')`), ['bavard (très marqué)']);
  i = clic('neg', 'bavard'); assert.deepEqual([i.neg, i.fort, i.leger], [['bavard'], [], ['bavard']]);
  assert.match(ev(`_riaTexte(S.classes.c1, 'S1', null, ['e1'], { e1: 1 }, _riaTable()).texte`), /Points à améliorer : bavard \(léger\)/);
  assert.equal(ev(`_riaInfoResume(_riaInfo('c1','e1','S1'))`), 'bavard (un peu)');
  i = clic('neg', 'bavard'); assert.deepEqual([i.neg, i.fort, i.leger], [[], [], []]);
  assert.equal(get(`S.bulletinIA.c1[__D].e1.S1 || null`), null, 'rien ne reste');
  clic('cons', 'participer'); i = clic('cons', 'participer'); assert.deepEqual([i.cons, i.fort], [[], []]);
  ev('_riaI = null');
});

test('remarques IA : classe entière — des nombres, aucun élève ; mot d\'un seul élève tu', () => {
  classe();
  ev(`Object.assign(__M.S1, { e1: 9, e2: 15, e3: 12 }); Object.assign(__M.S2, { e1: 13.5, e2: 14.5, e3: 14 }); _bilanSidsFor = () => ['e1','e2','e3','e4'];
      _riaInfoEcrire('c1','e1','S2',null,{ neg: ['bavard', 'insolent'], fort: ['bavard'] }); _riaInfoEcrire('c1','e2','S2',null,{ neg: ['bavard'], fort: ['bavard'] }); _riaInfoEcrire('c1','e3','S2',null,{ neg: ['bavard'], txt: 'secret de Constant' });
      _riaInfoEcrire('c1',RIA_CLASSE,'S2',null,{ pos: ['ambiance agréable'], txt: 'Élise et Zoé BERNARD mènent la 3A' });
      _setBulletinClassRemarque('c1','S1','La classe de M. Dupuis progresse.');
      _rwVieEvents = s => ({ oubli: Array(5).fill(0), nt: Array(s.id === 'e2' ? 4 : 0).fill(0), rem: [], abs: [], ret: [] });
      globalThis.__cod = _riaCodes(['_classe','e1','e2']); globalThis.__t = _riaTable();`);
  assert.equal(ev('__cod._classe'), 0); assert.deepEqual([ev('__cod.e1'), ev('__cod.e2')].sort(), [1, 2]);
  const seul = ev(`_riaTexte(S.classes.c1, 'S2', null, ['_classe'], { _classe: 0 }, __t).texte`);
  for (const mot of ['Élise', 'Zoé', 'BERNARD', 'Constant', 'Dupuis', '3A', 'secret', 'insolent']) assert.ok(!seul.includes(mot), mot);
  const s = get(`_riaSections(${JSON.stringify(seul)})`).eleves;
  assert.equal(s.length, 1); assert.equal(s[0].eleve, '[Classe entière]');
  assert.deepEqual(s[0].donnees.slice(0, 3), ['Effectif : 4 élèves', 'Résultats de la classe : Bons résultats, et en progrès (évolution nette)', 'Moyenne de la classe : 14/20 (premier semestre : 12/20)']);
  assert.ok(s[0].donnees.includes('Nombre d\'élèves par niveau : bons résultats (2), assez bons résultats (1), sans moyenne (1)'), s[0].donnees.join('|'));
  assert.deepEqual(get(`_riaVerifie(${JSON.stringify(seul)}, _riaContexte(S.classes.c1, {}), new Set())`), { noms: [], mots: [], sante: [] }, 'rien à vérifier : une retouche part directement');
  assert.ok(s[0].donnees.includes('Points à améliorer notés chez plusieurs élèves : bavard (3, dont 2 très marqué)'), s[0].donnees.join('|'));
  assert.ok(s[0].donnees.includes('Matériel souvent oublié : 4 élèves')); assert.ok(!seul.includes('Travail souvent'), 'un seul élève : tu');
  // Consignes jointes : selon ce que contient l'envoi.
  const c = t => JSON.parse(ev(`_riaContenu(${JSON.stringify(t)}, false)`)).consignes;
  assert.match(c(seul), /\[Classe entière\] est la remarque générale/); assert.doesNotMatch(c(seul), /Chaque élève est désigné/);
  const tout = ev(`_riaTexte(S.classes.c1, 'S2', null, ['_classe','e1'], { _classe: 0, e1: 1 }, _riaTable()).texte`);
  assert.deepEqual(get(`_riaSections(${JSON.stringify(tout)})`).eleves.map(x => x.eleve), ['[Élève 1]', '[Classe entière]']); assert.match(tout, / 1 élève\./);
  assert.match(c(tout), /Chaque élève est désigné/); assert.match(c(tout), /Longueur pour la classe/);
  const eleve = ev(`_riaTexte(S.classes.c1, 'S2', null, ['e1'], { e1: 1 }, _riaTable()).texte`); assert.doesNotMatch(c(eleve), /\[Classe entière\]/);
});

test('remarques IA : classe entière — tendances tirées des remarques, sans nom ni repère qui les relie', () => {
  classe();
  ev(`_bilanSidsFor = () => ['e1','e2','e3','e4']; Object.keys(_riaLots).forEach(k => delete _riaLots[k]);
      _setBulletinRemarque('c1','e1','S2','Élise participe avec Zoé.\\nTrès bon travail.'); _setBulletinRemarque('c1','e2','S2','Bavardages trop nombreux de Zoé BERNARD en 3A.'); _setBulletinRemarque('c1','e3','S2','Ancienne version.');
      _riaLots[_riaCleLot('c1', null, 'S2')] = { codes: null, table: null, props: { e3: { h: ['Ancienne version.', 'Constant reste passif.'], i: 1 } } };`);
  const texte = (sids, codes, dem) => ev(`_riaTexte(S.classes.c1, 'S2', null, ${JSON.stringify(sids)}, ${JSON.stringify(codes)}, globalThis.__tt = _riaTable(), ${JSON.stringify(dem || null)}).texte`);
  const lignes = t => get(`_riaSections(${JSON.stringify(t)})`).eleves.pop().donnees.filter(x => x.startsWith('- '));
  const cons = t => JSON.parse(ev(`_riaContenu(${JSON.stringify(t)}, false)`)).consignes;
  const seul = texte(['_classe'], { _classe: 0 });
  assert.deepEqual(lignes(seul), ['- [un élève] participe avec [un élève]. Très bon travail.', '- [un élève] reste passif.', '- Bavardages trop nombreux de [un élève] en [Classe].'], 'ordre du texte, version affichée, aucun numéro');
  for (const mot of ['Élise', 'Zoé', 'BERNARD', 'Constant', '3A', 'Camarade', 'Ancienne']) assert.ok(!seul.includes(mot), mot);
  assert.deepEqual(get('Object.keys(__tt.jetons)'), ['[Classe entière]'], 'rien ne permet de rétablir un nom');
  assert.match(cons(seul), /pars de l'ensemble des remarques/); assert.doesNotMatch(cons(seul), /celles que tu rédiges ici/);
  // Avec des élèves dans l'envoi : seules les remarques des AUTRES sont jointes, et pas à moins de trois.
  const tout = texte(['_classe', 'e1'], { _classe: 0, e1: 1 });
  assert.deepEqual(lignes(tout), []); assert.match(cons(tout), /celles que tu rédiges ici/);
  // Retouche : la remarque actuelle suffit. Case décochée : rien n'est joint.
  assert.deepEqual(lignes(texte(['_classe'], { _classe: 0 }, { actuelle: 'A', quoi: 'B' })), []);
  ev(`globalThis.__o = _riaOptions; _riaOptions = () => Object.assign(__o(), { rem: false })`);
  const sans = texte(['_classe'], { _classe: 0 }); assert.deepEqual(lignes(sans), []); assert.doesNotMatch(cons(sans), /pars de l'ensemble/);
  ev('_riaOptions = __o; Object.keys(_riaLots).forEach(k => delete _riaLots[k]);');
});

test('remarques IA : classe entière — lue, relue, enregistrée à sa place, une seule annulation', () => {
  classe();
  const lire = t => get(`[..._riaLire(${JSON.stringify(t)})]`);
  assert.deepEqual(lire('{"remarques":[{"eleve":"[Classe entière]","remarque":"A"},{"eleve":"[Élève 1]","remarque":"B"}]}'), [[0, 'A'], [1, 'B']]);
  assert.deepEqual(lire('### [Classe entière]\nLa classe progresse.\n\n### [Élève 1]\nB'), [[0, 'La classe progresse.'], [1, 'B']]);
  ev(`_bilanSidsFor = () => ['e1','e2']; globalThis.__L = { codes: null, table: null, props: {} }; _riaLot = () => __L; _ria = { cid: 'c1', did: __D, per: 'S1', seul: null, lot: __L };
      globalThis.__st = { cle: _riaCleLot('c1', __D, 'S1'), sids: ['_classe','e1'], codes: { _classe: 0, e1: 1 }, table: { jetons: { '[Élève 1]': 'Élise', '[Classe entière]': 'la classe' }, par: {} }, recus: new Set() };
      _riaRecevoir(__st, '{"remarques":[{"eleve":"[Classe entière]","remarque":"Bonne ambiance."},{"eleve":"[Élève 1]","remarque":"[Élève 1] progresse."}]}');`);
  assert.deepEqual(get('_riaCibles()'), ['_classe', 'e1', 'e2']); assert.equal(ev(`_getBulletinClassRemarque('c1','S1')`), '');
  assert.deepEqual(get(`_riaAlertes('Bonne ambiance.', '_classe', [])`), []);
  assert.deepEqual(get(`_riaAlertes('Élise mène le groupe.', '_classe', [])`), ['nomme Élise']);
  ev('_evalFlushUndo(); globalThis.__n = undoStack.length; _riaEnregistrer();');
  assert.equal(ev(`_getBulletinClassRemarque('c1','S1')`), 'Bonne ambiance.'); assert.equal(ev(`_getBulletinRemarque('c1','e1','S1')`), 'Élise progresse.');
  assert.equal(ev('undoStack.length - __n'), 1); assert.equal(ev('_riaCibles().filter(_riaAttend).length'), 0);
  ev(`_ria.seul = 'e1'`); assert.deepEqual(get('_riaCibles()'), ['e1'], 'depuis la fiche : cet élève seulement');
  ev('_ria = null');
});
