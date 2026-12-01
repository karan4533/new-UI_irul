import { CLASSES, SECTIONS, SUBJECTS } from '../../AssignedClass/assignedClassData'
import { EXAM_NAMES } from '../EnterMarks/enterMarksData'
import { isLiveAcademics } from '../../../../services/api/academicsLiveRecords.js'
import { getExamResults, listExams, listMarksBatches } from '../../../../services/api/examsApiService.js'

const STORAGE_KEY = 'teacher-result-summary'

/** Pass rule used when the backend has no pass mark: 33% of the subject's max marks. */
export const PASS_PERCENT = 33

const formatPassPercentage = (passed, appeared) => {
    if (!appeared) return '0%'
    return `${((passed / appeared) * 100).toFixed(1)}%`
}

const round1 = (value) => Math.round(value * 10) / 10

/**
 * One summary row per exam and subject, from published marks.
 * Total = students with a marks entry (absent included); appeared = entries with marks.
 */
export const summarizeSubject = ({ exam, subject, section, maxMarks, entries }) => {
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
        totalStudents: entries.length,
        appearedStudents: appeared.length,
        passedStudents: passed,
        failedStudents: appeared.length - passed,
        highestMark: marks.length ? Math.max(...marks) : '—',
        lowestMark: marks.length ? Math.min(...marks) : '—',
        averageMark: marks.length ? round1(total / marks.length) : '—',
        passPercentage: formatPassPercentage(passed, appeared.length),
    }
}

/** Live: summaries for every exam with published marks (read-only; computed from the server). */
let liveSummaries = []

export async function loadResultSummariesFromApi() {
    const examsRes = await listExams()
    if (!examsRes.success) return { success: false, error: examsRes.error, data: [] }
    const exams = (examsRes.data || []).filter((row) => row.status === 'Published')
    const perExam = await Promise.all(exams.map(async (exam) => {
        const [resultsRes, batchesRes] = await Promise.all([getExamResults(exam.id), listMarksBatches(exam.id)])
        if (!resultsRes.success) return []
        const maxBySubject = new Map()
        const sectionBySubject = new Map()
        batchesRes.data.forEach((batch) => {
            maxBySubject.set(batch.subject, Math.max(maxBySubject.get(batch.subject) || 0, Number(batch.maxMarks) || 0))
            if (batch.section && !sectionBySubject.has(batch.subject)) sectionBySubject.set(batch.subject, batch.section)
        })
        const entriesBySubject = new Map()
        ;(resultsRes.data?.results || []).forEach((row) => {
            ;(row.subjects || []).forEach((entry) => {
                if (!entriesBySubject.has(entry.subject)) entriesBySubject.set(entry.subject, [])
                entriesBySubject.get(entry.subject).push(entry)
            })
        })
        return [...entriesBySubject.entries()].map(([subject, entries]) => summarizeSubject({
            exam: { id: exam.id, examName: exam.examName, className: exam.className, section: exam.section },
            subject,
            section: sectionBySubject.get(subject),
            maxMarks: maxBySubject.get(subject) || 100,
            entries,
        }))
    }))
    liveSummaries = perExam.flat()
    return { success: true, data: liveSummaries }
}

const DEFAULT_RESULT_SUMMARIES = []

export const saveResultSummaries = (records) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
}

export const getResultSummaries = () => {
    if (isLiveAcademics()) return liveSummaries
    try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored) return JSON.parse(stored)
    } catch {
        /* ignore */
    }
    saveResultSummaries(DEFAULT_RESULT_SUMMARIES)
    return DEFAULT_RESULT_SUMMARIES
}

export { CLASSES, SECTIONS, SUBJECTS, EXAM_NAMES }
