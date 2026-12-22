import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import summaries from '../data/paragraph_summaries.json'
import { dataset, settlements } from './data'
import { deriveSearchResults, EMPTY_FILTERS } from './filtering'

const source: { mentions: Array<{ mention_id: string; complete_paragraph_text: string }> } =
  JSON.parse(readFileSync('data/derived/dataset.json', 'utf8'))
const paragraphs = new Map(source.mentions.map((m) => [m.mention_id, m.complete_paragraph_text]))

describe('website quotations', () => {
  it('retains every mention with a fixed place excerpt and an unordered index', () => {
    expect(new Set(dataset.mentions.map((m) => m.paragraph_id))).toEqual(new Set(Object.keys(summaries)))
    expect(dataset.mentions.map((m) => m.mention_id)).toEqual([...paragraphs.keys()])
    for (const mention of dataset.mentions) {
      const text = paragraphs.get(mention.mention_id)!
      expect(mention).not.toHaveProperty('complete_paragraph_text')
      expect(mention).not.toHaveProperty('book_note_texts')
      expect(mention.paragraphLength).toBe(text.length)
      expect(mention.searchTokens).toBe(text.split(/\s+/u).sort().join(' '))
      expect(mention.paragraphSummary?.trim()).toBeTruthy()
      expect(text).not.toContain(mention.paragraphSummary)
      const runs = mention.excerpt.replace(/^…|…$/gu, '').split(' … ')
      let offset = 0
      for (const run of runs) {
        const at = text.indexOf(run, offset)
        expect(at).toBeGreaterThanOrEqual(offset)
        offset = at + run.length
      }
      expect(mention.matched_aliases.split(' | ').some((alias) =>
        mention.excerpt.toLowerCase().includes(alias.toLowerCase()))).toBe(true)
    }
  })

  it('preserves paragraph matches, scores and order for full and partial search terms', () => {
    const original = settlements.map((settlement) => ({
      ...settlement,
      mentions: settlement.mentions.map((mention) => ({
        ...mention, searchTokens: paragraphs.get(mention.mention_id)!,
      })),
    }))
    const results = (entries: typeof settlements, query: string) =>
      deriveSearchResults(entries, { ...EMPTY_FILTERS, query }).map((result) => [
        result.settlement.settlement_id, result.matchSource, result.rank, result.matchScore,
        result.matchingMentions.map((mention) => mention.mention_id),
      ])
    for (const query of ['women', 'city state', 'Teotihuacan', 'chavin', 'archaeol', '1,000', 'Cahokia’s']) {
      expect(results(settlements, query)).toEqual(results(original, query))
    }
  })
})
