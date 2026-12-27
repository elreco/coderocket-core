# BriefBot · From a quote request to a booked call

[Français](#français) · [Importable bot](briefbot.json) · [Eight sample messages](messages.ndjson)

A client asks how much a 30-second trailer will cost. Before you spend half an hour on a call, get the brief, budget and deadline in Telegram. Offer two times and let the client reserve one. The example uses a form, a custom reply and a booking step. You can hand the client a standalone TypeScript project.

![A real Telegram chat with BriefBot confirming the 15:00 UTC slot for a fictional client](booking.png)

## Run it without a Telegram token

1. From the root of your [Core checkout](../../README.md#quick-start), run `docker compose up --build -d`.
2. Open [Studio](http://127.0.0.1:3218). Use **Import JSON** and choose [briefbot.json](briefbot.json). All of the example messages are in English.
3. In the simulator, send `/start`, `/privacy` and `/brief`. Describe the video, pick a price range and supply a deadline. Send `/book` and pick the second slot.
4. Try adding a third answer to the budget question. Append `|Not sure yet` to the line with the two price ranges. Test the new path before you offer it to clients.

## Prove the export works on its own

Choose **Export code**. Extract the ZIP to an empty folder and copy [messages.ndjson](messages.ndjson) into the folder containing `package.json`. With Node.js and npm installed, run the following there.

```sh
npm ci
npm run check
npm run --silent local < messages.ndjson
```

On PowerShell, replace the last line with `Get-Content -LiteralPath .\messages.ndjson | npm run --silent local`. The last event should produce this output on a fresh run.

```json
{"count":1,"messages":["Booking confirmed · Jan 5, 15:00 UTC"]}
```

The sample dates are fixed text. A reservation records a slot in the bot. It does not create an external calendar invitation. Test with fresh data if the slot is taken. Before going live, set your own times, currency and ranges, adapt `/privacy` to what your deployment actually stores and keep credentials out of version control. See [licensing](../../docs/licensing.md).

## Français

Un client demande le prix d’une bande-annonce de 30 secondes. BriefBot recueille sa demande, son budget et son échéance dans Telegram, puis lui propose deux horaires. Vous pouvez ajuster les questions dans le Studio et livrer le code TypeScript au client.

1. À la racine du [dépôt Core](../../README.fr.md#démarrage-avec-docker), lancez `docker compose up --build -d`.
2. Dans le [Studio en français](http://127.0.0.1:3218/fr), cliquez sur **Importer un JSON**, puis ouvrez [briefbot.json](briefbot.json). Les textes du bot sont en anglais.
3. Dans le simulateur, envoyez `/start`, `/privacy`, puis `/brief`. Donnez le sujet, choisissez un budget, précisez la date de livraison puis envoyez `/book` et choisissez le second horaire. Ajoutez `|Not sure yet` à la question sur le budget si vous voulez proposer une réponse aux personnes qui hésitent.
4. Cliquez sur **Exporter le code** et décompressez l’archive dans un dossier vide. Copiez [messages.ndjson](messages.ndjson) à côté de `package.json`. Avec Node.js et npm, exécutez les trois commandes ci-dessus. Sous PowerShell, la dernière devient `Get-Content -LiteralPath .\messages.ndjson | npm run --silent local`.

Les huit messages fictifs reproduisent la réservation de 15 h UTC sans jeton Telegram ni clé IA. Si le créneau est déjà pris, repartez de données vierges. La réservation reste dans le bot, sans invitation dans un agenda externe. Avant toute utilisation réelle, adaptez les horaires, les tarifs et les mentions de `/privacy` à votre hébergement. Gardez les secrets hors du dépôt. [Droits d’utilisation](../../docs/licensing.md).
