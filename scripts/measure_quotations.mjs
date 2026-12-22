import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { excerptWindow } from './website_dataset.mjs'

const book = readFileSync('book/The_Dawn_of_Everything.txt', 'utf8')
const lines = book.split(/\r?\n/u)
const { mentions } = JSON.parse(readFileSync('data/derived/dataset.json', 'utf8'))
const words = (text) => text.trim().split(/\s+/u)
const total = words(book).length
const paragraphs = new Map()
const linkedNotes = new Map()
const notesInParagraphs = new Set()
const excerptPositions = new Set()

for (const mention of mentions) {
  const { paragraph_id: id, source_line_start, complete_paragraph_text: text } = mention
  assert.equal(words(lines[source_line_start - 1]).join(' '), text, `Source mismatch at ${id}`)
  paragraphs.set(id, words(text).length)

  // Different places can have overlapping windows in the same paragraph.
  for (const { start, end } of excerptWindow(mention).ranges) {
    for (let i = start; i < end; i++) excerptPositions.add(`${id}:${i}`)
  }

  if (!mention.book_note_ids) continue
  const ids = mention.book_note_ids.split(' | ')
  const texts = mention.book_note_texts.split(' | ')
  assert.equal(ids.length, texts.length)
  ids.forEach((noteId, i) => {
    if (mention.section_kind === 'notes') notesInParagraphs.add(noteId)
    else linkedNotes.set(noteId, words(texts[i]).length)
  })
}

for (const id of notesInParagraphs) linkedNotes.delete(id)
const sum = (counts) => [...counts.values()].reduce((a, b) => a + b, 0)
const report = (label, count) => console.log(`${label}: ${count} words (${(100 * count / total).toFixed(2)}%)`)
console.log(`Whole book: ${total} words. Bibliographic citations excluded from quotations.`)
report('Before, mention paragraphs only', sum(paragraphs))
report('Before, including linked notes', sum(paragraphs) + sum(linkedNotes))
report('After, all fixed excerpts', excerptPositions.size)
