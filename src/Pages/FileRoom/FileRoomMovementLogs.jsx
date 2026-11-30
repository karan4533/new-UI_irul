import React, { useEffect, useState, useMemo } from 'react'
import {
    History,
    Search,
    RefreshCw,
    Archive,
    ArrowUpRight,
    ArrowDownLeft,
    CheckCircle2,
    Clock,
    Filter,
    ShieldCheck,
    UserCheck,
    MapPin
} from 'lucide-react'
import { DataTable, StatusBadge } from '../../Common/ui'
import { fileRoomService } from '../../services/modules/fileRoomService'

/** Service audit rows -> the movement types this register shows. */
const MOVEMENT_TYPE = {
    FILE_CHECKOUT: 'CHECKED_OUT',
    FILE_RETURNED: 'RETURNED',
    FILE_REGISTERED: 'REGISTERED',
    INWARD_DEPOSIT: 'REGISTERED',
    DISPOSAL_CERTIFIED: 'DISPOSED',
}

const toMovement = (row) => ({
    id: row.id,
    timestamp: row.timestamp || '',
    action: MOVEMENT_TYPE[row.action] || 'UPDATED',
    fileRefNo: row.fileRefNo || '',
    fileName: row.fileName || '',
    actorName: row.actor || '',
    recipientName: row.recipientName || row.actor || '',
    department: row.department || '',
    movementPath: row.movementPath || '',
    remarks: row.details || '',
})

const FileRoomMovementLogs = () => {
    const [logs, setLogs] = useState([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [actionFilter, setActionFilter] = useState('ALL')
    const [searchQuery, setSearchQuery] = useState('')

    useEffect(() => {
        let cancelled = false
        fileRoomService.getActivities().then((res) => {
            if (cancelled) return
            if (res.success) {
                setLogs(res.data.map(toMovement))
                setLoadError('')
            } else {
                setLogs([])
                setLoadError(typeof res.error === 'string' ? res.error : 'Movement logs could not be loaded.')
            }
            setLoading(false)
        })
        return () => {
            cancelled = true
        }
    }, [])

    const filteredLogs = useMemo(() => {
        return logs.filter((item) => {
            const matchesAction = actionFilter === 'ALL' || item.action === actionFilter
            const q = searchQuery.toLowerCase().trim()
            const matchesSearch =
                !q ||
                item.fileRefNo.toLowerCase().includes(q) ||
                item.fileName.toLowerCase().includes(q) ||
                item.recipientName.toLowerCase().includes(q) ||
                item.department.toLowerCase().includes(q)

            return matchesAction && matchesSearch
        })
    }, [logs, actionFilter, searchQuery])

    const columns = [
        {
            key: 'timestamp',
            label: 'Timestamp & Action',
            required: true,
            render: (row) => (
                <div>
                    <div className='flex items-center gap-1.5'>
                        <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                row.action === 'CHECKED_OUT'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : row.action === 'RETURNED'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : row.action === 'REGISTERED'
                                    ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                        >
                            {row.action}
                        </span>
                    </div>
                    <span className='font-mono text-[11px] text-slate-400 block mt-1'>
                        {row.timestamp.replace('T', ' ').slice(0, 16)}
                    </span>
                </div>
            ),
        },
        {
            key: 'fileRefNo',
            label: 'Document Dossier',
            required: true,
            render: (row) => (
                <div>
                    <div className='font-bold text-slate-900 text-xs'>{row.fileName}</div>
                    <div className='font-mono text-[11px] text-teal-700 font-semibold mt-0.5'>{row.fileRefNo}</div>
                </div>
            ),
        },
        {
            key: 'movementPath',
            label: 'Movement Origin & Destination',
            required: true,
            render: (row) => (
                <div className='font-mono text-xs text-slate-700 max-w-sm'>
                    <div className='bg-slate-50 p-2 rounded-lg border border-slate-100 flex items-center gap-1.5'>
                        <MapPin className='w-3 h-3 text-slate-400 shrink-0' />
                        <span className='line-clamp-2'>{row.movementPath}</span>
                    </div>
                </div>
            ),
        },
        {
            key: 'parties',
            label: 'Custodian & Borrower',
            required: true,
            render: (row) => (
                <div className='text-xs'>
                    <div className='font-semibold text-slate-800'>{row.recipientName}</div>
                    <div className='text-[11px] text-slate-400 mt-0.5'>Handled by: {row.actorName}</div>
                </div>
            ),
        },
        {
            key: 'remarks',
            label: 'Audit Justification Notes',
            required: true,
            render: (row) => <span className='text-xs text-slate-600 line-clamp-2'>{row.remarks}</span>,
        },
    ]

    return (
        <section className='space-y-6 p-1'>
            {/* Header */}
            <div className='rounded-2xl bg-white p-5 border border-slate-200 shadow-xs'>
                <div className='flex flex-col md:flex-row md:items-center justify-between gap-4'>
                    <div>
                        <div className='flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700'>
                            <History className='w-4 h-4' />
                            Immutable Custody Audit Trail
                        </div>
                        <h1 className='text-2xl font-bold text-slate-900 mt-1'>
                            Chain of Custody &amp; File Movement Audit Logs
                        </h1>
                        <p className='text-xs text-slate-500 mt-1 max-w-2xl'>
                            Permanent cryptographic movement history tracking registrations, checkouts, vault returns, in-situ audits, and custodial handovers.
                        </p>
                    </div>
                </div>
            </div>

            {/* Filter Bar */}
            <div className='bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4'>
                <div className='flex items-center gap-2'>
                    <span className='text-xs font-semibold text-slate-500'>Movement Event:</span>
                    {['ALL', 'CHECKED_OUT', 'RETURNED', 'REGISTERED', 'DISPOSED', 'UPDATED'].map((act) => (
                        <button
                            key={act}
                            type='button'
                            onClick={() => setActionFilter(act)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                                actionFilter === act
                                    ? 'bg-slate-900 text-white shadow-xs'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                            }`}
                        >
                            {act === 'ALL' ? 'All Movements' : act.replace('_', ' ')}
                        </button>
                    ))}
                </div>

                <div className='relative w-full md:w-72'>
                    <Search className='w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2' />
                    <input
                        type='text'
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder='Search barcode, file, or recipient...'
                        className='w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-teal-500'
                    />
                </div>
            </div>

            {/* Logs Table */}
            <div className='bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden'>
                <div className='p-4 border-b border-slate-100 flex items-center justify-between'>
                    <h2 className='text-sm font-bold text-slate-900'>
                        Custodial Movement Records ({filteredLogs.length})
                    </h2>
                </div>
                <div className='p-2'>
                    {loadError && (
                        <div className='m-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800'>
                            {loadError}
                        </div>
                    )}
                    <DataTable
                        columns={columns}
                        data={filteredLogs}
                        emptyMessage={loading ? 'Loading movement logs...' : 'No file movement audit logs found matching criteria.'}
                    />
                </div>
            </div>
        </section>
    )
}

export default FileRoomMovementLogs
