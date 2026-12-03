// Import des « Fiches élèves » de MBN (v2.177.0).
// La mise en page vient du rapport ANONYMISÉ de outils/diagnostic-pdf.html (2026-12-03) — jamais
// du PDF réel. Deux jeux : la fixture fake-fiches-mbn.pdf (fabriquée par fabriquer.py, noms
// inventés, imprimée par Chrome) et une page reconstituée aux coordonnées exactes du rapport.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadApp } = require('./harness');

const sb = loadApp();
const ev = c => sb.__TESTEVAL(c);
const get = c => JSON.parse(ev('JSON.stringify(' + c + ')') ?? 'null');
ev(`save=function(){}; refreshSelector=function(){}; renderClasses=function(){}; renderStudents=function(){};
    renderUnplaced=function(){}; toast=function(m){ globalThis.__lastToast = m; }; _updateDirtyIndicator=function(){};`);
const PDF = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'fiches', 'fake-fiches-mbn.pdf')));

test('fiches MBN : le PDF fabriqué donne une fiche par élève, page de suite ignorée', async () => {
  sb.__u8 = PDF;
  const r = JSON.parse(await ev(`_fmbnParsePdf(__u8).then(r => { r.students.forEach(s => { s.jpeg = !!s.jpeg && s.jpeg[0] === 0xFF && s.jpeg[1] === 0xD8; }); return JSON.stringify(r); })`));
  assert.strictEqual(r.pages, 5);
  assert.strictEqual(r.date, '2026-12-03');
  assert.strictEqual(r.classLabel, '5B');
  assert.strictEqual(r.pp, 'M. TESTARD');
  assert.deepStrictEqual(r.students.map(s => [s.page, s.nom, s.prenom, s.naissance, s.jpeg]), [
    [1, 'DURAND', 'Léa', '2013-03-12', true], [2, 'DE LA ROCHE', 'Jean-Marc', '2013-11-01', true],
    [3, 'PETIT', 'Zoé', '2013-07-28', false], [5, "N'DIAYE", 'Inès', '2014-01-05', true]]);
  const [lea, jm] = r.students;
  assert.deepStrictEqual(lea.groupes, ['5EU-ANGLA', '5B-GP1']);
  assert.strictEqual(lea.regime, "DEMI-PENSIONNAIRE DANS L'ETABLISSEMENT");
  assert.strictEqual(lea.sortie, 'R1');
  assert.deepStrictEqual(lea.responsables[0], { nom: 'Mme Claire DURAND', lien: 'Responsable légal', mobile: '+33 6 11 22 33 44',
    domicile: '+33 3 88 00 11 22', pro: '+33 3 88 99 88 77', email: 'claire.durand@exemple.fr', adresse: '12 RUE DES LILAS\n67000 STRASBOURG' });
  assert.strictEqual(lea.responsables.length, 2);
  // Groupes sur deux lignes, adresse sur trois.
  assert.deepStrictEqual(jm.groupes, ['5EU-ANGLA', '5B-LATIN', '5B-AL1', '5B-CHORALE', '5BC-ATELIER-SCIENCES']);
  assert.strictEqual(jm.regime, 'EXTERNE LIBRE');
  assert.strictEqual(jm.responsables[0].adresse, '3 AV DE LA GARE\nBATIMENT B\n67100 STRASBOURG');
});

// Page 1 du rapport : positions et corps réels (origine en haut, y = haut du texte), textes inventés,
// regroupés comme _trombiLines les rend (deux morceaux séparés de moins de 1,2 corps font une ligne).
function realPage() {
  const H = 841.9, L = (x, top, h, text) => ({ x, x2: x + text.length * h * 0.55, y: H - (top + h), size: h, text });
  return [
    L(93, 21, 12, 'Léa DURAND'), L(304.6, 21, 12, 'Contacts légaux'), L(93, 42.4, 7, '13 ans - 12/03/2013'),
    L(93, 54.8, 7, 'Prof. principal M. TESTARD'), L(75, 57.2, 8, 'DP'),
    L(304.6, 46.4, 7, 'Mme Claire DURAND (Responsable légal)'),
    L(304.6, 58.8, 7, 'Tél. mobile'), L(411.6, 58.8, 7, '+33 6 11 22 33 44'),
    L(304.6, 71.2, 7, 'Tél. domicile'), L(411.6, 71.2, 7, '+33 3 88 00 11 22'),
    L(21, 82, 7, 'Classe'), L(93, 82, 7, '5B'), L(304.6, 83.6, 7, 'Tél. professionnel'), L(411.6, 83.6, 7, '+33 3 88 99 88 77'),
    L(21, 94.4, 7, 'Groupes'), L(93, 94.4, 7, '5EU-ANGLA, 5B-AL2'), L(304.6, 96, 7, 'Email'), L(411.6, 96, 7, 'claire.durand@exemple.fr'),
    L(21, 106.8, 7, 'Régime de'), L(93, 106.8, 7, "DEMI-PENSIONNAIRE DANS L'ETABLISSEMENT"), L(304.6, 108.4, 7, 'Adresse'), L(411.6, 108.4, 7, '12 RUE PRINCIPALE'),
    L(21, 115.2, 7, '½ pension'), L(411.6, 116.8, 7, '67000 STRASBOURG'),
    L(21, 127.6, 7, 'Régime de'), L(93, 127.6, 7, 'R1'), L(304.6, 133.2, 7, 'M. Paul DURAND (Responsable légal)'), L(21, 136, 7, 'sortie'),
    L(304.6, 145.6, 7, 'Tél. mobile'), L(411.6, 145.6, 7, '+33 7 55 66 77 88'),
    L(304.6, 182.8, 7, 'Email'), L(411.6, 182.8, 7, 'p.durand@exemple.com'),
    L(304.6, 195.2, 7, 'Adresse'), L(411.6, 195.2, 7, '12 RUE PRINCIPALE'), L(411.6, 203.6, 7, '67000 STRASBOURG'),
    L(17, 241, 12, 'Événements du 1 sept. 2026 au 3 déc. 2026'),
    L(17.1, 383.9, 8, 'Lundi'), L(17.1, 469.8, 7, 'Le 12/11/2026, de 08:00 à 09:00'), L(150.7, 469.8, 7, 'Oui'),
    L(14, 820.9, 8, 'Édité le : 03/12/2026'), L(531.2, 819.9, 8, 'Page 1 sur 30'),
  ];
}

test('fiches MBN : page aux positions du rapport réel', () => {
  sb.__lines = realPage();
  const st = get(`_fmbnParsePage(__lines, [{ x0: 21, x1: 71, y0: 770.9, y1: 820.9, o: null }])`);
  assert.strictEqual(st.nom, 'DURAND'); assert.strictEqual(st.prenom, 'Léa');
  assert.strictEqual(st.naissance, '2013-03-12', 'la date des absences (12/11/2026) ne passe pas pour la naissance');
  assert.strictEqual(st.pp, 'M. TESTARD');
  assert.strictEqual(st.classe, '5B');
  assert.deepStrictEqual(st.groupes, ['5EU-ANGLA', '5B-AL2']);
  assert.strictEqual(st.regime, "DEMI-PENSIONNAIRE DANS L'ETABLISSEMENT");
  assert.strictEqual(st.sortie, 'R1');
  assert.deepStrictEqual(st.autres, []);
  assert.deepStrictEqual(st.responsables, [
    { nom: 'Mme Claire DURAND', lien: 'Responsable légal', mobile: '+33 6 11 22 33 44', domicile: '+33 3 88 00 11 22', pro: '+33 3 88 99 88 77',
      email: 'claire.durand@exemple.fr', adresse: '12 RUE PRINCIPALE\n67000 STRASBOURG' },
    { nom: 'M. Paul DURAND', lien: 'Responsable légal', mobile: '+33 7 55 66 77 88', email: 'p.durand@exemple.com', adresse: '12 RUE PRINCIPALE\n67000 STRASBOURG' }]);
  assert.ok(st.photo, 'la photo de l\'en-tête est retenue');
  // Page de suite (absences seules) : pas une fiche.
  sb.__lines = realPage().filter(l => l.y < 841.9 - 240);
  assert.strictEqual(get(`_fmbnParsePage(__lines, [])`), null);
  // Libellé et valeur collés (« Tél. mobile +33… ») : lus quand même.
  sb.__lines = realPage().filter(l => !(l.x === 411.6 && l.text === '+33 6 11 22 33 44')).map(l => l.text === 'Tél. mobile' && l.y > 841.9 - 70 ? { ...l, text: 'Tél. mobile +33 6 11 22 33 44' } : l);
  assert.strictEqual(get(`_fmbnParsePage(__lines, []).responsables[0].mobile`), '+33 6 11 22 33 44');
});

test('fiches MBN : « Prénom NOM », particules, téléphones, âge', () => {
  const sp = s => get(`_fmbnSplitName(${JSON.stringify(s)})`);
  assert.deepStrictEqual(sp('Jean-Marc DE LA ROCHE'), { prenom: 'Jean-Marc', nom: 'DE LA ROCHE' });
  assert.deepStrictEqual(sp("Inès N'DIAYE"), { prenom: 'Inès', nom: "N'DIAYE" });
  assert.deepStrictEqual(sp('Marie de LA TOUR'), { prenom: 'Marie', nom: 'de LA TOUR' });
  assert.deepStrictEqual(sp('Thi Mai NGUYEN'), { prenom: 'Thi Mai', nom: 'NGUYEN' });
  assert.strictEqual(ev(`_fmbnTelFr('+33 6 11 22 33 44')`), '06 11 22 33 44');
  assert.strictEqual(ev(`_fmbnTelHref('+33 6 11 22 33 44')`), 'tel:+33611223344');
  assert.strictEqual(ev(`_stuAge('2013-03-12', '2026-03-11')`), 12);
  assert.strictEqual(ev(`_stuAge('2013-03-12', '2026-03-12')`), 13);
  assert.strictEqual(ev(`_fmbnRegimeShort("DEMI-PENSIONNAIRE DANS L'ETABLISSEMENT")`), 'Demi-pensionnaire');
  assert.strictEqual(ev(`_fmbnRegimeShort('EXTERNE LIBRE')`), 'Externe');
});

test('fiches MBN : mise à jour des élèves présents, création des autres, puis annulation', async () => {
  ev(`postLoadHook(); createDemo(); postLoadHook(); undoStack = []; redoStack = [];`);
  const c5b = get(`S.classes['5B'].eleves`);
  ev(`Object.assign(S.eleves['${c5b[0]}'], { nom: 'DURAND', prenom: 'Léa' }); Object.assign(S.eleves['${c5b[1]}'], { nom: 'PETIT', prenom: 'Zoé' }); delete S.eleves['${c5b[0]}'].admin; delete S.eleves['${c5b[1]}'].admin;`);
  const n0 = c5b.length;
  sb.__u8 = PDF;
  await ev(`_fmbnParsePdf(__u8).then(res => {
    _fmbn = { items: [], cur: 0, filter: 'all', ident: true, contacts: true, photos: true, keep: true, codes: true, codeMap: {}, room: null };
    const it = { label: res.classLabel, file: 'f.pdf', date: res.date, pp: res.pp, entries: res.students, classId: _trombiResolveClass(res.classLabel), classAuto: true, savePP: true };
    _fmbnRematch(it); _fmbn.items.push(it); __it = it;
  })`);
  assert.deepStrictEqual(get(`__it.entries.map(e => e.mode)`), ['upd', 'new', 'upd', 'new']);
  await ev(`_fmbnSave()`);
  const lea = get(`S.eleves['${c5b[0]}']`);
  assert.strictEqual(lea.admin.naissance, '2013-03-12');
  assert.strictEqual(lea.admin.responsables.length, 2);
  assert.strictEqual(lea.admin.maj, '2026-12-03');
  assert.strictEqual(get(`S.classes['5B'].eleves.length`), n0 + 2);
  const ines = get(`Object.values(S.eleves).find(s => s.nom === "N'DIAYE")`);
  assert.strictEqual(ines.classe_id, '5B'); assert.strictEqual(ines.prenom, 'Inès');
  assert.strictEqual(ines.admin.sortie, 'R2');
  assert.strictEqual(ines.groupe, null, 'pas de code GP : groupe inchangé');
  assert.strictEqual(get(`S.classes['5B'].profPrincipal`), 'M. TESTARD');
  // Codes de la ligne « Groupes » : GP1 / GP2 font le groupe, les autres des tags.
  assert.strictEqual(lea.groupe, 1);
  assert.deepStrictEqual(get(`S.eleves['${c5b[0]}'].tags.map(id => S.tags[id].abbr)`), ['ANGLA']);
  assert.strictEqual(get(`S.eleves['${c5b[1]}'].groupe`), 2);
  assert.deepStrictEqual(get(`S.eleves['${c5b[1]}'].tags.map(id => S.tags[id].abbr)`), ['CATHO']);
  assert.deepStrictEqual(get(`Object.values(S.eleves).find(s => s.nom === 'DE LA ROCHE').tags.map(id => S.tags[id].abbr).sort()`), ['AL1', 'ANGLA', 'ATELIE', 'CHORAL', 'LATIN']);

  assert.match(ev('globalThis.__lastToast'), /4 fiches importées · 2 nouveaux élèves/);
  ev('undoLast()');
  assert.strictEqual(get(`S.classes['5B'].eleves.length`), n0, 'Ctrl+Z retire les élèves créés');
  assert.strictEqual(get(`S.eleves['${c5b[0]}'].admin || null`), null);
  assert.strictEqual(get(`Object.values(S.tags).some(t => t.abbr === 'CATHO')`), false, 'Ctrl+Z retire aussi les tags créés');
});

test('fiches MBN : codes corrigés à la main, tags gardés, case décochée', async () => {
  ev(`postLoadHook(); createDemo({ force: true }); postLoadHook(); undoStack = [];`);
  const c5b = get(`S.classes['5B'].eleves`);
  ev(`Object.assign(S.eleves['${c5b[0]}'], { nom: 'DURAND', prenom: 'Léa', groupe: 3 }); S.eleves['${c5b[0]}'].tags = [createTag('DF', 'DF').id];`);
  sb.__u8 = PDF;
  const load = codes => ev(`_fmbnParsePdf(__u8).then(res => {
    _fmbn = { items: [], cur: 0, filter: 'all', ident: false, contacts: false, photos: false, keep: true, codes: ${codes}, codeMap: {}, room: null };
    const it = { label: res.classLabel, file: 'f.pdf', date: res.date, pp: '', entries: res.students, classId: '5B', classAuto: true, savePP: false };
    _fmbnRematch(it); _fmbn.items.push(it);
  })`);
  await load(true);
  const codes = get(`_fmbnCodes().map(c => [c.code, c.count, c.interp.kind, c.interp.n || (c.interp.abbrs || []).join(' ')])`);
  assert.deepStrictEqual(codes.find(c => c[0] === 'GP1'), ['GP1', 1, 'grp', 1]);
  assert.deepStrictEqual(codes.find(c => c[0] === 'CATHO'), ['CATHO', 1, 'tag', 'CATHO']);
  assert.deepStrictEqual(codes.find(c => c[0] === 'ATELIER-SCIENCES'), ['ATELIER-SCIENCES', 1, 'tag', 'ATELIE']);
  ev(`renderFmbn = function(){}; _fmbnSetCode('ANGLA', 'abbr', 'ang euro'); _fmbnSetCode('GP1', 'kind', 'grp2');`);
  await ev(`_fmbnSave()`);
  assert.strictEqual(get(`S.eleves['${c5b[0]}'].groupe`), 2);
  assert.deepStrictEqual(get(`S.eleves['${c5b[0]}'].tags.map(id => S.tags[id].abbr)`), ['DF', 'ANG', 'EURO'], 'le tag DF déjà posé reste');
  // Case « Groupe et tags » décochée : rien ne change.
  ev(`S.eleves['${c5b[0]}'].groupe = 3;`);
  await load(false);
  await ev(`_fmbnSave()`);
  assert.strictEqual(get(`S.eleves['${c5b[0]}'].groupe`), 3);
});

test('fiches MBN : classe absente de l\'app → créée avec ses élèves', async () => {
  ev(`postLoadHook(); createDemo(); postLoadHook(); delete S.classes['5B']; undoStack = [];`);
  sb.__u8 = PDF;
  await ev(`_fmbnParsePdf(__u8).then(res => {
    _fmbn = { items: [], cur: 0, filter: 'all', ident: true, contacts: false, photos: false, keep: true, room: null };
    const it = { label: res.classLabel, file: 'f.pdf', date: res.date, pp: res.pp, entries: res.students, classId: _trombiResolveClass(res.classLabel) || '__new', classAuto: false, savePP: true };
    _fmbnRematch(it); _fmbn.items.push(it); __it = it;
  })`);
  assert.strictEqual(get('__it.classId'), '__new');
  await ev(`_fmbnSave()`);
  assert.strictEqual(get(`S.classes['5B'].eleves.length`), 4);
  const s = get(`S.eleves[S.classes['5B'].eleves[0]]`);
  assert.strictEqual(s.nom, 'DURAND');
  assert.strictEqual(s.admin.responsables, undefined, 'case « Responsables » décochée : rien d\'importé');
  assert.ok(get(`S.salles[S.classes['5B'].activeRoom] ? true : false`));
});

test('fiches MBN : bloc de la fiche échappé, masqué en mode confidentiel, JSON forgé assaini', () => {
  ev(`postLoadHook(); createDemo(); postLoadHook();`);
  const sid = get(`S.classes['6A'].eleves[1]`);
  ev(`S.eleves['${sid}'].admin.responsables[0].nom = '<img src=x onerror=alert(1)>'; S.eleves['${sid}'].admin.responsables[0].email = 'a"onmouseover="x@y.fr';`);
  const html = ev(`_ficheAdminHTML(S.eleves['${sid}'])`);
  assert.ok(html.includes('&lt;img'), 'nom échappé');
  assert.ok(!/href="mailto:a"/.test(html), 'courriel douteux : pas de lien');
  assert.match(html, /<details class="rw-sec rw-admin"(?! open)/, 'replié par défaut');
  ev(`_conf.on = true`);
  assert.strictEqual(ev(`_ficheAdminHTML(S.eleves['${sid}'])`), '');
  ev(`_conf.on = false`);
  ev(`S.eleves['${sid}'].admin = 'texte'; postLoadHook();`);
  assert.strictEqual(get(`S.eleves['${sid}'].admin || null`), null);
});

test('fiches MBN : déposé dans 📷 Photos, le PDF des fiches donne ses photos', async () => {
  ev(`postLoadHook(); createDemo({ force: true }); postLoadHook(); URL.createObjectURL = URL.createObjectURL || (() => 'blob:x'); renderTrombi = function(){};
      _trombi = { items: [], cur: 0, keep: true, filter: 'all' };`);
  sb.__file = { name: 'fiches.pdf', type: 'application/pdf', arrayBuffer: async () => PDF.buffer.slice(PDF.byteOffset, PDF.byteOffset + PDF.byteLength) };
  await ev(`_trombiFiles([__file])`);
  const it = get(`({ cls: _trombi.items[0].classId, lbl: _trombi.items[0].header.classLabel, names: _trombi.items[0].entries.map(e => e.text) })`);
  assert.strictEqual(it.lbl, '5B'); assert.strictEqual(it.cls, '5B');
  assert.deepStrictEqual(it.names, ['DURAND Léa', 'DE LA ROCHE Jean-Marc', "N'DIAYE Inès"], 'les fiches sans photo sont écartées');
});

test('fiches MBN : départ à vide, deux PDF → deux classes dans une même nouvelle salle', async () => {
  ev(`_doResetEverything();`);
  assert.strictEqual(get(`Object.keys(S.classes).length`), 0);
  const nSalles = get(`Object.keys(S.salles).length`);
  sb.__u8 = PDF;
  await ev(`_fmbnParsePdf(__u8).then(res => {
    _fmbn = { items: [], cur: 0, filter: 'all', ident: true, contacts: true, photos: false, keep: true, codes: true, codeMap: {}, room: null };
    for (const lbl of ['5B', '5C']) {
      const it = { label: lbl, file: lbl + '.pdf', date: res.date, pp: res.pp, entries: res.students.map(s => ({ ...s, groupes: s.groupes.slice() })), classId: _trombiResolveClass(lbl) || '__new', classAuto: false, savePP: true };
      _fmbnRematch(it); _fmbn.items.push(it);
    }
  })`);
  await ev(`_fmbnSave()`);
  assert.deepStrictEqual(get(`Object.keys(S.classes).sort()`), ['5B', '5C']);
  assert.strictEqual(get(`S.classes['5B'].activeRoom === S.classes['5C'].activeRoom`), true, 'une seule nouvelle salle');
  assert.strictEqual(get(`Object.keys(S.salles).length`), nSalles + 1);
  assert.strictEqual(get(`S.classes['5C'].eleves.length`), 4);
});
