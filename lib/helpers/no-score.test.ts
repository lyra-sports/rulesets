import assert from 'node:assert'
import test from 'node:test'
import { getNoScoreStatuses, noScoreReasons, noScoreStatusDefinitions } from './no-score.js'

void test('no-score', async t => {
  await t.test('getNoScoreStatuses', async t => {
    await t.test('returns undefined for a regular scoresheet', () => {
      assert.strictEqual(getNoScoreStatuses({}), undefined)
      assert.strictEqual(getNoScoreStatuses({ noScore: undefined }), undefined)
      assert.strictEqual(getNoScoreStatuses({ noScore: false }), undefined)
    })

    await t.test('returns reason and note', () => {
      assert.deepStrictEqual(
        getNoScoreStatuses({ noScore: { reason: 'source', note: 'Camera blocked' } }),
        { noScore: true, noScoreReason: 'source', noScoreNote: 'Camera blocked' }
      )
    })

    await t.test('leaves out a missing or empty note', () => {
      assert.deepStrictEqual(getNoScoreStatuses({ noScore: { reason: 'equipment' } }), { noScore: true, noScoreReason: 'equipment' })
      assert.deepStrictEqual(getNoScoreStatuses({ noScore: { reason: 'equipment', note: '' } }), { noScore: true, noScoreReason: 'equipment' })
    })

    await t.test('records unknown reasons as other', () => {
      assert.deepStrictEqual(getNoScoreStatuses({ noScore: { reason: 'nope' } }), { noScore: true, noScoreReason: 'other' })
      assert.deepStrictEqual(getNoScoreStatuses({ noScore: {} }), { noScore: true, noScoreReason: 'other' })
    })
  })

  await t.test('noScoreStatusDefinitions', async t => {
    const format = (id: string, value: unknown) => noScoreStatusDefinitions.find(s => s.id === id)?.formatter(value)

    await t.test('noScore', () => {
      assert.deepStrictEqual(format('noScore', true), { text: 'Yes', severity: 'warning' })
      assert.deepStrictEqual(format('noScore', undefined), { text: 'No', severity: 'neutral' })
    })

    await t.test('noScoreReason', () => {
      for (const reason of noScoreReasons) {
        assert.deepStrictEqual(format('noScoreReason', reason.id), { text: reason.name, severity: 'neutral' })
      }
      assert.deepStrictEqual(format('noScoreReason', undefined), { text: '', severity: 'neutral' })
    })

    await t.test('noScoreNote', () => {
      assert.deepStrictEqual(format('noScoreNote', 'Clicker jammed'), { text: 'Clicker jammed', severity: 'neutral' })
      assert.deepStrictEqual(format('noScoreNote', undefined), { text: '', severity: 'neutral' })
    })
  })
})
