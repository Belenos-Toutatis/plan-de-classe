#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════════════
   Empreinte du rendu de « plan de classe.html » — outil de développement
   ═══════════════════════════════════════════════════════════════════════════════
   N'est PAS chargé par l'application. Sert à prouver qu'une réécriture du code ne
   change RIEN à ce que l'application affiche ni à ce qu'elle enregistre.

   Il ouvre la page dans un Chrome sans fenêtre, sur les données de DÉMO (jamais les
   données réelles), avec une horloge figée et un hasard reproductible ; il y rejoue
   toute la batterie de outils/audit-ui.js (12 onglets, toutes les fenêtres par leur
   vrai ouvreur, ~45 sous-états, ~23 impressions) et note, à CHAQUE état visité,
   l'empreinte de tout le document : le HTML, la valeur des champs, le contenu des
   <canvas>. À la fin il ajoute l'empreinte des données (S) telles que le parcours les
   a laissées. Deux versions du code qui donnent les mêmes empreintes affichent et
   enregistrent la même chose sur tout ce parcours.

   Aucune dépendance : Node ≥ 22 (WebSocket intégré) et un Chrome / Chromium installé.

   MODE D'EMPLOI
     1. Référence, AVANT de toucher au code (ou sur une ancienne version du fichier) :
          node outils/empreinte-rendu.js --sortie /tmp/avant.json
          node outils/empreinte-rendu.js --html /tmp/ancien.html --sortie /tmp/avant.json
     2. Après la modification, sur LES MÊMES données :
          node outils/empreinte-rendu.js --donnees /tmp/avant.json.donnees.json \
               --comparer /tmp/avant.json --sortie /tmp/apres.json
        → code de sortie 0 si tout est identique, 1 sinon (états différents listés).
        Une région qui ne diffère que par des ESPACES entre balises (indentation d'un
        gabarit déplacé dans une fonction commune) est signalée à part, « ESPACES » :
        sans effet entre deux blocs, à regarder de près entre deux éléments en ligne.
     3. Pour voir CE QUI diffère dans un état : relancer les deux versions avec
          --vider "fenetre:fiche,onglet:bilan" --dossier /tmp/vidage-avant   (puis -apres)
        et comparer les fichiers .html obtenus (un par état) avec diff.

   OPTIONS
     --html <fichier>      version à mesurer (défaut : ../plan de classe.html)
     --sortie <fichier>    où écrire les empreintes (JSON). Les données de démo créées
                           par la page sont écrites à côté : <fichier>.donnees.json
     --donnees <fichier>   données à charger au lieu de laisser la page créer sa démo
                           (indispensable pour comparer : même point de départ)
     --comparer <fichier>  empreintes de référence
     --theme light|dark    thème (défaut : light)
     --vider <liste>       états dont on veut le document complet ('*' = tous)
     --dossier <dossier>   où écrire ces documents (défaut : <sortie>.vidage)
     --sans-impressions    saute les impressions (plus rapide)
     --renommer <liste>    noms renommés par la réécriture, « ancien=nouveau,… » : remplacés
                           dans le document avant l'empreinte. À passer aux DEUX mesures
                           (référence et version réécrite) — sert quand deux fonctions
                           jumelles n'en font plus qu'une et que leur nom figure dans un
                           attribut onclick. La liste dit exactement ce qu'on a accepté.
     --chrome <chemin>     exécutable du navigateur

   ⚠️ Deux exécutions de la MÊME version doivent donner les mêmes empreintes : le
   vérifier d'abord (c'est le méta-test de l'outil). Un état qui varie tout seul est
   un état que l'outil ne sait pas juger — l'ajouter à la normalisation ci-dessous
   plutôt que de l'ignorer en silence.
   ═══════════════════════════════════════════════════════════════════════════════ */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const RACINE = path.join(__dirname, '..');
const arg = (nom, def) => { const i = process.argv.indexOf('--' + nom); return i < 0 ? def : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const OPT = {
  html: path.resolve(arg('html', path.join(RACINE, 'plan de classe.html'))),
  sortie: arg('sortie', null) ? path.resolve(arg('sortie')) : null,
  donnees: arg('donnees', null) ? path.resolve(arg('donnees')) : null,
  comparer: arg('comparer', null) ? path.resolve(arg('comparer')) : null,
  theme: arg('theme', 'light'),
  vider: arg('vider', null),
  dossier: arg('dossier', null),
  impressions: !arg('sans-impressions', false),
  chrome: arg('chrome', null),
  // « ancien=nouveau,… » → [[ancien, nouveau], …] ; un nom est un identifiant, rien d'autre.
  renommer: String(arg('renommer', '') === true ? '' : arg('renommer', '')).split(',').map(x => x.trim().split('=')).filter(x => x.length === 2 && /^[\w$]+$/.test(x[0]) && /^[\w$]+$/.test(x[1])),
};
// Instant figé : un mardi de novembre à 10 h 20, en plein créneau de cours, loin de toute
// bascule (minuit, changement de créneau, vacances).
const INSTANT = Date.UTC(2026, 10, 17, 9, 20, 0);

// ─── Script posé AVANT celui de la page, à chaque chargement de document ───────────
function prelude(donneesJSON) {
  return `(() => {
  const T0 = ${INSTANT};
  const VraieDate = Date;
  // Horloge figée : new Date() et Date.now() rendent toujours le même instant.
  class DateFigee extends VraieDate {
    constructor(...a) { if (a.length === 0) super(T0); else super(...a); }
    static now() { return T0; }
  }
  window.Date = DateFigee;
  // Hasard reproductible (mulberry32), pour Math.random et crypto.
  let g = 0x2f6e2b1;
  const alea = () => { g |= 0; g = g + 0x6D2B79F5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  Math.random = alea;
  try {
    crypto.getRandomValues = arr => { for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(alea() * 256); return arr; };
    crypto.randomUUID = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(alea() * 16).toString(16));
  } catch (e) {}
  window.print = () => {};
  // ⚠️ AUCUN lien externe ne doit sortir de la page : un clic sur un lien mailto: fait ouvrir
  // le logiciel de messagerie de la machine par le navigateur, même sans fenêtre (vécu :
  // une fenêtre « nouveau message » à chaque mesure). On retient seulement la demande,
  // pour que ce comportement fasse quand même partie de l'empreinte.
  window.__empExternes = [];
  const externe = u => { try { return !/^(https?|blob|data|about|javascript):/i.test(new URL(String(u), location.href).protocol + ''); } catch (e) { return false; } };
  const noter = u => { window.__empExternes.push(String(u).slice(0, 300)); };
  const clicNatif = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (externe(this.href)) return noter(this.href); return clicNatif.call(this); };
  document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href]'); if (a && externe(a.href)) { e.preventDefault(); noter(a.href); } }, true);
  const ouvrirNatif = window.open;
  window.open = function (u, ...r) { if (u && externe(u)) { noter(u); return null; } return ouvrirNatif.call(window, u, ...r); };
  // Premier chargement seulement : réglages et, s'il y en a, données de départ.
  try {
    if (!sessionStorage.getItem('__empreinte')) {
      sessionStorage.setItem('__empreinte', '1');
      localStorage.clear();
      localStorage.setItem('planClasse_theme', ${JSON.stringify(OPT.theme)});
      localStorage.setItem('planClasse_deviceId', 'empreinte');
      localStorage.setItem('planClasse_rgpdSeen', '1');
      const d = ${donneesJSON ? JSON.stringify(donneesJSON) : 'null'};
      if (d) window.__empreinteDonnees = d;
    }
  } catch (e) {}
})();`;
}

// ─── Script de mesure, injecté une fois la page chargée ────────────────────────────
const MESURE = `(() => {
  // FNV-1a 32 bits, deux graines → 64 bits utiles. Rapide et suffisant pour comparer.
  const fnv = (s, h) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };
  const empreinte = s => fnv(s, 2166136261) + fnv(s, 0x9747b28c);
  const vus = Object.create(null);
  const VIDER = ${JSON.stringify(OPT.vider === true ? '*' : (OPT.vider || ''))};
  const RENOMMER = ${JSON.stringify(Object.fromEntries(OPT.renommer))};
  const RENOMMER_RE = Object.keys(RENOMMER).length ? new RegExp('(?<![\\\\w$])(?:' + Object.keys(RENOMMER).join('|') + ')(?![\\\\w$])', 'g') : /(?!)/g;
  const aVider = cle => VIDER === '*' || (VIDER && VIDER.split(',').some(v => cle === v.trim() || cle.startsWith(v.trim() + '#')));
  // Ce qui varie tout seul, sans rapport avec le code mesuré :
  //  • le message éphémère #toast (son minuteur vit sa vie pendant le parcours) ;
  //  • la bulle d'info #gtip et la bulle d'aide (position calculée au pixel) ;
  //  • les <style> que l'outil d'audit pose lui-même ;
  //  • les adresses blob: (identifiant tiré au sort par le navigateur) et le port du serveur.
  const normaliser = html => html
    .replace(/<div id="toast"[^>]*>[\\s\\S]*?<\\/div>/, '<div id="toast"></div>')
    .replace(/<style id="__notrans">[\\s\\S]*?<\\/style>/g, '')
    .replace(/blob:https?:\\/\\/[^"'\\s)]+/g, 'blob:X')
    .replace(/127\\.0\\.0\\.1:\\d+/g, '127.0.0.1:PORT')
    .replace(RENOMMER_RE, m => RENOMMER[m]);
  // Le même document sans les espaces ENTRE balises ni les suites d'espaces : sert à
  // reconnaître une différence de simple indentation (cf. « ESPACES » dans le rapport).
  const sansEspaces = html => html.replace(/>\\s+/g, '>').replace(/\\s+</g, '<').replace(/\\s+/g, ' ');
  // Le document SANS ses <script> : le code de la page est dans <body>, et le compter ferait
  // différer tous les états à la moindre ligne de code changée (c'est justement ce qu'on réécrit).
  // Les gabarits embarqués (<script type="text/plain">) ont leur propre empreinte, cf. __empFin.
  const corps = () => { let out = ''; for (const el of document.body.children) if (el.tagName !== 'SCRIPT') out += el.outerHTML; return out; };
  const champs = () => { let out = ''; for (const el of document.querySelectorAll('input, select, textarea')) {
    out += (el.id || el.name || el.className || el.tagName) + '=' + (el.type === 'checkbox' || el.type === 'radio' ? (el.checked ? '1' : '0') : el.value) + (el.disabled ? '!' : '') + '\\n'; } return out; };
  const toiles = () => { let out = ''; for (const c of document.querySelectorAll('canvas')) { try { out += c.width + 'x' + c.height + ':' + empreinte(c.toDataURL()) + '\\n'; } catch (e) { out += 'canvas illisible\\n'; } } return out; };
  // Empreinte par RÉGION, et seulement ce qui a changé depuis l'état précédent : une
  // différence est ainsi signalée à l'état où elle APPARAÎT, avec la région fautive, au
  // lieu de faire différer tous les états suivants (un onglet masqué reste dans le document).
  // Une région = un enfant de <body> ; un gros conteneur est redécoupé en ses enfants.
  const regions = () => { const out = new Map(), esp = new Map();
    const voir = (el, cle, prof) => { const h = normaliser(el.outerHTML);
      if (prof < 3 && h.length > 40000 && el.children.length >= 2 && !el.classList.contains('mo')) {
        out.set(cle + '@', empreinte(el.cloneNode(false).outerHTML + '|' + el.children.length));
        const n = Object.create(null);
        for (const c of el.children) { if (c.tagName === 'SCRIPT') continue; let k = c.id ? '#' + c.id : c.tagName.toLowerCase() + (c.classList[0] ? '.' + c.classList[0] : ''); n[k] = (n[k] || 0) + 1; if (n[k] > 1) k += '~' + n[k]; voir(c, cle + '>' + k, prof + 1); }
      } else { out.set(cle, empreinte(h)); esp.set(cle, empreinte(sansEspaces(h))); } };
    const n = Object.create(null);
    for (const c of document.body.children) { if (c.tagName === 'SCRIPT') continue; let k = c.id ? '#' + c.id : c.tagName.toLowerCase() + (c.classList[0] ? '.' + c.classList[0] : ''); n[k] = (n[k] || 0) + 1; if (n[k] > 1) k += '~' + n[k]; voir(c, k, 0); }
    out.esp = esp; return out; };
  let avant = new Map();
  // Classes et identifiants VUS dans le document, tous états confondus : sert à confirmer
  // qu'une règle CSS que plus rien ne cite n'habille effectivement aucun élément (fichier
  // <sortie>.vues.json — « vues » n'est pas comparé, c'est un relevé).
  const vuesC = new Set(), vuesI = new Set();
  const relever = () => { for (const el of document.querySelectorAll('[class], [id]')) { if (el.id) vuesI.add(el.id); for (const c of el.classList) vuesC.add(c); }
    for (const c of document.documentElement.classList) vuesC.add(c); };
  window.__EMP = { etats: [] };
  window.__auditHook = (genre, nom) => {
    let cle = genre + ':' + nom; vus[cle] = (vus[cle] || 0) + 1; if (vus[cle] > 1) cle += '#' + vus[cle];
    relever();
    const reg = regions(), ch = champs(), tl = toiles(); const d = {}, e = {};
    for (const [k, h] of reg) if (avant.get(k) !== h) { d[k] = h; if (reg.esp.has(k)) e[k] = reg.esp.get(k); }
    for (const k of avant.keys()) if (!reg.has(k)) d[k] = 'disparue';
    avant = reg;
    const ouvertes = [...document.querySelectorAll('.mo.on')].map(m => m.id).join(',');
    window.__EMP.etats.push({ cle, regions: d, espaces: e, champs: empreinte(ch), toiles: empreinte(tl), titre: document.title, ouvertes, externes: window.__empExternes.length });
    if (aVider(cle) && typeof window.__empVider === 'function') window.__empVider(JSON.stringify({ cle, html: normaliser(corps()), champs: ch, toiles: tl }));
  };
  window.__empFin = () => {
    const brut = JSON.stringify(S);
    const gabarits = {}; for (const sc of document.querySelectorAll('script[id]')) gabarits[sc.id] = empreinte(sc.textContent);
    return JSON.stringify({ etats: window.__EMP.etats, donnees: empreinte(brut), donneesBrutes: brut, gabarits, externes: window.__empExternes,
      vues: { classes: [...vuesC].sort(), ids: [...vuesI].sort() },
      audit: window.__AUDIT && (window.__AUDIT.crash ? { crash: window.__AUDIT.crash } : window.__AUDIT.summary),
      fenetresKO: window.__AUDIT && window.__AUDIT.dyn ? window.__AUDIT.dyn.bad.map(b => b.name + (b.err ? ' (' + b.err + ')' : '')) : [],
      impressions: window.__AUDIT && window.__AUDIT.print ? { chemins: window.__AUDIT.print.paths, pdfs: window.__AUDIT.print.pdfs, errs: window.__AUDIT.print.errs } : null,
      erreurs: (window.__planClasseErrors || []).map(e => String((e && (e.detail || e.msg || e.message)) || e).slice(0, 300)),
      version: typeof APP_VERSION !== 'undefined' ? APP_VERSION : '?' });
  };
})();`;

// ─── Serveur de fichiers local (la version mesurée est servie sous /app.html) ──────
function serveur() {
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.css': 'text/css' };
  return new Promise(res => {
    const srv = http.createServer((req, rep) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      // Le service worker n'est pas servi : il garderait en cache une version à comparer.
      if (u === '/sw.js') { rep.writeHead(404); return rep.end(); }
      const f = u === '/app.html' ? OPT.html : path.join(RACINE, path.normalize(u));
      if (f !== OPT.html && !f.startsWith(RACINE + path.sep)) { rep.writeHead(403); return rep.end(); }
      fs.readFile(f, (err, buf) => {
        if (err) { rep.writeHead(404); return rep.end(); }
        rep.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        rep.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

// ─── Navigateur sans fenêtre, piloté par le protocole DevTools ─────────────────────
function trouverChrome() {
  if (OPT.chrome) return OPT.chrome;
  for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']) {
    for (const d of (process.env.PATH || '').split(path.delimiter)) { const p = path.join(d, c); if (fs.existsSync(p)) return p; }
  }
  throw new Error('Aucun Chrome / Chromium trouvé : donner son chemin avec --chrome.');
}
function lancerChrome(profil) {
  // Le navigateur confie les liens mailto: à xdg-email et les autres à xdg-open, cherchés dans
  // le PATH : on lui en donne de faux, qui ne font rien. Le prélude bloque déjà ces liens dans
  // la page ; ceci couvre ce qu'il ne peut pas intercepter (location.href = 'mailto:…').
  const faux = path.join(profil, 'faux-bin'); fs.mkdirSync(faux, { recursive: true });
  for (const n of ['xdg-open', 'xdg-email', 'gio', 'gvfs-open', 'kde-open', 'kde-open5', 'gnome-open', 'exo-open']) fs.writeFileSync(path.join(faux, n), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const env = { ...process.env, PATH: faux + path.delimiter + (process.env.PATH || '') };
  return new Promise((res, rej) => {
    const proc = spawn(trouverChrome(), ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profil, '--window-size=1280,800',
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], env });
    let tampon = ''; const delai = setTimeout(() => rej(new Error('Le navigateur ne répond pas.')), 30000);
    proc.stderr.on('data', d => { tampon += d; const m = tampon.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(delai); res({ proc, ws: m[1] }); } });
    proc.on('exit', c => { clearTimeout(delai); rej(new Error('Le navigateur s\'est arrêté (code ' + c + ').')); });
  });
}
function connexion(url) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url); let n = 0; const attente = new Map(); const ecoute = [];
    ws.onopen = () => res({
      envoyer: (methode, params, sessionId) => new Promise((ok, ko) => { const id = ++n; attente.set(id, { ok, ko, methode }); ws.send(JSON.stringify({ id, method: methode, params: params || {}, sessionId })); }),
      sur: f => ecoute.push(f), fermer: () => ws.close(),
    });
    ws.onerror = e => rej(new Error('Connexion au navigateur impossible : ' + (e.message || e.type)));
    ws.onmessage = ev => { const m = JSON.parse(ev.data);
      if (m.id && attente.has(m.id)) { const a = attente.get(m.id); attente.delete(m.id); m.error ? a.ko(new Error(a.methode + ' : ' + m.error.message)) : a.ok(m.result); }
      else ecoute.forEach(f => f(m)); };
  });
}
const dormir = ms => new Promise(r => setTimeout(r, ms));

async function mesurer() {
  const srv = await serveur(); const port = srv.address().port;
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'empreinte-'));
  const { proc, ws } = await lancerChrome(profil);
  const consoleErr = [];
  try {
    const c = await connexion(ws);
    const { targetId } = await c.envoyer('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await c.envoyer('Target.attachToTarget', { targetId, flatten: true });
    const E = (m, p) => c.envoyer(m, p, sessionId);
    const evaluer = async (expression, attendre) => {
      const r = await E('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: !!attendre });
      if (r.exceptionDetails) throw new Error('Dans la page : ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    };
    const dossier = OPT.dossier ? path.resolve(OPT.dossier) : (OPT.sortie ? OPT.sortie + '.vidage' : null);
    c.sur(m => {
      if (m.method === 'Runtime.exceptionThrown') consoleErr.push('exception : ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300));
      if (m.method === 'Runtime.bindingCalled' && m.params.name === '__empVider' && dossier) {
        const o = JSON.parse(m.params.payload); fs.mkdirSync(dossier, { recursive: true });
        // Un saut de ligne après chaque balise : rend le fichier comparable ligne à ligne.
        fs.writeFileSync(path.join(dossier, o.cle.replace(/[^\w#:.-]+/g, '_') + '.html'), o.html.replace(/></g, '>\n<') + '\n\n<!-- CHAMPS -->\n' + o.champs + '\n<!-- TOILES -->\n' + o.toiles);
      }
    });
    await E('Page.enable'); await E('Runtime.enable'); await E('Network.enable');
    await E('Network.setBlockedURLs', { urls: ['*api.github.com*'] });   // pas de vérification de mise à jour
    await E('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await E('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Paris' });
    await E('Runtime.addBinding', { name: '__empVider' });
    const donnees = OPT.donnees ? fs.readFileSync(OPT.donnees, 'utf8') : null;
    await E('Page.addScriptToEvaluateOnNewDocument', { source: prelude(donnees) });
    // Les données de départ vont dans localStorage AVANT le script de la page : on charge
    // d'abord une page vide de la même origine, on y écrit, puis on ouvre l'application.
    if (donnees) {
      await E('Page.navigate', { url: `http://127.0.0.1:${port}/outils/audit-ui.js` }); await dormir(400);
      await evaluer(`(() => { const m = ${JSON.stringify(fs.readFileSync(OPT.html, 'utf8').match(/const LS_KEY\s*=\s*'([^']+)'/)?.[1] || '')}; if (!m) throw new Error('LS_KEY introuvable'); localStorage.setItem(m, window.__empreinteDonnees); return m; })()`);
    }
    await E('Page.navigate', { url: `http://127.0.0.1:${port}/app.html` });
    for (let i = 0; i < 100; i++) { await dormir(200); if (await evaluer(`typeof S === 'object' && typeof showTab === 'function' && document.readyState === 'complete'`).catch(() => false)) break; }
    await dormir(1500);
    const depart = await evaluer(`JSON.stringify(S)`);
    if (!donnees && OPT.sortie) fs.writeFileSync(OPT.sortie + '.donnees.json', depart);
    await evaluer(fs.readFileSync(path.join(RACINE, 'outils', 'audit-ui.js'), 'utf8') + '\n;true');
    await evaluer(MESURE + '\n;true');
    await evaluer(`__auditStart(${OPT.impressions ? '' : '{ print: false }'})`);
    const t0 = Date.now();
    for (;;) { await dormir(1000); if (await evaluer(`window.__AUDIT !== null`)) break; if (Date.now() - t0 > 15 * 60000) throw new Error('Parcours non terminé après 15 minutes.'); }
    await dormir(300);
    const fin = JSON.parse(await evaluer(`__empFin()`));
    fin.console = consoleErr; fin.theme = OPT.theme; fin.secondes = Math.round((Date.now() - t0) / 1000);
    fin.departIdentique = donnees ? donnees === depart : null;
    c.fermer();
    return fin;
  } finally {
    try { proc.kill('SIGKILL'); } catch (e) {}
    srv.close();
    await dormir(300);
    try { fs.rmSync(profil, { recursive: true, force: true }); } catch (e) {}
  }
}

function comparer(ref, cur) {
  const lignes = []; const R = new Map(ref.etats.map(e => [e.cle, e])); const C = new Map(cur.etats.map(e => [e.cle, e]));
  for (const [cle, r] of R) { const c = C.get(cle);
    if (!c) { lignes.push('ABSENT   ' + cle); continue; }
    const quoi = ['champs', 'toiles', 'titre', 'ouvertes', 'externes'].filter(k => r[k] !== c[k]);
    const reg = [...new Set([...Object.keys(r.regions), ...Object.keys(c.regions)])].filter(k => r.regions[k] !== c.regions[k]);
    // Même contenu aux espaces entre balises près : signalé à part.
    const esp = reg.filter(k => r.espaces && c.espaces && r.espaces[k] && r.espaces[k] === c.espaces[k]);
    const vrai = reg.filter(k => !esp.includes(k));
    const liste = l => l.slice(0, 6).join(' , ') + (l.length > 6 ? ' … (' + l.length + ')' : '');
    if (quoi.length || vrai.length) lignes.push('DIFFÈRE  ' + cle + (vrai.length ? '  régions : ' + liste(vrai) : '') + (quoi.length ? '  + ' + quoi.join(', ') : ''));
    else if (esp.length) lignes.push('ESPACES  ' + cle + '  régions : ' + liste(esp)); }
  for (const cle of C.keys()) if (!R.has(cle)) lignes.push('NOUVEAU  ' + cle);
  for (const [id, h] of Object.entries(ref.gabarits || {})) if ((cur.gabarits || {})[id] !== h) lignes.push('GABARIT  le contenu embarqué « ' + id + ' » a changé');
  if (JSON.stringify(ref.externes || []) !== JSON.stringify(cur.externes || [])) lignes.push('EXTERNES les liens externes demandés diffèrent');
  if (ref.donnees !== cur.donnees) lignes.push('DONNÉES  les données laissées par le parcours diffèrent');
  if (JSON.stringify(ref.erreurs) !== JSON.stringify(cur.erreurs)) lignes.push('ERREURS  ' + JSON.stringify(cur.erreurs).slice(0, 400));
  if (JSON.stringify(ref.fenetresKO) !== JSON.stringify(cur.fenetresKO)) lignes.push('FENÊTRES ' + JSON.stringify(cur.fenetresKO).slice(0, 400));
  if (JSON.stringify(ref.console) !== JSON.stringify(cur.console)) lignes.push('CONSOLE  ' + JSON.stringify(cur.console).slice(0, 400));
  return lignes;
}

// Réutilisable par un autre script de mesure (require) : rien ne s'exécute alors tout seul.
module.exports = { OPT, RACINE, prelude, serveur, lancerChrome, connexion, dormir };
if (require.main === module) (async () => {
  const cur = await mesurer();
  const brut = cur.donneesBrutes; delete cur.donneesBrutes;
  const vues = cur.vues; delete cur.vues;
  if (OPT.sortie) { fs.writeFileSync(OPT.sortie, JSON.stringify(cur, null, 1)); fs.writeFileSync(OPT.sortie + '.fin.json', brut); if (vues) fs.writeFileSync(OPT.sortie + '.vues.json', JSON.stringify(vues)); }
  console.log(`v${cur.version} · thème ${cur.theme} · ${cur.etats.length} états · ${cur.secondes} s · liens externes retenus : ${(cur.externes || []).length} · audit ${JSON.stringify(cur.audit)}`);
  if (cur.erreurs.length || cur.console.length) console.log('erreurs :', JSON.stringify(cur.erreurs.concat(cur.console)).slice(0, 600));
  if (cur.fenetresKO.length) console.log('fenêtres en défaut :', cur.fenetresKO.join(', '));
  if (cur.departIdentique === false) console.log('⚠️ les données ont changé dès le chargement (migration au démarrage) — attendu d\'une version à l\'autre, pas pour la même.');
  if (!OPT.comparer) return;
  const diff = comparer(JSON.parse(fs.readFileSync(OPT.comparer, 'utf8')), cur);
  if (!diff.length) { console.log('✅ IDENTIQUE à la référence : ' + cur.etats.length + ' états, données comprises.'); return; }
  const esp = diff.filter(l => l.startsWith('ESPACES')), vrai = diff.filter(l => !l.startsWith('ESPACES'));
  if (!vrai.length) { console.log('🟡 IDENTIQUE aux espaces entre balises près (' + esp.length + ' état(s)) :'); esp.slice(0, 40).forEach(l => console.log('  ' + l)); return; }
  console.log('❌ ' + vrai.length + ' différence(s)' + (esp.length ? ' (+ ' + esp.length + ' d\'espaces seulement)' : '') + ' :'); vrai.slice(0, 80).forEach(l => console.log('  ' + l)); esp.slice(0, 20).forEach(l => console.log('  ' + l));
  process.exitCode = 1;
})().catch(e => { console.error('Échec : ' + e.message); process.exitCode = 2; });
