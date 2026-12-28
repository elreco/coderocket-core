import { builders, studioPreset, block, scenario, type Flow, type Step, type Kind } from '../engine'

type Rule = [Kind, Partial<Step>]
export type Recipe = {
  slug: string
  title: string
  business?: string
  summary: string
  example: string
  setup: string
  kinds: Kind[]
  build: () => Flow
}

// Store instructions, never tokens or live customer data. Generate fresh IDs per copy.
export function recipes(fr: boolean): Recipe[] {
  const locale = fr ? 'fr' : 'en'
  const t = (en: string, french: string) => (fr ? french : en)
  const models: Record<string, string> = {
    'lead-generation': t(
      'Qualify prospects for a paid service. Collect consent before a follow-up. No payment is taken in this form.',
      'Qualifiez les demandes pour une prestation payante. Demandez l’accord avant une relance. Le formulaire ne prélève rien.',
    ),
    'paid-telegram-community': t(
      'Charge 125 Stars every 30 days for a private command inside the bot. Use a paid channel block instead for Telegram-managed channel access.',
      'Demandez 125 Stars tous les 30 jours pour une commande privée dans le bot. Pour un canal géré par Telegram, utilisez le bloc Canal payant.',
    ),
    'appointment-booking': t(
      'Turn free reservations into in-person appointments. Collect payment on site. A reservation is not a payment.',
      'Transformez les réservations gratuites en rendez-vous physiques. Encaissez sur place. Une réservation ne vaut pas paiement.',
    ),
    'affiliate-marketing': t(
      'Disclose your partner link and replace the example with an approved physical product. The merchant attributes and pays sales separately.',
      'Indiquez le lien affilié et remplacez l’exemple par un produit physique autorisé. Le marchand attribue et règle les ventes séparément.',
    ),
    'premium-alerts': t(
      'Leave the sample public. Offer a three-day trial, then charge 150 Stars every 30 days for live alerts.',
      'Laissez l’exemple gratuit. Proposez un essai de trois jours, puis facturez les alertes 150 Stars tous les 30 jours.',
    ),
    'ai-saas': t(
      'Include two responses a day. Sell top-ups of 20 credits for 100 Stars. Compare your AI costs with the price per response.',
      'Offrez deux réponses par jour. Vendez des recharges de 20 crédits pour 100 Stars. Comparez le coût IA au prix par réponse.',
    ),
    'digital-products': t(
      'Sell an original checklist for 80 Stars. Buyers can retrieve it again without paying twice.',
      'Vendez une checklist originale pour 80 Stars. Les clients peuvent la retrouver sans repayer.',
    ),
    'subscription-content': t(
      'Publish a free excerpt and a paid daily lesson. Offer a 20% discount with READER, including renewals.',
      'Diffusez un extrait gratuit et une leçon quotidienne payante. Le code READER accorde 20 % de réduction, renouvellements inclus.',
    ),
  }
  function recipe(
    slug: string,
    title: string,
    summary: string,
    example: string,
    setup: string,
    welcome: string,
    ...rules: Rule[]
  ): Recipe {
    return {
      slug,
      business: models[slug],
      title,
      summary,
      example,
      setup,
      kinds: rules.map(([kind]) => kind),
      build() {
        const steps = rules.map(([kind, patch]) => ({ ...block(kind, locale), ...patch }))
        for (const step of steps)
          if (step.requires === 'membership' || step.requires === 'purchase')
            step.requires = steps.find(
              (s) => s.kind === (step.requires === 'purchase' ? 'shop' : 'member'),
            )!.id
        return scenario.parse({ name: title, locale, welcome, steps, guided: true })
      },
    }
  }
  return [
    recipe(
      'crypto-price-alert',
      t('Crypto Price Alert Bot', 'Bot d’alerte crypto'),
      t(
        'Notify subscribers when Bitcoin crosses a price in USD. Repeated quotes above the threshold stay silent.',
        'Prévenez vos abonnés quand le bitcoin franchit un seuil en dollars. Les cours suivants au-dessus du seuil restent silencieux.',
      ),
      t(
        'Send /start and trigger BTC twice. Only one alert arrives.',
        'Envoyez /start et déclenchez BTC deux fois. Une seule alerte arrive.',
      ),
      t(
        'Choose a symbol and threshold. The live runner reads USD quotes from CoinGecko. It has no trading permissions.',
        'Choisissez un symbole et un seuil. Le moteur lit les cours USD sur CoinGecko sans passer d’ordres.',
      ),
      t(
        'Tracking the market in USD. Send /stop to unsubscribe.',
        'Suivi des cours en USD activé. Envoyez /stop pour vous désabonner.',
      ),
      [
        'crypto',
        {
          key: 'BTC',
          amount: 70000,
          below: false,
          text: t(
            '{key} crossed your threshold at ${value}.',
            '{key} a franchi votre seuil à {value} $.',
          ),
        },
      ],
      [
        'reply',
        {
          key: '/help',
          text: t(
            'One alert per crossing. Use /stop to pause and /start to subscribe again.',
            'Une alerte par franchissement. /stop met en pause et /start réactive le suivi.',
          ),
        },
      ],
    ),
    recipe(
      'ai-customer-support',
      t('AI Customer Support Bot', 'Bot de support client IA'),
      t(
        'Answer routine questions and let customers open a ticket for a human when an issue needs investigation.',
        'Répondez aux questions courantes et laissez les clients ouvrir un ticket pour votre équipe.',
      ),
      t(
        'Ask a question, then send /ticket Missing parcel.',
        'Posez une question, puis envoyez /ticket Colis manquant.',
      ),
      t(
        'Add store policies to the assistant instructions and configure your own AI provider. Review tickets in local records.',
        'Ajoutez vos conditions aux instructions IA et configurez votre fournisseur. Consultez les tickets dans les données locales.',
      ),
      t(
        'How can we help? Type a question or /ticket followed by a short description. Never share passwords.',
        'Comment vous aider ? Posez une question ou envoyez /ticket suivi du problème. Ne partagez aucun mot de passe.',
      ),
      [
        'assistant',
        {
          text: t(
            'You support a shop. Orders typically ship within two working days. For order-specific requests or anything unclear, suggest /ticket followed by a description. Never request credentials or promise a refund.',
            'Vous aidez les clients d’une boutique. Expédition habituelle sous deux jours ouvrés. En cas de doute ou pour une commande précise, proposez /ticket suivi du problème. Ne demandez aucun identifiant et ne promettez aucun remboursement.',
          ),
        },
      ],
      [
        'support',
        {
          key: '/ticket',
          text: t(
            'Your request was recorded for review.',
            'Votre demande a été enregistrée pour examen.',
          ),
        },
      ],
    ),
    recipe(
      'lead-generation',
      t('Lead Generation Bot', 'Bot de collecte de prospects'),
      t(
        'Collect project briefs from interested clients with an explicit contact command and an editable privacy notice.',
        'Recueillez les besoins de vos prospects via une commande de contact et une notice de confidentialité personnalisable.',
      ),
      t(
        'Send /privacy, then /contact Portfolio redesign.',
        'Envoyez /privacy puis /contact Refonte de portfolio.',
      ),
      t(
        'Adapt the notice, retention period and reply process to your business. Review submitted briefs locally.',
        'Adaptez la notice, la durée de conservation et le suivi à votre activité. Consultez les demandes en local.',
      ),
      t(
        'Looking for a quote? Read /privacy, then send /contact with your project and preferred contact method.',
        'Besoin d’un devis ? Lisez /privacy puis envoyez /contact avec le projet et votre moyen de contact préféré.',
      ),
      [
        'lead',
        {
          key: '/contact',
          questions: [
            t('What do you need?', 'Quel est votre projet ?'),
            t('Timeline? | This month | Later', 'Délai ? | Ce mois | Plus tard'),
            t('How should we contact you?', 'Comment vous contacter ?'),
          ],
          text: t('Thanks, your brief has been saved.', 'Merci, votre demande a été enregistrée.'),
        },
      ],
      [
        'reply',
        {
          key: '/privacy',
          text: t(
            'Your message and chat ID are saved for follow-up. Send only the details needed for a quote.',
            'Votre message et votre identifiant de discussion sont enregistrés pour le suivi du devis. Limitez les informations au nécessaire.',
          ),
        },
      ],
    ),
    recipe(
      'paid-telegram-community',
      t('Paid Telegram Community Bot', 'Bot de communauté Telegram payante'),
      t(
        'Sell a 30-day pass with Telegram Stars. Unlock a members-only resource and restrict it again when the pass expires.',
        'Vendez un accès de 30 jours en Telegram Stars. Réservez une ressource aux membres pendant la durée du pass.',
      ),
      t(
        'Try /vault, pay with the simulated /premium invoice, retry /vault and expire the pass.',
        'Essayez /vault, simulez le paiement de /premium, réessayez /vault et faites expirer le pass.',
      ),
      t(
        'Set a Stars amount, edit the members-only reply and configure PAYMENT_SUPPORT before going live. This example gates a bot command.',
        'Définissez le montant en Stars, le contenu réservé et PAYMENT_SUPPORT avant le lancement. Ce modèle protège une commande du bot.',
      ),
      t(
        'Join the club for exclusive workshops. Renews automatically every 30 days until cancelled.',
        'Rejoignez le club pour accéder aux ateliers. Renouvellement automatique tous les 30 jours jusqu’à résiliation.',
      ),
      [
        'member',
        {
          key: '/premium',
          amount: 125,
          text: t('Pass activated. Open the member workshop.', 'Pass activé. Ouvrez l’atelier membre.'),
        },
      ],
      [
        'reply',
        {
          key: '/vault',
          requires: 'membership',
          text: t(
            'Member workshop · Friday at 16:00 UTC. Bring your first prototype.',
            'Atelier membre · Vendredi à 16 h UTC. Apportez votre premier prototype.',
          ),
        },
      ],
    ),
    recipe(
      'appointment-booking',
      t('Appointment Booking Bot', 'Bot de prise de rendez-vous'),
      t(
        'Accept a time slot by command. The first request reserves it and repeated requests for the same text are declined.',
        'Enregistrez un créneau par commande. Une première demande le réserve et les demandes identiques sont refusées.',
      ),
      t(
        'Send /book MON-10 twice to check duplicate protection.',
        'Envoyez /book LUN-10 deux fois pour vérifier le contrôle des doublons.',
      ),
      t(
        'Publish your slot codes and time zone. Only the listed codes are accepted. Duplicate requests are rejected. There is no calendar sync.',
        'Publiez les codes de créneau et le fuseau horaire. Seuls les codes proposés sont acceptés, sans doublons ni synchronisation externe.',
      ),
      t(
        'Book a consultation. See /slots, then send /book and your slot code.',
        'Réservez un entretien. Consultez /slots puis envoyez /book et le code du créneau.',
      ),
      [
        'booking',
        {
          key: '/book',
          questions: [
            t('Choose a UTC slot | MON-10 | TUE-14', 'Choisissez un créneau UTC | LUN-10 | MAR-14'),
          ],
          text: t('Reservation saved for {text}.', 'Réservation enregistrée pour {text}.'),
        },
      ],
      [
        'reply',
        {
          key: '/slots',
          text: t(
            'Example slots in UTC · MON-10, TUE-14. Send /book MON-10.',
            'Exemples en UTC · LUN-10, MAR-14. Envoyez /book LUN-10.',
          ),
        },
      ],
    ),
    recipe(
      'ecommerce-stock-alert',
      t('E-commerce Stock Alert Bot', 'Bot d’alerte de stock e-commerce'),
      t(
        'Send a restock notice when a product becomes available again. Keep buyers informed without repeating the same alert.',
        'Prévenez les acheteurs dès le retour en stock d’un produit et évitez les alertes répétées.',
      ),
      t(
        'Send /start, trigger desk_01 and open /store.',
        'Envoyez /start, déclenchez desk_01 puis ouvrez /store.',
      ),
      t(
        'Set source in CONNECTORS_JSON to an HTTPS endpoint returning {"desk_01":3}. Replace the store URL and product key.',
        'Renseignez source dans CONNECTORS_JSON avec une URL HTTPS qui renvoie {"desk_01":3}. Remplacez le lien boutique et la référence.',
      ),
      t(
        'You will hear when the desk is back in stock. /stop to unsubscribe.',
        'Vous serez prévenu au retour du bureau en stock. /stop pour vous désabonner.',
      ),
      [
        'stock',
        {
          key: 'desk_01',
          amount: 0,
          below: false,
          text: t(
            'Back in stock · {value} available. See /store.',
            'De retour en stock · {value} disponibles. Voir /store.',
          ),
        },
      ],
      ['reply', { key: '/store', text: 'https://example.com/desk' }],
    ),
    recipe(
      'rss-news',
      t('RSS / News Bot', 'Bot RSS et actualités'),
      t(
        'Forward the latest item from an RSS or Atom feed to subscribers. Skip successive polls of the same headline and link.',
        'Transmettez le dernier article d’un flux RSS ou Atom aux abonnés. Ignorez les relevés consécutifs du même article.',
      ),
      t(
        'Send /start and trigger the sample article. Try it again to check deduplication.',
        'Envoyez /start puis déclenchez deux fois l’article de démonstration pour tester le dédoublonnage.',
      ),
      t(
        'Set rss in CONNECTORS_JSON to the public HTTPS feed URL. Check your rights to redistribute its content.',
        'Renseignez rss dans CONNECTORS_JSON avec l’URL HTTPS publique du flux. Vérifiez vos droits de rediffusion.',
      ),
      t(
        'News updates enabled. Send /stop to unsubscribe.',
        'Actualités activées. Envoyez /stop pour vous désabonner.',
      ),
      ['rss', { key: 'feed', text: t('Just published · {text}', 'À lire · {text}') }],
    ),
    recipe(
      'product-price-tracker',
      t('Product Price Tracker', 'Suivi de prix produit'),
      t(
        'Watch an item for a price drop. Alert followers when it first goes below their target.',
        'Surveillez une baisse de prix et avertissez vos abonnés au passage sous le prix cible.',
      ),
      t(
        'Send /start and trigger camera to see the price drop.',
        'Envoyez /start et déclenchez camera pour simuler la baisse.',
      ),
      t(
        'Set source in CONNECTORS_JSON to an HTTPS endpoint returning {"camera":89}. Keep the threshold and source in the same currency.',
        'Définissez source dans CONNECTORS_JSON avec une URL HTTPS qui renvoie {"camera":89}. Utilisez la même devise pour le seuil et la source.',
      ),
      t(
        'Price tracking enabled. Send /stop to unsubscribe.',
        'Suivi des prix activé. Envoyez /stop pour vous désabonner.',
      ),
      [
        'price',
        {
          key: 'camera',
          amount: 99,
          below: true,
          text: t(
            'Price drop · {key} now costs €{value}.',
            'Baisse de prix · {key} coûte désormais {value} €.',
          ),
        },
      ],
    ),
    recipe(
      'affiliate-marketing',
      t('Affiliate Marketing Bot', 'Bot de marketing affilié'),
      t(
        'Share a disclosed partner offer and give members a personal referral link to invite other buyers.',
        'Partagez une offre partenaire avec mention d’affiliation et donnez à chaque membre un lien de parrainage.',
      ),
      t(
        'Send /deal and /invite to preview both links.',
        'Envoyez /deal puis /invite pour tester les deux liens.',
      ),
      t(
        'Replace the example URL with your approved affiliate link. The runner records bot referrals. Your partner tracks transactions.',
        'Remplacez l’URL d’exemple par votre lien affilié. Le moteur enregistre les parrainages du bot. Votre partenaire suit les transactions.',
      ),
      t(
        'Explore /deal or send /invite to share this bot.',
        'Découvrez /deal ou envoyez /invite pour partager le bot.',
      ),
      [
        'deal',
        {
          key: '/deal',
          text: t(
            'Affiliate link · We may earn a commission on purchases. https://example.com/offer',
            'Lien affilié · Vos achats peuvent nous rapporter une commission. https://example.com/offer',
          ),
        },
      ],
      ['referral', { key: '/invite', text: t('Invite a friend · {link}', 'Invitez un ami · {link}') }],
    ),
    recipe(
      'ai-faq',
      t('AI FAQ Bot', 'Bot FAQ avec IA'),
      t(
        'Combine fixed answers for common questions with a conversational assistant for free-form questions.',
        'Combinez des réponses fixes aux questions fréquentes avec un assistant pour les demandes en langage naturel.',
      ),
      t(
        'Try /hours, /returns and a free-form question.',
        'Testez /hours, /returns puis une question libre.',
      ),
      t(
        'Configure an AI key and keep the instructions in sync with your fixed answers. Verify responses before sharing.',
        'Ajoutez une clé IA et gardez les consignes cohérentes avec vos réponses fixes. Vérifiez les réponses avant diffusion.',
      ),
      t(
        'Ask a question or use /hours and /returns.',
        'Posez une question ou utilisez /hours et /returns.',
      ),
      [
        'reply',
        {
          key: '/hours',
          text: t('Monday to Friday, 09:00–17:00 UTC.', 'Du lundi au vendredi de 9 h à 17 h UTC.'),
        },
      ],
      [
        'reply',
        {
          key: '/returns',
          text: t(
            'Send your order number to the shop by email to request a return.',
            'Pour un retour, envoyez votre numéro de commande à la boutique par e-mail.',
          ),
        },
      ],
      [
        'assistant',
        {
          text: t(
            'Answer only from these facts. Opening hours are Mon–Fri 09:00–17:00 UTC. Returns start by emailing the shop an order number. For other questions say you do not know.',
            'Utilisez uniquement ces informations. Ouvert du lundi au vendredi de 9 h à 17 h UTC. Pour un retour, envoyez le numéro de commande à la boutique par e-mail. Sinon indiquez que vous ne savez pas.',
          ),
        },
      ],
    ),
    recipe(
      'premium-alerts',
      t('Premium Alerts Bot', 'Bot d’alertes premium'),
      t(
        'Show a sample and let members try Bitcoin price alerts before subscribing.',
        'Affichez un exemple et laissez les membres essayer les alertes Bitcoin avant de s’abonner.',
      ),
      t(
        'Use /sample, /trial premium and trigger BTC twice. Expire the trial to test the paywall.',
        'Essayez /sample, /trial premium et déclenchez BTC deux fois. Expirez l’essai pour tester le blocage.',
      ),
      t(
        'Choose a threshold, set your terms and add a payment support contact. CoinGecko provides prices.',
        'Réglez le seuil, les conditions et le contact de paiement. CoinGecko fournit les cours.',
      ),
      t(
        'See /sample. Start a free trial with /trial premium or subscribe with /premium.',
        'Exemple avec /sample. Essai gratuit avec /trial premium ou abonnement avec /premium.',
      ),
      [
        'member',
        {
          key: '/premium',
          amount: 150,
          offer: { trialDays: 3 },
          text: t(
            'Your alerts are active. Send /start to follow prices.',
            'Vos alertes sont actives. Envoyez /start pour suivre les prix.',
          ),
        },
      ],
      [
        'reply',
        {
          key: '/sample',
          text: t('Example alert · BTC crossed your threshold.', 'Exemple · BTC a franchi votre seuil.'),
        },
      ],
      ['crypto', { key: 'BTC', amount: 70000, requires: 'membership' }],
    ),
    recipe(
      'ai-saas',
      t('AI SaaS Bot', 'Bot SaaS IA'),
      t(
        'Offer a writing assistant with free daily replies and prepaid usage.',
        'Proposez un assistant de rédaction avec des réponses gratuites et des crédits prépayés.',
      ),
      t(
        'Ask three questions, buy a pack with /credits and check /balance after the next reply.',
        'Posez trois questions, achetez un pack avec /credits et vérifiez /balance après la réponse suivante.',
      ),
      t(
        'Set your AI key and support contact. The simulator never calls an AI service.',
        'Configurez la clé IA et le support. Le simulateur ne contacte aucun service IA.',
      ),
      t(
        'Send a sentence to rewrite. Two edits are free each day. Add 20 more for 100 Stars.',
        'Envoyez une phrase à reformuler. Deux corrections sont offertes par jour. Ajoutez-en 20 pour 100 Stars.',
      ),
      [
        'shop',
        {
          key: '/credits',
          amount: 100,
          offer: { credits: 20 },
          text: t('Credit pack', 'Pack de crédits'),
        },
      ],
      [
        'assistant',
        {
          text: t(
            'Improve the clarity of the submitted text. Return one revised paragraph.',
            'Améliore la clarté du texte reçu. Renvoie un paragraphe révisé.',
          ),
          requires: 'purchase',
          meter: { free: 2, cost: 1, daily: 100 },
        },
      ],
    ),
    recipe(
      'digital-products',
      t('Digital Products Store', 'Boutique numérique'),
      t(
        'Sell a launch checklist in Stars with a public preview and permanent access.',
        'Vendez une checklist de lancement en Stars avec un extrait gratuit et un accès permanent.',
      ),
      t(
        'Use /preview, /buy and /guide. Reopen /guide after payment.',
        'Testez /preview, /buy et /guide. Rouvrez /guide après le paiement.',
      ),
      t(
        'Replace the checklist with your original content. Add purchase terms and payment support.',
        'Remplacez la checklist par votre contenu original. Ajoutez vos conditions et le support de paiement.',
      ),
      t(
        'Preview the guide for free. Buy once, then reopen it anytime.',
        'Découvrez un extrait gratuit. Achetez le guide une fois, puis consultez-le à volonté.',
      ),
      [
        'shop',
        {
          key: '/buy',
          amount: 80,
          text: t(
            'Your checklist is ready. Open the guide.',
            'Votre checklist est prête. Ouvrez le guide.',
          ),
        },
      ],
      [
        'reply',
        {
          key: '/preview',
          text: t(
            'First step · Identify one problem your bot solves.',
            'Première étape · Identifiez un problème que résout votre bot.',
          ),
        },
      ],
      [
        'reply',
        {
          key: '/guide',
          requires: 'purchase',
          text: t(
            'Launch checklist · Define an audience. Test /start. Try a refund. Prepare support. Monitor the first 10 sessions.',
            'Checklist · Définir une cible. Tester /start. Vérifier un remboursement. Préparer le support. Suivre les 10 premières sessions.',
          ),
        },
      ],
    ),
    recipe(
      'subscription-content',
      t('Subscription Content Bot', 'Bot de contenu sur abonnement'),
      t(
        'Offer public reading samples and schedule a lesson for paying readers.',
        'Proposez des extraits et programmez une leçon pour les lecteurs abonnés.',
      ),
      t(
        'Try /sample, /read READER and the scheduled event. Expire access and try again.',
        'Essayez /sample, /read READER et la publication programmée. Expirez l’accès et réessayez.',
      ),
      t(
        'Set a UTC time and update your lesson before each publication. Configure payment support.',
        'Fixez une heure UTC et actualisez le contenu avant chaque envoi. Configurez le support.',
      ),
      t(
        'Read /sample. Subscribe with /read READER for 20% off each period. Share with /invite.',
        'Lisez /sample. Abonnez-vous avec /read READER pour économiser 20 % par période. Invitez avec /invite.',
      ),
      [
        'member',
        {
          key: '/read',
          amount: 200,
          offer: { promo: { code: 'READER', percent: 20 }, commission: 10 },
          text: t(
            'Your next lesson arrives at 09:00 UTC.',
            'Votre prochaine leçon arrivera à 09 h UTC.',
          ),
        },
      ],
      [
        'reply',
        {
          key: '/sample',
          text: t(
            'Sample · Start your message with the reader’s question.',
            'Extrait · Commencez par la question du lecteur.',
          ),
        },
      ],
      [
        'schedule',
        {
          key: '09:00',
          requires: 'membership',
          text: t(
            'Today’s exercise · Write your first paragraph in 25 words.',
            'Exercice du jour · Rédigez votre introduction en 25 mots.',
          ),
        },
      ],
      [
        'referral',
        {
          key: '/invite',
          text: t(
            'Invite a reader · I may receive a share of purchases. {link}',
            'Invitez un lecteur · Je peux recevoir une part des achats. {link}',
          ),
        },
      ],
    ),
    ...builders.map((id): Recipe => {
      const sample = studioPreset(id, locale)
      const store = sample.steps.some((s) => s.store),
        book = sample.steps.some((s) => s.calendar)
      const example = store
        ? t(
            'Choose an item and quantity. Try HELLO in the cart, then select pickup.',
            'Choisissez un article et sa quantité. Essayez HELLO au panier puis sélectionnez le retrait.',
          )
        : book
          ? t(
              'Choose a service and a day. Confirm, then move the booking in My activity.',
              'Choisissez une prestation et un jour. Confirmez puis déplacez la réservation dans Mes demandes.',
            )
          : id === 'online-course'
            ? t(
                'Read lesson one and send a practice headline.',
                'Lisez la première leçon et proposez un titre.',
              )
            : t(
                'Ask how to plan two tasks. AI replies are simulated here.',
                'Demandez comment organiser deux tâches. Réponse IA simulée ici.',
              )
      const setup = store
        ? t(
            'Replace the sample menu, taxes-inclusive prices, currency, quantities and delivery terms. Collect payment in person.',
            'Remplacez les exemples, prix TTC, devise, stocks et conditions de livraison. Paiement sur place.',
          )
        : book
          ? t(
              'Set your services, business hours, time zone and days off. Test before taking reservations.',
              'Réglez prestations, horaires, fuseau et fermetures. Testez avant de prendre des rendez-vous.',
            )
          : id === 'online-course'
            ? t(
                'Add your course content and check student responses in the inbox.',
                'Ajoutez vos contenus et consultez les exercices dans la boîte de réception.',
              )
            : t(
                'Connect an AI provider and set your assistant instructions.',
                'Connectez un fournisseur IA et adaptez les consignes.',
              )
      return {
        slug: id,
        title: sample.name,
        summary: sample.welcome,
        example,
        setup,
        kinds: sample.steps.map((s) => s.kind),
        build: () => scenario.parse(studioPreset(id, locale)),
        ...(store || book
          ? {
              business: store
                ? t(
                    'Take physical orders with payment on handover.',
                    'Commandes physiques avec paiement à la remise.',
                  )
                : t(
                    'Offer services and collect payment at the appointment.',
                    'Proposez vos services avec règlement sur place.',
                  ),
            }
          : {}),
      }
    }),
  ]
}
