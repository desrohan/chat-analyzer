/**
 * Small BM25 keyword index over chat windows.
 *
 * Embeddings find matches by meaning; BM25 catches the exact names, brands
 * and places ("Goa", "Zara", "AirPods") that embeddings can blur. It builds
 * in a few hundred milliseconds, so it answers questions while the embedding
 * index is still being built.
 */

const K1 = 1.2
const B = 0.75

/** Words too common in chats to say anything on their own. */
const STOP = new Set(
  'a an the and or but if so to of in on at is are was were be been am i you he she it we they me him her us them my your his its our their this that these those with as by from for not no yes do does did have has had will would can could should just like really very too also lol lmao haha ok okay yeah ya u ur im its dont cant wont what when where who why how hai ka ki ke ko se me hi bhi to na nahi kya ho tha thi'.split(
    ' ',
  ),
)

export function tokenize(text: string): string[] {
  const out: string[] = []
  for (const raw of text.toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 2 || STOP.has(raw)) continue
    // light plural folding so "shoes" finds "shoe"
    out.push(raw.length > 4 && raw.endsWith('s') && !raw.endsWith('ss') ? raw.slice(0, -1) : raw)
  }
  return out
}

export interface Bm25Index {
  search(query: string, limit: number, filter?: (doc: number) => boolean): { doc: number; score: number }[]
}

export function buildBm25(docs: string[]): Bm25Index {
  const postings = new Map<string, { doc: number; tf: number }[]>()
  const lengths = new Uint16Array(docs.length)
  let total = 0

  docs.forEach((text, doc) => {
    const toks = tokenize(text)
    lengths[doc] = Math.min(toks.length, 65535)
    total += toks.length
    const tf = new Map<string, number>()
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1)
    for (const [t, n] of tf) {
      let list = postings.get(t)
      if (!list) postings.set(t, (list = []))
      list.push({ doc, tf: n })
    }
  })

  const N = docs.length
  const avgLen = N > 0 ? total / N : 1

  return {
    search(query, limit, filter) {
      const scores = new Map<number, number>()
      for (const term of new Set(tokenize(query))) {
        const list = postings.get(term)
        if (!list) continue
        const idf = Math.log(1 + (N - list.length + 0.5) / (list.length + 0.5))
        for (const { doc, tf } of list) {
          if (filter && !filter(doc)) continue
          const norm = tf + K1 * (1 - B + (B * lengths[doc]) / avgLen)
          scores.set(doc, (scores.get(doc) ?? 0) + (idf * (tf * (K1 + 1))) / norm)
        }
      }
      return [...scores.entries()]
        .map(([doc, score]) => ({ doc, score }))
        .sort((x, y) => y.score - x.score)
        .slice(0, limit)
    },
  }
}
