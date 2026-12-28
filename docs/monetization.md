# Monetization Center

[Français](#français) · [Open the simulator](https://coderocket.app/demo?template=ai-saas) · [Telegram Stars](https://core.telegram.org/bots/payments-stars) · [Physical goods](https://core.telegram.org/bots/payments)

## Give the first two rewrites away

[Watch DraftPilot in Telegram (1 min 14 s)](https://youtu.be/UpxLO-lCsmY). The video starts in Core. At [0:34](https://youtu.be/UpxLO-lCsmY?t=34), a live bot hosted on CodeRocket Cloud rewrites two messages. The third request reaches the free limit. The user can wait for the next daily reset or send `/credits` to see an offer of 20 credits for 100 Telegram Stars. Filming stopped before payment.

[Try the same rule in the browser](https://coderocket.app/demo?template=ai-saas&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=draftpilot). Send `/start`, then three short messages. After the third, send `/credits` and simulate the purchase. Check `/balance` before and after sending one more message. The balance should go from 20 to 19. The browser simulates both AI replies and payments.

## Keep the bot free or add an offer

Start with any bot. Leave the **Monetize** tab untouched for a free project. Core needs no CodeRocket account or paid plan. Your own bot receives the payments. Core takes no commission. Provider, hosting and AI costs are yours.

1. Choose **Monetize → Offers**. Add a subscription, one-time digital product, prepaid credit pack or physical pickup. Give it a unique command, price and terms. Keep a sample and an explanation in the welcome message. Never put paid content there.
2. Open **Access**. Connect only the features you want to protect. For a pack, connect at least one feature. Choose free uses per day, a total cap and credits per use as needed. Empty limits mean unlimited use. The cap includes free uses. Counters reset at midnight UTC.
3. In the simulator, send `/start`, `/offers`, `/terms` and `/balance`. With **AI SaaS Bot**, send three questions, try `/credits`, simulate payment and ask again. With **Premium Alerts Bot**, send `/trial premium`, trigger BTC, expire the trial and try again. Simulator transactions stay out of real sales.
4. Save the draft. Back up your volume. Set `PAYMENT_SUPPORT` to a monitored merchant contact, supply your own Telegram token and run on Telegram. Verify `/paysupport`, terms, the amount, fulfillment and your refund process before sharing the bot. Test with a separate bot and a suitable provider test environment.

### Which payment route?

| Delivery | How it works |
| --- | --- |
| Digital content, features or credits in Telegram | Telegram Stars (XTR) only. No external checkout. A purchase can unlock a command or return content. Prepaid packs can be bought repeatedly. |
| Recurring digital access | A [recurring invoice](https://core.telegram.org/bots/api#createinvoicelink) renews every 2,592,000 seconds (30 days). A trial starts only on request, never charges automatically and is limited to one per chat and offer in retained state. After the trial, the buyer must subscribe. |
| Physical item collected in person | Configure the BotFather provider token as the `payments` string inside `CONNECTORS_JSON`. Use a separate instance for each merchant. Set the amount in cents or pence for EUR, USD or GBP and check provider limits. Only a fixed receipt is sent. Coordinate collection with the customer. No digital benefit, shipping or automated fulfillment. |
| Paid private channel | Telegram manages the channel subscription link separately. It does not enter the bot invoice dashboard. |

Set one promo code per offer under **Promotions & referrals**. Send the command followed by the code, for example `/read READER` on **Subscription Content Bot**. The resulting invoice price also applies to subsequent renewals of that subscription. A referral block makes a personal link. First-start attribution is local to the bot. An optional percentage records the partner share, rounded down in the payment unit. You settle partners manually. No funds are transferred by the referral feature.

### AI and operations

**Ask AI** uses your goal, feature types, prices and available aggregate counts. No chat history or customer list is sent for advice. Review the proposed change before applying it to the draft. With no AI provider the local **Ideas** panel uses simple rules. In chat, try “Add a 150 Stars subscription and a three-day trial for BTC alerts. Keep /help free.” Results are experiments, never guaranteed earnings.

**Sales** shows confirmed sales after refunds by currency, customer IDs, recurring access, invoice requests, referral amounts and purchase history. Conversion is the fraction of retained chats with at least one non-refunded purchase. Filter by Telegram chat ID. Canceling renewal keeps access until expiry. A [Stars refund](https://core.telegram.org/bots/api#refundstarpayment) is a real irreversible request. For pickup, refund the full amount at the provider first, then record it in Core. Keep evidence of the provider reference and reconcile disputes separately.

An accepted metered action debits the pack before downstream delivery. A provider outage can still prevent delivery. Review failures and deal with affected users. Refunds remove the entire pack from granted credits, including units already used. Spent totals remain, so the displayed balance floors at zero and the next pack can offset prior consumption. Reusing the same offer ID preserves prior entitlements. Avoid changing its purpose. End active subscriptions before removing fulfillment. An exported project contains the configuration and runtime, never the existing ledger, secrets or customer data. Move and back up the data separately.

## Français

[Essayer le bot SaaS IA](https://coderocket.app/fr/demo?template=ai-saas) · [Documentation Telegram Stars](https://core.telegram.org/bots/payments-stars) · [Biens physiques](https://core.telegram.org/bots/payments)

### Offrir les deux premières reformulations

[Voir DraftPilot dans Telegram en anglais (1 min 14 s)](https://youtu.be/UpxLO-lCsmY). La vidéo commence dans Core. À [34 secondes](https://youtu.be/UpxLO-lCsmY?t=34), le bot hébergé sur CodeRocket Cloud reformule deux messages dans Telegram. À la troisième demande, l’utilisateur peut attendre le lendemain ou envoyer `/credits` pour voir l’offre de 20 crédits pour 100 Telegram Stars. La vidéo s’arrête avant le paiement.

[Tester la même règle dans le navigateur](https://coderocket.app/fr/demo?template=ai-saas&utm_source=github&utm_medium=referral&utm_campaign=first100&utm_content=draftpilot-fr). Envoyez `/start`, puis trois messages courts. Après le troisième, envoyez `/credits` et simulez l’achat. Vérifiez le solde avec `/balance`, envoyez un nouveau message et vérifiez à nouveau le solde. Il devrait passer de 20 à 19 crédits. Le navigateur simule les réponses de l’IA et les paiements.

Un bot peut rester gratuit. L’onglet **Revenus** est facultatif. En auto-hébergement, Core ne demande ni compte ni abonnement CodeRocket. Votre bot reçoit les paiements. Core ne retient aucune commission. Les frais des prestataires, de l’IA et de l’hébergement restent à votre charge.

1. Dans **Revenus → Offres**, choisissez abonnement, produit numérique, crédits ou retrait sur place. Définissez une commande unique, un prix et vos conditions de vente. Gardez le contenu payant hors de l’accueil.
2. Dans **Accès**, associez les fonctionnalités à protéger. Reliez au moins une fonctionnalité à chaque pack. Le plafond quotidien inclut les usages gratuits. Un plafond vide laisse l’usage illimité. Les compteurs repartent à zéro à minuit UTC.
3. Dans le simulateur, envoyez `/start`, `/offers`, `/terms` et `/balance`. Avec le bot SaaS IA, posez trois questions, simulez un achat via `/credits`, puis testez le solde. Pour les alertes premium, lancez `/trial premium`, déclenchez BTC puis faites expirer l’essai. Ces simulations ne créent aucune vente.
4. Sauvegardez le volume, renseignez votre jeton Telegram et un contact vendeur suivi dans `PAYMENT_SUPPORT`. Testez `/paysupport`, les conditions, les montants, la livraison et les remboursements avec un bot de recette et un environnement de paiement adapté.

### Paiements et suivi

- **Numérique dans Telegram**. Les achats uniques, les packs et les abonnements passent par les Stars (XTR). Le renouvellement a lieu tous les 30 jours. L’essai, sur demande et limité à un par discussion et par offre tant que son état est conservé, ne déclenche aucun prélèvement. Les abonnements aux canaux privés via lien sont gérés séparément par Telegram.
- **Retrait physique**. Saisissez le jeton du prestataire obtenu dans BotFather sous la clé `payments` de `CONNECTORS_JSON`. Isolez les marchands par instance. Utilisez des centimes ou pence en EUR, USD ou GBP. Vérifiez les limites du prestataire. Seul un reçu fixe est envoyé. Organisez le retrait avec le client. Aucun droit numérique, livraison postale ou traitement logistique automatique.
- **Promotions et parrainages**. Ajoutez un code par offre, par exemple `/read READER` sur le modèle de contenu par abonnement. La réduction vaut aussi pour les renouvellements de cet abonnement. Le lien du bloc de parrainage attribue le premier démarrage. La quote-part est arrondie à l’unité inférieure. Vous réglez manuellement les partenaires.
- **Conseil IA**. L’objectif, les types de blocs, les prix et les compteurs agrégés suffisent. Aucun historique de discussion ni liste de clients ne part dans la demande de conseil. Vérifiez la proposition avant application. Sans fournisseur, les idées locales reposent sur des règles. Aucune prévision de revenu n’est garantie.
- **Ventes**. Filtrez l’historique par identifiant de discussion Telegram. Les totaux après remboursements sont séparés par devise. Le taux de conversion indique la part des conversations conservées avec un achat non remboursé. L’arrêt du renouvellement préserve les droits jusqu’à échéance. Le remboursement Stars confirmé est réel et irréversible. Pour un retrait, remboursez intégralement chez le prestataire avant de l’enregistrer dans Core.
- **Exploitation**. Le débit intervient à l’acceptation d’une action. Contrôlez les échecs de livraison. Un pack remboursé est déduit intégralement des crédits acquis. Les débits déjà effectués restent comptés et peuvent réduire le prochain pack. Le solde affiché ne descend pas sous zéro. Conservez les identifiants des offres et honorez les abonnements actifs avant tout retrait de service. Le ZIP exporté contient le projet et son moteur. Migrez séparément les données, les secrets et l’historique.
