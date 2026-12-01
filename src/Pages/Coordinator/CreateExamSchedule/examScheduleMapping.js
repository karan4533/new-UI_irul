// Pure mapping between the schedule form and the exams API (no imports) so it can be unit tested.

export const toIsoDate = (value) => {
    const [day, month, year] = String(value || '').split('-')
    return day && month && year ? `${year}-${month}-${day}` : ''
}

/** Body for POST /api/v1/exams: class and section stay separate and every subject row becomes a timeline. */
export const examPayloadFromSchedule = (payload) => ({
    examName: payload.examName,
    examType: payload.examType || 'MIDTERM',
    className: payload.className,
    section: payload.section,
    teacherName: payload.teacherName,
    startDateIso: toIsoDate(payload.examDate),
    endDateIso: toIsoDate(payload.endDate),
    timelines: (payload.subjects || []).map((row) => ({
        day: row.day,
        subject: row.subject,
        examDate: toIsoDate(row.examDate) || null,
        startTime: row.startTime,
        endTime: row.endTime,
    })),
})

export const isoToDisplay = (iso) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
    return match ? `${match[3]}-${match[2]}-${match[1]}` : iso || ''
}

/** Subject rows for the timetable view: the exam's saved timelines (server dates are ISO). */
export const subjectsFromTimelines = (timelines = []) =>
    timelines
        .filter((row) => row && row.subject)
        .map((row) => ({
            subject: row.subject,
            examDate: isoToDisplay(row.examDate),
            startTime: row.startTime || '',
            endTime: row.endTime || '',
            day: row.day || '',
            duration: '',
        }))

