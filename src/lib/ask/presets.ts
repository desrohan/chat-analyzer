/**
 * Built-in questions. Each one runs several searches ("probes") instead of
 * one, so the model sees a much richer picture: for a gift, what they asked
 * for, what they love, what broke, their hobbies, their food, and so on.
 *
 * Probe queries are phrased like chat messages (not like questions) because
 * that is what the embedding model compares them against. Patterns cover
 * English plus the common Hinglish forms, since mixed-language chats are the
 * norm for many users.
 */

export type AskMode = 'gift' | 'trip' | 'freeform'

export type Probe =
  | {
      kind: 'search'
      label: string
      query: string
      keywords?: string[]
      patterns?: RegExp[]
      /** restrict patterns (and window choice) to the target person's messages */
      targetOnly?: boolean
    }
  | { kind: 'openers'; label: string }
  | { kind: 'spread'; label: string }

export interface Preset {
  id: string
  mode: AskMode
  title: string
  /** shown on the tile */
  blurb: string
  /** the question as it appears in the thread; {name} is the target person */
  question: string
  /** needs a person picked (gift) */
  needsTarget?: boolean
  probes: Probe[]
  /** total messages sent to the model */
  budget: number
}

export const GIFT_PRESET: Preset = {
  id: 'gift',
  mode: 'gift',
  title: 'Gift finder',
  blurb: 'What would they actually like? Things they asked for, and things they love.',
  question: 'What should I get {name} as a gift?',
  needsTarget: true,
  budget: 160,
  probes: [
    {
      kind: 'search',
      label: 'Things {name} said they want or wish they had',
      query: 'I really want this, I wish I had one, adding it to my wishlist, I need to buy',
      keywords: ['want', 'wish', 'wishlist', 'buy', 'cart', 'order'],
      patterns: [
        /\b(i\s+(really\s+|so\s+)?want|i\s+wish|i\s+need\s+(a|an|new|some)|wish\s*list|add(ed|ing)?\s+to\s+(my\s+)?cart|i'?d\s+love\s+(a|an|to\s+have)|dying\s+to\s+(get|try|buy)|someday\s+i'?ll\s+buy)\b/i,
        /\b(chahiye|lena\s+hai|lena\s+h|khareedna|kharidna|dila\s+do|dilwa\s+do)\b/i,
      ],
      targetOnly: true,
    },
    {
      kind: 'search',
      label: 'Things {name} loves or is obsessed with',
      query: 'I love this so much, my favourite thing, I am obsessed, I cannot stop using it',
      keywords: ['love', 'favourite', 'favorite', 'obsessed'],
      patterns: [/\b(i\s+(absolutely\s+)?love|my\s+fav(ou?rite)?|obsessed|addicted\s+to|can'?t\s+stop\s+(listening|watching|eating|wearing)|bahut\s+pasand|mast\s+hai)\b/i],
      targetOnly: true,
    },
    {
      kind: 'search',
      label: 'Things {name} lost, broke, or complained about lacking',
      query: 'my phone broke, I lost my, mine is so old, it stopped working, I ran out of',
      keywords: ['broke', 'broken', 'lost', 'old', 'cracked', 'ran out'],
      patterns: [/\b(broke|broken|lost\s+my|cracked|stopped\s+working|so\s+old|ran\s+out\s+of|need\s+a\s+new|kharab|toot\s+gaya|tut\s+gaya|kho\s+gaya|khatam)\b/i],
      targetOnly: true,
    },
    {
      kind: 'search',
      label: 'Hobbies and interests of {name}',
      query: 'I have been practising, my hobby, I started learning, going to the gym, reading a book, playing',
      keywords: ['gym', 'guitar', 'book', 'reading', 'painting', 'gaming', 'cooking', 'football', 'cricket', 'yoga', 'music', 'concert', 'anime', 'series', 'skincare', 'makeup', 'sneakers', 'plants', 'photography'],
      targetOnly: true,
    },
    {
      kind: 'search',
      label: "{name}'s favourite food, drinks and treats",
      query: 'I am craving, so hungry for, best food ever, my comfort food, coffee',
      keywords: ['coffee', 'chocolate', 'pizza', 'cake', 'sushi', 'biryani', 'boba', 'icecream', 'dessert', 'craving', 'chai', 'matcha'],
      targetOnly: true,
    },
    {
      kind: 'search',
      label: 'Links, products and posts {name} shared',
      query: 'look at this, check this out, isn’t this cute, this is so me',
      keywords: ['link', 'reel', 'amazon', 'myntra', 'flipkart', 'etsy', 'shop'],
      patterns: [/https?:\/\//i, /\b(so\s+cute|this\s+is\s+so\s+me|need\s+this|want\s+this)\b/i],
      targetOnly: true,
    },
    {
      kind: 'search',
      label: 'Experiences and places {name} wants to try',
      query: 'I want to go there someday, let us try that place, I have always wanted to see',
      keywords: ['concert', 'trip', 'visit', 'tickets', 'show', 'festival', 'class'],
      targetOnly: true,
    },
  ],
}

export const TRIP_PRESET: Preset = {
  id: 'trip',
  mode: 'trip',
  title: 'Trip planner',
  blurb: 'Where should you go together? Built from places, moods and limits in the chat.',
  question: 'If we planned a trip together, where should we go?',
  budget: 160,
  probes: [
    {
      kind: 'search',
      label: 'Places someone said they want to visit',
      query: 'I really want to go to, we should visit, my dream trip, someday let us go',
      keywords: ['trip', 'visit', 'travel', 'go', 'vacation', 'holiday', 'beach', 'mountains', 'goa', 'manali', 'europe', 'bali'],
      patterns: [/\b(want\s+to\s+go|wanna\s+go|should\s+go|let'?s\s+go\s+to|dream\s+(trip|destination)|chalte\s+hai|chalo|jaana\s+hai|ghoomne)\b/i],
    },
    {
      kind: 'search',
      label: 'Past trips and how they felt',
      query: 'that trip was amazing, remember when we went to, best vacation, worst trip ever',
      keywords: ['trip', 'went', 'vacation', 'holiday', 'flight', 'hotel', 'remember'],
    },
    {
      kind: 'search',
      label: 'Travel style: beaches, mountains, cities, adventure, rest',
      query: 'I prefer beaches over mountains, I hate the cold, I love road trips, I just want to relax',
      keywords: ['beach', 'mountain', 'snow', 'hike', 'trek', 'road', 'city', 'relax', 'adventure', 'cold', 'heat', 'crowds'],
    },
    {
      kind: 'search',
      label: 'Budget, time off and other limits',
      query: 'I am broke this month, salary, cannot get leave, exams, only free on weekends',
      keywords: ['broke', 'budget', 'salary', 'leave', 'weekend', 'exams', 'expensive', 'cheap', 'visa', 'passport'],
    },
    {
      kind: 'search',
      label: 'Food and activities they enjoy',
      query: 'we should try the food there, I love trying new cafes, let us go to a concert, I want to scuba dive',
      keywords: ['cafe', 'food', 'concert', 'party', 'museum', 'scuba', 'shopping', 'club', 'temple', 'surf'],
    },
  ],
}

export const QUICK_PRESETS: Preset[] = [
  {
    id: 'initiate',
    mode: 'freeform',
    title: 'Why am I always the one to start the chat?',
    blurb: '',
    question: 'Why am I always the one to start the chat?',
    budget: 100,
    probes: [
      { kind: 'openers', label: 'How conversations got started after long silences' },
      {
        kind: 'search',
        label: 'Moments about reaching out, being busy, or replying late',
        query: 'sorry I was busy, you never text first, why do I always have to message, I forgot to reply',
        keywords: ['busy', 'sorry', 'late', 'reply', 'text', 'first', 'ignore'],
      },
    ],
  },
  {
    id: 'like',
    mode: 'freeform',
    title: 'Do they like me?',
    blurb: '',
    question: 'Do they like me?',
    budget: 120,
    probes: [
      {
        kind: 'search',
        label: 'Warmth and affection',
        query: 'I miss you, you mean a lot to me, I love talking to you, thinking about you',
        keywords: ['miss', 'love', 'cute', 'care', 'special', 'mean'],
      },
      {
        kind: 'search',
        label: 'Care and checking in',
        query: 'did you eat, reached home safe, take care, how are you feeling, good night',
        keywords: ['reached', 'home', 'eat', 'sleep', 'care', 'feeling', 'night'],
      },
      {
        kind: 'search',
        label: 'Making plans to meet',
        query: 'let us meet, when are you free, we should hang out this weekend, I cannot wait to see you',
        keywords: ['meet', 'free', 'plan', 'weekend', 'see', 'hang'],
      },
      { kind: 'openers', label: 'Who reaches out first, and how' },
    ],
  },
  {
    id: 'topics',
    mode: 'freeform',
    title: 'What do we talk about most?',
    blurb: '',
    question: 'What do we talk about most?',
    budget: 110,
    probes: [{ kind: 'spread', label: 'Moments sampled evenly across the whole chat' }],
  },
  {
    id: 'happy',
    mode: 'freeform',
    title: 'What makes them happiest?',
    blurb: '',
    question: 'What makes them happiest?',
    budget: 110,
    probes: [
      {
        kind: 'search',
        label: 'Excited and happy moments',
        query: 'omg this is the best day, I am so happy, this made my day, I cannot stop smiling',
        keywords: ['happy', 'best', 'excited', 'yay', 'amazing', 'love'],
        patterns: [/\b(so\s+happy|made\s+my\s+day|best\s+day|so\s+excited|yay+|can'?t\s+stop\s+smiling)\b/i],
      },
      {
        kind: 'search',
        label: 'Things they light up about',
        query: 'I love this so much, my favourite, this is everything',
        keywords: ['love', 'favourite', 'favorite'],
      },
    ],
  },
]

export const FREEFORM_BUDGET = 90

/** A free-form question becomes probes: the question itself, plus the previous one for follow-ups. */
export function freeformProbes(question: string, previous?: string): Probe[] {
  const probes: Probe[] = [{ kind: 'search', label: 'Moments related to the question', query: question }]
  if (previous) {
    probes.push({
      kind: 'search',
      label: 'Moments related to the earlier question',
      query: `${previous} ${question}`,
    })
  }
  return probes
}

export function fill(template: string, name: string): string {
  return template.replaceAll('{name}', name)
}
