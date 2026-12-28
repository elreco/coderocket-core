# CodeRocket Core · Créer et auto-héberger un bot Telegram

**Créez des bots Telegram avec l’IA. Faites-en une activité.**

[**Essayer l’assistant de rédaction**](https://coderocket.app/fr/demo?template=ai-saas&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github) · [Voir le bot dans Telegram (1 min 14, en anglais)](https://youtu.be/UpxLO-lCsmY) · [Tester trois exports](#tester-trois-bots-exportés) · [Installer avec Docker](#démarrage-avec-docker) · [22 modèles](#vingt-deux-modèles-de-bots-telegram) · [English](README.md)

Créez un bot dans l’éditeur visuel ou avec votre propre clé IA, testez-le en local et exportez un projet TypeScript autonome. Gardez votre bot gratuit, vendez des accès ou proposez des réponses supplémentaires en Telegram Stars. Core fonctionne sans compte CodeRocket ni abonnement.

**[Essayer une réservation dans Telegram](https://t.me/CodeRocketManagerBot?start=demo_fr)** · Réservez une coupe dans un salon fictif, changez l’heure, puis ouvrez le modèle pour créer votre bot. Aucun compte CodeRocket nécessaire.

[![DraftPilot dans le simulateur Telegram. Deux reformulations gratuites par jour, puis 20 de plus pour 100 Stars. Ouvrir la démo modifiable.](docs/draftpilot.png)](https://coderocket.app/fr/demo?template=ai-saas&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github)

## Que se passe-t-il au troisième message ?

1. [Ouvrez Bot SaaS IA](https://coderocket.app/fr/demo?template=ai-saas&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github), le modèle que nous avons nommé DraftPilot dans la vidéo. Envoyez `/start`, puis trois phrases séparément. Après deux reformulations gratuites, le bot vous propose de recharger votre solde avec `/credits`.
2. Envoyez `/credits` et simulez l’achat à 100 Stars. Consultez `/balance`, envoyez une autre phrase puis vérifiez à nouveau le solde. Il passe de 20 à 19 crédits.
3. Dans **Revenus**, passez **Crédits par pack** à 15. Dans **Éditeur visuel → Accueil · /start**, retirez la phrase « Ajoutez-en 20 pour 100 Stars. » Le bot ajoute déjà l’offre à jour sous votre message.
4. Cliquez sur **Exporter** et cherchez `"credits": 15` dans `bot.json`. Vous pouvez [lancer le projet vous-même](export/README.md) ou le transférer vers le [Cloud](https://coderocket.app/fr#pricing) pour bénéficier de l’hébergement et de l’IA intégrée.

La démo fonctionne sans inscription, jeton ni clé. Elle simule les réponses IA et les paiements. [La vidéo dans Telegram](https://youtu.be/UpxLO-lCsmY?t=34) montre des réponses réelles et s’arrête avant le paiement. [Comprendre les crédits](docs/monetization.md#français)

<a id="tester-deux-bots-exportés"></a>

## Tester trois bots exportés

Une pizza à emporter, un devis et un planning partagé entre deux clients. Lancez les trois exemples depuis une copie neuve du dépôt avec Node.js 22.16 ou plus récent et npm.

```sh
git clone --depth 1 https://github.com/elreco/coderocket-core.git
cd coderocket-core
npm ci --ignore-scripts --no-fund --no-audit
node --import tsx examples/try.mjs
```

Le [script](examples/try.mjs) exporte [Luna Pizza](examples/luna-pizza/), [BriefBot](examples/briefbot/) et [One Van Detailing](examples/one-van/), puis exécute leur code TypeScript avec les dépendances installées. Il utilise des messages fictifs et des bases SQLite temporaires. Après installation, le test fonctionne hors ligne, sans Docker ni jeton. Il ne contacte aucun restaurant ou agenda.

```text
PASS · exactly one pickup order after a restart · €12.50
PASS · booking confirmed after 8 messages
PASS · one van · separate histories · next opening 11:30 · moved · cancelled · 10:00 available again
```

Changez le prix de la pizza de 26 cm dans [le menu](examples/luna-pizza/luna-pizza.json) et relancez la dernière commande. Les prix sont exprimés en centimes. Pour retrouver les exemples dans vos favoris GitHub, cliquez sur **Star** en haut du dépôt.

**Préversion publique v0.3.0-beta.1** · Seul le [moteur](engine/LICENSE) dispose de la licence MIT. Vérifiez la [couverture du Studio et du programme exporté](docs/licensing.md) avant de livrer le code à un client.

[Guide d’auto-hébergement](https://coderocket.app/fr/core?utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github) · [Connecteurs](docs/connectors.md) · [Vérifications](docs/verification.md) · [Feuille de route](ROADMAP.md) · [Versions](CHANGELOG.md)

Core ne fixe aucun quota commercial et ne prélève aucune commission sur vos ventes. Les éventuels frais de fournisseur et d’hébergement restent à votre charge.

## Démarrage avec Docker

Installez Docker et Compose v2.24 ou supérieur. Clonez le dépôt et lancez le studio.

```sh
git clone https://github.com/elreco/coderocket-core.git
cd coderocket-core
docker compose up --build -d
docker compose ps
```

Ouvrez [le studio local en français](http://127.0.0.1:3218/fr). La construction initiale télécharge l’image Node et des dépendances npm publiques. Aucun identifiant n’est requis pour la simulation.

### Tester une alerte de prix

[Essayez l’alerte dans le navigateur](https://coderocket.app/fr/demo?template=crypto-price-alert) ou suivez ces étapes dans votre Studio local.

[![Démo du simulateur, modification du seuil puis export](docs/demo.gif)](https://coderocket.app/fr/demo?template=crypto-price-alert)

1. Sélectionnez **Alertes crypto**, puis **Démarrer** dans le simulateur. Cliquez deux fois sur **Déclencher BTC**. Une seule alerte doit apparaître.
2. Dans **Conversation**, saisissez `au-dessus de 85000` et vérifiez le résultat dans **Éditeur visuel**. Enregistrez puis restaurez la v1 depuis **Historique**.
3. Dans **Exécuter**, choisissez **Lancer localement**. Envoyez `/start`, puis deux prix de 71 000 et 72 000. Consultez **Journaux**. La notification correspond au premier franchissement.
4. Cliquez sur **Exporter le code** et décompressez l’archive ailleurs. Le [guide d’export](export/README.md) explique comment relancer le bot seul avec Docker ou Node.

![Éditeur visuel en français, seuil BTC et notification unique dans le simulateur](docs/studio-fr.png)

### Suivre une évolution

Dans un bloc crypto, prix ou stock, choisissez **Suivi → Dans le temps**. Réglez la durée et la fréquence ou demandez à votre IA « Suis ETH pendant 36 heures avec un bilan toutes les 3 heures ». Une durée nulle prolonge le suivi sans limite. Un intervalle nul réserve l’envoi au bilan final. Dans le simulateur, démarrez le bot, cliquez sur **Relever** puis avancez le temps sans appeler de service externe.

Le premier relevé après `/start` sert de référence pour chaque abonné. Le premier relevé disponible après chaque échéance déclenche le bilan, avec la variation et les extrêmes observés. Les cours antérieurs ne sont pas reconstitués. Utilisez `/stop` pour vous désabonner ou `/start` pour relancer un suivi terminé.

## Vingt-deux modèles de bots Telegram

**[Prendre une commande de pizza dans Telegram](examples/luna-pizza/#français)** · [Ouvrez le menu](https://coderocket.app/fr/demo?template=restaurant&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=github), testez le retrait sur place et retrouvez la commande après redémarrage du bot exporté.

**[Reproduire la démo Telegram de BriefBot](examples/briefbot/#français)** · Recueillez la demande, le budget et le délai d’un client, réservez un créneau puis rejouez les huit messages sur le code exporté, sans jeton.

**Partager un exemple.** Dans la [démo hébergée](https://coderocket.app/fr/demo), choisissez « Partager un modèle », réglez les options publiques et vérifiez le lien. Chaque visiteur reçoit une copie modifiable. Les modifications privées, connexions et conversations sont exclues. Pour garder votre projet complet, conservez le ZIP en privé et importez son fichier `bot.json` dans le Studio.

Gardez un bot entièrement gratuit ou activez des abonnements, des achats à l’unité et des crédits dans le [centre de monétisation](docs/monetization.md#français).

Le Studio et la démo suivent le thème de votre appareil par défaut. Le menu **Changer de thème** permet de choisir **Clair** ou **Sombre** pour ce site. Sélectionnez **Système** pour effacer cette préférence locale. Ce réglage n’enregistre ni ne transfère votre brouillon.

[Guide des parcours interactifs et des Mini Apps](docs/interactive-bots.md#en-français). Essayez le [restaurant](https://coderocket.app/fr/demo?template=restaurant), la [boutique](https://coderocket.app/fr/demo?template=ecommerce-store), le [salon](https://coderocket.app/fr/demo?template=beauty-salon), le [barbier](https://coderocket.app/fr/demo?template=barber-shop), le [coach sportif](https://coderocket.app/fr/demo?template=fitness-coach), les [langues](https://coderocket.app/fr/demo?template=language-tutor), le [cours en ligne](https://coderocket.app/fr/demo?template=online-course) ou l’[assistant IA personnel](https://coderocket.app/fr/demo?template=personal-ai-assistant). Vérifiez les données d’exemple avant de publier.

Choisissez **Cas d’usage** dans la bibliothèque du studio. Le [bac à sable local](http://127.0.0.1:3218/fr/demo) permet d’essayer un projet sans écriture en base.

| Modèle | Fonctionnement |
| --- | --- |
| [Alertes crypto](https://coderocket.app/fr/templates/crypto-price-alert) | Une alerte par franchissement |
| [Support client IA](https://coderocket.app/fr/templates/ai-customer-support) | Réponses IA et tickets |
| [Collecte de prospects](https://coderocket.app/fr/templates/lead-generation) | Projet et délai en plusieurs étapes |
| [Communauté payante](https://coderocket.app/fr/templates/paid-telegram-community) | Pass Stars récurrent et commandes réservées |
| [Rendez-vous](https://coderocket.app/fr/templates/appointment-booking) | Créneaux validés sans doublon |
| [Alertes de stock](https://coderocket.app/fr/templates/ecommerce-stock-alert) | Retour en stock depuis un flux JSON |
| [Actualités RSS](https://coderocket.app/fr/templates/rss-news) | Dernier article RSS ou Atom |
| [Suivi de prix](https://coderocket.app/fr/templates/product-price-tracker) | Alerte sous un prix cible |
| [Affiliation](https://coderocket.app/fr/templates/affiliate-marketing) | Offre affiliée et parrainage |
| [FAQ avec IA](https://coderocket.app/fr/templates/ai-faq) | Commandes fixes et assistant IA |
| [Alertes premium](https://coderocket.app/fr/templates/premium-alerts) | Essai de trois jours et alertes BTC réservées |
| [Bot SaaS IA](https://coderocket.app/fr/templates/ai-saas) | Deux réponses gratuites par jour, puis un pack de crédits. [Voir la démo Telegram en anglais (1 min 14)](https://youtu.be/UpxLO-lCsmY) |
| [Boutique numérique](https://coderocket.app/fr/templates/digital-products) | Extrait gratuit et achat unique |
| [Contenu sur abonnement](https://coderocket.app/fr/templates/subscription-content) | Publications programmées, pass récurrent et parrainage |

### Personnaliser une conversation

Dans un bloc de collecte, de support ou de transfert, cliquez sur **Ajouter une question**. Écrivez `Votre projet ? | Site | Automatisation` pour imposer un choix, puis ajoutez `Quel est votre délai ?`. Envoyez la commande au bot, répondez en plusieurs messages ou annulez avec `/cancel`. Les réponses complètes sont enregistrées ou envoyées au connecteur configuré. Un bloc de réservation vérifie un seul créneau sans synchroniser d’agenda externe.

Les règles locales reconnaissent certaines formulations. Avec votre clé IA, le modèle assemble des blocs validés. Chaque scénario accepte jusqu’à 24 blocs et chaque conversation guidée jusqu’à huit questions. Pour d’autres comportements, adaptez les [connecteurs](docs/connectors.md), les [plugins](plugins/uppercase.json) ou le code exporté. N’insérez jamais un secret dans le texte d’un bloc.

## Passer sur Telegram

Copiez [.env.example](.env.example) dans `.env`. Renseignez `TELEGRAM_TOKEN` avec le jeton d’un bot dédié obtenu auprès de [BotFather](https://t.me/BotFather). Arrêtez tout autre processus utilisant le jeton. Retirez un webhook existant uniquement après avoir vérifié son propriétaire.

Lancez `docker compose up -d --force-recreate`, puis **Exécuter → Lancer sur Telegram**. Envoyez `/start` en privé. Configurez `PAYMENT_SUPPORT` pour les ventes en Stars. Pour l’IA, ajoutez `OPENAI_API_KEY` ou `ANTHROPIC_API_KEY` et sélectionnez le fournisseur dans le studio. Les contenus envoyés à ces fournisseurs quittent votre machine.

Le studio local est prévu pour un seul opérateur. Conservez le port sur `127.0.0.1`. Le volume SQLite persiste après redémarrage. Sauvegardez le dossier des données à l’arrêt. Ne partagez jamais de jeton ou de données personnelles dans une contribution.

## Maintenir et contribuer

Lancez `docker compose logs --tail=80 core` pour lire les diagnostics. `docker compose stop` préserve les données, puis `docker compose start` reprend le service. Consultez le [guide de sécurité et de restauration](SECURITY.md), la [recette hors ligne](docs/verification.md) et le [guide de contribution](CONTRIBUTING.md). [CodeRocket Cloud](https://coderocket.app/fr) propose en option l’hébergement géré et l’IA intégrée.

Le [moteur](engine/LICENSE) reste sous licence MIT. Aucune licence globale n’a été adoptée pour Core.
