/**
 * Thin adapter so the placement, students, exams and results helpers
 * (src/services/*Api.js) call the same live client as the rest of the app.
 * Paths here are relative to /api/v1 and failures throw, so the pages can
 * show the server message directly.
 */

import { apiClient } from './api/apiClient.js'
import { getAccessToken, isLiveApiEnabled } from './api/tokenStore.js'

export { getAccessToken }

export const isApiAuthEnabled = () => isLiveApiEnabled()

export class ApiError extends Error {
    constructor(message, status = 0) {
        super(message)
        this.name = 'ApiError'
        this.status = status
    }
}

const METHODS = {
    GET: (path, _body, opts) => apiClient.get(path, opts),
    POST: (path, body, opts) => apiClient.post(path, body ?? {}, opts),
    PUT: (path, body, opts) => apiClient.put(path, body ?? {}, opts),
    PATCH: (path, body, opts) => apiClient.patch(path, body ?? {}, opts),
    DELETE: (path, _body, opts) => apiClient.delete(path, opts),
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
    const run = METHODS[String(method).toUpperCase()] || METHODS.GET
    const res = await run(`/api/v1${path}`, body, { skipMock: true })
    if (!res?.success) {
        const message = typeof res?.error === 'string' && res.error ? res.error : 'Request failed.'
        throw new ApiError(message, res?.status || res?.meta?.status || 0)
    }
    return res.data
}
