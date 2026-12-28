# One Van Detailing · A Telegram booking bot for a mobile business

[Download the bot configuration](one-van.json) · [Run the export test](replay.mjs) · [Français](#français)

A mobile car wash has one van. Two people open the same 10:00 slot before anyone confirms. Who gets it?

The first confirmation reserves the van for a 60-minute wash plus 30 minutes on the road. The second customer gets a refreshed list starting at 11:30. Travel is a fixed allowance, so there is no routing service or address collection. A full detail takes 120 minutes plus the same allowance.

![The 90-minute service, the single van and the next available time in the Studio simulator](one-van.png)

## Try the business rule

1. From the [Core checkout](../../README.md#quick-start), run `docker compose up --build -d`. In [Studio](http://127.0.0.1:3218), select **Import JSON** and choose [one-van.json](one-van.json).
2. Send `/packages` then `/book`. Choose Express, a future day and 10:00. Confirm it. Start another booking on that day and check that 11:00 is unavailable.
3. Use `/history` → **Manage** → **Reschedule** to switch to a full detail. Cancel it from **Manage** to release the time.
4. To adapt this for a mobile tutor, rename the van, edit the service names and durations, then update the welcome text and `/packages`. Include travel in each duration. The sample reserves time only. Arrange the address and payment separately.

## Check it with two customers

From the repository root with Node.js 22.16+ and dependencies installed, run the following.

```sh
node --import tsx examples/try.mjs one-van
```

This creates a ZIP and runs the exported TypeScript with an in-memory SQLite database. Two fictional chats reach confirmation before either taps it. The script processes their clicks in order, checks that only one booking is saved, verifies separate histories, then moves and cancels the booking. It fixes the clock at Monday 4 January 2027 for a repeatable schedule. This is a stale-menu test on one instance. It does not measure concurrent traffic or contact Telegram.

To check the original sample in a ZIP you export yourself, extract it, copy [replay.mjs](replay.mjs) beside `bot.json`, then run `npm ci` and `node --import tsx replay.mjs` there. If you change the services or opening times, update the expected labels and times in the script.

[Try the same booking engine inside Telegram](https://t.me/CodeRocketManagerBot?start=demo_en) with a fictional salon. The public demo gives every chat a separate calendar. The local example above tests a shared one.

## Français

Un seul véhicule, deux clients qui choisissent 10 h avant de confirmer. Le premier réserve le véhicule pour une heure de lavage et trente minutes de trajet. Le second voit les horaires actualisés à partir de 11 h 30. Le délai de déplacement est fixe. Le bot ne demande ni adresse ni paiement.

1. Lancez `docker compose up --build -d` depuis [Core](../../README.fr.md#démarrage-avec-docker) et importez [one-van.json](one-van.json) dans le [Studio local](http://127.0.0.1:3218). Les messages de cet exemple sont en anglais.
2. Envoyez `/packages`, puis `/book`. Réservez la formule Express à 10 h un jour à venir. Vérifiez que 11 h a disparu pour la même date. Dans `/history`, ouvrez **Manage** pour déplacer ou annuler la réservation.
3. Après installation des dépendances de Core, lancez `node --import tsx examples/try.mjs one-van`. Le test utilise le code exporté, une base SQLite en mémoire, une date fixe et deux conversations fictives. Il vérifie le planning partagé, la séparation des historiques et la libération du créneau après annulation, sans connexion à Telegram.
4. Pour adapter le bot, modifiez les prestations, la durée totale incluant les trajets, les horaires, le message d’accueil et la réponse à `/packages`. Ajustez aussi les valeurs attendues dans le test.

[Essayer ce moteur dans Telegram](https://t.me/CodeRocketManagerBot?start=demo_fr) avec un salon fictif. La démo publique isole le planning de chaque visiteur.
