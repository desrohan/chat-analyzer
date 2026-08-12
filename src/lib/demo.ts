import type { Conversation, UnifiedMessage } from '@/types'

/** Deterministic-ish seeded RNG so the demo feels stable between reloads. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const YOU = 'You'
const THEM = 'Rhea 🌸'

const YOU_LINES = [
  'good morning!! ☀️ did you sleep well',
  'hahaha stop 😂 that reel was so funny',
  'ok but guess what happened at work today',
  'you were so right about that show, episode 4 broke me',
  'sending you the playlist rn 🎧',
  'https://open.spotify.com/playlist/demo-mix',
  'do you want to grab dinner this weekend?',
  'i miss you already 🥺',
  'look at this 😂 https://www.tiktok.com/@demo/video/123',
  'you look so pretty in your story today 😍',
  'sorry i fell asleep last night 😴 my bad',
  'what time are you free tomorrow?',
  'this made me think of you ✨',
  'ok ok hear me out… road trip in december?',
  'i am so tired today ugh',
  'you always know how to make me smile 🥰',
  'wait seriously?? tell me everything',
  'that is actually the worst thing i have ever heard 😭',
  'i love you, goodnight ❤️',
  'did you eat yet? don\'t skip lunch again',
  'holy shit we won!! 🎉',
  'thinking about our first date 🥹',
  'you are literally my favorite person',
]

const THEM_LINES = [
  'morning sunshine ☀️ i dreamed about the beach again',
  'LMAOOO 🤣 i sent that to you five minutes ago',
  'no way. tell me EVERYTHING',
  'i told you!! episode 5 is even better',
  'omg yes finally 🙌 sending you mine too',
  'https://youtube.com/watch?v=demo-song this song is so us',
  'yes!! friday? i know the perfect place ❤️',
  'miss you more 🥺 come back soon',
  'i can\'t stop watching this 😂😂',
  'stoppp 🙈 you\'re the beautiful one 😘',
  'it\'s okay baby, you needed the sleep ❤️',
  'after 6? i have class until 5',
  'this is literally us ✨',
  'DECEMBER ROAD TRIP YES 😍 where are we going?',
  'drink some water and rest okay? 💧',
  'that is the sweetest thing anyone has said to me 🥰',
  'okay so basically it was a disaster 😭 but funny',
  'i hate when that happens, are you okay?',
  'i love you more. sleep well ❤️❤️',
  'i ate!! stop worrying about me 😤❤️',
  'WE ACTUALLY WON i\'m screaming 🎉🎉',
  'best day of my life, hands down 🥹',
  'and you are mine, always 💕',
]

export function generateDemoConversation(): Conversation {
  const rand = mulberry32(20260811)
  const messages: UnifiedMessage[] = []
  const now = Date.now()
  const DAY = 86_400_000
  const daysBack = 320

  for (let day = daysBack; day >= 0; day--) {
    // dry spells around day 200 (9 days) and day 60 (5 days)
    if ((day <= 210 && day > 201) || (day <= 65 && day > 60)) continue
    // some random quiet days
    if (rand() < 0.12) continue

    const baseTs = now - day * DAY
    const msgCount = 4 + Math.floor(rand() * 26)
    let lastSender = rand() < 0.5 ? YOU : THEM
    let cursor = baseTs + (8 + rand() * 3) * 3_600_000 // start 8–11am

    for (let i = 0; i < msgCount; i++) {
      // who speaks? switching probability ~0.55, creating double texts
      const sender = rand() < 0.55 ? (lastSender === YOU ? THEM : YOU) : lastSender
      // reply latency: you ~8min avg, them ~14min avg, with late-night bias
      const gapMin = sender === YOU ? 2 + rand() * 14 : 4 + rand() * 24
      cursor += gapMin * 60_000 * (0.3 + rand())
      if (cursor > baseTs + DAY - 3_600_000) break

      const lines = sender === YOU ? YOU_LINES : THEM_LINES
      const text = lines[Math.floor(rand() * lines.length)]
      const type: UnifiedMessage['type'] = text.startsWith('http') ? 'link' : 'text'
      messages.push({ sender, timestamp: Math.floor(cursor), type, text })
      // occasional reactions
      if (rand() < 0.12 && messages.length > 1) {
        messages[messages.length - 1].reactions = [
          { actor: sender === YOU ? THEM : YOU, emoji: '❤️' },
        ]
      }
      lastSender = sender
    }
  }

  messages.sort((a, b) => a.timestamp - b.timestamp)
  return {
    id: 'demo',
    title: `${THEM}`,
    platform: 'instagram',
    participants: [THEM, YOU],
    messages,
  }
}

/** A second demo chat so compare/switching feels real. */
export function generateDemoGroup(): Conversation {
  const rand = mulberry32(42)
  const people = ['You', 'Dev', 'Ananya', 'Kabir']
  const filler = [
    'who\'s in for saturday?', 'i\'m so tired of this assignment 😩',
    'check this out https://www.youtube.com/watch?v=demo', 'lollll 😂',
    'can someone send the notes?', 'happy birthday!! 🎂🎉',
    'omw', 'this group is dead 😴', 'plans for tonight?',
    'the professor cancelled class 🙌', 'send memes', 'good luck everyone ❤️',
  ]
  const now = Date.now()
  const DAY = 86_400_000
  const messages: UnifiedMessage[] = []
  for (let day = 90; day >= 0; day--) {
    if (rand() < 0.35) continue
    const n = 3 + Math.floor(rand() * 15)
    let cursor = now - day * DAY + 9 * 3_600_000
    let last = people[Math.floor(rand() * people.length)]
    for (let i = 0; i < n; i++) {
      const sender = rand() < 0.6 ? people[Math.floor(rand() * people.length)] : last
      cursor += (5 + rand() * 40) * 60_000
      const text = filler[Math.floor(rand() * filler.length)]
      messages.push({
        sender,
        timestamp: Math.floor(cursor),
        type: text.startsWith('http') ? 'link' : 'text',
        text,
      })
      last = sender
    }
  }
  messages.sort((a, b) => a.timestamp - b.timestamp)
  return {
    id: 'demo-group',
    title: 'College Chaos 🎓',
    platform: 'whatsapp',
    participants: people,
    messages,
  }
}
