import { RSRWrongJudgeTypeError } from '../../errors.js'
import { normaliseTally, matchMeta, roundTo, calculateTallyFactory, createMarkReducer, simpleReducer } from '../../helpers/helpers.js'
import type { CompetitionEventModel, JudgeTypeGetter, TableDefinition } from '../types.js'
import { ijruAverage } from '../../helpers/ijru.js'
import { getNoScoreStatuses, noScoreStatusDefinitions } from '../../helpers/no-score.js'

type Option = 'falseSwitches' | 'fallbackJudge'
type Status = 'withinThree' | 'fallbackJudgeUsed'

// deduc
const SpeedDed = 10

// the largest allowed difference between the two closest judges' counts
const MaxDiff = 3

export const speedFallbackJudgeId = 'Sfb'

/**
 * An entry's count is valid when at least two judges are within the allowed
 * margin of each other.
 */
function isWithinMargin (scores: readonly number[]): boolean {
  const sorted = [...scores].sort((a, b) => a - b)
  return sorted.some((score, idx) => idx > 0 && score - (sorted[idx - 1] ?? NaN) <= MaxDiff)
}

// ======
// JUDGES
// ======
export const speedJudge: JudgeTypeGetter< Option> = options => {
  const fieldDefinitions = [{
    schema: 'step',
    name: 'Score',
    min: 0,
    step: 1,
  }] as const
  const id = 'S'
  return {
    id,
    name: 'Speed',
    markDefinitions: fieldDefinitions,
    tallyDefinitions: fieldDefinitions,
    statusDefinitions: noScoreStatusDefinitions,
    createMarkReducer: () => createMarkReducer(simpleReducer, fieldDefinitions),
    calculateTally: calculateTallyFactory(id, simpleReducer, fieldDefinitions),
    calculateJudgeResult: scsh => {
      if (!matchMeta(scsh.meta, { judgeTypeId: id })) throw new RSRWrongJudgeTypeError(scsh.meta.judgeTypeId, id)
      const tally = normaliseTally(fieldDefinitions, scsh.tally)
      // a judge without a score is left out of the entry's count
      const noScore = getNoScoreStatuses(scsh)
      return {
        meta: scsh.meta,
        result: noScore != null ? {} : { a: tally.step ?? 0 },
        statuses: noScore ?? {},
      }
    },
  }
}

/**
 * The fallback judge sits in one additional position beyond the regular panel
 * when the `fallbackJudge` option is enabled. Its count is only used when the
 * regular panel on its own isn't within the allowed margin, see
 * calculateEntry. Who fills the position, for example an AI judge, is a panel
 * decision the model doesn't care about.
 *
 * The score is optional: an entry without one is calculated from the regular
 * panel alone, exactly as if the option was disabled.
 */
export const speedFallbackJudge: JudgeTypeGetter<Option> = options => {
  const fieldDefinitions = [{
    schema: 'step',
    name: 'Score',
    min: 0,
    step: 1,
  }] as const
  const id = speedFallbackJudgeId
  return {
    id,
    name: 'Speed Fallback Judge',
    optional: true,
    markDefinitions: fieldDefinitions,
    tallyDefinitions: fieldDefinitions,
    statusDefinitions: noScoreStatusDefinitions,
    createMarkReducer: () => createMarkReducer(simpleReducer, fieldDefinitions),
    calculateTally: calculateTallyFactory(id, simpleReducer, fieldDefinitions),
    calculateJudgeResult: scsh => {
      if (!matchMeta(scsh.meta, { judgeTypeId: id })) throw new RSRWrongJudgeTypeError(scsh.meta.judgeTypeId, id)
      const tally = normaliseTally(fieldDefinitions, scsh.tally)
      // a judge without a score is left out of the entry's count
      const noScore = getNoScoreStatuses(scsh)
      return {
        meta: scsh.meta,
        result: noScore != null ? {} : { a: tally.step ?? 0 },
        statuses: noScore ?? {},
      }
    },
  }
}

export const speedHeadJudge: JudgeTypeGetter<Option> = options => {
  const falseSwitches = Number.isSafeInteger(options.falseSwitches) && options.falseSwitches as number > 0 ? options.falseSwitches as number : undefined
  const fieldDefinitions = [
    {
      schema: 'step',
      name: 'Score',
      min: 0,
      step: 1,
    },
    {
      schema: 'falseStart',
      name: 'False Start',
      min: 0,
      max: 1,
      step: 1,
    },
    ...(falseSwitches != null
      ? [{
          schema: 'falseSwitch',
          name: 'False Switches',
          min: 0,
          max: falseSwitches,
          step: 1,
        }]
      : []),
  ] as const
  const id = 'Shj'
  return {
    id,
    name: 'Speed Head Judge',
    markDefinitions: fieldDefinitions,
    tallyDefinitions: fieldDefinitions,
    statusDefinitions: noScoreStatusDefinitions,
    createMarkReducer: () => createMarkReducer(simpleReducer, fieldDefinitions),
    calculateTally: calculateTallyFactory(id, simpleReducer, fieldDefinitions),
    calculateJudgeResult: scsh => {
      if (!matchMeta(scsh.meta, { judgeTypeId: id })) throw new RSRWrongJudgeTypeError(scsh.meta.judgeTypeId, id)
      const tally = normaliseTally(fieldDefinitions, scsh.tally)
      const noScore = getNoScoreStatuses(scsh)
      return {
        meta: scsh.meta,
        result: {
          ...(noScore != null ? {} : { a: tally.step ?? 0 }),
          // the head judge's deductions apply even without a count
          m: ((tally.falseStart ?? 0) + (tally.falseSwitch ?? 0)) * SpeedDed,
        },
        statuses: noScore ?? {},
      }
    },
  }
}

// ======
// TABLES
// ======
export const speedPreviewTableHeaders: TableDefinition = {
  headers: [
    { text: 'Steps (a)', key: 'a' },
    { text: 'Deduc (m)', key: 'm' },
    { text: 'Result (R)', key: 'R' },

    { text: 'Reskip Allowed', status: true, key: 'withinThree', formatter: (n) => n ? 'No' : 'Yes' },
  ],
}

export const speedResultTableHeaders: TableDefinition = {
  headers: [
    { text: 'Score', key: 'R', primary: 'score' },
    { text: 'Rank', key: 'S', color: 'red', primary: 'rank' },
  ],
}

export default {
  id: 'ijru.speed@1.0.0',
  name: 'IJRU Speed v1.0.0',
  options: [
    { id: 'falseSwitches', name: 'False Switches', type: 'number' },
    { id: 'fallbackJudge', name: 'Fallback Judge', type: 'boolean' },
  ],
  statusDefinitions: [
    {
      id: 'withinThree',
      name: 'Reskip allowed',
      formatter: (value) => ({
        text: value === false ? 'Yes' : 'No',
        severity: value === false ? 'warning' : 'neutral',
      }),
    },
    {
      id: 'fallbackJudgeUsed',
      name: 'Fallback judge used',
      formatter: (value) => ({
        text: value === true ? 'Yes' : 'No',
        severity: 'neutral',
      }),
    },
  ],
  judges: [speedJudge, speedHeadJudge, speedFallbackJudge],

  calculateEntry (meta, res, options) {
    const results = res.filter(r => matchMeta(r.meta, meta))
    if (!results.length) return

    const fallbackJudge = options.fallbackJudge === true
    const isFallback = (r: typeof results[number]) => r.meta.judgeTypeId === speedFallbackJudgeId
    const getAs = (rs: typeof results) => rs.map(res => res.result.a).filter(a => typeof a === 'number')

    // The fallback judge is never part of the regular panel, and it's ignored
    // entirely unless the option is enabled
    const panelAs = getAs(results.filter(r => !isFallback(r)))
    const allAs = fallbackJudge ? getAs(results) : panelAs

    // Calc a
    // The fallback judge's count is only added when the regular panel on its
    // own isn't within the margin, and adding it makes the entry valid. The
    // entry is then calculated as usual for a panel with one more judge.
    let withinThree = isWithinMargin(panelAs)
    let fallbackJudgeUsed = false
    if (!withinThree && allAs.length > panelAs.length && isWithinMargin(allAs)) {
      withinThree = true
      fallbackJudgeUsed = true
    }
    const a = ijruAverage(fallbackJudgeUsed ? allAs : panelAs) ?? 0

    // Calc m
    const ms = results.map(res => res.result.m).filter(m => typeof m === 'number')
    const m = ijruAverage(ms) ?? 0

    return {
      meta,
      result: {
        a,
        m,
        R: roundTo(a - m, 2),
      },
      statuses: {
        withinThree,
        ...(fallbackJudge ? { fallbackJudgeUsed } : {}),
      },
    }
  },
  rankEntries (res, options) {
    let results = [...res]
    results.sort(function (a, b) {
      return (b.result.R ?? 0) - (a.result.R ?? 0) // sort descending
    })

    const high = results[0]?.result.R ?? 0
    const low = results.length > 1 ? results[results.length - 1]?.result.R ?? 0 : 0

    results = results.map((el, _, arr) => ({
      ...el,
      result: {
        ...el.result,
        S: arr.findIndex(obj => obj.result.R === el.result.R) + 1,
        N: roundTo((((100 - 1) * ((el.result.R ?? 0) - low)) / ((high - low) !== 0 ? high - low : 1)) + 1, 2),
      },
    }))

    return results
  },

  previewTable: options => options.fallbackJudge === true
    ? {
        ...speedPreviewTableHeaders,
        headers: [
          ...speedPreviewTableHeaders.headers,
          { text: 'Fallback Judge Used', status: true, key: 'fallbackJudgeUsed', formatter: (n) => n ? 'Yes' : 'No' },
        ],
      }
    : speedPreviewTableHeaders,
  resultTable: options => speedResultTableHeaders,
} satisfies CompetitionEventModel<Option, Status>
