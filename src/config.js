/* config.js
   accounts: true  -> édition pour les amis (comptes joueurs)
   accounts: false -> édition concours (le règlement interdit de demander un compte)
   server: adresse du serveur de jeu en ligne, par exemple 'wss://race-on-ice.mon-nom.workers.dev'.
           Vide : le bouton « Jouer entre amis » n'apparaît pas, le jeu solo marche toujours. */
const CONFIG = { accounts: true, server: 'wss://race-on-ice-friends.nuitinfo09.workers.dev' };
