/** Which HR employees count as teachers for Teacher Allocation. Pure, no imports, so it can be unit-tested. */

const TEACHER_MATCHERS = ['teacher', 'faculty', 'educator']

/** A teacher is an HR employee whose role title, designation, department or category says so. */
export const isTeacherEmployee = (employee) => {
    const haystack = [employee.role, employee.designation, employee.department, employee.category]
        .join(' ')
        .toLowerCase()
    return TEACHER_MATCHERS.some((word) => haystack.includes(word))
}
