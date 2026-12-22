import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, BookOpen, MapPinOff, Star, X } from 'lucide-react'
import BookTitleLink from './BookTitleLink'
import { formatAreaEstimate, getPeakAreaObservation, referenceByBibliographyKey, type Mention, type NormalizedSettlement } from './data'
import { excerptContainsQuery } from './filtering'
import BookPassage from './BookPassage'
import SettlementLocationMap from './SettlementLocationMap'
import { useDialogFocus } from './useDialogFocus'

export type DetailView = 'overview' | 'area' | 'passages' | 'references'

interface DetailDrawerProps {
  settlement: NormalizedSettlement
  query: string
  initialView?: DetailView
  matchingMentionIds?: string[]
  bestMentionId?: string | null
  pinned: boolean
  canPin: boolean
  onPin: () => void
  onClose: () => void
}

const isSubstantive = (mention: Mention) => mention.section_kind === 'chapter'

const groupMentions = (mentions: Mention[], matchingIds: Set<string>) => {
  const groups = new Map<string, Mention[]>()
  mentions.forEach((mention) => {
    const entries = groups.get(mention.section) ?? []
    entries.push(mention)
    groups.set(mention.section, entries)
  })
  return [...groups.entries()]
    .map(([section, entries]) => [section, [...entries].sort((a, b) => Number(matchingIds.has(b.mention_id)) - Number(matchingIds.has(a.mention_id)) || a.source_line_start - b.source_line_start)] as const)
    .sort(([, a], [, b]) => Number(b.some((mention) => matchingIds.has(mention.mention_id))) - Number(a.some((mention) => matchingIds.has(mention.mention_id))) || a[0].source_line_start - b[0].source_line_start)
}

const formatSourceLocator = (locator: string) => {
  const bookLine = locator.match(/The_Dawn_of_Everything\.txt:L(\d+)/)
  return bookLine ? `The Dawn of Everything source text, line ${bookLine[1]}` : locator
}

const splitSourceUrls = (value: string) => value.split(/;\s*/u).filter(Boolean)
const splitDelimitedItems = (value: string) => value.split('|').map((item) => item.trim()).filter(Boolean)

interface BibliographyItem {
  key: string
  text: string
  url: string
}

const bibliographySortParts = (text: string) => {
  const yearMatch = text.match(/(?:\(|\.\s)(\d{4}[a-z]?)(?:\)|\.)/u)
  return {
    authors: (yearMatch ? text.slice(0, yearMatch.index) : text).trim(),
    year: yearMatch?.[1] ?? '',
  }
}

const compareBibliographyItems = (a: BibliographyItem, b: BibliographyItem) => {
  const aParts = bibliographySortParts(a.text)
  const bParts = bibliographySortParts(b.text)
  return aParts.authors.localeCompare(bParts.authors, 'en', { sensitivity: 'base' })
    || aParts.year.localeCompare(bParts.year, 'en', { numeric: true })
    || a.text.localeCompare(b.text, 'en', { sensitivity: 'base' })
}

const getMentionBibliography = (mention: Mention): BibliographyItem[] => {
  const keys = splitDelimitedItems(mention.bibliography_keys)
  return splitDelimitedItems(mention.full_bibliography_entries).map((text, index) => {
    const key = keys[index] ?? ''
    const reference = referenceByBibliographyKey.get(key)
    return {
      key: key || `unresolved:${text}`,
      text: reference?.full_bibliography_entry ?? text,
      url: reference?.reference_url ?? '',
    }
  }).sort(compareBibliographyItems)
}

const BibliographyEntry = ({ item }: { item: BibliographyItem }) => (
  <p className="bibliography-entry">
    {item.url
      ? <a href={item.url} target="_blank" rel="noopener noreferrer">{item.text}<ArrowUpRight aria-hidden="true" /></a>
      : item.text}
  </p>
)

export default function DetailDrawer({
  settlement,
  query,
  initialView = 'overview',
  matchingMentionIds = [],
  bestMentionId = null,
  pinned,
  canPin,
  onPin,
  onClose,
}: DetailDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null)
  const [view, setView] = useState<DetailView>(initialView)
  const visibleMentions = useMemo(() => {
    const chapterMentions = settlement.mentions.filter(isSubstantive)
    return chapterMentions.length > 0
      ? chapterMentions
      : settlement.mentions.filter((mention) => mention.section_kind === 'notes')
  }, [settlement.mentions])
  const showingNoteMentions = visibleMentions.some((mention) => mention.section_kind === 'notes')
  const visibleMentionIds = useMemo(() => new Set(visibleMentions.map((mention) => mention.mention_id)), [visibleMentions])
  const matchingIds = useMemo(() => new Set(matchingMentionIds.filter((id) => visibleMentionIds.has(id))), [matchingMentionIds, visibleMentionIds])
  const bestVisibleMentionId = useMemo(() => {
    if (bestMentionId && visibleMentionIds.has(bestMentionId)) return bestMentionId
    return matchingMentionIds.find((id) => visibleMentionIds.has(id)) ?? null
  }, [bestMentionId, matchingMentionIds, visibleMentionIds])
  const mentionGroups = useMemo(() => groupMentions(visibleMentions, matchingIds), [matchingIds, visibleMentions])
  const firstSubstantiveGroup = mentionGroups.find(([, mentions]) => mentions.some(isSubstantive))?.[0] ?? mentionGroups[0]?.[0]
  const [openGroups, setOpenGroups] = useState(() => new Set([
    ...(firstSubstantiveGroup ? [firstSubstantiveGroup] : []),
    ...mentionGroups.filter(([, mentions]) => mentions.some((mention) => matchingIds.has(mention.mention_id))).map(([section]) => section),
  ]))
  const located = settlement.latitudeNumber !== null && settlement.longitudeNumber !== null
  const featuredMention = useMemo(() => [...settlement.mentions]
    .filter(isSubstantive)
    .sort((a, b) => Number(b.paragraphLength > 120) - Number(a.paragraphLength > 120) || a.source_line_start - b.source_line_start)[0]
    ?? settlement.mentions[0], [settlement.mentions])
  const references = useMemo(() => {
    const entries = new Map<string, BibliographyItem>()
    settlement.mentions.flatMap(getMentionBibliography).forEach((reference) => {
      if (!entries.has(reference.key)) entries.set(reference.key, reference)
    })
    return [...entries.values()].sort(compareBibliographyItems)
  }, [settlement.mentions])
  const hasReferences = references.length > 0
  const areaSummary = useMemo(() => getPeakAreaObservation(settlement.areaObservations), [settlement.areaObservations])
  const unknownAreaObservation = settlement.areaObservations.find((observation) => observation.research_status === 'unknown')

  useDialogFocus(drawerRef)

  useEffect(() => {
    if (view !== 'passages' || !bestVisibleMentionId) return
    const timer = window.setTimeout(() => {
      const target = document.getElementById(`mention-${bestVisibleMentionId}`)
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      target?.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' })
      target?.focus({ preventScroll: true })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [bestVisibleMentionId, view])

  const setGroupOpen = (section: string, open: boolean) => setOpenGroups((current) => {
    const next = new Set(current)
    if (open) next.add(section)
    else next.delete(section)
    return next
  })

  return (
    <aside ref={drawerRef} className="detail-drawer" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <div className="detail-hero">
        <div className="drawer-header detail-header">
          <h2 id="detail-title">{settlement.canonical_name}</h2>
          <button className="icon-button on-dark" onClick={onClose} aria-label="Close settlement details"><X /></button>
        </div>
        <div className="detail-meta">
          <p className="detail-era">{settlement.occupation_interval_display}</p>
          <div className="detail-actions">
            <button className={pinned ? 'pin-button is-pinned' : 'pin-button'} disabled={!pinned && !canPin} title={!pinned && !canPin ? 'Comparison is limited to four settlements' : undefined} onClick={onPin}>
              <Star size={16} /> {pinned ? 'Pinned for comparison' : canPin ? 'Pin for comparison' : 'Comparison full (4 of 4)'}
            </button>
          </div>
        </div>
      </div>

      <nav className="detail-nav" aria-label={`${settlement.canonical_name} details`}>
        <button className={view === 'overview' ? 'is-active' : ''} aria-current={view === 'overview' ? 'page' : undefined} onClick={() => setView('overview')}>Overview</button>
        <button className={view === 'area' ? 'is-active' : ''} aria-current={view === 'area' ? 'page' : undefined} onClick={() => setView('area')}>Area</button>
        <button className={view === 'passages' ? 'is-active' : ''} aria-current={view === 'passages' ? 'page' : undefined} onClick={() => setView('passages')}>Passages ({visibleMentions.length})</button>
        {hasReferences && <button className={view === 'references' ? 'is-active' : ''} aria-current={view === 'references' ? 'page' : undefined} onClick={() => setView('references')}>References</button>}
      </nav>

      <div className="detail-content">
        {view === 'overview' && (
          <div className="detail-view overview-view">
            <p className="detail-description">{settlement.wikidata_description || <>A {settlement.settlement_type} mentioned in <BookTitleLink />.</>}</p>

            {located && <SettlementLocationMap settlement={settlement} />}
            {!located && <div className="location-warning"><MapPinOff /><span><strong>Location unresolved</strong>This settlement remains browseable but is not plotted on the map.</span></div>}

            {featuredMention && (
              <article className="featured-passage">
                <div><BookOpen aria-hidden="true" /><span>From the book</span><small>{featuredMention.section}</small></div>
                <BookPassage mention={featuredMention} query={query} />
              </article>
            )}

            <section className="appears-summary">
              <div className="detail-section-title"><h3>Appears in</h3><span>{settlement.sections.length} sections</span></div>
              <div className="section-chips">{settlement.sections.map((section) => <span key={section}>{section}</span>)}</div>
            </section>

            <section className={areaSummary ? 'area-summary-card' : 'area-summary-card is-unknown'} aria-labelledby="area-summary-title">
              <div className="detail-section-title"><h3 id="area-summary-title">Settlement area</h3><span>{areaSummary ? 'Peak preferred estimate' : 'Not established'}</span></div>
              {areaSummary ? (
                <>
                  <div className="area-summary-values"><strong>{formatAreaEstimate(areaSummary.area_hectares_display)}</strong><span>{formatAreaEstimate(areaSummary.area_km2_display)}</span></div>
                  <p>{areaSummary.period_label}</p>
                  {areaSummary.comparators.map((comparator) => <p className="area-summary-comparator" key={comparator.sourceUrl}>{comparator.text}</p>)}
                </>
              ) : (
                <p>{unknownAreaObservation?.notes || 'No defensible settlement-footprint estimate was identified.'}</p>
              )}
              <button className="text-button area-summary-link" onClick={() => setView('area')}>View area details</button>
            </section>

            <dl className="metadata-grid">
              <div><dt>Place type</dt><dd>{settlement.settlement_type}</dd></div>
              <div><dt>Book mentions</dt><dd>{settlement.mention_paragraph_count} paragraphs</dd></div>
              <div><dt>Aliases in the book</dt><dd>{settlement.aliases_in_book || 'None recorded'}</dd></div>
              <div><dt>Occupation basis</dt><dd>{settlement.occupation_basis || 'Not specified'}</dd></div>
              <div><dt>Location precision</dt><dd>{located ? settlement.coordinate_precision : 'Unresolved'}</dd></div>
              <div><dt>Coordinates</dt><dd>{located ? `${settlement.latitudeNumber?.toFixed(3)}, ${settlement.longitudeNumber?.toFixed(3)}` : '—'}</dd></div>
            </dl>

            {(settlement.curation_note || settlement.coordinate_note) && (
              <section className="curator-note"><p className="eyebrow">Curation and location note</p><p>{[settlement.curation_note, settlement.coordinate_note].filter(Boolean).join(' ')}</p></section>
            )}

            <div className="external-links">
              {settlement.wikipedia_url && <a href={settlement.wikipedia_url} target="_blank" rel="noreferrer">Wikipedia <ArrowUpRight /></a>}
              {settlement.wikidata_url && <a href={settlement.wikidata_url} target="_blank" rel="noreferrer">Wikidata <ArrowUpRight /></a>}
            </div>
          </div>
        )}

        {view === 'area' && (
          <section className="detail-view area-detail-view" aria-labelledby="area-detail-title">
            <div className="detail-section-title"><h3 id="area-detail-title">Settlement area</h3><span>{settlement.areaObservations.length} observation{settlement.areaObservations.length === 1 ? '' : 's'}</span></div>
            <p className="area-detail-intro">Area estimates describe the published footprint or extent named for each period. Landmark comparisons give a sense of scale; they compare land area, not population or building height.</p>
            <div className="area-observation-list">
              {settlement.areaObservations.map((observation) => {
                const known = observation.research_status === 'known'
                const sourceUrls = splitSourceUrls(observation.source_url)
                return (
                  <article className={`area-observation-card${known ? '' : ' is-unknown'}${observation.is_preferred ? '' : ' is-alternate'}`} key={observation.observation_id}>
                    <header>
                      <div><p className="eyebrow">{known ? observation.period_label : 'Area not established'}</p><h4>{known ? formatAreaEstimate(observation.area_hectares_display) : 'Unknown'}</h4></div>
                      <span>{observation.is_preferred ? 'Preferred' : 'Alternate estimate'}</span>
                    </header>

                    {known ? (
                      <>
                        <p className="area-km2-value">{formatAreaEstimate(observation.area_km2_display)}</p>
                        <div className="area-comparator-detail">
                          <p className="eyebrow">Picture the scale</p>
                          {observation.comparators.map((comparator) => (
                            <div className="area-landmark" key={comparator.sourceUrl}>
                              <a href={comparator.sourceUrl} target="_blank" rel="noopener noreferrer">{comparator.text}<ArrowUpRight /></a>
                              <p>Reference: {formatAreaEstimate(`${comparator.referenceAreaHectares} ha`)} · {comparator.basis}</p>
                            </div>
                          ))}
                        </div>
                        <dl className="area-metadata-grid">
                          <div><dt>Area basis</dt><dd>{observation.area_basis}</dd></div>
                          <div><dt>Qualifier</dt><dd>{observation.qualifier}</dd></div>
                          <div><dt>Confidence</dt><dd>{observation.confidence}</dd></div>
                          <div><dt>Source type</dt><dd>{[observation.source_tier, observation.source_type].filter(Boolean).join(' · ')}</dd></div>
                        </dl>
                      </>
                    ) : (
                      <p className="unknown-area-explanation">{observation.notes || 'No defensible settlement-footprint estimate was identified.'}</p>
                    )}

                    <div className="area-source-block">
                      <p className="eyebrow">Research source</p>
                      {sourceUrls.length === 1 && <a href={sourceUrls[0]} target="_blank" rel="noopener noreferrer">{observation.source_citation}<ArrowUpRight /></a>}
                      {sourceUrls.length > 1 && (
                        <>
                          <p>{observation.source_citation}</p>
                          <div className="area-source-links">{sourceUrls.map((url, index) => <a href={url} target="_blank" rel="noopener noreferrer" key={url}>Source {index + 1}<ArrowUpRight /></a>)}</div>
                        </>
                      )}
                      {sourceUrls.length === 0 && <p>{observation.source_citation}</p>}
                      {observation.source_locator && <p className="area-source-locator">{formatSourceLocator(observation.source_locator)}</p>}
                      {known && observation.notes && <p className="area-observation-note">{observation.notes}</p>}
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        )}

        {view === 'passages' && (
          <section className="detail-view passages-section" aria-labelledby="passages-title">
            <div className="detail-section-title"><h3 id="passages-title">Excerpts from the book</h3><span>{visibleMentions.length} paragraphs</span></div>
            {matchingIds.size > 0 && <p className="matching-passages-summary" role="status"><strong>{matchingIds.size} matching passage{matchingIds.size === 1 ? '' : 's'}</strong> shown first within the matching sections.</p>}
            {mentionGroups.map(([section, mentions]) => {
              const matchesInGroup = mentions.filter((mention) => matchingIds.has(mention.mention_id)).length
              const isOpen = openGroups.has(section)
              return (
                <details className="mention-group" key={section} open={isOpen} onToggle={(event) => setGroupOpen(section, event.currentTarget.open)}>
                  <summary><span>{section}</span><small>{mentions.length} passage{mentions.length === 1 ? '' : 's'}{matchesInGroup ? ` · ${matchesInGroup} matching` : ''}</small></summary>
                  <div className="mention-group-content">
                    {mentions.map((mention) => (
                      <article className={matchingIds.has(mention.mention_id) ? 'mention-card is-match' : 'mention-card'} id={`mention-${mention.mention_id}`} tabIndex={-1} key={mention.mention_id}>
                        {matchingIds.has(mention.mention_id) && <span className="match-label">{excerptContainsQuery(mention, query) ? 'Search match' : 'Match beyond excerpt'}</span>}
                        <BookPassage mention={mention} query={query} />
                        {(mention.full_bibliography_entries || (!showingNoteMentions && mention.book_note_ids)) && (
                          <details>
                            <summary>{showingNoteMentions ? 'Bibliography' : 'Notes & bibliography'}</summary>
                            {!showingNoteMentions && mention.book_note_ids && <div><b>Book notes</b>{splitDelimitedItems(mention.book_note_ids).map((note) => <p key={note}>{note.replace(/^ch(\d+)-n(\d+)$/, 'Chapter $1, note $2')}</p>)}</div>}
                            {mention.full_bibliography_entries && <div><b>Bibliography</b>{getMentionBibliography(mention).map((reference) => <BibliographyEntry item={reference} key={reference.key} />)}</div>}
                          </details>
                        )}
                      </article>
                    ))}
                  </div>
                </details>
              )
            })}
          </section>
        )}

        {view === 'references' && hasReferences && (
          <section className="detail-view references-view" aria-labelledby="references-title">
            <div className="detail-section-title"><h3 id="references-title">References</h3><span>{references.length} entries</span></div>
            {references.length > 0 && <div className="reference-group">{references.map((reference) => <BibliographyEntry item={reference} key={reference.key} />)}</div>}
          </section>
        )}
      </div>
    </aside>
  )
}
