/**
 * Display rules for the live academic dashboard. Pure functions over the
 * GET /api/v1/dashboard/academic payload and the student star-rating records, so the screen
 * never invents a number: a missing figure is shown as "—" with an honest context line.
 */

export const NO_DATA = '—'

export const formatCount = (value) => Number(value || 0).toLocaleString('en-US')

export const formatPercent = (value) =>
    (value === null || value === undefined ? NO_DATA : `${value}%`)

/** Dash level (1-3) for the breakdown card; thresholds are display-only. */
export const percentLevel = (percent) => {
    if (percent === null || percent === undefined) return 0
    if (percent >= 85) return 3
    if (percent >= 70) return 2
    return 1
}

const ROLE_LABELS = {
    coordinator: 'coordinator',
    principal: 'principal',
    director: 'director',
    teacher: 'teacher',
}

export const awaitingLabel = (role) => ROLE_LABELS[role] || role || 'approver'

const formatShortDate = (iso) => {
    if (!iso) return ''
    const date = new Date(`${iso}T00:00:00`)
    if (Number.isNaN(date.getTime())) return iso
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const studentsCard = (students = {}) => ({
    title: 'Total Enrolled Students',
    value: formatCount(students.enrolled),
    context: students.enrolled
        ? `${formatCount(students.placed)} placed in sections · ${formatCount(students.unplaced)} not placed yet`
        : 'No students enrolled yet',
})

export const attendanceCard = (day = {}) => {
    if (!day.date) {
        return {
            title: 'Student Attendance',
            value: NO_DATA,
            context: 'No attendance has been marked yet',
        }
    }
    return {
        title: day.isToday ? 'Student Attendance Today' : 'Student Attendance (last marked day)',
        value: formatPercent(day.percent),
        context: `${formatCount(day.present)} present · ${formatCount(day.absent)} absent · ${formatCount(day.other)} half day`
            + (day.isToday ? '' : ` · ${formatShortDate(day.date)}`),
    }
}

export const lessonPlansCard = (lessonPlans = {}) => {
    const awaiting = Object.entries(lessonPlans.awaitingByRole || {})
        .map(([role, count]) => `${count} awaiting ${awaitingLabel(role)}`)
    return {
        title: 'Pending Lesson Plans',
        value: formatCount(lessonPlans.pending),
        context: awaiting.length ? awaiting.join(' · ') : 'Nothing waiting for approval',
    }
}

export const marksCard = (marks = {}) => {
    const batches = marks.batches || {}
    return {
        title: 'Average Published Score',
        value: formatPercent(marks.averagePercent),
        context: batches.total
            ? `${formatCount(batches.published)} of ${formatCount(batches.total)} mark batches published · ${formatCount(batches.submitted)} awaiting approval`
            : 'No marks entered yet',
    }
}

export const breakdownItems = (assessmentByClass = []) =>
    assessmentByClass
        .filter((row) => row.percent !== null && row.percent !== undefined)
        .map((row) => ({
            label: row.className,
            level: percentLevel(row.percent),
            value: `${Math.round(row.percent)}%`,
        }))

export const distributionSlices = (distribution = {}) => {
    if (!distribution.ratedStudents) return []
    return [
        { name: 'Above Average (≥ 90%)', value: distribution.above90?.percent ?? 0, color: '#1E40AF' },
        { name: 'Average (80% - 89%)', value: distribution.between80and90?.percent ?? 0, color: '#60A5FA' },
        { name: 'Below Average (< 80%)', value: distribution.below80?.percent ?? 0, color: '#94A3B8' },
    ]
}

export const hasAnyValue = (values = []) => values.some((v) => v !== null && v !== undefined)

export const pendingEvaluationRow = (item) => ({
    key: item.id,
    title: [
        [item.className, item.section].filter(Boolean).join('-'),
        item.examName,
        item.subject ? `(${item.subject})` : '',
    ].filter(Boolean).join(' · '),
    detail: `${item.teacherName || 'Teacher'} · awaiting ${awaitingLabel(item.awaitingRole)}`,
    badge: item.submittedAt ? formatShortDate(item.submittedAt.slice(0, 10)) : '',
})

/** Most recent month label that has at least one rating, using the academic-year month order given. */
export const latestRatedMonth = (ratings = [], monthOrder = []) => {
    const rated = new Set(ratings.map((row) => row.month).filter(Boolean))
    const ordered = monthOrder.filter((month) => rated.has(month))
    return ordered.length ? ordered[ordered.length - 1] : ''
}

/** Highest-rated student in each class-section for a month (ties keep the first record). */
export const classWinners = (ratings = [], month = '', limit = 4) => {
    const best = new Map()
    ratings
        .filter((row) => row.month === month)
        .forEach((row) => {
            const key = row.classSection || `${row.className}-${row.section}`
            const current = best.get(key)
            if (!current || row.rating > current.rating) best.set(key, row)
        })
    return [...best.values()]
        .sort((a, b) => b.rating - a.rating || a.classSection.localeCompare(b.classSection, undefined, { numeric: true }))
        .slice(0, limit)
}

export const initials = (name = '') =>
    String(name)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('')
