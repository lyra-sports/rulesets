import { RSRWrongJudgeTypeError } from '../../errors.js'
import { normaliseTally, matchMeta, roundToCurry, calculateTallyFactory, createMarkReducer, simpleReducer } from '../../helpers/helpers.js'
import type { CompetitionEventModel, EntryResult, JudgeTypeGetter, TableDefinition } from '../types.js'

type Option = 'countsMistakes'
type Status = 'mistakeJudges' | 'unresolvedTie'

type Category = 'J' | 'T' | 'E' | 'S'
type ScoreSchema = 'jumperScore' | 'turnerScore' | 'expressionScore' | 'stagingScore'

const categories = ['J', 'T', 'E', 'S'] as const

/** Number of judges, picked at random before the event, whose mistakes count */
export const mistakeJudgeCount = 7
/** No mistake bonus, Bm, when the median number of mistakes is 0 */
export const noMistakeBonus = 5

/**
 * The mistake deduction, M, for the median number of mistakes. 7 or more
 * mistakes are all deducted 15 points.
 */
export function mistakeDeduction (mistakes: number): number {
  const table = [0, 1, 2, 4, 6, 9, 12]
  return table[mistakes] ?? 15
}

// ======
// JUDGES
// ======
function judgeFactory (id: Category, name: string, scoreSchema: ScoreSchema): JudgeTypeGetter<Option> {
  return options => {
    const countsMistakes = options.countsMistakes === true
    const fieldDefinitions = [
      {
        schema: scoreSchema,
        name: `${name} Score`,
        min: 0,
        max: 10,
        step: 1,
      },
      {
        schema: 'miss',
        name: 'Mistakes',
        min: 0,
        step: 1,
      },
      {
        schema: 'bonus',
        name: 'Surprise Bonus',
        min: 0,
        max: 1,
        step: 1,
      },
    ] as const

    return {
      id,
      name,
      options: [
        { id: 'countsMistakes', name: 'Counts Mistakes', type: 'boolean' },
      ],
      markDefinitions: fieldDefinitions,
      tallyDefinitions: fieldDefinitions,
      statusDefinitions: [
        {
          id: 'countsMistakes',
          name: 'Counts Mistakes',
          formatter: value => ({ text: value === true ? 'Yes' : 'No', severity: 'neutral' }),
        },
      ],
      createMarkReducer: () => createMarkReducer(simpleReducer, fieldDefinitions),
      calculateTally: calculateTallyFactory(id, simpleReducer, fieldDefinitions),
      calculateJudgeResult: scsh => {
        if (!matchMeta(scsh.meta, { judgeTypeId: id })) throw new RSRWrongJudgeTypeError(scsh.meta.judgeTypeId, id)
        const tally = normaliseTally(fieldDefinitions, scsh.tally)

        return {
          meta: scsh.meta,
          result: {
            S: tally[scoreSchema],
            Bs: tally.bonus,
            nm: tally.miss,
          },
          statuses: {
            countsMistakes,
          },
        }
      },
    }
  }
}

export const jumperJudge = judgeFactory('J', 'Jumper', 'jumperScore')
export const turnerJudge = judgeFactory('T', 'Turner', 'turnerScore')
export const expressionJudge = judgeFactory('E', 'Expression', 'expressionScore')
export const stagingJudge = judgeFactory('S', 'Staging', 'stagingScore')

// =======
// RANKING
// =======

/**
 * The plain category averages, highest first, as distinct values with how
 * many categories reached each one.
 */
function distinctAverages (result: EntryResult): Array<{ value: number, count: number }> {
  const averages = categories
    .map(c => result.result[`a${c}`])
    .filter(a => typeof a === 'number')
    .sort((a, b) => b - a)
  const distinct: Array<{ value: number, count: number }> = []
  for (const value of averages) {
    const last = distinct.at(-1)
    if (last?.value === value) last.count++
    else distinct.push({ value, count: 1 })
  }
  return distinct
}

const nthAverage = (n: number) => (result: EntryResult) => distinctAverages(result)[n]?.value ?? -Infinity
const nthAverageCount = (n: number) => (result: EntryResult) => distinctAverages(result)[n]?.count ?? 0

/**
 * The tie-breaks for DDC performance ties at 1st to 3rd place, in order. Each
 * returns a number where higher places higher. They're applied one at a time,
 * so a tie that a step leaves at 4th place or lower stays shared.
 */
const tieBreaks: Array<(result: EntryResult) => number> = [
  result => result.result.Bs ?? 0,
  nthAverage(0),
  nthAverageCount(0),
  nthAverage(1),
  nthAverageCount(1),
  nthAverage(2),
  nthAverageCount(2),
  nthAverage(3),
  nthAverageCount(3),
]

/**
 * Splits items that are already sorted by `key` into groups with equal keys.
 */
function groupSorted <T> (items: readonly T[], key: (item: T) => unknown): T[][] {
  const groups: T[][] = []
  let prevKey: unknown
  for (const item of items) {
    const k = key(item)
    const last = groups.at(-1)
    if (last != null && k === prevKey) last.push(item)
    else groups.push([item])
    prevKey = k
  }
  return groups
}

/**
 * Assigns ranks to a group of entries with the same result that starts at
 * rank `rank`, splitting it with the tie-breaks from `step` onwards.
 */
function rankTie (group: EntryResult[], rank: number, step: number): EntryResult[] {
  const tieBreak = tieBreaks[step]
  if (group.length === 1 || rank > 3 || tieBreak == null) {
    // left to the judges' vote
    const unresolvedTie = group.length > 1 && rank <= 3
    return group.map(el => {
      const statuses = { ...el.statuses }
      if (unresolvedTie) statuses.unresolvedTie = true
      return { ...el, result: { ...el.result, S: rank }, statuses }
    })
  }

  const sorted = [...group].sort((a, b) => tieBreak(b) - tieBreak(a))
  const ranked: EntryResult[] = []
  for (const subGroup of groupSorted(sorted, tieBreak)) {
    ranked.push(...rankTie(subGroup, rank + ranked.length, step + 1))
  }
  return ranked
}

// ======
// TABLES
// ======
export const ddcPreviewTableHeaders: TableDefinition = {
  headers: [
    { text: 'Jumper (SJ)', key: 'SJ', formatter: roundToCurry(0) },
    { text: 'Turner (ST)', key: 'ST', formatter: roundToCurry(0) },
    { text: 'Expression (SE)', key: 'SE', formatter: roundToCurry(0) },
    { text: 'Staging (SS)', key: 'SS', formatter: roundToCurry(0) },
    { text: 'Surprise Bonus (Bs)', key: 'Bs', formatter: roundToCurry(0) },
    { text: 'Mistakes (nm)', key: 'nm', formatter: roundToCurry(0) },
    { text: 'No Mistake Bonus (Bm)', key: 'Bm', formatter: roundToCurry(0) },
    { text: 'Deduc (M)', key: 'M', formatter: roundToCurry(0) },
    { text: 'Result (R)', key: 'R', formatter: roundToCurry(0) },

    { text: 'Mistake Judges', key: 'mistakeJudges', status: true, formatter: n => `${n as number} of ${mistakeJudgeCount}` },
  ],
}

export const ddcResultTableHeaders: TableDefinition = {
  headers: [
    { text: 'Jumper', key: 'SJ', color: 'gray', formatter: roundToCurry(0) },
    { text: 'Turner', key: 'ST', color: 'gray', formatter: roundToCurry(0) },
    { text: 'Expression', key: 'SE', color: 'gray', formatter: roundToCurry(0) },
    { text: 'Staging', key: 'SS', color: 'gray', formatter: roundToCurry(0) },
    { text: 'Surprise Bonus', key: 'Bs', color: 'gray', formatter: roundToCurry(0) },
    { text: 'No Mistake Bonus', key: 'Bm', color: 'gray', formatter: roundToCurry(0) },
    { text: 'Deduc', key: 'M', color: 'gray', formatter: roundToCurry(0) },

    { text: 'Score', key: 'R', formatter: roundToCurry(0), primary: 'score' },
    { text: 'Rank', key: 'S', color: 'red', primary: 'rank' },
  ],
}

export default {
  id: 'ijru.freestyle.ddc@4.0.0',
  name: 'IJRU DDC Performance v4.0.0',
  options: [],
  statusDefinitions: [
    {
      id: 'mistakeJudges',
      name: 'Mistake judges',
      formatter: value => ({
        text: `${value as number} of ${mistakeJudgeCount}`,
        severity: value === mistakeJudgeCount ? 'success' : 'error',
      }),
    },
    {
      id: 'unresolvedTie',
      name: 'Tie for 1st to 3rd place',
      formatter: value => ({
        text: value === true ? 'Judges vote' : 'No',
        severity: value === true ? 'warning' : 'neutral',
      }),
    },
  ],
  judges: [jumperJudge, turnerJudge, expressionJudge, stagingJudge],

  calculateEntry (meta, res, options) {
    const results = res.filter(r => matchMeta(r.meta, meta))
    if (!results.length) return

    const raw: Record<string, number> = {}

    let sum = 0
    for (const c of categories) {
      const scores = results
        .filter(r => r.meta.judgeTypeId === c)
        .map(r => r.result.S)
        .filter(s => typeof s === 'number')
      const categorySum = scores.reduce((a, b) => a + b, 0)
      raw[`S${c}`] = categorySum
      // plain average for the tie-breaks, not the IJRU averaging rule
      if (scores.length > 0) raw[`a${c}`] = categorySum / scores.length
      sum += categorySum
    }

    raw.Bs = results
      .map(r => r.result.Bs)
      .filter(b => typeof b === 'number')
      .reduce((a, b) => a + b, 0)

    const mistakes = results
      .filter(r => r.statuses.countsMistakes === true)
      .map(r => r.result.nm)
      .filter(nm => typeof nm === 'number')
      .sort((a, b) => a - b)
    const statuses = { mistakeJudges: mistakes.length }

    // median of 7
    const nm = mistakes[Math.floor(mistakeJudgeCount / 2)]
    if (mistakes.length !== mistakeJudgeCount || nm == null) return { meta, result: raw, statuses }

    raw.nm = nm
    raw.M = mistakeDeduction(nm)
    raw.Bm = nm === 0 ? noMistakeBonus : 0
    raw.R = Math.max(sum + raw.Bs + raw.Bm - raw.M, 0)

    return { meta, result: raw, statuses }
  },
  rankEntries (res, options) {
    const scored = res.filter(el => typeof el.result.R === 'number')
    const unscored = res.filter(el => typeof el.result.R !== 'number')
    scored.sort((a, b) => (b.result.R ?? 0) - (a.result.R ?? 0))

    const ranked: EntryResult[] = []
    for (const group of groupSorted(scored, el => el.result.R)) {
      ranked.push(...rankTie(group, ranked.length + 1, 0))
    }

    return [...ranked, ...unscored]
  },

  previewTable: options => ddcPreviewTableHeaders,
  resultTable: options => ddcResultTableHeaders,
} satisfies CompetitionEventModel<Option, Status>
