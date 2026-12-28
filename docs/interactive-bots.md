# Interactive Telegram bots

[Restaurant](https://coderocket.app/demo?template=restaurant) · [Appointments](https://coderocket.app/demo?template=beauty-salon) · [AI credits](https://coderocket.app/demo?template=ai-saas)

## First test

Choose **Restaurant & Food Ordering**. In the simulator, start the bot, choose a pizza, change the quantity, enter HELLO, then choose pickup and use a fictional name. Nothing leaves the simulator. The order becomes visible in the simulated history only after confirmation.

In the actual Studio, save the project, start it locally and send messages in the local test panel. For Telegram, configure a dedicated bot, review sample data, set seller contacts, replace products and confirm prices. Publish again after changing the flow. Existing projects keep their old command behavior until you enable guided menus or add interactive blocks. Keep a project backup before upgrading. The engine rechecks each selection against the active conversation. Old buttons expire after 15 minutes. A cart can be recovered with /cart while its session data still exists.

- Edit a menu button on its block. A custom label leaves its command available. Use a question with choices and condition a later question on the selected answer. Back skips invisible questions. /cancel abandons an unfinished form.
- Add a public, credential-free HTTPS image, video or document to a reply or deal. Albums may mix photos and video. Documents need a separate album. Delivery depends on Telegram being able to fetch the media.
- The display language is a project setting. Use the English or French examples, or edit the bot copy. Test both narrow and wide layouts with your own wording.
- Product variants are separate stock items. Keep their IDs stable. Stock is the starting allocation minus units in non-cancelled orders. To replenish, increase that allocation. Customer details are shared with the shop on confirmation. Seller status changes are visible in My activity. A repeat-customer discount uses completed orders for this store. The better of that discount and a coupon applies before delivery charges.
- Configure service durations, staff, timezone, opening interval, days, closures and notice. Staff names identify resources within this bot. A booking uses one person for the full interval. Manage a future booking from My activity. A competing confirmation can invalidate a displayed time. One-way Calendar export does not read other Google events.
- Use Stars for [digital goods and paid access](https://core.telegram.org/bots/payments-stars). A physical basket is settled on delivery or pickup. Optional service deposits use [Telegram external provider invoices](https://core.telegram.org/bots/payments) for in-person services only. Enter the currency, a fixed amount in minor units, terms and a support contact. The booking exists before the deposit. A submitted checkout is held against a second charge. If the provider fails, check the payment reference before making a new booking. Review cancellations and refunds manually with the provider. No digital privileges are granted by external payments.
- In the activity panel, search customer IDs and tags. Record notes, change an order, enable staff replies, then refresh for new messages. Commands remain available. Export only the intended group to CSV and keep the file private. Erasure removes the profile and contact details, cancels bookings and retains anonymous inventory movements and necessary payment and debit records. External processors need separate erasure.
- Automated messages require the recipient to opt in through /updates. /unsubscribe stops optional messages. /stop also disables active notifications. Configure separate delays for a sequence, an optional exact tag, or a single scheduled time in your browser timezone. The abandoned-cart discount belongs to one chat and expires after seven days. A configured transactional booking reminder can run without marketing consent. Delivery depends on worker availability, Telegram and rate limits. A bot must remain online.

## Telegram Mini App

Enable **Telegram Mini App** in the visual editor. Choose a title, accent and whether to show the dashboard. The preview runs locally. The deployed view reuses the bot's menus, forms, stock, reservations, credits and permissions. Invoices, provider actions and AI responses continue in the private chat. This is a guided interface, not a free-form HTML editor.

On your own infrastructure set `MINI_ORIGIN=https://bots.example.org` without a trailing slash. Supply a valid HTTPS reverse proxy. Publish only port 3220 to that proxy and route /api/mini/ unchanged. Keep Studio on its private interface. A Docker Compose override can add a loopback port mapping `127.0.0.1:3220:3220` and pass MINI_ORIGIN to the service. In an export the path is /api/mini/exported. Set CORE_BIND=0.0.0.0 inside a container with restricted published ports. Send /start in a private chat, tap the app title and choose an action. Opening the Mini App starts a fresh menu in the same conversation.

The backend validates [Telegram init data](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app) for this specific bot before reading any customer data. Reopen after 15 minutes. The static shell cannot sign a user in. Do not log requests, URL fragments, bot tokens or init data. Run one instance per project data directory with persistent storage.

## Export and verify

Export the ZIP, extract into an empty directory and run `npm ci`, `npm run check`, then `npm run local`. Enter one JSON object per line.

```json
{"type":"message","text":"/start"}
```

Copy a returned button's text and callback, add `"type":"message"` and submit it as the next line. Callbacks change with each menu. Finish with /history. Local mode uses SQLite and does not send Telegram messages. To switch to real delivery use a dedicated bot token, complete the [connectors](connectors.md) and run `npm start`. Do not run two consumers on one token.

## En français

Depuis **Restaurant et commandes**, personnalisez articles, variantes, prix et stock. Dans le simulateur, choisissez un article, testez le code HELLO, confirmez un retrait puis consultez **Mes demandes**. Les données de démonstration restent locales. Pour les prestations, réglez le fuseau, les intervenants et les disponibilités. L’acompte facultatif est réservé aux prestations en présentiel. Il ne conditionne pas la réservation. Les achats numériques utilisent les Stars.

Dans **Activité**, ouvrez une fiche pour consulter les demandes, ajouter une note ou répondre manuellement. Les relances facultatives exigent le consentement via /updates. Pour la Mini App, publiez uniquement le port 3220 derrière un accès HTTPS configuré avec MINI_ORIGIN. Les contrôles d’identité s’effectuent côté serveur. Les réponses IA et factures arrivent dans la conversation Telegram.
