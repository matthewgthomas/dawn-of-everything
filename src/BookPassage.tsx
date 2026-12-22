import { BOOK_WEBSITE_URL } from './BookTitleLink'
import type { Mention } from './data'
import HighlightedText from './HighlightedText'

export default function BookPassage({ mention, query }: { mention: Mention; query: string }) {
  return (
    <span className="book-passage">
      <span className="passage-label">Direct quote</span>
      <q cite={BOOK_WEBSITE_URL}><HighlightedText text={mention.excerpt} query={query} /></q>
      <span className="passage-label">Paragraph summary</span>
      <span className="paragraph-summary">{mention.paragraphSummary}</span>
    </span>
  )
}
