import React, { useMemo, useState } from 'react'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import { Calendar, ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { toast } from 'react-toastify'
import ExportModal from '../../../Common/CommonComponents/ExportModal'
import { getExamHallDutyList, removeExamHallDuty, SUBJECTS } from './examHallDutyData'
import AssignDutyModal from './AssignDutyModal'
import { useLiveCatalogLists } from '../../../Common/RBAC/useLiveCatalogLists'
import { useAcademicsLiveCollection } from '../../../services/api/useAcademicsLiveCollection'
import AcademicsLiveNotice from '../Components/AcademicsLiveNotice'

const HEADERS = [
    'Duty ID', 'Teacher Name', 'Employee ID', 'Exam Name', 'Subject', 'Exam Date', 'Hall Number',
    'Building Name', 'Floor Number', 'Reporting Time', 'Exam Start Time', 'Exam End Time', 'Assigned By',
]

// Stored as "DD-MM-YYYY"; tolerate "YYYY-MM-DD".
const parseDutyDate = (value) => {
    const text = String(value || '')
    let match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text)
    if (match) return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]))
    match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

const ExamHallDuty = () => {
    const location = useLocation()
    const { subjects: subjectOptions } = useLiveCatalogLists({ subjects: SUBJECTS })
    const { live, loading, error, version: liveVersion } = useAcademicsLiveCollection('exam-hall-duty', location.key)
    const [localVersion, setLocalVersion] = useState(0)
    const [search, setSearch] = useState('')
    const [subject, setSubject] = useState('')
    const [fromDate, setFromDate] = useState(null)
    const [toDate, setToDate] = useState(null)
    const [pageSize, setPageSize] = useState(10)
    const [page, setPage] = useState(1)
    const [exportModal, setExportModal] = useState(false)
    const [assignOpen, setAssignOpen] = useState(false)

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const dutyRows = useMemo(() => getExamHallDutyList(), [liveVersion, localVersion])

    // Catalogue subjects plus any already on a duty, so a typed subject can still be filtered.
    const subjectFilterOptions = useMemo(
        () => [...new Set([...subjectOptions, ...dutyRows.map((row) => row.subject).filter(Boolean)])].sort(),
        [subjectOptions, dutyRows],
    )

    const filtered = useMemo(() => {
        const query = search.trim().toLowerCase()
        return dutyRows.filter((record) => {
            if (subject && record.subject !== subject) return false
            if (query) {
                const haystack = [record.dutyId, record.examName, record.hallNumber, record.teacherName, record.employeeId]
                    .join(' ').toLowerCase()
                if (!haystack.includes(query)) return false
            }
            if (fromDate || toDate) {
                const date = parseDutyDate(record.examDate)
                if (!date) return false
                if (fromDate && date < startOfDay(fromDate)) return false
                if (toDate && date > startOfDay(toDate)) return false
            }
            return true
        })
    }, [dutyRows, search, subject, fromDate, toDate])

    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
    const currentPage = Math.min(page, pageCount)
    const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
    const firstShown = filtered.length ? (currentPage - 1) * pageSize + 1 : 0

    const clearFilters = () => {
        setSearch('')
        setSubject('')
        setFromDate(null)
        setToDate(null)
        setPage(1)
    }

    const handleRemove = (record) => {
        if (!window.confirm(`Remove ${record.dutyId} (${record.teacherName})?`)) return
        try {
            removeExamHallDuty(record.id)
            setLocalVersion((current) => current + 1)
            toast.success('Exam hall duty removed.')
        } catch (err) {
            toast.error(err.message || 'Could not remove the duty.')
        }
    }

    return (
        <section>
            <AcademicsLiveNotice live={live} loading={loading} error={error} label='Exam hall duty' endpoint='GET /api/v1/academics/exam-hall-duty' />
            <div className='bg-white rounded-2xl shadow-md p-4'>
                <div className='flex justify-between md:items-center sm:items-stretch md:flex-row sm:flex-col flex-col gap-y-4'>
                    <button
                        type='button'
                        onClick={clearFilters}
                        className='bg-[#515DEF] text-white uppercase text-sm px-6 py-1.5 border border-[#515DEF] rounded-lg hover:opacity-90 transition-all duration-200 cursor-pointer'
                    >
                        Clear Filters
                    </button>
                </div>
                <div className='grid grid-cols-1 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:mt-8 mt-2'>
                    <div className='flex flex-col gap-y-2'>
                        <label htmlFor='search' className='text-base font-medium text-[#808080]'>Search</label>
                        <input
                            type='text'
                            id='search'
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                            placeholder='Duty ID, exam name, hall, teacher...'
                            className='text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full'
                        />
                    </div>
                    <div className='flex flex-col gap-y-2'>
                        <label htmlFor='subject-filter' className='text-base font-medium text-[#808080]'>Subject</label>
                        <select
                            id='subject-filter'
                            value={subject}
                            onChange={(e) => { setSubject(e.target.value); setPage(1) }}
                            className='text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full'
                        >
                            <option value=''>All</option>
                            {subjectFilterOptions.map((item) => (
                                <option key={item} value={item}>{item}</option>
                            ))}
                        </select>
                    </div>
                    <div className='flex flex-col gap-y-2'>
                        <label className='text-base font-medium text-[#808080]'>From</label>
                        <div className='relative w-full'>
                            <DatePicker
                                selected={fromDate}
                                onChange={(date) => { setFromDate(date); setPage(1) }}
                                isClearable
                                dateFormat='dd-MM-yyyy'
                                showMonthYearDropdown
                                scrollableMonthYearDropdown
                                className='w-full text-sm text-[#808080] border border-[#D9D9D9] rounded-md px-3 py-2 pr-10 focus:outline-none'
                            />
                            <Calendar size={16} className='absolute right-3 top-1/2 -translate-y-1/2 text-[#808080] pointer-events-none' />
                        </div>
                    </div>
                    <div className='flex flex-col gap-y-2'>
                        <label className='text-base font-medium text-[#808080]'>To</label>
                        <div className='relative'>
                            <DatePicker
                                selected={toDate}
                                onChange={(date) => { setToDate(date); setPage(1) }}
                                isClearable
                                dateFormat='dd-MM-yyyy'
                                showMonthYearDropdown
                                scrollableMonthYearDropdown
                                className='w-full text-sm text-[#808080] border border-[#D9D9D9] rounded-md px-3 py-2 pr-10 focus:outline-none'
                            />
                            <Calendar size={16} className='absolute right-3 top-1/2 -translate-y-1/2 text-[#808080] pointer-events-none' />
                        </div>
                    </div>
                </div>
            </div>

            <div className='bg-white rounded-2xl shadow-md p-4 mt-8'>
                <div className='flex justify-between items-center sm:flex-row flex-col gap-y-2 mb-4'>
                    <h2 className='text-xl font-medium text-black'>Exam Hall Duty List</h2>
                    <div className='flex items-center gap-x-2'>
                        <button
                            type='button'
                            onClick={() => setAssignOpen(true)}
                            className='bg-[#515DEF] text-white text-sm px-4 py-2 rounded-md hover:opacity-90 transition-all duration-200 cursor-pointer flex items-center gap-x-2'
                        >
                            <Plus size={16} />
                            Assign Duty
                        </button>
                        <button
                            type='button'
                            onClick={() => setExportModal(true)}
                            className='bg-white text-[#515DEF] border border-[#515DEF] text-sm px-4 py-2 rounded-md hover:opacity-90 transition-all duration-200 cursor-pointer flex items-center gap-x-2'
                        >
                            <Download size={16} />
                            Export
                        </button>
                    </div>
                </div>
                <div className='flex gap-x-2 items-center my-2'>
                    <select
                        value={pageSize}
                        onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}
                        className='px-2 py-1.5 bg-white text-[#515DEF] border border-[#515DEF] rounded-md'
                    >
                        {[10, 20, 30, 40, 50].map((size) => <option key={size} value={size}>{size}</option>)}
                    </select>
                    <span className='text-sm font-normal text-[#515DEF]'>Entries Per Page</span>
                </div>
                <div className='relative overflow-x-auto'>
                    <table className='w-full text-sm text-left rtl:text-right'>
                        <thead className='text-xs bg-[#EDEEF5] whitespace-nowrap rounded-lg'>
                            <tr className='rounded-lg'>
                                {HEADERS.map((header, index) => (
                                    <th key={header} className={`px-2 py-3.5 text-[#0C1E5B] font-medium uppercase${index === 0 ? ' rounded-s-lg' : ''}`}>{header}</th>
                                ))}
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase rounded-e-lg'>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.length === 0 ? (
                                <tr>
                                    <td colSpan={HEADERS.length + 1} className='px-2 py-8 text-center text-[#667085]'>
                                        {loading ? 'Loading exam hall duties…' : 'No exam hall duties match. Use Assign Duty to add one.'}
                                    </td>
                                </tr>
                            ) : visible.map((record) => (
                                <tr key={record.id} className='border-b text-[#667085] border-[#f2f4f7] hover:bg-[#f2f4f7] rounded-lg'>
                                    <td className='px-2 py-4 font-medium text-[#1E1E1E] rounded-s-lg'>{record.dutyId}</td>
                                    <td className='px-2 py-4 font-medium text-[#1E1E1E]'>{record.teacherName}</td>
                                    <td className='px-2 py-4'>{record.employeeId}</td>
                                    <td className='px-2 py-4'>{record.examName}</td>
                                    <td className='px-2 py-4'>{record.subject}</td>
                                    <td className='px-2 py-4'>{record.examDate}</td>
                                    <td className='px-2 py-4'>{record.hallNumber}</td>
                                    <td className='px-2 py-4'>{record.buildingName}</td>
                                    <td className='px-2 py-4'>{record.floorNumber}</td>
                                    <td className='px-2 py-4'>{record.reportingTime}</td>
                                    <td className='px-2 py-4'>{record.examStartTime}</td>
                                    <td className='px-2 py-4'>{record.examEndTime}</td>
                                    <td className='px-2 py-4'>{record.assignedBy}</td>
                                    <td className='px-2 py-4 rounded-e-lg'>
                                        <button
                                            type='button'
                                            onClick={() => handleRemove(record)}
                                            className='text-sm text-red-600 hover:underline cursor-pointer'
                                        >
                                            Remove
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className='flex justify-between items-center px-4 mt-4'>
                <p className='text-sm font-medium text-[#515DEF]'>
                    Showing {firstShown} to {firstShown ? firstShown + visible.length - 1 : 0} of {filtered.length} entries
                </p>
                <div className='flex justify-center gap-x-2 flex-wrap'>
                    <button
                        type='button'
                        aria-label='Previous page'
                        disabled={currentPage <= 1}
                        onClick={() => setPage(currentPage - 1)}
                        className='size-8 flex justify-center items-center p-2 bg-white text-[#515DEF] border border-[#E2E8F0] hover:bg-[#515DEF] hover:text-white rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <span className='size-8 flex justify-center items-center p-2 bg-[#515DEF] text-white border border-[#515DEF] rounded-full'>
                        {currentPage}
                    </span>
                    <button
                        type='button'
                        aria-label='Next page'
                        disabled={currentPage >= pageCount}
                        onClick={() => setPage(currentPage + 1)}
                        className='size-8 flex justify-center items-center p-2 bg-white text-[#515DEF] border border-[#E2E8F0] hover:bg-[#515DEF] hover:text-white rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>
            </div>

            <AssignDutyModal open={assignOpen} onClose={() => setAssignOpen(false)} onSaved={() => setLocalVersion((current) => current + 1)} />
            <ExportModal exportModal={exportModal} setExportModal={setExportModal} />
        </section>
    )
}

export default ExamHallDuty
