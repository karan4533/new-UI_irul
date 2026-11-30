import { isLiveApiEnabled } from '../services/api/tokenStore.js'

/**
 * Pre-filled sample values (people, camera ids, file refs, times) are useful in the demo build but would
 * be false data in a live deployment. `demoValue('CAM-01')` returns the sample in demo mode and an empty
 * (or provided) value in live mode so operators must enter real data.
 */
export const demoValue = (sample, liveValue = '') => (isLiveApiEnabled() ? liveValue : sample)

/** Signed-in person as "Name (Role label)" or just the name; falls back to the email local-part. */
export const actorLabel = (auth = {}, suffix = '') => {
    const base = String(auth?.name || '').trim() || String(auth?.email || '').split('@')[0] || ''
    if (!base) return ''
    return suffix ? `${base} (${suffix})` : base
}
