import test from 'node:test'
import assert from 'node:assert/strict'
import {
    NO_DATA,
    attendanceCard,
    breakdownItems,
    classWinners,
    distributionSlices,
    formatPercent,
    latestRatedMonth,
    lessonPlansCard,
    marksCard,
    pendingEvaluationRow,
    percentLevel,
    studentsCard,
} from '../academicDashboardModel.js'

test('a missing figure is shown as a dash, never as a made-up number', () => {
    assert.equal(formatPercent(null), NO_DATA)
    assert.equal(formatPercent(undefined), NO_DATA)
    assert.equal(formatPercent(0), '0%')
    assert.equal(attendanceCard({}).value, NO_DATA)
    assert.match(attendanceCard({}).context, /No attendance/)
    assert.equal(marksCard({ batches: { total: 0 }, averagePercent: null }).value, NO_DATA)
    assert.equal(marksCard({ batches: { total: 0 } }).context, 'No marks entered yet')
    assert.match(studentsCard({ enrolled: 0 }).context, /No students/)
})

test('attendance card says today, or names the last marked day', () => {
    const today = attendanceCard({ date: '2026-12-03', isToday: true, percent: 66.7, present: 2, absent: 1, other: 0 })
    assert.equal(today.title, 'Student Attendance Today')
    assert.equal(today.value, '66.7%')
    assert.equal(today.context, '2 present · 1 absent · 0 half day')

    const earlier = attendanceCard({ date: '2026-12-01', isToday: false, percent: 90, present: 9, absent: 1, other: 0 })
    assert.match(earlier.title, /last marked day/)
    assert.match(earlier.context, /1 Dec 2026/)
})

test('lesson plan and marks cards describe what is actually waiting', () => {
    const plans = lessonPlansCard({ pending: 3, awaitingByRole: { coordinator: 2, principal: 1 } })
    assert.equal(plans.value, '3')
    assert.equal(plans.context, '2 awaiting coordinator · 1 awaiting principal')
    assert.equal(lessonPlansCard({ pending: 0, awaitingByRole: {} }).context, 'Nothing waiting for approval')

    const marks = marksCard({ averagePercent: 73.3, batches: { total: 3, published: 2, submitted: 1 } })
    assert.equal(marks.value, '73.3%')
    assert.equal(marks.context, '2 of 3 mark batches published · 1 awaiting approval')
})

test('grade breakdown skips classes with no published marks and sets dash levels', () => {
    assert.equal(percentLevel(90), 3)
    assert.equal(percentLevel(75), 2)
    assert.equal(percentLevel(40), 1)
    assert.equal(percentLevel(null), 0)
    assert.deepEqual(
        breakdownItems([
            { className: 'Grade 6', percent: 60 },
            { className: 'Grade 9', percent: null },
            { className: 'Grade 11', percent: 100 },
        ]),
        [
            { label: 'Grade 6', level: 1, value: '60%' },
            { label: 'Grade 11', level: 3, value: '100%' },
        ],
    )
})

test('distribution shows nothing until a student has published marks', () => {
    assert.deepEqual(distributionSlices({ ratedStudents: 0 }), [])
    const slices = distributionSlices({
        ratedStudents: 3,
        above90: { count: 2, percent: 66.7 },
        between80and90: { count: 0, percent: 0 },
        below80: { count: 1, percent: 33.3 },
    })
    assert.deepEqual(slices.map((s) => s.value), [66.7, 0, 33.3])
})

test('pending evaluation rows carry class, exam, subject, teacher and who must approve', () => {
    const row = pendingEvaluationRow({
        id: 'b1', examName: 'CA G6', className: 'Grade 6', section: 'A', subject: 'Science',
        teacherName: 'Anita', awaitingRole: 'coordinator', submittedAt: '2026-12-03T09:00:00+00:00',
    })
    assert.equal(row.key, 'b1')
    assert.equal(row.title, 'Grade 6-A · CA G6 · (Science)')
    assert.equal(row.detail, 'Anita · awaiting coordinator')
    assert.equal(row.badge, '3 Dec 2026')
})

test('star of the month: latest rated month and the best student per class-section', () => {
    const months = ['October 2026', 'November 2026', 'December 2026']
    const ratings = [
        { month: 'October 2026', classSection: 'Grade 6-A', studentName: 'Old', rating: 3 },
        { month: 'November 2026', classSection: 'Grade 6-A', studentName: 'Asha', rating: 2 },
        { month: 'November 2026', classSection: 'Grade 6-A', studentName: 'Bala', rating: 3 },
        { month: 'November 2026', classSection: 'Grade 7-A', studentName: 'Dev', rating: 1 },
    ]
    assert.equal(latestRatedMonth(ratings, months), 'November 2026')
    assert.equal(latestRatedMonth([], months), '')
    const winners = classWinners(ratings, 'November 2026')
    assert.deepEqual(winners.map((w) => w.studentName), ['Bala', 'Dev'])
    assert.deepEqual(classWinners(ratings, 'January 2027'), [])
})
