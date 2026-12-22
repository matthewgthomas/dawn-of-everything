import { describe, expect, it } from 'vitest'
import { excerptWindow } from './website_dataset.mjs'

const quote = (text) => excerptWindow({ complete_paragraph_text: text, matched_aliases: 'Ur | Warka' }).excerpt

describe('sentence excerpts', () => {
  it('includes a complete sentence and five words from each neighbour', () => {
    expect(quote('Before that. The first five travellers came home. Only one of them ever went back to visit Ur in the years that followed. No one knows what happened next. More follows.'))
      .toBe('…first five travellers came home. Only one of them ever went back to visit Ur in the years that followed. No one knows what happened…')
  })

  it('keeps initials and citations together and recognises trailing note numbers', () => {
    expect(quote('Earlier. At Ur, J. Smith et al. (1998) report finds dating to AD 200.12 A short follow-up. Further evidence.'))
      .toBe('Earlier. At Ur, J. Smith et al. (1998) report finds dating to AD 200.12 A short follow-up.…')
    expect(quote('14. Warka was surveyed by excavators.')).toBe('14. Warka was surveyed by excavators.')
  })

  it('merges overlapping context, quotes separate mentions and skips substrings', () => {
    expect(quote('Ur flourished. Later came Warka. Change followed. Urban growth accelerated. People moved. Ur grew again.'))
      .toBe('Ur flourished. Later came Warka. Change followed. … People moved. Ur grew again.')
  })
})
