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

/**
 * Offline demo sign-in (no backend). Development builds, or an explicit opt-in, only.
 * Production builds never accept offline sign-in unless VITE_ENABLE_DEMO_LOGINS=true is set.
 */
export const isDemoLoginEnabled = () =>
    Boolean(import.meta.env.DEV) || import.meta.env.VITE_ENABLE_DEMO_LOGINS === 'true'

/** Password for offline demo accounts that have no password of their own (demo logins only). */
export const DEMO_DEV_PASSWORD = 'School@123'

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
