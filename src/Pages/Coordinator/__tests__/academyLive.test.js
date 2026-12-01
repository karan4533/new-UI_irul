import test from 'node:test'
import assert from 'node:assert/strict'

import {
    PASS_PERCENT,
    formatPassPercentage,
    rosterKey,
    summarizeSubject,
} from '../MarksResults/ResultSummary/resultSummaryCalc.js'
import {
    examPayloadFromSchedule,
    isoToDisplay,
    subjectsFromTimelines,
    toIsoDate,
} from '../CreateExamSchedule/examScheduleMapping.js'
import {
    emptyDutyForm,
    formatDutyDate,
    formatDutyTime,
    nextDutyId,
    validateDutyForm,
} from '../ExamHallDuty/hallDutyForm.js'

const exam = { id: 'e1', examName: 'Mid Term', className: 'Grade 9', section: 'A' }

test('result summary uses the class roster for the total and a 33% pass mark', () => {
    assert.equal(PASS_PERCENT, 33)
    const row = summarizeSubject({
        exam,
        subject: 'Maths',
        section: 'A',
        maxMarks: 100,
        rosterCount: 40,
        entries: [
            { marks: 90 },
            { marks: 33 },
            { marks: 32 },
            { marks: null, absent: true },
        ],
    })
    assert.equal(row.totalStudents, 40)
    assert.equal(row.appearedStudents, 3)
    assert.equal(row.passedStudents, 2)
    assert.equal(row.failedStudents, 1)
    assert.equal(row.highestMark, 90)
    assert.equal(row.lowestMark, 32)
    assert.equal(row.passPercentage, '66.7%')
    assert.equal(row.classSection, 'Grade 9 - A')
})

test('result summary falls back to marks entries without a roster, and never shrinks below them', () => {
    const entries = [{ marks: 50 }, { marks: 60 }]
    assert.equal(summarizeSubject({ exam, subject: 'S', maxMarks: 100, entries }).totalStudents, 2)
    assert.equal(summarizeSubject({ exam, subject: 'S', maxMarks: 100, entries, rosterCount: 1 }).totalStudents, 2)
    const empty = summarizeSubject({ exam, subject: 'S', maxMarks: 100, entries: [] })
    assert.equal(empty.highestMark, '—')
    assert.equal(empty.passPercentage, '0%')
    assert.equal(formatPassPercentage(0, 0), '0%')
})

test('roster key ignores the Grade/Class prefix and case', () => {
    assert.equal(rosterKey('Grade 10', 'a'), rosterKey('10', 'A'))
    assert.notEqual(rosterKey('Grade 10', 'A'), rosterKey('Grade 10', 'B'))
})

test('coordinator exam schedule posts separate class/section and one timeline per subject', () => {
    assert.equal(toIsoDate('15-09-2026'), '2026-09-15')
    assert.equal(toIsoDate(''), '')
    const body = examPayloadFromSchedule({
        examName: 'Mid Term',
        className: 'Grade 9',
        section: 'A',
        teacherName: 'Ms Rao',
        examDate: '15-09-2026',
        endDate: '17-09-2026',
        subjects: [{ subject: 'Maths', examDate: '15-09-2026', startTime: '10:30 AM', endTime: '12:30 PM', day: 'Tuesday', duration: '2 Hours' }],
    })
    assert.equal(body.className, 'Grade 9')
    assert.equal(body.section, 'A')
    assert.equal(body.startDateIso, '2026-09-15')
    assert.equal(body.endDateIso, '2026-09-17')
    assert.deepEqual(body.timelines, [
        { day: 'Tuesday', subject: 'Maths', examDate: '2026-09-15', startTime: '10:30 AM', endTime: '12:30 PM' },
    ])
})

test('server timelines become the schedule subject rows', () => {
    assert.equal(isoToDisplay('2026-09-15'), '15-09-2026')
    const rows = subjectsFromTimelines([
        { day: 'Tuesday', subject: 'Maths', examDate: '2026-09-15', startTime: '10:30', endTime: '12:30' },
        { day: 'Monday', subject: '', examDate: '', startTime: '', endTime: '' },
    ])
    assert.equal(rows.length, 1)
    assert.equal(rows[0].examDate, '15-09-2026')
    assert.equal(rows[0].day, 'Tuesday')
})

test('hall duty form validates required fields and the time order', () => {
    const errors = validateDutyForm(emptyDutyForm())
    assert.ok(errors.includes('Teacher is required.'))
    assert.ok(errors.includes('Hall number is required.'))
    const filled = {
        ...emptyDutyForm(),
        teacherKey: 'T1',
        examName: 'Mid Term',
        subject: 'Maths',
        examDate: '2026-09-15',
        hallNumber: 'Hall 1',
        reportingTime: '09:30',
        examStartTime: '10:30',
        examEndTime: '12:30',
    }
    assert.deepEqual(validateDutyForm(filled), [])
    assert.deepEqual(validateDutyForm({ ...filled, examEndTime: '10:00' }), ['Exam end time must be after the start time.'])
})

test('hall duty dates and times use the list display format', () => {
    assert.equal(formatDutyDate('2026-09-15'), '15-09-2026')
    assert.equal(formatDutyTime('09:30'), '09:30 AM')
    assert.equal(formatDutyTime('00:05'), '12:05 AM')
    assert.equal(formatDutyTime('13:45'), '01:45 PM')
    assert.equal(formatDutyTime('12:00'), '12:00 PM')
})

test('hall duty ids continue after the highest existing id', () => {
    assert.equal(nextDutyId([]), 'DUTY-1001')
    assert.equal(nextDutyId([{ id: 'DUTY-1004' }, { id: 'DUTY-1002' }, { id: 'custom' }]), 'DUTY-1005')
})
