# ANY FIGHT — site de guilde Albion Online

Site de suivi de la guilde ZvZ **ANY FIGHT** (Albion Online, serveur Europe) : **présences**, **fiches joueurs**, **reviews de VOD**, **performances**, **batailles**, **compos et builds**.

- Front : HTML, CSS et JavaScript, sans framework ni étape de build.
- Serveur : Node.js, sans dépendance.
- Données du jeu : API officielle d'Albion Online.

## Démarrer

Il faut **Node 22 ou plus récent**.

```sh
node server.js
```

Ouvre ensuite http://localhost:8000.

Options :

- `PORT=3000 node server.js` : change de port.
- `NO_SYNC=1 node server.js` : coupe le relevé automatique.

## Comptes

- Connexion avec un **pseudo** et un **mot de passe** (8 caractères minimum).
- Pour créer un compte, on indique son **personnage en jeu**. Pendant la saisie, le site le cherche sur l'API Albion et indique s'il est dans ANY FIGHT. La création n'est acceptée que pour un membre de la guilde, et un seul compte est possible par personnage.
- Le **premier compte créé est propriétaire**. Les suivants sont **membres** et ont accès en lecture.
- Changer un rôle :

  ```sh
  node server.js role <pseudo> <member|reviewer|staff|admin|owner|refused>
  ```

| Rôle | Droits |
|---|---|
| member | Consulter les présences, les joueurs, les reviews, les perfs, les batailles, les compos et les builds ; renseigner sa spé et poster ses VOD |
| reviewer | + écrire des reviews, prendre une VOD, noter le niveau d'un joueur sur un poste |
| staff | + décisions de présence, fiches joueurs, notes, avertissements, critères de review |
| admin | + modifier les compos et les builds |
| owner | Tout, y compris recalculer les semaines |
| refused | Accès retiré |

Les mots de passe sont hachés (scrypt). La session est un cookie `HttpOnly`, valable 30 jours. Les essais de connexion sont limités à 10 par minute et par adresse.

## Données

- Toutes les données sont dans `data/db.json`. Le fichier est créé au premier lancement à partir de l'historique de la guilde (`demo/fixtures.json`).
- Les captures (spé, preuves d'avertissement) sont rangées dans `data/files/`.
- Pour repartir de zéro, arrête le serveur et supprime `data/db.json`.
- `data/` n'est jamais servi au navigateur et n'est pas versionné.

## Relevé automatique (API Albion)

| Quoi | Fréquence | Utilisé pour |
|---|---|---|
| Membres de la guilde | toutes les heures | liste des joueurs, contrôle à l'inscription |
| Batailles d'ANY FIGHT (7 derniers jours) | toutes les 10 min | onglet Combat, présences |
| Détail des kills (tenues, dégâts, soins, morts) | pour les batailles à 5 joueurs ANY FIGHT ou plus | perfs, stuff joué |

**Règle de présence :** une bataille compte quand elle réunit au moins 5 joueurs d'ANY FIGHT et au moins 15 joueurs en tout. Les deux seuils sont réglables avec `att_min_ours` et `att_min_total` dans la table `app_config`. La semaine en cours (du lundi au dimanche, UTC) est recalculée à chaque nouvelle bataille.

## Aperçu sans serveur

Ouvert depuis un simple hébergement statique (`python -m http.server`, GitHub Pages…), le site affiche un aperçu en lecture seule de `demo/fixtures.json`, connecté avec un compte « Demo ».

## Organisation du code

| Fichier | Rôle |
|---|---|
| `server.js` | Serveur : fichiers du site, API (`/api/q`, `/api/rpc/*`, `/api/auth/*`, `/api/files/*`), comptes, relevé Albion, calcul des présences |
| `index.html` | Charge les scripts dans l'ordre : ils partagent la même portée globale |
| `js/api.js` | Client de données : `sb.from(table)…`, `sb.rpc(nom)`, `sb.auth`, `sb.storage` |
| `js/auth.js` | Écrans de connexion et de création de compte |
| `js/core.js` | État global `S`, utilitaires, règles de présence |
| `js/data.js` | Chargement des données |
| `js/render.js` | Navigation, bilan de la semaine, liste des joueurs, fiche joueur |
| `js/combat.js`, `js/report.js` | Batailles et détail d'une bataille |
| `js/compos.js`, `js/builds.js`, `js/postes.js` | Compos, builds (stuff et sorts), postes |
| `js/specs.js`, `js/roles.js` | Spé (lecture des captures), rôles de guilde et suivi des débutants |
| `js/reviews.js`, `js/perfs.js`, `js/player.js` | Reviews de VOD, performances, page joueur |
| `js/events.js` | Clics, formulaires, démarrage |
| `demo/` | Historique de la guilde (`fixtures.json`) et aperçu sans serveur (`mock.js`) |

## Contribuer

Ouvre une pull request en décrivant ce que tu changes et comment le tester.

## Licence

MIT, voir `LICENSE`.
