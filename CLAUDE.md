# Desiderata COA

Tableau commun de pose des congés des COA, du 1er mai 2027 au 30 avril 2028. Appli web statique installable (GitHub Pages, `main`, racine).
Travailler avec Raph : français, court, étape par étape, une vérification « ✅ » après chaque action, termes techniques expliqués.

## Décisions de Raph (28 déc. 2026)
- Appli séparée, COA seulement. Chacun son tour : personne ne pose tant que le rang précédent n'a pas posé.
- Règles reprises de Planning PCE : 26 CA par année civile, RC et repos non décomptés, tombée de nuit qui suit incluse, 3 COA le même jour = simple information.

## Fonctionnement
- `logic.js` : règles (ordre inversé aux priorités 2 et 4), décompte, lecture du tableau collé. Tests : `node --test logic.test.js`.
- `app.js`, `style.css`, `index.html` : interface. Couleur de l'en-tête = couleur papier de la priorité en cours.
- `team.js` : copie de celui du dépôt `horaires`, seul `PLAN_FILE` change (`desiderata.enc` dans le dépôt `donnees`). Même code d'équipe, même clé, même code responsable (`admin` de `planning.enc`, lu seulement).
- Chaque modification est rejouée sur la version la plus récente (`Regles.apply`) : si le tour a changé, elle est refusée. Le tour est contrôlé par l'appli ; « Je suis » repose sur la confiance, comme dans Planning PCE.
- Décompte estimé avec la trame de 14 semaines : `[L3]` après un nom = sa ligne la semaine du 7 déc. 2026. Sans ligne (mi-temps, remplaçants), pas de décompte.
- **Dépôt public : jamais de noms ni de vraies dates dans le code.** `dev/apercu.js` fabrique un aperçu hors dépôt.

## Mes congés, bac à sable, tactile (28 déc. 2026, demandés par Raph)
- Titre du formulaire : « Poser les congés » (plus « Poser pour X »), nom et priorité en dessous.
- Onglet « Mes congés » : vue mois et vue année, état des 5 priorités (posée, à poser, verrouillée avec le nombre de passages restants).
- Bac à sable : 3 essais A / B / C par personne, `dsd_sand`, sur le téléphone seulement, jamais envoyés. Comparaison des essais, propositions (`suggest` : repos du roulement ÷ CA, jours à 3 COA écartés, 26 CA respectés). « Poser » préremplit le formulaire quand c'est son tour.
- **Propositions** (`sugBox` / `fillSug`, demandé une 2e fois par Raph car trop cachées) : bloc dépliable dans le formulaire de pose (« Choisir » remplit les dates), dans Mes desiderata et dans le bac à sable (« Essayer »). Roulement obligatoire.
- Gestes de Planning PCE (`wire`) : toucher, appui long 300 ms puis glisser, geste vif pour changer de mois. Formulaire = une seule période, toujours d'accord avec les champs de dates.
- Hors priorités : Réglages du responsable, « Ajouter une personne hors priorités » (`add` / `remove`), sans changer les rangs ni le délai. Raph s'y ajoute pour tester (28 déc.).
- **Mode essai** (`st.test`) : copie du tableau en mémoire, aucune écriture (ni GitHub, ni téléphone, ni relais) ; effacé en quittant ou en rouvrant l'appli.

## Ajouts validés par Raph (28 déc. 2026)
- **Ordre inversé aux priorités 2 et 4**, comme le tableau papier (Raph avait demandé un ordre fixe, puis est revenu dessus le même jour). La priorité 2 commence quand tout le monde a passé la première.
- **Palette** : 16 couleurs, une seule personne par couleur choisie (`color`), couleur par défaut sinon (`colors`). Utilisée dans Équipe (barres par jour, noms à toucher pour isoler quelqu'un) et dans Tableau.
- **Équipe** : vue Année par défaut (barres de couleur, toucher un mois pour l'ouvrir) ou Mois. « Changer les couleurs » : le responsable pour tous, les autres pour eux.
- **Responsable sans être dans la liste** : « Voir les congés de » dans Mes congés (`st.look`, sans toucher à « Je suis »).
- **Titre « Bêta test »** dans Réglages (ex « Responsable », demandé par Raph) : même partie, même code responsable.
- **Partager l'appli** (Réglages) : lien et `qr.svg` (`python3 dev/qr.py`), car une appli installée n'a pas le bouton Partager de Safari.
- **Délai** : 5 jours par défaut (`days`, réglable par le responsable), compté depuis `since`. Jamais de passage automatique : le responsable décide.
- **Vacances scolaires zone B** : `SCOLAIRE`, source service-public.gouv.fr F31952.
- **Roulement** : chacun choisit sa ligne (Réglages, « Mon roulement »). Mi-temps : pas de ligne, nombre de CA saisi à la main (`ca`).
- **Notifications** : `notif/worker.js`, relais Cloudflare séparé, espace KV `SUBS`, Cron `0 8 * * *`. Message au seul téléphone concerné, rappel la veille et le jour même, une alerte au responsable après le délai. Le relais ne reçoit que des empreintes. Adresse attendue : `NOTIF_URL` dans app.js. Test : `node --test notif/worker.test.mjs`.

## Congé principal (28 déc. 2026, info RH transmise par Raph)
- Au moins 2 semaines civiles d'affilée (lundi → dimanche de la semaine suivante) entre le 1er mai et le 31 octobre.
  Raph a confirmé : **R, RF et ATT restent non décomptés** (décompte inchangé) et la règle est une **simple information**.
- `Regles.principal(année, off, leave)` (testé) ; `principalLine` sous les compteurs de Mes congés (vrais desiderata et
  bac à sable) : « fait, du … au … » en vert, « pas encore posé » en jaune ; ligne ajoutée aux Règles (Réglages).

## Lien avec Planning PCE (28 déc. 2026, demandé par Raph)
- Mes congés (mes desiderata, mon propre nom) : carte « Planning PCE » (`planningCard`), « Mettre dans Planning PCE » ouvre
  `PLANNING_URL?desi=1`, « Retirer de Planning PCE » `?desi=0`. C'est Planning qui lit `desiderata.enc` (même code d'équipe)
  et pose mes périodes dans son onglet Congés ; rien n'est écrit ici. Planning a aussi « Ouvrir Desiderata ».
- Sur iPhone, un lien ouvre Safari, pas l'icône Planning : passer par Planning (icône) → Congés → « Reprendre mes desiderata ».

## Point du 28 déc. 2026
- Fait : appli complète, testée (règles, gestes, plusieurs téléphones simulés, faux GitHub, relais simulé).
- À confirmer : deux dates raturées du tableau papier (rangs 3 et 4) ; une seule période par priorité.
- En ligne (Pages activé), tableau créé par Raph depuis son iPhone. Reste : contrôler les deux dates, donner l'adresse à l'équipe, faire activer les notifications par chaque COA, vérifier le premier rappel automatique.
- Notifications : relais `desiderata-coa-notif` en service (KV `desiderata-subs` lié sous `SUBS`, Cron `0 8 * * *` saisi). Essai reçu sur l'iPhone de Raph le 28 déc. à 22 h 19. À l'activation, l'appli donne le tour en cours au relais (sw desiderata-coa-9). Ne pas toucher aux autres relais du compte (`planning-coa-notif`, `coa-notam`) ni à leurs KV (`planning-coa`, `coa-push`).
- Congé principal ajouté (sw desiderata-coa-8).
- Lien Planning PCE fait (sw desiderata-coa-7) : à tester sur iPhone avec de vrais congés posés.
- Sur Mac : rien en attente (recoller `notif/worker.js` seulement s'il change). Sur iPhone : tester l'appui long et le glisser en vrai.

## Relecture du 28 déc. 2026 au soir (Mac, demandée par Raph)
- Tout relu (logic, app, team, relais) et testé dans un navigateur avec un faux tableau (aperçu) : poser, passer, annuler,
  chevauchement, bac à sable, propositions, Tableau, Équipe, gestes (toucher, appui long + glisser, geste vif). 11 tests OK.
- Corrigé : le message du bas (`#toast`) recouvrait les boutons des fenêtres et bloquait le toucher pendant 4,5 s
  (ex. « Passer ce tour » juste après un enregistrement) → `pointer-events:none`, et en haut quand une fenêtre est ouverte.
- Corrigé : erreurs `action` et `vide` affichaient « Pas de connexion » → vrais messages.
- Notifications plus sûres : chaque téléphone abonné qui voit le tour changer le redonne au relais (doublons ignorés par
  le relais), au cas où l'envoi du téléphone qui a posé ne serait pas parti.
- iPad (se présente comme un Mac) : même conseil « écran d'accueil » que l'iPhone. Barre d'état = couleur de la priorité.
- sw desiderata-coa-10.

## Modifier ses dates seulement pendant son tour (28 déc. 2026, décision de Raph)
- Raph : « il n'y a pas de responsable. Chacun peut modifier ses dates uniquement quand c'est son tour pour ne pas
  supprimer les desideratas des autres. » (à la place de « revenir à une version précédente du tableau »).
- `myedit` (logic.js, testé) : pendant SON tour, changer les dates d'une priorité déjà posée (jamais une priorité passée) ;
  le tour et le délai ne bougent pas ; les dates d'avant sont gardées dans `prev` → bouton « Revenir avant ».
  Écran : « Mes priorités déjà posées » dans Tour (`mineToEdit`) et « Modifier » dans Mes 5 priorités.
- `clear` (vider une case / annuler un passage) : mode responsable seulement (avant : l'auteur pouvait annuler son
  passage tant que le suivant n'avait pas posé, donc pendant le tour d'un autre).
- Enregistrer = 2 appuis : le 1er affiche « Confirmer du … au … » et un rappel (« tu ne pourras changer ces dates qu'à
  ton prochain tour »), toute modification des dates l'annule.
- sw desiderata-coa-11.
