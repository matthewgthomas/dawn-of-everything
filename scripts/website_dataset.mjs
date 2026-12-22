const CONTEXT_WORDS = 5

// In the source edition note numbers follow the final punctuation ("city.12").
// Keep initials, citation abbreviations and the leading number of a note intact.
function sentenceRanges(words) {
  const ranges = []
  let start = 0
  for (let i = 0; i < words.length - 1; i++) {
    const word = words[i]
    if (!/[.?!][’”"')\]]*\d*$/u.test(word)) continue
    if (i === 0 && /^\d{1,3}\.$/u.test(word)) continue
    if (/^(?:[A-Z]\.|al\.|pp\.|\(?e\.g\.|\(ed\.\))$/u.test(word)) continue
    // A question mark inside an editorial reconstruction can mark uncertainty.
    if (word.endsWith('?') && words.slice(start, i + 1).join(' ').match(/\[[^\]]*$/u)) continue
    if (/^\(?\p{Ll}/u.test(words[i + 1])) continue
    ranges.push({ start, end: i + 1 })
    start = i + 1
  }
  ranges.push({ start, end: words.length })
  return ranges
}

export function excerptWindow(mention) {
  const words = mention.complete_paragraph_text.split(/\s+/u)
  const aliases = mention.matched_aliases.split(' | ').map((alias) =>
    alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const place = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${aliases.join('|')})(?![\\p{L}\\p{N}_])`, 'iu')
  const sentences = sentenceRanges(words)
  const ranges = []
  for (const [i, sentence] of sentences.entries()) {
    if (!place.test(words.slice(sentence.start, sentence.end).join(' '))) continue
    const start = Math.max(sentences[i - 1]?.start ?? 0, sentence.start - CONTEXT_WORDS)
    const end = Math.min(sentences[i + 1]?.end ?? words.length, sentence.end + CONTEXT_WORDS)
    const previous = ranges.at(-1)
    if (previous && previous.end >= start) previous.end = end
    else ranges.push({ start, end })
  }
  if (!ranges.length) throw new Error(`Missing place name in ${mention.mention_id}`)

  const quote = ranges.map(({ start, end }) => words.slice(start, end).join(' ')).join(' … ')
  const excerpt = (ranges[0].start ? '…' : '') + quote + (ranges.at(-1).end < words.length ? '…' : '')
  return { ranges, excerpt }
}

export function websiteDataset({ settlements, mentions, references, qa }) {
  // Search uses whitespace-separated terms, including partial words. Sorted
  // word IDs retain punctuation and multiplicity for scoring, but no positions.
  const paragraphs = new Map(mentions.map((m) => [m.paragraph_id, m.complete_paragraph_text]))
  const vocabulary = [...new Set([...paragraphs.values()].flatMap((text) => text.split(/\s+/u)))].sort()
  const ids = new Map(vocabulary.map((word, i) => [word, i]))
  const wordIds = Object.fromEntries([...paragraphs].map(([id, text]) => [
    id, text.split(/\s+/u).map((word) => ids.get(word)).sort((a, b) => a - b),
  ]))

  return {
    settlements, references, qa, vocabulary, wordIds,
    mentions: mentions.map((m) => ({
      mention_id: m.mention_id,
      settlement_id: m.settlement_id,
      canonical_name: m.canonical_name,
      matched_aliases: m.matched_aliases,
      paragraph_id: m.paragraph_id,
      source_line_start: m.source_line_start,
      source_line_end: m.source_line_end,
      section: m.section,
      section_kind: m.section_kind,
      chapter_number: m.chapter_number,
      excerpt: excerptWindow(m).excerpt,
      paragraphLength: m.complete_paragraph_text.length,
      book_note_ids: m.book_note_ids,
      bibliography_keys: m.bibliography_keys,
      full_bibliography_entries: m.full_bibliography_entries,
    })),
  }
}
