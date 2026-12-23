# Vérification : audits et tests

> Mémoire détaillée du projet, rangée depuis CLAUDE.md le 2026-10-29 (texte inchangé). Contenu : méthode de vérification du contraste et ses pièges, passes d’audit, méthode d’audit des impressions, scores de référence, détail des suites de tests.
>
> ⚠️ Texte d'origine : certains noms de fonctions ou de variables cités ici n'existent plus dans le code. Leur liste, avec la version du retrait, est tenue à jour en fin de fichier.

## Contraste : méthode de vérification et passes d’audit (extrait de « Design system » dans CLAUDE.md)

**Méthode de vérification** (à rejouer après toute retouche de couleur — automatisée par `outils/audit-ui.js`, cf. *Fichiers*) : injecter dans la page un auditeur qui parcourt le DOM, calcule le fond effectif (en remontant les parents transparents) et l'opacité cumulée, puis le contraste WCAG de chaque nœud portant du texte propre. Écarter les résultats à `opacity < 0.95` (estompage volontaire : cellules `.ghost`, bouton 💡 au repos, places QCM exclues). Seuil 4,5:1, ramené à 3,0 pour le grand texte (≥ 24 px, ou ≥ 18,66 px en gras).

Quatre conditions sans lesquelles la mesure ne vaut rien, toutes apprises à leurs dépens :
1. ⚠️ **Des DONNÉES PARTOUT.** L'auditeur ne voit que ce qui est rendu ; un onglet vide passe pour un onglet propre. C'est ainsi que les pastilles du Bilan des compétences (2,15:1) ont traversé la passe du 2026-07-30. Monter l'état de démo, puis y ajouter ce qu'il ne contient pas : appels dans **toutes** les classes, AESH placées et liées, zones de groupe et de tag sur les places, contraintes de placement et paires, surlignages roses, tablette indisponible affectée + doublon + orphelin, et une salle assez grande pour faire déborder la numérotation QCMCam (12 × 16 suffit).
2. ⚠️ **Les SOUS-ÉTATS comptent autant que les onglets.** Balayer 25 écrans, pas 11 : les 3 modes de couleur du plan, le filtre de groupe, les 5 modes de Config Salle, les 2 modes du Bilan des compétences, les 2 périodes du Bilan des notes, une classe riche ET une classe vide.
3. ⚠️ **Les MODALES aussi** — 95 statiques (forcer la classe `on`), les ~16 à contenu dynamique par leur vrai ouvreur, et les 4 tableurs d'évaluation. La moitié des défauts trouvés le 2026-09-07 y étaient, dont le bouton principal `.btn-p` de toute l'application (blanc sur `#3498db`, 3,15:1).
5. ⚠️ **UN CHARGEMENT PAR THÈME, jamais une bascule dans la page.** Poser `data-theme` puis
   mesurer — même dans un appel séparé, même après `void document.body.offsetHeight` — renvoie
   pour certaines déclarations la valeur de l'ANCIEN thème : audit du 2026-10-06, la barre
   d'onglets rapportée à **1,69:1** en clair (couleur sombre sur fond clair) puis **1,28:1** en
   sombre (couleur claire sur fond sombre), soit ~24 faux positifs — alors qu'au rechargement,
   et après un vrai clic sur `◐` suivi de 2 s, elle est à 4,6:1. Protocole : écrire
   `localStorage.planClasse_theme`, `location.reload()`, réinjecter la neutralisation des
   transitions, puis mesurer.
6. ⚠️ **Un auditeur DOM lit `color` : il ne sait pas mesurer un `<text>` SVG**, dont la couleur
   est `fill`, et dont le fond est un `<rect>` frère que la remontée des parents ne voit pas.
   Le « 🖥 TABLEAU » du schéma des îlots a été rapporté à 1,40:1 alors qu'il est `fill="#fff"`
   sur un `<rect fill="#1a252f">` (~15:1). Écarter les `<text>` SVG, ou les traiter à part.

4. ⚠️ **Neutraliser les transitions** (`*{transition:none !important;animation:none !important}`) : une puce saisie à mi-parcours mesure 4,48 au lieu de 4,71 et produit de faux écarts intermittents.

Passe du **2026-10-06** (audit complet, cf. `docs/audit-complet-2026-10-06.md`) : **12 écarts**
trouvés et corrigés en 2.79.0, tous sur des surfaces ajoutées depuis — dont **1,05:1** (les
descriptions du bouton orange de « Désaffecter les tablettes », qui avaient échappé à la règle
`.btn-desc`), **1,34:1** (la puce `.chip.on` de « Projeter » et « Comparer classes » :
`background:var(--ink-blue)` + `color:#fff`, or `--ink-blue` devient PÂLE en sombre — l'encre
correcte est `var(--paper)`, comme le fait `.pass-code-chip`) et **2,85:1** (pastilles G1/G2 des
menus « Distinguer par groupe », `colorMap` littéral + blanc figé → tokens `--g1/--g2/--g3` dont
l'encre est dérivée par `_contrastTextColor`). Après correction : **0 écart** dans les deux
thèmes sur 11 onglets, 25 sous-états et les modales ouvertes par leur vrai ouvreur.

Passe du **2026-10-14** (cf. `docs/audit-complet-2026-10-14.md`, corrigée en 2.146.0) : 3 écarts écran
(compteurs des listes d'évacuation à 2,22:1 — `.lst-use` dans une `.clf-pill` cochée, la convention y est
`.n` ; ligne **sélectionnée** de l'onglet Élèves à 4,34:1, et **sélection invisible en sombre** → token
`--row-sel-bg` + liseré gauche), 3 à l'impression en mode nuit (cf. *Le thème sombre doit être
neutralisé*), et 3 incohérences du thème sombre : `color-scheme: dark` manquait (calendriers, curseurs,
défilement restaient clairs ; icône calendrier invisible), étiquettes « Civ »/« Grp » de la barre en lot,
sélecteur `.pl-seg` non stylé dans ⚙ Compétences. En rangeant l'outil d'audit (v2.146.2), deux de plus,
invisibles jusque-là faute de données ou de détecteur : la **palette des motifs de rappel**
(`REMINDER_COLOR_PALETTE`, posée en ligne) n'avait pas de variante nuit — chaque couleur porte désormais `d:
[fond, bordure, encre]`, appliqué par `_reminderColorById` selon le thème ; et les puces « élèves avec places
autorisées » de Config Salle (`#fff` figé, puce active blanc sur `#27ae60` à 2,87:1) passent aux tokens. ⚠️ **`.pl-seg` n'est stylé que par conteneur**
(`#tab-plan`, `#tab-svue`, `#msettings`, `#mcompmgr`) : tout nouvel usage ailleurs doit ajouter le sien,
sinon il s'affiche en boutons natifs gris.

💡 **Champs de formulaire : tous ont un nom accessible** (v2.146.1). Un balayage des onglets, sous-états et ~130
fenêtres ouvertes par leur vrai ouvreur ne trouve plus aucun `input`/`select`/`textarea` VISIBLE sans nom
(`labels`, `aria-label`, `aria-labelledby`, `title` ou `placeholder`). Règle pour tout champ nouveau : une
`<label for>` si le libellé est juste avant, sinon un `aria-label` — y compris dans les gabarits générés
(créneau par classe : `aria-label="Créneau — ${classe}"`, colonnes de l'import). Les `<select>` cachés qui
ne servent que de support de valeur (`cls-sel`, `tg-color-mode`, `ipm-pool`…) n'en ont pas besoin : un
`display:none` les retire aussi de l'arbre d'accessibilité. `_uiPrompt` sans `label` donne son titre comme
`aria-label` au champ.

7. ⚠️ **Le panneau d'aperçu MASQUÉ fausse les tests d'interaction** : `document.hasFocus()` est faux,
   donc `focus()`/`blur()` programmés ne déclenchent pas `onblur` (la mini-calculatrice du tableur
   paraissait en panne) ; les captures d'écran arrivent avec un temps de retard ; les minuteurs sont
   ralentis (découper les batteries longues, lire le résultat dans un second appel). Et un élément
   retiré du DOM garde un `display` calculé : tester sa présence par `getElementById`.
   ⚠️ **Un clic à coordonnées fixes ne vaut qu'à défilement constant** (2026-11-03) : `scrollIntoView`
   d'un test précédent avait fait défiler la page de 47 px, et le clic « dans la recherche d'élève »
   a ouvert le Journal de séance, le bouton qui se trouvait désormais là — puis la frappe est partie
   ailleurs. Remettre `scrollTo(0, 0)` (ou recalculer les coordonnées par `getBoundingClientRect`)
   avant chaque clic, et lire l'état par `javascript_tool` plutôt que sur une capture, qui peut être
   en retard d'une action.

Score de référence après la passe du **2026-09-07** : **0 écart**, en clair comme en sombre, sur 25 écrans + 95 modales statiques + ~42 modales dynamiques + 4 tableurs. La passe précédente (2026-07-30) annonçait 13 / 9 sur 11 onglets sans données ; à périmètre et données réels, le point de départ du 2026-09-07 était de **~23 familles de défauts**, dont 8 sous 2:1 en thème sombre.


## Impressions : méthode d’audit (extrait de « Design system » dans CLAUDE.md)


#### Méthode d'audit des impressions (à rejouer)

1. **Découverte automatique** des chemins : toute fonction de premier niveau qui écrit dans `#pa` / `#qcm-plan-print-area` / `#am-print` ou appelle `window.print()`, **plus les constructeurs auxiliaires qu'elles appellent** (`buildTeacherPageHTML`, `_buildQcmPlanHTML` ne touchent aucun conteneur — une liste écrite à la main en avait raté trois : `printClassesBilan`, `doPrintEmptyConfigSalle`, `_renduPrint`). Compte de référence : **13 chemins**.
2. **Émulation du média print** : réinjecter les règles `@media print` comme règles d'écran (dernier `<style>` du `<head>`), sinon `getComputedStyle` renvoie le rendu écran.
3. **Auditer à l'intérieur du `window.print()` stubé** — c'est le seul instant où le DOM est en état d'impression ; plusieurs fonctions vident leur conteneur juste après.
4. ⚠️ **Ne pas se fier au libellé du chemin** : certaines fonctions appellent `print()` deux fois, ou via un minuteur qui retombe sous le chemin suivant. Utiliser le `document.title` que chaque fonction pose (= nom du PDF) comme identifiant intrinsèque, et vider les conteneurs entre deux chemins.
5. **Mettre `getComputedStyle` en cache** et restreindre la racine auditée : sur « Plusieurs plans » (13 pages, 4 745 éléments) l'auditeur non optimisé dépasse 30 s. Le balisage étant identique d'une page à l'autre, auditer la première suffit.

Score de référence après la passe du 2026-07-30 : **1 écart sur les 10 chemins, dans les deux thèmes** — la pastille **PAI à 4,41:1**, seul reliquat, conservée sciemment par fidélité à l'écran (cf. ci-dessus). Contre **244 en sombre et 9 en clair** avant la passe. Un audit qui renvoie autre chose que ce seul écart signale une régression.


## Tests automatiques : détail des suites (extrait de « Conventions de développement » dans CLAUDE.md)

  - **`test/compat.test.js` — rétrocompatibilité des fichiers JSON.** Pour chaque fixture de `test/fixtures/compat/`, rejoue le chemin d'un import (`_validateImport` → `S = data` → `postLoadHook` → `applyAccessorsAll`) et vérifie : aucune incohérence (inscrits/placés existants, salle active valide, champs pré-rooms et tablettes legacy disparus, types d'éval connus, discipline valide), audit d'intégrité vide, **`postLoadHook` idempotent** (second passage sans effet hors horloge), comptes conservés, état migré ré-importable. Les fixtures **historiques** sont générées par `node scripts/gen-compat-fixture.js <commit> <label>` : le script extrait le fichier au commit donné, rejoue **son** `createDemo()` dans le harnais et exporte `S` — c'est ce qu'un utilisateur de cette version aurait sauvegardé (v2026-05-14 sans évaluations · v2.0.0 · v2.12.2 · v2026-07-02 · v2026-08-02 avec 41 évals). `legacy-v1-pre-rooms.json` est écrit à la main au tout premier modèle (`cls.configuration` + `cls.seating` + `ipads*`, deux classes sur la même salle « B12 » → une seule salle au catalogue). ⚠️ **Ne pas régénérer une fixture existante** : elle fige un état historique, c'est sa valeur ; **ajouter une fixture à chaque changement de modèle** (nouvelle section de `S`, nouveau champ migré). Première prise : `createSalle` ne posait pas `ilots` / `collectPatterns` — une salle créée pendant `postLoadHook` (migration pré-rooms) ne les recevait qu'au chargement suivant. ⚠️ Le script vit dans `scripts/`, pas dans `test/` : `node --test` exécute **tout** `.js` sous `test/`, un utilitaire y passerait pour un test en échec. Les résultats sortis du `vm` transitent en **JSON** : un tableau d'un autre realm échoue à `deepStrictEqual` sur son prototype.
  - **`test/fuzz.test.js` — fichiers corrompus.** 150 mutations reproductibles (graine fixe) d'une fixture réelle : clés supprimées, valeurs absurdes (`null`, `'x'`, `[]`, `NaN`…), types changés ; le chemin d'import doit **refuser ou aboutir**, jamais lever. La première passe (300 mutations) a trouvé trois plantages à mi-migration — `S.eleves` absent, une entrée d'élève `null`, `cls.rooms = 'x'` — corrigés par **`_sanitizeCoreSections`** (appelée en tête de `postLoadHook` : sections `classes`/`eleves`/`salles` recréées si non-objet, entrées non-objet supprimées avec `console.warn`, `rooms` invalide réinitialisé) et par `_isPlainObj` dans `activeRoomData`. ⚠️ Une exception dans `postLoadHook` interrompt le chargement et laisse l'app sur un état à moitié migré, sans message : tout accès à une section de `S` dans une migration doit supposer qu'elle peut manquer ou être du mauvais type.
  - **`test/sync.test.js` — deux postes de bout en bout.** Deux sandboxes (= deux `localStorage`, deux `_DEVICE_ID`) échangent le JSON comme le fichier Nextcloud, et on vérifie la classification `_versionRelation` à chaque étape : `equal` → `ahead` (B écrit) → `diverged` (A écrit sans recharger) → résolution « garder ma version » (fusion max + bump) → B voit `ahead`, plus un Ctrl+Z chez A qui ne doit pas faire reculer l'horloge (B reste `behind`). Plus : poste vierge → `ahead` d'office ; horloge corrompue (chaînes, négatifs) fusionnée sans erreur — un compteur négatif n'est pas fusionné (clé absente = 0).
  - **`test/purge-coverage.test.js` — tests « balayants », à distinguer des précédents.** Ceux de `run.test.js` sont *énumératifs* : ils listent les purges attendues, donc ils sont aveugles à tout NOUVEAU champ. Celui-ci prend le problème à l'envers — état **maximal** (toutes les structures indexées par sid / classId), suppression, puis parcours récursif de `JSON.stringify(S)` à la recherche du moindre reste. Chaque référence survivante doit être couverte par une exception **déclarée avec sa justification** (`SID_EXCEPTIONS` : `attendance`, `snapshots`, `seatingSnapshots` — mémoire historique volontaire ; `CLS_EXCEPTIONS` : `previousClasses` — journal de transfert). Le même principe garde la liste blanche de `_validateImport` alignée sur les sections réelles de `S`.

**Suite `memoire` (`test/memoire.test.js`, v2.180.1)** : la mémoire reste d'accord avec le code. Elle relève dans CLAUDE.md et dans chaque fichier de `docs/memoire/` les noms de code cités entre accents graves (identifiant d'au moins 5 caractères, qui commence par « _ », contient un « _ » ou une minuscule suivie d'une majuscule ; ni ce qui suit un point, un dièse, un tiret ou une barre, ni les sigles) et échoue si l'un d'eux n'existe plus dans le code (`plan de classe.html`, `sw.js`, `index.html`, `outils/`, `test/`) sans figurer dans la liste « noms disparus » du fichier — ou si un nom de cette liste existe de nouveau. Son méta-test vérifie qu'un nom inventé est vu, et qu'il ne l'est plus une fois rangé dans la liste.
- Née d'une question de l'utilisateur (« CLAUDE.md est à jour ? », 2026-12-11) : un invariant citait une fonction retirée le matin même, et le relevé complet a trouvé 107 noms cités absents du code — 74 retirés au fil des refontes (de la v2.1.0 à la v2.180.1), 33 qui n'y ont jamais été (exemples, mots descriptifs, clés composées, noms d'outils).
- Pour dater un retrait : parcourir l'histoire du fichier du plus récent au plus ancien et noter le premier commit où le nom apparaît — le retrait est le commit suivant. Un seul passage pour tous les noms (`git cat-file --batch`, 610 versions lues en deux minutes) plutôt qu'un `git log -S` par nom.
- ⚠️ La suite ne voit que les noms entre accents graves et ne juge pas le SENS d'une note : une consigne peut citer des noms qui existent et décrire un comportement qui a changé. Elle remplace le contrôle des noms, pas la relecture.
## Audits rejoués le 2026-09-05 — scores de référence

- **Performance à volume de fin d'année** (13 classes · 323 élèves · 160 évals · 858 appels · 1,08 Mo) : `JSON.stringify(S)` 6 ms · `pushUndo` 7 · `save` 13 · changement d'onglet ≤ 64 ms (Bilan des compétences le plus lourd) · glisser-déposer 27 · undo 30 · ouverture du tableur 82 · frappe dans une cellule 8. Rien au-dessus de 100 ms — aucune action nécessaire. À rejouer si une opération dépasse ~150 ms.
- **Saturation du stockage** : `localStorage.setItem` forcé à lever `QuotaExceededError` → `save()` ne lève pas, la bannière rouge `#save-error-banner` apparaît, les données précédentes restent lisibles, et la bannière disparaît au premier `save()` réussi.
- **Impression** : 7 chemins audités en contraste (Prof, Élève, Plan vide, Liste élèves, Bilan des classes, Plans QCMCam, Marqueurs ArUco) → **0 écart** < 4,5:1. Non couverts par l'automate : `printSuiviPret`, `doPrintEmptyConfigSalle` (impriment via un état de modale), `printAllClasses`, `_renduPrint`.
- **Clavier des modales** : 90/90 focalisées à l'ouverture, 90/90 fermées à Échap, 90/90 avec `role=dialog` + `aria-modal`.
- **Responsive** et **rétrocompatibilité** : cf. sections dédiées ; **fuzz** et **sync** : cf. tests.

💡 **Tester ce qui passe par `focusin` : vérifier `document.hasFocus()`.** Une page sans le focus système (panneau d'aperçu, ou après un rechargement) change bien `activeElement` à `.focus()`, mais **n'émet ni `focus` ni `focusin`**. Le gestionnaire ne joue donc pas et c'est le défilement natif du navigateur qu'on mesure (vécu le 2026-11-04 sur `_evalTableurEnsureInputVisible`). Donner le focus par un vrai clic, puis compter les `focusin`.

## Mesurer une animation, tester le fichier du collègue (vécu le 2026-11-06, rouleau de l’horloge des réunions)

- **Panneau d’aperçu masqué : aucune mesure d’images ne vaut.** `tabs_context` dit « pane hidden » ; `visibilityState` reste pourtant `visible`, rAF tourne à 11–15 images/s, et les animations CSS restent à `currentTime = 0`. `show_pane` ne peut rien si la session n’est ouverte dans aucune fenêtre : le dire, au lieu de publier un chiffre.
- **Ce qui reste fiable sans affichage** : le temps JS, en boucle avec style et mise en page forcés à chaque tour (`void el.offsetHeight`, `getComputedStyle`), comparé à un témoin — c’est un plafond ; la géométrie (`getBoundingClientRect` du voisinage, relevée sur plusieurs changements) ; les propriétés animées (`document.getAnimations()`, puis `effect.getKeyframes()`).
- **Pour VOIR un mouvement** : `a.pause(); a.currentTime = 40`, arrêter le minuteur qui réécrit (`clearTimeout(_reuClockTimer)`), puis capturer. ⚠️ Une capture peut montrer l’image d’avant : en reprendre une. Reprendre ensuite par `a.finish()`, `delete el.dataset.txt`, `_reuClockTick()`.
- **Fichier du collègue** : l’assembler avec un script dans le dossier temporaire de la session, à partir des blocs `rdv-standalone-css` et `rdv-standalone-js` et avec le même assemblage que `_rexHTML`, sur des données fictives. ⚠️ Le panneau n’exécute pas un fichier situé hors du projet ouvert en `file://` (instantané statique) : le servir en http par une seconde configuration de `.claude/launch.json` (`--directory` vers ce dossier, port 8767), retirée à la fin, sans rien poser dans le dépôt. Son code vit dans une IIFE : depuis la console, passer par les `[data-a="…"]` plutôt que par ses fonctions. Nettoyer `localStorage` à la fin. **L’ouverture en `file://` reste donc à vérifier à la main.** (2026-11-12) L’ouvrir depuis la page par une adresse `blob:` (`location.assign`) est refusé par l’aperçu ; l’export d’une réunion est vierge (`slots: {}`) : fabriquer les rendez-vous dans le script d’assemblage. ⚠️ Une taille émulée plus grande que le panneau décale les clics par rapport à l’image (clic tombé deux rangs plus bas) : repasser à la taille du panneau (`preset: desktop`) avant de cliquer aux coordonnées.

## Passe du 2026-11-22 (cf. `docs/audit-complet-2026-11-22.md`, corrigée en 2.168.0)

Audit de non-régression des ~50 commits faits depuis la v2.146.2 : outil d'audit dans les deux thèmes, parcours d'usage, puis **relecture du diff de chaque commit, par partie**. L'outil seul rendait 0 partout — tout ce qui a été trouvé l'a été **hors de son périmètre** :

- **Une fenêtre forcée ouverte est VIDE** : `appAlert` n'était mesurée que sans message. Ouvreurs `alertErr` / `alertWarn` / `alertInfo` ajoutés.
- **Un tableur sans curseur n'a pas de croix de saisie** : trois défauts dans cet état. L'outil pose désormais le curseur (4 types × pastilles / cases pleines × sobriété) et vérifie que la croix existe.
- ⚠️ **Faux positif connu** : le bouton 🔒 du mode confidentiel tire son rouge d'une ombre ANIMÉE, coupée par `noTransitions()` ; il est excepté dans `__aud`.
- **Ce qu'aucun outil d'écran ne voit** : le fichier du collègue (un commentaire `//` au milieu d'une ligne), la fusion de versions, le favori MBN, les pré-marquages d'absents. Seule la relecture du code les a trouvés ; les tests `audit 2026-11-22 :` les verrouillent.
- 💡 Panneau d'aperçu masqué : les transitions CSS restent figées à leur début — `getComputedStyle` renvoie alors la couleur d'AVANT (bouton 🔒 lu « encre » au lieu de blanc). Mesurer transitions neutralisées.

**Audit du 2026-12-03 (v2.175.0)** : tout à zéro dans les deux thèmes (12 onglets, 89 fenêtres fixes, 132 ouvertes par leur ouvreur, 23 impressions) après deux corrections. ⚠️ **Piège de mesure : une transition CSS n'avance pas quand le panneau d'aperçu est masqué.** Le bouton 🎨 du tableur (`btn-g` ↔ `btn-p`, transition de 0,14 s) était mesuré en cours de route à 1,9:1, même avec une attente de 250 ms ; l'outil termine maintenant les animations (`document.getAnimations().forEach(a => a.finish())`) après la bascule de sobriété. Et un redimensionnement du panneau pendant la batterie a fait remonter « ResizeObserver loop completed with undelivered notifications » dans le journal d'erreurs — avertissement bénin du navigateur, désormais ignoré par l'app (`_BENIGN_ERROR_RE`, v2.175.1), qui affichait sinon « Une erreur est survenue ».

## Prouver qu'une réécriture ne change rien (v2.180.0, grande passe d'optimisation du 2026-12-11)

Réécrire du code qui marche n'a de valeur que si l'on peut **prouver** que rien n'a bougé. Trois juges, du moins cher au plus cher — et **l'ancienne version sert d'arbitre**, pas le jugement de celui qui réécrit.

1. **`npm test`** — la logique pure.
2. **Différentiel dans Node, ancienne version contre nouvelle** — les deux fichiers sont chargés côte à côte par `test/harness.js` (`loadApp(chemin)`), sur la démo et sur des variantes **mutées au hasard, graine fixe** :
   - `outils/diff-calculs.js` : chaque fonction de calcul (notes, moyennes, niveaux, agrégations, infobulles) appelée pour chaque (évaluation, élève, compétence, période) ; 842 000 valeurs comparées, `NaN`, `undefined` et exceptions compris ;
   - `outils/diff-operations.js` : des **opérations** (redimensionner une salle, annuler / rétablir, absents pré-remplis, groupes automatiques, export, rappels) jouées des deux côtés, puis `JSON.stringify(S)` comparé. Option `--hors-correctif` : retire des deux côtés ce qu'un correctif VOULU change, pour prouver que rien d'autre ne bouge.
3. **`outils/empreinte-rendu.js`** — un Chrome sans fenêtre joue toute la batterie d'`audit-ui.js` sur la démo (horloge figée, hasard à graine, réseau coupé) et prend l'empreinte du document à chacun des **413 états** (onglets, sous-états, fenêtres, impressions), par région, dans les deux thèmes ; `--comparer` contre l'empreinte de l'ancienne version. Mode d'emploi en tête du fichier. Options nées à l'usage :
   - `--renommer ancien=nouveau,…` : deux fonctions jumelles devenues une seule, dont le nom figure dans un `onchange="…"` généré — à passer aux DEUX mesures ; la liste dit exactement ce qu'on a accepté ;
   - une différence d'**espaces entre balises** (gabarit déplacé dans une fonction commune, donc ré-indenté) est signalée à part, « 🟡 ESPACES », et ne fait pas échouer ;
   - `<sortie>.vues.json` : classes et identifiants **vus** dans le document, tous états confondus — seconde preuve pour le CSS mort.

⚠️ **Ce que l'empreinte ne voit pas** : les gestionnaires d'événements (changer une date dans un menu, glisser), une impression avec un filtre de groupe actif, les états que la démo n'atteint pas, les styles calculés. D'où les différentiels d'opérations, et une relecture indépendante du différentiel de code.

⚠️ **Deux exécutions de la même version doivent donner la même empreinte** — sinon l'outil ne prouve rien. À revérifier après toute retouche de l'outil (référence refaite, puis comparaison de la version à elle-même).

### Passes mécaniques — ce qu'elles trouvent, et leurs faux positifs

| Passe | Trouvé le 2026-12-11 | Piège rencontré |
|---|---|---|
| Fonctions que rien n'appelle (graphe d'appels depuis le HTML, les `onclick` générés et le premier niveau du script) | 92 fonctions, 894 lignes | un nom cité seulement par un test n'est pas « vivant » pour autant ; `loadLastFile` gardée exprès |
| Fonctions jumelles (lignes significatives communes ≥ 40 %) | 34 couples, 484 lignes | deux jumelles ont souvent **divergé à dessein** sur un détail (titre « Plan Professeur » contre « Plan — Professeur ») : comparer l'ancien texte ligne à ligne avant de fusionner |
| `typeof f === 'function'` devant une fonction déclarée au premier niveau | 99 gardes | toujours vraies (déclaration hissée) ; ne pas toucher celles qui visent une **variable** (`_reu`, minuteries) |
| Variables jamais relues | 14 locales, 4 de premier niveau | `...x` (décomposition) et `[...x.querySelectorAll]` sont des LECTURES : une recherche du nom « non précédé d'un point » les rate |
| CSS mort (classe ou identifiant cité nulle part hors de la feuille, construction dynamique `'pre-' + x` comprise) | 82 règles, 150 lignes | ce qui est dans `:not(.x)` n'est pas exigé par le sélecteur — ne retirer que le sélecteur qui EXIGE la classe morte ; un `#eaf4fb` dans `[style*="…"]` n'est pas un identifiant ; retirer une règle laisse parfois un `@media` vide et un commentaire orphelin |

💡 Le dernier `<script` du fichier n'est pas forcément le script principal : la chaîne `<script` apparaît dans des gabarits. Prendre le dernier bloc `<script>…</script>` **sans attribut `src`**, comme le harnais de test.

💡 Une structure tenue en **deux exemplaires** a les mêmes trous dans les deux : la liste de ce qui est indexé par place existait dans `_shiftSalleColumns` et dans `_truncateSalleRows`, et quatre structures manquaient aux deux (cf. `docs/memoire/plan-salles.md`). Fusionner d'abord, corriger ensuite — une seule fois.

### Relecture par sous-agents (même passe)

Les sous-agents ont servi à deux choses, jamais à écrire dans le fichier (mono-fichier : deux rédacteurs se marcheraient dessus) : une **relecture indépendante du différentiel** de code, à la recherche de régressions que les outils ne voient pas, par le modèle le plus fort ; une **lecture des 49 fonctions de plus de 100 lignes** par un modèle plus léger, qui rend des candidats (branche morte, bloc recopié, calcul refait dans une boucle). Chaque candidat est ensuite vérifié à la main et prouvé par les trois juges ci-dessus.

Bilan de cette relecture : les deux relectures de régression n'ont **rien trouvé** (3,5 millions de valeurs de calcul rejouées avec d'autres mutations, 154 impressions avec filtre de groupe, AESH et tablettes, 648 listes de créneaux) ; les trois lectures de grosses fonctions ont rendu 44 candidats, dont une vingtaine appliqués — surtout des valeurs calculées deux à cinq fois dans un même rendu.

⚠️ **Deux fautes commises en appliquant ces candidats, attrapées par l'empreinte et PAS par `npm test`** (aucun test ne rend un tableur) :
- un remplacement de texte « tous les `_computeStudentEvalNote(ev, sid)` de la fonction deviennent `noteOf(sid)` » a aussi réécrit la **définition** de `noteOf`, qui s'appelait alors elle-même (« Maximum call stack size exceeded », 273 états différents). Après un remplacement en série, relire la ligne qui définit le remplaçant ;
- **`.map(f)` passe l'indice en second argument** : `sids.map(noteOf)` appelait `noteOf(sid, 0)`, `noteOf(sid, 1)`… — résultat juste, mais clé de mémoire différente, donc mémoire jamais relue. Écrire `sids.map(s => noteOf(s))`.

💡 **Ce que la mesure de vitesse a dit** (Chrome sans fenêtre, médiane de 9 à 25 rendus, démo puis démo avec quatre fois plus d'évaluations) : rien n'était lent — tout rendu sous 30 ms, enregistrement 2 ms. Mémoriser les calculs n'a presque rien changé aux tableurs (20 ms avant, 20 ms après) : leur temps est celui du navigateur qui construit le tableau, pas celui des calculs. Le gain réel est sur les écrans qui croisent élèves × évaluations : bilan des notes −8 % (−18 % en fin d'année chargée), ouverture de la fiche d'un élève divisée par deux en fin d'année. Avant d'optimiser un rendu, mesurer où part le temps.

### Ce que les trois juges n'ont PAS vu (même jour, en reparlant des points laissés en l'état)

Le correctif du redimensionnement (ordres de ramassage qui suivent la salle) avait **déplacé** un défaut au lieu de le supprimer : les plans figés des devoirs passés, eux, ne suivaient pas, et l'ordre de ramassage d'un devoir passé — juste jusque-là parce que les deux restaient sur place ensemble — tombait à 0 élève sur 30 au bon rang. Trouvé avant publication, en mesurant à la main, pas par les outils : aucun des 413 états ne redimensionne une salle avant d'ouvrir un devoir passé, et `diff-operations` compare les **données** laissées, pas ce qu'on **lit** dedans ensuite. Deux règles en sortent :
- un changement VOULU de comportement se vérifie par une mesure de ce que l'utilisateur lit après coup (ici l'ordre des élèves), en plus de la comparaison des données ;
- `outils/diff-operations.js` neutralise maintenant `S.appVersion` (sinon tout diffère d'une version à l'autre) et son option `--hors-correctif` retire aussi les plans figés. Référence de la passe : 15 opérations identiques hors correctif, 8 opérations de redimensionnement différentes sinon — et rien d'autre.

Pour isoler un correctif d'un changement de numéro de version, comparer l'empreinte au **dernier commit prouvé** (`git show HEAD:"plan de classe.html" > /tmp/head.html`, puis `--html`) plutôt qu'à la vieille référence : les trois correctifs du 2026-12-11 touchent 63 états (tableurs B et C, 📊 Résultats du devoir de type C), les mêmes dans les deux thèmes, données finales identiques.

## Audit du 2026-12-23 : l'application actionnée par un pilote (v2.185.0)
Demande : trouver ce qui casse dans une fonction **jamais encore utilisée**. Les audits précédents lisaient le code ou mesuraient l'affichage ; celui-ci a surtout **fait les gestes** (vrais clics, vraies touches, vrai F5) dans un Chrome sans fenêtre, sur la démo, domaine par domaine, un sous-agent chacun.
- **Règle suivie : aucun défaut n'est corrigé sans avoir été reproduit**, et chaque reproduction est rejouée sur la version corrigée. Plusieurs signalements étaient des erreurs du script de reproduction, pas de l'application.
- **Ce qui a le mieux payé** : (1) enchaîner deux fonctions qui s'ignorent (importer pendant que la synchronisation tourne ; Ctrl+Z avec une fenêtre ouverte ; deux onglets) ; (2) comparer deux écrans qui disent la même chose (bilan et classeur, fiche et vue d'ensemble) ; (3) les formes de saisie ordinaires qu'un test écrit par l'auteur oublie (« 1;5 », ligne vide au milieu d'un collage, accents décomposés).
- **Ce qui a peu rendu** : l'automate qui clique tout. Beaucoup de signaux, presque tous sans conséquence (une liste vide créée à l'ouverture d'une fenêtre).
- Tests : `test/audit-2026-12-23.test.js`.

<!-- noms-disparus:début -->
## Noms cités dans ce fichier qui n'existent plus dans le code

Ce fichier garde le texte d'origine de ses notes : des noms qu'il cite ont été retirés depuis. Relevé du 2026-12-11 (v2.180.1), fait dans l'histoire du dépôt — pour chaque nom, la première version qui ne le contient plus. Le test `test/memoire.test.js` échoue si un nom cité dans ce fichier n'existe plus dans le code sans figurer ici, ou si un nom listé ici existe (de nouveau) dans le code. **Avant de s'appuyer sur un nom lu dans une note, le chercher dans `plan de classe.html`.**

- Retiré en v2.79.0 (2026-10-06) — passe contraste, accessibilité et code mort — dont l'ancienne fiche de saisie des évaluations, remplacée par le tableur : `colorMap`.
- Jamais dans le code sous ce nom (exemple, mot descriptif, clé composée, nom d'outil ou du navigateur) : `javascript_tool`, `show_pane`, `tabs_context`, `visibilityState`.
<!-- noms-disparus:fin -->
