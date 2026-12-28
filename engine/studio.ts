import { block, type Locale } from './catalog'
import type { Flow, Step } from './index'
import type { Calendar, Catalog } from './journeys'

export const builders = [
  'appointment-booking',
  'restaurant',
  'ecommerce-store',
  'beauty-salon',
  'barber-shop',
  'fitness-coach',
  'online-course',
  'language-tutor',
  'personal-ai-assistant',
] as const
export type Blueprint = (typeof builders)[number]
export function sampleStore(fr: boolean, food: boolean): Catalog {
  const lines = food
    ? ([
        [
          'Pizza',
          'Margherita',
          '26 cm',
          1250,
          fr ? 'Tomates, basilic et mozzarella' : 'Tomato, basil and mozzarella',
        ],
        ['Pizza', 'Margherita', '32 cm', 1590, fr ? 'Format à partager' : 'Made for sharing'],
        [
          fr ? 'Boissons' : 'Drinks',
          fr ? 'Citronnade' : 'House lemonade',
          '33 cl',
          390,
          fr ? 'Citron et menthe fraîche' : 'Lemon and fresh mint',
        ],
      ] as const)
    : ([
        [
          fr ? 'Papeterie' : 'Stationery',
          fr ? 'Carnet de voyage' : 'Travel journal',
          fr ? 'Bleu' : 'Blue',
          1800,
          fr ? '96 pages, papier recyclé' : '96 pages, recycled paper',
        ],
        [
          fr ? 'Papeterie' : 'Stationery',
          fr ? 'Carnet de voyage' : 'Travel journal',
          fr ? 'Sable' : 'Sand',
          1800,
          fr ? '96 pages, papier recyclé' : '96 pages, recycled paper',
        ],
        [
          fr ? 'Accessoires' : 'Accessories',
          fr ? 'Sac en toile' : 'Canvas tote',
          '38 × 42 cm',
          2400,
          fr ? 'Coton naturel' : 'Natural cotton',
        ],
      ] as const)
  return {
    currency: 'EUR',
    fulfilment: 'both',
    delivery: 300,
    coupon: { code: 'HELLO', percent: 10 },
    products: lines.map(([category, name, variant, price, description], i) => ({
      id: crypto.randomUUID(),
      category,
      name,
      variant,
      price,
      stock: 20,
      sale: i === 2 ? 10 : 0,
      description,
    })),
  }
}
export function sampleCalendar(fr: boolean, id: Blueprint = 'appointment-booking'): Calendar {
  const names =
    id === 'appointment-booking'
      ? fr
        ? ['Premier entretien', 'Consultation', 'Suivi']
        : ['First meeting', 'Consultation', 'Follow-up']
      : id === 'barber-shop'
        ? fr
          ? ['Coupe', 'Barbe', 'Coupe et barbe']
          : ['Haircut', 'Beard trim', 'Cut and beard']
        : id === 'fitness-coach'
          ? fr
            ? ['Bilan sportif', 'Coaching individuel', 'Séance duo']
            : ['Fitness check-in', 'Personal training', 'Duo session']
          : id === 'language-tutor'
            ? fr
              ? ['Test de niveau', 'Conversation', 'Préparation orale']
              : ['Level check', 'Conversation', 'Exam practice']
            : fr
              ? ['Coupe', 'Brushing', 'Coloration']
              : ['Haircut', 'Blow dry', 'Colour']
  return {
    zone: fr ? 'Europe/Paris' : 'Europe/London',
    open: '10:00',
    close: '18:00',
    days: [1, 2, 3, 4, 5, 6],
    interval: 30,
    horizon: 14,
    reminder: 120,
    people: id === 'language-tutor' || id === 'fitness-coach' ? ['Alex'] : ['Alex', 'Sam'],
    closed: [],
    services: names.map((name, i) => ({ name, minutes: [30, 45, 90][i] })),
  }
}
export function studioPreset(id: Blueprint, locale: Locale): Flow {
  const fr = locale === 'fr',
    t = (en: string, f: string) => (fr ? f : en)
  const names = {
    'appointment-booking': t('Appointment Booking Bot', 'Bot de prise de rendez-vous'),
    restaurant: t('Restaurant & Food Ordering', 'Restaurant et commandes'),
    'ecommerce-store': t('E-commerce Store', 'Boutique en ligne'),
    'barber-shop': t('Barber Shop', 'Barbier'),
    'beauty-salon': t('Beauty Salon', 'Salon de beauté'),
    'fitness-coach': t('Fitness Coach', 'Coach sportif'),
    'language-tutor': t('Language Tutor', 'Professeur de langues'),
    'online-course': t('Online Course', 'Cours en ligne'),
    'personal-ai-assistant': t('Personal AI Assistant', 'Assistant IA personnel'),
  }
  const steps: Step[] = []
  const add = (kind: Step['kind'], data: Partial<Step>) =>
    steps.push({ ...block(kind, locale), ...data })
  let welcome = t(
    'Pick a service, a day and a time. You can change your appointment here at any time.',
    'Choisissez la prestation, le jour et l’heure. Vous pourrez modifier votre rendez-vous ici.',
  )
  if (id === 'restaurant' || id === 'ecommerce-store') {
    const food = id === 'restaurant'
    welcome = food
      ? t(
          'What would you like to eat? Pick up your order or have it delivered. Pay when you receive it.',
          'Une petite faim ? Commandez à emporter ou en livraison. Payez à la remise.',
        )
      : t(
          'Explore the collection. Pay on pickup or delivery.',
          'Découvrez la collection. Réglez à la remise.',
        )
    add('lead', {
      key: '/shop',
      button: food ? t('See the menu', 'Voir la carte') : t('Browse products', 'Voir les articles'),
      store: sampleStore(fr, food),
      text: t('Your order has been received.', 'Votre commande a bien été reçue.'),
    })
  } else if (id === 'online-course') {
    welcome = t(
      'Learn to write a headline in two short exercises.',
      'Apprenez à écrire un titre en deux exercices.',
    )
    add('reply', {
      button: t('Lesson 1', 'Leçon 1'),
      key: '/lesson',
      text: t(
        'Lead with a result. Replace “Calendar software” with “Book your first client call in two taps”. Try the exercise next.',
        'Commencez par un résultat. Remplacez « Logiciel de planning » par « Réservez un appel en deux clics ». Passez à l’exercice.',
      ),
    })
    add('lead', {
      button: t('Practice', 'Exercice'),
      key: '/practice',
      questions: [
        t('Who is your audience?', 'À qui vous adressez-vous ?'),
        t('What outcome can you offer?', 'Quel résultat proposez-vous ?'),
        t('Write your headline.', 'Écrivez votre titre.'),
      ],
      text: t(
        'Saved. Check whether a new reader can tell what they get from your headline.',
        'Titre enregistré. Vérifiez si un lecteur comprend ce qu’il va obtenir.',
      ),
    })
  } else if (id === 'personal-ai-assistant') {
    welcome = t(
      'Tell me what you need to get done today. I’ll help you pick a first step.',
      'Que voulez-vous accomplir aujourd’hui ? Je vous aide à choisir une première étape.',
    )
    add('assistant', {
      text: t(
        'Help plan the day. Ask one clarifying question if needed, then give three concrete steps. Never claim to run errands or change calendars.',
        'Aide à organiser la journée. Pose une question utile si nécessaire puis propose trois actions. Ne prétends jamais modifier un agenda ou agir à la place du client.',
      ),
    })
  } else {
    add('booking', {
      calendar: sampleCalendar(fr, id),
      key: '/book',
      text: t('Booking confirmed', 'Réservation confirmée'),
    })
    if (id === 'language-tutor' || id === 'fitness-coach')
      add('lead', {
        key: '/goals',
        button: t('Share my goals', 'Mes objectifs'),
        questions: [
          t('What is your goal?', 'Quel est votre objectif ?'),
          t(
            'Current level?|Beginner|Intermediate|Advanced',
            'Niveau actuel ?|Débutant|Intermédiaire|Avancé',
          ),
        ],
        text: t(
          'Thanks. You can book a session now.',
          'Merci. Vous pouvez maintenant réserver votre séance.',
        ),
      })
  }
  add('support', {
    key: '/support',
    questions: [t('How can we help?', 'Comment pouvons-nous vous aider ?')],
    button: t('Contact us', 'Nous contacter'),
    text: t('Message received. Thank you.', 'Message reçu. Merci.'),
  })
  return {
    name: names[id],
    welcome,
    locale,
    steps,
    guided: true,
    sample: id !== 'personal-ai-assistant',
  }
}
export function detectPreset(p: string): Blueprint | undefined {
  const list: [Blueprint, RegExp][] = [
    ['restaurant', /restaurant|pizza|food order|traiteur|pizzeria|sandwicherie/i],
    ['barber-shop', /barbier|barber/i],
    ['beauty-salon', /salon|beaut[yé]|coiffeur/i],
    ['fitness-coach', /fitness|coach sportif/i],
    ['language-tutor', /language tutor|cours de langue/i],
    ['online-course', /online course|cours en ligne/i],
    ['ecommerce-store', /physical (store|products)|boutique physique/i],
    ['personal-ai-assistant', /personal (ai )?assistant|assistant (ia )?personnel/i],
  ]
  return list.find(([, re]) => re.test(p))?.[0]
}
