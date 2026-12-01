/**
 * Compatibility path for catalogue screens written against services/classDetailsApi.
 * The implementation lives on this repo's API client in services/api/classDetailsApiService.
 */
export {
  canUseClassDetailsApi,
  loadClassDirectory,
  refreshClassCatalog,
  ensureClassCatalogHydrated,
  listAcademicYears,
  createAcademicYear,
  setAcademicYearCurrent,
  loadClassTeacherOptions,
  parseCapacity,
  saveClassWithSections,
  updateSectionDetails,
  addSectionToClass,
  setClassActive,
  deleteClass,
  listSubjects,
  createSubject,
} from './api/classDetailsApiService.js'
