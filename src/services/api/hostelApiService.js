/**
 * Hostel Warden — FastAPI /api/v1/ops/hostel-assignments|hostel-payments
 * Lists read the whole collection; saves write ONE record (PUT .../items/{id}) merged onto the
 * stored copy. No mock fallback when live fails.
 */

import { apiClient } from './apiClient.js'
import { isLiveApiEnabled } from './tokenStore.js'
import { generateUniqueId } from '../models/index.js'

function requireLive() {
  if (!isLiveApiEnabled()) {
    return {
      success: false,
      error: 'Live API is disabled. Set VITE_USE_MOCK=false and VITE_API_BASE_URL.',
      data: null,
    }
  }
  return null
}

export function mapAssignmentToUi(row = {}) {
  return {
    id: row.id || '',
    studentId: row.studentId || '',
    studentName: row.studentName || '',
    admissionNumber: row.admissionNumber || '',
    classSection: row.classSection || '',
    gender: row.gender || '',
    blockName: row.blockName || row.hostelBlockName || '',
    roomNumber: row.roomNumber || '',
    bedNumber: row.bedNumber || '',
    status: row.status || 'Active',
    checkInDate: row.checkInDate || '',
    checkOutDate: row.checkOutDate || '',
    emergencyContact: row.emergencyContact || '',
    remarks: row.remarks || '',
    source: 'backend',
  }
}

export function mapPaymentToUi(row = {}) {
  return {
    id: row.id || '',
    studentId: row.studentId || '',
    studentName: row.studentName || '',
    admissionNumber: row.admissionNumber || '',
    amount: Number(row.amount) || 0,
    status: row.status || 'Pending',
    dueDate: row.dueDate || '',
    paidDate: row.paidDate || '',
    remarks: row.remarks || '',
    source: 'backend',
  }
}

async function listCollection(path, mapper, options = {}) {
  const blocked = requireLive()
  if (blocked) return { ...blocked, data: [] }
  const res = await apiClient.get(path, { skipMock: true, ...options })
  if (!res.success) return { ...res, data: [] }
  return { ...res, data: Array.isArray(res.data) ? res.data.map(mapper) : [] }
}

async function replaceCollection(path, rows, options = {}) {
  const blocked = requireLive()
  if (blocked) return blocked
  const body = Array.isArray(rows) ? rows : []
  const res = await apiClient.put(path, body, { skipMock: true, ...options })
  if (!res.success) return { ...res, data: [] }
  return { ...res, data: Array.isArray(res.data) ? res.data.map((row) => row) : body }
}

export function listHostelAssignments(options = {}) {
  return listCollection('/api/v1/ops/hostel-assignments', mapAssignmentToUi, options)
}

export function replaceHostelAssignments(rows, options = {}) {
  return replaceCollection('/api/v1/ops/hostel-assignments', rows, options)
}

export function listHostelPayments(options = {}) {
  return listCollection('/api/v1/ops/hostel-payments', mapPaymentToUi, options)
}

export function replaceHostelPayments(rows, options = {}) {
  return replaceCollection('/api/v1/ops/hostel-payments', rows, options)
}

const stripSource = (row) => {
  const { source: _source, ...rest } = row || {}
  return rest
}

/**
 * Save ONE record (PUT /ops/{collection}/items/{id}) merged onto the stored copy, so two users
 * editing different rows never overwrite each other. Returns the refreshed list in `rows`.
 */
async function upsertRecord(collection, mapper, list, incoming, idPrefix, options = {}) {
  const blocked = requireLive()
  if (blocked) return blocked
  const id = String(incoming?.id || generateUniqueId(idPrefix))

  const current = await apiClient.get(`/api/v1/ops/${collection}`, { skipMock: true, ...options })
  if (!current.success) return { ...current, data: null }
  const existing = (Array.isArray(current.data) ? current.data : []).find((row) => String(row.id) === id)
  // Merge on the stored row first, so a partial update keeps the fields it does not send.
  const next = mapper({ ...(existing || {}), ...(incoming || {}), id })
  const body = stripSource(next)

  const saved = await apiClient.put(
    `/api/v1/ops/${collection}/items/${encodeURIComponent(next.id)}`,
    body,
    { skipMock: true, ...options },
  )
  if (!saved.success) return { ...saved, data: null }

  const refreshed = await list(options)
  return {
    ...saved,
    data: mapper(saved.data || body),
    rows: refreshed.success ? refreshed.data : [],
  }
}

/** Create or update one hostel assignment (student bed allocation). */
export async function upsertHostelAssignment(assignment, options = {}) {
  return upsertRecord('hostel-assignments', mapAssignmentToUi, listHostelAssignments, assignment, 'HAS', options)
}

/** Create or update one hostel fee payment. */
export async function upsertHostelPayment(payment, options = {}) {
  return upsertRecord('hostel-payments', mapPaymentToUi, listHostelPayments, payment, 'HPY', options)
}
