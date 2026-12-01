/**
 * Staff Star of the Month / Year (teachers and co-ordinators).
 *
 * Live mode: rows are stored in the `staff-star-ratings` academics collection (leadership writes,
 * staff reads, portal logins never see it). Demo mode keeps the seeded browser copy.
 */

import {
    canUseAcademicsApi,
    listAcademicsCollectionApi,
    replaceAcademicsCollectionApi,
    stripAcademicsMeta,
} from '../../services/api/academicsApiService'
import { listEmployees } from '../../services/api/hrApiService'
import {
    ACADEMIC_YEARS,
    getDefaultAcademicYear,
    getSomMonthOptions,
    normalizeAcademicYearLabel,
    parseSomMonthLabel,
} from '../StudentStarRatings/studentStarRatingsData'

export { ACADEMIC_YEARS }
export { getDefaultSomMonth } from '../StudentStarRatings/studentStarRatingsData'

export const MAX_STARS = 3

export const RATING_CATEGORY = 'Overall Performance'

export const SOY_MONTH_COUNT = 10

export const COLLECTION = 'staff-star-ratings'

export const STAFF_RATINGS_UPDATED_EVENT = 'schoolerp-staff-star-ratings-updated'

const STORAGE_KEY = 'director-staff-star-ratings-v3'

export const EMPLOYEE_TYPE_OPTIONS = [
    { value: 'teacher', label: 'Teacher' },
    { value: 'coordinator', label: 'Co-ordinator' },
]

/** Demo roster, used only when the live API is off. */
export const TEACHER_OPTIONS = [
    { id: 'TEA-1001', name: 'Mr. Ravi Kumar', department: 'Mathematics' },
    { id: 'TEA-1002', name: 'Ms. Anitha Verma', department: 'English' },
    { id: 'TEA-1003', name: 'Rajesh Kumar', department: 'Science' },
]

export const COORDINATOR_OPTIONS = [
    { id: 'COO-1001', name: 'Sandy Selva', department: 'Science' },
    { id: 'COO-1002', name: 'John Milton', department: 'Mathematics' },
    { id: 'COO-1003', name: 'Priya Nair', department: 'English' },
]

const buildSomRating = ({
    ratingId,
    month,
    academicYear,
    employeeType,
    employeeId,
    employeeName,
    department,
    rating,
    description,
}) => ({
    id: ratingId,
    ratingId,
    month,
    academicYear: normalizeAcademicYearLabel(academicYear),
    employeeType,
    employeeId: String(employeeId),
    employeeName,
    department,
    rating: Number(rating) || 0,
    description: description || '',
})

const seed = (ratingId, month, employeeType, employeeId, employeeName, department, rating, description) =>
    buildSomRating({
        ratingId,
        month,
        academicYear: '2025-2026',
        employeeType,
        employeeId,
        employeeName,
        department,
        rating,
        description,
    })

/** Seed rows for demo mode only (first visit, empty browser copy). */
export const SEED_SOM_RATINGS = [
    seed('SOM-001', 'June 2025', 'teacher', 'TEA-1001', 'Mr. Ravi Kumar', 'Mathematics', 3, 'Outstanding classroom delivery and student outcomes.'),
    seed('SOM-002', 'June 2025', 'teacher', 'TEA-1002', 'Ms. Anitha Verma', 'English', 2, 'Good engagement; consistent assignment follow-up.'),
    seed('SOM-003', 'June 2025', 'coordinator', 'COO-1001', 'Sandy Selva', 'Science', 3, 'Excellent department coordination.'),
    seed('SOM-004', 'July 2025', 'teacher', 'TEA-1001', 'Mr. Ravi Kumar', 'Mathematics', 3, 'Maintained high teaching standards.'),
    seed('SOM-005', 'July 2025', 'teacher', 'TEA-1003', 'Rajesh Kumar', 'Science', 2, 'Solid lab sessions and student support.'),
    seed('SOM-006', 'July 2025', 'coordinator', 'COO-1002', 'John Milton', 'Mathematics', 2, 'Effective exam scheduling support.'),
    seed('SOM-007', 'August 2025', 'teacher', 'TEA-1002', 'Ms. Anitha Verma', 'English', 3, 'Exceptional literary club leadership.'),
    seed('SOM-008', 'August 2025', 'coordinator', 'COO-1001', 'Sandy Selva', 'Science', 2, 'Good inter-department liaison.'),
    seed('SOM-009', 'September 2025', 'teacher', 'TEA-1001', 'Mr. Ravi Kumar', 'Mathematics', 2, 'Strong term assessment preparation.'),
    seed('SOM-010', 'September 2025', 'coordinator', 'COO-1003', 'Priya Nair', 'English', 3, 'Proactive curriculum alignment.'),
    seed('SOM-011', 'October 2025', 'teacher', 'TEA-1003', 'Rajesh Kumar', 'Science', 3, 'Science fair coordination excellence.'),
    seed('SOM-012', 'November 2025', 'teacher', 'TEA-1001', 'Mr. Ravi Kumar', 'Mathematics', 3, 'Top performer for mid-year review.'),
    seed('SOM-013', 'December 2025', 'coordinator', 'COO-1001', 'Sandy Selva', 'Science', 3, 'Holiday event planning executed well.'),
    seed('SOM-014', 'January 2026', 'teacher', 'TEA-1002', 'Ms. Anitha Verma', 'English', 2, 'Steady progress in board prep classes.'),
    seed('SOM-015', 'February 2026', 'teacher', 'TEA-1001', 'Mr. Ravi Kumar', 'Mathematics', 3, 'Consistent excellence through Term 2.'),
    seed('SOM-016', 'March 2026', 'coordinator', 'COO-1001', 'Sandy Selva', 'Science', 3, 'Year-end department review leadership.'),
]

export const getEmployeeTypeLabel = (type) =>
    EMPLOYEE_TYPE_OPTIONS.find((opt) => opt.value === type)?.label ?? type

const TEACHER_MATCHERS = ['teacher', 'faculty', 'educator']
const COORDINATOR_MATCHERS = ['coordinator', 'co-ordinator']

const employeeTypeFor = (employee) => {
    const haystack = [employee.designation, employee.department, employee.category]
        .join(' ')
        .toLowerCase()
    if (COORDINATOR_MATCHERS.some((word) => haystack.includes(word))) return 'coordinator'
    if (TEACHER_MATCHERS.some((word) => haystack.includes(word))) return 'teacher'
    return null
}

/** Live HR roster of teachers and co-ordinators (filled by hydrateStaffRosterFromApi). */
let liveRoster = null
let rosterPromise = null

export const hydrateStaffRosterFromApi = async ({ force = false } = {}) => {
    if (!canUseAcademicsApi()) {
        liveRoster = null
        return []
    }
    if (rosterPromise && !force) return rosterPromise
    rosterPromise = listEmployees()
        .then((res) => {
            const rows = Array.isArray(res?.data) ? res.data : []
            liveRoster = rows
                .map((employee) => {
                    const employeeType = employeeTypeFor(employee)
                    if (!employeeType) return null
                    return {
                        id: String(employee.id),
                        name: employee.name || '',
                        department: employee.department || '',
                        employeeType,
                    }
                })
                .filter(Boolean)
            return liveRoster
        })
        .catch(() => {
            liveRoster = liveRoster || []
            return liveRoster
        })
        .finally(() => {
            rosterPromise = null
        })
    return rosterPromise
}

export const getEmployeesByType = (employeeType) => {
    if (canUseAcademicsApi()) {
        return (liveRoster || []).filter((row) => row.employeeType === employeeType)
    }
    return employeeType === 'coordinator' ? COORDINATOR_OPTIONS : TEACHER_OPTIONS
}

let apiMemory = null
let hydratePromise = null

const emitUpdated = () => {
    try {
        window.dispatchEvent(new CustomEvent(STAFF_RATINGS_UPDATED_EVENT))
    } catch {
        /* ignore */
    }
}

const normalizeRow = (row) => {
    if (!row || typeof row !== 'object') return null
    const ratingId = String(row.ratingId || row.id || '').trim()
    if (!ratingId) return null
    return buildSomRating({
        ratingId,
        month: row.month || '',
        academicYear: row.academicYear || '',
        employeeType: row.employeeType || 'teacher',
        employeeId: row.employeeId || '',
        employeeName: row.employeeName || '',
        department: row.department || '',
        rating: row.rating,
        description: row.description || '',
    })
}

const readLocalRows = () => {
    try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored) {
            const parsed = JSON.parse(stored)
            if (Array.isArray(parsed)) return parsed.map(normalizeRow).filter(Boolean)
        }
    } catch {
        /* ignore corrupt cache */
    }
    const rows = SEED_SOM_RATINGS.map((row) => ({ ...row }))
    writeLocalRows(rows)
    return rows
}

const writeLocalRows = (rows) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(rows))
    } catch {
        /* ignore quota */
    }
}

/**
 * Sync read. In live mode this is empty until hydrateStaffRatingsFromApi has loaded the
 * server list, so demo seeds never show up against the live campus.
 */
export const getSomRatings = () => {
    if (canUseAcademicsApi()) {
        return apiMemory ? apiMemory.map((row) => ({ ...row })) : []
    }
    return readLocalRows()
}

export const hydrateStaffRatingsFromApi = async ({ force = false } = {}) => {
    if (!canUseAcademicsApi()) {
        apiMemory = null
        return getSomRatings()
    }
    if (hydratePromise && !force) return hydratePromise
    hydratePromise = listAcademicsCollectionApi(COLLECTION)
        .then((rows) => {
            apiMemory = (Array.isArray(rows) ? rows : []).map(normalizeRow).filter(Boolean)
            emitUpdated()
            return getSomRatings()
        })
        .finally(() => {
            hydratePromise = null
        })
    return hydratePromise
}

const persistRows = async (rows) => {
    const list = rows.map(normalizeRow).filter(Boolean)
    if (canUseAcademicsApi()) {
        await replaceAcademicsCollectionApi(
            COLLECTION,
            list.map((row) => stripAcademicsMeta({ ...row, id: row.ratingId })),
        )
        apiMemory = list
    } else {
        writeLocalRows(list)
    }
    emitUpdated()
    return list
}

const nextRatingId = (items) => {
    let max = 0
    items.forEach((row) => {
        const match = String(row.ratingId || '').match(/SOM-(\d+)/i)
        if (match) max = Math.max(max, Number(match[1]))
    })
    return `SOM-${String(max + 1).padStart(3, '0')}`
}

/** Upsert one employee + month. Live mode hydrates first and throws if the list did not load. */
export const addSomRating = async ({
    month,
    academicYear,
    employeeType,
    employeeId,
    employeeName,
    department,
    rating,
    description,
}) => {
    if (canUseAcademicsApi()) {
        await hydrateStaffRatingsFromApi({ force: true })
    }
    const items = getSomRatings()
    const monthLabel = String(month || '').trim()
    const key = String(employeeId)
    const existingIndex = items.findIndex((row) => row.employeeId === key && row.month === monthLabel)
    const resolvedYear = normalizeAcademicYearLabel(
        academicYear || getDefaultAcademicYear(parseMonthDate(monthLabel)),
    )
    const base = {
        month: monthLabel,
        academicYear: resolvedYear,
        employeeType,
        employeeId: key,
        employeeName,
        department,
        rating,
        description,
    }
    if (existingIndex >= 0) {
        const next = [...items]
        next[existingIndex] = buildSomRating({ ...base, ratingId: items[existingIndex].ratingId })
        await persistRows(next)
        return next[existingIndex]
    }
    const record = buildSomRating({ ...base, ratingId: nextRatingId(items) })
    await persistRows([record, ...items])
    return record
}

const parseMonthDate = (label) => {
    const parsed = parseSomMonthLabel(label)
    return parsed ? new Date(parsed.year, parsed.monthIndex, 1) : new Date()
}

/** Month options for the add form (academic year start → current month). */
export const getStaffMonthOptions = () => getSomMonthOptions()

const monthOrder = (label) => {
    const parsed = parseSomMonthLabel(label)
    return parsed ? parsed.year * 12 + parsed.monthIndex : Number.MAX_SAFE_INTEGER
}

/** Months that have ratings, oldest first. */
export const getAvailableSomMonths = () => {
    const months = [...new Set(getSomRatings().map((item) => item.month))]
    return months.sort((a, b) => monthOrder(a) - monthOrder(b))
}

export const getSomRatingsByMonth = (month) =>
    getSomRatings().filter((item) => item.month === month)

export const getStarOfMonth = (month) => {
    const monthRatings = getSomRatingsByMonth(month)
    if (!monthRatings.length) return null
    return monthRatings.reduce((best, current) =>
        current.rating > best.rating ? current : best,
    )
}

/** Academic years that have staff ratings, plus the current year. */
export const getStaffAcademicYears = () => {
    const years = new Set([getDefaultAcademicYear(), ...ACADEMIC_YEARS])
    getSomRatings().forEach((row) => years.add(normalizeAcademicYearLabel(row.academicYear)))
    return [...years].filter(Boolean).sort().reverse()
}

/** Current academic year when it has data, else the latest year that does. */
export const getDefaultStaffAcademicYear = () => {
    const current = getDefaultAcademicYear()
    const withData = new Set(getSomRatings().map((row) => normalizeAcademicYearLabel(row.academicYear)))
    if (withData.has(current) || !withData.size) return current
    return [...withData].sort().reverse()[0]
}

export const getConsolidatedSoyRatings = (academicYear = getDefaultStaffAcademicYear()) => {
    const targetYear = normalizeAcademicYearLabel(academicYear)
    const yearRatings = getSomRatings().filter(
        (item) => normalizeAcademicYearLabel(item.academicYear) === targetYear,
    )
    const grouped = yearRatings.reduce((acc, item) => {
        if (!acc[item.employeeId]) {
            acc[item.employeeId] = {
                employeeId: item.employeeId,
                employeeName: item.employeeName,
                employeeType: item.employeeType,
                department: item.department,
                academicYear: targetYear,
                monthlyRatings: [],
            }
        }
        acc[item.employeeId].monthlyRatings.push({ month: item.month, rating: item.rating })
        return acc
    }, {})

    return Object.values(grouped)
        .map((entry) => {
            const total = entry.monthlyRatings.reduce((sum, item) => sum + item.rating, 0)
            const monthsRated = entry.monthlyRatings.length
            const averageRating = monthsRated ? total / monthsRated : 0
            return {
                ...entry,
                monthsRated,
                averageRating: Number(averageRating.toFixed(2)),
                annualRating: Math.round(averageRating),
            }
        })
        .sort((a, b) => b.averageRating - a.averageRating)
}

export const getStarOfYear = (academicYear = getDefaultStaffAcademicYear()) => {
    const consolidated = getConsolidatedSoyRatings(academicYear)
    return consolidated[0] ?? null
}
