/**
 * Small helpers for demo-data modules that move to /api/v1/academics/{collection}.
 *
 * - Live mode reads come from the hydrated memory cache (empty until the page hydrates).
 * - Live writes are whole-list PUTs, so they are refused until the server list has loaded.
 *   Otherwise an unloaded (empty) list could replace every server row.
 */

import { canUseAcademicsApi } from './academicsApiService.js'
import {
  getAcademicsLiveStatus,
  readAcademicsCollection,
  writeAcademicsCollection,
} from './academicsLiveCollection.js'

export function isLiveAcademics() {
  return canUseAcademicsApi()
}

export function readLiveRecords(collection) {
  return readAcademicsCollection(collection) || []
}

export function writeLiveRecords(collection, rows) {
  if (getAcademicsLiveStatus(collection).status !== 'ready') {
    throw new Error('The list has not loaded from the server yet. Reload the page and try again.')
  }
  return writeAcademicsCollection(collection, rows)
}
