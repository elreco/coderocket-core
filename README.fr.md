[Site](https://coderocket.app/fr/core) · [English](README.md) · [Connecteurs](docs/connectors.md) · [Vérifications](docs/verification.md)

# CodeRocket Core · Créer et auto-héberger un bot Telegram

Créez un bot avec des blocs visuels ou votre propre clé IA, simulez une conversation et exportez un projet TypeScript indépendant. Aucun compte CodeRocket, abonnement ni quota commercial. Les éventuels frais de fournisseur et d’hébergement restent à votre charge.

![Éditeur visuel en français, seuil BTC et notification unique dans le simulateur](docs/studio-fr.png)

## Démarrage avec Docker

Installez Docker et Compose v2.24 ou supérieur. Clonez le dépôt et lancez le studio.

```sh
git clone https://github.com/elreco/coderocket-core.git
cd coderocket-core
docker compose up --build -d
docker compose ps
```

Ouvrez [le studio local en français](http://127.0.0.1:3218/fr). La construction initiale télécharge l’image Node et des dépendances npm publiques. Aucun identifiant n’est requis pour la simulation.

1. Sélectionnez **Alertes crypto**, puis **Démarrer** dans le simulateur. Cliquez deux fois sur **Déclencher BTC**. Une seule alerte doit apparaître.
2. Dans **Conversation**, saisissez `au-dessus de 85000` et vérifiez le résultat dans **Éditeur visuel**. Enregistrez puis restaurez la v1 depuis **Historique**.
3. Dans **Exécuter**, choisissez **Lancer localement**. Envoyez `/start`, puis deux prix de 71 000 et 72 000. Consultez **Journaux**. La notification correspond au premier franchissement.
4. Cliquez sur **Exporter le code** et décompressez l’archive ailleurs. Le [guide d’export](export/README.md) explique comment relancer le bot seul avec Docker ou Node.

## Passer sur Telegram

Copiez [.env.example](.env.example) dans `.env`. Renseignez `TELEGRAM_TOKEN` avec le jeton d’un bot dédié obtenu auprès de [BotFather](https://t.me/BotFather). Arrêtez tout autre processus utilisant le jeton. Retirez un webhook existant uniquement après avoir vérifié son propriétaire.

Lancez `docker compose up -d --force-recreate`, puis **Exécuter → Lancer sur Telegram**. Envoyez `/start` en privé. Configurez `PAYMENT_SUPPORT` pour les ventes en Stars. Pour l’IA, ajoutez `OPENAI_API_KEY` ou `ANTHROPIC_API_KEY` et sélectionnez le fournisseur dans le studio. Les contenus envoyés à ces fournisseurs quittent votre machine.

Le studio local est prévu pour un seul opérateur. Conservez le port sur `127.0.0.1`. Le volume SQLite persiste après redémarrage. Sauvegardez le dossier des données à l’arrêt. Ne partagez jamais de jeton ou de données personnelles dans une contribution.

Le [moteur](engine/LICENSE) reste sous licence MIT. Aucune licence globale n’a été adoptée pour Core.
