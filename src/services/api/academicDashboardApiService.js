/**
 * Academic dashboard (Principal / Coordinator) — FastAPI GET /api/v1/dashboard/academic.
 * Figures come from stored records only; there is no mock fallback when live is on.
 */

import { apiClient } from './apiClient.js'
import { isLiveApiEnabled } from './tokenStore.js'

export async function fetchAcademicDashboard() {
  if (!isLiveApiEnabled()) {
    return { success: false, error: 'Live API is disabled. Set VITE_USE_MOCK=false and VITE_API_BASE_URL.', data: null }
  }
  const res = await apiClient.get('/api/v1/dashboard/academic', { skipMock: true })
  if (!res?.success) {
    return {
      success: false,
      error: typeof res?.error === 'string' && res.error ? res.error : 'Could not load the academic dashboard.',
      status: res?.status || res?.meta?.status || 0,
      data: null,
    }
  }
  return { success: true, data: res.data }
}
