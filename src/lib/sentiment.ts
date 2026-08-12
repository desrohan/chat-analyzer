/**
 * Compact offline sentiment lexicon (AFINN/VADER-style, directional only).
 * Weights: -3..+3. Plus emoji sentiment weights.
 */

export const POSITIVE_WORDS: Record<string, number> = {
  love: 3, adore: 3, amazing: 3, awesome: 3, perfect: 3, beautiful: 3,
  wonderful: 3, fantastic: 3, excellent: 3, brilliant: 3, gorgeous: 3,
  obsessed: 2, great: 2, happy: 2, excited: 2, exciting: 2, fun: 2,
  funny: 2, hilarious: 3, lol: 1, lmao: 2, haha: 1, hehe: 1,
  good: 1, nice: 1, cool: 1, sweet: 2, cute: 2, lovely: 2,
  best: 2, better: 1, enjoy: 2, enjoyed: 2, glad: 2, yay: 2,
  win: 2, winning: 2, congrats: 2, congratulations: 2, proud: 2,
  miss: 1, missed: 1, missing: 1, thanks: 1, thank: 1, welcome: 1,
  hope: 1, hug: 2, hugs: 2, kiss: 2, kisses: 2, babe: 1, baby: 1,
  dear: 1, darling: 2, honey: 1, sweetheart: 2, angel: 2,
  interesting: 1, wow: 2, omg: 1, yes: 1, absolutely: 2, definitely: 1,
  exactly: 1, agree: 1, true: 1, right: 1, smart: 2, clever: 2,
  legend: 2, iconic: 2, queen: 2, king: 2, slay: 2, fire: 2, lit: 2,
  vibe: 1, vibes: 1, blessed: 2, grateful: 2, lucky: 2, safe: 1,
  trust: 1, support: 1, care: 1, kind: 2, thoughtful: 2, special: 2,
  handsome: 2, pretty: 2, stunning: 3, incredible: 3, unreal: 2,
  crush: 1, date: 1, together: 1, forever: 2, always: 1, soon: 1,
}

export const NEGATIVE_WORDS: Record<string, number> = {
  hate: -3, worst: -3, terrible: -3, awful: -3, horrible: -3, disgusting: -3,
  stupid: -2, dumb: -2, idiot: -3, ugly: -2, annoying: -2, annoyed: -2,
  sad: -2, unhappy: -2, depressed: -3, depressing: -3, cry: -2, crying: -2,
  angry: -2, mad: -2, furious: -3, pissed: -3, frustrated: -2,
  boring: -2, bored: -2, tired: -1, exhausted: -1, sick: -2,
  bad: -1, worse: -2, wrong: -1, broken: -2, hurt: -2, hurting: -2,
  pain: -2, painful: -2, sorry: -1, apologize: -1, fault: -2, blame: -2,
  lonely: -2, alone: -1, scared: -2, afraid: -2, worried: -2, anxious: -2,
  stress: -2, stressed: -2, nervous: -1, awkward: -1, weird: -1,
  no: -1, never: -1, nothing: -1, nobody: -1, cant: -1, cannot: -1,
  dont: -1, stop: -1, leave: -1, leaving: -1, gone: -1, lost: -2,
  lose: -2, losing: -2, fail: -2, failed: -2, failure: -3, mess: -2,
  ruined: -3, ruin: -2, fight: -2, fighting: -2, argument: -2, drama: -2,
  toxic: -3, lie: -3, lied: -3, lying: -3, cheat: -3, fake: -2,
  ignore: -2, ignored: -2, ghosting: -2, blocked: -2, ugh: -2, meh: -1,
  whatever: -1, seriously: -1, honestly: -1, unfortunately: -2, damn: -1,
  hell: -2, shit: -2, fuck: -2, wtf: -2, ffs: -2, omg_no: -1,
}

export const EMOJI_SENTIMENT: Record<string, number> = {
  '❤️': 3, '💕': 3, '💖': 3, '💗': 3, '💘': 3, '💝': 3, '😍': 3, '🥰': 3,
  '😘': 2, '😚': 2, '😙': 2, '🤗': 2, '🫶': 3, '💯': 2, '🔥': 2, '✨': 1,
  '😂': 2, '🤣': 2, '😄': 2, '😁': 2, '😊': 2, '🙂': 1, '😉': 1, '😎': 1,
  '👍': 1, '🙌': 2, '👏': 2, '🎉': 2, '🥳': 2, '😋': 1, '🤤': 1, '😏': 1,
  '😢': -2, '😭': -2, '💔': -3, '😔': -2, '😞': -2, '😩': -2, '😫': -2,
  '😠': -2, '😡': -3, '🤬': -3, '👎': -1, '🙄': -1, '😒': -1, '😑': -1,
  '😐': -1, '😬': -1, '🥺': 1, '😰': -2, '😨': -2, '😱': -2, '🤡': -1,
  '💀': 1, '☠️': 1, // gen-z usage is usually "i'm dead (laughing)"
}

export const COMPLIMENT_PATTERNS = [
  /you('re| are) (so |really |very )?(beautiful|gorgeous|pretty|cute|handsome|stunning|hot)/i,
  /you('re| are) (so |really )?(funny|hilarious|smart|clever|amazing|awesome|the best|incredible|sweet|kind|adorable)/i,
  /i love (you|your)/i,
  /you look (great|amazing|beautiful|good|stunning|hot)/i,
  /miss(ed)? (you|u)\b/i,
  /proud of (you|u)\b/i,
  /you make me (happy|smile|laugh)/i,
]

export const APOLOGY_PATTERNS = /\b(sorry|my bad|apologize|apologies|forgive me|didn't mean to)\b/i

/** Score one message's text: sum of matched word + emoji weights. */
export function scoreText(text: string): {
  score: number
  posHits: Map<string, number>
  negHits: Map<string, number>
} {
  const posHits = new Map<string, number>()
  const negHits = new Map<string, number>()
  let score = 0

  const words = text
    .toLowerCase()
    .replace(/[.,!?;:"'()\[\]{}]/g, ' ')
    .split(/\s+/)
  for (const w of words) {
    if (POSITIVE_WORDS[w] != null) {
      score += POSITIVE_WORDS[w]
      posHits.set(w, (posHits.get(w) ?? 0) + 1)
    } else if (NEGATIVE_WORDS[w] != null) {
      score += NEGATIVE_WORDS[w]
      negHits.set(w, (negHits.get(w) ?? 0) + 1)
    }
  }
  for (const [emoji, w] of Object.entries(EMOJI_SENTIMENT)) {
    const count = text.split(emoji).length - 1
    if (count > 0) {
      score += w * count
      const map = w >= 0 ? posHits : negHits
      map.set(emoji, (map.get(emoji) ?? 0) + count)
    }
  }
  return { score, posHits, negHits }
}
