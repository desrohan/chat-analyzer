import { ZipReader, BlobReader, TextWriter } from '@zip.js/zip.js'
import type { Conversation, IngestResult } from '@/types'
import {
  buildInstagramConversation,
  looksLikeInstagramJson,
} from '@/lib/parse/instagram'
import { looksLikeWhatsAppTxt, parseWhatsAppTxt } from '@/lib/parse/whatsapp'

interface VirtualFile {
  name: string
  path: string // includes folder context when known
  text: () => Promise<string>
}

const IG_MSG_RE = /message_\d+\.json$/i

async function filesFromZip(file: File): Promise<{ files: VirtualFile[]; warnings: string[] }> {
  const reader = new ZipReader(new BlobReader(file))
  const files: VirtualFile[] = []
  const warnings: string[] = []
  try {
    const entries = await reader.getEntries()
    for (const e of entries) {
      if (e.directory) continue
      const path = e.filename
      const lower = path.toLowerCase()
      if (IG_MSG_RE.test(lower) || lower.endsWith('.txt')) {
        files.push({
          name: path.split('/').pop() ?? path,
          path,
          text: () => e.getData!(new TextWriter()),
        })
      }
    }
  } finally {
    await reader.close()
  }
  if (files.length === 0)
    warnings.push('ZIP opened but no message files (message_*.json / *.txt) were found inside.')
  return { files, warnings }
}

function filesFromList(list: FileList | File[]): VirtualFile[] {
  return Array.from(list).map((f) => ({
    name: f.name,
    path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
    text: () => f.text(),
  }))
}

/** Group Instagram chunk files by their thread folder. */
function groupInstagramChunks(files: VirtualFile[]): Map<string, VirtualFile[]> {
  const groups = new Map<string, VirtualFile[]>()
  for (const f of files) {
    const dir = f.path.includes('/')
      ? f.path.slice(0, f.path.lastIndexOf('/'))
      : '(root)'
    const arr = groups.get(dir) ?? []
    arr.push(f)
    groups.set(dir, arr)
  }
  // sort chunks numerically (message_1, message_2, …)
  for (const arr of groups.values())
    arr.sort((a, b) => {
      const na = parseInt(a.name.match(/(\d+)/)?.[1] ?? '0', 10)
      const nb = parseInt(b.name.match(/(\d+)/)?.[1] ?? '0', 10)
      return na - nb
    })
  return groups
}

function niceTitle(dir: string, platform: string): string {
  const leaf = dir.split('/').filter(Boolean).pop() ?? dir
  // instagram thread folders look like "name_abc123xyz" — strip the hash tail
  const cleaned = leaf.replace(/_[a-z0-9]{8,}$/i, '').replace(/[_-]+/g, ' ').trim()
  if (!cleaned || cleaned === '(root)') return `${platform} chat`
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

/**
 * Main entry: takes dropped files (ZIP, raw JSON/TXT, or folder contents)
 * and returns normalized conversations. Detection is by content, not filename.
 */
export async function ingestFiles(input: FileList | File[]): Promise<IngestResult> {
  const warnings: string[] = []
  const first = Array.from(input).find((f) => f.name.toLowerCase().endsWith('.zip'))

  let virtuals: VirtualFile[]
  if (first && Array.from(input).length === 1) {
    const z = await filesFromZip(first)
    virtuals = z.files
    warnings.push(...z.warnings)
  } else {
    virtuals = filesFromList(input)
  }

  // Classify each candidate file by sniffing its content.
  const igCandidates: VirtualFile[] = []
  const waFiles: { file: VirtualFile; text: string }[] = []
  const rejected: string[] = []

  for (const f of virtuals) {
    const lower = f.name.toLowerCase()
    const isJson = lower.endsWith('.json')
    const isTxt = lower.endsWith('.txt')
    if (!isJson && !isTxt) continue
    let text: string
    try {
      text = await f.text()
    } catch {
      rejected.push(f.name)
      continue
    }
    if (isJson && looksLikeInstagramJson(text)) {
      igCandidates.push(f)
    } else if (isTxt && looksLikeWhatsAppTxt(text)) {
      waFiles.push({ file: f, text })
    } else if (isJson) {
      // Might be an IG chunk that failed the sniff — keep only if named like one
      if (IG_MSG_RE.test(lower)) igCandidates.push(f)
      else rejected.push(f.name)
    } else {
      rejected.push(f.name)
    }
  }

  const conversations: Conversation[] = []

  // Instagram: group chunks per thread folder.
  if (igCandidates.length > 0) {
    const groups = groupInstagramChunks(igCandidates)
    let idx = 0
    for (const [dir, files] of groups) {
      try {
        const texts = await Promise.all(files.map((f) => f.text()))
        const conv = buildInstagramConversation(
          `ig-${idx++}`,
          niceTitle(dir, 'Instagram'),
          texts,
        )
        if (conv.messages.length > 0) conversations.push(conv)
      } catch {
        warnings.push(`Could not parse Instagram thread in "${dir}" — schema may have changed.`)
      }
    }
  }

  // WhatsApp: one conversation per txt file.
  for (const { file, text } of waFiles) {
    try {
      const title = file.name
        .replace(/^whatsapp chat with /i, '')
        .replace(/\.txt$/i, '')
      const { conversation, warnings: w } = parseWhatsAppTxt(
        `wa-${file.path}`,
        title || 'WhatsApp chat',
        text,
      )
      if (conversation.messages.length > 0) conversations.push(conversation)
      warnings.push(...w)
    } catch {
      warnings.push(`Could not parse "${file.name}" as a WhatsApp export.`)
    }
  }

  if (conversations.length === 0) {
    if (rejected.length > 0) {
      throw new Error(
        `None of the dropped files look like chat exports (${rejected.slice(0, 3).join(', ')}${
          rejected.length > 3 ? '…' : ''
        }). Check the export guide — Instagram must be exported as JSON, WhatsApp as a chat TXT.`,
      )
    }
    throw new Error(
      'No supported chat exports found. Drop your Instagram export ZIP, message_*.json files, or a WhatsApp chat .txt — or follow the export guide first.',
    )
  }

  conversations.sort((a, b) => b.messages.length - a.messages.length)
  return { conversations, warnings }
}
