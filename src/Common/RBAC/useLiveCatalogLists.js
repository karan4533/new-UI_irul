import { isLiveApiEnabled } from '../../services/api/tokenStore.js'
import { useClassCatalogOptions } from './useClassCatalogOptions'

/**
 * Class / section / subject dropdown lists for allocation and timetable forms.
 *
 * LIVE: the school's own catalogue from /masters (no static grade or subject arrays).
 * DEMO: the static arrays passed in, so the demo screens keep working without a backend.
 */
export function useLiveCatalogLists({ classes = [], sections = [], subjects = [] } = {}) {
  const catalog = useClassCatalogOptions()
  if (!isLiveApiEnabled()) {
    return { classes, sections, subjects, status: 'idle', error: '' }
  }
  return {
    classes: catalog.classes,
    sections: catalog.allSections,
    subjects: catalog.subjects,
    status: catalog.status,
    error: catalog.error,
  }
}
