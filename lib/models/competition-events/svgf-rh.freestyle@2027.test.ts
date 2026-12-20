import assert from 'node:assert'
import test from 'node:test'
import * as mod from './svgf-rh.freestyle@2027.js'
import { type EntryMeta, type EntryResult, type JudgeMeta } from '../types.js'
import { RSRWrongJudgeTypeError } from '../../errors.js'

const model = mod.default

function entryResult (participantId: string, result: Record<string, number>): EntryResult {
  const meta: EntryMeta = {
    entryId: participantId,
    participantId,
    competitionEvent: 'e.svgf.fs.sr.srtf-rh.4.75@2027',
  }
  return { meta, result, statuses: {} }
}

void test('svgf-rh.freestyle@2027', async t => {
  await t.test('presentationJudge', async t => {
    const meta: JudgeMeta = {
      judgeId: '1',
      judgeTypeId: 'P',
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.svgf.fs.sr.srtf-rh.4.75@2027',
    }

    await t.test('throws on incorrect meta.judgeTypeId', () => {
      const judge = mod.presentationJudge({})
      assert.throws(
        () => judge.calculateJudgeResult({ meta: { ...meta, judgeTypeId: 'D' }, tally: {} }),
        RSRWrongJudgeTypeError
      )
    })

    await t.test('only judges interactions when the interactions option is set', () => {
      assert.ok(mod.presentationJudge({ interactions: true }).markDefinitions.some(f => f.schema === 'interactions'))
      assert.ok(!mod.presentationJudge({}).markDefinitions.some(f => f.schema === 'interactions'))
    })

    await t.test('counts interactions towards the score', () => {
      const tally = { musicality: 5, interactions: 4, movement: 5, formExecution: 5, impression: 5, miss: 3 }
      assert.strictEqual(mod.presentationJudge({ interactions: true }).calculateJudgeResult({ meta, tally }).result.P, 32)
      assert.strictEqual(mod.presentationJudge({}).calculateJudgeResult({ meta, tally }).result.P, 28)
    })
  })

  await t.test('difficultyJudge', async t => {
    const meta: JudgeMeta = {
      judgeId: '1',
      judgeTypeId: 'D',
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.svgf.fs.sr.srtf-rh.4.75@2027',
    }

    await t.test('throws on incorrect meta.judgeTypeId', () => {
      const judge = mod.difficultyJudge({})
      assert.throws(
        () => judge.calculateJudgeResult({ meta: { ...meta, judgeTypeId: 'P' }, tally: {} }),
        RSRWrongJudgeTypeError
      )
    })

    await t.test('has levels 0.5 to 4', () => {
      assert.deepStrictEqual(
        mod.difficultyJudge({}).markDefinitions.map(f => f.schema),
        ['diffL0.5', 'diffL1', 'diffL2', 'diffL3', 'diffL4']
      )
    })

    await t.test('does not count level 5 skills', () => {
      const judge = mod.difficultyJudge({})
      const result = judge.calculateJudgeResult({ meta, tally: { 'diffL0.5': 2, diffL1: 1, diffL4: 1, diffL5: 3 } })
      assert.strictEqual(result.result.D, 0.5 * 2 + 1 + 2.5)
    })
  })

  await t.test('rankEntries', async t => {
    function ranks (results: EntryResult[]) {
      return model.rankEntries(results, {}).map(r => ({
        participantId: r.meta.participantId,
        CRank: r.result.CRank,
        DRank: r.result.DRank,
        T: r.result.T,
        S: r.result.S,
      }))
    }

    await t.test('ranks by lowest rank sum', () => {
      assert.deepStrictEqual(ranks([
        entryResult('a', { P: 30, D: 10 }),
        entryResult('b', { P: 40, D: 20 }),
        entryResult('c', { P: 35, D: 5 }),
      ]), [
        { participantId: 'b', CRank: 1, DRank: 1, T: 2, S: 1 },
        { participantId: 'c', CRank: 2, DRank: 3, T: 5, S: 2 },
        { participantId: 'a', CRank: 3, DRank: 2, T: 5, S: 3 },
      ])
    })

    await t.test('shares the rank when rank sum and presentation are equal, and skips the next rank', () => {
      assert.deepStrictEqual(ranks([
        entryResult('a', { P: 40, D: 10 }),
        entryResult('b', { P: 30, D: 20 }),
        entryResult('c', { P: 40, D: 10 }),
        entryResult('d', { P: 20, D: 5 }),
      ]), [
        { participantId: 'a', CRank: 1, DRank: 2, T: 3, S: 1 },
        { participantId: 'c', CRank: 1, DRank: 2, T: 3, S: 1 },
        { participantId: 'b', CRank: 3, DRank: 1, T: 4, S: 3 },
        { participantId: 'd', CRank: 4, DRank: 4, T: 8, S: 4 },
      ])
    })

    await t.test('breaks rank sum ties on presentation, not difficulty', () => {
      assert.deepStrictEqual(ranks([
        entryResult('a', { P: 30, D: 20 }),
        entryResult('b', { P: 40, D: 10 }),
      ]).map(r => [r.participantId, r.S]), [['b', 1], ['a', 2]])
    })
  })
})
