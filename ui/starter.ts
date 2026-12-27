import { block, scenario, template, type Flow } from '../engine'

export function blankBot(fr: boolean): Flow {
  const bot = template('reply', fr ? 'fr' : 'en')
  bot.name = fr ? 'Mon premier bot' : 'My first bot'
  bot.welcome = fr ? 'Bienvenue ! Essayez /hello pour commencer.' : 'Welcome! Try /hello to get started.'
  return bot
}

// Editable examples use the same portable steps as any other project.
export function eventDesk(fr: boolean) {
  const t = (en: string, f: string) => (fr ? f : en),
    locale = fr ? 'fr' : 'en'
  return scenario.parse({
    name: 'Agent Arena',
    locale,
    welcome: t(
      '🪐 Agent Arena · Solana AI Demo Day\nPitch your agent with /apply, then reserve a demo slot with /book. This is a sample event.',
      '🪐 Agent Arena · Démo d’agents IA sur Solana\nPrésentez votre agent avec /apply puis réservez un créneau avec /book. Événement de démonstration.',
    ),
    steps: [
      {
        ...block('lead', locale),
        key: '/apply',
        questions: [
          t('What is your agent called?', 'Comment s’appelle votre agent ?'),
          t(
            'Choose a track | Research | Community | Creator tools',
            'Choisissez une catégorie | Recherche | Communauté | Création',
          ),
          t('What does it do in one sentence?', 'Que fait-il en une phrase ?'),
        ],
        text: t(
          '✅ Pitch received! Pick your demo time with /book.',
          '✅ Candidature reçue ! Choisissez votre créneau avec /book.',
        ),
      },
      {
        ...block('booking', locale),
        questions: [
          t(
            'Choose a demo slot (UTC) | 14:00 | 14:30 | 15:00',
            'Choisissez un créneau (UTC) | 14:00 | 14:30 | 15:00',
          ),
        ],
        text: t(
          '🎟️ Your demo is booked for {text} UTC. Type /tips to prepare.',
          '🎟️ Démo réservée à {text} UTC. Tapez /tips pour la préparer.',
        ),
      },
      {
        ...block('reply', locale),
        key: '/tips',
        text: t(
          'You have 90 seconds. Show the problem, run your agent live and finish with one useful result.',
          'Vous avez 90 secondes. Présentez le problème, lancez votre agent et montrez un résultat concret.',
        ),
      },
    ],
  })
}
