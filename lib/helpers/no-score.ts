import type { ModelStatus } from '../models/types.js'

/**
 * The standard reasons a judge can give for not having a score. `appliesTo`
 * is a hint for which reasons to offer depending on who fills the judge
 * position, the models themselves treat every reason the same.
 */
export const noScoreReasons = [
  { id: 'equipment', name: 'Equipment or technology problem', appliesTo: 'human' },
  { id: 'unableToScore', name: 'Judge was unable to score', appliesTo: 'human' },
  { id: 'lowConfidence', name: 'Confidence threshold not met', appliesTo: 'ai' },
  { id: 'source', name: 'Video or source problem', appliesTo: 'ai' },
  { id: 'other', name: 'Other', appliesTo: 'any' },
] as const satisfies ReadonlyArray<{ id: string, name: string, appliesTo: 'human' | 'ai' | 'any' }>

export type NoScoreReason = typeof noScoreReasons[number]['id']

/**
 * Set on a scoresheet to record that the judge has no score for the entry.
 * The judge's scores are then left out of the entry's calculation, rather
 * than counting as 0.
 */
export interface NoScore {
  reason: NoScoreReason
  /** Free text notes or comments, kept for the record */
  note?: string
}

export type NoScoreStatus = 'noScore' | 'noScoreReason' | 'noScoreNote'

export interface NoScoreStatuses {
  noScore: true
  noScoreReason: NoScoreReason
  noScoreNote?: string
}

/**
 * Returns the statuses a judge result should carry if the scoresheet is
 * flagged as having no score, or undefined if it's a regular scoresheet.
 * Unknown reasons are recorded as `other`.
 */
export function getNoScoreStatuses (scoresheet: { noScore?: unknown }): NoScoreStatuses | undefined {
  const noScore = scoresheet.noScore
  if (typeof noScore !== 'object' || noScore == null) return undefined
  const { reason, note } = noScore as { reason?: unknown, note?: unknown }

  return {
    noScore: true,
    noScoreReason: noScoreReasons.find(r => r.id === reason)?.id ?? 'other',
    ...(typeof note === 'string' && note.length > 0 ? { noScoreNote: note } : {}),
  }
}

/**
 * Status definitions for judge types that support scoresheets flagged as
 * having no score.
 */
export const noScoreStatusDefinitions: ReadonlyArray<ModelStatus<NoScoreStatus>> = [
  {
    id: 'noScore',
    name: 'No score',
    formatter: value => ({
      text: value === true ? 'Yes' : 'No',
      severity: value === true ? 'warning' : 'neutral',
    }),
  },
  {
    id: 'noScoreReason',
    name: 'No score reason',
    formatter: value => ({
      text: noScoreReasons.find(r => r.id === value)?.name ?? '',
      severity: 'neutral',
    }),
  },
  {
    id: 'noScoreNote',
    name: 'No score note',
    formatter: value => ({
      text: typeof value === 'string' ? value : '',
      severity: 'neutral',
    }),
  },
]
