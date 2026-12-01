import { useEffect, useState } from 'react'
import { TEACHER_ALLOCATIONS_UPDATED_EVENT, hydrateTeacherAllocations } from './teacherAllocationData'

/**
 * Loads live teacher allocations and the HR teacher roster on mount, and re-renders the page
 * whenever they change. Demo mode keeps the local list and never calls the API.
 */
export const useTeacherAllocationData = () => {
    const [version, setVersion] = useState(0)

    useEffect(() => {
        const bump = () => setVersion((current) => current + 1)
        window.addEventListener(TEACHER_ALLOCATIONS_UPDATED_EVENT, bump)
        hydrateTeacherAllocations().then(bump)
        return () => window.removeEventListener(TEACHER_ALLOCATIONS_UPDATED_EVENT, bump)
    }, [])

    return version
}
