import { RSRWrongJudgeTypeError } from '../errors.js'
import { type GenericMark, type Mark, type JudgeTallyFieldDefinition, type ScoreTally, isClearMark, isUndoMark, type Meta, type EntryResult, type OverallResult, type TableDefinition, type TallyScoresheet, type MarkScoresheet, type ModelOption, type Options } from '../models/types.js'
import { type CompetitionEventDefinition } from '../preconfigured/types.js'

export function isObject (x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x != null && !Array.isArray(x)
}

export function isMarkScoresheet <Schema extends string = string> (scoresheet: unknown): scoresheet is MarkScoresheet<Schema> {
  return isObject(scoresheet) && 'marks' in scoresheet
}

export function isTallyScoresheet <Schema extends string = string> (scoresheet: unknown): scoresheet is TallyScoresheet<Schema> {
  return isObject(scoresheet) && 'tally' in scoresheet
}

/**
 * Rounds a number to the closest multiple of the specified multiple.
 *
 * For example if the multiple is 0.5 and the input is 1.25 the number will be
 * rounded to 1.5
 */
export function roundToMultiple (num: number, multiple: number): number {
  const quotient = num / multiple
  const rounded = Math.sign(quotient) * Math.round(Math.abs(quotient))
  return roundTo(rounded * multiple, 12)
}

/**
 * Rounds a number to the specified number of digits
 */
export function roundTo (n: number, digits = 0): number {
  const multiplicator = Math.pow(10, digits)
  n = n * multiplicator
  const test = (Math.round(n) / multiplicator)
  if (isNaN(test)) return NaN
  return test
}

/**
 * Returns a function that will round a number to the number of digits passed
 * to the outer function. This also casts the result to a string
 *
 * Useful for creating formatters for table headers
 */
export function roundToCurry (digits = 0) {
  return (n: number) => roundTo(n, digits).toFixed(digits)
}

/**
 * Clamps a number to within the specified max and min,
 * if a step size is provided, the number will be rounded to the closest
 * multiple of this step size.
 */
export function clampNumber (n: number, { min, max, step }: { min?: number, max?: number, step?: number }) {
  let num = n
  if (typeof step === 'number') num = roundToMultiple(num, step)
  if (typeof min === 'number' && num < min) num = min
  if (typeof max === 'number' && num > max) num = max
  return num
}

/**
 * Formats a multiplication factor into a percentage adjustment string.
 * For example:
 * - a multiplication factor of 1    (100%) results in an adjustment of  ±0 %
 * - a multiplication factor of 1.35 (135%) results in an adjustment of +35 %
 * - a multiplication factor of 0.77 ( 77%) results in an adjustment of -23 %
 */
export function formatFactor (value: number): string {
  if (typeof value !== 'number' || isNaN(value)) return ''
  else if (value === 1) return '±0 %'
  else if (value > 1) return `+${roundTo((value - 1) * 100, 0)} %`
  else return `-${roundTo((1 - value) * 100, 0)} %`
}

export function filterMarkStream <Schema extends string> (rawMarks: Readonly<Array<Readonly<Mark<Schema>>>>): Array<GenericMark<Schema>> {
  const clearMarkIdx = rawMarks.findLastIndex(mark => mark.schema === 'clear')
  const marks = rawMarks.slice(clearMarkIdx + 1)
  for (let idx = 0; idx < marks.length; idx++) {
    const mark = marks[idx]
    if (isUndoMark(mark)) {
      let targetIdx = -1
      // We're doing an optimised check here since the undone mark need to be
      // before the undo mark, and will most likely be just before teh undo mark
      // therefore findIndex or findLastIndex would be wasteful
      for (let tIdx = idx - 1; tIdx >= 0; tIdx--) {
        if (marks[tIdx]?.sequence === mark.target) {
          targetIdx = tIdx
          break
        }
      }
      if (targetIdx >= 0 && !isUndoMark(marks[targetIdx]) && !isClearMark(marks[targetIdx])) {
        marks.splice(targetIdx, 1)
        idx--
      }
      marks.splice(idx, 1)
      idx--
    }
  }
  return marks as Array<GenericMark<Schema>>
}

export function normaliseTally <TallySchema extends string> (tallyDefinitions?: Readonly<Array<Readonly<JudgeTallyFieldDefinition<TallySchema>>>>, _tally?: Readonly<ScoreTally<TallySchema>>) {
  let tally: ScoreTally<TallySchema> = {}

  if (tallyDefinitions != null) {
    for (const field of tallyDefinitions) {
      const v = _tally?.[field.schema] ?? field.default ?? 0
      if (typeof v !== 'number') continue

      tally[field.schema] = clampNumber(v, field)
    }
  } else if (_tally != null) {
    tally = { ..._tally }
  }

  return tally as Required<ScoreTally<TallySchema>>
}

export interface MarkReducerCacheEntry <MarkSchema extends string, TallySchema extends string = MarkSchema> {
  tally: ScoreTally<TallySchema>
  marks: Array<GenericMark<MarkSchema>>
}
export type MarkReducer<MarkSchema extends string, TallySchema extends string = MarkSchema> = (tally: Required<ScoreTally<TallySchema>>, mark: Readonly<GenericMark<MarkSchema>>, marks: Readonly<Array<Readonly<GenericMark<MarkSchema>>>>) => Required<ScoreTally<TallySchema>>
export interface MarkReducerReturn <MarkSchema extends string, TallySchema extends string = MarkSchema> {
  tally: Readonly<ScoreTally<TallySchema>>
  addMark: (mark: Mark<MarkSchema> | Omit<Mark<MarkSchema>, 'sequence' | 'timestamp'>) => void
}
export function createMarkReducer <MarkSchema extends string, TallySchema extends string = MarkSchema> (
  reducer: MarkReducer<MarkSchema, TallySchema>,
  tallyDefinitions?: Readonly<Array<Readonly<JudgeTallyFieldDefinition<TallySchema>>>>
): MarkReducerReturn<MarkSchema, TallySchema> {
  let nextSeq = 0
  let marks: Array<GenericMark<MarkSchema>> = []
  const tallies = new Map<number, Readonly<Required<ScoreTally<TallySchema>>>>()

  return {
    get tally () {
      return { ...(tallies.get(nextSeq - 1) ?? normaliseTally(tallyDefinitions)) }
    },
    addMark (_mark) {
      const mark: Mark<MarkSchema> = 'timestamp' in _mark && 'sequence' in _mark
        ? _mark
        : {
            sequence: nextSeq,
            timestamp: Date.now(),
            ..._mark,
          } as Mark<MarkSchema>

      if (mark.sequence !== nextSeq) throw new TypeError('Marks must be provided with sequence in order with a starting sequence of 0')

      if (isClearMark(mark)) {
        marks = []
        tallies.set(nextSeq, normaliseTally(tallyDefinitions))
      } else if (isUndoMark(mark)) {
        const targetIdx = marks.findLastIndex(searchMark => searchMark.sequence === mark.target)

        if (targetIdx >= 0 && !isUndoMark(marks[targetIdx]) && !isClearMark(marks[targetIdx])) {
          marks.splice(targetIdx, 1)

          const prevMarkSeq = marks[targetIdx - 1]?.sequence ?? -1
          let tally = { ...(tallies.get(prevMarkSeq) ?? normaliseTally(tallyDefinitions)) }

          for (let idx = targetIdx; idx < marks.length; idx++) {
            const markSlice = marks.slice(0, idx + 1)
            const mark = markSlice.at(-1)
            if (mark != null) {
              tally = reducer({ ...tally }, mark, markSlice)
              tallies.set(mark.sequence, normaliseTally(tallyDefinitions, tally))
            }
          }

          // if we undid the latest mark there won't be any marks to process in
          // the loop
          tallies.set(nextSeq, normaliseTally(tallyDefinitions, tally))
        } else {
          const tally = { ...(tallies.get(nextSeq - 1) ?? normaliseTally(tallyDefinitions)) }
          tallies.set(nextSeq, tally)
        }
      } else {
        marks.push(mark)
        const tally = reducer({ ...(tallies.get(nextSeq - 1) ?? normaliseTally(tallyDefinitions)) }, mark, marks)
        tallies.set(nextSeq, normaliseTally(tallyDefinitions, tally))
      }

      nextSeq++
    },
  }
}

export const simpleReducer: MarkReducer<string, string> = (tally, mark) => {
  tally[mark.schema] = (tally[mark.schema] ?? 0) + (mark.value ?? 1)
  return tally
}

/**
 * Takes a mark scoresheet and returns a tally.
 *
 * Each value of the tally will also be clamped to the specified max, min and
 * step size for that field schema.
 */
export function calculateTallyFactory <MarkSchema extends string, TallySchema extends string = MarkSchema> (judgeTypeId: string, reducerFn: MarkReducer<MarkSchema, TallySchema>, tallyDefinitions: Readonly<Array<JudgeTallyFieldDefinition<TallySchema>>>) {
  return function calculateTally (scoresheet: MarkScoresheet<MarkSchema>) {
    if (!matchMeta(scoresheet.meta, { judgeTypeId })) throw new RSRWrongJudgeTypeError(scoresheet.meta.judgeTypeId, judgeTypeId)

    const reducer = createMarkReducer<MarkSchema, TallySchema>(reducerFn, tallyDefinitions)

    for (const mark of scoresheet.marks) {
      reducer.addMark(mark)
    }

    return {
      meta: scoresheet.meta,
      tally: reducer.tally,
    }
  }
}

/**
 * Given two meta objects this function returns true if all the expected meta
 * fields are present and matching the expected value in the actual meta object.
 */
export function matchMeta (actual: Meta, expected: Partial<Meta>): boolean {
  for (const [k, v] of Object.entries(expected)) {
    if (actual[k] !== v) return false
  }
  return true
}

/**
 * Filters an array of all results into only results of component entries where
 * that participant has results for every competition event of competitionEvents
 */
export function filterParticipatingInAll (results: readonly EntryResult[], competitionEvents: CompetitionEventDefinition[]) {
  const participants = [...new Set(results.map(res => res.meta.participantId))]
    .filter(pId => competitionEvents.every(cEvt =>
      results.find(res => res.meta.participantId === pId && res.meta.competitionEvent === cEvt)
    ))

  return results.filter(res =>
    participants.includes(res.meta.participantId) &&
    competitionEvents.includes(res.meta.competitionEvent)
  )
}

export type OptionProblem = 'unknown' | 'type' | 'enum' | 'min' | 'max' | 'step'

export interface OptionIssue {
  option: string
  problem: OptionProblem
}

export interface CompetitionEventOptionIssue extends OptionIssue {
  competitionEvent: string
}

function findOptionProblem (declaration: Readonly<ModelOption<string>>, value: unknown): OptionProblem | undefined {
  switch (declaration.type) {
    case 'boolean':
      return typeof value === 'boolean' ? undefined : 'type'
    case 'string':
      return typeof value === 'string' ? undefined : 'type'
    case 'enum':
      return declaration.enum.includes(value) ? undefined : 'enum'
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return 'type'
      if (declaration.min != null && value < declaration.min) return 'min'
      if (declaration.max != null && value > declaration.max) return 'max'
      if (declaration.step != null) {
        const steps = (value - (declaration.min ?? 0)) / declaration.step
        // allows for floating point error in decimal steps such as 0.1
        if (Math.abs(steps - Math.round(steps)) > 1e-9) return 'step'
      }
      return undefined
    }
  }
}

/**
 * Checks option values against the options a model, or one of its judge
 * types, declares. An option left unset is valid. Models ignore options they
 * don't declare, and this reports them as unknown, so that a caller storing
 * options can refuse them.
 */
export function validateOptions (declared: Readonly<Array<Readonly<ModelOption<string>>>>, options: Readonly<Options<string>>): OptionIssue[] {
  const issues: OptionIssue[] = []
  for (const [option, value] of Object.entries(options)) {
    if (value === undefined) continue
    const declaration = declared.find(candidate => candidate.id === option)
    const problem = declaration == null ? 'unknown' : findOptionProblem(declaration, value)
    if (problem != null) issues.push({ option, problem })
  }
  return issues
}

/**
 * Checks an overall's options for each of its competition events against the
 * overall model's `competitionEventOptions`.
 */
export function validateCompetitionEventOptions (declared: Readonly<Array<Readonly<ModelOption<string>>>>, competitionEventOptions: Readonly<Record<string, Readonly<Options<string>>>>): CompetitionEventOptionIssue[] {
  return Object.entries(competitionEventOptions).flatMap(([competitionEvent, options]) =>
    validateOptions(declared, options).map(issue => ({ ...issue, competitionEvent }))
  )
}

/**
 * Returns the options with each declared default filled in where the option
 * is unset, which is how the model scores them.
 */
export function applyOptionDefaults <Option extends string> (declared: Readonly<Array<Readonly<ModelOption<Option>>>>, options: Readonly<Options<Option>>): Options<Option> {
  const resolved: Options<Option> = { ...options }
  for (const declaration of declared) {
    if (resolved[declaration.id] === undefined && declaration.default !== undefined) resolved[declaration.id] = declaration.default
  }
  return resolved
}

const cEvtRegex = /^e\.(?<org>[a-z0-9-]+)\.(?<type>fs|sp|oa)\.(?<discipline>sr|dd|wh|ts|xd|lr)\.(?<eventAbbr>[a-z0-9-]+)\.(?<numParticipants>\d+)\.(?<timing>(?:\d+(?:x\d+)?))(?:@(?<version>[a-z0-9-.]+))?$/
export function parseCompetitionEventDefinition (competitionEvent: string) {
  const match = cEvtRegex.exec(competitionEvent)
  if (match?.groups == null) throw new TypeError(`Not a valid competition event, got ${competitionEvent}`)
  const { org = '', type = '', discipline = '', eventAbbr = '', numParticipants = '', timing = '', version } = match.groups
  return {
    org,
    type: type as 'fs' | 'sp' | 'oa',
    discipline: discipline as 'sr' | 'dd' | 'wh' | 'ts' | 'xd' | 'lr',
    eventAbbr,
    numParticipants: parseInt(numParticipants, 10),
    timing,
    version: version ?? null as string | null,
  }
}

function pickResultKeys (result: Readonly<Record<string, number>>, allowedKeys: ReadonlySet<string>): Record<string, number> {
  const picked: Record<string, number> = {}
  for (const key of Object.keys(result)) {
    if (allowedKeys.has(key)) picked[key] = result[key]
  }
  return picked
}

/**
 * Removes properties from each result's `result` (and `componentResults[event].result`
 * for overall results) that are not displayed by the given table definition.
 */
export function scrubForPublic (table: Readonly<TableDefinition>, results: ReadonlyArray<Readonly<EntryResult>>): EntryResult[]
export function scrubForPublic (table: Readonly<TableDefinition>, results: ReadonlyArray<Readonly<OverallResult>>): OverallResult[]
export function scrubForPublic (table: Readonly<TableDefinition>, results: ReadonlyArray<Readonly<EntryResult | OverallResult>>): Array<EntryResult | OverallResult>
export function scrubForPublic (table: Readonly<TableDefinition>, results: ReadonlyArray<Readonly<EntryResult | OverallResult>>): Array<EntryResult | OverallResult> {
  const topLevelKeys = new Set<string>()
  const componentKeys = new Map<string, Set<string>>()

  for (const header of table.headers) {
    if (header.status === true) continue
    if (header.component != null) {
      let keys = componentKeys.get(header.component)
      if (keys == null) {
        keys = new Set<string>()
        componentKeys.set(header.component, keys)
      }
      keys.add(header.key)
    } else {
      topLevelKeys.add(header.key)
    }
  }

  const emptySet = new Set<string>()
  return results.map(entry => {
    const scrubbedResult = pickResultKeys(entry.result, topLevelKeys)
    if ('componentResults' in entry) {
      const scrubbedComponents: Record<string, EntryResult> = {}
      for (const [cEvt, compEntry] of Object.entries(entry.componentResults)) {
        scrubbedComponents[cEvt] = {
          ...compEntry,
          result: pickResultKeys(compEntry.result, componentKeys.get(cEvt) ?? emptySet),
        }
      }
      return {
        ...entry,
        result: scrubbedResult,
        componentResults: scrubbedComponents,
      }
    }
    return {
      ...entry,
      result: scrubbedResult,
    }
  })
}
