import test from 'node:test'
import assert from 'node:assert/strict'
import { lessonPlanClassLabel } from '../classLabel.js'

test('the school class names are kept as they are, not prefixed twice', () => {
    assert.equal(lessonPlanClassLabel('Grade 1'), 'Grade 1')
    assert.equal(lessonPlanClassLabel('Grade 12'), 'Grade 12')
    assert.equal(lessonPlanClassLabel('KG 1'), 'KG 1')
    assert.equal(lessonPlanClassLabel('Playhome'), 'Playhome')
    assert.equal(lessonPlanClassLabel('PKG'), 'PKG')
})

test('a bare number or Roman numeral still gets the Grade prefix', () => {
    assert.equal(lessonPlanClassLabel('10'), 'Grade 10')
    assert.equal(lessonPlanClassLabel('9A'), 'Grade 9A')
    assert.equal(lessonPlanClassLabel('X'), 'Grade X')
})

test('empty values give an empty label', () => {
    assert.equal(lessonPlanClassLabel(''), '')
    assert.equal(lessonPlanClassLabel(null), '')
    assert.equal(lessonPlanClassLabel(undefined), '')
})
