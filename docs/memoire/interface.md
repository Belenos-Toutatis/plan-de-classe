# Interface générale

> Mémoire détaillée du projet, rangée depuis CLAUDE.md le 2026-10-29 (texte inchangé). Contenu : barre des onglets et groupes, bandeau du haut et bouton Fichier, sélecteur de classe, bandeau de contexte, Réglages (msettings) et leurs fenêtres, fonctions activées, démo et fenêtre de bienvenue, fenêtres fichier et système (réinitialiser, conflit, mise à jour), fenêtres d’outils (marqueurs, affecter automatiquement, exporter les notes, versions), lot H de l’audit n° 2.
>
> ⚠️ Texte d'origine : certains noms de fonctions ou de variables cités ici n'existent plus dans le code. Leur liste, avec la version du retrait, est tenue à jour en fin de fichier.

## Données de démo (1er lancement)
`createDemo()` (fin du fichier, juste avant `init()`) génère des données fictives au tout premier lancement, conditionné par `localStorage.planClasse_demoInstalled !== '1'` :
- **8 classes fictives** (6 réelles + 2 recomposées : « DNL Groupe 1 » et « 6e A — DF », qui démontrent `cls.virtual` et `cls.membership`) : 6e A (30, 2 salles), 6e B (28, 2 salles), 5e A (32, 2 salles), 5e B (29, 2 salles îlots), 4e A (30, 3 groupes G1/G2/G3), 3e A (25, sans groupes — démontre chips désactivés)
- **Évaluations** (`_seedDemoEvaluations`) — refondue le 2026-08-02, **matrice complète** : **41 évaluations**, soit les 4 types (A/B/C/D) dans **chacune** des 5 classes 6A/6B/5A/5B/4A et à **chacun** des 2 semestres, plus 2 évals sur la discipline bilingue de la 6A. **3A reste sans évaluation** (état vide des 3 onglets — choix explicite de l'utilisateur). Progression de physique-chimie plausible par niveau. Poids mesuré : **293 Ko**, moyennes par type 12,4–12,7/20 (homogènes : cf. avertissement ci-dessous).
  - ⚠️ **La source unique est la table `PLAN`** — une ligne par évaluation, consommée par 4 constructeurs (`_buildA/B/C/D`). Ajouter une éval à la démo = ajouter une ligne, jamais écrire un littéral de 40 lignes. La version d'avant faisait 688 lignes pour 15 évals ; celle-ci en fait 533 pour 41.
  - ⚠️ **La construction se fait en DEUX temps** : `_buildRows(S1)` → transfert de l'élève → `_buildRows(S2)`. L'ordre n'est pas cosmétique : tout construire d'un coup donnait à une élève partie en janvier des notes dans les évals de **S2** de son ancienne classe, et le bilan affichait quatre colonnes orphelines ⤴ correspondant à des devoirs qu'elle n'avait pas pu passer.
  - ⚠️ **Le centre de gravité du Type D est calé à part** (`_seedLevelsD`, base 2/3/4) : un barème niveau → points dont le 1er échelon vaut 0 tire les notes vers le bas, et une première version sortait les D à **8,8** de moyenne contre 12,7 pour les autres types — ce qui laissait croire que ce type note plus sévèrement, alors que seule la distribution semée différait.
  - **Intention documentaire** : chaque fonctionnalité doit être rencontrable sans avoir à la créer. Sont mis en scène — éval **multi-classes** (6A+6B, dates ET créneaux par classe, ce qui rend « 🆚 Comparer classes » utile) · **élève transférée** 5B→5A au 5 janvier (évals orphelines ⤴) · **arrivée** (12/01) et **départ** (16/03) en cours d'année · les 4 **motifs d'ajustement** (triche ×0,5, retard −2, copie non rendue =0 avec `voidComps`, bonus +1) · les 3 modes de **facultative** (`improveOnly`/`bonus`/`over10`) · une **diagnostique** (`countsForMean:false`) · **commentaires de cellule** en clé simple (A/C) ET en clé composite (B/D — cf. `_cellComKey`) · les 2 `weighting` du Type B et les 4 `meanRule` · 3 barèmes D différents et `bilanParExercice` sur la moitié · `noteMax` 10/20/40, `coef` 1/2/3 · dispenses (`excluded`), rattrapages (`dateIndiv`), A/NN, `studentRemarks`.
  - **Disciplines** : la discipline **principale du catalogue est RENOMMÉE** « Physique-chimie » plutôt que doublée — sinon « Discipline principale » restait orpheline à côté d'une discipline qui portait tout. La 6A a en plus « Physique-chimie bilingue » (2 évals, une par semestre, sur 5 élèves).
- **Bulletin et conseil de classe** : `bulletinRemarques` (8 élèves en S1, 6 en S2), `bulletinClassRemarques` et `bulletinWorkedItems` aux 2 semestres, sur les 5 classes ; **mentions de conseil** (félicitations / encouragements / avertissement) sur 5 élèves par classe et par période, jamais deux mentions incompatibles sur le même élève. La discipline bilingue a ses **propres** remarques de classe — c'est ce qui démontre que les bilans sont séparés par discipline.
- ⚠️ **Le contenu de la modale de bienvenue (`mwelcome`) décrit la démo** : toute refonte du seed doit s'y reporter, sinon l'app annonce des données qu'elle ne charge plus (elle promettait encore « 4 classes » et « SVT »).
- **4 salles** : Salle 102 (5×8 avec allée centrale), Salle 105 (4×9 avec allée centrale), Salle ÎlotA (8 îlots mixtes 2×2 + 2×3), Salle ÎlotB (9 îlots 2×2 en grille 3×3)
- **3 classes mobiles** customisées : CM1 et CM2 à 32 tablettes (2 lots chacune), Pack ENT 15 tablettes (1 lot)
- Tous les élèves placés dans leur(s) salle(s), n° de tablette CM1 affectés
- Quelques élèves PPRE / PPS / ULIS+, et compteurs d'oublis pré-remplis
- Une tablette indisponible dans CM2 (#7) pour démontrer la fonctionnalité
- **AESH** (`_seedDemoAesh`, v2.93.1) : « Mme Leroy » en 6A (les deux élèves PPS), « M. Garnier » + une AESH anonyme en 5B (PPS, puis PPS + PPRE). Placées dans la salle PRINCIPALE avec leurs élèves déplacés à côté, **« à placer »** dans la seconde salle (montre la liste des non placés). ⚠️ Appelée **après `_seedDemoEvaluations`** : celle-ci transfère une élève de 5B en 5A et pose des départs — les élèves sont choisis par dispositif parmi les membres présents toute l'année. Annoncées dans `mwelcome`.
- Listes de noms : `_DEMO_PRENOMS` (~80) × `_DEMO_NOMS` (~50) avec génération pseudo-aléatoire déterministe (seed différent par classe)

À la fin de `createDemo()` : `localStorage.setItem('planClasse_demoInstalled', '1')` → ne se réinstalle jamais. La fonction de reset (totale ou partielle) ne touche pas ce flag, donc l'utilisateur ne revoit pas la démo après reset volontaire.

## Modal de bienvenue (`mwelcome`)
Affiché 300ms après init() si `createDemo()` vient d'installer les données fictives (renvoie `true`). Explique :
- Le contenu de la démo
- Comment partir d'un fichier vierge (Classes → 🗑 Réinitialiser → 🔥 Tout effacer)
- L'état localStorage / sync auto

⚠️ **Refonte v2.133.0** (cf. *Fenêtres fichier et système*) : trois façons de commencer, la démo en pastilles ; « Commencer » ferme simplement, `mabout` n'est plus ouverte d'office (lien « Crédits, licence et vie privée » → `closeWelcomeAndOpenAbout()`).

## Barre des onglets — refonte v2.121.0 (maquette validée le 2026-10-08)
**Une seule ligne** (`#nav` en `nowrap`, défile en largeur s'il le faut), deux groupes Vie de classe / Évaluations, **onglet actif souligné** (plus d'onglet « intercalaire »). **Noms courts** : « ⚙️ Salles » (Config Salle), « 📜 Notes » (Bilan des notes), « 🎯 Compétences » (Bilan des compétences) — nom complet en infobulle ; Notes passe AVANT Compétences. Texte dans `.nb-txt` : **≤ 1280 px, icône seule sauf l'onglet actif**, intitulés de groupe masqués. **Pastille `#nb-plan-badge`** sur Plan : nombre de messages visibles de la classe affichée (`_navBadgeRender`, appelé par `_renderClassMsgBanner` et `_renderClassPicker`). Les clés d'onglet (`config`, `bilan`, `comp`) et la recherche des boutons par leur `onclick` (`switchTab`) sont inchangées. Audit : 0 écart en clair et en sombre.

## Onglets de navigation (à 2 niveaux)

La nav `#nav` est structurée en **deux groupes** séparés par un filet vertical (`.tab-group` + `.group-label`), pour anticiper le futur volet Évaluation :

### Groupe 1 — "Vie de classe" (6 onglets actifs)
1. **Classes** — gestion des classes (créer / supprimer / dupliquer)
2. **Élèves** — liste avec tri, sélection multi (clic & glisser), édition de position en ligne, historique des incidents, actions en lot
3. **Plan (Prof)** — placement drag & drop, sélecteur multi-salles + sélecteur de classe mobile à côté, zoom, filtres groupes
4. **Config Salle** — gestion globale du catalogue de salles
5. **Tablettes** — récap tablettes avec sélecteur de salle + bouton "Affecter automatiquement", génération PDF "Fiche de prêt"
6. **QCMCam** — plan visuel vue prof + export CSV multi-salles avec identifiant `classe-salle` (en-tête auto-reconnu par QCMcam 2) + import des résultats

### Groupe 2 — "Évaluations" (3 onglets actifs)
1. **📊 Devoirs** (`tab-notes`) — création/édition d'évaluations Type A (mini-notes /20), Type B (compétences par passations), Type C (sommative avec exercices). Saisie au tableur. ⚠️ La saisie « en fiche par élève » a été **retirée en 2.79.0** : sa modale `meval-saisie` avait disparu du HTML et son module (`_evalOpenSaisie` + 11 fonctions) n'était plus appelé par rien — 316 lignes injoignables, trouvées à l'audit du 2026-10-06. Multi-classes. Tableau d'évaluations avec stats.
2. **🎯 Bilan des compétences** (`tab-comp`, ex « Bilan par compétences ») — vue transverse classe : niveau moyen par élève sur chaque compétence évaluée. Sticky header + remarque classe et éléments travaillés synchronisés avec l'onglet Bilan des notes.
3. **📜 Bilan des notes** (`tab-bilan`, ex « Bilan des évaluations ») — agrégation période : moyenne /20 par élève, rang, remarque bulletin (par élève × période). Sticky thead/tfoot via `position:sticky` dans `.bilan-table-scroll` (max-height calc(100vh - 220px)), masquage individuel de colonnes (Moy/Rang/Rem) en multi-période via `_bilanHiddenCols` (Set mémoire seule), paste multi-lignes depuis tableur (`_onBilanRemarquePaste`). Bouton **🆚 Comparer classes** : ouvre la modale `mbilan-crosstab` (tableau croisé classes × civilité — moy · σ · médiane — sur la période entière ou un sous-ensemble d'évals).

Le volet est **complet** : les 4 types de saisie **A/B/C/D** et les deux vues d'agrégation sont opérationnels (Type D : sommative par compétences, cf. section dédiée du bloc Évaluations). ⚠️ Les mentions « en construction » / « en cours de finalisation » ont été retirées le 2026-08-02 — elles traînaient dans **trois** endroits (infobulle du label de nav, section dédiée de la modale ⓘ, commentaire HTML de `mevalprefs`) et annonçaient encore « les fondations sont en place » à un utilisateur qui avait sous les yeux un module fini. **Un avertissement de chantier doit être retiré en même temps que le chantier** : laissé en place, il fait douter d'un travail achevé. La section de la modale ⓘ a été supprimée plutôt que réécrite — À propos porte la version, les crédits, la licence, le RGPD et les raccourcis, pas une présentation de fonctionnalité, et son bouton « ⚙ Paramètres évaluation » doublait celui de la toolbar Devoirs.


## Contraste texte sur fond coloré (suite de « Onglets de navigation »)

### Contraste texte sur fond coloré (`_contrastTextColor`)
Pour les cellules à fond inline (`background:#hex` ou `background:hsl(...)`), `_contrastTextColor` renvoie une couleur **littérale** (`#1a252f` ou `#fff`) et non `var(--ink-deep)` — ce dernier devient clair en thème sombre, donc texte clair sur pastel clair = invisible. À utiliser dès qu'on pose un fond coloré inline (cellules tableur, badges, chips, bilan note /20, rang).

Le design système supporte ce volet :
- Primitive `.gridtable` (préparée dans l'onglet Élèves, réutilisée dans le tableur d'éval)
- Variables `--maitrise-1..N` (palette de couleurs adaptée à `nbLevels`, mode auto disponible)
- Police mono `JetBrains Mono` pour chiffres tabulaires, codes de compétences, codes mini-notes

Onglets sortis de la navigation principale (accessibles via bouton) :
- **Vue Élève** — bouton **"🔄 Vue Élève"** dans Plan Prof (et inversement)
- **🗒 Tableau de la classe** (`tab-export-pos`, renommé depuis `tab-notes` libéré par Évaluation) — entrée du menu ⋯ Plus de l'onglet Élèves ; refondu en v2.134.0 (cf. section *Tableau des positions*). Le bouton **« ↩ Élèves »** ramène à Élèves. Au démarrage, si `localStorage.planClasse_tab === 'notes'` ou `'export-pos'`, on retombe sur `'eleves'`.

**Filtre de groupe persistant** : `groupFilter` (0=Tous, 1=G1, 2=G2) est sauvegardé dans `localStorage.planClasse_groupFilter` à chaque appel de `setGroupFilter()`. Restauré dans `init()` avant le 1er render, et le chip correspondant est activé. Évite de devoir re-cliquer sur G1/G2 après un F5 en plein cours.

**Désactivation visuelle des chips G1/G2** (`_updateGroupChipsState()`) : si la classe courante n'a aucun élève dans le groupe G1 (resp. G2), le chip correspondant reçoit la classe `.disabled` (opacity .35 + cursor:not-allowed + tooltip explicatif). Empêche le piège « grille entièrement fantôme » qui survenait quand le filtre persisté G1 atterrissait sur une classe sans élève en G1 (toutes les cellules `.ghost`, click handlers non attachés, mode appel inopérant). Appelée au début de `renderTeacherGrid()` et `renderStudentView()`. Le clic sur un chip désactivé est ignoré dans `setGroupFilter()` (early return) et dans le raccourci clavier `1`/`2`.

## Lot H de l'audit n° 2 (v2.147.0)

- **Liste des Devoirs** : `_evalListFlagsHTML(ev, cls)` pose des pastilles `.evl-flag` après le titre — « diagnostique » (`countsForMean === false`), « ★ facultative » (mode en infobulle), « ⚖ N notes ajustées » (élèves de la classe affichée qui ont un `adjust`). Avant, ces trois états qui changent la moyenne ne se voyaient que dans le Bilan.
- **Renommer une salle** (`renameSelectedSalle`) : si des classes réelles l'utilisent et que QCMcam est activé, `_uiConfirm` montre les identifiants « classe-salle » qui vont changer et rappelle de réexporter avec « Remplacer » ; Annuler remet l'ancien nom dans le champ.
- **Aménagement exclusif** : `_setStudentStatusExclusive` **renvoie les clés retirées** ; `_toggleStuStatus` et `_ctxToggleStatus` l'annoncent (« PAP activé : Léo (PPRE retiré) », `_statusRemovedNote`, libellés `_STATUS_SHORT`).
- **Échelle des niveaux** : plus de « 1–4 » ni « /4 » écrits en dur dans un texte visible (aide du Bilan des compétences, colonne Moyenne, Sobriété, infobulle du type B, en-têtes XLSX/ODS) — `_nbLevels()`. Restent volontairement les « 4 » de MBN (4 niveaux côté MBN).
- **Nom de l'enseignant = `S.profile.nom`** (nouvelle section de `S`, un réglage : conservé en fin d'année, retiré par « Tout effacer », dans la liste blanche de `_validateImport` et `S_SECTION_LABELS`). Réglé dans ⚙ Réglages → Réglages rapides (`#set-prof-name`, `_setProfName`, annulable) ; repris par la fiche de prêt et par une nouvelle réunion parents-professeurs (après la réunion précédente). Remplace la clé locale `iprint-prof` : reprise UNE fois par `postLoadHook` puis supprimée. Le premier nom tapé dans la fiche de prêt remplit le profil s'il est vide, jamais ensuite (fiche pour un collègue).
- **« ＋ Nouvelle compétence »** dans le choix des compétences d'une question (`meval-pick-comp`) et d'une passation (`meval-pass-new`) : code (prérempli depuis la recherche), nom, domaine ; crée la compétence dans le référentiel (annulable) et la coche ; un code existant est simplement coché (`_compNewOpen` / `_compNewSave`, table `_COMP_NEW_CTX`). Les sélections sont filtrées sur `S.competences` à l'enregistrement : une compétence créée puis annulée par Ctrl+Z ne part pas dans la question.
- **Niveau d'une classe recomposée** réglable (cf. *Niveau d'une classe*).
- **Réglages de l'évaluation → Classes et dates** (`_evalEditRenderClasses`) : les classes cochées gardent leur ligne date + créneau ; **toutes les autres** sont proposées dessous (« ＋ Ajouter une classe »), en pastilles groupées par niveau — celui du devoir d'abord, les recomposées en dernier. Avant, seules les classes du même niveau étaient proposées en modification (alors que la création les propose toutes) : une recomposée, souvent « Autre », ne pouvait pas être ajoutée. La création trie désormais ses pastilles par `clsLevel` (elle lisait `cls.niveau`, absent quand le niveau est déduit du nom).

## Bandeau du haut — refonte v2.120.0 (maquette validée le 2026-10-08)
- Titre réduit à **📚** (nom complet en infobulle). À droite, des groupes `.hdr-g` séparés par un filet : **Séance** (⏲ Minuteur · 🎙 Son · 🔒 Confidentiel — mêmes `id` `btn-timer` / `btn-noise` / `btn-conf`, libellés dans `.hdr-txt`) · **liens** (`#hdr-user-links`, groupe masqué s'il est vide ; le bouton 🔗 de configuration est caché, réglage dans ⚙ Réglages → Liens) · **Fichier** · ⚙ ⓘ ◐.
- **Bouton « Fichier » `#hdr-file`** à la place de 💾 HH:MM, 🔄 Sync, ● Non exporté, « Dernier : … », 📂 Ouvrir et 💾 Données : pastille d'état `_hdrFileRender()` — **vert** « Enregistré HH:MM » / « Synchro active », **orange** « Non exporté » (synchro coupée et modifications), **rouge** « Écriture impossible » (indicateur contenant ⚠), **gris** « Synchro désactivée ». Menu `_hdrFileMenuRender()` : dossier et dernier fichier, interrupteur de synchronisation, Ouvrir, Exporter, Importer, Exporter les notes, Sauvegarde automatique, Réinitialiser.
- ⚠️ **Les anciens indicateurs restent dans le DOM, cachés** (`#hdr-legacy` : `autosync-ind`, `btn-autosync`, `dirty-indicator`, `last-file-info`, `btn-reload`, `btn-user-links`) : tout le code de sync continue de les mettre à jour, et **le bouton Fichier LIT leur état** (`_hdrFileState`). `_hdrFileRender` est appelé en fin de `updateAutoSyncUI`, `_showAutoSyncStatus` et `_updateDirtyIndicator` — tout nouvel état de sauvegarde passe par l'un d'eux.
- **Largeur réduite (≤ 1280 px)** : libellés du groupe Séance et intitulé « Séance » masqués, bouton Fichier en version courte (« 14:32 », « Non exp. », « Erreur »).
- Audit : 0 écart en clair et en sombre (bandeau et menu) ; pas de débordement à 375 px.

## Sélecteur de classe du bandeau — un bouton par niveau

Le `<select id="cls-sel">` est **caché** (gardé comme support de valeur : une vingtaine de sites font `cls-sel.value = …`). À sa place, `#cls-lvl` rendu par `_renderClassPicker()` (appelé par `refreshSelector`, `switchClass`, `toggleAppTheme` et l'IIFE de restauration du thème — les couleurs dépendent du thème) : un bouton par niveau existant (`_levelLabel`), plus un bouton 🧬 pour les classes recomposées, en dernier. **Survol = la liste des classes du niveau apparaît aussitôt** (grâce de 180 ms en sortie pour descendre vers la liste) ; au toucher (`hover: none`), un clic déplie. Fonds = `levelBgColor(order, rang)` avec le **même rang que dans `renderClasses`** (même ordre `sortedClasses`), donc la même nuance que la carte ; bordure gauche `levelAccentColor` ; encre `_contrastTextColor`. Le bouton du niveau courant porte aussi le nom de la classe courante.

## Bandeau de contexte des onglets (v2.70.0)

`<span class="tab-ctx" id="tabctx-<onglet>">` à côté du titre d'Élèves, Devoirs, Bilan des notes et Bilan des compétences : « **6e A** · Semestre 1 · 🎓 Physique-chimie » (classe seule pour Élèves). Rempli par `_renderTabCtx(key)`, appelé par des **enveloppes** posées sur `renderStudents` / `renderEvalNotes` / `renderBilanTab` / `renderCompetencesTab` **juste avant `init()`** (pour couvrir le premier rendu). La période est lue dans le sélecteur de l'onglet, la discipline par `_currentDiscipline` — affichée même quand son sélecteur est masqué, puisque remarques et éléments travaillés sont rangés par discipline. Tableur : titre en pleine largeur (la barre d'outils passe à la ligne, elle le tronquait à « Déma… ») et ligne `#meval-tableur-ctx` (« classe · période · date de la classe · discipline ») posée par `_evalTableurRenderCtx` à chaque rendu, donc à chaque changement de classe.

## Réglages (`msettings`) — refonte v2.103.0 (maquette validée le 2026-10-07)

Fenêtre élargie (860 px), qui tient presque sans défilement. Tout est rendu par **`_settingsRender()`** (`_settingsRefreshLabels` n'en est plus qu'un alias, appelé au retour d'une fenêtre fille par `_settingsOpenChild`).
- **🔍 Recherche** `#set-search` (focus à l'ouverture, vidée à chaque ouverture, Échap la vide) → `_settingsFilter` : sans accents ni casse, chaque mot doit figurer dans le texte ou les mots-clés `data-k` d'une tuile ou d'une ligne ; les groupes vides se masquent, « Aucun réglage ne correspond » sinon. **Toute nouvelle tuile ou ligne porte des mots-clés `data-k`** (synonymes : « nuit », « nb », « sync »…).
- **Réglages rapides** (`.set-q`) : Thème Clair | Sombre (`_settingsSetTheme`), Impression Couleurs | N&B (`_settingsSetPrint`), Nom sur le Plan Normal | Grand (`#set-plan-name`, inchangé), Synchronisation auto en interrupteur `.set-sw` (`toggleAutoSync`), **longueur maximale d'une remarque** (`#set-rem-max`). ⚠️ Cette longueur est **aussi** dans la fenêtre des mentions du conseil (`#mconseil-rem-max`, arbitrage « les deux ») : `_setRemMax` resynchronise les deux champs.
- **Fonctions activées** : 4 interrupteurs `#ff-sw-*` (ex-cases `#ff-chk-*`), descriptions en infobulle.
- **Tuiles par thème** (`_settingsTiles()` : Évaluations · Vie de classe · Outils et données), chacune avec son **état en une ligne** (nombre de tags, disciplines, seuil du sonomètre, stratégie de sauvegarde, version…) ; clic = la même fenêtre qu'avant via `_settingsOpenChild` (ou l'onglet). Les tuiles d'une fonction désactivée sont masquées.
- Audit : 0 écart en clair et en sombre (fenêtre et champ ajouté aux mentions) ; 363 px de large à 375, sans débordement.

### Fenêtres ouvertes depuis Réglages — trois gabarits (arbitrages du 2026-10-07)

**A** fenêtre longue à sommaire (Réglages des évaluations, À propos) · **B** fenêtre d'outil compacte (Minuteur, Sonomètre, Sauvegarde) · **C** fenêtre de liste. Ordre de réalisation C → B → A.

**Gabarit C — fait en v2.104.0** : Tags (`mtags`), Disciplines (`mdisciplines`), Compétences (`mcompmgr`), Conseil de classe (`mconseil-mentions`), Motifs de rappel (`mrempresets`), Liens (`mlinks`).
- En-tête `.lst-head` : titre + compteur `.lst-count` (+ recherche pour les Compétences, `#mcompmgr-search`, code ou nom, sans accents ; un sélecteur Par domaine | Par code remplace les deux boutons). Une phrase d'intro `.lst-intro`.
- Liste `.lst-box` > `.lst` (défile) + **ligne d'ajout `.lst-add` toujours en bas, même format** ; lignes `.lst-row` : poignée ⠿, aperçu (pastille colorée), champs modifiables sur place, **usage** `.lst-use` (Tags : élèves · places réservées ; Mentions : attributions ; Motifs : rappels en cours portant ce libellé ; Liens : domaine ; Disciplines : classes · évals ; Compétences : évals), 🗑 `.lst-del` (désactivé si la suppression serait refusée).
- **Réordonner par glisser ⠿** (`_makeSortable`) : Tags (`_tagMoveTo`, nouveau champ `t.ord` ; ⚠️ **toute liste de tags passe par `_tagsOrdered()`**, sept tris par abréviation remplacés — l'ordre choisi vaut sur le plan, les filtres, Config Salle…), Mentions (`_conseilMoveTo`, `m.ord` existant = ordre des colonnes), Motifs (`moveReminderPresetTo`), Liens (`moveUserLinkTo`). **Pas de glisser pour les Disciplines et les Compétences** : leur ordre est fixé ailleurs (liste des disciplines de chaque classe ; code des compétences dans tous les tableurs).
- ⚠️ `_makeSortable` ignore désormais un `pointerdown` sur `input, select, textarea, label, a` (en plus des boutons) : sans ça, un clic dans un champ d'une ligne déplaçable démarrait un glisser (`preventDefault`) et le champ ne prenait jamais le focus.
- Compétences au téléphone : la grille de la ligne passe en flex qui se replie (`@media (max-width:700px)`), le `<select>` du domaine sur sa propre ligne.
- Audit : 0 écart en clair et en sombre sur les six fenêtres ; aucun débordement à 375 px. Glisser vérifié au vrai pointeur (Tags), clic dans un champ d'une ligne déplaçable aussi.

**Gabarit B — fait en v2.105.0** : Minuteur (`mtimer`), Sonomètre (`mnoise`), Sauvegarde (`mbackup-settings`, titre « 💾 Sauvegarde »).
- Deux colonnes `.tool-grid` (une seule sous 700 px), titres de colonne `.tool-h`, lignes `.tool-q` (libellé à gauche, réglage à droite), détails rarement touchés dans des `<details class="tool-more">` (moments de l'annonce vocale, volumes, plancher de silence — son résumé affiche la valeur), note de pied `.tool-note`.
- Minuteur : Démarrer (11 durées, durée libre) | Options (annonce vocale, tiers-temps, sonnerie). Sonomètre : Mesure (niveau actuel, seuil, durée, temporisation, plancher) | Alerte sonore. Sauvegarde : **Synchronisation** (interrupteur `#mbk-sync` → `toggleAutoSync`, dossier `#mbk-dir`, 💾 Exporter) | Sauvegardes horodatées (cartes `.bk-card`, inchangées sur le fond).
- **Interrupteurs = vraies cases à cocher** stylées par `input.sw-chk` (`appearance:none` + `!important` contre la règle globale des inputs) : les `id` et les `onchange` d'origine sont gardés, le code qui pose `.checked` n'a pas bougé.
- Tous les `id` d'origine conservés (`timer-*`, `noise-*`, `mbk-options`). Audit : 0 écart en clair et en sombre, détails dépliés ; aucun débordement à 375 px ; interrupteur vérifié au vrai clic.

**Gabarit A — fait en v2.106.0** : Réglages des évaluations (`mevalprefs`) et À propos (`mabout`), élargies à 900 px.
- **`_sumInit(modalId, groups?)`** construit, à la première ouverture, un **sommaire à gauche** à partir des `.about-section` enfants directs de la `.mb`, et une **recherche** dans l'en-tête (`.lst-head`). Les sections restent les mêmes nœuds (déplacés dans `.sum-body`) : leurs `id` et le code qui les remplit ne changent pas. Une entrée du sommaire = un groupe de sections (`groups = [{ label, idx }]`) ; une seule affichée à la fois (`.sum-hide`) ; la recherche (sans accents ni casse) montre toutes les sections qui contiennent les mots. Entrée courante gardée pour la session (`_sumState`). Au téléphone, le sommaire passe en rangée de boutons au-dessus.
- Réglages des évaluations : 8 entrées — Niveaux de maîtrise (nombre + libellés) · Couleurs (niveaux + seuils de la note /20) · Points et barèmes (A–C + Type D) · Note → niveau · Période · Moyenne des compétences · Commentaires, ajustements · Défauts à la création. ⚠️ **Les indices `idx` suivent l'ordre des `.about-section` dans le HTML** : toute section ajoutée ou déplacée impose de les revoir (sinon une section n'apparaît dans aucune entrée).
- **Nombre de niveaux** en boutons 2 à 6 (`#evalprefs-nb-seg`, `_evalNbSet` / `_evalNbSegSync`) ; le `<select id="evalprefs-nbLevels">` est gardé caché, c'est lui que lisent `_evalPrefsRebuildLabels` et `_evalPrefsSave`. **Période** en sélecteur Semestres | Trimestres : mêmes radios `evalprefs-periodMode`, habillées par `.seg-radio` (CSS `:has(input:checked)`). Rien n'est enregistré avant « ✓ Enregistrer », comme avant.
- À propos : une entrée par section (Version, Crédits, Licence, Vie privée, Les mots, Raccourcis).
- Audit : 0 écart en clair et en sombre sur toutes les entrées des deux fenêtres ; 363 px de large à 375, sans débordement (`.sum-body` défile en largeur pour les tableaux larges). Sélecteur de période vérifié au vrai clic.

### Ce qu'ils contenaient avant la refonte (historique)


Sections : 🧩 Fonctionnalités · 📊 Évaluations · 🎓 Conseil de classe · 🎓 Disciplines · 🧩 Compétences · 🏷 Tags · 🔔 Rappels · 💾 Sauvegarde · 🔗 Liens · 🎨 Apparence · **🖨 Impression** (couleurs / N&B, réglage global — aussi dans 🖨 Imprimer du Plan, le libellé `.pc-tog-lbl` est rafraîchi partout par `updatePrintColorsUI`) · **🧭 Autres réglages, rangés là où ils servent** (liens : Salles et horaires → Config Salle, Classes mobiles → Tablettes, ⏲ Minuteur, 🎙 Sonomètre, 📷 Photos) · ℹ À propos. Les deux sections en gras datent de v2.68.2 (audit 2026-10-03, § 3.2) : la phrase d'en-tête promettait « tous les réglages en un seul endroit » alors qu'il en manquait une dizaine. `_settingsOpenChild` **enchaîne** l'action de fermeture propre à la modale fille (minuteur, sonomètre : couper le son d'essai) avec le retour aux Réglages, au lieu de la perdre.

## Activation des fonctions (Réglages → 🧩 Fonctionnalités)

Permet à l'enseignant de **n'activer que les fonctions dont il a besoin**. 5 interrupteurs (dont 🤝 Réunions parents depuis v2.135.0) (tout activé par défaut → aucun changement pour les fichiers existants), dans une section « 🧩 Fonctionnalités » en tête de la modale ⚙ Réglages (`msettings`) :
- **📱 Tablettes** · **📷 QCMCam** · **🙋 Appel** · **📊 Évaluations**

### Modèle
`S.featureFlags = { tablettes, qcmcam, appel, evaluation }` (booléens). **Synchronisé dans le fichier** (sauvegarde JSON, sync auto, undo/redo). Migration dans `postLoadHook()` : crée l'objet et force `true` pour toute clé absente.

### Mécanisme
`_applyFeatureFlags()` pose des classes sur `<body>` (`ff-no-tablettes` / `ff-no-qcmcam` / `ff-no-appel` / `ff-no-eval`) ; le CSS masque tout ce qui s'y rapporte. Helper `_featureEnabled(key)` (défaut = activé). Appelé : fin de `postLoadHook()`, `undoLast`/`redoLast`, début d'`init()` (avant restauration de l'onglet), et `_toggleFeature(key, on)` (depuis les cases à cocher).

`_toggleFeature` : `pushUndo()` → set flag → si on désactive l'onglet actif, repli sur Classes (via `FEATURE_TABS`) + quitte le mode appel le cas échéant → `save()` → `_applyFeatureFlags()` → refresh des libellés.

### Masquage « complet » (sélecteurs masqués par fonction)
- **Tablettes** : onglet nav `#nb-ipads`, sélecteur de classe mobile dans Plan Prof (`.ff-tablettes`), items « Affecter/Désaffecter » du menu Actions, pastilles `.cipad` dans les cellules, récap tablettes des impressions (`doPrint('t')`, `buildTeacherPageHTML` : conditionnés par `_featureEnabled('tablettes')`).
- **QCMCam** : onglet nav `#nb-qcmcam`. (La numérotation de position dans Élèves reste — c'est l'ordre des sièges.)
- **Appel** : boutons `#btn-appel-mode` + `#btn-appels-passes`, colonnes 🚫/⏰ (classe `.ff-appel`) dans Élèves, Vue d'ensemble, Export positions et liste imprimée (`printElevesList`), raccourci clavier `A` neutralisé.
- **Évaluations** : groupe nav `#nav-group-eval` (3 onglets), bouton 🎓 Disciplines (en-tête Classes), 📤 Exporter les notes (menu Données) — classe `.ff-eval`.

Au démarrage, un onglet persisté d'une fonction désactivée retombe sur Classes (garde-fou dans `init()`).

## Fenêtres fichier et système — refonte v2.133.0 (maquette validée le 2026-10-08)

- **🗑 Réinitialiser le fichier** (`mreset`) : ⚠️ **une seule fenêtre au lieu de trois** (`mresetyear` et `mresetnuke` supprimées). Choix à gauche (`_rstSet` : `'year'` | `'nuke'` | `'demo'`, état `_rst`), à droite ce qui part et ce qui reste en pastilles `.rst-p.gone` / `.kept` **avec les vrais nombres du fichier** (`_rstRender`), confirmation dans le pied : fin d'année = « Effacer sans exporter » / « 💾 Exporter puis effacer » (id `mresetyear-export` gardé) ; tout effacer = saisie `EFFACER TOUT` sur place (ids `mresetnuke-input` / `-btn` / `-status` gardés, couleurs du statut en tokens) ; démo = « 💾 Exporter d'abord » / « 🧪 Charger la démo » (plus de confirmation séparée). `openResetModal(mode)`, `resetEndOfYear()`, `resetEverything()`, `loadDemoOnDemand()` ouvrent la fenêtre sur le bon choix. L'effacement total est extrait dans **`_doResetEverything()`** (sans confirmation, annulable), partagé avec la bienvenue.
  - ⚠️ Défaut antérieur corrigé : « Tout effacer » annonçait effacer les mentions de conseil mais les **gardait** (`postLoadHook` ne recrée les défauts que s'ils manquent). `_doResetEverything` retire aussi `conseilMentions`, `conseilIncompat`, `classMsgPresets`, `featureFlags` et vide `memoProgress`.
- **🔀 Versions divergentes** (`mconflict`) : deux colonnes « Cet ordinateur » / « Autre appareil », chacune avec sa date et ses nombres (élèves, évaluations, **notes saisies**, remarques de bulletin, appels, classes), en vert ce qu'elle a de plus (`.cf-up`), et son bouton « Garder celle-ci » (mêmes `_conflictKeepMine` / `_conflictTakeOther`). `_versionSummary` compte désormais `saisies` (valeurs A/C, niveaux D, niveaux des passations B, hors vide et 0) et `remarques` (chaînes non vides sous `bulletinRemarques`, à n'importe quelle profondeur — l'ancien format sans discipline aussi).
- **🔄 Mise à jour** (`mupdate`) : version et date en tête, état en une ligne (`.upd-st.ok/.new/.err`), **ce qui a changé depuis ta version** = les commits du fichier de l'app postérieurs à `APP_BUILD_DATE` (au-delà de la tolérance) parmi les 15 derniers (`per_page=15`, même filtre `path=` qu'avant), titre tronqué à ~190 caractères, version tirée du suffixe « — vX.Y.Z » (`_updNewsItem`) ; à jour = les 3 derniers changements. Pied : « Plus tard », « Recharger maintenant » (en ligne) ou « Télécharger le ZIP » / « Utiliser en ligne » (local). Les couleurs écrites en dur ont disparu — mesurées avant la refonte : titres `#27ae60` / `#e67e22` / `#e74c3c` à **2,66 / 2,63 / 3,53:1 en thème clair**.
- **👋 Bienvenue** (`mwelcome`) : trois cartes (`_welcomeStart`) — **Explorer la démo** (ferme), **Importer mes élèves** (v2.177.2, demande de l'utilisateur : ouvre sous les cartes un choix `#wl-import-choice` — `_welcomeImportChoice`, `aria-expanded` — entre **👥 Une liste d'élèves** (`_welcomeStart('import')` : `_doResetEverything` puis `openImportStudents`) et **🪪 Les fiches élèves de MBN** (`_welcomeStart('fmbn')` : `_doResetEverything` puis `openFichesMbnImport`) ; la carte dépliée ne prend PAS la classe `.sel` : « Commencer » lance toujours la démo), **Partir de zéro** (`_doResetEverything`, onglet Classes) — Ctrl+Z ramène la démo ; démo en pastilles (détail en infobulle) ; sauvegarde en une ligne (menu **Fichier**). Les renvois périmés à « 💾 Données ▾ » et « 🔄 Sync OFF » (remplacés par le bouton Fichier en v2.120.0) et l'encadré jaune à couleurs en dur ont disparu.
- Audit : 0 écart en clair et en sombre sur 9 états (réinitialiser × 3, conflit, mise à jour × 3, bienvenue) ; 363 px à 375, sans débordement.

## Quatre fenêtres d'outils — refonte v2.128.0 (maquettes validées le 2026-10-08)

- **🎯 Marqueurs ArUco (`mqcmmarkers`)** : état `_am = {per, mode:'all'|'plan'|'list', picked, plans}` ; taille par page mémorisée (`planClasse_arucoPerPage`). Mode **Plan** = mini-plan de la salle (`_qcmNumbering(...).keyToNum`), un clic coche le marqueur à réimprimer (`_amTogglePick`) ; mode Liste garde le champ `#qcm-aruco-lost-nums`. `_amPrint` → `printSalleArucoMarkers(per, {customNums})` (inchangé, orientations toujours calculées sur la salle entière) ; plans des salles par `_amPrintPlans` → `printQcmPlans`. Liens QCMcam 2 en `var(--link-fg)` (1,71:1 en sombre sinon).
- **📱 Affecter automatiquement (`mip`)** : tous les `id` d'origine gardés (`ipm-pool` caché, `.ipm-mode-cb`, `.ipm-lot-cb`, `ipm-all-pools`, `ipm-all-rooms`, `#ipm-excl` devenu caché). Chariots en pastilles `#ipm-pools`. **Aperçu sur le plan de la salle active** (`_ipmPreview`, appelé par `_updateIpmModeInfo` / `_updateIpmLotInfo`) : même calcul que l'affectation (`_ceTargets` + rang positionnel en classe entière, `_groupTargets` en groupe) ; **clic sur une table = l'exclure / la réintégrer** (`_ipmToggleExcl`, écrit dans `#ipm-excl`), annonce le débordement.
- **📤 Exporter les notes (`mexport-notes`)** : classes en pastilles groupées par niveau (`_exnSel`, `_exnToggle`, `_exnToggleGroup`), format en `.seg-radio` (radios `exnotes-fmt` gardées), destination en deux boutons, **liste des feuilles et des fichiers qui seront créés** (`_NotesExport.fileName(cls, fmt)`, même nom que l'export réel).
- **📂 Versions et historique (`mfiles`)** : `listAndShowFiles` ne fait plus que lire le dossier ; rendu par `_vfRender` — filtres Toutes / Repères / Synchro / Sauvegardes / Conflits / Exports (`_vfCat` d'après `_fileKind`, filtres vides masqués, `_vfFilter` gardé pour la session), « 📌 Marquer la version actuelle » en tête, lignes `.vf-row` avec **Comparer** (ex-ℹ️, `_toggleVersionInfo`) et **Ouvrir** (`loadFromHandle`), écarts en `--ok-fg` / `--danger-fg` (étaient des littéraux), « 📁 Changer de dossier » en pied.
- Audit : 0 écart en clair et en sombre sur les quatre fenêtres ; 360–363 px à 375. Versions vérifiée sur une liste de fichiers fictifs (jamais le vrai dossier de données).

## Corrections de l'audit du 2026-11-22 (v2.168.0)

- **Raccourcis H et P** : coupés en Vue Élève et dans la fenêtre de projection (`curTab !== 'svue' && !_isReadOnlyWin()`) — « h » y ouvrait 📅 Appels passés à l'écran des élèves.
- **Infobulles `#gtip`** : un `title` VIDÉ par le code (`el.title = ''`) retire aussi `data-tip` — sinon l'ancienne infobulle restait (« Valeur invalide » sur une case corrigée du tableur). L'`aria-label` posé par la bulle suit un `title` qui change (🗖 / 🗗). Après une frappe, le déblocage se fait sur le CUMUL du déplacement de la souris (12 px), plus par événement.
- **Fenêtre d'alerte (`appAlert`)** : le message était en `#333` figé — 1,27:1 en thème sombre. `var(--ink-deep)`.
- Toasts de ↪ : « Rien à rétablir », « Action rétablie » (le mot « refaire » y traînait encore).

## Corrections de l'audit du 2026-12-23 (v2.185.0)
- Le menu s'appelle **Fichier** : les textes qui disaient encore « 💾 Données » le nomment ainsi.
- `_refreshScreen()` : redessine l'onglet affiché, le bandeau et les barres qui dépendent des données. Appelée après tout remplacement de `S` et après Ctrl+Z.
- « Tout effacer » retire aussi les vacances, la zone, la stratégie de sauvegarde et les contraintes acceptées ; Ctrl+Z rend tout.

<!-- noms-disparus:début -->
## Noms cités dans ce fichier qui n'existent plus dans le code

Ce fichier garde le texte d'origine de ses notes : des noms qu'il cite ont été retirés depuis. Relevé du 2026-12-11 (v2.180.1), fait dans l'histoire du dépôt — pour chaque nom, la première version qui ne le contient plus. Le test `test/memoire.test.js` échoue si un nom cité dans ce fichier n'existe plus dans le code sans figurer ici, ou si un nom listé ici existe (de nouveau) dans le code. **Avant de s'appuyer sur un nom lu dans une note, le chercher dans `plan de classe.html`.**

- Retiré en v2.79.0 (2026-10-06) — passe contraste, accessibilité et code mort — dont l'ancienne fiche de saisie des évaluations, remplacée par le tableur : `_evalOpenSaisie`.
- Retiré en v2.180.0 (2026-12-11) — code mort : 92 fonctions que plus rien n'appelait, restes de fenêtres refaites avant : `resetEndOfYear`.
<!-- noms-disparus:fin -->
