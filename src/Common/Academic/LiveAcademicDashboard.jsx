import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { ArrowRight, ClipboardCheck, Sparkles, Trophy } from 'lucide-react'
import {
    EnterpriseBarChart,
    EnterpriseBreakdownCard,
    EnterpriseDonutChart,
    EnterpriseKpiCard,
    EnterpriseTrendChart,
    FeedbackState,
} from '../ui'
import { useAuth } from '../../context/AuthContext'
import { getProfileLabel } from '../../Pages/Authentication/profileOptions'
import { fetchAcademicDashboard } from '../../services/api/academicDashboardApiService'
import {
    SOM_RATINGS_UPDATED_EVENT,
    getDefaultAcademicYear,
    getEligibleSomMonths,
    getSomRatings,
    getStarOfYear,
    hydrateSomRatingsFromApi,
} from '../StudentStarRatings/studentStarRatingsData'
import {
    attendanceCard,
    breakdownItems,
    classWinners,
    distributionSlices,
    hasAnyValue,
    initials,
    latestRatedMonth,
    lessonPlansCard,
    marksCard,
    pendingEvaluationRow,
    studentsCard,
} from './academicDashboardModel'

// Only routes that exist for each role; a card without a link is simply not clickable.
const ROLE_LINKS = {
    principal: {
        students: '/principal/user-management/student-database',
        marks: '/principal/mark-entry-approval',
        analytics: '/principal/student-evaluation/analytics',
        stars: '/principal/star-ratings/star-of-month',
    },
    coordinator: {
        students: '/coordinator/user-management/students-list',
        attendance: '/coordinator/attendance-history',
        lessons: '/coordinator/lesson-plan-approval',
        marks: '/coordinator/student-evaluation/mark-entry-approval',
        analytics: '/coordinator/student-evaluation/analytics',
        stars: '/coordinator/star-ratings/star-of-month',
    },
}

const Panel = ({ children, className = '' }) => (
    <div className={`rounded-[1.25rem] border border-slate-200/80 bg-white p-5 shadow-xs ${className}`}>
        {children}
    </div>
)

const PanelEmpty = ({ title, description }) => (
    <FeedbackState kind='empty' compact title={title} description={description} />
)

const useStarRatings = () => {
    const [ratings, setRatings] = useState(() => getSomRatings())
    useEffect(() => {
        let active = true
        const refresh = () => { if (active) setRatings(getSomRatings()) }
        window.addEventListener(SOM_RATINGS_UPDATED_EVENT, refresh)
        hydrateSomRatingsFromApi({ force: true }).then(refresh).catch(() => {})
        return () => {
            active = false
            window.removeEventListener(SOM_RATINGS_UPDATED_EVENT, refresh)
        }
    }, [])
    return ratings
}

const RecognitionPanel = ({ links }) => {
    const ratings = useStarRatings()
    const month = latestRatedMonth(ratings, getEligibleSomMonths())
    const winners = month ? classWinners(ratings, month) : []
    const soy = ratings.length ? getStarOfYear(getDefaultAcademicYear()) : null

    return (
        <Panel>
            <div className='flex items-center justify-between border-b border-slate-100 pb-3 mb-3'>
                <div className='flex items-center gap-2'>
                    <Trophy size={16} className='text-amber-500' />
                    <h3 className='text-sm font-semibold text-slate-900'>Student Star Ratings</h3>
                </div>
                {month ? (
                    <span className='rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200'>
                        {month}
                    </span>
                ) : null}
            </div>

            {!ratings.length ? (
                <PanelEmpty
                    title='No star ratings yet'
                    description='Star of the Month ratings entered by teachers and coordinators will appear here.'
                />
            ) : (
                <div className='space-y-3 text-xs'>
                    {soy ? (
                        <div className='rounded-xl border border-amber-100 bg-amber-50/50 p-3'>
                            <span className='text-[10px] font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1'>
                                <Sparkles size={11} /> Star of the Year frontrunner
                            </span>
                            <div className='mt-1.5 flex items-center gap-2'>
                                <div className='w-7 h-7 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0'>
                                    {initials(soy.studentName)}
                                </div>
                                <div className='min-w-0 flex-1'>
                                    <p className='font-bold text-slate-900 truncate'>{soy.studentName} · {soy.classSection}</p>
                                    <p className='text-[11px] text-slate-500'>
                                        Average {soy.averageRating} / 3 stars over {soy.monthsRated} month{soy.monthsRated === 1 ? '' : 's'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    ) : null}

                    {winners.length ? (
                        <div className='rounded-xl border border-slate-100 bg-slate-50/60 p-3 space-y-2'>
                            <p className='font-semibold text-[11px] uppercase tracking-wider text-slate-400'>
                                Top rated per class · {month}
                            </p>
                            <div className='grid grid-cols-2 gap-2 text-xs'>
                                {winners.map((winner) => (
                                    <div key={winner.ratingId} className='rounded-lg bg-white p-2 border border-slate-100'>
                                        <div className='flex items-center justify-between'>
                                            <span className='font-bold text-slate-800'>{winner.classSection}</span>
                                            <span className='text-[10px] text-amber-600 font-semibold'>
                                                {'★'.repeat(winner.rating) || '—'}
                                            </span>
                                        </div>
                                        <p className='text-slate-600 font-medium truncate text-[11px] mt-0.5'>{winner.studentName}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : null}

                    {links.stars ? (
                        <div className='pt-1 flex justify-end'>
                            <NavLink
                                to={links.stars}
                                className='inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100'
                            >
                                Open Recognition Workspace <ArrowRight size={12} />
                            </NavLink>
                        </div>
                    ) : null}
                </div>
            )}
        </Panel>
    )
}

const LiveAcademicDashboard = ({ role = 'coordinator' }) => {
    const navigate = useNavigate()
    const { name: authName } = useAuth()
    const links = ROLE_LINKS[role] || {}
    const roleLabel = getProfileLabel(role)

    const [state, setState] = useState({ status: 'loading', data: null, error: '' })

    const load = useCallback(async () => {
        setState((prev) => ({ ...prev, status: 'loading', error: '' }))
        const res = await fetchAcademicDashboard()
        if (!res.success) {
            setState({ status: 'error', data: null, error: res.error })
            return
        }
        setState({ status: 'ready', data: res.data, error: '' })
    }, [])

    useEffect(() => {
        load()
    }, [load])

    const { data } = state
    const cards = useMemo(() => {
        if (!data) return []
        return [
            { ...studentsCard(data.students), to: links.students },
            { ...attendanceCard(data.attendance?.day), to: links.attendance },
            { ...lessonPlansCard(data.lessonPlans), to: links.lessons },
            { ...marksCard(data.marks), to: links.analytics },
        ]
    }, [data, links.students, links.attendance, links.lessons, links.analytics])

    const trendTabs = useMemo(() => {
        if (!data) return null
        const attendance = data.attendance?.trend || { categories: [], values: [] }
        const assessment = data.marks?.assessmentTrend || { categories: [], values: [] }
        return {
            categories: attendance.categories,
            dataByTab: {
                'Attendance Trends': { current: attendance.values, previous: [] },
                'Assessment Performance': { current: assessment.values, previous: [] },
            },
            hasData: hasAnyValue(attendance.values) || hasAnyValue(assessment.values),
        }
    }, [data])

    const breakdown = useMemo(() => breakdownItems(data?.marks?.assessmentByClass), [data])
    const subjects = useMemo(
        () => (data?.marks?.subjectAverages || []).filter((row) => row.percent !== null && row.percent !== undefined),
        [data],
    )
    const slices = useMemo(() => distributionSlices(data?.marks?.distribution), [data])
    const pending = useMemo(
        () => (data?.marks?.pendingEvaluations || []).map(pendingEvaluationRow),
        [data],
    )

    return (
        <div className='space-y-6 pb-6 font-inter'>
            <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4'>
                <div>
                    <div className='flex items-center gap-2'>
                        <h1 className='text-2xl font-bold tracking-tight text-slate-900'>Academic Overview</h1>
                        <span className='rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 border border-blue-100'>
                            {roleLabel}
                        </span>
                    </div>
                    <p className='mt-1 text-xs text-slate-500'>
                        Welcome back{authName ? <>, <span className='font-semibold text-slate-700'>{authName}</span></> : ''}.
                        {' '}Live figures from students, attendance, lesson plans and published marks
                        {data?.scope === 'grade-band' ? ' in your grade band and teaching classes' : ''}.
                    </p>
                </div>
                {state.status === 'ready' ? (
                    <button
                        type='button'
                        onClick={load}
                        className='self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer'
                    >
                        Refresh
                    </button>
                ) : null}
            </div>

            {state.status === 'loading' ? (
                <FeedbackState kind='loading' title='Loading academic overview' description='Fetching live figures…' />
            ) : null}

            {state.status === 'error' ? (
                <FeedbackState
                    kind='error'
                    title='Academic overview unavailable'
                    description={state.error}
                    action={(
                        <button
                            type='button'
                            onClick={load}
                            className='rounded-lg bg-[#515DEF] px-4 py-2 text-sm font-semibold text-white cursor-pointer'
                        >
                            Try again
                        </button>
                    )}
                />
            ) : null}

            {state.status === 'ready' ? (
                <>
                    <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
                        {cards.map((card) => (
                            <EnterpriseKpiCard
                                key={card.title}
                                title={card.title}
                                value={card.value}
                                context={card.context}
                                to={card.to}
                            />
                        ))}
                    </div>

                    <div className='grid grid-cols-1 gap-6 lg:grid-cols-3'>
                        <div className='lg:col-span-2'>
                            {trendTabs?.hasData ? (
                                <EnterpriseTrendChart
                                    tabs={['Attendance Trends', 'Assessment Performance']}
                                    categories={trendTabs.categories}
                                    dataByTab={trendTabs.dataByTab}
                                    showPrevious={false}
                                    seriesLabel='Percent'
                                    unit='%'
                                    height={280}
                                />
                            ) : (
                                <Panel>
                                    <PanelEmpty
                                        title='No trend data yet'
                                        description='Attendance and published marks from the last seven months will chart here.'
                                    />
                                </Panel>
                            )}
                        </div>
                        <div className='lg:col-span-1'>
                            {breakdown.length ? (
                                <EnterpriseBreakdownCard title='Average Published Score by Class' items={breakdown} />
                            ) : (
                                <Panel className='h-full'>
                                    <h3 className='text-sm font-semibold text-slate-900 mb-3'>Average Published Score by Class</h3>
                                    <PanelEmpty
                                        title='No published marks'
                                        description='Marks appear here after the Coordinator, Principal and Director approve a batch.'
                                    />
                                </Panel>
                            )}
                        </div>
                    </div>

                    <div className='grid grid-cols-1 gap-6 lg:grid-cols-2'>
                        {subjects.length ? (
                            <EnterpriseBarChart
                                title='Subject Performance Average (%)'
                                categories={subjects.map((row) => row.subject)}
                                data={subjects.map((row) => row.percent)}
                                barColor='#93C5FD'
                                height={230}
                                unit='%'
                            />
                        ) : (
                            <Panel>
                                <h3 className='text-sm font-semibold text-slate-900 mb-3'>Subject Performance Average (%)</h3>
                                <PanelEmpty title='No subject averages yet' description='Published marks are needed to calculate subject averages.' />
                            </Panel>
                        )}

                        {slices.length ? (
                            <EnterpriseDonutChart
                                title='Student Performance Rating Distribution'
                                data={slices}
                                height={230}
                            />
                        ) : (
                            <Panel>
                                <h3 className='text-sm font-semibold text-slate-900 mb-3'>Student Performance Rating Distribution</h3>
                                <PanelEmpty title='No rated students yet' description='Students are rated once they have published marks.' />
                            </Panel>
                        )}
                    </div>

                    <div className='grid grid-cols-1 gap-6 lg:grid-cols-2'>
                        <Panel>
                            <div className='flex items-center justify-between border-b border-slate-100 pb-3 mb-3'>
                                <div className='flex items-center gap-2'>
                                    <ClipboardCheck size={16} className='text-blue-600' />
                                    <h3 className='text-sm font-semibold text-slate-900'>Pending Mark Evaluations</h3>
                                </div>
                                {links.marks ? (
                                    <NavLink to={links.marks} className='text-xs font-semibold text-blue-600 hover:underline'>
                                        Open approvals
                                    </NavLink>
                                ) : null}
                            </div>
                            {pending.length ? (
                                <div className='space-y-3'>
                                    {pending.map((row) => (
                                        <div key={row.key} className='flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-xs'>
                                            <div className='min-w-0'>
                                                <p className='font-semibold text-slate-800 truncate'>{row.title}</p>
                                                <p className='text-slate-400 mt-0.5'>{row.detail}</p>
                                            </div>
                                            {row.badge ? (
                                                <span className='rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700 shrink-0'>
                                                    {row.badge}
                                                </span>
                                            ) : null}
                                        </div>
                                    ))}
                                    {data.marks.batches.submitted > pending.length ? (
                                        <button
                                            type='button'
                                            onClick={() => links.marks && navigate(links.marks)}
                                            className='text-xs font-semibold text-blue-600 hover:underline cursor-pointer'
                                        >
                                            +{data.marks.batches.submitted - pending.length} more awaiting approval
                                        </button>
                                    ) : null}
                                </div>
                            ) : (
                                <PanelEmpty title='Nothing waiting' description='No mark batches are waiting for approval.' />
                            )}
                        </Panel>

                        <RecognitionPanel links={links} />
                    </div>
                </>
            ) : null}
        </div>
    )
}

export default LiveAcademicDashboard
