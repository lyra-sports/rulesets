import { applyOptionDefaults, calculateTallyFactory, clampNumber, filterMarkStream, formatFactor, isObject, parseCompetitionEventDefinition, roundTo, roundToCurry, roundToMultiple, scrubForPublic, simpleReducer, validateCompetitionEventOptions, validateOptions } from './helpers.js'
import type { EntryResult, GenericMark, JudgeMeta, JudgeTallyFieldDefinition, Mark, ModelOption, OverallResult, TableDefinition } from '../models/types.js'
import assert from 'node:assert'
import test from 'node:test'

export function markGeneratorFactory () {
  let sequence = 0
  return function markGenerator (schema: string, extra: Record<string, any> = {}) {
    return {
      sequence: sequence++,
      timestamp: 1000 + sequence,
      schema,
      ...extra,
    }
  }
}

void test('helpers', async t => {
  await t.test('isObject', async t => {
    assert.strictEqual(isObject(5), false)
    assert.strictEqual(isObject(''), false)
    assert.strictEqual(isObject('hi'), false)
    assert.strictEqual(isObject(false), false)
    assert.strictEqual(isObject(true), false)
    assert.strictEqual(isObject(null), false)
    assert.strictEqual(isObject(undefined), false)
    assert.strictEqual(isObject([]), false)
    assert.strictEqual(isObject({}), true)
  })

  await t.test('roundToMultiple', async t => {
    await t.test('rounds to multiple of 0.5', () => {
      assert.strictEqual(roundToMultiple(5.4, 0.5), 5.5)
    })
    await t.test('rounds to whole number', () => {
      assert.strictEqual(roundToMultiple(5.4, 1), 5)
      assert.strictEqual(roundToMultiple(5.5, 1), 6)
      assert.strictEqual(roundToMultiple(5.6, 1), 6)
    })
    await t.test('rounds negative values away from zero on ties', () => {
      assert.strictEqual(roundToMultiple(-5.4, 1), -5)
      assert.strictEqual(roundToMultiple(-5.5, 1), -6)
      assert.strictEqual(roundToMultiple(-5.6, 1), -6)
      assert.strictEqual(roundToMultiple(-1.25, 0.5), -1.5)
    })
    await t.test('returns exact values for decimal multiples', () => {
      assert.strictEqual(roundToMultiple(0.3, 0.1), 0.3)
      assert.strictEqual(roundToMultiple(2.7, 0.1), 2.7)
    })
  })

  await t.test('roundTo', async t => {
    assert.strictEqual(roundTo(5.555, 2), 5.56)
    assert.strictEqual(roundTo(5.555, 0), 6)
  })

  await t.test('roundToCurry', async t => {
    assert.strictEqual(roundToCurry(2)(5.555), '5.56')
    assert.strictEqual(roundToCurry(0)(5.555), '6')
  })

  await t.test('clampNumber', async t => {
    await t.test('min', () => {
      assert.strictEqual(clampNumber(5, { min: 6 }), 6)
      assert.strictEqual(clampNumber(6, { min: 6 }), 6)
      assert.strictEqual(clampNumber(7, { min: 6 }), 7)
    })
    await t.test('max', () => {
      assert.strictEqual(clampNumber(5, { max: 6 }), 5)
      assert.strictEqual(clampNumber(6, { max: 6 }), 6)
      assert.strictEqual(clampNumber(7, { max: 6 }), 6)
    })
    await t.test('step', () => {
      assert.strictEqual(clampNumber(5.4, { step: 1 }), 5)
      assert.strictEqual(clampNumber(5.5, { step: 1 }), 6)
      assert.strictEqual(clampNumber(5.6, { step: 1 }), 6)
    })
    await t.test('step interacting with min/max', () => {
      assert.strictEqual(clampNumber(5.4, { min: 6, step: 1 }), 6)
      assert.strictEqual(clampNumber(5.4, { min: 5, step: 1 }), 5)
      assert.strictEqual(clampNumber(5.4, { min: 5, step: 0.5 }), 5.5)

      assert.strictEqual(clampNumber(5.6, { max: 5, step: 1 }), 5)
      assert.strictEqual(clampNumber(5.6, { max: 6, step: 1 }), 6)
      assert.strictEqual(clampNumber(5.6, { max: 6, step: 0.5 }), 5.5)
    })
  })

  await t.test('formatFactor', async t => {
    assert.strictEqual(formatFactor(1), '±0 %')
    assert.strictEqual(formatFactor(0.9), '-10 %')
    assert.strictEqual(formatFactor(1.1), '+10 %')
  })

  await t.test('filterMarkStream', async t => {
    const tests: Array<[name: string, input: Array<Mark<string>>, output: Array<GenericMark<string>>]> = [
      [
        'No special marks',
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 2, timestamp: 2, schema: 'a' }],
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 2, timestamp: 2, schema: 'a' }],
      ],
      [
        'Start at clear mark',
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 2, timestamp: 2, schema: 'a' }, { sequence: 3, timestamp: 3, schema: 'clear' }, { sequence: 4, timestamp: 4, schema: 'b' }, { sequence: 5, timestamp: 5, schema: 'b' }],
        [{ sequence: 4, timestamp: 4, schema: 'b' }, { sequence: 5, timestamp: 5, schema: 'b' }],
      ],
      [
        'Handle single undo',
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 2, timestamp: 2, schema: 'a' }, { sequence: 3, timestamp: 3, schema: 'undo', target: 2 }, { sequence: 4, timestamp: 4, schema: 'b' }, { sequence: 5, timestamp: 5, schema: 'b' }],
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 4, timestamp: 4, schema: 'b' }, { sequence: 5, timestamp: 5, schema: 'b' }],
      ],
      [
        'Handle two undos right after each other',
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 2, timestamp: 2, schema: 'a' }, { sequence: 3, timestamp: 3, schema: 'b' }, { sequence: 4, timestamp: 4, schema: 'undo', target: 2 }, { sequence: 5, timestamp: 5, schema: 'undo', target: 3 }, { sequence: 6, timestamp: 6, schema: 'b' }],
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 6, timestamp: 6, schema: 'b' }],
      ],
      [
        'Cannot undo an undo - silent ignore',
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 2, timestamp: 2, schema: 'a' }, { sequence: 3, timestamp: 3, schema: 'b' }, { sequence: 4, timestamp: 4, schema: 'undo', target: 2 }, { sequence: 5, timestamp: 5, schema: 'undo', target: 4 }, { sequence: 6, timestamp: 6, schema: 'b' }],
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 3, timestamp: 3, schema: 'b' }, { sequence: 6, timestamp: 6, schema: 'b' }],
      ],
      [
        'Cannot undo a clear mark - silent ignore',
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 2, timestamp: 2, schema: 'a' }, { sequence: 3, timestamp: 3, schema: 'b' }, { sequence: 4, timestamp: 4, schema: 'clear' }, { sequence: 5, timestamp: 5, schema: 'undo', target: 4 }, { sequence: 6, timestamp: 6, schema: 'b' }],
        [{ sequence: 6, timestamp: 6, schema: 'b' }],
      ],
      [
        'Cannot undo before a clear mark - silent ignore',
        [{ sequence: 1, timestamp: 1, schema: 'a' }, { sequence: 2, timestamp: 2, schema: 'a' }, { sequence: 3, timestamp: 3, schema: 'b' }, { sequence: 4, timestamp: 4, schema: 'clear' }, { sequence: 5, timestamp: 5, schema: 'undo', target: 2 }, { sequence: 6, timestamp: 6, schema: 'b' }],
        [{ sequence: 6, timestamp: 6, schema: 'b' }],
      ],
    ]
    for (const [title, input, output] of tests) {
      await t.test(title, () => {
        assert.deepStrictEqual(filterMarkStream(input), output)
      })
    }
  })

  await t.test('calculateTallyFactory', async t => {
    const meta: JudgeMeta = {
      judgeId: '1',
      judgeTypeId: 'S',
      entryId: '1',
      participantId: '1',
      competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0',
    }

    const tallyDefinitions: Array<JudgeTallyFieldDefinition<string>> = [
      { schema: 'formPlus', name: 'Form +' },
      { schema: 'formCheck', name: 'Form c' },
      { schema: 'formMinus', name: 'Form -' },
    ]

    await t.test('Should return tally for MarkScoresheet', () => {
      const marks: Array<Mark<string>> = [
        { sequence: 0, schema: 'formPlus', timestamp: 1 },
        { sequence: 1, schema: 'formCheck', timestamp: 15 },
        { sequence: 2, schema: 'formPlus', timestamp: 30 },
      ]
      const tally = {
        formPlus: 2,
        formCheck: 1,
        formMinus: 0,
      }
      assert.deepStrictEqual(calculateTallyFactory(meta.judgeTypeId, simpleReducer, tallyDefinitions)({ meta, marks }), { meta, tally })
    })

    await t.test('Should return tally for MarkScoresheet with undo of last mark', () => {
      const m = markGeneratorFactory()
      const marks: Array<Mark<string>> = [
        m('formPlus'),
        m('formCheck'),
        m('formPlus'),
        m('undo', { target: 2 }),
      ]
      const tally = {
        formPlus: 1,
        formCheck: 1,
        formMinus: 0,
      }
      assert.deepStrictEqual(calculateTallyFactory(meta.judgeTypeId, simpleReducer, tallyDefinitions)({ meta, marks }), { meta, tally })
    })

    await t.test('Should return tally for MarkScoresheet with undo of first mark', () => {
      const m = markGeneratorFactory()
      const marks: Array<Mark<string>> = [
        m('formPlus'),
        m('formCheck'),
        m('formPlus'),
        m('undo', { target: 0 }),
      ]
      const tally = {
        formPlus: 1,
        formCheck: 1,
        formMinus: 0,
      }
      assert.deepStrictEqual(calculateTallyFactory(meta.judgeTypeId, simpleReducer, tallyDefinitions)({ meta, marks }), { meta, tally })
    })

    await t.test('Should return tally for MarkScoresheet with undo of early mark', () => {
      const m = markGeneratorFactory()
      const marks: Array<Mark<string>> = [
        m('formPlus'),
        m('formCheck'),
        m('formPlus'),
        m('undo', { target: 1 }),
      ]
      const tally = {
        formPlus: 2,
        formCheck: 0,
        formMinus: 0,
      }
      assert.deepStrictEqual(calculateTallyFactory(meta.judgeTypeId, simpleReducer, tallyDefinitions)({ meta, marks }), { meta, tally })
    })

    await t.test('Should return tally for MarkScoresheet with clear mark', () => {
      const m = markGeneratorFactory()
      const marks: Array<Mark<string>> = [
        m('formPlus'),
        m('formCheck'),
        m('formPlus'),
        m('clear'),
        m('formPlus'),
        m('formPlus'),
        m('formPlus'),
      ]
      const tally = {
        formPlus: 3,
        formCheck: 0,
        formMinus: 0,
      }
      assert.deepStrictEqual(calculateTallyFactory(meta.judgeTypeId, simpleReducer, tallyDefinitions)({ meta, marks }), { meta, tally })
    })

    await t.test('Should return tally for MarkScoresheet with clear mark and undo targetting before clear', () => {
      const m = markGeneratorFactory()
      const marks: Array<Mark<string>> = [
        m('formPlus'),
        m('formCheck'),
        m('formPlus'),
        m('clear'),
        m('formPlus'),
        m('formPlus'),
        m('formPlus'),
        m('undo', { target: 1 }),
      ]
      const tally = {
        formPlus: 3,
        formCheck: 0,
        formMinus: 0,
      }
      assert.deepStrictEqual(calculateTallyFactory(meta.judgeTypeId, simpleReducer, tallyDefinitions)({ meta, marks }), { meta, tally })
    })
  })

  await t.test('parseCompetitionEventDefinition', async t => {
    await t.test('Should throw on invalid input', () => {
      const invalid = [
        1,
        null,
        false,
        undefined,
        '',
        'e',
        'e.ijru',
        'e.ijru.sp',
        'e.ijru.sp.sr',
        'e.ijru.sp.sr.srss',
        'e.ijru.sp.sr.srss.4',
        'e.ijru.sp.sr.srss.4.',
        'e.ijru.sp.sr.srss.4.a',
        'e.ijru.sp.sr.srss.a.3',
        'e.ijru.sp.aa.srss.4.3',
        'e.ijru.aa.sr.srss.4.3',
        'o.ijru.sp.sr.srss.4.3',
        'o.ijru.sp.sr.sr.ss.4.3',
        'o.ijru.sp.sr.srss.4.3@@',
        'o.ijru.sp.sr.srss.4.3@å',
      ]
      for (const cEvt of invalid) {
        assert.throws(
          () => parseCompetitionEventDefinition(cEvt as string),
          new TypeError(`Not a valid competition event, got ${cEvt}`)
        )
      }
    })

    await t.test('Should parse without version', () => {
      assert.deepStrictEqual(parseCompetitionEventDefinition('e.ijru.sp.sr.srss.1.30'), {
        org: 'ijru',
        type: 'sp',
        discipline: 'sr',
        eventAbbr: 'srss',
        numParticipants: 1,
        timing: '30',
        version: null,
      })
    })

    await t.test('Should parse with version', () => {
      assert.deepStrictEqual(parseCompetitionEventDefinition('e.svgf.oa.xd.tcaa.4.0@3.0.0'), {
        org: 'svgf',
        type: 'oa',
        discipline: 'xd',
        eventAbbr: 'tcaa',
        numParticipants: 4,
        timing: '0',
        version: '3.0.0',
      })
    })

    await t.test('Should parse long rope', () => {
      assert.deepStrictEqual(parseCompetitionEventDefinition('e.ijru.sp.lr.lrsr.4.60'), {
        org: 'ijru',
        type: 'sp',
        discipline: 'lr',
        eventAbbr: 'lrsr',
        numParticipants: 4,
        timing: '60',
        version: null,
      })
    })
  })

  const declaredOptions: Array<ModelOption<string>> = [
    { id: 'interactions', name: 'Has Interactions', type: 'boolean', default: false },
    { id: 'level', name: 'Level', type: 'enum', enum: [0.5, 1, 2, 3], default: 3 },
    { id: 'maxRq', name: 'Required Elements', type: 'number', min: 0, max: 8, step: 1, default: 6 },
    { id: 'factor', name: 'Factor', type: 'number', step: 0.1 },
    { id: 'name', name: 'Name', type: 'string' },
  ]

  await t.test('validateOptions', async t => {
    await t.test('Should accept valid and unset options', () => {
      assert.deepStrictEqual(validateOptions(declaredOptions, { interactions: true, level: 0.5, maxRq: 8, factor: 0.3, name: 'Grassroots' }), [])
      assert.deepStrictEqual(validateOptions(declaredOptions, {}), [])
      assert.deepStrictEqual(validateOptions(declaredOptions, { maxRq: undefined }), [])
    })

    await t.test('Should report options the model does not declare', () => {
      assert.deepStrictEqual(validateOptions(declaredOptions, { discipline: 'sr' }), [{ option: 'discipline', problem: 'unknown' }])
    })

    await t.test('Should report values of the wrong type', () => {
      assert.deepStrictEqual(validateOptions(declaredOptions, { interactions: 'yes', maxRq: '6', name: 5 }), [
        { option: 'interactions', problem: 'type' },
        { option: 'maxRq', problem: 'type' },
        { option: 'name', problem: 'type' },
      ])
      assert.deepStrictEqual(validateOptions(declaredOptions, { interactions: null, maxRq: Number.NaN }), [
        { option: 'interactions', problem: 'type' },
        { option: 'maxRq', problem: 'type' },
      ])
    })

    await t.test('Should report values outside an enum', () => {
      assert.deepStrictEqual(validateOptions(declaredOptions, { level: 4 }), [{ option: 'level', problem: 'enum' }])
      assert.deepStrictEqual(validateOptions(declaredOptions, { level: '3' }), [{ option: 'level', problem: 'enum' }])
    })

    await t.test('Should report numbers outside their bounds and steps', () => {
      assert.deepStrictEqual(validateOptions(declaredOptions, { maxRq: -1 }), [{ option: 'maxRq', problem: 'min' }])
      assert.deepStrictEqual(validateOptions(declaredOptions, { maxRq: 9 }), [{ option: 'maxRq', problem: 'max' }])
      assert.deepStrictEqual(validateOptions(declaredOptions, { maxRq: 2.5 }), [{ option: 'maxRq', problem: 'step' }])
      assert.deepStrictEqual(validateOptions(declaredOptions, { factor: 0.25 }), [{ option: 'factor', problem: 'step' }])
    })

    await t.test('Should count steps from the minimum', () => {
      const declared: Array<ModelOption<string>> = [{ id: 'odd', name: 'Odd', type: 'number', min: 1, step: 2 }]
      assert.deepStrictEqual(validateOptions(declared, { odd: 5 }), [])
      assert.deepStrictEqual(validateOptions(declared, { odd: 4 }), [{ option: 'odd', problem: 'step' }])
    })
  })

  await t.test('validateCompetitionEventOptions', async t => {
    await t.test('Should report issues with the competition event they belong to', () => {
      assert.deepStrictEqual(validateCompetitionEventOptions(declaredOptions, {
        'e.ijru.sp.sr.srss.1.30': { maxRq: 2 },
        'e.ijru.fs.sr.srif.1.75': { maxRq: -2, colour: 'red' },
      }), [
        { option: 'maxRq', problem: 'min', competitionEvent: 'e.ijru.fs.sr.srif.1.75' },
        { option: 'colour', problem: 'unknown', competitionEvent: 'e.ijru.fs.sr.srif.1.75' },
      ])
    })
  })

  await t.test('applyOptionDefaults', async t => {
    await t.test('Should fill in the defaults of unset options', () => {
      assert.deepStrictEqual(applyOptionDefaults(declaredOptions, { maxRq: 4, factor: undefined }), {
        interactions: false,
        level: 3,
        maxRq: 4,
        factor: undefined,
      })
    })

    await t.test('Should keep options the model does not declare', () => {
      assert.deepStrictEqual(applyOptionDefaults(declaredOptions, { discipline: 'sr' }), {
        discipline: 'sr',
        interactions: false,
        level: 3,
        maxRq: 6,
      })
    })
  })

  await t.test('scrubForPublic', async t => {
    await t.test('Should keep only EntryResult fields displayed in the table and ignore status headers', () => {
      const table: TableDefinition = {
        headers: [
          { text: 'Score', key: 'R' },
          { text: 'Rank', key: 'S' },
          { text: 'Reskip', key: 'withinThree', status: true },
        ],
      }
      const input: EntryResult[] = [{
        meta: { entryId: 'e1', participantId: 'p1', competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0' },
        result: { R: 85, S: 1, withinThree: 99, rawJumps: 85, internalDebug: 12 },
        statuses: { withinThree: true, dq: false },
      }]

      const scrubbed = scrubForPublic(table, input)
      assert.deepStrictEqual(scrubbed, [{
        meta: { entryId: 'e1', participantId: 'p1', competitionEvent: 'e.ijru.sp.sr.srss.1.30@1.0.0' },
        result: { R: 85, S: 1 },
        statuses: { withinThree: true, dq: false },
      }])
      assert.deepStrictEqual(input[0].result, { R: 85, S: 1, withinThree: 99, rawJumps: 85, internalDebug: 12 })
    })

    await t.test('Should scrub top-level and componentResults fields on OverallResult', () => {
      const cEvt1 = 'e.ijru.sp.sr.srss.1.30@1.0.0' as const
      const cEvt2 = 'e.ijru.fs.sr.srif.1.75@2.0.0' as const
      const table: TableDefinition = {
        headers: [
          { text: 'Speed Score', key: 'R', component: cEvt1 },
          { text: 'Rank Sum', key: 'T' },
          { text: 'Rank', key: 'S' },
        ],
      }
      const input: OverallResult[] = [{
        meta: { participantId: 'p1' },
        result: { B: 100, T: 3, S: 1, hidden: 42 },
        componentResults: {
          [cEvt1]: {
            meta: { entryId: 'e1', participantId: 'p1', competitionEvent: cEvt1 },
            result: { R: 90, S: 2, secret: 7 },
            statuses: {},
          },
          [cEvt2]: {
            meta: { entryId: 'e2', participantId: 'p1', competitionEvent: cEvt2 },
            result: { R: 12, D: 1.5 },
            statuses: {},
          },
        },
        statuses: {},
      }]

      const scrubbed = scrubForPublic(table, input)
      assert.deepStrictEqual(scrubbed[0].result, { T: 3, S: 1 })
      assert.deepStrictEqual(scrubbed[0].componentResults[cEvt1].result, { R: 90 })
      assert.deepStrictEqual(scrubbed[0].componentResults[cEvt2].result, {})
      assert.deepStrictEqual(input[0].result, { B: 100, T: 3, S: 1, hidden: 42 })
      assert.deepStrictEqual(input[0].componentResults[cEvt1].result, { R: 90, S: 2, secret: 7 })
    })
  })
})
