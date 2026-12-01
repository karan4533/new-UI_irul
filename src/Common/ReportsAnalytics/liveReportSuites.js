/**
 * Live report suites for the Institutional Reports & Analytics workspace.
 *
 * Each report reads the same FastAPI-backed services the role's own pages use and flattens the records into
 * the workspace's table shape ({ col1..col6, status, date }). Nothing here is sample data: when a service
 * fails the loader returns the server error so the table can say so instead of showing made-up rows.
 */
import { proService } from '../../services/modules/proService.js'
import { cctvService } from '../../services/modules/cctvService.js'

const day = (value) => {
    const text = String(value || '').trim()
    return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : ''
}
const text = (value, fallback = '—') => {
    const out = value === null || value === undefined ? '' : String(value).trim()
    return out || fallback
}
const money = (value) => `₹ ${Number(value || 0).toLocaleString('en-IN')}`
const daysUntil = (value) => {
    const date = day(value)
    if (!date) return '—'
    const diff = Math.round((new Date(`${date}T00:00:00`) - new Date(new Date().toDateString())) / 86400000)
    if (Number.isNaN(diff)) return '—'
    return diff < 0 ? `${Math.abs(diff)} days overdue` : `${diff} days left`
}

/** Wrap a service call: returns { success, rows } or { success:false, error }. */
const rowsFrom = async (load, mapRow) => {
    const res = await load()
    if (!res?.success || !Array.isArray(res.data)) {
        return { success: false, rows: [], error: typeof res?.error === 'string' ? res.error : 'Could not load this report.' }
    }
    return { success: true, rows: res.data.map(mapRow) }
}

const PRO_SUITE = {
    key: 'pro',
    category: 'Government & Statutory Compliance',
    reports: [
        {
            id: 'pro-correspondence',
            name: 'Government Correspondence Register',
            desc: 'Inward / outward letters with statutory deadlines and compliance status',
            columns: ['Reference & Subject', 'Government Department', 'Direction', 'Statutory Deadline', 'Escalation', 'Authority Officer', 'Compliance Status', 'Date'],
            load: () =>
                rowsFrom(() => proService.getCorrespondence(), (c) => ({
                    col1: `${text(c.referenceNumber, c.id)} — ${text(c.subject)}`,
                    col2: text(c.governmentDepartment),
                    col3: text(c.direction),
                    col4: text(c.statutoryDeadline),
                    col5: text(c.escalationLevel),
                    col6: text(c.authorityOfficer),
                    status: text(c.complianceStatus),
                    date: day(c.receivedOrDispatchedDate),
                })),
        },
        {
            id: 'pro-permits',
            name: 'Permits, NOCs & Licenses Expiry',
            desc: 'Validity windows and renewal pressure for every statutory permit',
            columns: ['Permit Type', 'Permit Number', 'Issuing Authority', 'Expiry Date', 'Time To Expiry', 'File Room Ref', 'Status', 'Issue Date'],
            load: () =>
                rowsFrom(() => proService.getPermits(), (p) => ({
                    col1: text(p.permitType),
                    col2: text(p.permitNumber),
                    col3: text(p.issuingAuthority),
                    col4: text(p.expiryDate),
                    col5: daysUntil(p.expiryDate),
                    col6: text(p.physicalFileRef),
                    status: text(p.status),
                    date: day(p.issueDate),
                })),
        },
        {
            id: 'pro-affiliations',
            name: 'Board Affiliation & Recognition Validity',
            desc: 'Affiliation codes, sanctioned grades, renewal dues and condition compliance',
            columns: ['Board / Authority', 'Affiliation Code', 'Sanctioned Grades', 'Valid Until', 'Conditions Complied', 'Renewal Due', 'Status', 'Valid From'],
            load: () =>
                rowsFrom(() => proService.getAffiliations(), (a) => {
                    const conditions = Array.isArray(a.conditionsCompliance) ? a.conditionsCompliance : []
                    const complied = conditions.filter((c) => String(c.status).toLowerCase().startsWith('complied')).length
                    return {
                        col1: text(a.boardAuthority),
                        col2: text(a.affiliationCode),
                        col3: text(a.sanctionedGrades),
                        col4: text(a.validityEndDate),
                        col5: conditions.length ? `${complied} of ${conditions.length}` : 'None tracked',
                        col6: text(a.renewalDueDate),
                        status: text(a.status),
                        date: day(a.validityStartDate),
                    }
                }),
        },
        {
            id: 'pro-inspections',
            name: 'Regulatory Inspection Log',
            desc: 'Government inspections, deficiencies noted and compliance submission deadlines',
            columns: ['Inspecting Body', 'Purpose', 'Officials', 'Deficiencies Noted', 'Compliance Deadline', 'Report', 'Status', 'Inspection Date'],
            load: () =>
                rowsFrom(() => proService.getInspections(), (i) => ({
                    col1: text(i.inspectingBody),
                    col2: text(i.purpose),
                    col3: text(i.inspectingOfficials),
                    col4: text(i.deficienciesNoted, 'None recorded'),
                    col5: text(i.complianceSubmissionDeadline),
                    col6: i.reportAttachmentUrl ? 'Attached' : 'Not attached',
                    status: text(i.status),
                    date: day(i.inspectionDate),
                })),
        },
        {
            id: 'pro-challans',
            name: 'Statutory Fee & Treasury Challans',
            desc: 'Challans paid to government treasuries and their Finance verification',
            columns: ['Challan Number', 'Statutory Purpose', 'Issuing Department', 'Amount', 'Finance Voucher', 'Verified By', 'Verification Status', 'Payment Date'],
            load: () =>
                rowsFrom(() => proService.getChallans(), (c) => ({
                    col1: text(c.challanNumber),
                    col2: text(c.statutoryPurpose),
                    col3: text(c.issuingDepartment),
                    col4: money(c.amount),
                    col5: text(c.linkedFinanceVoucherId),
                    col6: text(c.verifiedBy, 'Awaiting Finance'),
                    status: text(c.verificationStatus),
                    date: day(c.paymentDate),
                })),
        },
        {
            id: 'pro-daily-updates',
            name: 'PRO Daily Work Updates',
            desc: 'Authority visits, licensing matters handled and follow-ups pending',
            columns: ['PRO Officer', 'Authorities Visited', 'Licensing Matter', 'Documents Handled', 'Next Follow-up', 'Remarks', 'Status', 'Date'],
            load: () =>
                rowsFrom(() => proService.getDailyWorkUpdates(), (u) => ({
                    col1: text(u.officerName),
                    col2: Array.isArray(u.authoritiesVisited) ? text(u.authoritiesVisited.join(', ')) : text(u.authoritiesVisited),
                    col3: text(u.licensingMatter),
                    col4: text(u.documentsHandled),
                    col5: text(u.nextFollowUpDate),
                    col6: text(u.remarks),
                    status: text(u.status),
                    date: day(u.date),
                })),
        },
        {
            id: 'pro-erp-handovers',
            name: 'ERP Data Handover Batches',
            desc: 'Batches the PRO team handed to the ERP team and their import status',
            columns: ['Batch', 'Data Category', 'Handed Over By', 'Received By', 'Records', 'Remarks', 'Status', 'Date'],
            load: () =>
                rowsFrom(() => proService.getErpHandovers(), (h) => ({
                    col1: text(h.batchId, h.id),
                    col2: text(h.dataCategory),
                    col3: text(h.handoverBy),
                    col4: text(h.receivedBy),
                    col5: text(h.recordCount),
                    col6: text(h.remarks),
                    status: text(h.status),
                    date: day(h.date),
                })),
        },
    ],
}

const CCTV_SUITE = {
    key: 'cctv',
    category: 'Surveillance & Security Operations',
    reports: [
        {
            id: 'cctv-cameras',
            name: 'Camera Inventory & Health',
            desc: 'Every registered camera with its zone, NVR channel and current status',
            columns: ['Camera', 'Zone', 'Type', 'IP Address', 'NVR Channel', 'Retention (days)', 'Status', 'Registered'],
            load: () =>
                rowsFrom(() => cctvService.getCameras(), (c) => ({
                    col1: `${text(c.id)} — ${text(c.name)}`,
                    col2: text(c.zone),
                    col3: text(c.cameraType),
                    col4: text(c.ipAddress),
                    col5: text(c.nvrChannel),
                    col6: text(c.storageRetentionDays),
                    status: text(c.currentStatus),
                    date: day(c._createdAt || c.createdAt),
                })),
        },
        {
            id: 'cctv-shift-checks',
            name: 'Shift Operational Checks',
            desc: 'Per-shift camera telemetry, NVR storage health and anomalies',
            columns: ['Shift', 'Inspector', 'Online', 'Offline', 'Under Maintenance', 'NVR Buffer Health', 'Status', 'Date'],
            load: () =>
                rowsFrom(() => cctvService.getDailyChecks(), (c) => ({
                    col1: text(c.shift),
                    col2: text(c.inspectorName),
                    col3: text(c.onlineCount),
                    col4: text(c.offlineCount),
                    col5: text(c.underMaintenanceCount),
                    col6: text(c.nvrStorageBufferHealth),
                    status: text(c.status),
                    date: day(c.checkDate),
                })),
        },
        {
            id: 'cctv-footage',
            name: 'Footage Requisitions & Approvals',
            desc: 'Requisitions, approval stage and clip delivery status',
            columns: ['Requisition', 'Requester', 'Department', 'Reason', 'Cameras', 'Clip Delivery', 'Approval Stage', 'Incident Date'],
            load: () =>
                rowsFrom(() => cctvService.getFootageRequests(), (r) => ({
                    col1: `${text(r.id)}${r.isSensitive ? ' (Sensitive)' : ''}`,
                    col2: text(r.requesterName),
                    col3: text(r.department),
                    col4: text(r.reasonCategory),
                    col5: Array.isArray(r.cameraIds) ? text(r.cameraIds.join(', ')) : text(r.cameraIds),
                    col6: r.clipDelivery ? 'Delivered' : 'Not delivered',
                    status: text(r.currentApprovalTier),
                    date: day(r.incidentDate),
                })),
        },
        {
            id: 'cctv-issues',
            name: 'Surveillance Issue Register',
            desc: 'Camera and NVR defects, severity and rectification progress',
            columns: ['Issue', 'Asset', 'Zone', 'Defect', 'Severity', 'Assigned Technician', 'Status', 'Date'],
            load: () =>
                rowsFrom(() => cctvService.getIssues(), (i) => ({
                    col1: text(i.id),
                    col2: `${text(i.assetId, '')} ${text(i.assetName, '')}`.trim() || '—',
                    col3: text(i.zone),
                    col4: text(i.defectCategory),
                    col5: text(i.severity),
                    col6: text(i.assignedTechnician, 'Unassigned'),
                    status: text(i.status),
                    date: day(i.date),
                })),
        },
        {
            id: 'cctv-late-arrivals',
            name: 'Teachers Late Arrival Log',
            desc: 'Gate-camera verified late arrivals by teacher and department',
            columns: ['Teacher', 'Department', 'Shift In', 'Actual Arrival', 'Late (mins)', 'Gate / Camera', 'Status', 'Date'],
            load: () =>
                rowsFrom(() => cctvService.getTeachersLateReports(), (t) => ({
                    col1: text(t.teacherName),
                    col2: text(t.department),
                    col3: text(t.shiftInTime),
                    col4: text(t.actualArrivalTime),
                    col5: text(t.lateMinutes),
                    col6: `${text(t.gateNo, '')} ${t.cameraId ? `(${t.cameraId})` : ''}`.trim() || '—',
                    status: text(t.status),
                    date: day(t.date),
                })),
        },
        {
            id: 'cctv-bus-last-drop',
            name: 'Bus Last Drop Verification',
            desc: 'Evening dispersal and empty-bus verification per bus',
            columns: ['Bus', 'Route', 'Driver', 'Students Dropped', 'Last Stop', 'Actual Drop Time', 'Empty Bus Check', 'Date'],
            load: () =>
                rowsFrom(() => cctvService.getBusLastDrops(), (b) => ({
                    col1: text(b.busNo),
                    col2: text(b.routeNo),
                    col3: text(b.driverName),
                    col4: text(b.totalStudentsDropped),
                    col5: text(b.lastStopName),
                    col6: text(b.actualDropTime),
                    status: b.emptyBusVerified ? 'Verified' : 'Pending',
                    date: day(b.date),
                })),
        },
        {
            id: 'cctv-gps-halts',
            name: 'GPS Halts & Delays',
            desc: 'Unscheduled bus halts, delay reasons and speed alerts',
            columns: ['Bus', 'Route', 'Driver', 'Halt Location', 'Halt (mins)', 'Delay Reason', 'Acknowledgement', 'Date'],
            load: () =>
                rowsFrom(() => cctvService.getGpsHalts(), (h) => ({
                    col1: `${text(h.busNo)}${h.speedAlert ? ' (Speed alert)' : ''}`,
                    col2: text(h.routeCode),
                    col3: text(h.driverName),
                    col4: text(h.haltLocation),
                    col5: text(h.haltDurationMinutes),
                    col6: text(h.delayReason),
                    status: h.acknowledged ? 'Acknowledged' : 'Open',
                    date: day(h.date),
                })),
        },
        {
            id: 'cctv-bus-cameras',
            name: 'In-Bus Camera Audits',
            desc: 'Front / cabin / rear camera health and recording status per bus',
            columns: ['Bus', 'Front Camera', 'Cabin Camera', 'Rear Camera', 'Recording Health', 'Inspector', 'Incident', 'Date'],
            load: () =>
                rowsFrom(() => cctvService.getBusCameraAudits(), (a) => ({
                    col1: text(a.busNo),
                    col2: text(a.frontCameraStatus),
                    col3: text(a.cabinCameraStatus),
                    col4: text(a.rearCameraStatus),
                    col5: text(a.recordingHealth),
                    col6: text(a.inspectorName),
                    status: a.incidentReported ? 'Incident reported' : 'Normal',
                    date: day(a.date),
                })),
        },
        {
            id: 'cctv-pa',
            name: 'PA Announcement Log',
            desc: 'Announcements logged by category, zones and authorisation',
            columns: ['Category', 'Message', 'Zones', 'Announced By', 'Authorised By', 'Time', 'Priority', 'Date'],
            load: () =>
                rowsFrom(() => cctvService.getPaAnnouncements(), (a) => ({
                    col1: text(a.category),
                    col2: text(a.message),
                    col3: Array.isArray(a.targetZones) ? text(a.targetZones.join(', ')) : text(a.targetZones),
                    col4: text(a.announcedBy),
                    col5: text(a.authorizedBy),
                    col6: text(a.time),
                    status: a.isEmergency ? 'Emergency' : 'Routine',
                    date: day(a.date),
                })),
        },
        {
            id: 'cctv-retention',
            name: 'Retention & Purge Audit',
            desc: 'Footage purge cycles, shielded evidence and executive certification',
            columns: ['Purge Cycle', 'Policy', 'Range Purged', 'Cameras Cleaned', 'Storage Recycled', 'Clips Shielded', 'Status', 'Purge Date'],
            load: () =>
                rowsFrom(() => cctvService.getRetentionLogs(), (p) => ({
                    col1: text(p.id),
                    col2: text(p.retentionPolicy),
                    col3: text(p.purgedTimeRange),
                    col4: text(p.totalCamerasPurged),
                    col5: text(p.storageFreedTB),
                    col6: text(p.markedFootageExempted),
                    status: text(p.status),
                    date: day(p.purgeDate),
                })),
        },
    ],
}

/** Roles that already have real report sources. Every other role shows an honest "not connected" state in live mode. */
export const LIVE_REPORT_SUITES = {
    pro: PRO_SUITE,
    cctv: CCTV_SUITE,
}

export const getLiveSuiteForRole = (roleKey) => LIVE_REPORT_SUITES[String(roleKey || '').toLowerCase()] || null
