# Luna Pizza · Take a pickup order in Telegram

[**Try the menu in your browser**](https://coderocket.app/demo?template=restaurant&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=luna-pizza) · [CodeRocket Core](https://github.com/elreco/coderocket-core) · [Bot configuration](luna-pizza.json) · [Français](#français)

Can an exported bot remember an order when the editor is closed? Take a Margherita order, restart the exported bot and check its history. The sample uses payment on collection. No restaurant is contacted and no money changes hands.

![The Core simulator showing a menu, pizza sizes, cart, pickup details and order confirmation](pickup.gif)

**Want to check the restart yourself?** [Set up the examples](../../README.md#run-two-exported-bots) and run `node --import tsx examples/try.mjs luna-pizza` from the repository root. Change the 26 cm price in [the menu](luna-pizza.json) and run it again. The test checks the new total even after a restart. Star [CodeRocket Core](https://github.com/elreco/coderocket-core) to save the example.

## Try the menu

1. From the [Core repository](../../README.md#quick-start), run `docker compose up --build -d`. Open [Studio](http://127.0.0.1:3218). Under **Templates**, click **Import JSON** and choose [luna-pizza.json](luna-pizza.json).
2. In the simulator choose **Start bot → See the menu → Pizza**. Pick the **26 cm** Margherita and select **Add to cart → Checkout → Pick up**.
3. Enter `Alex`, check the €12.50 total, then choose **Confirm order**. This is a sample order in the simulator. The export only contains the bot configuration and code.
4. Choose **Export code** and extract the ZIP into an empty folder. Close the editor.

## Verify the export

Copy [replay.mjs](replay.mjs) next to the exported `bot.json` and `package.json`. With Node.js 22.16+ and npm installed, run these commands **from that folder**.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run check
node replay.mjs
```

The first command downloads dependencies. The replay itself works offline. It starts the exported runner, follows its button callbacks, confirms a new sample order and exits. A second process opens the same SQLite database and sends `/history`. You should see the following result.

```text
PASS · exactly one pickup order after a restart · €12.50
```

Each run creates a separate temporary data directory and prints its path. No CodeRocket login, Telegram token or AI key is required. This checks local persistence. It does not exercise live delivery or payment.

**Try a change.** Edit the price of the 26 cm pizza, save, export again and rerun the replay in the new folder. It reads the expected price from the menu. Renaming buttons or changing the checkout flow requires adapting the replay. Review the [license coverage](../../docs/licensing.md) before distributing an export.

## Français

[**Essayer le menu**](https://coderocket.app/fr/demo?template=restaurant&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=luna-pizza-fr) · [Installation](../../README.fr.md)

**Pour tester le redémarrage**, [préparez les exemples](../../README.fr.md#tester-deux-bots-exportés) puis lancez `node --import tsx examples/try.mjs luna-pizza` à la racine du dépôt. Changez le prix de la pizza de 26 cm dans [le menu](luna-pizza.json) et relancez le test. Il vérifie le nouveau total après redémarrage. Pour garder cet exemple, cliquez sur **Star** sur [CodeRocket Core](https://github.com/elreco/coderocket-core).

Le bot exporté retrouve-t-il la commande une fois le Studio fermé ? Cet exemple propose un retrait sur place et un règlement à la remise. Aucun restaurant ne reçoit de commande et aucun paiement n’est effectué.

1. À la racine du dépôt Core, lancez `docker compose up --build -d`. Ouvrez le [Studio](http://127.0.0.1:3218/fr) et choisissez **Importer un JSON**, puis [luna-pizza.json](luna-pizza.json). Le bot de l’exemple parle anglais.
2. Démarrez le simulateur. Choisissez **See the menu → Pizza**, la Margherita **26 cm**, puis **Add to cart → Checkout → Pick up**. Saisissez `Alex`, vérifiez le total de 12,50 € et confirmez avec **Confirm order**.
3. Exportez le code, décompressez l’archive dans un dossier vide et fermez le Studio. Copiez [replay.mjs](replay.mjs) à côté de `bot.json` et de `package.json`. Avec Node.js 22.16 ou plus récent et npm, exécutez les trois commandes ci-dessus dans ce dossier.
4. Une fois les dépendances téléchargées, le test fonctionne hors ligne. Il crée sa propre commande dans une base SQLite temporaire, redémarre le bot puis vérifie que `/history` renvoie une seule commande au bon prix. La commande du simulateur reste dans le simulateur.

Pour vérifier une modification, changez le prix du petit format, enregistrez puis relancez le test sur le nouvel export. Le test lit le prix dans le menu. Si vous renommez les boutons, adaptez le script. Consultez [les licences](../../docs/licensing.md) avant de redistribuer le projet.
