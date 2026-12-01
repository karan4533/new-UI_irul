import TeacherWeeklyTimetable from '../../../Teacher/ClassRoutine/Components/TeacherWeeklyTimetable'
import { COORDINATOR_INFO, COORDINATOR_OWN_SCHEDULE } from '../classRoutineData'

// The coordinator routine uses the shared weekly grid; only the defaults and coordinator labels differ.
const CoordinatorWeeklyTimetable = ({
    schedule = COORDINATOR_OWN_SCHEDULE,
    mode = 'coordinator',
    coordinatorName = COORDINATOR_INFO.coordinatorName,
    ...rest
}) => (
    <TeacherWeeklyTimetable schedule={schedule} mode={mode} teacherName={coordinatorName} {...rest} />
)

export default CoordinatorWeeklyTimetable
