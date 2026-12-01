import React, { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { useLiveCatalogLists } from '../../../Common/RBAC/useLiveCatalogLists'
import {
    SUBJECTS,
    addExamHallDuty,
    emptyDutyForm,
    loadHallDutyTeachers,
    validateDutyForm,
} from './examHallDutyData'

const fieldClass = 'text-sm font-normal text-[#1E1E1E] border border-[#D9D9D9] rounded-md px-2 py-2 w-full bg-white'
const labelClass = 'text-sm font-medium text-[#808080]'

const Field = ({ id, label, children }) => (
    <div className='flex flex-col gap-y-1'>
        <label htmlFor={id} className={labelClass}>{label}</label>
        {children}
    </div>
)

/** Coordinator form to assign an exam hall duty to a teacher. Live: saved to the academics API. */
const AssignDutyModal = ({ open, onClose, onSaved }) => {
    const { subjects: subjectOptions } = useLiveCatalogLists({ subjects: SUBJECTS })
    const [form, setForm] = useState(emptyDutyForm)
    const [teachers, setTeachers] = useState([])
    const [teachersError, setTeachersError] = useState('')
    const [errors, setErrors] = useState([])

    useEffect(() => {
        if (!open) return undefined
        let cancelled = false
        setForm(emptyDutyForm())
        setErrors([])
        setTeachersError('')
        loadHallDutyTeachers()
            .then((rows) => { if (!cancelled) setTeachers(rows) })
            .catch((err) => { if (!cancelled) setTeachersError(err.message || 'Could not load teachers.') })
        return () => { cancelled = true }
    }, [open])

    if (!open) return null

    const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))

    const handleSave = () => {
        const nextErrors = validateDutyForm(form)
        setErrors(nextErrors)
        if (nextErrors.length) return
        const teacher = teachers.find((row) => row.key === form.teacherKey)
        if (!teacher) {
            setErrors(['Choose a teacher from the list.'])
            return
        }
        try {
            addExamHallDuty(form, teacher)
        } catch (err) {
            toast.error(err.message || 'Could not assign the duty.')
            return
        }
        toast.success(`Exam hall duty assigned to ${teacher.name}.`)
        onSaved?.()
        onClose()
    }

    return (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4' role='dialog' aria-modal='true' aria-label='Assign exam hall duty'>
            <div className='bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-4'>
                <h3 className='text-lg font-semibold text-black'>Assign Exam Hall Duty</h3>
                {teachersError ? (
                    <p className='text-sm text-red-600' role='alert'>{teachersError}</p>
                ) : null}
                {errors.length > 0 ? (
                    <ul className='text-sm text-red-600 list-disc pl-5' role='alert'>
                        {errors.map((message) => <li key={message}>{message}</li>)}
                    </ul>
                ) : null}
                <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                    <Field id='duty-teacher' label='Teacher'>
                        <select id='duty-teacher' value={form.teacherKey} onChange={(e) => update('teacherKey', e.target.value)} className={fieldClass}>
                            <option value=''>Select teacher</option>
                            {teachers.map((teacher) => (
                                <option key={teacher.key} value={teacher.key}>{teacher.name}</option>
                            ))}
                        </select>
                    </Field>
                    <Field id='duty-exam' label='Exam Name'>
                        <input id='duty-exam' type='text' value={form.examName} onChange={(e) => update('examName', e.target.value)} className={fieldClass} />
                    </Field>
                    <Field id='duty-subject' label='Subject'>
                        {subjectOptions.length > 0 ? (
                            <select id='duty-subject' value={form.subject} onChange={(e) => update('subject', e.target.value)} className={fieldClass}>
                                <option value=''>Select subject</option>
                                {subjectOptions.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                            </select>
                        ) : (
                            // No subjects in the school catalogue yet: let the coordinator type it.
                            <input id='duty-subject' type='text' value={form.subject} onChange={(e) => update('subject', e.target.value)} placeholder='e.g. Mathematics' className={fieldClass} />
                        )}
                    </Field>
                    <Field id='duty-date' label='Exam Date'>
                        <input id='duty-date' type='date' value={form.examDate} onChange={(e) => update('examDate', e.target.value)} className={fieldClass} />
                    </Field>
                    <Field id='duty-hall' label='Hall Number'>
                        <input id='duty-hall' type='text' value={form.hallNumber} onChange={(e) => update('hallNumber', e.target.value)} className={fieldClass} />
                    </Field>
                    <Field id='duty-building' label='Building Name'>
                        <input id='duty-building' type='text' value={form.buildingName} onChange={(e) => update('buildingName', e.target.value)} className={fieldClass} />
                    </Field>
                    <Field id='duty-floor' label='Floor Number'>
                        <input id='duty-floor' type='text' value={form.floorNumber} onChange={(e) => update('floorNumber', e.target.value)} className={fieldClass} />
                    </Field>
                    <Field id='duty-reporting' label='Reporting Time'>
                        <input id='duty-reporting' type='time' value={form.reportingTime} onChange={(e) => update('reportingTime', e.target.value)} className={fieldClass} />
                    </Field>
                    <Field id='duty-start' label='Exam Start Time'>
                        <input id='duty-start' type='time' value={form.examStartTime} onChange={(e) => update('examStartTime', e.target.value)} className={fieldClass} />
                    </Field>
                    <Field id='duty-end' label='Exam End Time'>
                        <input id='duty-end' type='time' value={form.examEndTime} onChange={(e) => update('examEndTime', e.target.value)} className={fieldClass} />
                    </Field>
                </div>
                <div className='flex justify-end gap-x-3 pt-2'>
                    <button type='button' onClick={onClose} className='px-4 py-2 text-sm rounded-md border border-[#D9D9D9] text-[#667085] cursor-pointer'>
                        Cancel
                    </button>
                    <button type='button' onClick={handleSave} className='px-4 py-2 text-sm rounded-md bg-[#515DEF] text-white hover:opacity-90 cursor-pointer'>
                        Assign Duty
                    </button>
                </div>
            </div>
        </div>
    )
}

export default AssignDutyModal
