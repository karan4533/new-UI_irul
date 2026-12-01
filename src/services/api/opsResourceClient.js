/**
 * REST-style resource client backed by FastAPI ops collections (live mode).
 *
 * Domain services (CCTV, PRO) were written against REST paths such as
 *   GET  /api/v1/cctv/cameras          POST /api/v1/cctv/requests/:id/approve-tier
 * The backend stores these registers as ops collections (`/api/v1/ops/{collection}`), saved one
 * record at a time (`PUT /api/v1/ops/{collection}/items/{id}`). This client keeps the service code
 * unchanged: in live mode it maps the REST path onto the right collection; in demo mode it simply
 * delegates to the mock-aware `apiClient`.
 *
 * Live mode never falls back to mock data. A failed request returns `{ success: false, error }`.
 */

import { apiClient } from './apiClient.js'
import { isLiveApiEnabled } from './tokenStore.js'
import { createErrorResponse, createSuccessResponse } from './responseEnvelope.js'
import { generateUniqueId } from '../models/index.js'

const OPS_BASE = '/api/v1/ops'
const PAGING_KEYS = new Set(['page', 'pageSize', 'limit', 'sortBy', 'sortOrder', 'search', 'q'])

const errorText = (res, fallback) =>
  res && typeof res.error === 'string' && res.error ? res.error : fallback

const stripMeta = (row) => {
  const next = {}
  Object.keys(row || {}).forEach((key) => {
    if (!key.startsWith('_')) next[key] = row[key]
  })
  return next
}

const splitEndpoint = (endpoint, prefix) => {
  const path = String(endpoint || '').split('?')[0]
  const rest = path.startsWith(prefix) ? path.slice(prefix.length) : path
  return rest
    .split('/')
    .filter(Boolean)
    .map((part) => decodeURIComponent(part))
}

const matchesSearch = (row, term) => {
  const needle = String(term || '').trim().toLowerCase()
  if (!needle) return true
  return Object.values(row || {}).some((value) => {
    if (value === undefined || value === null) return false
    if (typeof value === 'object') return JSON.stringify(value).toLowerCase().includes(needle)
    return String(value).toLowerCase().includes(needle)
  })
}

/** Equality filters for any query param that is not paging/search (ALL / empty means "no filter"). */
const applyFilters = (rows, params = {}) => {
  let next = rows
  const search = params.search || params.q
  if (search) next = next.filter((row) => matchesSearch(row, search))
  Object.entries(params).forEach(([key, value]) => {
    if (PAGING_KEYS.has(key) || value === undefined || value === null || value === '' || value === 'ALL') return
    next = next.filter((row) => row?.[key] === undefined || String(row[key]) === String(value))
  })
  return next
}

/**
 * @param {{
 *   prefix: string,
 *   resources: Record<string, string>,
 *   idPrefixes?: Record<string, string>,
 *   actions?: Record<string, string[]>,
 * }} config
 *   prefix:    demo REST prefix, e.g. '/api/v1/cctv'
 *   resources: REST segment -> ops collection name, e.g. { cameras: 'cctv-cameras' }
 *   idPrefixes: REST segment -> prefix for client-generated record ids
 *   actions:   REST segment -> record actions exposed as POST /:id/:action (server endpoints)
 */
export function createOpsResourceClient({ prefix, resources, idPrefixes = {}, actions = {} }) {
  const listCollection = async (collection, label) => {
    const res = await apiClient.get(`${OPS_BASE}/${collection}`, { skipMock: true })
    if (!res || !res.success) return { error: errorText(res, `Could not load ${label}.`) }
    return { rows: Array.isArray(res.data) ? res.data : [] }
  }

  const saveRecord = async (collection, record, label) => {
    const res = await apiClient.put(
      `${OPS_BASE}/${collection}/items/${encodeURIComponent(record.id)}`,
      stripMeta(record),
      { skipMock: true },
    )
    if (!res || !res.success) return { error: errorText(res, `Could not save ${label}.`) }
    return { row: res.data }
  }

  const handleLive = async (method, endpoint, data, options) => {
    const [segment, id, action] = splitEndpoint(endpoint, prefix)
    const collection = resources[segment]
    if (!collection) return createErrorResponse(`No live endpoint for ${method} ${endpoint}.`)
    const label = segment.replace(/-/g, ' ')

    if (!id) {
      if (method === 'GET') {
        const loaded = await listCollection(collection, label)
        if (loaded.error) return createErrorResponse(loaded.error, [])
        const rows = applyFilters(loaded.rows, options?.params || {})
        return createSuccessResponse(rows, { total: rows.length })
      }
      if (method === 'POST') {
        const now = new Date().toISOString()
        const record = {
          ...(data || {}),
          id: (data && data.id) || generateUniqueId(idPrefixes[segment] || 'REC'),
          createdAt: (data && data.createdAt) || now,
          updatedAt: now,
        }
        const saved = await saveRecord(collection, record, label)
        if (saved.error) return createErrorResponse(saved.error)
        return createSuccessResponse(saved.row)
      }
      return createErrorResponse(`Unsupported ${method} on ${endpoint}.`)
    }

    if (action) {
      if (method !== 'POST' || !(actions[segment] || []).includes(action)) {
        return createErrorResponse(`No live endpoint for ${method} ${endpoint}.`)
      }
      const res = await apiClient.post(
        `${OPS_BASE}/${collection}/${encodeURIComponent(id)}/${action}`,
        data || {},
        { skipMock: true },
      )
      if (!res || !res.success) return createErrorResponse(errorText(res, `Could not ${action.replace(/-/g, ' ')}.`))
      return createSuccessResponse(res.data)
    }

    if (method === 'DELETE') {
      const res = await apiClient.delete(`${OPS_BASE}/${collection}/items/${encodeURIComponent(id)}`, { skipMock: true })
      if (!res || !res.success) return createErrorResponse(errorText(res, `Could not delete ${id}.`))
      return createSuccessResponse(res.data || { deleted: true, id })
    }

    const loaded = await listCollection(collection, label)
    if (loaded.error) return createErrorResponse(loaded.error)
    const existing = loaded.rows.find((row) => String(row.id) === String(id))
    if (!existing) return createErrorResponse(`Item ${id} not found in ${label}.`)
    if (method === 'GET') return createSuccessResponse(existing)

    if (method === 'PUT' || method === 'PATCH') {
      const merged = { ...stripMeta(existing), ...(data || {}), id: existing.id, updatedAt: new Date().toISOString() }
      const saved = await saveRecord(collection, merged, label)
      if (saved.error) return createErrorResponse(saved.error)
      return createSuccessResponse(saved.row)
    }
    return createErrorResponse(`Unsupported ${method} on ${endpoint}.`)
  }

  const dispatch = (method, endpoint, data, options = {}) => {
    if (!isLiveApiEnabled()) {
      if (method === 'GET' || method === 'DELETE') return apiClient.request(method, endpoint, null, options)
      return apiClient.request(method, endpoint, data, options)
    }
    return handleLive(method, endpoint, data, options)
  }

  return {
    get: (endpoint, options = {}) => dispatch('GET', endpoint, null, options),
    post: (endpoint, data = {}, options = {}) => dispatch('POST', endpoint, data, options),
    put: (endpoint, data = {}, options = {}) => dispatch('PUT', endpoint, data, options),
    patch: (endpoint, data = {}, options = {}) => dispatch('PATCH', endpoint, data, options),
    delete: (endpoint, options = {}) => dispatch('DELETE', endpoint, null, options),
  }
}
