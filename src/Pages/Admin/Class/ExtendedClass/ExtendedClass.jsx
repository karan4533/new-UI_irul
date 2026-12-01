import ExtraClass from '../../../Teacher/ExtraClass/ExtraClass'

const ADMIN_LIST_PATH = '/admin/class/extended-class'
const ADMIN_ADD_PATH = '/admin/class/add-extended-class'

// Admin uses the live extended-class list; links stay under /admin.
const ExtendedClass = () => (
    <ExtraClass canCreate listPath={ADMIN_LIST_PATH} addPath={ADMIN_ADD_PATH} />
)

export default ExtendedClass
