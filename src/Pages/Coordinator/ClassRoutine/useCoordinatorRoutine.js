import { useEffect, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { canUseAcademicsApi } from '../../../services/api/academicsApiService'
import { loadClassDirectory } from '../../../services/api/classDetailsApiService'
import { listStudents } from '../../../services/api/studentApiService'
import { readAcademicsCollection } from '../../../services/api/academicsLiveCollection'
import { useAcademicsLiveCollection } from '../../../services/api/useAcademicsLiveCollection'
import { buildLiveWeeklyView } from '../../Teacher/ClassRoutine/classRoutineData'
import {
    COORDINATOR_INFO,
    COORDINATOR_OWN_SCHEDULE,
    SUPERVISED_CLASSES_LIST,
    SUPERVISED_SCHEDULES_BY_CLASS,
} from './classRoutineData'

const cleanClass = (value) => String(value || '').replace(/^(grade|class)\s*/i, '').trim()
const classIdOf = (className, section) => [cleanClass(className), String(section || '').trim()].filter(Boolean).join('-')

/** Every class-section that appears on a live class timetable, in numeric order. */
const liveClasses = (rows, rooms, studentCounts) => {
    const seen = new Map()
    rows.forEach((row) => {
        ;(Array.isArray(row.timelines) ? row.timelines : []).forEach((timeline) => {
            const id = classIdOf(timeline?.className || row.className, timeline?.section || row.section)
            if (!id || seen.has(id)) return
            seen.set(id, {
                id,
                name: `Class ${id}`,
                classTeacher: row.ownerTeacherName || '—',
                // Real values from the class directory (section room) and the student roster (count).
                room: rooms?.get(id) || '—',
                totalStudents: studentCounts ? (studentCounts.get(id) ?? 0) : '—',
            })
        })
    })
    return [...seen.values()].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
}

/** One class-section's weekly grid from the live timetable rows (same shape as the shared weekly grid). */
const liveClassView = (rows, id) => {
    const slots = new Map()
    const schedule = {}
    rows.forEach((row) => {
        ;(Array.isArray(row.timelines) ? row.timelines : []).forEach((timeline) => {
            if (!timeline?.day || !timeline.startTime || !timeline.endTime) return
            if (classIdOf(timeline.className || row.className, timeline.section || row.section) !== id) return
            const label = `${timeline.startTime} - ${timeline.endTime}`
            if (!slots.has(label)) {
                slots.set(label, { time: `${timeline.startTime} -\n${timeline.endTime}`, label, sortKey: timeline.startTime })
            }
            schedule[label] = schedule[label] || {}
            schedule[label][timeline.day] = {
                subject: timeline.subject || '',
                className: id,
                teacher: timeline.teacher || '',
                room: timeline.room || '',
            }
        })
    })
    const timeSlots = [...slots.values()]
        .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
        .map(({ time, label }) => ({ time, label }))
    return { timeSlots, schedule }
}

/**
 * Coordinator routine data. Demo mode returns the static fixtures unchanged; live mode derives the
 * coordinator's own timetable, the supervised classes, and each class grid from the class timetables
 * the server returns for this coordinator's grade band.
 */
export const useCoordinatorRoutine = () => {
    const { user, employeeId } = useAuth()
    const { version } = useAcademicsLiveCollection('class-timetables')
    const [rooms, setRooms] = useState(null)
    const [studentCounts, setStudentCounts] = useState(null)

    useEffect(() => {
        if (!canUseAcademicsApi()) return undefined
        let cancelled = false
        Promise.all([
            loadClassDirectory().catch(() => null),
            listStudents().catch(() => null),
        ]).then(([directory, students]) => {
            if (cancelled) return
            if (directory?.records) {
                const roomMap = new Map()
                directory.records.forEach((record) => {
                    ;(record.sections || []).forEach((section) => {
                        const id = classIdOf(record.className, section.name)
                        if (id && section.roomNumber) roomMap.set(id, section.roomNumber)
                    })
                })
                setRooms(roomMap)
            }
            if (students?.success && Array.isArray(students.data)) {
                const counts = new Map()
                students.data.forEach((student) => {
                    const id = classIdOf(student.className, student.section)
                    if (id) counts.set(id, (counts.get(id) || 0) + 1)
                })
                setStudentCounts(counts)
            }
        })
        return () => {
            cancelled = true
        }
    }, [])

    if (!canUseAcademicsApi()) {
        return {
            live: false,
            version,
            info: COORDINATOR_INFO,
            ownSchedule: COORDINATOR_OWN_SCHEDULE,
            ownTimeSlots: undefined,
            classes: SUPERVISED_CLASSES_LIST,
            scheduleFor: (id) => ({
                schedule: SUPERVISED_SCHEDULES_BY_CLASS[id] || SUPERVISED_SCHEDULES_BY_CLASS['10-A'],
                timeSlots: undefined,
            }),
        }
    }

    const rows = readAcademicsCollection('class-timetables') || []
    const own = buildLiveWeeklyView(rows, {
        mode: 'coordinator',
        teacherName: user?.name || '',
        teacherEmail: user?.email || '',
    })
    return {
        live: true,
        version,
        info: {
            ...COORDINATOR_INFO,
            coordinatorName: user?.name || user?.email || '—',
            employeeId: employeeId || user?.employeeId || '—',
        },
        ownSchedule: own.schedule,
        ownTimeSlots: own.timeSlots,
        classes: liveClasses(rows, rooms, studentCounts),
        scheduleFor: (id) => liveClassView(rows, id),
    }
}
