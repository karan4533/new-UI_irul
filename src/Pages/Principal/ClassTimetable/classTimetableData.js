import {
    getAssignments,
    getClasses,
    getSections,
    getSubjects,
} from '../../../Common/RBAC/academicsCatalogData'
import { liveArray } from '../../../Common/RBAC/liveArray'
import {
    canUseAcademicsApi,
    listAcademicsCollectionApi,
    replaceAcademicsCollectionApi,
    stripAcademicsMeta,
} from '../../../services/api/academicsApiService'
import {
    hydrateAcademicsCollection,
    readAcademicsCollection,
    writeAcademicsCollection,
} from '../../../services/api/academicsLiveCollection'

const STORAGE_KEY = 'principal-class-timetables'
const CHANGE_KEY = 'principal-class-timetable-change-requests'
const CHANGE_COLLECTION = 'class-timetable-change-requests'
export const CLASS_TIMETABLES_UPDATED_EVENT = 'schoolerp-class-timetables-updated'

let apiMemoryTimetables = null
let timetableHydrateStatus = 'idle'
let timetableHydrateError = ''
let hydratePromise = null

export const ROUTE_BASE = '/principal/class-timetable'
export const CREATE_ROUTE = '/principal/create-class-timetable'

export const APPROVAL_STATUSES = ['Pending', 'Approved', 'Denied']

export const TERMS = ['Term 1', 'Term 2']
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// Demo-only fallbacks. In live mode every option list follows the school's own catalogue
// (Admin Class Details, subjects, and the teacher-to-class assignments).
const DEMO_GRADES = ['Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12']
const DEMO_SECTIONS = ['A', 'B', 'C']
const DEMO_SUBJECTS = ['English', 'Mathematics', 'Science', 'Social Science', 'Hindi', 'Computer Science', 'Physical Education']
const DEMO_TEACHERS = ['Mr. Ravi Kumar', 'Ms. Anitha Verma', 'Dr. Suresh Menon', 'Mr. Karthik Selvan', 'Mrs. Priya Nair']

const liveTeacherNames = () => {
    const names = new Set()
    getAssignments().forEach((item) => {
        const name = String(item?.teacherName || '').trim()
        if (name) names.add(name)
    })
    return [...names].sort((a, b) => a.localeCompare(b))
}

export const GRADES = liveArray(() => (canUseAcademicsApi() ? getClasses() : DEMO_GRADES))
export const SECTIONS = liveArray(() => (canUseAcademicsApi() ? getSections() : DEMO_SECTIONS))
export const SUBJECTS = liveArray(() => (canUseAcademicsApi() ? getSubjects() : DEMO_SUBJECTS))
export const TEACHERS = liveArray(() => (canUseAcademicsApi() ? liveTeacherNames() : DEMO_TEACHERS))

export const approvalStatusColor = {
    Approved: 'text-[#4CAF50] border-[#4CAF5033] bg-[#4CAF5014]',
    Pending: 'text-[#FF9800] border-[#FF980033] bg-[#FF980014]',
    Denied: 'text-[#980E0F] border-[#980E0F33] bg-[#980E0F14]',
}

export const createTimelineRow = () => ({
    id: `TL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    periodNumber: '',
    day: '',
    subject: '',
    teacher: '',
    startTime: '',
    endTime: '',
})

export const defaultClassTimetableForm = () => ({
    timetableId: '',
    className: '',
    section: '',
    academicYear: '2025-2026',
    term: '',
    timelines: [createTimelineRow()],
})

const DEFAULT_CLASS_TIMETABLES = [
    {
        id: 'CTT001',
        className: 'Grade 9',
        section: 'A',
        academicYear: '2025-2026',
        term: 'Term 1',
        submittedDate: '15-05-2025',
        approvalStatus: 'Pending',
        timelines: [
            { id: 'TL-1', periodNumber: '1', day: 'Monday', subject: 'English', teacher: 'Ms. Anitha Verma', startTime: '09:00', endTime: '09:45' },
            { id: 'TL-2', periodNumber: '2', day: 'Monday', subject: 'Mathematics', teacher: 'Mr. Ravi Kumar', startTime: '09:45', endTime: '10:30' },
            { id: 'TL-3', periodNumber: '1', day: 'Tuesday', subject: 'Science', teacher: 'Dr. Suresh Menon', startTime: '09:00', endTime: '09:45' },
            { id: 'TL-4', periodNumber: '2', day: 'Wednesday', subject: 'Social Science', teacher: 'Mr. Karthik Selvan', startTime: '09:45', endTime: '10:30' },
        ],
    },
    {
        id: 'CTT002',
        className: 'Grade 10',
        section: 'B',
        academicYear: '2025-2026',
        term: 'Term 1',
        submittedDate: '20-05-2025',
        approvalStatus: 'Approved',
        timelines: [
            { id: 'TL-5', periodNumber: '1', day: 'Monday', subject: 'Mathematics', teacher: 'Mr. Ravi Kumar', startTime: '09:00', endTime: '09:45' },
            { id: 'TL-6', periodNumber: '2', day: 'Tuesday', subject: 'English', teacher: 'Ms. Anitha Verma', startTime: '09:45', endTime: '10:30' },
        ],
    },
]

const emitUpdated = () => {
    try {
        window.dispatchEvent(new CustomEvent(CLASS_TIMETABLES_UPDATED_EVENT))
    } catch {
        /* ignore */
    }
}

const cleanList = (rows) => (Array.isArray(rows) ? rows.map(stripAcademicsMeta) : [])

export const hydrateClassTimetablesFromApi = async ({ force = false } = {}) => {
    if (!canUseAcademicsApi()) {
        timetableHydrateStatus = 'idle'
        timetableHydrateError = ''
        return false
    }
    if (!force && timetableHydrateStatus === 'ready' && Array.isArray(apiMemoryTimetables)) {
        return true
    }
    if (!force && hydratePromise) return hydratePromise

    timetableHydrateStatus = 'loading'
    timetableHydrateError = ''
    hydratePromise = (async () => {
        try {
            const tts = await listAcademicsCollectionApi('class-timetables')
            apiMemoryTimetables = cleanList(Array.isArray(tts) ? tts : [])
            timetableHydrateStatus = 'ready'
            timetableHydrateError = ''
            try {
                localStorage.removeItem(STORAGE_KEY)
                localStorage.removeItem(CHANGE_KEY)
            } catch {
                /* ignore */
            }
            await hydrateAcademicsCollection(CHANGE_COLLECTION, { force: true })
            emitUpdated()
            return true
        } catch (error) {
            apiMemoryTimetables = null
            timetableHydrateStatus = 'error'
            timetableHydrateError = error?.message || 'Could not load class timetables from the server.'
            emitUpdated()
            return false
        } finally {
            hydratePromise = null
        }
    })()
    return hydratePromise
}

export const getClassTimetableHydrateStatus = () => ({
    status: timetableHydrateStatus,
    error: timetableHydrateError,
})

export const getClassTimetables = () => {
    if (canUseAcademicsApi()) {
        return Array.isArray(apiMemoryTimetables) ? [...apiMemoryTimetables] : []
    }
    try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored) return JSON.parse(stored)
    } catch {
        /* ignore */
    }
    return [...DEFAULT_CLASS_TIMETABLES]
}

/**
 * Returns false when the change was refused. In live mode a save is refused until the server list has
 * loaded: replacing the collection from an empty, unloaded list would wipe every saved timetable.
 */
export const saveClassTimetables = (records) => {
    const list = Array.isArray(records) ? records : []
    if (canUseAcademicsApi()) {
        if (!Array.isArray(apiMemoryTimetables)) return false
        const previous = apiMemoryTimetables
        apiMemoryTimetables = list
        emitUpdated()
        // Optimistic update; the server write is not awaited here. If it fails, roll back to what the server had.
        replaceAcademicsCollectionApi('class-timetables', list).catch(() => {
            apiMemoryTimetables = previous
            emitUpdated()
        })
        return true
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
    return true
}

export const getClassTimetableById = (id) =>
    getClassTimetables().find((item) => item.id === id) ?? null

export const generateTimetableId = () => {
    const list = getClassTimetables()
    const max = list.reduce((acc, item) => {
        const num = Number(item.id.replace('CTT', ''))
        return Number.isFinite(num) ? Math.max(acc, num) : acc
    }, 0)
    return `CTT${String(max + 1).padStart(3, '0')}`
}

export const formatSubmittedDate = () =>
    new Date().toLocaleDateString('en-GB').replace(/\//g, '-')

export const addClassTimetable = (payload) => {
    const record = {
        id: payload.timetableId || generateTimetableId(),
        className: payload.className,
        section: payload.section,
        academicYear: payload.academicYear,
        term: payload.term,
        submittedDate: formatSubmittedDate(),
        approvalStatus: 'Pending',
        timelines: payload.timelines.filter((row) => row.day && row.subject),
    }
    saveClassTimetables([record, ...getClassTimetables()])
    return record
}

/** Removes one class timetable (live: whole-list replace of the class-timetables collection). */
export const deleteClassTimetable = (id) => {
    const current = getClassTimetables()
    if (!current.some((item) => item.id === id)) return false
    return saveClassTimetables(current.filter((item) => item.id !== id))
}

export const buildClassGridFromTimelines = (timelines = []) => {
    const days = [...new Set(timelines.map((row) => row.day).filter(Boolean))]
    const slotMap = new Map()

    timelines.forEach((row) => {
        if (!row.day || !row.startTime || !row.endTime) return
        const label = `${row.startTime} - ${row.endTime}`
        if (!slotMap.has(label)) {
            slotMap.set(label, {
                label,
                time: `${row.startTime} -\n${row.endTime}`,
            })
        }
    })

    const timeSlots = [...slotMap.values()]
    const schedule = {}

    timelines.forEach((row) => {
        if (!row.day || !row.startTime || !row.endTime || !row.subject) return
        const label = `${row.startTime} - ${row.endTime}`
        if (!schedule[label]) schedule[label] = {}
        schedule[label][row.day] = {
            subject: row.subject,
            teacher: row.teacher || '—',
        }
    })

    return {
        days: days.length ? days : DAYS.slice(0, 5),
        timeSlots: timeSlots.length ? timeSlots : [{ time: '—', label: '—' }],
        schedule,
    }
}

export const getClassSectionLabel = (record) =>
    `${record.className} - ${record.section}`

export const validateTimetableConflicts = ({ className, section, timelines = [], excludeTimetableId = null }) => {
    const errors = []
    const existing = getClassTimetables()

    // 1. Internal clash within this draft (same day, overlapping time)
    for (let i = 0; i < timelines.length; i++) {
        for (let j = i + 1; j < timelines.length; j++) {
            const a = timelines[i]
            const b = timelines[j]
            if (a.day && b.day && a.day === b.day) {
                if (a.startTime && b.startTime && a.startTime === b.startTime) {
                    errors.push(`Internal Period Conflict: Day ${a.day} has multiple classes scheduled at ${a.startTime}.`)
                }
            }
        }
    }

    // 2. Teacher double-booking clash across existing timetables
    timelines.forEach((row) => {
        if (!row.teacher || !row.day || !row.startTime || !row.endTime) return
        existing.forEach((tt) => {
            if (excludeTimetableId && tt.id === excludeTimetableId) return
            tt.timelines?.forEach((existingRow) => {
                if (existingRow.teacher && existingRow.teacher.toLowerCase() === row.teacher.toLowerCase()) {
                    if (existingRow.day === row.day && existingRow.startTime === row.startTime) {
                        errors.push(
                            `Faculty Scheduling Conflict: ${row.teacher} is already allocated to ${tt.className}-${tt.section} on ${row.day} (${row.startTime} – ${row.endTime}).`
                        )
                    }
                }
            })
        })
    })

    return {
        hasConflict: errors.length > 0,
        errors,
    }
}

const readChanges = () => {
    if (canUseAcademicsApi()) return readAcademicsCollection(CHANGE_COLLECTION) || []
    try {
        const stored = localStorage.getItem(CHANGE_KEY)
        if (stored) return JSON.parse(stored)
    } catch {
        /* ignore */
    }
    return []
}

/** Live: whole-list save to class-timetable-change-requests (memory updates first). Demo: localStorage. */
const saveChanges = (items) => {
    if (canUseAcademicsApi()) {
        writeAcademicsCollection(CHANGE_COLLECTION, items)
        emitUpdated()
        return
    }
    localStorage.setItem(CHANGE_KEY, JSON.stringify(items))
}

/** Ensures the change-request list is loaded on pages that show it (live mode only). */
export const hydrateTimetableChangeRequests = () => hydrateAcademicsCollection(CHANGE_COLLECTION)

export const getTimetableChangeRequests = () => readChanges()

export const addTimetableChangeRequest = (payload) => {
    const items = readChanges()
    const record = {
        id: `TCR-${Date.now()}`,
        timetableId: payload.timetableId || '',
        className: payload.className,
        section: payload.section,
        day: payload.day,
        periodNumber: payload.periodNumber || '',
        currentSubject: payload.currentSubject || '',
        requestedSubject: payload.requestedSubject,
        requestedTeacher: payload.requestedTeacher || '',
        reason: payload.reason,
        requestedBy: payload.requestedBy,
        requestedByRole: payload.requestedByRole,
        status: 'Pending',
        reviewedBy: '',
        reviewedAt: '',
        rejectionReason: '',
    }
    saveChanges([record, ...items])
    return record
}

const applyChangeToTimetable = (request) => {
    const timetables = getClassTimetables()
    const match = timetables.find((item) => (
        item.id === request.timetableId
        || (item.className === request.className && item.section === request.section)
    ))
    const row = {
        id: `TL-${Date.now()}`,
        periodNumber: request.periodNumber || '1',
        day: request.day,
        subject: request.requestedSubject,
        teacher: request.requestedTeacher || '—',
        startTime: '09:00',
        endTime: '09:45',
    }
    if (!match) {
        addClassTimetable({
            className: request.className,
            section: request.section,
            academicYear: '2025-2026',
            term: 'Term 1',
            timelines: [row],
        })
        const created = getClassTimetables()[0]
        if (created) {
            saveClassTimetables(getClassTimetables().map((item) => (
                item.id === created.id ? { ...item, approvalStatus: 'Approved' } : item
            )))
        }
        return
    }
    const timelines = match.timelines.map((item) => (
        item.day === request.day && (!request.periodNumber || item.periodNumber === request.periodNumber)
            ? { ...item, subject: request.requestedSubject, teacher: request.requestedTeacher || item.teacher }
            : item
    ))
    const changed = timelines.some((item, index) => item !== match.timelines[index])
    saveClassTimetables(timetables.map((item) => (
        item.id === match.id
            ? { ...item, timelines: changed ? timelines : [...timelines, row], approvalStatus: 'Approved' }
            : item
    )))
}

export const decideTimetableChangeRequest = (id, approved, reviewer, rejectionReason = '') => {
    const items = readChanges()
    const target = items.find((item) => item.id === id)
    if (!target || target.status !== 'Pending') return items
    if (approved) applyChangeToTimetable(target)
    const next = items.map((item) => (
        item.id === id
            ? {
                ...item,
                status: approved ? 'Approved' : 'Rejected',
                reviewedBy: reviewer,
                reviewedAt: new Date().toISOString(),
                rejectionReason: approved ? '' : rejectionReason,
            }
            : item
    ))
    saveChanges(next)
    return next
}
