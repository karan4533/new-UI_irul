import React from 'react'
import { Navigate, Route, Routes as ReactRoutes } from 'react-router-dom'
import AttendanceAndLeaveWorkspace from '../Pages/Admin/Attendance/AdminAttendanceAndLeave'
import ReportCardGenerator from '../Common/Academic/ReportCardGenerator'
import CoordinatorGradeBands from '../Pages/Principal/CoordinatorGradeBands/CoordinatorGradeBands'
import { PlacementRoutes } from './placementRoutes'
import { isLiveApiEnabled } from '../services/api/tokenStore'
import LiveCollectionTabs from '../Pages/Admin/Live/LiveCollectionTabs'
import LiveDocuments from '../Pages/Admin/Documents/LiveDocuments'
import LiveReportsAnalytics from '../Pages/Admin/Reports/LiveReportsAnalytics'
import LiveReportCards from '../Pages/Admin/Reports/LiveReportCards'
import LiveStaffDirectory from '../Pages/Admin/FrontOffice/LiveStaffDirectory'
import LiveExamDetailsList from '../Pages/Admin/ExamDetails/LiveExamDetailsList'
import LiveSubjects from '../Pages/Admin/Subjects/LiveSubjects'
import DemoUnavailable from '../Pages/Admin/DemoUnavailable'
import { EnterpriseOperationsRoutes } from './EnterpriseOperationsRoutes'
import AdmissionList from '../Pages/Admin/FrontOffice/AdminssionList/AdminssionList'
import AdmissionEnquiry from '../Pages/Admin/FrontOffice/AdmissionEnquiry/AdmissionEnquiry'
import ViewAdmissionEnquiry from '../Pages/Admin/FrontOffice/AdmissionEnquiry/ViewAdmissionEnquiry'
import ViewAdmission from '../Pages/Admin/FrontOffice/AdminssionList/ViewAdmission'
import TeachersList from '../Pages/Admin/FrontOffice/TeachersList/TeachersList'
import AddTeacher from '../Pages/Admin/FrontOffice/TeachersList/AddTeacher'
import LibrarianList from '../Pages/Admin/FrontOffice/LibrarianList/LibrarianList'
import AddLibrarian from '../Pages/Admin/FrontOffice/LibrarianList/AddLibrarian'
import DriverList from '../Pages/Admin/FrontOffice/DriverList/DriverList'
import AddDriverList from '../Pages/Admin/FrontOffice/DriverList/AddDriverList'
import StudentsList from '../Pages/Admin/Attendance/Students/StudentsList'
import EmployeesList from '../Pages/Admin/Attendance/Employees/EmployeesList'
import ClassDetails from '../Pages/Admin/Class/ClassDetails/ClassDetails'
import AddClassDetails from '../Pages/Admin/Class/ClassDetails/AddClassDetails'
import OnlineClass from '../Pages/Admin/Class/OnlineClass/OnlineClass'
import AddOnlineClass from '../Pages/Admin/Class/OnlineClass/AddOnlineClass'
import AcademicYears from '../Pages/Admin/Class/AcademicYears/AcademicYears'
import ExtendedClass from '../Pages/Admin/Class/ExtendedClass/ExtendedClass'
import AddExtendedClass from '../Pages/Admin/Class/ExtendedClass/AddExtendedClass'
import TimeTable from '../Pages/Admin/Class/Timetable/TimeTable'
import AddTimeTable from '../Pages/Admin/Class/Timetable/AddTimeTable'
import Subjects from '../Pages/Admin/Subjects/Subjects'
import AddSubjects from '../Pages/Admin/Subjects/AddSubjects'
import BookList from '../Pages/Admin/LibraryDetails/BookList/BookList'
import AddBooks from '../Pages/Admin/LibraryDetails/BookList/AddBooks'
import IssuedBooks from '../Pages/Admin/LibraryDetails/IssuedBooks/IssuedBooks'
import AddIssueBook from '../Pages/Admin/LibraryDetails/IssuedBooks/AddIssueBook'
import ClassFeeDetails from '../Pages/Admin/Students/ClassFeeDetails/ClassFeeDetails'
import AddClassFeeDetails from '../Pages/Admin/Students/ClassFeeDetails/AddClassFeeDetails'
import StudentDocuments from '../Pages/Admin/Documents/StudentDocuments/StudentDocuments'
import AddStudentDocuments from '../Pages/Admin/Documents/StudentDocuments/AddStudentDocuments'
import EditStudentDocuments from '../Pages/Admin/Documents/StudentDocuments/EditStudentDocuments'
import ViewStudentDocuments from '../Pages/Admin/Documents/StudentDocuments/ViewStudentDocuments'
import EmployeeDocuments from '../Pages/Admin/Documents/EmployeeDocuments/EmployeeDocuments'
import AddEmployeeDocuments from '../Pages/Admin/Documents/EmployeeDocuments/AddEmployeeDocuments'
import EditEmployeeDocuments from '../Pages/Admin/Documents/EmployeeDocuments/EditEmployeeDocuments'
import VehicleDetailsList from '../Pages/Admin/Transport/VehicleDetails/VehicleDetailsList'
import AddVehicleDetails from '../Pages/Admin/Transport/VehicleDetails/AddVehicleDetails'
import RouteDetailsList from '../Pages/Admin/Transport/RouteDetails/RouteDetailsList'
import AddRouteDetails from '../Pages/Admin/Transport/RouteDetails/AddRouteDetails'
import RouteDataList from '../Pages/Admin/Transport/RouteData/RouteDataList'
import AssignedRouteList from '../Pages/Admin/Transport/AssignedRouteList/AssignedRouteList'
import AssignRoute from '../Pages/Admin/Transport/AssignedRouteList/AssignRoute'
import ExamDetailsList from '../Pages/Admin/ExamDetails/ExamDetailsList'
import AddExamDetails from '../Pages/Admin/ExamDetails/AddExamDetails'
import AdminExpensesWorkspace from '../Pages/Admin/Expenses/AdminExpensesWorkspace'
import Notifications from '../Pages/Admin/Notification/Notifications'
import AnnouncementList from '../Pages/Admin/Announcement/AnnouncementList'
import AddAnnouncement from '../Pages/Admin/Announcement/AddAnnouncement'
import ViewAnnouncement from '../Pages/Admin/Announcement/ViewAnnouncement'
import { TaskManagementRoutes } from '../Common/TaskManagement/TaskManagementRoutes'
import MyLeaveRequests from '../Pages/Admin/LeaveRequest/MyLeaveRequests'
import AddLeaveRequest from '../Pages/Admin/LeaveRequest/AddLeaveRequest'
import ViewMyLeaveRequest from '../Pages/Admin/LeaveRequest/ViewMyLeaveRequest'
import ReceivedLeaveRequests from '../Pages/Admin/LeaveRequest/ReceivedLeaveRequests'
import ViewReceivedLeaveRequest from '../Pages/Admin/LeaveRequest/ViewReceivedLeaveRequest'
import TcRequestApprovalList from '../Pages/Admin/TcRequest/TcRequestApprovalList'
import ViewTcRequestApproval from '../Pages/Admin/TcRequest/ViewTcRequestApproval'
import EscalationList from '../Pages/Admin/EscalationManagement/EscalationList'
import AddEscalation from '../Pages/Admin/EscalationManagement/AddEscalation'
import ViewEscalation from '../Pages/Admin/EscalationManagement/ViewEscalation'
import CommunicationInbox from '../Pages/Admin/Communication/Inbox'
import RedirectLegacyDirectMessages from '../Common/Communication/RedirectLegacyDirectMessages'
import AcademicCalendar from '../Pages/Admin/AcademicCalendar/AcademicCalendar'
import CentralActivitiesWorkspace from '../Common/Activities/CentralActivitiesWorkspace'
import AddActivityForm from '../Common/Activities/AddActivityForm'
import ViewActivityPage from '../Common/Activities/ViewActivityPage'
import AdminStudentDatabaseList from '../Pages/Admin/UserManagement/StudentDatabase/StudentsList'
import AdminViewStudentDatabase from '../Pages/Admin/UserManagement/StudentDatabase/ViewStudent'
import AdminEmployeeDatabaseList from '../Pages/Admin/UserManagement/EmployeeDatabase/EmployeesList'
import AdminViewEmployeeDatabase from '../Pages/Admin/UserManagement/EmployeeDatabase/ViewEmployee'
import UserCreationPage from '../Pages/Admin/RBAC/UserCreationPage'
import CreateUserPage from '../Pages/Admin/RBAC/CreateUserPage'
import RolesPage from '../Pages/Admin/RBAC/RolesPage'
import Dashboard from '../Pages/Admin/Dashboard/Dashboard'
import TeacherAllocationList from '../Pages/Principal/TeacherAllocation/TeacherAllocationList'
import AllocateTeacher from '../Pages/Principal/TeacherAllocation/AllocateTeacher'
import ViewTeacherAllocation from '../Pages/Principal/TeacherAllocation/ViewTeacherAllocation'
import EditTeacherAllocation from '../Pages/Principal/TeacherAllocation/EditTeacherAllocation'
import StudentTransfer from '../Pages/FrontOffice/StudentTransfer/StudentTransfer'
import AddStudentTransfer from '../Pages/FrontOffice/StudentTransfer/AddStudentTransfer'

const GATE_PASS_TABS = [
    { id: 'student', label: 'Student passes', collection: 'front-office:student-gate-passes' },
    { id: 'hostel', label: 'Hostel passes', collection: 'front-office:hostel-gate-passes' },
    { id: 'material', label: 'Material passes', collection: 'front-office:material-gate-passes' },
    { id: 'visitors', label: 'Visitors', collection: 'ops:gate-visitors' },
    { id: 'registers', label: 'Registers', collection: 'ops:gate-registers' },
    { id: 'handover', label: 'Handover', collection: 'ops:gate-handover' },
    { id: 'vendors', label: 'Vendors', collection: 'ops:gate-vendors' },
    { id: 'incidents', label: 'Incidents', collection: 'ops:gate-incidents' },
    { id: 'duties', label: 'Duty assignments', collection: 'ops:gate-duty-assignments' },
]

const HOSTEL_TABS = [
    { id: 'assignments', label: 'Room assignments', collection: 'ops:hostel-assignments' },
    { id: 'payments', label: 'Hostel payments', collection: 'ops:hostel-payments' },
]

const TRANSPORT_TABS = [
    { id: 'vehicles', label: 'Vehicles', collection: 'ops:transport-vehicles' },
    { id: 'routes', label: 'Routes', collection: 'ops:transport-routes' },
    { id: 'drivers', label: 'Drivers', collection: 'ops:transport-drivers' },
    { id: 'assignments', label: 'Student assignments', collection: 'ops:transport-student-assignments' },
    { id: 'duties', label: 'Duties', collection: 'ops:transport-duties' },
]

const AdminRoutes = () => {
    const live = isLiveApiEnabled()
    return (
        <ReactRoutes>
            <Route path="/admin/dashboard" element={<Dashboard />} />

            {/* Live mode (VITE_USE_MOCK=false): FastAPI-backed modules only; declared before the enterprise routes. */}
            {live ? (
                <>
                    <Route path='/admin/gate-pass' element={<LiveCollectionTabs title='Gate pass & security' description='Gate passes, visitors, registers and incidents recorded on campus.' tabs={GATE_PASS_TABS} />} />
                    <Route path='/admin/gate-pass/:tab' element={<LiveCollectionTabs title='Gate pass & security' description='Gate passes, visitors, registers and incidents recorded on campus.' tabs={GATE_PASS_TABS} />} />
                    <Route path='/admin/hostel' element={<LiveCollectionTabs title='Hostel management' description='Room assignments and hostel payments.' tabs={HOSTEL_TABS} />} />
                    <Route path='/admin/hostel-management' element={<LiveCollectionTabs title='Hostel management' description='Room assignments and hostel payments.' tabs={HOSTEL_TABS} />} />
                    <Route path='/admin/hostel-management/:tab' element={<LiveCollectionTabs title='Hostel management' description='Room assignments and hostel payments.' tabs={HOSTEL_TABS} />} />
                    <Route path='/admin/reports-analytics' element={<LiveReportsAnalytics />} />
                    <Route path='/admin/student-evaluation/report-cards' element={<LiveReportCards />} />
            <Route path="/admin/academic/coordinator-grade-bands" element={<CoordinatorGradeBands />} />
            {PlacementRoutes({
                basePath: '/admin/student-placement',
                title: 'Section assignment',
                subtitle: 'Place any enrolled student in a section. Roll number is automatic.',
            })}
                    <Route path='/admin/documents/student-documents' element={<LiveDocuments kind='students' />} />
                    <Route path='/admin/documents/employee-documents' element={<LiveDocuments kind='employees' />} />
                    <Route path='/admin/documents/add-student-documents' element={<Navigate to='/admin/documents/student-documents' replace />} />
                    <Route path='/admin/documents/view-student-documents/:id' element={<Navigate to='/admin/documents/student-documents' replace />} />
                    <Route path='/admin/documents/edit-student-documents/:id' element={<Navigate to='/admin/documents/student-documents' replace />} />
                    <Route path='/admin/documents/add-employee-documents' element={<Navigate to='/admin/documents/employee-documents' replace />} />
                    <Route path='/admin/documents/edit-employee-documents/:id' element={<Navigate to='/admin/documents/employee-documents' replace />} />
                    <Route path='/admin/exam-details/exam-details-list' element={<LiveExamDetailsList />} />
                    <Route path='/admin/class/subjects' element={<LiveSubjects />} />
                    <Route path='/admin/front-office/teachers-list' element={<LiveStaffDirectory title='Teachers' description='Teachers from the HR employee portal.' matchers={['teacher', 'faculty', 'educator']} />} />
                    <Route path='/admin/front-office/librarian-list' element={<LiveStaffDirectory title='Librarians' description='Library staff from the HR employee portal.' matchers={['librarian', 'library']} />} />
                    <Route path='/admin/front-office/driver-list' element={<LiveStaffDirectory title='Drivers' description='Transport drivers from the HR employee portal.' matchers={['driver', 'transport']} />} />
                    <Route path='/admin/front-office/add-teacher' element={<Navigate to='/admin/user-management/employee-database' replace />} />
                    <Route path='/admin/front-office/add-librarian' element={<Navigate to='/admin/user-management/employee-database' replace />} />
                    <Route path='/admin/front-office/add-driver' element={<Navigate to='/admin/user-management/employee-database' replace />} />
                    <Route path='/admin/class/online-class' element={<DemoUnavailable title='Online class is not in live Admin' description='No campus online-class API. Use Class Details / Timetable for live academic scheduling.' links={[{ to: '/admin/class/class-details', label: 'Open class details' }, { to: '/admin/class/timetable-list', label: 'Open timetable' }]} />} />
                    <Route path='/admin/class/add-online-class' element={<Navigate to='/admin/class/online-class' replace />} />
                    <Route path='/admin/class/extended-class' element={<ExtendedClass />} />
                    <Route path='/admin/class/add-extended-class' element={<AddExtendedClass />} />
                    <Route path='/admin/student/class-fee-details' element={<DemoUnavailable title='Class fee matrix is not in live Admin' description='Fee masters live under Finance. Use Admin Expenses / Account Head fee screens.' links={[{ to: '/admin/expenses', label: 'Open expenses workspace' }, { to: '/admin/dashboard', label: 'Admin dashboard' }]} />} />
                    <Route path='/admin/student/add-class-fee-details' element={<Navigate to='/admin/student/class-fee-details' replace />} />
                </>
            ) : null}

            {/* Front Office */}
            <Route path="/admin/front-office/admission-list" element={<AdmissionList />} />
            <Route path="/admin/front-office/admission-list/view/:id" element={<ViewAdmission />} />
            <Route path="/admin/front-office/admission-enquiry" element={<AdmissionEnquiry />} />
            <Route path="/admin/front-office/admission-enquiry/view/:id" element={<ViewAdmissionEnquiry />} />
            <Route path="/admin/front-office/view-admission-enquiry/:id" element={<ViewAdmissionEnquiry />} />
            {!live ? <Route path="/admin/front-office/teachers-list" element={<TeachersList />} /> : null}
            {!live ? <Route path="/admin/front-office/add-teacher" element={<AddTeacher />} /> : null}
            {!live ? <Route path="/admin/front-office/librarian-list" element={<LibrarianList />} /> : null}
            {!live ? <Route path="/admin/front-office/add-librarian" element={<AddLibrarian />} /> : null}
            {!live ? <Route path="/admin/front-office/driver-list" element={<DriverList />} /> : null}
            {!live ? <Route path="/admin/front-office/add-driver" element={<AddDriverList />} /> : null}

            {/* Attendance */}
            <Route path="/admin/attendance/students-list" element={isLiveApiEnabled() ? <AttendanceAndLeaveWorkspace defaultTab="overview" /> : <StudentsList />} />
            <Route path="/admin/attendance-and-leave" element={<AttendanceAndLeaveWorkspace defaultTab="overview" />} />
            <Route path="/admin/attendance/employees-list" element={<AttendanceAndLeaveWorkspace defaultTab="records" />} />
            <Route path="/admin/attendance/leave-request-list" element={<Navigate to='/admin/leave-request/my-requests' replace />} />
            <Route path="/admin/attendance/leave-request" element={<Navigate to='/admin/leave-request/my-requests' replace />} />

            {/* Class */}
            <Route path="/admin/academic/teacher-allocation" element={<TeacherAllocationList />} />
            <Route path="/admin/academic/teacher-allocation/allocate/:employeeId" element={<AllocateTeacher />} />
            <Route path="/admin/academic/teacher-allocation/view/:employeeId" element={<ViewTeacherAllocation />} />
            <Route path="/admin/academic/teacher-allocation/edit/:employeeId" element={<EditTeacherAllocation />} />
            <Route path="/admin/class/academic-years" element={<AcademicYears />} />
            <Route path="/admin/class/class-details" element={<ClassDetails />} />
            <Route path="/admin/class/add-class-details" element={<AddClassDetails />} />
            {!live ? <Route path="/admin/class/online-class" element={<OnlineClass />} /> : null}
            {!live ? <Route path="/admin/class/add-online-class" element={<AddOnlineClass />} /> : null}
            {!live ? <Route path="/admin/class/extended-class" element={<ExtendedClass />} /> : null}
            {!live ? <Route path="/admin/class/add-extended-class" element={<AddExtendedClass />} /> : null}
            <Route path="/admin/class/timetable-list" element={<TimeTable />} />
            <Route path="/admin/class/add-timetable" element={<AddTimeTable />} />
            {!live ? <Route path="/admin/class/subjects" element={<Subjects />} /> : null}
            <Route path="/admin/class/add-subjects" element={<AddSubjects />} />
            {!live ? <Route path="/admin/student-evaluation/report-cards" element={<ReportCardGenerator />} /> : null}

            {/* Library Details — live mode points Admin at librarian workspace SoT */}
            {live ? (
                <>
                    <Route path="/admin/library-details/book-list" element={<DemoUnavailable title='Use live library workspace' description='Admin library demo lists are not the campus SoT. Open the librarian portal modules or keep book inventory via ops library collections from that role.' links={[{ to: '/admin/dashboard', label: 'Admin dashboard' }]} />} />
                    <Route path="/admin/library-details/add-book" element={<Navigate to='/admin/library-details/book-list' replace />} />
                    <Route path="/admin/library-details/issued-book" element={<DemoUnavailable title='Use live issued-books flow' description='Issued books are managed live in the Librarian portal.' links={[{ to: '/admin/dashboard', label: 'Admin dashboard' }]} />} />
                    <Route path="/admin/library-details/add-issued-book" element={<Navigate to='/admin/library-details/issued-book' replace />} />
                </>
            ) : (
                <>
                    <Route path="/admin/library-details/book-list" element={<BookList />} />
                    <Route path="/admin/library-details/add-book" element={<AddBooks />} />
                    <Route path="/admin/library-details/issued-book" element={<IssuedBooks />} />
                    <Route path="/admin/library-details/add-issued-book" element={<AddIssueBook />} />
                </>
            )}

            {/* Student & User Management */}
            <Route path="/admin/user-management/student-database" element={<AdminStudentDatabaseList />} />
            <Route path="/admin/user-management/student-database/view/:id" element={<AdminViewStudentDatabase />} />
            <Route path="/admin/user-management/employee-database" element={<AdminEmployeeDatabaseList />} />
            <Route path="/admin/user-management/employee-database/view/:id" element={<AdminViewEmployeeDatabase />} />
            <Route path="/admin/student/student-details" element={<Navigate to="/admin/user-management/student-database" replace />} />
            {!live ? <Route path="/admin/student/class-fee-details" element={<ClassFeeDetails />} /> : null}
            {!live ? <Route path="/admin/student/add-class-fee-details" element={<AddClassFeeDetails />} /> : null}
            <Route path="/admin/student/parent-details" element={<Navigate to="/admin/user-management/student-database" replace />} />
            <Route path="/admin/student/student-transfer" element={<StudentTransfer />} />
            <Route path="/admin/student/add-student-transfer" element={<AddStudentTransfer />} />

            {/* Activities */}
            <Route path="/admin/activities" element={<CentralActivitiesWorkspace defaultCategory="all" roleKey="admin" />} />
            <Route path="/admin/activities/cultural-list" element={<CentralActivitiesWorkspace defaultCategory="cultural" roleKey="admin" />} />
            <Route path="/admin/activities/add-cultural" element={<AddActivityForm roleKey="admin" activityType="cultural" />} />
            <Route path="/admin/activities/view-cultural/:id" element={<ViewActivityPage roleKey="admin" activityType="cultural" />} />
            <Route path="/admin/activities/edit-cultural/:id" element={<AddActivityForm roleKey="admin" activityType="cultural" mode="edit" />} />
            <Route path="/admin/activities/sports-list" element={<CentralActivitiesWorkspace defaultCategory="sports" roleKey="admin" />} />
            <Route path="/admin/activities/add-sports" element={<AddActivityForm roleKey="admin" activityType="sports" />} />
            <Route path="/admin/activities/view-sports/:id" element={<ViewActivityPage roleKey="admin" activityType="sports" />} />
            <Route path="/admin/activities/edit-sports/:id" element={<AddActivityForm roleKey="admin" activityType="sports" mode="edit" />} />
            <Route path="/admin/activities/chess-result" element={<CentralActivitiesWorkspace defaultCategory="chess" roleKey="admin" />} />
            <Route path="/admin/activities/competitions-list" element={<CentralActivitiesWorkspace defaultCategory="competition" roleKey="admin" />} />
            <Route path="/admin/activities/add-competition" element={<AddActivityForm roleKey="admin" activityType="competition" />} />
            <Route path="/admin/activities/view-competition/:id" element={<ViewActivityPage roleKey="admin" activityType="competition" />} />
            <Route path="/admin/activities/edit-competition/:id" element={<AddActivityForm roleKey="admin" activityType="competition" mode="edit" />} />

            {/* Documents */}
            <Route path="/admin/documents/student-documents" element={<StudentDocuments />} />
            <Route path="/admin/documents/add-student-documents" element={<AddStudentDocuments />} />
            <Route path="/admin/documents/view-student-documents/:id" element={<ViewStudentDocuments />} />
            <Route path="/admin/documents/edit-student-documents/:id" element={<EditStudentDocuments />} />
            <Route path="/admin/documents/employee-documents" element={<EmployeeDocuments />} />
            <Route path="/admin/documents/add-employee-documents" element={<AddEmployeeDocuments />} />
            <Route path="/admin/documents/edit-employee-documents/:id" element={<EditEmployeeDocuments />} />

            {/* Transport */}
            {live ? (
                <>
                    <Route path="/admin/transport/vehicle-details" element={<LiveCollectionTabs title='Transport' description='Campus transport vehicles, routes, drivers and assignments.' tabs={TRANSPORT_TABS} />} />
                    <Route path="/admin/transport/add-vehicle-details" element={<Navigate to='/admin/transport/vehicle-details' replace />} />
                    <Route path="/admin/transport/route-details" element={<LiveCollectionTabs title='Transport routes' description='Live transport routes and related ops collections.' tabs={TRANSPORT_TABS} defaultTab='routes' />} />
                    <Route path="/admin/transport/add-route-details" element={<Navigate to='/admin/transport/route-details' replace />} />
                    <Route path='/admin/transport/route-data-list' element={<LiveCollectionTabs title='Transport route data' description='Live transport routes.' tabs={TRANSPORT_TABS} defaultTab='routes' />} />
                    <Route path='/admin/transport/assigned-route-list' element={<LiveCollectionTabs title='Student transport assignments' description='Live student-to-route assignments.' tabs={TRANSPORT_TABS} defaultTab='assignments' />} />
                    <Route path='/admin/transport/assign-route' element={<Navigate to='/admin/transport/assigned-route-list' replace />} />
                </>
            ) : (
                <>
                    <Route path="/admin/transport/vehicle-details" element={<VehicleDetailsList />} />
                    <Route path="/admin/transport/add-vehicle-details" element={<AddVehicleDetails />} />
                    <Route path="/admin/transport/route-details" element={<RouteDetailsList />} />
                    <Route path="/admin/transport/add-route-details" element={<AddRouteDetails />} />
                    <Route path='/admin/transport/route-data-list' element={<RouteDataList />} />
                    <Route path='/admin/transport/assigned-route-list' element={<AssignedRouteList />} />
                    <Route path='/admin/transport/assign-route' element={<AssignRoute />} />
                </>
            )}

            {/* Exam Details */}
            {!live ? <Route path='/admin/exam-details/exam-details-list' element={<ExamDetailsList />} /> : null}
            <Route path='/admin/exam-details/add-exam-details' element={<AddExamDetails />} />

            {/* Centralized Finance & Expenses Integration (Document 7: Finance owns ledgers, Admin owns governance) */}
            <Route path='/admin/expenses' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/approvals' element={<AdminExpensesWorkspace view='approvals' />} />
            <Route path='/admin/expenses/accounting' element={<Navigate to='/admin/expenses/accounting/day-book' replace />} />
            <Route path='/admin/expenses/accounting/:section' element={<AdminExpensesWorkspace view='accounting' />} />
            <Route path='/admin/expenses/payment-vouchers' element={<AdminExpensesWorkspace view='vouchers' />} />
            <Route path='/admin/expenses/salaries-list' element={<AdminExpensesWorkspace view='approvals' />} />
            <Route path='/admin/expenses/add-salaries-exp' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/hostel-list' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/add-hostel-exp' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/transport-list' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/add-transport-exp' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/library-list' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/add-library-exp' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/others-list' element={<Navigate to='/admin/expenses/approvals' replace />} />
            <Route path='/admin/expenses/add-others-exp' element={<Navigate to='/admin/expenses/approvals' replace />} />

            {/* Notifications & Announcements */}
            <Route path='/admin/notifications' element={<Notifications />} />
            <Route path='/admin/notification/exam-list' element={<Navigate to='/admin/notifications' replace />} />
            <Route path='/admin/notification/event-list' element={<Navigate to='/admin/notifications' replace />} />
            <Route path='/admin/announcement' element={<AnnouncementList />} />
            <Route path='/admin/announcement/add' element={<AddAnnouncement />} />
            <Route path='/admin/announcement/view/:id' element={<ViewAnnouncement />} />

            {/* TC Request Approval */}
            <Route path='/admin/tc-request-approval' element={<TcRequestApprovalList />} />
            <Route path='/admin/tc-request-approval/view/:id' element={<ViewTcRequestApproval />} />

            {/* Task Management */}
            {TaskManagementRoutes({ basePath: '/admin' })}

            {/* Leave Request — declare BEFORE EnterpriseOperationsRoutes so live ReceivedLeave
                is not shadowed by the enterprise AttendanceAndLeaveWorkspace leave stubs. */}
            <Route path='/admin/leave-request/my-requests' element={<AttendanceAndLeaveWorkspace defaultTab="my-leaves" />} />
            <Route path='/admin/leave-request/my-requests/add' element={<AddLeaveRequest />} />
            <Route path='/admin/leave-request/my-requests/view/:id' element={<ViewMyLeaveRequest />} />
            <Route path='/admin/leave-request/received' element={<ReceivedLeaveRequests />} />
            <Route path='/admin/leave-request/received/view/:id' element={<ViewReceivedLeaveRequest />} />

            {/* Enterprise Functional Operations (Stores, Gate Pass, File Room, Ticketing, Monitoring, Lost & Found) */}
            {EnterpriseOperationsRoutes({ basePath: '/admin', role: 'admin' })}

            {/* Academic Calendar */}
            <Route path='/admin/academic-calendar' element={<AcademicCalendar />} />

            {/* Communication */}
            <Route path='/admin/communication' element={<Navigate to='/admin/communication/inbox' replace />} />
            <Route path='/admin/communication/inbox' element={<CommunicationInbox />} />
            <Route path='/admin/communication/inbox/:conversationId' element={<CommunicationInbox />} />
            <Route path='/admin/communication/direct-messages' element={<RedirectLegacyDirectMessages inboxBase='/admin/communication/inbox' />} />
            <Route path='/admin/communication/direct-messages/:conversationId' element={<RedirectLegacyDirectMessages inboxBase='/admin/communication/inbox' />} />

            {/* Escalation Management */}
            <Route path='/admin/escalation-management' element={<EscalationList />} />
            <Route path='/admin/escalation-management/add-escalation' element={<AddEscalation />} />
            <Route path='/admin/escalation-management/view/:id' element={<ViewEscalation />} />

            {/* RBAC */}
            <Route path='/admin/rbac/user-creation' element={<UserCreationPage />} />
            <Route path='/admin/rbac/user-creation/add' element={<CreateUserPage />} />
            <Route path='/admin/rbac/roles' element={<RolesPage />} />
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </ReactRoutes>
    )
}

export default AdminRoutes
