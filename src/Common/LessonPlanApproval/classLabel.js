/**
 * Class name shown in lesson plan dropdowns. The school's own names ("Grade 1", "KG 1", "Playhome") are
 * already complete and are kept as they are; only a bare number or Roman numeral ("10", "X") gets "Grade ".
 */
export const lessonPlanClassLabel = (name) => {
    const text = String(name ?? '').trim()
    if (!text) return ''
    return /^(\d+[A-Za-z]?|[IVX]{1,4})$/i.test(text) ? `Grade ${text}` : text
}
