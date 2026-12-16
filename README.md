# QUI A RÉPONDU ? – Spécial Famille

Prototype multijoueur web (téléphones, navigateur, sans application).

## Lancer sur un ordinateur pour tester
1. Installer Node.js 18 ou plus récent : https://nodejs.org/
2. Décompresser le dossier.
3. Dans un terminal, ouvrir ce dossier et exécuter :
   npm install
   npm start
4. Ouvrir http://localhost:3000

Pour tester sur plusieurs téléphones connectés au même Wi-Fi, lancer le serveur sur un ordinateur et ouvrir son adresse IP locale avec `:3000` (ex. `http://192.168.1.20:3000`). Autoriser Node.js dans le pare-feu si demandé.

## Héberger sur Internet
Déployer ce dossier comme application Node.js sur un hébergeur compatible WebSocket (par exemple Render).
- Build command : `npm install`
- Start command : `npm start`
- Le port est fourni automatiquement par la plateforme.
Puis partager l'URL publique avec les joueurs.

## Règles de confidentialité du prototype
- Le navigateur ne reçoit pas les réponses avant la phase de vote.
- Le navigateur ne reçoit pas les identités des auteurs avant la révélation.
- Les bulletins ne sont pas transmis aux autres joueurs.
- Les votes ne sont révélés qu'une fois tous les bulletins reçus.

## Limites de cette première version
- Les parties sont conservées en mémoire : un redémarrage du serveur les efface.
- Pas de reconnexion automatique après perte de réseau.
- Pas de compte utilisateur ni de sauvegarde permanente.
- Minimum 3 joueurs.
- Chaque joueur répond une fois par question et vote pour l'auteur de chaque réponse (sauf la sienne).
- Ce prototype est un exemple fonctionnel à tester, pas un service déjà hébergé. Ne l'utilisez pas pour des informations sensibles.
