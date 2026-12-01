import React, { useEffect, useState, useMemo } from 'react'
import {
    CalendarOff,
    Clock,
    Search,
    RefreshCw,
    ShieldCheck,
    CheckCircle2,
    AlertTriangle,
    Trash2,
    Calendar,
    Archive,
    Lock
} from 'lucide-react'
import { DataTable, StatusBadge } from '../../Common/ui'
import { cctvService } from '../../services/modules/cctvService'
import { useAuth } from '../../context/AuthContext'
import { actorLabel } from '../../Common/liveDefaults'

const POLICIES = [
    'Standard 45-Day Routine Buffer Cycle',
    '90-Day Extended Retention',
    'Incident Hold Release',
    'Manual Storage Recovery',
]

const EMPTY_FORM = {
    purgeDate: new Date().toISOString().split('T')[0],
    retentionPolicy: POLICIES[0],
    purgedTimeRange: '',
    totalCamerasPurged: '',
    storageFreedTB: '',
    markedFootageExempted: '0',
    purgedBy: '',
}

const CctvRetentionLogs = () => {
    const auth = useAuth()
    const me = actorLabel(auth, 'Camera Room')
    const [purgeLogs, setPurgeLogs] = useState([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [searchQuery, setSearchQuery] = useState('')
    const [feedbackMessage, setFeedbackMessage] = useState('')
    const [showForm, setShowForm] = useState(false)
    const [form, setForm] = useState(EMPTY_FORM)
    const [certifying, setCertifying] = useState(null)
    const [reviewerName, setReviewerName] = useState('')
    const [saving, setSaving] = useState(false)

    const notify = (message) => {
        setFeedbackMessage(message)
        setTimeout(() => setFeedbackMessage(''), 4000)
    }

    const loadData = async () => {
        setLoading(true)
        setLoadError('')
        const res = await cctvService.getRetentionLogs()
        if (res.success && Array.isArray(res.data)) {
            setPurgeLogs(res.data)
        } else {
            setPurgeLogs([])
            setLoadError(typeof res.error === 'string' ? res.error : 'Could not load retention logs.')
        }
        setLoading(false)
    }

    useEffect(() => {
        loadData()
    }, [])

    const handleCreate = async (event) => {
        event.preventDefault()
        setSaving(true)
        const res = await cctvService.createRetentionLog({
            ...form,
            storageFreedTB: form.storageFreedTB ? `${String(form.storageFreedTB).replace(/\s*TB$/i, '')} TB` : '',
            purgedBy: form.purgedBy.trim() || me,
        })
        setSaving(false)
        if (!res.success) {
            notify(typeof res.error === 'string' ? res.error : 'Please complete the purge date, policy and purged range.')
            return
        }
        setPurgeLogs((prev) => [res.data, ...prev])
        setForm(EMPTY_FORM)
        setShowForm(false)
        notify(`Purge cycle ${res.data.id} logged for executive review.`)
    }

    const handleCertifyPurge = async (event) => {
        event.preventDefault()
        if (!reviewerName.trim()) return
        const res = await cctvService.certifyRetentionLog(certifying.id, { auditedBy: reviewerName.trim() })
        if (!res.success) {
            notify(typeof res.error === 'string' ? res.error : 'Could not certify this purge cycle.')
            return
        }
        setPurgeLogs((prev) => prev.map((p) => (p.id === certifying.id ? { ...p, ...res.data } : p)))
        notify(`Purge cycle ${certifying.id} certified against the marked evidence exemption checklist.`)
        setCertifying(null)
        setReviewerName('')
    }

    const filtered = useMemo(() => {
        const q = searchQuery.toLowerCase().trim()
        return purgeLogs.filter((p) => {
            return (
                !q ||
                String(p.id || '').toLowerCase().includes(q) ||
                String(p.purgedTimeRange || '').toLowerCase().includes(q) ||
                String(p.auditedBy || '').toLowerCase().includes(q)
            )
        })
    }, [purgeLogs, searchQuery])

    const columns = [
        {
            key: 'id',
            label: 'Purge Cycle Ref',
            required: true,
            render: (row) => (
                <div>
                    <span className='font-mono font-bold text-xs text-slate-900'>{row.id}</span>
                    <div className='text-[10px] text-slate-400 font-mono mt-0.5'>{row.purgeDate}</div>
                </div>
            ),
        },
        {
            key: 'retentionPolicy',
            label: 'Retention Rule & Range',
            required: true,
            render: (row) => (
                <div>
                    <div className='font-bold text-slate-900 text-xs'>{row.retentionPolicy}</div>
                    <div className='text-[11px] text-slate-500 font-mono mt-0.5'>{row.purgedTimeRange}</div>
                </div>
            ),
        },
        {
            key: 'storageFreedTB',
            label: 'Storage Recycled & Cameras',
            required: true,
            render: (row) => (
                <div className='text-xs font-mono'>
                    <span className='font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded'>
                        {row.storageFreedTB}
                    </span>
                    <div className='text-[10px] text-slate-400 mt-0.5'>{row.totalCamerasPurged} Cameras Cleaned</div>
                </div>
            ),
        },
        {
            key: 'markedFootageExempted',
            label: 'Vault Evidentiary Exemptions',
            required: true,
            render: (row) => (
                <div className='flex items-center gap-1.5 font-mono text-xs text-rose-700 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-100 w-fit'>
                    <Lock className='w-3 h-3 text-rose-600' />
                    {row.markedFootageExempted} Marked Clips Shielded
                </div>
            ),
        },
        {
            key: 'auditedBy',
            label: 'Executive Monthly Review',
            required: true,
            render: (row) => (
                <div className='text-xs'>
                    <div className='font-semibold text-slate-800'>{row.auditedBy || 'Awaiting executive review'}</div>
                    <div className='mt-0.5'>
                        <StatusBadge status={row.status} />
                    </div>
                </div>
            ),
        },
        {
            key: 'actions',
            label: 'Review',
            required: true,
            render: (row) =>
                row.status === 'Audit Certified' ? (
                    <span className='text-[11px] font-semibold text-emerald-700'>Certified</span>
                ) : (
                    <button
                        type='button'
                        onClick={() => setCertifying(row)}
                        className='text-xs px-2.5 py-1.5 rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100 font-semibold transition-colors'
                    >
                        Record certification
                    </button>
                ),
        },
    ]

    return (
        <section className='space-y-6 p-1'>
            {/* Header */}
            <div className='rounded-2xl bg-white p-5 border border-slate-200 shadow-xs'>
                <div className='flex flex-col md:flex-row md:items-center justify-between gap-4'>
                    <div>
                        <div className='flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700'>
                            <CalendarOff className='w-4 h-4' />
                            Automated Storage Lifecycle &amp; Governance
                        </div>
                        <h1 className='text-2xl font-bold text-slate-900 mt-1'>
                            Retention Policies &amp; Cyclic Purge Audit
                        </h1>
                        <p className='text-xs text-slate-500 mt-1 max-w-2xl'>
                            Routine 45-day rolling FIFO storage purge enforcement. Marked incident footage in the vault is cryptographically exempted from automated deletion until case closure.
                        </p>
                    </div>
                    <div className='flex items-center gap-2'>
                        <button
                            type='button'
                            onClick={loadData}
                            className='inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50'
                        >
                            <RefreshCw className='w-3.5 h-3.5' />
                            Refresh
                        </button>
                        <button
                            type='button'
                            onClick={() => setShowForm(true)}
                            className='inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700'
                        >
                            Log purge cycle
                        </button>
                    </div>
                </div>

                {loadError && (
                    <div className='mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800'>{loadError}</div>
                )}

                {feedbackMessage && (
                    <div className='mt-4 p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-800 flex items-center gap-2'>
                        <CheckCircle2 className='w-4 h-4 text-teal-600' />
                        {feedbackMessage}
                    </div>
                )}
            </div>

            {/* Filter Bar */}
            <div className='bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex items-center justify-between gap-4'>
                <span className='text-xs font-semibold text-slate-600'>Purge cycles: {filtered.length} ({filtered.filter((p) => p.status === 'Audit Certified').length} certified)</span>
                <div className='relative w-full md:w-72'>
                    <Search className='w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2' />
                    <input
                        type='text'
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder='Search purge cycle ref or auditor...'
                        className='w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-teal-500'
                    />
                </div>
            </div>

            {/* Table */}
            <div className='bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden'>
                <div className='p-4 border-b border-slate-100 flex items-center justify-between'>
                    <h2 className='text-sm font-bold text-slate-900'>
                        Automated Purge Audit Logs ({filtered.length})
                    </h2>
                </div>
                <div className='p-2'>
                    <DataTable
                        columns={columns}
                        data={filtered}
                        emptyMessage={loading ? 'Loading purge audit logs...' : 'No purge audit records found.'}
                    />
                </div>
            </div>

            {showForm && (
                <div className='fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4'>
                    <form onSubmit={handleCreate} className='w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4'>
                        <h2 className='text-base font-bold text-slate-900'>Log purge cycle</h2>
                        <div className='grid grid-cols-1 md:grid-cols-2 gap-3 text-xs'>
                            <label className='flex flex-col gap-1 font-semibold text-slate-600'>
                                Purge date *
                                <input type='date' required value={form.purgeDate} onChange={(e) => setForm({ ...form, purgeDate: e.target.value })} className='rounded-xl border border-slate-200 px-3 py-2 font-normal' />
                            </label>
                            <label className='flex flex-col gap-1 font-semibold text-slate-600'>
                                Retention policy *
                                <select value={form.retentionPolicy} onChange={(e) => setForm({ ...form, retentionPolicy: e.target.value })} className='rounded-xl border border-slate-200 bg-white px-3 py-2 font-normal'>
                                    {POLICIES.map((p) => (
                                        <option key={p} value={p}>{p}</option>
                                    ))}
                                </select>
                            </label>
                            <label className='flex flex-col gap-1 font-semibold text-slate-600 md:col-span-2'>
                                Footage range purged *
                                <input type='text' required value={form.purgedTimeRange} onChange={(e) => setForm({ ...form, purgedTimeRange: e.target.value })} placeholder='e.g. 2026-10-01 to 2026-10-15' className='rounded-xl border border-slate-200 px-3 py-2 font-normal' />
                            </label>
                            <label className='flex flex-col gap-1 font-semibold text-slate-600'>
                                Cameras cleaned
                                <input type='number' min='0' value={form.totalCamerasPurged} onChange={(e) => setForm({ ...form, totalCamerasPurged: e.target.value })} className='rounded-xl border border-slate-200 px-3 py-2 font-normal' />
                            </label>
                            <label className='flex flex-col gap-1 font-semibold text-slate-600'>
                                Storage recycled (TB)
                                <input type='number' min='0' step='0.1' value={form.storageFreedTB} onChange={(e) => setForm({ ...form, storageFreedTB: e.target.value })} className='rounded-xl border border-slate-200 px-3 py-2 font-normal' />
                            </label>
                            <label className='flex flex-col gap-1 font-semibold text-slate-600'>
                                Marked clips shielded
                                <input type='number' min='0' value={form.markedFootageExempted} onChange={(e) => setForm({ ...form, markedFootageExempted: e.target.value })} className='rounded-xl border border-slate-200 px-3 py-2 font-normal' />
                            </label>
                            <label className='flex flex-col gap-1 font-semibold text-slate-600'>
                                Purged by
                                <input type='text' value={form.purgedBy} onChange={(e) => setForm({ ...form, purgedBy: e.target.value })} placeholder={me || 'NVR cron / operator'} className='rounded-xl border border-slate-200 px-3 py-2 font-normal' />
                            </label>
                        </div>
                        <div className='flex justify-end gap-2'>
                            <button type='button' onClick={() => setShowForm(false)} className='rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700'>Cancel</button>
                            <button type='submit' disabled={saving} className='rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60'>{saving ? 'Saving...' : 'Save cycle'}</button>
                        </div>
                    </form>
                </div>
            )}

            {certifying && (
                <div className='fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4'>
                    <form onSubmit={handleCertifyPurge} className='w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4'>
                        <h2 className='text-base font-bold text-slate-900'>Certify {certifying.id}</h2>
                        <p className='text-xs text-slate-500'>Record the executive who reviewed this purge cycle against the evidentiary exemption checklist.</p>
                        <input
                            type='text'
                            required
                            autoFocus
                            value={reviewerName}
                            onChange={(e) => setReviewerName(e.target.value)}
                            placeholder='Reviewing executive name and designation'
                            className='w-full rounded-xl border border-slate-200 px-3 py-2 text-xs'
                        />
                        <div className='flex justify-end gap-2'>
                            <button type='button' onClick={() => setCertifying(null)} className='rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700'>Cancel</button>
                            <button type='submit' className='rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white'>Certify</button>
                        </div>
                    </form>
                </div>
            )}
        </section>
    )
}

export default CctvRetentionLogs
