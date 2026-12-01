import React, { useEffect, useMemo, useState } from 'react'
import { useActiveStudent } from '../../../context/ActiveStudentContext'
import StarRatingDisplay from '../../../Common/StudentStarRatings/Components/StarRatingDisplay'
import {
    SOM_RATINGS_UPDATED_EVENT,
    getDefaultAcademicYear,
    getDefaultSomMonth,
    getSomMonthOptions,
    getSomRatingsForStudent,
    getSoyRatingForStudent,
    hydrateSomRatingsFromApi,
} from '../../../Common/StudentStarRatings/studentStarRatingsData'
import { formatGradeSection } from '../studentPortalConfig'

const selectClass =
    'text-sm font-normal text-[#808080] border border-[#D9D9D9] rounded-md px-2 py-2 w-full bg-white max-w-xs'

const InfoField = ({ label, value }) => (
    <div className='flex flex-col gap-y-1'>
        <span className='text-base font-medium text-[#808080]'>{label}</span>
        <span className='text-sm text-[#1E1E1E]'>{value || '—'}</span>
    </div>
)

const ViewRatings = () => {
    const { activeStudent } = useActiveStudent()
    const student = useMemo(() => ({
        id: String(activeStudent?.id ?? ''),
        name: activeStudent?.name || '',
        rollNumber: activeStudent?.rollNumber || activeStudent?.admissionNumber || '',
        className: activeStudent?.className || '',
        section: activeStudent?.section || '',
    }), [activeStudent])

    const monthOptions = useMemo(() => getSomMonthOptions(), [])
    const [selectedMonth, setSelectedMonth] = useState(() => getDefaultSomMonth())
    const [academicYear] = useState(() => getDefaultAcademicYear())
    const [revision, setRevision] = useState(0)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let cancelled = false
        const refresh = () => {
            if (!cancelled) setRevision((value) => value + 1)
        }
        hydrateSomRatingsFromApi({ force: true }).finally(() => {
            if (!cancelled) setLoading(false)
            refresh()
        })
        window.addEventListener(SOM_RATINGS_UPDATED_EVENT, refresh)
        return () => {
            cancelled = true
            window.removeEventListener(SOM_RATINGS_UPDATED_EVENT, refresh)
        }
    }, [student.id])

    const monthRating = useMemo(
        () => getSomRatingsForStudent(student).find((item) => item.month === selectedMonth) ?? null,
        // revision forces a re-read after hydrate / live updates
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [student, selectedMonth, revision],
    )

    const yearSummary = useMemo(
        () => getSoyRatingForStudent(student, academicYear),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [student, academicYear, revision],
    )

    return (
        <section className='space-y-6'>
            <div className='bg-white rounded-2xl shadow-md p-4'>
                <h2 className='text-xl font-semibold text-black mb-6'>Student Information</h2>
                <div className='flex flex-col sm:flex-row sm:items-center gap-4 mb-6'>
                    <div>
                        <h1 className='text-2xl font-semibold text-black'>{student.name}</h1>
                        <p className='text-sm text-[#667085] mt-1'>Roll No: {student.rollNumber || '—'}</p>
                    </div>
                </div>
                <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'>
                    <InfoField label='Student Name' value={student.name} />
                    <InfoField label='Class & Section' value={activeStudent?.className ? formatGradeSection(activeStudent) : ''} />
                    <InfoField label='Roll Number' value={student.rollNumber} />
                </div>
            </div>

            <div className='bg-white rounded-2xl shadow-md p-4'>
                <h2 className='text-xl font-semibold text-black mb-2'>Star of the Month</h2>
                <p className='text-sm text-[#667085] mb-6'>Your monthly star rating on a 1–3 scale.</p>

                <div className='flex flex-col sm:flex-row sm:items-center gap-4 mb-6'>
                    <span className='text-base font-medium text-[#808080]'>Month</span>
                    <select
                        aria-label='Month'
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        className={selectClass}
                    >
                        {monthOptions.map((month) => (
                            <option key={month} value={month}>{month}</option>
                        ))}
                    </select>
                </div>

                {loading && !monthRating && (
                    <p className='text-sm text-[#667085]'>Loading your star ratings…</p>
                )}
                {!loading && !monthRating && (
                    <p className='text-sm text-[#667085]'>No star rating has been published for {selectedMonth} yet.</p>
                )}
                {monthRating && (
                    <div className='border border-[#EDEEF5] rounded-xl p-6 max-w-2xl'>
                        <div className='grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6'>
                            <InfoField label='Month' value={monthRating.month} />
                            <InfoField label='Academic Year' value={monthRating.academicYear} />
                            <InfoField label='Rated By' value={monthRating.ratedByRole} />
                        </div>
                        <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-4 border-t border-[#f2f4f7]'>
                            <span className='text-base font-medium text-[#808080]'>Rating (1–3)</span>
                            <StarRatingDisplay rating={monthRating.rating} />
                        </div>
                        <div className='pt-4 border-t border-[#f2f4f7]'>
                            <InfoField label='Remarks' value={monthRating.description} />
                        </div>
                    </div>
                )}
            </div>

            <div className='bg-white rounded-2xl shadow-md p-4'>
                <h2 className='text-xl font-semibold text-black mb-2'>Annual Rating</h2>
                <p className='text-sm text-[#667085] mb-6'>Consolidated from your monthly ratings for {academicYear}.</p>
                {yearSummary ? (
                    <div className='grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-2xl'>
                        <InfoField label='Months Rated' value={`${yearSummary.monthsRated}`} />
                        <InfoField label='Average Rating' value={`${yearSummary.averageRating}`} />
                        <div className='flex flex-col gap-y-1'>
                            <span className='text-base font-medium text-[#808080]'>Annual Rating</span>
                            <StarRatingDisplay rating={yearSummary.annualRating} />
                        </div>
                    </div>
                ) : (
                    <p className='text-sm text-[#667085]'>No annual rating yet for {academicYear}.</p>
                )}
            </div>
        </section>
    )
}

export default ViewRatings
