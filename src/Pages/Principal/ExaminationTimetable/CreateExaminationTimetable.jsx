import React, { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import { Calendar } from 'lucide-react'
import { toast } from 'react-toastify'
import ExamTimelineEditor from './Components/ExamTimelineEditor'
import {
    EXAM_STATUSES,
    GRADES,
    ROUTE_BASE,
    SECTIONS,
    TEACHERS,
    addExamTimetable,
    createTimelineRow,
    defaultExamTimetableForm,
    generateExamId,
    getExamTimetableById,
    hydrateExamTimetablesFromApi,
} from './examinationTimetableData'
import { isLiveApiEnabled } from '../../../services/api/tokenStore'
import { createExam, submitExam, updateExam } from '../../../services/api/examsApiService'
import { useLiveCatalogLists } from '../../../Common/RBAC/useLiveCatalogLists'

const inputClass =
    'text-sm font-normal text-[#1E1E1E] border border-[#D9D9D9] rounded-md px-2 py-3 w-full'

const selectClass =
    'text-sm font-normal text-[#1E1E1E] border border-[#D9D9D9] rounded-md px-2 py-3 w-full bg-white'

// "YYYY-MM-DD" from the server, or the "DD-MM-YYYY" display string kept by the demo store.
const parseDateValue = (iso, display) => {
    if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date(`${iso}T00:00:00`)
    const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(display || '')
    return match ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1])) : null
}

const formFromRecord = (record) => ({
    examId: record.id,
    examName: record.examName || '',
    className: record.className || '',
    section: record.section || '',
    teacherName: record.teacherName || '',
    status: record.status === 'Draft' ? 'Draft' : 'Published',
    startDate: parseDateValue(record.startDateIso, record.startDate),
    endDate: parseDateValue(record.endDateIso, record.endDate),
    timelines: record.timelines?.length
        ? record.timelines.map((row) => ({ ...createTimelineRow(), ...row }))
        : [createTimelineRow()],
})

const CreateExaminationTimetable = () => {
    const { classes: catalogClasses, sections: catalogSections } = useLiveCatalogLists({ classes: GRADES, sections: SECTIONS })
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    // ?edit=<examId> opens this screen prefilled for an existing timetable.
    const editId = searchParams.get('edit') || ''
    const [form, setForm] = useState(() => ({
        ...defaultExamTimetableForm(),
        examId: generateExamId(),
    }))
    const [errors, setErrors] = useState([])
    // A draft can stay a draft or be submitted from here; anything else is resubmitted for approval on save.
    const [originalStatus, setOriginalStatus] = useState('')

    useEffect(() => {
        if (!editId) return undefined
        let cancelled = false
        ;(async () => {
            if (isLiveApiEnabled()) await hydrateExamTimetablesFromApi()
            if (cancelled) return
            const record = getExamTimetableById(editId)
            if (!record) {
                toast.error('That examination timetable could not be found.')
                navigate(ROUTE_BASE)
                return
            }
            setOriginalStatus(record.status)
            setForm(formFromRecord(record))
        })()
        return () => {
            cancelled = true
        }
    }, [editId, navigate])

    const updateField = (key, value) => {
        setForm((current) => ({ ...current, [key]: value }))
    }

    const validate = () => {
        const nextErrors = []
        if (!form.examName) nextErrors.push('Exam name is required.')
        if (!form.className) nextErrors.push('Class is required.')
        if (!form.section) nextErrors.push('Section is required.')
        if (!form.timelines.some((row) => row.day && row.subject && row.startTime && row.endTime)) {
            nextErrors.push('Add at least one complete timeline row.')
        }
        setErrors(nextErrors)
        return nextErrors.length === 0
    }

    const toIsoDate = (value) => {
        if (!value) return null
        if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
        const date = value instanceof Date ? value : new Date(value)
        if (Number.isNaN(date.getTime())) return null
        const yyyy = date.getFullYear()
        const mm = String(date.getMonth() + 1).padStart(2, '0')
        const dd = String(date.getDate()).padStart(2, '0')
        return `${yyyy}-${mm}-${dd}`
    }

    const handleSubmit = async () => {
        if (!validate()) return
        const successMessage = form.status === 'Published'
            ? 'Examination timetable submitted for Director approval.'
            : 'Examination timetable saved as draft.'
        try {
            if (editId) {
                const editPayload = {
                    examName: form.examName,
                    className: form.className,
                    section: form.section,
                    teacherName: form.teacherName,
                    startDateIso: toIsoDate(form.startDate) || toIsoDate(new Date()),
                    endDateIso: toIsoDate(form.endDate) || toIsoDate(form.startDate) || toIsoDate(new Date()),
                    examType: 'MIDTERM',
                    timelines: form.timelines,
                }
                if (isLiveApiEnabled()) {
                    const updated = await updateExam(editId, editPayload)
                    if (!updated.success) {
                        toast.error(updated.error || 'Failed to update the examination timetable.')
                        return
                    }
                    const wasDraft = originalStatus === 'Draft'
                    if (wasDraft && form.status === 'Published') {
                        const submitted = await submitExam(editId)
                        if (!submitted.success) {
                            await hydrateExamTimetablesFromApi()
                            toast.error(`Draft saved, but submitting for Director approval failed: ${submitted.error || 'unknown error'}`)
                            navigate(ROUTE_BASE)
                            return
                        }
                    }
                    await hydrateExamTimetablesFromApi()
                    if (wasDraft && form.status !== 'Published') toast.success('Draft updated.')
                    else if (wasDraft) toast.success('Examination timetable submitted for Director approval.')
                    else toast.success('Examination timetable updated and resubmitted for Director approval.')
                    navigate(ROUTE_BASE)
                    return
                }
                addExamTimetable({ ...form, id: editId, examId: editId, approvalId: null, status: form.status || 'Published' })
                toast.success('Examination timetable updated.')
                navigate(ROUTE_BASE)
                return
            }
            if (isLiveApiEnabled()) {
                // Live: the backend is the source of truth. Create (draft or submitted), then reload the list.
                const created = await createExam({
                    examName: form.examName,
                    className: form.className,
                    section: form.section,
                    teacherName: form.teacherName,
                    startDateIso: toIsoDate(form.startDate) || toIsoDate(new Date()),
                    endDateIso: toIsoDate(form.endDate) || toIsoDate(form.startDate) || toIsoDate(new Date()),
                    examType: 'MIDTERM',
                    timelines: form.timelines,
                })
                if (!created.success) {
                    toast.error(created.error || 'Failed to save the examination timetable.')
                    return
                }
                if (form.status === 'Published') {
                    const submitted = await submitExam(created.data?.id)
                    if (!submitted.success) {
                        // The exam already exists as a draft on the server; do not create it again.
                        toast.error(
                            `Saved as draft, but submitting for Director approval failed: ${submitted.error || 'unknown error'}`,
                        )
                        await hydrateExamTimetablesFromApi()
                        navigate(ROUTE_BASE)
                        return
                    }
                }
                const synced = await hydrateExamTimetablesFromApi()
                if (!synced.success) {
                    toast.warn('Saved, but the exam list could not be refreshed. Reload to see it.')
                }
                toast.success(successMessage)
                navigate(ROUTE_BASE)
                return
            }

            addExamTimetable({
                ...form,
                id: form.examId,
                examId: form.examId,
                approvalId: null,
                status: form.status || 'Published',
            })
            toast.success(successMessage)
            navigate(ROUTE_BASE)
        } catch (err) {
            toast.error('Failed to create examination timetable: ' + err.message)
        }
    }

    return (
        <section>
            <div className='bg-white rounded-2xl shadow-md p-4 space-y-8'>
                <div>
                    <h2 className='text-xl font-semibold text-black'>{editId ? 'Edit' : 'Create'} Examination Timetable</h2>
                    <p className='text-sm text-[#667085] mt-1'>
                        Enter exam details once, then add multiple exam timelines using Add More.
                    </p>
                </div>

                {errors.length > 0 && (
                    <div className='rounded-lg border border-red-200 bg-red-50 p-4'>
                        <ul className='list-disc pl-5 text-sm text-red-600 space-y-1'>
                            {errors.map((error) => (
                                <li key={error}>{error}</li>
                            ))}
                        </ul>
                    </div>
                )}

                <div>
                    <h3 className='text-lg font-semibold text-black mb-4'>Examination Information</h3>
                    <div className='grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6'>
                        <div className='flex flex-col gap-y-2'>
                            <label htmlFor='exam-id' className='text-base font-medium text-[#1E1E1E]'>Exam ID:</label>
                            <input type='text' id='exam-id' value={form.examId} readOnly className={inputClass} />
                        </div>
                        <div className='flex flex-col gap-y-2'>
                            <label htmlFor='exam-name' className='text-base font-medium text-[#1E1E1E]'>Exam Name:</label>
                            <input
                                type='text'
                                id='exam-name'
                                value={form.examName}
                                onChange={(e) => updateField('examName', e.target.value)}
                                placeholder='Mid Term Examination'
                                className={inputClass}
                            />
                        </div>
                        <div className='flex flex-col gap-y-2'>
                            <label htmlFor='class' className='text-base font-medium text-[#1E1E1E]'>Class:</label>
                            <select id='class' value={form.className} onChange={(e) => updateField('className', e.target.value)} className={selectClass}>
                                <option value=''>Select class</option>
                                {catalogClasses.map((grade) => (
                                    <option key={grade} value={grade}>{grade}</option>
                                ))}
                            </select>
                        </div>
                        <div className='flex flex-col gap-y-2'>
                            <label htmlFor='section' className='text-base font-medium text-[#1E1E1E]'>Section:</label>
                            <select id='section' value={form.section} onChange={(e) => updateField('section', e.target.value)} className={selectClass}>
                                <option value=''>Select section</option>
                                {catalogSections.map((section) => (
                                    <option key={section} value={section}>{section}</option>
                                ))}
                            </select>
                        </div>
                        <div className='flex flex-col gap-y-2'>
                            <label htmlFor='teacher-name' className='text-base font-medium text-[#1E1E1E]'>Teacher Name:</label>
                            <select id='teacher-name' value={form.teacherName} onChange={(e) => updateField('teacherName', e.target.value)} className={selectClass}>
                                <option value=''>Select teacher</option>
                                {TEACHERS.map((teacher) => (
                                    <option key={teacher} value={teacher}>{teacher}</option>
                                ))}
                            </select>
                        </div>
                        <div className='flex flex-col gap-y-2'>
                            <label htmlFor='status' className='text-base font-medium text-[#1E1E1E]'>Status:</label>
                            <select id='status' value={form.status} disabled={Boolean(editId) && originalStatus !== 'Draft'} onChange={(e) => updateField('status', e.target.value)} className={selectClass}>
                                {EXAM_STATUSES.map((status) => (
                                    <option key={status} value={status}>{status}</option>
                                ))}
                            </select>
                        </div>
                        <div className='flex flex-col gap-y-2'>
                            <label className='text-base font-medium text-[#1E1E1E]'>Start Date:</label>
                            <div className='relative w-full'>
                                <DatePicker
                                    selected={form.startDate}
                                    onChange={(date) => updateField('startDate', date)}
                                    isClearable
                                    showMonthYearDropdown
                                    scrollableMonthYearDropdown
                                    dateFormat='dd/MM/yyyy'
                                    className='w-full text-sm text-[#1E1E1E] border border-[#D9D9D9] rounded-md px-3 py-3 pr-10 focus:outline-none'
                                />
                                <Calendar size={16} className='absolute right-3 top-1/2 -translate-y-1/2 text-[#808080] pointer-events-none' />
                            </div>
                        </div>
                        <div className='flex flex-col gap-y-2'>
                            <label className='text-base font-medium text-[#1E1E1E]'>End Date:</label>
                            <div className='relative w-full'>
                                <DatePicker
                                    selected={form.endDate}
                                    onChange={(date) => updateField('endDate', date)}
                                    isClearable
                                    showMonthYearDropdown
                                    scrollableMonthYearDropdown
                                    dateFormat='dd/MM/yyyy'
                                    className='w-full text-sm text-[#1E1E1E] border border-[#D9D9D9] rounded-md px-3 py-3 pr-10 focus:outline-none'
                                />
                                <Calendar size={16} className='absolute right-3 top-1/2 -translate-y-1/2 text-[#808080] pointer-events-none' />
                            </div>
                        </div>
                    </div>
                </div>

                <ExamTimelineEditor
                    timelines={form.timelines}
                    onChange={(timelines) => updateField('timelines', timelines)}
                />
            </div>

            <div className='flex sm:justify-end justify-center gap-x-4 mt-6'>
                <button
                    type='button'
                    onClick={() => navigate(ROUTE_BASE)}
                    className='bg-white text-[#515DEF] text-sm text-center px-12 py-2 rounded-md border border-[#515DEF] hover:bg-[#515DEF] hover:text-white hover:border-[#515DEF] transition-all duration-200 cursor-pointer md:w-auto w-full'
                >
                    Discard Changes
                </button>
                <button
                    type='button'
                    onClick={handleSubmit}
                    className='bg-[#515DEF] text-white text-sm text-center px-12 py-2 rounded-md border border-[#515DEF] hover:opacity-90 transition-all duration-200 cursor-pointer md:w-auto w-full'
                >
                    Save Timetable
                </button>
            </div>
        </section>
    )
}

export default CreateExaminationTimetable
