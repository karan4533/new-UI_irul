// Pure hall-duty form helpers (no imports) so they can be unit tested.

export const HALL_DUTY_FIELDS = [
    'examName',
    'subject',
    'examDate',
    'hallNumber',
    'reportingTime',
    'examStartTime',
    'examEndTime',
]

export const emptyDutyForm = () => ({
    teacherKey: '',
    examName: '',
    subject: '',
    examDate: '',
    hallNumber: '',
    buildingName: '',
    floorNumber: '',
    reportingTime: '',
    examStartTime: '',
    examEndTime: '',
})

export const validateDutyForm = (form) => {
    const errors = []
    if (!form.teacherKey) errors.push('Teacher is required.')
    if (!String(form.examName || '').trim()) errors.push('Exam name is required.')
    if (!form.subject) errors.push('Subject is required.')
    if (!form.examDate) errors.push('Exam date is required.')
    if (!String(form.hallNumber || '').trim()) errors.push('Hall number is required.')
    if (!form.reportingTime) errors.push('Reporting time is required.')
    if (!form.examStartTime || !form.examEndTime) errors.push('Exam start and end time are required.')
    else if (form.examEndTime <= form.examStartTime) errors.push('Exam end time must be after the start time.')
    return errors
}

export const nextDutyId = (rows) => {
    const max = rows.reduce((top, row) => {
        const match = /^DUTY-(\d+)$/.exec(String(row.id || ''))
        return match ? Math.max(top, Number(match[1])) : top
    }, 1000)
    return `DUTY-${max + 1}`
}

// The form uses native date/time inputs ("YYYY-MM-DD", "HH:MM"); the list shows "DD-MM-YYYY" and "09:30 AM".
export const formatDutyDate = (iso) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
    return match ? `${match[3]}-${match[2]}-${match[1]}` : iso || ''
}

export const formatDutyTime = (value) => {
    const match = /^(\d{2}):(\d{2})$/.exec(value || '')
    if (!match) return value || ''
    const hours = Number(match[1])
    return `${String(hours % 12 || 12).padStart(2, '0')}:${match[2]} ${hours >= 12 ? 'PM' : 'AM'}`
}

