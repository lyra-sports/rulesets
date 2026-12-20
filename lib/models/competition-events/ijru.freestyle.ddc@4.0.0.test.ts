import assert from 'node:assert'
import test from 'node:test'
import * as mod from './ijru.freestyle.ddc@4.0.0.js'
import type { EntryMeta, EntryResult, JudgeMeta, JudgeResult, JudgeTypeGetter } from '../types.js'
import { RSRWrongJudgeTypeError } from '../../errors.js'
import { markGeneratorFactory } from '../../helpers/helpers.test.js'

const competitionEvent = 'e.ddc.fs.dd.ddcf.3.180@4.0.0'

// The panel is always 10 judges. Scoring's legacy model counted the mistakes
// of positions 1, 4, 5, 6, 7, 8 and 9.
const panel: Array<{ judge: JudgeTypeGetter, schema: string, countsMistakes: boolean }> = [
  { judge: mod.jumperJudge, schema: 'jumperScore', countsMistakes: true },
  { judge: mod.jumperJudge, schema: 'jumperScore', countsMistakes: false },
  { judge: mod.turnerJudge, schema: 'turnerScore', countsMistakes: false },
  { judge: mod.turnerJudge, schema: 'turnerScore', countsMistakes: true },
  { judge: mod.expressionJudge, schema: 'expressionScore', countsMistakes: true },
  { judge: mod.expressionJudge, schema: 'expressionScore', countsMistakes: true },
  { judge: mod.expressionJudge, schema: 'expressionScore', countsMistakes: true },
  { judge: mod.stagingJudge, schema: 'stagingScore', countsMistakes: true },
  { judge: mod.stagingJudge, schema: 'stagingScore', countsMistakes: true },
  { judge: mod.stagingJudge, schema: 'stagingScore', countsMistakes: false },
]

/**
 * Scores an entry through the judges, one [score, bonus, mistakes] per panel
 * position.
 */
function judgeEntry (entryId: string, sheets: Array<[number, number, number]>, countsMistakes = panel.map(p => p.countsMistakes)): JudgeResult[] {
  return sheets.map(([score, bonus, miss], idx) => {
    const position = panel[idx]
    if (position == null) throw new TypeError('Too many scoresheets')
    const judge = position.judge({ countsMistakes: countsMistakes[idx] })
    const meta: JudgeMeta = { judgeId: idx + 1, judgeTypeId: judge.id, entryId, participantId: entryId, competitionEvent }
    return judge.calculateJudgeResult({ meta, tally: { [position.schema]: score, bonus, miss } })
  })
}

const entryMeta = (id: string): EntryMeta => ({ entryId: id, participantId: id, competitionEvent })

void test('ijru.freestyle.ddc@4.0.0', async t => {
  await t.test('mistakeDeduction', () => {
    assert.deepStrictEqual(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 20].map(mod.mistakeDeduction),
      [0, 1, 2, 4, 6, 9, 12, 15, 15, 15]
    )
  })

  for (const [getter, id, schema] of [
    [mod.jumperJudge, 'J', 'jumperScore'],
    [mod.turnerJudge, 'T', 'turnerScore'],
    [mod.expressionJudge, 'E', 'expressionScore'],
    [mod.stagingJudge, 'S', 'stagingScore'],
  ] as const) {
    await t.test(`${id} judge`, async t => {
      const meta: JudgeMeta = { judgeId: 1, judgeTypeId: id, entryId: '1', participantId: '1', competitionEvent }
      assert.strictEqual(getter({}).id, id)

      await t.test('declares the countsMistakes judge option', () => {
        assert.deepStrictEqual(getter({}).options?.map(o => [o.id, o.type]), [['countsMistakes', 'boolean']])
      })

      await t.test('Throws on incorrect meta.judgeTypeId', () => {
        const other = id === 'J' ? 'T' : 'J'
        assert.throws(
          () => getter({}).calculateTally({ meta: { ...meta, judgeTypeId: other }, marks: [] }),
          new RSRWrongJudgeTypeError(other, id)
        )
        assert.throws(
          () => getter({}).calculateJudgeResult({ meta: { ...meta, judgeTypeId: other }, tally: {} }),
          new RSRWrongJudgeTypeError(other, id)
        )
      })

      await t.test('calculates a tally scoresheet', () => {
        assert.deepStrictEqual(
          getter({ countsMistakes: true }).calculateJudgeResult({ meta, tally: { [schema]: 8, bonus: 1, miss: 2 } }),
          { meta, result: { S: 8, Bs: 1, nm: 2 }, statuses: { countsMistakes: true } }
        )
      })

      await t.test('mistakes only count when the judge option says so', () => {
        assert.deepStrictEqual(
          getter({}).calculateJudgeResult({ meta, tally: { [schema]: 8, bonus: 1, miss: 2 } }).statuses,
          { countsMistakes: false }
        )
        assert.deepStrictEqual(
          getter({ countsMistakes: 'yes' }).calculateJudgeResult({ meta, tally: {} }).statuses,
          { countsMistakes: false }
        )
      })

      await t.test('defaults to 0 for a blank scoresheet', () => {
        assert.deepStrictEqual(
          getter({}).calculateJudgeResult({ meta, tally: {} }).result,
          { S: 0, Bs: 0, nm: 0 }
        )
      })

      await t.test('caps the score at 10 and the bonus at 1', () => {
        assert.deepStrictEqual(
          getter({}).calculateJudgeResult({ meta, tally: { [schema]: 12, bonus: 3, miss: 9 } }).result,
          { S: 10, Bs: 1, nm: 9 }
        )
      })

      await t.test('calculates a mark scoresheet', () => {
        const m = markGeneratorFactory()
        assert.deepStrictEqual(
          getter({}).calculateTally({
            meta,
            marks: [
              m(schema, { value: 7 }),
              m('miss'),
              m('miss'),
              m('undo', { target: 2 }),
              m('bonus'),
            ],
          }),
          { meta, tally: { [schema]: 7, miss: 1, bonus: 1 } }
        )
      })
    })
  }

  await t.test('calculateEntry', async t => {
    await t.test('returns undefined without judge results for the entry', () => {
      assert.strictEqual(mod.default.calculateEntry(entryMeta('1'), judgeEntry('2', [[5, 0, 0]]), {}), undefined)
    })

    await t.test('sums the judges, the surprise bonus and the mistake deduction', () => {
      // Entry A from the rulebook's ranking example, with mistakes
      const results = judgeEntry('1', [
        [9, 1, 1], [9, 0, 4], // J
        [9, 0, 0], [8, 0, 2], // T
        [9, 1, 1], [9, 1, 0], [9, 0, 3], // E
        [8, 0, 1], [8, 0, 1], [7, 0, 0], // S
      ])
      const entry = mod.default.calculateEntry(entryMeta('1'), results, {})
      // mistakes of the counting judges: 1, 2, 1, 0, 3, 1, 1 -> median 1
      assert.deepStrictEqual(entry, {
        meta: entryMeta('1'),
        result: {
          SJ: 18,
          aJ: 9,
          ST: 17,
          aT: 8.5,
          SE: 27,
          aE: 9,
          SS: 23,
          aS: 23 / 3,
          Sb: 85,
          Bs: 3,
          nm: 1,
          M: 1,
          Bm: 0,
          R: 87,
        },
        statuses: { mistakeJudges: 7 },
      })
    })

    await t.test('gives the no mistake bonus when the median is 0', () => {
      const results = judgeEntry('1', [
        [10, 1, 0], [10, 1, 5],
        [10, 1, 0], [10, 1, 0],
        [10, 1, 1], [10, 1, 0], [10, 1, 0],
        [10, 1, 0], [10, 1, 2], [10, 1, 9],
      ])
      const entry = mod.default.calculateEntry(entryMeta('1'), results, {})
      assert.deepStrictEqual(
        [entry?.result.nm, entry?.result.Bm, entry?.result.M, entry?.result.R],
        [0, 5, 0, 115]
      )
    })

    await t.test('ignores the mistakes of judges that do not count them', () => {
      // positions 2, 3 and 10 count 20 mistakes each, the rest 4
      const results = judgeEntry('1', [
        [5, 0, 4], [5, 0, 20],
        [5, 0, 20], [5, 0, 4],
        [5, 0, 4], [5, 0, 4], [5, 0, 4],
        [5, 0, 4], [5, 0, 4], [5, 0, 20],
      ])
      const entry = mod.default.calculateEntry(entryMeta('1'), results, {})
      assert.deepStrictEqual([entry?.result.nm, entry?.result.M, entry?.result.R], [4, 6, 44])
    })

    await t.test('deducts 15 for 7 or more mistakes', () => {
      const results = judgeEntry('1', Array<[number, number, number]>(10).fill([5, 0, 8]))
      const entry = mod.default.calculateEntry(entryMeta('1'), results, {})
      assert.deepStrictEqual([entry?.result.nm, entry?.result.M, entry?.result.R], [8, 15, 35])
    })

    await t.test('does not go below 0', () => {
      const results = judgeEntry('1', Array<[number, number, number]>(10).fill([1, 0, 7]))
      assert.strictEqual(mod.default.calculateEntry(entryMeta('1'), results, {})?.result.R, 0)
    })

    for (const counting of [6, 8]) {
      await t.test(`has no result when ${counting} judges count mistakes`, () => {
        const countsMistakes = panel.map((_, idx) => idx < counting)
        const results = judgeEntry('1', Array<[number, number, number]>(10).fill([5, 1, 0]), countsMistakes)
        const entry = mod.default.calculateEntry(entryMeta('1'), results, {})
        assert.strictEqual(entry?.result.R, undefined)
        assert.strictEqual(entry?.result.nm, undefined)
        assert.strictEqual(entry?.result.SJ, 10)
        assert.strictEqual(entry?.result.Bs, 10)
        assert.deepStrictEqual(entry?.statuses, { mistakeJudges: counting })
        assert.deepStrictEqual(
          mod.default.statusDefinitions.find(s => s.id === 'mistakeJudges')?.formatter(counting),
          { text: `${counting} of 7`, severity: 'error' }
        )
      })
    }
  })

  await t.test('rankEntries', async t => {
    const entry = (id: string, R: number | undefined, Bs: number, [aJ, aT, aE, aS]: number[] = [5, 5, 5, 5]): EntryResult => ({
      meta: entryMeta(id),
      result: { ...(R != null ? { R } : {}), Bs, aJ: aJ ?? 0, aT: aT ?? 0, aE: aE ?? 0, aS: aS ?? 0 },
      statuses: { mistakeJudges: R != null ? 7 : 6 },
    })
    const ranks = (results: EntryResult[]) => results.map(el => [el.meta.entryId, el.result.S, el.statuses.unresolvedTie])

    await t.test('ranks by result', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([entry('1', 70, 0), entry('2', 90, 0), entry('3', 80, 0)], {})),
        [['2', 1, undefined], ['3', 2, undefined], ['1', 3, undefined]]
      )
    })

    await t.test('breaks a tie with the surprise bonus', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([entry('1', 90, 2), entry('2', 90, 5)], {})),
        [['2', 1, undefined], ['1', 2, undefined]]
      )
    })

    await t.test('breaks a tie with the highest category average', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([entry('1', 90, 2, [9, 8, 8, 8]), entry('2', 90, 2, [8, 9.5, 8, 7])], {})),
        [['2', 1, undefined], ['1', 2, undefined]]
      )
    })

    await t.test('breaks a tie with the number of categories at the highest average, as in the rulebook', () => {
      const a = entry('A', 87, 3, [9, 8.5, 9, 23 / 3])
      const b = entry('B', 87, 3, [9, 8.5, 26 / 3, 8])
      assert.deepStrictEqual(ranks(mod.default.rankEntries([b, a], {})), [['A', 1, undefined], ['B', 2, undefined]])
    })

    await t.test('breaks a tie with the second highest average and its count', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([entry('1', 90, 2, [9, 7, 7, 6]), entry('2', 90, 2, [9, 8, 6, 6])], {})),
        [['2', 1, undefined], ['1', 2, undefined]]
      )
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([entry('1', 90, 2, [9, 8, 6, 6]), entry('2', 90, 2, [9, 8, 8, 6])], {})),
        [['2', 1, undefined], ['1', 2, undefined]]
      )
    })

    await t.test('breaks a tie with the third and fourth highest averages', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([entry('1', 90, 2, [9, 8, 7, 5]), entry('2', 90, 2, [9, 8, 7, 6])], {})),
        [['2', 1, undefined], ['1', 2, undefined]]
      )
    })

    await t.test('leaves a full tie for 1st to 3rd to the judges', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([entry('1', 90, 2), entry('2', 90, 2), entry('3', 80, 2)], {})),
        [['1', 1, true], ['2', 1, true], ['3', 3, undefined]]
      )
    })

    await t.test('does not break ties at 4th or lower', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([
          entry('1', 100, 0), entry('2', 95, 0), entry('3', 90, 0),
          entry('4', 80, 1), entry('5', 80, 6),
          entry('6', 70, 0),
        ], {})),
        [['1', 1, undefined], ['2', 2, undefined], ['3', 3, undefined], ['4', 4, undefined], ['5', 4, undefined], ['6', 6, undefined]]
      )
    })

    await t.test('stops breaking a tie once what is left of it is at 4th or lower', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([
          entry('1', 100, 0), entry('2', 95, 0),
          entry('3', 90, 1, [9, 5, 5, 5]), entry('4', 90, 1, [5, 5, 5, 5]), entry('5', 90, 4),
        ], {})),
        [['1', 1, undefined], ['2', 2, undefined], ['5', 3, undefined], ['3', 4, undefined], ['4', 4, undefined]]
      )
    })

    await t.test('leaves entries without a result unranked at the end', () => {
      assert.deepStrictEqual(
        ranks(mod.default.rankEntries([entry('1', undefined, 9), entry('2', 50, 0)], {})),
        [['2', 1, undefined], ['1', undefined, undefined]]
      )
    })
  })

  await t.test('formats statuses', () => {
    const format = (id: string, value: unknown) => mod.default.statusDefinitions.find(s => s.id === id)?.formatter(value)
    assert.deepStrictEqual(format('mistakeJudges', 7), { text: '7 of 7', severity: 'neutral' })
    assert.deepStrictEqual(format('unresolvedTie', true), { text: 'Judges vote', severity: 'warning' })
    assert.deepStrictEqual(format('unresolvedTie', undefined), { text: 'No', severity: 'neutral' })

    const judgeStatus = mod.jumperJudge({}).statusDefinitions.find(s => s.id === 'countsMistakes')
    assert.deepStrictEqual(judgeStatus?.formatter(true), { text: 'Yes', severity: 'neutral' })
    assert.deepStrictEqual(judgeStatus?.formatter(false), { text: 'No', severity: 'neutral' })
  })

  await t.test('tables', () => {
    assert.ok(mod.default.previewTable({}).headers.length > 0)
    assert.deepStrictEqual(mod.default.resultTable({}).headers.map(h => h.key), ['Sb', 'Bs', 'Bm', 'M', 'R', 'S'])
  })
})
