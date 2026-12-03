import test from 'node:test'
import assert from 'node:assert/strict'
import { isTeacherEmployee } from '../teacherRosterRules.js'

test('an HR employee with the role "Teacher" is in the allocation roster even with no designation', () => {
    assert.equal(isTeacherEmployee({ role: 'Teacher', designation: '', department: '', category: '' }), true)
})

test('designation, department or category text still identifies a teacher', () => {
    assert.equal(isTeacherEmployee({ designation: 'Secondary School Teacher' }), true)
    assert.equal(isTeacherEmployee({ department: 'Faculty of Science' }), true)
    assert.equal(isTeacherEmployee({ category: 'Educator' }), true)
})

test('non-teaching staff are not offered for allocation', () => {
    assert.equal(isTeacherEmployee({ role: 'Accountant', designation: 'Accounts Executive', department: 'Finance' }), false)
    assert.equal(isTeacherEmployee({ role: 'Driver', designation: '', department: 'Transport', category: '' }), false)
})
