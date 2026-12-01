import { SUBJECTS } from '../AssignedClass/assignedClassData'
import { isLiveAcademics, readLiveRecords, writeLiveRecords } from '../../../services/api/academicsLiveRecords.js'
import { emptyDutyForm, formatDutyDate, formatDutyTime, nextDutyId, validateDutyForm } from './hallDutyForm.js'
import { listHallDutyTeachersApi } from '../../../services/api/academicsApiService.js'
import { TEACHERS as DEMO_TEACHERS } from '../../Principal/TeacherAllocation/teacherAllocationData'

export const TEACHER_NAME = 'Mr. Anil Kumar'
export const TEACHER_EMPLOYEE_ID = 'EMP-T-1042'

export const EXAM_HALL_DUTY_LIST = [
    {
        id: 'DUTY-1001',
        dutyId: 'DUTY-1001',
        teacherName: TEACHER_NAME,
        employeeId: TEACHER_EMPLOYEE_ID,
        examName: 'Mid Term Examination',
        subject: 'Mathematics',
        examDate: '15-09-2025',
        hallNumber: 'Hall 12',
        buildingName: 'Main Block',
        floorNumber: '2nd Floor',
        reportingTime: '09:30 AM',
        examStartTime: '10:30 AM',
        examEndTime: '12:30 PM',
        assignedBy: 'Principal Office',
    },
    {
        id: 'DUTY-1002',
        dutyId: 'DUTY-1002',
        teacherName: TEACHER_NAME,
        employeeId: TEACHER_EMPLOYEE_ID,
        examName: 'Mid Term Examination',
        subject: 'Physics',
        examDate: '16-09-2025',
        hallNumber: 'Hall 08',
        buildingName: 'Science Block',
        floorNumber: '1st Floor',
        reportingTime: '09:15 AM',
        examStartTime: '10:30 AM',
        examEndTime: '12:30 PM',
        assignedBy: 'Exam Coordinator',
    },
    {
        id: 'DUTY-1003',
        dutyId: 'DUTY-1003',
        teacherName: TEACHER_NAME,
        employeeId: TEACHER_EMPLOYEE_ID,
        examName: 'Unit Test — Term 1',
        subject: 'Computer Science',
        examDate: '06-08-2025',
        hallNumber: 'Hall 05',
        buildingName: 'Computer Lab Block',
        floorNumber: 'Ground Floor',
        reportingTime: '08:45 AM',
        examStartTime: '09:00 AM',
        examEndTime: '11:00 AM',
        assignedBy: 'Principal Office',
    },
    {
        id: 'DUTY-1004',
        dutyId: 'DUTY-1004',
        teacherName: TEACHER_NAME,
        employeeId: TEACHER_EMPLOYEE_ID,
        examName: 'Pre-Board Examination',
        subject: 'Mathematics',
        examDate: '12-01-2026',
        hallNumber: 'Hall 15',
        buildingName: 'Main Block',
        floorNumber: '3rd Floor',
        reportingTime: '09:00 AM',
        examStartTime: '10:30 AM',
        examEndTime: '01:30 PM',
        assignedBy: 'Vice Principal',
    },
    {
        id: 'DUTY-1005',
        dutyId: 'DUTY-1005',
        teacherName: TEACHER_NAME,
        employeeId: TEACHER_EMPLOYEE_ID,
        examName: 'Practical Examination',
        subject: 'Physics',
        examDate: '25-09-2025',
        hallNumber: 'Lab 03',
        buildingName: 'Science Block',
        floorNumber: '2nd Floor',
        reportingTime: '08:30 AM',
        examStartTime: '09:00 AM',
        examEndTime: '12:00 PM',
        assignedBy: 'Exam Coordinator',
    },
    {
        id: 'DUTY-1006',
        dutyId: 'DUTY-1006',
        teacherName: TEACHER_NAME,
        employeeId: TEACHER_EMPLOYEE_ID,
        examName: 'Mid Term Examination',
        subject: 'English',
        examDate: '17-09-2025',
        hallNumber: 'Hall 10',
        buildingName: 'Arts Block',
        floorNumber: '1st Floor',
        reportingTime: '01:30 PM',
        examStartTime: '02:30 PM',
        examEndTime: '04:30 PM',
        assignedBy: 'Principal Office',
    },
]

const STORAGE_KEY = 'schoolerp-exam-hall-duty'
const LIVE_COLLECTION = 'exam-hall-duty'

const readDemoList = () => {
    try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored) return JSON.parse(stored)
    } catch {
        /* ignore */
    }
    return EXAM_HALL_DUTY_LIST
}

/** Live: academics `exam-hall-duty` (empty until hydrated). Demo: the local list, seeded with the sample duties. */
export const getExamHallDutyList = () => (isLiveAcademics() ? readLiveRecords(LIVE_COLLECTION) : readDemoList())

/** A teacher only sees duties assigned to them (the server enforces this in live mode). */
export const getDutiesForTeacher = (employeeId = TEACHER_EMPLOYEE_ID) =>
    (isLiveAcademics()
        ? getExamHallDutyList()
        : getExamHallDutyList().filter((duty) => duty.employeeId === employeeId))

const saveExamHallDutyList = (rows) => {
    if (isLiveAcademics()) {
        // Callers do not await: a failed save is rolled back by the collection store and reported by a toast.
        writeLiveRecords(LIVE_COLLECTION, rows)
        return
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rows))
}

/** Teachers a duty can be assigned to: the campus teacher logins when live, the demo roster otherwise. */
export const loadHallDutyTeachers = async () => {
    if (isLiveAcademics()) {
        const rows = await listHallDutyTeachersApi()
        return rows.map((row) => ({ key: row.employeeId, employeeId: row.employeeId, name: row.name, email: row.email }))
    }
    return [
        { key: TEACHER_EMPLOYEE_ID, employeeId: TEACHER_EMPLOYEE_ID, name: TEACHER_NAME, email: '' },
        ...DEMO_TEACHERS.map((teacher) => ({
            key: teacher.employeeId,
            employeeId: teacher.employeeId,
            name: teacher.name,
            email: '',
        })),
    ]
}

/** Assign a duty. `teacher` is one entry from loadHallDutyTeachers(). Throws if the list is not loaded (live). */
export const addExamHallDuty = (form, teacher, assignedBy = 'Exam Coordinator') => {
    const rows = getExamHallDutyList()
    const id = nextDutyId(rows)
    const record = {
        id,
        dutyId: id,
        teacherName: teacher.name,
        employeeId: teacher.employeeId,
        teacherEmail: teacher.email || '',
        examName: form.examName.trim(),
        subject: form.subject,
        examDate: formatDutyDate(form.examDate),
        hallNumber: form.hallNumber.trim(),
        buildingName: form.buildingName.trim(),
        floorNumber: form.floorNumber.trim(),
        reportingTime: formatDutyTime(form.reportingTime),
        examStartTime: formatDutyTime(form.examStartTime),
        examEndTime: formatDutyTime(form.examEndTime),
        assignedBy,
    }
    saveExamHallDutyList([record, ...rows])
    return record
}

export const removeExamHallDuty = (id) => {
    saveExamHallDutyList(getExamHallDutyList().filter((row) => row.id !== id))
}

export { emptyDutyForm, validateDutyForm, formatDutyDate, formatDutyTime }
export { SUBJECTS }
