# Remarques du bulletin par une IA (Claude) — v2.181.0

> Demande de l'utilisateur (décembre 2026) : comme dans Suivi PP, faire rédiger les remarques du bulletin par Claude, à partir de données anonymes. Toutes les remarques d'une classe d'un coup, puis chacune retravaillée à part. Ergonomie propre à cette app ; de Suivi PP viennent l'anonymisation et l'envoi (code copié, à tenir à jour séparément).

## Le parcours
1. **Bilan des notes**, réglage « Infos et évolution : Masquées | Affichées » (`planClasse_bilanIA`, masqué par défaut) : colonnes **Évolution** (écart avec la période précédente + case « en parler », absente à la première période) et **Infos** (résumé, clic = fenêtre `mriainfo`). Jamais imprimées (`_printSanitizeClone` retire `.ria-col` et corrige le `colspan` du bandeau par `data-ria-span`). Une classe sans devoir sur la période a la colonne Infos seule.
2. **`mriainfo`** : mots à cliquer (points positifs, à améliorer, conseils — listes réglables, « + autre mot » ajoute à la liste ET coche), texte libre, évolution ; Entrée = élève suivant.
3. **`mria`, l'atelier** (bouton 🤖 Remarques… du Bilan, ou « 🤖 Avec Claude… » de la fiche pour un seul élève) : une ligne par élève, à gauche ce que l'app sait, à droite la remarque. « Rédiger les N remarques » pour la classe ; sous chacune, Plus encourageant / Plus sévère / Plus court / Reformuler / Ta consigne…, et ‹ › pour les versions.
4. **`mriaenv`, la relecture** avant l'envoi d'une classe : texte exact, corrigeable ; noms connus restants (bloquant), mots à majuscule, mots de santé ; case « J'ai relu » obligatoire. Une retouche d'un seul élève part directement si rien n'est à vérifier, sinon elle passe par cette fenêtre.
5. **Rien n'est écrit dans le bulletin sans le ✓** (`_riaEnregistrer`), une seule entrée d'annulation pour toute la classe. Sans clé d'API : copier le texte, coller la réponse (`mriacol`).

## Remarque de la classe entière (v2.182.0)
Demande de l'utilisateur, qui la croyait déjà rédigée par l'IA. **Première ligne de l'atelier**, rédigée avec les élèves ou seule, et bouton « 🤖 Avec Claude… » sur la remarque générale en bas des deux bilans (absent en période « Toutes »).
- **Une ligne comme les autres** : identifiant réservé `RIA_CLASSE` (`_classe`), repère `RIA_JETON_CLASSE` (« [Classe entière] »), numéro 0. Versions, retouches, relecture, ✓ et annulation passent par le même code. `_riaCibles()` = la classe + ses élèves (à rédiger, à enregistrer) ; `_riaSids()` = les élèves seulement. Avant de lire `S.eleves[sid]`, penser à `_riaExiste` / `_riaFaitsDe` / `_riaQui`.
- Écrite dans `S.bulletinClassRemarques` (la même case que la saisie à la main) ; les infos sur la classe sont dans `S.bulletinIA[classe][discipline]._classe[période]`.
- **Ce qui part** (`_riaLignesClasse`, d'après `_riaFaitsClasse`) : effectif, niveau et moyenne de la classe, évolution, **nombres** d'élèves par niveau, d'oublis et de mots cochés, infos sur la classe. ⚠️ Un mot ou un oubli qui ne concerne **qu'un seul élève n'est pas envoyé** : il le désignerait.
- **Tendances tirées des remarques des élèves (v2.183.0, demande de l'utilisateur** : « en voyant l'ensemble des remarques, on peut dégager une tendance […] ou des comportements de groupe »**)** : rédigée avec les élèves, la remarque de classe est écrite en dernier, d'après celles de la réponse ; les remarques des élèves **absents de l'envoi** sont jointes (`_riaRemarquesEleves` : proposition affichée, sinon bulletin). ⚠️ Elles partent **sans numéro** (`[un élève]` à la place de tout nom d'élève), **par ordre alphabétique du texte** (rien ne les relie à la liste), masquées avec une table jetable, et jamais à moins de trois. Case « Remarques des élèves » à la relecture. Une retouche ne les joint pas ; « 🤖 Refaire » (ligne de la classe) refait une version d'après elles. Dès qu'elles sont jointes, la relecture s'ouvre toujours, même si rien n'est suspect.
- Évolution de la classe : seuil à part (`seuilCls`, 1 point ; « nette » au double), car une moyenne de classe bouge moins. Longueur à part (`cibleCls` 350, `phrasesCls` « 3 à 5 »). Mots à part (`cpos`, `cneg`), sans conseils.
- Consignes : partie **« Remarque de classe »** (titre cité par `_riaTechnique`). `_riaConsignesPour(texte, retouche)` est la seule source des consignes envoyées **et** montrées à la relecture : elle n'ajoute que les règles utiles à ce que contient l'envoi.
- Alerte « nomme … » si un prénom de la classe apparaît dans la remarque.

## Nuances des mots (v2.182.0)
Demande de l'utilisateur (« quelques bavardages », bavard, extrêmement bavard). Clics successifs sur un mot positif ou à améliorer : normal ●●○ → très marqué ●●● → léger ●○○ → décoché. Normal d'abord : c'est le cas courant, il reste à un clic. Listes `fort` et `leger` de l'info, nettoyées par `_riaInfoEcrire` ; texte par `_riaMotsDits` (« bavard (très marqué) » pour Claude, « bavard (très) » à l'écran). Pas de nuance sur un conseil.

## Données et réglages
- `S.bulletinIA[classe][discipline][élève][période] = { pos, neg, cons, fort, leger, txt, prog }` — `prog` n'existe que si l'enseignant a cliqué ; sinon c'est le seuil qui décide (`_riaParler`). Écriture par `_riaInfoEcrire` seulement (entrée vide retirée), **après** `pushUndo()` ou `_evalArmUndo()`.
- `S.evalPrefs.remIA` : **seulement ce qui s'écarte** des défauts de `_riaDef()`, fusionné par `_riaPrefs()`. Synchronisé avec le reste. Consignes vides = modèle `_riaModele()`, dont la copie est `docs/consignes-remarques-modele.md` (un test compare les deux).
- **Dans ce navigateur seulement**, jamais dans `S` : `planClasse_riaCle` (clé), `planClasse_riaApi` (modèle, espace), `planClasse_riaJournal` (coûts), `planClasse_riaLots` (propositions en attente, 7 jours, effacées à une remise à zéro par `_riaOublier`), `planClasse_riaEnvoi` (données cochées).
- **Coût affiché au retour de CHAQUE demande** (classe entière ou retouche), avec le total du mois : dans la barre de l'atelier, dans le toast si l'atelier a été fermé entre-temps, et aussi après un arrêt ou une erreur en route (« au moins » : la réponse interrompue n'annonce pas tous ses jetons). Rien si rien n'a été facturé (clé refusée). Calculé par `_riaCout` depuis les jetons annoncés par l'API et `RIA_MODELES` ; avant l'envoi, `_riaEstime`.
- **Consignes gardées par l'API (v2.184.0, demande de l'utilisateur : économiser des tokens d'une retouche à l'autre)** : les consignes de l'utilisateur partent à part, en `system` (`_riaRequete`), avec `cache_control` quand la demande porte sur **une seule** remarque (élève ou classe, rédaction ou retouche). L'API les garde 5 minutes, renouvelées à chaque usage : écriture 1,25 × le prix d'entrée, relecture 0,05 × (Opus, Sonnet) ou 0,1 × (Haiku) — champ `relu` de `RIA_MODELES`. ⚠️ **Rien de variable dans ce bloc** (un caractère changé = tout refacturé) : les règles de l'app, qui dépendent de la demande, sont dans le message (`forme`). En `system`, il survit au changement d'effort entre rédaction et retouche ; dans le message, non. Pas de vraie conversation : l'API n'a pas de mémoire, il faudrait renvoyer tous les échanges, données d'élèves comprises. Toute la classe d'un coup : pas de mise en mémoire (un seul envoi). `_riaGardees` ne sert qu'à l'estimation ; « Copier pour un assistant » garde tout en un seul texte.
- Fonction coupable dans ⚙ Réglages (`featureFlags.ia`, classe `ff-ia`).

## Règles de calcul
- Niveau : `_riaNiveau` lit la moyenne **affichée** (`_meanRound`), borne basse incluse, haute exclue.
- Évolution : `_riaEvo` ; mots selon le sens et la moyenne (10 ou plus / moins de 10). Seuil 2 points pour en parler, 4 pour « nette ».
- Oublis et travail non fait : dits à partir de 4 dans la période, comptés par `_rwVieEvents`.
- Dernier bulletin (`_riaFinale`) : les conseils cochés ne partent pas, et la première ligne renvoie à la partie « Dernier bulletin de l'année » des consignes ; sinon « En cours d'année ». **Ces deux titres, et « Remarque de classe », doivent rester dans les consignes.**
- Expressions interdites signalées dans les remarques : lues dans les consignes elles-mêmes, parties dont le titre dit « interdites » ou « à éviter », entre « », avant la flèche (`_riaInterdits`).

## Anonymisation — ce qui ne doit pas changer
- Repères `[Élève n]` tirés au hasard à chaque envoi (`_riaCodes`) : pas l'ordre alphabétique. La table des noms reste sur l'ordinateur ; `_riaRestaure` remet les prénoms et corrige l'élision (« de » / « d' », « que » / « qu' »).
- `_riaMasque` ne passe que sur les textes **écrits par l'enseignant** (mots, texte libre, remarques, consigne de retouche) : les libellés de l'app ne contiennent pas de nom, et un élève nommé « Moyen » ne doit pas les abîmer. Courriels et téléphones d'abord, puis les noms du plus long au plus court, puis « M. Untel ».
- Mots courants qui sont aussi des noms (`RIA_COURANTS` : constant, petit…) : masqués seulement avec une majuscule.
- **Ne partent jamais** : noms, classe précise, aménagements, notes de la fiche, date de naissance. La civilité part (« Accord : féminin »), le niveau de classe aussi.
- La CSP autorise `https://api.anthropic.com` et rien d'autre de nouveau.

## Envoi
`_riaRequete` : API Messages en flux, sortie structurée (`RIA_SCHEMA`), effort `medium` pour une classe et `low` pour une retouche, repli automatique (`fallbacks`) sauf Haiku. Ni `temperature` ni `thinking`. `_riaRecevoir` range chaque remarque complète dès qu'elle arrive. Tarifs en dur dans `RIA_MODELES`, relevés à `RIA_TARIFS_DATE` : à revoir quand un modèle change.

⚠️ Le module est placé **avant** `init()` : le Bilan s'affiche pendant `init()` et lit ces fonctions ; ses constantes doivent être posées avant.

Tests : `test/remarques-ia.test.js`. Pour essayer sans clé : remplacer `window.fetch` par un faux serveur dans la console, sur la démo.

## Anonymisation et comptes : corrections de l'audit du 2026-12-23 (v2.185.0)
- **Apostrophe courbe** : « N’Diaye » écrit avec l'apostrophe de Word ou de l'iPad partait en clair, sans alerte, quand la fiche porte « N'Diaye » ; même faute avec un « é » écrit en deux caractères (copie d'un PDF). `_riaPlie`, `_riaMasque`, `_riaVerifie` et `_riaMasquerMot` travaillent tous en NFC ; `_riaFormesNom` donne toutes les formes d'un nom (composés, tirets, particules).
- ⚠️ Reste non couvert : un prénom soudé écrit avec un tiret (« Annemarie » / « Anne-Marie »). La relecture avant l'envoi est le dernier filet.
- Passer de semestres en trimestres copie aussi les propositions non validées (`_riaLotsCopier`), et l'arrivée des réponses ne redessine pas la case en cours de frappe.
- Le compteur du bouton 🤖 et l'atelier comptent les mêmes élèves (`_riaCibles()`) ; toute erreur passe par `_riaErreur`.

<!-- noms-disparus:début -->
<!-- noms-disparus:fin -->
