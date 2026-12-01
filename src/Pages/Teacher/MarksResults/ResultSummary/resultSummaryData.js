import { CLASSES, SECTIONS, SUBJECTS } from '../../AssignedClass/assignedClassData'
import { EXAM_NAMES } from '../EnterMarks/enterMarksData'
import { isLiveAcademics } from '../../../../services/api/academicsLiveRecords.js'
import { getExamResults, listExams, listMarksBatches } from '../../../../services/api/examsApiService.js'
import { PASS_PERCENT, rosterKey, summarizeSubject } from '../../../Coordinator/MarksResults/ResultSummary/resultSummaryCalc.js'
import { listStudents } from '../../../../services/api/studentApiService.js'

const STORAGE_KEY = 'teacher-result-summary'

/** Live: summaries for every exam with published marks (read-only; computed from the server). */
let liveSummaries = []

export async function loadResultSummariesFromApi() {
    const examsRes = await listExams()
    if (!examsRes.success) return { success: false, error: examsRes.error, data: [] }
    const exams = (examsRes.data || []).filter((row) => row.status === 'Published')
    // Roster sizes per class and section (best effort: without them the total falls back to marks entries).
    const rosterRes = await listStudents().catch(() => null)
    const rosterCounts = new Map()
    if (rosterRes?.success && Array.isArray(rosterRes.data)) {
        rosterRes.data.forEach((student) => {
            const key = rosterKey(student.className, student.section)
            rosterCounts.set(key, (rosterCounts.get(key) || 0) + 1)
        })
    }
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
            rosterCount: rosterCounts.get(rosterKey(exam.className, sectionBySubject.get(subject) || exam.section)),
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

export { PASS_PERCENT, summarizeSubject }
export { CLASSES, SECTIONS, SUBJECTS, EXAM_NAMES }
