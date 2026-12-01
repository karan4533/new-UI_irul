import React, { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import ExportModal from '../../../../Common/CommonComponents/ExportModal'
import AcademicsLiveNotice from '../../Components/AcademicsLiveNotice'
import { isLiveAcademics } from '../../../../services/api/academicsLiveRecords.js'
import {
    getResultSummaries,
    loadResultSummariesFromApi,
    CLASSES,
    SECTIONS,
    SUBJECTS,
    EXAM_NAMES,
} from './resultSummaryData'

const EMPTY_FILTERS = { search: '', examName: '', subject: '', className: '', section: '' }

const uniqueSorted = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }))

const ResultSummary = () => {
    const location = useLocation()
    const live = isLiveAcademics()
    const [records, setRecords] = useState(() => (live ? [] : getResultSummaries()))
    const [loading, setLoading] = useState(live)
    const [error, setError] = useState('')
    const [filters, setFilters] = useState(EMPTY_FILTERS)
    const [exportModal, setExportModal] = useState(false)

    useEffect(() => {
        if (!live) {
            setRecords(getResultSummaries())
            return undefined
        }
        let cancelled = false
        setLoading(true)
        setError('')
        loadResultSummariesFromApi().then((res) => {
            if (cancelled) return
            setRecords(res.data || [])
            setError(res.success ? '' : (typeof res.error === 'string' ? res.error : 'Could not load result summaries.'))
            setLoading(false)
        })
        return () => {
            cancelled = true
        }
    }, [live, location.key])

    const options = useMemo(() => (live
        ? {
            exams: uniqueSorted(records.map((row) => row.examName)),
            subjects: uniqueSorted(records.map((row) => row.subject)),
            classes: uniqueSorted(records.map((row) => row.className)),
            sections: uniqueSorted(records.map((row) => row.section)),
        }
        : { exams: EXAM_NAMES, subjects: SUBJECTS, classes: CLASSES, sections: SECTIONS }), [live, records])

    const filtered = useMemo(() => {
        const query = filters.search.trim().toLowerCase()
        return records.filter((row) => {
            if (query && !`${row.examName} ${row.subject} ${row.classSection}`.toLowerCase().includes(query)) return false
            if (filters.examName && row.examName !== filters.examName) return false
            if (filters.subject && row.subject !== filters.subject) return false
            if (filters.className && row.className !== filters.className) return false
            if (filters.section && row.section !== filters.section) return false
            return true
        })
    }, [records, filters])

    const setFilter = (key) => (event) => setFilters((current) => ({ ...current, [key]: event.target.value }))

    return (
        <section>
            <AcademicsLiveNotice
                live={live}
                loading={loading}
                error={error}
                label='Result summaries'
                endpoint='GET /api/v1/exams/{id}/results'
            />
            <div className='bg-white rounded-2xl shadow-md p-4'>
                <div className='flex justify-between md:items-center sm:items-stretch md:flex-row sm:flex-col flex-col gap-y-4'>
                    <button
                        type='button'
                        onClick={() => setFilters(EMPTY_FILTERS)}
                        className='bg-[#515DEF] text-white uppercase text-sm px-6 py-1.5 border border-[#515DEF] rounded-lg hover:opacity-90 transition-all duration-200 cursor-pointer'
                    >
                        Clear Filters
                    </button>
                    <select className='text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full md:max-w-xs sm:max-w-full'>
                        <option value=''>From Beginning</option>
                    </select>
                </div>
                <div className='grid grid-cols-1 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:mt-8 mt-2'>
                    <div className='flex flex-col gap-y-2'>
                        <label htmlFor='search' className='text-base font-medium text-[#808080]'>Search</label>
                        <input
                            type='text'
                            id='search'
                            value={filters.search}
                            onChange={setFilter('search')}
                            placeholder='Exam name, subject...'
                            className='text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full'
                        />
                    </div>
                    <div className='flex flex-col gap-y-2'>
                        <label htmlFor='exam-filter' className='text-base font-medium text-[#808080]'>Exam Name</label>
                        <select id='exam-filter' value={filters.examName} onChange={setFilter('examName')} className='text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full'>
                            <option value=''>All</option>
                            {options.exams.map((name) => (
                                <option key={name} value={name}>{name}</option>
                            ))}
                        </select>
                    </div>
                    <div className='flex flex-col gap-y-2'>
                        <label htmlFor='subject-filter' className='text-base font-medium text-[#808080]'>Subject</label>
                        <select id='subject-filter' value={filters.subject} onChange={setFilter('subject')} className='text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full'>
                            <option value=''>All</option>
                            {options.subjects.map((subject) => (
                                <option key={subject} value={subject}>{subject}</option>
                            ))}
                        </select>
                    </div>
                    <div className='flex flex-col gap-y-2'>
                        <label htmlFor='class-filter' className='text-base font-medium text-[#808080]'>Class</label>
                        <select id='class-filter' value={filters.className} onChange={setFilter('className')} className='text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full'>
                            <option value=''>All</option>
                            {options.classes.map((item) => (
                                <option key={item} value={item}>{live ? item : `Class ${item}`}</option>
                            ))}
                        </select>
                    </div>
                    <div className='flex flex-col gap-y-2'>
                        <label htmlFor='section-filter' className='text-base font-medium text-[#808080]'>Section</label>
                        <select id='section-filter' value={filters.section} onChange={setFilter('section')} className='text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full'>
                            <option value=''>All</option>
                            {options.sections.map((item) => (
                                <option key={item} value={item}>{live ? item : `Section ${item}`}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            <div className='bg-white rounded-2xl shadow-md p-4 mt-8'>
                <div className='flex justify-between items-center sm:flex-row flex-col gap-y-2 mb-4'>
                    <h2 className='text-xl font-medium text-black'>Results List</h2>
                    <button
                        type='button'
                        onClick={() => setExportModal(true)}
                        className='bg-[#515DEF] text-white text-sm px-4 py-2 rounded-md hover:opacity-90 transition-all duration-200 cursor-pointer flex items-center gap-x-2'
                    >
                        <Download size={16} />
                        Export
                    </button>
                </div>
                <div className='flex gap-x-2 items-center my-2'>
                    <select className='px-2 py-1.5 bg-white text-[#515DEF] border border-[#515DEF] rounded-md'>
                        <option value='10'>10</option>
                        <option value='20'>20</option>
                        <option value='30'>30</option>
                    </select>
                    <span className='text-sm font-normal text-[#515DEF]'>Entries Per Page</span>
                </div>
                <div className='relative overflow-x-auto'>
                    <table className='w-full text-sm text-left rtl:text-right'>
                        <thead className='text-xs bg-[#EDEEF5] whitespace-nowrap rounded-lg'>
                            <tr className='rounded-lg'>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase rounded-s-lg'>Exam Name</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Subject</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Class & Section</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Total Students</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Appeared Students</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Passed Students</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Failed Students</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Highest Mark</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Lowest Mark</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase'>Average Mark</th>
                                <th className='px-2 py-3.5 text-[#0C1E5B] font-medium uppercase rounded-e-lg'>Pass Percentage</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((record) => (
                                <tr key={record.id} className='border-b text-[#667085] border-[#f2f4f7] hover:bg-[#f2f4f7] rounded-lg'>
                                    <td className='px-2 py-4 font-medium text-[#1E1E1E] rounded-s-lg'>{record.examName}</td>
                                    <td className='px-2 py-4'>{record.subject}</td>
                                    <td className='px-2 py-4'>{record.classSection}</td>
                                    <td className='px-2 py-4'>{record.totalStudents}</td>
                                    <td className='px-2 py-4'>{record.appearedStudents}</td>
                                    <td className='px-2 py-4 text-[#4CAF50] font-medium'>{record.passedStudents}</td>
                                    <td className='px-2 py-4 text-[#F44336] font-medium'>{record.failedStudents}</td>
                                    <td className='px-2 py-4 font-medium text-[#1E1E1E]'>{record.highestMark}</td>
                                    <td className='px-2 py-4'>{record.lowestMark}</td>
                                    <td className='px-2 py-4 font-medium text-[#1E1E1E]'>{record.averageMark}</td>
                                    <td className='px-2 py-4 rounded-e-lg'>
                                        <span className='px-2 py-1 rounded-lg text-xs font-semibold bg-[#4CAF5033] text-[#4CAF50]'>
                                            {record.passPercentage}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className='flex justify-between items-center px-4 mt-4'>
                <p className='text-sm font-medium text-[#515DEF]'>
                    Showing {filtered.length ? 1 : 0} to {filtered.length} of {filtered.length} entries
                </p>
                <div className='flex justify-center gap-x-2 flex-wrap'>
                    <button type='button' className='size-8 flex justify-center items-center p-2 bg-white text-[#515DEF] border border-[#E2E8F0] hover:bg-[#515DEF] hover:text-white rounded-full cursor-pointer'>
                        <ChevronLeft size={16} />
                    </button>
                    <button type='button' className='size-8 flex justify-center items-center p-2 bg-[#515DEF] text-white border border-[#515DEF] rounded-full cursor-pointer'>
                        1
                    </button>
                    <button type='button' className='size-8 flex justify-center items-center p-2 bg-white text-[#515DEF] border border-[#E2E8F0] hover:bg-[#515DEF] hover:text-white rounded-full cursor-pointer'>
                        <ChevronRight size={16} />
                    </button>
                </div>
            </div>

            <ExportModal exportModal={exportModal} setExportModal={setExportModal} />
        </section>
    )
}

export default ResultSummary
