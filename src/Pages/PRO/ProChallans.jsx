import React, { useEffect, useState, useMemo } from 'react'
import {
    Receipt,
    CheckCircle2,
    Clock,
    AlertTriangle,
    Search,
    RefreshCw,
    Building2,
    ExternalLink,
    Filter,
    ShieldCheck,
    DollarSign,
    X,
    Check
} from 'lucide-react'
import { DataTable, StatusBadge } from '../../Common/ui'
import { isLiveApiEnabled } from '../../services/api/tokenStore'
import { proService } from '../../services/modules/proService'
import { useAuth } from '../../context/AuthContext'
import { actorLabel } from '../../Common/liveDefaults'
import { Plus } from 'lucide-react'

const FINANCE_ROLES = ['accounthead', 'financemanager', 'admin', 'superadmin', 'managing_director']
const EMPTY_FORM = {
    challanNumber: '',
    statutoryPurpose: '',
    issuingDepartment: '',
    amount: '',
    paymentDate: new Date().toISOString().split('T')[0],
    bankTreasuryBranch: '',
    linkedFinanceVoucherId: '',
    permitRef: '',
}

const ProChallans = ({ financeView = false }) => {
    const live = isLiveApiEnabled()
    const auth = useAuth()
    const role = String(auth?.role || '').toLowerCase()
    // Live: only the Finance Head reconciles challans (server enforced); PRO records them.
    const canVerify = live ? FINANCE_ROLES.includes(role) : true
    const canRecord = !financeView && (!live || role === 'pro')
    const [challans, setChallans] = useState([])
    const [loading, setLoading] = useState(true)
    const [statusFilter, setStatusFilter] = useState('ALL')
    const [searchQuery, setSearchQuery] = useState('')
    const [feedbackMessage, setFeedbackMessage] = useState('')
    const [loadError, setLoadError] = useState('')
    const [showForm, setShowForm] = useState(false)
    const [form, setForm] = useState(EMPTY_FORM)
    const [saving, setSaving] = useState(false)

    const notify = (message) => {
        setFeedbackMessage(message)
        setTimeout(() => setFeedbackMessage(''), 4000)
    }

    const loadData = async () => {
        setLoading(true)
        setLoadError('')
        const res = financeView || (live && FINANCE_ROLES.includes(role))
            ? await proService.getChallansForFinance()
            : await proService.getChallans()
        if (res.success && Array.isArray(res.data)) {
            setChallans(res.data)
        } else {
            setChallans([])
            setLoadError(res.error || 'Could not load the challan register.')
        }
        setLoading(false)
    }

    useEffect(() => {
        loadData()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const filteredChallans = useMemo(() => {
        return challans.filter((c) => {
            const matchesStatus = statusFilter === 'ALL' || c.verificationStatus === statusFilter
            const q = searchQuery.toLowerCase().trim()
            const has = (value) => String(value || '').toLowerCase().includes(q)
            const matchesSearch =
                !q ||
                has(c.challanNumber) ||
                has(c.statutoryPurpose) ||
                has(c.linkedFinanceVoucherId) ||
                has(c.issuingDepartment)

            return matchesStatus && matchesSearch
        })
    }, [challans, statusFilter, searchQuery])

    const handleVerify = async (row) => {
        const res = await proService.verifyChallan(row.id, {
            verifiedBy: actorLabel(auth, 'Finance'),
            linkedFinanceVoucherId: row.linkedFinanceVoucherId,
        })
        if (!res.success) {
            notify(res.error || 'Could not verify the challan.')
            return
        }
        setChallans((prev) => prev.map((c) => (c.id === row.id ? { ...c, ...res.data } : c)))
        notify('Challan reconciled and verified against the Finance ledger.')
    }

    const handleCreate = async (event) => {
        event.preventDefault()
        setSaving(true)
        const res = await proService.createChallan(form)
        setSaving(false)
        if (!res.success) {
            notify(typeof res.error === 'string' ? res.error : 'Please complete all required challan fields.')
            return
        }
        setChallans((prev) => [res.data, ...prev])
        setForm(EMPTY_FORM)
        setShowForm(false)
        notify('Challan recorded and sent to Finance for audit.')
    }

    const columns = [
        {
            key: 'challanNumber',
            label: 'Treasury Challan Ref',
            required: true,
            render: (row) => (
                <div>
                    <span className='font-mono text-xs font-bold text-slate-900'>{row.challanNumber}</span>
                    <div className='text-[11px] text-slate-400 mt-0.5'>{row.bankTreasuryBranch}</div>
                </div>
            ),
        },
        {
            key: 'statutoryPurpose',
            label: 'Statutory Purpose & Department',
            required: true,
            render: (row) => (
                <div>
                    <div className='text-xs font-semibold text-slate-900'>{row.statutoryPurpose}</div>
                    <div className='text-[11px] text-teal-700 font-medium mt-0.5'>{row.issuingDepartment}</div>
                </div>
            ),
        },
        {
            key: 'amount',
            label: 'Amount (INR)',
            required: true,
            render: (row) => (
                <div className='font-mono font-bold text-xs text-slate-900'>
                    ₹{Number(row.amount || 0).toLocaleString('en-IN')}
                    <div className='text-[10px] text-slate-400 font-normal'>Paid: {row.paymentDate}</div>
                </div>
            ),
        },
        {
            key: 'linkedFinanceVoucherId',
            label: 'Linked Finance Voucher',
            required: true,
            render: (row) => (
                <div className='flex items-center gap-1.5 font-mono text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 w-fit'>
                    <Receipt className='w-3 h-3 text-indigo-600' />
                    {row.linkedFinanceVoucherId}
                </div>
            ),
        },
        {
            key: 'verificationStatus',
            label: 'Audit Status',
            required: true,
            render: (row) => <StatusBadge status={row.verificationStatus} />,
        },
        {
            key: 'actions',
            label: 'Actions',
            required: true,
            render: (row) => (
                <div className='flex items-center gap-2'>
                    {row.verificationStatus !== 'Verified with Finance' ? (
                        !canVerify ? (
                            <span className='text-[11px] font-semibold text-amber-700'>Awaiting Finance</span>
                        ) : (
                        <button
                            type='button'
                            onClick={() => handleVerify(row)}
                            className='inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-teal-600 text-white hover:bg-teal-700 font-semibold transition-colors shadow-xs'
                        >
                            <Check className='w-3 h-3' />
                            Reconcile &amp; Verify
                        </button>
                        )
                    ) : (
                        <span className='text-[11px] font-semibold text-emerald-700 flex items-center gap-1'>
                            <CheckCircle2 className='w-3.5 h-3.5 text-emerald-600' />
                            Audited
                        </span>
                    )}
                </div>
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
                            <Receipt className='w-4 h-4' />
                            Inter-Departmental Financial Reconciliation
                        </div>
                        <h1 className='text-2xl font-bold text-slate-900 mt-1'>
                            Statutory Fee &amp; Treasury Challan Verification
                        </h1>
                        <p className='text-xs text-slate-500 mt-1 max-w-2xl'>
                            Direct linkage between PRO government filings, treasury challans, and the Central Finance Department's accounts payable ledger.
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
                        {canRecord && (
                            <button
                                type='button'
                                onClick={() => setShowForm(true)}
                                className='inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700'
                            >
                                <Plus className='w-3.5 h-3.5' />
                                Record challan
                            </button>
                        )}
                    </div>
                </div>

                {loadError && (
                    <div className='mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800'>
                        {loadError}
                    </div>
                )}

                {feedbackMessage && (
                    <div className='mt-4 p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-800 flex items-center gap-2'>
                        <CheckCircle2 className='w-4 h-4 text-teal-600' />
                        {feedbackMessage}
                    </div>
                )}
            </div>

            {/* Filter Bar */}
            <div className='bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4'>
                <div className='flex items-center gap-2'>
                    <span className='text-xs font-semibold text-slate-500'>Verification Status:</span>
                    {['ALL', 'Verified with Finance', 'Pending Finance Audit'].map((st) => (
                        <button
                            key={st}
                            type='button'
                            onClick={() => setStatusFilter(st)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                                statusFilter === st
                                    ? 'bg-slate-900 text-white shadow-xs'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                            }`}
                        >
                            {st === 'ALL' ? 'All Challans' : st}
                        </button>
                    ))}
                </div>

                <div className='relative w-full md:w-72'>
                    <Search className='w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2' />
                    <input
                        type='text'
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder='Search challan, voucher, or purpose...'
                        className='w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-teal-500'
                    />
                </div>
            </div>

            {/* Challans Table */}
            <div className='bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden'>
                <div className='p-4 border-b border-slate-100 flex items-center justify-between'>
                    <h2 className='text-sm font-bold text-slate-900'>
                        Treasury Challans &amp; Payment Vouchers ({filteredChallans.length})
                    </h2>
                </div>
                <div className='p-2'>
                    <DataTable
                        columns={columns}
                        data={filteredChallans}
                        emptyMessage={loading ? 'Loading challans...' : 'No treasury challans match the current criteria.'}
                    />
                </div>
            </div>

            {showForm && (
                <div className='fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4'>
                    <form onSubmit={handleCreate} className='w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl space-y-4'>
                        <div className='flex items-center justify-between'>
                            <h2 className='text-base font-bold text-slate-900'>Record treasury challan</h2>
                            <button type='button' onClick={() => setShowForm(false)} className='text-slate-400 hover:text-slate-700'>
                                <X className='w-4 h-4' />
                            </button>
                        </div>
                        <div className='grid grid-cols-1 md:grid-cols-2 gap-3 text-xs'>
                            {[
                                ['challanNumber', 'Challan number *', 'text'],
                                ['paymentDate', 'Payment date *', 'date'],
                                ['issuingDepartment', 'Issuing department *', 'text'],
                                ['amount', 'Amount (INR) *', 'number'],
                                ['bankTreasuryBranch', 'Bank / treasury branch', 'text'],
                                ['linkedFinanceVoucherId', 'Finance voucher id', 'text'],
                                ['permitRef', 'Linked permit / affiliation id', 'text'],
                            ].map(([key, label, type]) => (
                                <label key={key} className='flex flex-col gap-1 font-semibold text-slate-600'>
                                    {label}
                                    <input
                                        type={type}
                                        min={type === 'number' ? '1' : undefined}
                                        step={type === 'number' ? '0.01' : undefined}
                                        value={form[key]}
                                        onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                                        className='rounded-xl border border-slate-200 px-3 py-2 font-normal text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500'
                                    />
                                </label>
                            ))}
                            <label className='flex flex-col gap-1 font-semibold text-slate-600 md:col-span-2'>
                                Statutory purpose *
                                <textarea
                                    rows={2}
                                    value={form.statutoryPurpose}
                                    onChange={(e) => setForm((prev) => ({ ...prev, statutoryPurpose: e.target.value }))}
                                    className='rounded-xl border border-slate-200 px-3 py-2 font-normal text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500'
                                />
                            </label>
                        </div>
                        <div className='flex justify-end gap-2'>
                            <button type='button' onClick={() => setShowForm(false)} className='rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700'>
                                Cancel
                            </button>
                            <button type='submit' disabled={saving} className='rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60'>
                                {saving ? 'Saving...' : 'Save challan'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </section>
    )
}

export default ProChallans
