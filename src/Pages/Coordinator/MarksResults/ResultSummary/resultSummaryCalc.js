// Pure result-summary maths (no imports) so it can be unit tested.

/** Pass rule used when the backend has no pass mark: 33% of the subject's max marks. */
export const PASS_PERCENT = 33

export const formatPassPercentage = (passed, appeared) => {
    if (!appeared) return '0%'
    return `${((passed / appeared) * 100).toFixed(1)}%`
}

export const rosterKey = (className, section) =>
    `${String(className || '').replace(/^(grade|class)\s*/i, '').trim().toLowerCase()}|${String(section || '').trim().toLowerCase()}`

export const round1 = (value) => Math.round(value * 10) / 10

/**
 * One summary row per exam and subject, from published marks.
 * Total = class roster size when known (otherwise students with a marks entry, absent included);
 * appeared = entries with marks.
 */
export const summarizeSubject = ({ exam, subject, section, maxMarks, entries, rosterCount }) => {
    const appeared = entries.filter((entry) => !entry.absent && entry.marks !== null && entry.marks !== undefined)
    const marks = appeared.map((entry) => Number(entry.marks))
    const passMark = (maxMarks * PASS_PERCENT) / 100
    const passed = marks.filter((mark) => mark >= passMark).length
    const total = marks.reduce((sum, mark) => sum + mark, 0)
    return {
        id: `${exam.id}:${subject}:${section || ''}`,
        examId: exam.id,
        examName: exam.examName,
        subject,
        className: exam.className,
        section: section || exam.section || '',
        classSection: [exam.className, section || exam.section].filter(Boolean).join(' - '),
        totalStudents: Math.max(Number(rosterCount) || 0, entries.length),
        appearedStudents: appeared.length,
        passedStudents: passed,
        failedStudents: appeared.length - passed,
        highestMark: marks.length ? Math.max(...marks) : '—',
        lowestMark: marks.length ? Math.min(...marks) : '—',
        averageMark: marks.length ? round1(total / marks.length) : '—',
        passPercentage: formatPassPercentage(passed, appeared.length),
    }
}

