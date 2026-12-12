# A Race on Ice

Course de snowboard en deux descentes. La trace creusée dans la première devient de la glace rapide dans la seconde.

Lancer : ouvrir `index.html` dans Chrome, Edge ou Firefox. Rien à installer, aucune connexion nécessaire.

## Commandes
| Touche | Action |
|---|---|
| ← → (ou A D / Q D) | tourner ; vriller en l'air |
| ↑ ↓ (ou W S / Z S) | se baisser, freiner ; salto en l'air |
| Espace | maintenir puis relâcher pour sauter |
| C ou J | attraper la planche en l'air |
| Maj ou K | dépenser l'énergie |
| F ou L | frapper le rider d'à côté |
| R, Échap, M | retour sur la piste, pause, son |

Une manette fonctionne aussi. Sur téléphone, des commandes tactiles s’affichent.

## Où modifier quoi
| Fichier | Contenu |
|---|---|
| `src/track.js` | les 7 montagnes de jour et de nuit (dont La Crevasse et Le Dégel : crevasses `pits` et boue `mud`) (`COURSES`, `NIGHT` : longueur, pente, virages, tremplins, couleurs) et le relief |
| `src/sim.js` | physique, figures, rivaux (`SLOTS`), portes de vitesse, avalanche |
| `src/people.js` | les 6 riders (`PEOPLE`), leurs visages, les 6 planches (`BOARDS`) |
| `src/nature.js` | sapins, rochers, massif lointain |
| `src/render.js` | moteur 3D WebGL2, shaders, modèles |
| `src/audio.js` | musique et bruitages synthétisés |
| `src/text.js` | textes anglais, français, arabe |
| `src/screen.js` | cadre du jeu, rotation automatique sur téléphone |
| `src/config.js` | édition (avec ou sans comptes) et adresse du serveur en ligne (`server`) |
| `src/net.js` | jeu en ligne : connexion, code de salle, positions des autres joueurs |
| `server/` | serveur de jeu : `room.js` (règles des salles), `worker.js` + `wrangler.toml` (Cloudflare), `node-server.js` (essai local) |
| `src/account.js` | comptes (nom, mot de passe), code pour changer d'appareil |
| `src/guide.js`, `media/` | vidéo « Comment jouer » et touches synchronisées |
| `src/main.js` | menus, commandes, sauvegarde, boucle |

Difficulté : `skill` dans `COURSES`, `k` dans `SLOTS`.

## Deux éditions
- **Édition amis** (`a-race-on-ice-friends.zip`) : comptes joueurs. À mettre sur GitHub Pages.
- **Édition concours** (`a-race-on-ice-contest.zip`) : sans compte, car le règlement d'OpenGame interdit d'en demander un. La progression y est gardée automatiquement.

Les comptes sont enregistrés dans le navigateur de chaque joueur.

## Jeu entre amis (2 à 6 joueurs)
Un joueur crée une salle et reçoit un code de 5 caractères ; les autres l'entrent pour le rejoindre. L'hôte choisit la montagne (les 7 sont ouvertes) et le jour ou la nuit, puis lance la course. Chacun contrôle son rider sur son appareil ; le serveur relaie les positions, les coups et les temps.

- Essai local : `cd server && node node-server.js`, puis `server: 'ws://localhost:8787'` dans `src/config.js`.
- En ligne : déployer `server/` sur Cloudflare (`npx wrangler deploy`), puis `server: 'wss://race-on-ice.<votre-sous-domaine>.workers.dev'`.
- Sans serveur, ou serveur injoignable : le bouton disparaît ou un message l'explique, et le jeu solo marche toujours.

## Fiche pour OpenGame (en anglais)
- Genre : Racing & sports
- Description : Snowboard racing where every race is two descents of the same mountain. The line you carve in the first run freezes into fast ice for the second, and so does your best rival's. Pick your rider, name and board, race by day or by night, hit the speed gates before your rivals do, and outrun the avalanche. Jump the crevasses, push through the mud, knock rivals off their line, or race 2 to 6 friends online with a room code. Seven mountains, six riders, six boards, twenty-one stars.

## Crédits
Polices Anton et DM Sans, licence SIL OFL 1.1 (`fonts/OFL.txt`). Modèles, images et sons générés par le code du jeu. Code écrit avec l'aide de Claude.
