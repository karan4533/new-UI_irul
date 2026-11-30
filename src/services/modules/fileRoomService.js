/**
 * Physical File Room & Archives Domain Service (live).
 *
 * Every record is stored in a FastAPI ops collection and saved one record at a time
 * (PUT /api/v1/ops/{collection}/items/{id}), so two custodians editing different files never
 * overwrite each other.
 *
 *   fileroom-register     files (recordKind "file") and inward deposits (recordKind "inward")
 *   fileroom-issues       outward checkouts / returns
 *   fileroom-requisitions access requisitions and their department / MD approvals
 *   fileroom-disposals    archival disposals and certificates
 *   fileroom-activities   movement & audit trail
 *
 * These collections match the File Room workspace (Common/FileRoom/fileRoomData.js), so both
 * screens read and write the same registers.
 *
 * Live mode only. With VITE_USE_MOCK=true every method returns an error instead of demo data.
 */

import { apiClient } from '../api/apiClient.js';
import { isLiveApiEnabled } from '../api/tokenStore.js';
import { generateUniqueId, validateRequired, createStorageLocation, CONFIDENTIALITY_TIERS } from '../models/index.js';
import { createSuccessResponse, createErrorResponse } from '../api/responseEnvelope.js';

const OPS = '/api/v1/ops';
const REGISTER = 'fileroom-register';
const ISSUES = 'fileroom-issues';
const REQUISITIONS = 'fileroom-requisitions';
const DISPOSALS = 'fileroom-disposals';
const ACTIVITIES = 'fileroom-activities';

const FILE_KIND = 'file';
const INWARD_KIND = 'inward';

const LIVE_OFF = 'Live API is disabled. Set VITE_USE_MOCK=false and VITE_API_BASE_URL.';

const STUDENT_STAFF_CATEGORIES = [
  'Student Academic & Cumulative Records',
  'Student Transfer Certificates (TC) & Clearance Stubs',
  'Staff Dossiers, Service Books & Police Verifications',
];

const today = () => new Date().toISOString().split('T')[0];

const stripMeta = (row) => {
  const next = {};
  Object.keys(row || {}).forEach((key) => {
    if (!key.startsWith('_')) next[key] = row[key];
  });
  return next;
};

const errorText = (res, fallback) => (res && typeof res.error === 'string' && res.error ? res.error : fallback);

/** Live rows of one collection, optionally filtered. */
async function listRows(collection, predicate = () => true, label = collection) {
  if (!isLiveApiEnabled()) return createErrorResponse(LIVE_OFF, []);
  const res = await apiClient.get(`${OPS}/${collection}`, { skipMock: true });
  if (!res || !res.success) return createErrorResponse(errorText(res, `Could not load ${label}.`), []);
  const rows = (Array.isArray(res.data) ? res.data : []).filter(predicate);
  return createSuccessResponse(rows, { total: rows.length });
}

/** Save one record (create or replace). Returns the saved row as the server stored it. */
async function saveRow(collection, row, label = collection) {
  if (!isLiveApiEnabled()) return createErrorResponse(LIVE_OFF);
  const id = String(row.id || '');
  if (!id) return createErrorResponse(`A ${label} id is required.`);
  const res = await apiClient.put(`${OPS}/${collection}/items/${encodeURIComponent(id)}`, stripMeta(row), { skipMock: true });
  if (!res || !res.success) return createErrorResponse(errorText(res, `Could not save ${label}.`));
  return createSuccessResponse(res.data || row);
}

async function deleteRow(collection, id, label = collection) {
  if (!isLiveApiEnabled()) return createErrorResponse(LIVE_OFF);
  const res = await apiClient.delete(`${OPS}/${collection}/items/${encodeURIComponent(id)}`, { skipMock: true });
  if (!res || !res.success) return createErrorResponse(errorText(res, `Could not delete ${label}.`));
  return createSuccessResponse(res.data || { deleted: true, id });
}

const isFile = (row) => row?.recordKind === FILE_KIND;
const isInward = (row) => row?.recordKind === INWARD_KIND;

/** Fetch the file master rows (kind "file"). */
async function loadFiles() {
  return listRows(REGISTER, isFile, 'file register');
}

async function findFile(id) {
  const res = await loadFiles();
  if (!res.success) return { error: res.error };
  const file = res.data.find((f) => String(f.id) === String(id) || f.fileRefNo === id);
  return file ? { file, all: res.data } : { error: `File ${id} not found.` };
}

/** Best-effort audit trail entry. Never blocks or fails the action that triggered it. */
async function recordActivity(activity = {}) {
  const row = {
    id: generateUniqueId('ACT-FLR'),
    timestamp: new Date().toISOString(),
    action: activity.action || 'FILE_OPERATION',
    fileRefNo: activity.fileRefNo || 'GENERAL',
    fileName: activity.fileName || 'Archive Record',
    actor: activity.actor || 'Custodian',
    recipientName: activity.recipientName || '',
    department: activity.department || 'Administration',
    movementPath: activity.movementPath || '',
    details: activity.details || '',
  };
  try {
    await saveRow(ACTIVITIES, row, 'activity');
  } catch (err) {
    console.warn('File room activity not recorded:', err);
  }
  return row;
}

const filterByDate = (files, params) => {
  let next = files;
  if (params.fromDate || params.toDate) {
    next = next.filter((f) => {
      const fileDate = f.accessionDate || f.lastMovementDate || f.createdAt?.split('T')[0] || '';
      if (!fileDate) return true;
      if (params.fromDate && fileDate < params.fromDate) return false;
      if (params.toDate && fileDate > params.toDate) return false;
      return true;
    });
  }
  if (params.accessionDate) {
    next = next.filter((f) => (f.accessionDate || f.lastMovementDate || f.createdAt?.split('T')[0] || '') === params.accessionDate);
  }
  if (params.excludeStudentStaff) {
    next = next.filter((f) => !STUDENT_STAFF_CATEGORIES.includes(f.category));
  }
  return next;
};

const byNewest = (field) => (a, b) => String(b[field] || '').localeCompare(String(a[field] || ''));

export const fileRoomService = {
  // ==========================================================================
  // 1. FILE MASTER REPOSITORY
  // ==========================================================================

  async getFiles(params = {}) {
    const res = await loadFiles();
    if (!res.success) return res;
    const files = filterByDate(res.data, params);
    return createSuccessResponse(files, { total: files.length });
  },

  async getFileById(id) {
    const found = await findFile(id);
    if (found.error) return createErrorResponse(found.error);
    return createSuccessResponse(found.file);
  },

  /** Accession a physical file into master custody. */
  async registerFile(fileData = {}) {
    const validation = validateRequired(fileData, ['fileRefNo', 'fileName', 'category', 'ownerDepartment']);
    if (!validation.valid) return createErrorResponse(validation.errors);

    const now = new Date().toISOString();
    const row = {
      ...fileData,
      id: fileData.id || generateUniqueId('FILE'),
      recordKind: FILE_KIND,
      storageLocation: createStorageLocation(fileData.storageLocation || {}),
      confidentiality: fileData.confidentiality || CONFIDENTIALITY_TIERS.STANDARD,
      currentLocationStatus: fileData.currentLocationStatus || 'In File Room',
      accessionDate: fileData.accessionDate || today(),
      lastMovementDate: today(),
      isReturnable: fileData.isReturnable ?? 'Returnable',
      attachment: fileData.attachment || null,
      heldByUserId: null,
      heldByUserName: null,
      heldByUserDept: null,
      createdAt: now,
      updatedAt: now,
    };
    const res = await saveRow(REGISTER, row, 'file');
    if (res.success) {
      recordActivity({
        action: 'FILE_REGISTERED',
        fileRefNo: res.data.fileRefNo,
        fileName: res.data.fileName,
        actor: fileData.registeredBy || 'File Room Custodian',
        recipientName: 'File Room Archive',
        department: res.data.ownerDepartment,
        movementPath: `Accessioned → ${res.data.storageLocation?.rackNo || 'Rack'}, ${res.data.storageLocation?.shelfNo || 'Shelf'}`,
        details: `Physical file accessioned into ${res.data.storageLocation?.rackNo || 'Rack'}, ${res.data.storageLocation?.shelfNo || 'Shelf'}.`,
      });
    }
    return res;
  },

  async updateFile(id, fileData = {}) {
    const found = await findFile(id);
    if (found.error) return createErrorResponse(found.error);
    const merged = {
      ...found.file,
      ...fileData,
      id: found.file.id,
      recordKind: FILE_KIND,
      storageLocation: fileData.storageLocation ? createStorageLocation(fileData.storageLocation) : found.file.storageLocation,
      updatedAt: new Date().toISOString(),
    };
    const res = await saveRow(REGISTER, merged, 'file');
    if (res.success) {
      recordActivity({
        action: 'FILE_UPDATED',
        fileRefNo: res.data.fileRefNo,
        fileName: res.data.fileName,
        actor: fileData.updatedBy || 'File Room Custodian',
        department: res.data.ownerDepartment,
        details: 'File metadata updated.',
      });
    }
    return res;
  },

  /** Rename a file and keep open checkouts showing the new title. */
  async renameFile(id, newFileName) {
    if (!newFileName || typeof newFileName !== 'string' || newFileName.trim().length < 3) {
      return createErrorResponse('File name must be at least 3 characters.');
    }
    const trimmed = newFileName.trim();
    const found = await findFile(id);
    if (found.error) return createErrorResponse(found.error);
    const oldName = found.file.fileName;

    const saved = await saveRow(REGISTER, { ...found.file, fileName: trimmed, updatedAt: new Date().toISOString() }, 'file');
    if (!saved.success) return saved;

    const issues = await listRows(ISSUES, (issue) => String(issue.fileId) === String(found.file.id) || issue.fileRefNo === found.file.fileRefNo, 'checkouts');
    if (issues.success) {
      for (const issue of issues.data) {
        await saveRow(ISSUES, { ...issue, fileName: trimmed }, 'checkout');
      }
    }

    recordActivity({
      action: 'FILE_RENAMED',
      fileRefNo: found.file.fileRefNo,
      fileName: trimmed,
      actor: 'File Room Custodian',
      department: found.file.ownerDepartment,
      details: `Renamed from "${oldName}" to "${trimmed}".`,
    });
    return createSuccessResponse(saved.data);
  },

  async deleteFile(id) {
    const found = await findFile(id);
    if (found.error) return createErrorResponse(found.error);
    return deleteRow(REGISTER, found.file.id, 'file');
  },

  // ==========================================================================
  // 2. INWARD COURIER / DEPOSIT REGISTER
  // ==========================================================================

  async getInwardRegister() {
    const res = await listRows(REGISTER, isInward, 'inward register');
    if (!res.success) return res;
    const rows = [...res.data].sort(byNewest('inwardDate'));
    return createSuccessResponse(rows, { total: rows.length });
  },

  async logInward(inwardData = {}) {
    const validation = validateRequired(inwardData, ['fileName', 'receivedFrom', 'department', 'receivedByCustodian']);
    if (!validation.valid) return createErrorResponse(validation.errors);

    const row = {
      ...inwardData,
      id: generateUniqueId('INW'),
      recordKind: INWARD_KIND,
      inwardDate: inwardData.inwardDate || new Date().toISOString(),
      documentCount: Number(inwardData.documentCount) || 1,
      physicalCondition: inwardData.physicalCondition || 'Good',
    };
    const res = await saveRow(REGISTER, row, 'inward deposit');
    if (res.success) {
      recordActivity({
        action: 'INWARD_DEPOSIT',
        fileRefNo: res.data.fileRefNo || res.data.id,
        fileName: res.data.fileName,
        actor: res.data.receivedByCustodian,
        department: res.data.department,
        details: `Received from ${res.data.receivedFrom}. Condition: ${res.data.physicalCondition}.`,
      });
    }
    return res;
  },

  // ==========================================================================
  // 3. OUTWARD CHECKOUT & BORROWING WORKFLOW
  // ==========================================================================

  async getOutwardRegister() {
    const res = await listRows(ISSUES, () => true, 'checkout register');
    if (!res.success) return res;
    const rows = [...res.data].sort(byNewest('issueDate'));
    return createSuccessResponse(rows, { total: rows.length });
  },

  /** Issue a file to a borrower (returnable) or dispatch it permanently (non-returnable). */
  async requestCheckout(data = {}) {
    const checkoutData = {
      ...data,
      requestedById: data.requestedById || data.borrowerId || data.requestedByName || 'STAFF-001',
      requestedByName: data.requestedByName || data.borrowerName,
    };
    const validation = validateRequired(checkoutData, ['fileId', 'requestedById', 'requestedByName', 'purpose']);
    if (!validation.valid) return createErrorResponse(validation.errors);

    const found = await findFile(data.fileId);
    if (found.error) return createErrorResponse(found.error);
    if (found.file.currentLocationStatus !== 'In File Room') {
      return createErrorResponse(`File ${found.file.fileRefNo} is not in the File Room (${found.file.currentLocationStatus}).`);
    }
    if (
      found.file.confidentiality === CONFIDENTIALITY_TIERS.STRICTLY_CONFIDENTIAL
      && data.approvalRole !== 'director'
      && data.approvalRole !== 'superadmin'
    ) {
      return createErrorResponse('Strictly Confidential files require explicit Managing Director (MD) sign-off before release.');
    }

    const isNonReturnable = data.isReturnable === 'Non-Returnable' || data.isReturnable === false;
    const now = new Date().toISOString();
    const issue = {
      id: generateUniqueId('ISS-FILE'),
      fileId: found.file.id,
      fileRefNo: found.file.fileRefNo,
      fileName: found.file.fileName,
      category: found.file.category,
      confidentiality: found.file.confidentiality,
      requestedById: checkoutData.requestedById,
      requestedByName: checkoutData.requestedByName,
      department: data.department || found.file.ownerDepartment,
      purpose: data.purpose,
      issueDate: today(),
      expectedReturnDate: isNonReturnable ? null : data.expectedReturnDate || null,
      actualReturnDate: null,
      isReturnable: isNonReturnable ? 'Non-Returnable' : 'Returnable',
      status: isNonReturnable ? 'Dispatched / Non-Returnable' : 'Issued',
      departmentHeadApprover: data.departmentHeadApprover || 'Department Head',
      departmentHeadApprovalStatus: data.departmentHeadApprovalStatus || 'Approved',
      acknowledgementAttachment: data.acknowledgementAttachment || null,
      approvalRole: data.approvalRole || null,
      createdAt: now,
    };
    const savedIssue = await saveRow(ISSUES, issue, 'checkout');
    if (!savedIssue.success) return savedIssue;

    const savedFile = await saveRow(
      REGISTER,
      {
        ...found.file,
        currentLocationStatus: isNonReturnable ? 'Dispatched / Non-Returnable' : 'Checked Out / Issued',
        heldByUserId: isNonReturnable ? null : checkoutData.requestedById,
        heldByUserName: isNonReturnable ? null : checkoutData.requestedByName,
        heldByUserDept: isNonReturnable ? null : issue.department,
        lastMovementDate: today(),
        updatedAt: now,
      },
      'file',
    );

    recordActivity({
      action: 'FILE_CHECKOUT',
      fileRefNo: found.file.fileRefNo,
      fileName: found.file.fileName,
      actor: checkoutData.requestedByName,
      recipientName: checkoutData.requestedByName,
      department: issue.department,
      movementPath: `${found.file.storageLocation?.rackNo || 'Archive'}, ${found.file.storageLocation?.shelfNo || 'Shelf'} → ${issue.department}`,
      details: isNonReturnable
        ? `Dispatched as Non-Returnable permanent issue to ${checkoutData.requestedByName}.`
        : `Issued to ${checkoutData.requestedByName}. Due: ${data.expectedReturnDate || '7 Days'}.`,
    });
    return createSuccessResponse({ issueRecord: savedIssue.data, file: savedFile.success ? savedFile.data : found.file });
  },

  /** Record a return: the issue is closed and the file goes back to the archive. */
  async returnPhysicalFile(issueId, data = {}) {
    const issues = await listRows(ISSUES, () => true, 'checkout register');
    if (!issues.success) return issues;
    const issue = issues.data.find((row) => String(row.id) === String(issueId));
    if (!issue) return createErrorResponse(`Checkout ${issueId} not found.`);
    if (issue.actualReturnDate) return createErrorResponse(`${issue.fileRefNo} was already returned.`);

    const now = new Date().toISOString();
    const savedIssue = await saveRow(
      ISSUES,
      {
        ...issue,
        status: 'Returned',
        actualReturnDate: data.actualReturnDate || now,
        returnCondition: data.returnCondition || 'Good',
        custodianInspectionNotes: data.custodianInspectionNotes || '',
        updatedAt: now,
      },
      'checkout',
    );
    if (!savedIssue.success) return savedIssue;

    const found = await findFile(issue.fileId || issue.fileRefNo);
    let savedFile = null;
    if (!found.error) {
      const restored = await saveRow(
        REGISTER,
        {
          ...found.file,
          currentLocationStatus: 'In File Room',
          heldByUserId: null,
          heldByUserName: null,
          heldByUserDept: null,
          lastMovementDate: today(),
          updatedAt: now,
        },
        'file',
      );
      savedFile = restored.success ? restored.data : null;
    }

    recordActivity({
      action: 'FILE_RETURNED',
      fileRefNo: issue.fileRefNo,
      fileName: issue.fileName,
      actor: data.returnedBy || 'File Room Custodian',
      recipientName: issue.requestedByName || 'File Room Custodian',
      department: issue.department,
      movementPath: `${issue.department} → File Room Archive`,
      details: `Restored to archive. Condition: ${data.returnCondition || 'Good'}.`,
    });
    return createSuccessResponse({ issue: savedIssue.data, file: savedFile });
  },

  /** Active checkouts past their expected return date. */
  async checkOverdueFiles() {
    const res = await this.getOutwardRegister();
    if (!res.success) return res;
    const today0 = today();
    const overdueIssues = res.data
      .filter((issue) => !(issue.isReturnable === 'Non-Returnable' || issue.status === 'Dispatched / Non-Returnable'))
      .filter((issue) => !issue.actualReturnDate && issue.expectedReturnDate && issue.expectedReturnDate < today0)
      .map((issue) => ({ ...issue, status: 'Overdue' }));
    return createSuccessResponse(overdueIssues, { total: overdueIssues.length });
  },

  // ==========================================================================
  // 4. ACCESS REQUISITIONS & MULTI-STAGE APPROVALS
  // ==========================================================================

  async getAccessRequests(params = {}) {
    const res = await listRows(REQUISITIONS, () => true, 'access requisitions');
    if (!res.success) return res;
    let requests = [...res.data].sort(byNewest('requestDate'));
    if (params.status && params.status !== 'ALL') {
      requests = requests.filter((r) => r.status === params.status);
    }
    if (params.search) {
      const q = params.search.toLowerCase().trim();
      requests = requests.filter(
        (r) =>
          r.fileName?.toLowerCase().includes(q) ||
          r.fileRefNo?.toLowerCase().includes(q) ||
          r.requestedByName?.toLowerCase().includes(q) ||
          r.department?.toLowerCase().includes(q),
      );
    }
    return createSuccessResponse(requests, { total: requests.length });
  },

  async createAccessRequest(requestData = {}) {
    const validation = validateRequired(requestData, ['fileRefNo', 'fileName', 'requestedByName', 'department', 'purpose']);
    if (!validation.valid) return createErrorResponse(validation.errors);

    const headerStatus = requestData.departmentHeadApprovalStatus || 'Pending Dept Head';
    const row = {
      id: generateUniqueId('REQ-FLR'),
      fileId: requestData.fileId || null,
      fileRefNo: requestData.fileRefNo,
      fileName: requestData.fileName,
      category: requestData.category || 'General Administration',
      confidentiality: requestData.confidentiality || 'Standard / Public',
      requestedById: requestData.requestedById || requestData.staffId || 'EMP-REQ',
      requestedByName: requestData.requestedByName,
      department: requestData.department,
      departmentHeadApprover: requestData.departmentHeadApprover || 'Department Head',
      departmentHeadApprovalStatus: headerStatus,
      purpose: requestData.purpose,
      requestDate: requestData.requestDate || today(),
      status: requestData.status || (headerStatus === 'Approved' ? 'Pending Approval' : 'Pending Dept Head'),
      approvalRequired: requestData.approvalRequired
        || (String(requestData.confidentiality || '').includes('MD') ? 'Managing Director' : 'Joint Director'),
      approvedBy: null,
      approvalTimestamp: null,
      isReturnable: requestData.isReturnable || 'Returnable',
      createdAt: new Date().toISOString(),
    };
    const res = await saveRow(REQUISITIONS, row, 'access requisition');
    if (res.success) {
      recordActivity({
        action: 'REQUISITION_RAISED',
        fileRefNo: res.data.fileRefNo,
        fileName: res.data.fileName,
        actor: res.data.requestedByName,
        department: res.data.department,
        details: `Requisition submitted. Routed to Dept Head: ${res.data.departmentHeadApprover}.`,
      });
    }
    return res;
  },

  /** Apply a decision (Dept Head or MD / custodian stage) to a requisition. */
  async updateAccessRequest(id, updateData = {}) {
    const listed = await listRows(REQUISITIONS, () => true, 'access requisitions');
    if (!listed.success) return listed;
    const existing = listed.data.find((r) => String(r.id) === String(id));
    if (!existing) return createErrorResponse(`Access request ${id} not found.`);

    const updated = { ...existing, ...updateData, id: existing.id, updatedAt: new Date().toISOString() };
    const res = await saveRow(REQUISITIONS, updated, 'access requisition');
    if (res.success) {
      recordActivity({
        action: res.data.status === 'Approved' ? 'REQUISITION_APPROVED' : 'REQUISITION_UPDATED',
        fileRefNo: res.data.fileRefNo,
        fileName: res.data.fileName,
        actor: updateData.approvedBy || 'Authorizing Officer',
        department: res.data.department,
        details: `Requisition state updated to ${res.data.status}.`,
      });
    }
    return res;
  },

  // ==========================================================================
  // 5. ARCHIVAL DISPOSAL WORKFLOW & CERTIFICATES
  // ==========================================================================

  async getDisposals(params = {}) {
    const res = await listRows(DISPOSALS, () => true, 'disposals');
    if (!res.success) return res;
    let disposals = [...res.data].sort(byNewest('disposalDate'));
    if (params.status && params.status !== 'ALL') {
      disposals = disposals.filter((d) => d.status === params.status);
    }
    if (params.search) {
      const q = params.search.toLowerCase().trim();
      disposals = disposals.filter(
        (d) =>
          d.fileName?.toLowerCase().includes(q) ||
          d.fileRefNo?.toLowerCase().includes(q) ||
          d.certificateNumber?.toLowerCase().includes(q) ||
          d.disposalMethod?.toLowerCase().includes(q),
      );
    }
    return createSuccessResponse(disposals, { total: disposals.length });
  },

  /** Dispose of a file and issue its certificate. Permanent archival needs MD authorization. */
  async scheduleDisposal(disposalData = {}) {
    const payload = { ...disposalData };
    let targetFile = null;
    if (payload.fileId || payload.fileRefNo) {
      const found = await findFile(payload.fileId || payload.fileRefNo);
      if (!found.error) {
        targetFile = found.file;
        if (!payload.fileRefNo) payload.fileRefNo = targetFile.fileRefNo;
        if (!payload.fileName) payload.fileName = targetFile.fileName;
        if (!payload.category) payload.category = targetFile.category;
        if (!payload.ownerDepartment) payload.ownerDepartment = targetFile.ownerDepartment;
        if (!payload.retentionRule) payload.retentionRule = targetFile.retentionRule;

        if (targetFile.currentLocationStatus === 'Disposed / Destroyed' || targetFile.currentLocationStatus === 'Digitally Archived') {
          return createErrorResponse(`File ${targetFile.fileRefNo} is already disposed (Status: ${targetFile.currentLocationStatus}).`);
        }
        if (targetFile.retentionRule === 'Permanent Archival') {
          const isMdAuthorized = payload.authorizedBy && /Managing Director|MD|Dr\. V\. Thirunavukkarasu/i.test(payload.authorizedBy);
          if (!isMdAuthorized && !payload.permanentOverrideAuthorized) {
            return createErrorResponse('Disposal of Permanent Archival records requires explicit Managing Director authorization.');
          }
        }
      }
    }

    const validation = validateRequired(payload, ['fileRefNo', 'fileName', 'disposalMethod', 'authorizedBy', 'boardResolutionNo']);
    if (!validation.valid) return createErrorResponse(validation.errors);

    const certYear = new Date().getFullYear();
    const certSeq = Math.floor(100000 + Math.random() * 900000);
    const row = {
      id: generateUniqueId('DISP'),
      fileId: targetFile?.id || payload.fileId || null,
      fileRefNo: payload.fileRefNo,
      fileName: payload.fileName,
      category: payload.category || 'General Administrative Records',
      ownerDepartment: payload.ownerDepartment || 'General Administration',
      retentionRule: payload.retentionRule || 'Archival Period Expired',
      disposalMethod: payload.disposalMethod,
      scheduledDate: payload.scheduledDate || today(),
      disposalDate: payload.disposalDate || today(),
      boardResolutionNo: payload.boardResolutionNo,
      authorizedBy: payload.authorizedBy,
      witnesses: payload.witnesses || 'K. Rajendran (Custodian)',
      certificateNumber: `CERT-DISP-${certYear}-${certSeq}`,
      status: payload.status || 'Completed',
      remarks: payload.remarks || 'Archival disposal executed according to statutory retention schedule.',
      createdAt: new Date().toISOString(),
    };
    const res = await saveRow(DISPOSALS, row, 'disposal');
    if (!res.success) return res;

    if (targetFile) {
      await saveRow(
        REGISTER,
        {
          ...targetFile,
          currentLocationStatus: row.disposalMethod === 'Digital Archival Only' ? 'Digitally Archived' : 'Disposed / Destroyed',
          lastMovementDate: row.disposalDate,
          updatedAt: new Date().toISOString(),
        },
        'file',
      );
    }

    recordActivity({
      action: 'DISPOSAL_CERTIFIED',
      fileRefNo: row.fileRefNo,
      fileName: row.fileName,
      actor: row.authorizedBy,
      department: row.ownerDepartment,
      details: `Disposal Certificate ${row.certificateNumber} generated via ${row.disposalMethod}. Resolution: ${row.boardResolutionNo}.`,
    });
    return res;
  },

  async getDisposalCertificate(disposalId) {
    const listed = await listRows(DISPOSALS, () => true, 'disposals');
    if (!listed.success) return listed;
    const item = listed.data.find((d) => String(d.id) === String(disposalId) || d.certificateNumber === disposalId);
    if (!item) return createErrorResponse(`Disposal certificate ${disposalId} not found.`);
    return createSuccessResponse(item);
  },

  // ==========================================================================
  // 6. ACTIVITIES & AUDIT REPORTING
  // ==========================================================================

  async getActivities(params = {}) {
    const res = await listRows(ACTIVITIES, () => true, 'movement log');
    if (!res.success) return res;
    let activities = [...res.data].sort(byNewest('timestamp'));
    if (params.action && params.action !== 'ALL') {
      activities = activities.filter((a) => a.action === params.action);
    }
    if (params.department && params.department !== 'ALL') {
      activities = activities.filter((a) => a.department === params.department);
    }
    if (params.fromDate || params.toDate) {
      activities = activities.filter((a) => {
        const actDate = a.timestamp?.split('T')[0] || '';
        if (params.fromDate && actDate < params.fromDate) return false;
        if (params.toDate && actDate > params.toDate) return false;
        return true;
      });
    }
    if (params.search) {
      const q = params.search.toLowerCase().trim();
      activities = activities.filter(
        (a) =>
          a.fileName?.toLowerCase().includes(q) ||
          a.fileRefNo?.toLowerCase().includes(q) ||
          a.actor?.toLowerCase().includes(q) ||
          a.details?.toLowerCase().includes(q),
      );
    }
    return createSuccessResponse(activities, { total: activities.length });
  },

  logActivity(activityData = {}) {
    return recordActivity(activityData);
  },

  // ==========================================================================
  // 7. DASHBOARD STATS
  // ==========================================================================

  async getFileRoomStats() {
    const [filesRes, outwardRes, disposalsRes] = await Promise.all([
      this.getFiles(),
      this.getOutwardRegister(),
      this.getDisposals(),
    ]);
    if (!filesRes.success) return filesRes;

    const files = filesRes.data || [];
    const outward = outwardRes.data || [];
    const disposals = disposalsRes.data || [];

    return createSuccessResponse({
      totalFiles: files.length,
      availableFiles: files.filter((f) => f.currentLocationStatus === 'In File Room').length,
      checkedOutFiles: files.filter((f) => f.currentLocationStatus === 'Checked Out / Issued').length,
      strictlyConfidentialCount: files.filter((f) => f.confidentiality === CONFIDENTIALITY_TIERS.STRICTLY_CONFIDENTIAL).length,
      overdueCount: outward.filter((o) => !o.actualReturnDate && o.expectedReturnDate && o.expectedReturnDate < today() && o.isReturnable !== 'Non-Returnable').length,
      totalDisposals: disposals.length,
    });
  },
};
