import assert from 'node:assert'
import test from 'node:test'
import * as mod from './ijru.speed@1.0.0.js'
import type { EntryMeta, EntryResult, JudgeMeta } from '../types.js'
import { RSRWrongJudgeTypeError } from '../../errors.js'
import { markGeneratorFactory } from '../../helpers/helpers.test.js'

void test('ijru.speed@3.0.0', async t => {
  await t.test('speedJudge', async t => {
    const meta: JudgeMeta = {
      judgeId: '1',
      judgeTypeId: 'S',
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    }
    assert.strictEqual(mod.speedJudge({}).id, 'S')

    await t.test('Throws on incorrect meta.judgeTypeId', () => {
      assert.throws(
        () => mod.speedJudge({}).calculateTally({ meta: { ...meta, judgeTypeId: 'Shj' }, marks: [] }),
        new RSRWrongJudgeTypeError('Shj', 'S')
      )
      assert.throws(
        () => mod.speedJudge({}).calculateJudgeResult({ meta: { ...meta, judgeTypeId: 'Shj' }, tally: { step: 5 } }),
        new RSRWrongJudgeTypeError('Shj', 'S')
      )
    })

    await t.test('calculates a tally scoresheet', () => {
      assert.deepStrictEqual(
        mod.speedJudge({}).calculateJudgeResult({ meta, tally: { step: 5 } }),
        { meta, result: { a: 5 }, statuses: {} }
      )
    })

    await t.test('default to 0 for blank scoresheet', () => {
      assert.deepStrictEqual(
        mod.speedJudge({}).calculateJudgeResult({ meta, tally: {} }),
        { meta, result: { a: 0 }, statuses: {} }
      )
    })

    await t.test('calculates a mark scoresheet', () => {
      const m = markGeneratorFactory()
      assert.deepStrictEqual(
        mod.speedJudge({}).calculateTally({
          meta,
          marks: [
            m('step'),
            m('step'),
            m('undo', { target: 1 }),
            m('step'),
          ],
        }),
        { meta, tally: { step: 2 } }
      )
    })
  })

  await t.test('speedHeadJudge', async t => {
    const meta: JudgeMeta = {
      judgeId: '1',
      judgeTypeId: 'Shj',
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    }
    assert.strictEqual(mod.speedHeadJudge({}).id, 'Shj')

    await t.test('Throws on incorrect meta.judgeTypeId', () => {
      assert.throws(
        () => mod.speedHeadJudge({}).calculateTally({ meta: { ...meta, judgeTypeId: 'S' }, marks: [] }),
        new RSRWrongJudgeTypeError('S', 'Shj')
      )
      assert.throws(
        () => mod.speedHeadJudge({}).calculateJudgeResult({ meta: { ...meta, judgeTypeId: 'S' }, tally: { step: 5 } }),
        new RSRWrongJudgeTypeError('S', 'Shj')
      )
    })

    await t.test('calculates a tally scoresheet', () => {
      assert.deepStrictEqual(
        mod.speedHeadJudge({}).calculateJudgeResult({ meta, tally: { step: 5 } }),
        { meta, result: { a: 5, m: 0 }, statuses: {} }
      )
    })

    await t.test('calculates a tally scoresheet with false start', () => {
      assert.deepStrictEqual(
        mod.speedHeadJudge({}).calculateJudgeResult({ meta, tally: { step: 11, falseStart: 2 } }),
        { meta, result: { a: 11, m: 10 }, statuses: {} }
      )
    })

    await t.test('calculates a tally scoresheet with false switches and false start', () => {
      assert.deepStrictEqual(
        mod.speedHeadJudge({ falseSwitches: 2 }).calculateJudgeResult({ meta, tally: { step: 11, falseSwitch: 2, falseStart: 1 } }),
        { meta, result: { a: 11, m: 30 }, statuses: {} }
      )
    })

    await t.test('calculates a tally scoresheet with capped false switches', () => {
      assert.deepStrictEqual(
        mod.speedHeadJudge({ falseSwitches: 1 }).calculateJudgeResult({ meta, tally: { step: 11, falseSwitch: 2 } }),
        { meta, result: { a: 11, m: 10 }, statuses: {} }
      )
    })

    await t.test('calculates a mark scoresheet', () => {
      const m = markGeneratorFactory()
      assert.deepStrictEqual(
        mod.speedHeadJudge({}).calculateTally({
          meta,
          marks: [
            m('step'),
            m('step'),
            m('undo', { target: 1 }),
            m('step'),
          ],
        }),
        { meta, tally: { step: 2, falseStart: 0 } }
      )
    })

    await t.test('calculates a mark scoresheet with false start', () => {
      const m = markGeneratorFactory()
      assert.deepStrictEqual(
        mod.speedHeadJudge({}).calculateTally({
          meta,
          marks: [
            m('falseStart'),
            m('step'),
            m('step'),
            m('undo', { target: 1 }),
            m('step'),
          ],
        }),
        { meta, tally: { step: 2, falseStart: 1 } }
      )
    })

    await t.test('calculates a mark scoresheet with false switches', () => {
      const m = markGeneratorFactory()
      assert.deepStrictEqual(
        mod.speedHeadJudge({ falseSwitches: 1 }).calculateTally({
          meta,
          marks: [
            m('step'),
            m('step'),
            m('falseSwitch'),
            m('undo', { target: 1 }),
            m('step'),
          ],
        }),
        { meta, tally: { step: 2, falseSwitch: 1, falseStart: 0 } }
      )
    })

    await t.test('calculates a mark scoresheet with capped false switches', () => {
      const m = markGeneratorFactory()
      assert.deepStrictEqual(
        mod.speedHeadJudge({ falseSwitches: 1 }).calculateTally({
          meta,
          marks: [
            m('step'),
            m('step'),
            m('falseSwitch'),
            m('undo', { target: 1 }),
            m('step'),
            m('falseSwitch'),
          ],
        }),
        { meta, tally: { step: 2, falseSwitch: 1, falseStart: 0 } }
      )
    })
  })

  await t.test('calculateEntry', async t => {
    {
      const jMeta = (jId: string, jTId = 'S'): JudgeMeta => ({
        judgeId: jId,
        judgeTypeId: jTId,
        entryId: '1',
        participantId: '1',
        competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
      })
      const eMeta: EntryMeta = {
        entryId: '1',
        participantId: '1',
        competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
      }
      const options = { falseSwitches: 3 }
      const scores = [
        mod.speedHeadJudge(options).calculateJudgeResult({ meta: jMeta('1', 'Shj'), tally: { step: 11, falseStart: 0, falseSwitch: 0 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('2'), tally: { step: 10 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('3'), tally: { step: 10 } }),
      ]
      const result = mod.default.calculateEntry(eMeta, scores, options)
      assert.deepStrictEqual(result, {
        meta: eMeta,
        result: { a: 10, m: 0, R: 10 },
        statuses: { withinThree: true },
      })
    }

    const jMeta = (jId: string, jTId = 'S'): JudgeMeta => ({
      judgeId: jId,
      judgeTypeId: jTId,
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    })
    const eMeta: EntryMeta = {
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    }
    await t.test('With false starts and switches', () => {
      const options = { falseSwitches: 3 }
      const scores = [
        mod.speedHeadJudge(options).calculateJudgeResult({ meta: jMeta('1', 'Shj'), tally: { step: 24, falseStart: 1, falseSwitch: 1 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('2'), tally: { step: 25 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('3'), tally: { step: 26 } }),
      ]
      const result = mod.default.calculateEntry(eMeta, scores, options)
      assert.deepStrictEqual(result, {
        meta: eMeta,
        result: { a: 25.5, m: 20, R: 5.5 },
        statuses: { withinThree: true },
      })
    })

    await t.test('Not within three', () => {
      const options = { falseSwitches: 3 }
      const scores = [
        mod.speedHeadJudge(options).calculateJudgeResult({ meta: jMeta('1', 'Shj'), tally: { step: 10, falseStart: 0, falseSwitch: 0 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('2'), tally: { step: 15 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('3'), tally: { step: 20 } }),
      ]
      const result = mod.default.calculateEntry(eMeta, scores, options)
      assert.deepStrictEqual(result, {
        meta: eMeta,
        result: { a: 17.5, m: 0, R: 17.5 },
        statuses: { withinThree: false },
      })
    })
  })

  await t.test('calculateEntry with fallback judge', async t => {
    const jMeta = (jId: string, jTId = 'S'): JudgeMeta => ({
      judgeId: jId,
      judgeTypeId: jTId,
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    })
    const eMeta: EntryMeta = {
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    }
    const options = { fallbackJudge: true }
    const panel = (steps: number[], fallback?: number, o: Record<string, unknown> = options) => [
      ...steps.map((step, idx) => idx === 0
        ? mod.speedHeadJudge(o).calculateJudgeResult({ meta: jMeta(`${idx + 1}`, 'Shj'), tally: { step } })
        : mod.speedJudge(o).calculateJudgeResult({ meta: jMeta(`${idx + 1}`), tally: { step } })),
      ...(fallback != null ? [mod.speedFallbackJudge(o).calculateJudgeResult({ meta: jMeta('fb', 'Sfb'), tally: { step: fallback } })] : []),
    ]

    await t.test('speedFallbackJudge throws on incorrect meta.judgeTypeId', () => {
      assert.strictEqual(mod.speedFallbackJudge({}).id, 'Sfb')
      assert.throws(
        () => mod.speedFallbackJudge({}).calculateJudgeResult({ meta: jMeta('1', 'S'), tally: { step: 5 } }),
        new RSRWrongJudgeTypeError('S', 'Sfb')
      )
    })

    await t.test('ignores the fallback judge when the regular panel are within the margin', () => {
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, panel([24, 25, 26], 80), options), {
        meta: eMeta,
        result: { a: 25.5, m: 0, R: 25.5 },
        statuses: { withinThree: true, fallbackJudgeUsed: false },
      })
    })

    await t.test('adds the fallback judge when the regular panel are not within the margin', () => {
      // four scores: highest and lowest dropped, 15 and 17 averaged
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, panel([10, 15, 20], 17), options), {
        meta: eMeta,
        result: { a: 16, m: 0, R: 16 },
        statuses: { withinThree: true, fallbackJudgeUsed: true },
      })
    })

    await t.test('does not use the fallback judge if it does not make the entry valid', () => {
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, panel([10, 15, 20], 30), options), {
        meta: eMeta,
        result: { a: 17.5, m: 0, R: 17.5 },
        statuses: { withinThree: false, fallbackJudgeUsed: false },
      })
    })

    await t.test('uses the algorithm for the panel size including the fallback judge', () => {
      // two panel judges + fallback: the two closest of the three are averaged
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, panel([10, 20], 22), options), {
        meta: eMeta,
        result: { a: 21, m: 0, R: 21 },
        statuses: { withinThree: true, fallbackJudgeUsed: true },
      })
    })

    await t.test('the fallback judge score is optional', () => {
      assert.strictEqual(mod.speedFallbackJudge({}).optional, true)
      assert.notStrictEqual(mod.speedJudge({}).optional, true)
      assert.notStrictEqual(mod.speedHeadJudge({}).optional, true)
      // without it the entry is calculated from the regular panel alone
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, panel([24, 25, 26]), options), {
        meta: eMeta,
        result: { a: 25.5, m: 0, R: 25.5 },
        statuses: { withinThree: true, fallbackJudgeUsed: false },
      })
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, panel([10, 15, 20]), options), {
        meta: eMeta,
        result: { a: 17.5, m: 0, R: 17.5 },
        statuses: { withinThree: false, fallbackJudgeUsed: false },
      })
    })

    await t.test('ignores fallback judge scores when the option is disabled', () => {
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, panel([10, 15, 20], 17, {}), {}), {
        meta: eMeta,
        result: { a: 17.5, m: 0, R: 17.5 },
        statuses: { withinThree: false },
      })
    })

    await t.test('preview table shows the fallback judge column only when enabled', () => {
      assert.ok(mod.default.previewTable(options).headers.some(h => h.key === 'fallbackJudgeUsed'))
      assert.ok(!mod.default.previewTable({}).headers.some(h => h.key === 'fallbackJudgeUsed'))
    })
  })

  await t.test('no score', async t => {
    const jMeta = (jId: string, jTId = 'S'): JudgeMeta => ({
      judgeId: jId,
      judgeTypeId: jTId,
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    })
    const eMeta: EntryMeta = {
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    }

    await t.test('judges leave out their count and record the reason', () => {
      assert.deepStrictEqual(
        mod.speedJudge({}).calculateJudgeResult({ meta: jMeta('2'), tally: { step: 12 }, noScore: { reason: 'equipment', note: 'Clicker jammed' } }),
        { meta: jMeta('2'), result: {}, statuses: { noScore: true, noScoreReason: 'equipment', noScoreNote: 'Clicker jammed' } }
      )
      assert.deepStrictEqual(
        mod.speedFallbackJudge({}).calculateJudgeResult({ meta: jMeta('4', 'Sfb'), tally: {}, noScore: { reason: 'lowConfidence' } }),
        { meta: jMeta('4', 'Sfb'), result: {}, statuses: { noScore: true, noScoreReason: 'lowConfidence' } }
      )
    })

    await t.test('head judge keeps deductions', () => {
      assert.deepStrictEqual(
        mod.speedHeadJudge({}).calculateJudgeResult({ meta: jMeta('1', 'Shj'), tally: { falseStart: 1 }, noScore: { reason: 'unableToScore' } }),
        { meta: jMeta('1', 'Shj'), result: { m: 10 }, statuses: { noScore: true, noScoreReason: 'unableToScore' } }
      )
    })

    await t.test('is carried from a mark scoresheet to the tally scoresheet', () => {
      const m = markGeneratorFactory()
      const noScore = { reason: 'source', note: 'Camera blocked' } as const
      assert.deepStrictEqual(
        mod.speedJudge({}).calculateTally({ meta: jMeta('2'), marks: [m('step')], noScore }),
        { meta: jMeta('2'), tally: { step: 1 }, noScore }
      )
    })

    await t.test('is left out of the entry rather than counted as 0', () => {
      const scores = [
        mod.speedHeadJudge({}).calculateJudgeResult({ meta: jMeta('1', 'Shj'), tally: { falseStart: 1 }, noScore: { reason: 'equipment' } }),
        mod.speedJudge({}).calculateJudgeResult({ meta: jMeta('2'), tally: { step: 30 } }),
        mod.speedJudge({}).calculateJudgeResult({ meta: jMeta('3'), tally: { step: 32 } }),
      ]
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, scores, {}), {
        meta: eMeta,
        result: { a: 31, m: 10, R: 21 },
        statuses: { withinThree: true },
      })
    })

    await t.test('a fallback judge without a score is not used', () => {
      const options = { fallbackJudge: true }
      const scores = [
        mod.speedHeadJudge(options).calculateJudgeResult({ meta: jMeta('1', 'Shj'), tally: { step: 10 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('2'), tally: { step: 15 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('3'), tally: { step: 20 } }),
        mod.speedFallbackJudge(options).calculateJudgeResult({ meta: jMeta('4', 'Sfb'), tally: {}, noScore: { reason: 'lowConfidence' } }),
      ]
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, scores, options), {
        meta: eMeta,
        result: { a: 17.5, m: 0, R: 17.5 },
        statuses: { withinThree: false, fallbackJudgeUsed: false },
      })
    })

    await t.test('a fallback judge can cover for a panel judge without a score', () => {
      const options = { fallbackJudge: true }
      const scores = [
        mod.speedHeadJudge(options).calculateJudgeResult({ meta: jMeta('1', 'Shj'), tally: { step: 10 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('2'), tally: { step: 20 } }),
        mod.speedJudge(options).calculateJudgeResult({ meta: jMeta('3'), tally: {}, noScore: { reason: 'other' } }),
        mod.speedFallbackJudge(options).calculateJudgeResult({ meta: jMeta('4', 'Sfb'), tally: { step: 21 } }),
      ]
      assert.deepStrictEqual(mod.default.calculateEntry(eMeta, scores, options), {
        meta: eMeta,
        result: { a: 20.5, m: 0, R: 20.5 },
        statuses: { withinThree: true, fallbackJudgeUsed: true },
      })
    })
  })

  await t.test('rankEntries', async t => {
    const meta = (id: string): EntryMeta => ({
      entryId: id,
      participantId: id,
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    })

    // eslint-disable-next-line @stylistic/semi
    ; {
      const options = { falseSwitches: 3 }
      const scores: EntryResult[] = [
        {
          meta: meta('1'),
          result: { a: 10, m: 0, R: 10 },
          statuses: { withinThree: true },
        },
        {
          meta: meta('2'),
          result: { a: 20, m: 0, R: 20 },
          statuses: { withinThree: true },
        },
      ]
      const result = mod.default.rankEntries(scores, options)
      assert.deepStrictEqual(result, [
        {
          meta: meta('2'),
          result: { a: 20, m: 0, R: 20, S: 1, N: 100 },
          statuses: { withinThree: true },
        },
        {
          meta: meta('1'),
          result: { a: 10, m: 0, R: 10, S: 2, N: 1 },
          statuses: { withinThree: true },
        },
      ])
    }

    await t.test('with a tie', () => {
      const options = { falseSwitches: 3 }
      const scores = [
        {
          meta: meta('1'),
          result: { a: 10, m: 0, R: 10 },
          statuses: { withinThree: true },
        },
        {
          meta: meta('2'),
          result: { a: 10, m: 0, R: 10 },
          statuses: { withinThree: true },
        },
        {
          meta: meta('3'),
          result: { a: 5, m: 0, R: 5 },
          statuses: { withinThree: true },
        },
      ]
      const result = mod.default.rankEntries(scores, options)
      assert.deepStrictEqual(result, [
        {
          meta: meta('1'),
          result: { a: 10, m: 0, R: 10, S: 1, N: 100 },
          statuses: { withinThree: true },
        },
        {
          meta: meta('2'),
          result: { a: 10, m: 0, R: 10, S: 1, N: 100 },
          statuses: { withinThree: true },
        },
        {
          meta: meta('3'),
          result: { a: 5, m: 0, R: 5, S: 3, N: 1 },
          statuses: { withinThree: true },
        },
      ])
    })

    await t.test('when the whole field ties every entry keeps the minimum normalised score', () => {
      const options = { falseSwitches: 3 }
      const scores: EntryResult[] = [
        {
          meta: meta('1'),
          result: { a: 10, m: 0, R: 10 },
          statuses: { withinThree: true },
        },
        {
          meta: meta('2'),
          result: { a: 10, m: 0, R: 10 },
          statuses: { withinThree: true },
        },
      ]
      const result = mod.default.rankEntries(scores, options)
      assert.deepStrictEqual(result, [
        {
          meta: meta('1'),
          result: { a: 10, m: 0, R: 10, S: 1, N: 1 },
          statuses: { withinThree: true },
        },
        {
          meta: meta('2'),
          result: { a: 10, m: 0, R: 10, S: 1, N: 1 },
          statuses: { withinThree: true },
        },
      ])
    })
  })

  await t.test('model status definitions', async t => {
    await t.test('withinThree', async t => {
      const statusDefinition = mod.default.statusDefinitions.find(s => s.id === 'withinThree')

      assert.ok(statusDefinition != null, 'Status definition is missing for withinTree')

      await t.test('true', () => {
        assert.deepStrictEqual(statusDefinition?.formatter(true), {
          text: 'No',
          severity: 'neutral',
        })
      })

      await t.test('false', () => {
        assert.deepStrictEqual(statusDefinition?.formatter(false), {
          text: 'Yes',
          severity: 'warning',
        })
      })
    })
  })
})
