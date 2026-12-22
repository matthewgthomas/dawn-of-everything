/// <reference types="vite/client" />

declare module 'virtual:atlas-data' {
  const data: Omit<import('./data').Dataset, 'mentions'> & {
    mentions: Omit<import('./data').Mention, 'searchTokens' | 'paragraphSummary'>[]
    vocabulary: string[]
    wordIds: Record<string, number[]>
  }
  export default data
}
