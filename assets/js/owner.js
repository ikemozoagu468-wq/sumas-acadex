import {
  faculties,
  normalizeNigerianPhoneNumber,
  OWNER_SUPPORT_PHONE_KEY,
  OWNER_ESCALATIONS_KEY,
  redactEmailAddresses,
  readOwnerEscalations,
  readRoleClaims,
  usernameTag,
  writeOwnerEscalations
} from "./data.js";

const KEYS = {
  suspensions: "acadex:organization-suspensions",
  complaints: "acadex:complaints"
};
const complaintStatuses = ["Pending", "Reviewed", "Resolved"];
const complaintCategories = ["Chat Misconduct", "Missing Course/Note", "Suspension/Block Appeal", "General Complaint"];
const ui = {
  ownerLink: document.querySelector("#admin-nav-link"),
  escalationBadge: document.querySelector("#owner-escalation-badge"),
  escalationList: document.querySelector("#owner-escalation-list"),
  roleClaimsList: document.querySelector("#owner-role-claims-list"),
  roleClaimsMessage: document.querySelector("#owner-role-claims-message"),
  ownerSecurityForm: document.querySelector("#owner-security-form"),
  ownerSecurityEmail: document.querySelector("#owner-security-email"),
  ownerNewEmail: document.querySelector("#owner-new-email"),
  ownerCurrentPasskey: document.querySelector("#owner-current-passkey"),
  ownerNewPasskey: document.querySelector("#owner-new-passkey"),
  ownerNewPasskeyConfirm: document.querySelector("#owner-new-passkey-confirm"),
  ownerSecurityMessage: document.querySelector("#owner-security-message"),
  ownerSupportPhoneForm: document.querySelector("#owner-support-phone-form"),
  ownerSupportPhone: document.querySelector("#owner-support-phone"),
  ownerSupportPhoneMessage: document.querySelector("#owner-support-phone-message"),
  ownerSupportHotline: document.querySelector("#owner-support-hotline"),
  studentSupportHotline: document.querySelector("#student-support-hotline"),
  suspensionForm: document.querySelector("#suspension-form"),
  suspensionScopeType: document.querySelector("#suspension-scope-type"),
  suspensionFaculty: document.querySelector("#suspension-faculty"),
  suspensionDepartmentField: document.querySelector("#suspension-department-field"),
  suspensionDepartment: document.querySelector("#suspension-department"),
  suspensionNotice: document.querySelector("#suspension-notice-input"),
  suspensionFormMessage: document.querySelector("#suspension-form-message"),
  suspensionList: document.querySelector("#suspension-list"),
  inbox: document.querySelector("#owner-complaints-inbox"),
  complaintDialog: document.querySelector("#complaint-dialog"),
  complaintForm: document.querySelector("#complaint-form"),
  complaintSenderFields: document.querySelector("#complaint-sender-fields"),
  complaintSenderName: document.querySelector("#complaint-sender-name"),
  complaintCategory: document.querySelector("#complaint-category"),
  complaintDetails: document.querySelector("#complaint-details"),
  complaintMessage: document.querySelector("#complaint-form-message"),
  myComplaints: document.querySelector("#my-complaints-list"),
  wipeDemoSeedButton: document.querySelector("#wipe-demo-seed-data"),
  wipeDemoSeedMessage: document.querySelector("#wipe-demo-seed-message")
};

let currentUser = null;
let getUsers = () => [];
let updateUser = async () => { throw new Error("Owner account controls are unavailable."); };
let updateOwnerSecurity = async () => { throw new Error("Owner security settings are unavailable."); };
let resolveModeratorEscalation = async () => { throw new Error("Moderator escalation actions are unavailable."); };
let wipeDemoSeedData = async () => { throw new Error("Demo seed cleanup is unavailable."); };
let getRoleClaims = () => readRoleClaims();
let resolveRoleClaim = async () => { throw new Error("Leadership claim actions are unavailable."); };
let reassignRoleClaim = async () => { throw new Error("Leadership role reassignment is unavailable."); };
let initialized = false;

function isOwner() {
  return Boolean(currentUser && currentUser.role === "superAdmin");
}

function getOwnerSupportPhone() {
  const saved = localStorage.getItem(OWNER_SUPPORT_PHONE_KEY);
  if (!saved) return "";
  const phone = normalizeNigerianPhoneNumber(saved);
  if (!phone || phone !== saved) throw new Error("Saved support phone number is invalid. Update it in Owner settings.");
  return phone;
}

function renderSupportHotlineCard(card, phone) {
  if (!card) return;
  card.replaceChildren();
  card.hidden = !phone;
  if (!phone) return;
  const heading = document.createElement("h3");
  heading.textContent = "Urgent Help? Call or WhatsApp Supreme Owner";
  const number = document.createElement("p");
  number.textContent = phone;
  const actions = document.createElement("div");
  actions.className = "owner-support-actions";
  const call = document.createElement("a");
  call.className = "primary-button compact-button";
  call.href = `tel:${phone}`;
  call.textContent = "Call";
  const whatsapp = document.createElement("a");
  whatsapp.className = "secondary-button compact-button";
  whatsapp.href = `https://wa.me/${phone.slice(1)}`;
  whatsapp.target = "_blank";
  whatsapp.rel = "noopener noreferrer";
  whatsapp.textContent = "WhatsApp";
  actions.append(call, whatsapp);
  card.append(heading, number, actions);
}

function renderSupportHotlines() {
  const phone = getOwnerSupportPhone();
  renderSupportHotlineCard(ui.ownerSupportHotline, phone);
  renderSupportHotlineCard(ui.studentSupportHotline, phone);
}

function updateEscalationBadge(escalations) {
  const count = escalations.filter((item) => (
    (item.type === "THRESHOLD_3_ALERT" && item.status === "unread") ||
    (item.type === "PERMISSION_REQUEST_8" && item.status === "pending") ||
    (item.type === "ROLE_CLAIM_DISPUTE" && item.status === "unread")
  )).length;
  ui.escalationBadge.textContent = String(count);
  ui.escalationBadge.hidden = count === 0;
}

function markEscalationRead(escalationId) {
  if (!isOwner()) return;
  try {
    const escalations = readOwnerEscalations();
    const target = escalations.find((item) => item.id === escalationId);
    if (!target || !["THRESHOLD_3_ALERT", "ROLE_CLAIM_DISPUTE"].includes(target.type) || target.status !== "unread") return;
    writeOwnerEscalations(escalations.map((item) => (
      item.id === escalationId ? { ...item, status: "read" } : item
    )));
  } catch (error) {
    renderEscalations(error.message || "Could not mark this alert as read.");
  }
}

async function resolvePermissionRequest(escalationId, decision) {
  if (!isOwner()) return;
  try {
    await resolveModeratorEscalation(escalationId, decision);
  } catch (error) {
    renderEscalations(error.message || "Could not resolve this permission request.");
  }
}

function renderEscalations(errorMessage = "") {
  ui.escalationList.replaceChildren();
  if (!isOwner()) {
    ui.escalationBadge.textContent = "0";
    ui.escalationBadge.hidden = true;
    return;
  }
  try {
    const escalations = readOwnerEscalations()
      .slice()
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    updateEscalationBadge(escalations);
    if (errorMessage) {
      const error = document.createElement("p");
      error.className = "form-message";
      error.setAttribute("role", "alert");
      error.textContent = errorMessage;
      ui.escalationList.append(error);
    }
    if (!escalations.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "There are no moderator threshold alerts, permission requests, or leadership reports.";
      ui.escalationList.append(empty);
      return;
    }
    escalations.forEach((item) => {
      const card = document.createElement("article");
      card.className = "owner-escalation-item";
      const heading = document.createElement("h3");
      heading.textContent = item.type === "THRESHOLD_3_ALERT"
        ? "Fourth-block threshold alert"
        : item.type === "PERMISSION_REQUEST_8"
          ? "Eighth-block permission request"
          : "Leadership claim dispute or report";
      const status = document.createElement("span");
      status.className = `complaint-status status-${item.status}`;
      status.textContent = item.status;
      const header = document.createElement("header");
      header.append(heading, status);
      const details = document.createElement("p");
      details.textContent = `${item.type === "ROLE_CLAIM_DISPUTE" ? "Reporter" : "Moderator"}: ${redactEmailAddresses(item.modName)} · Student: ${redactEmailAddresses(item.targetStudentName)}`;
      const reason = document.createElement("p");
      reason.textContent = `Reason: ${redactEmailAddresses(item.reason)}`;
      const timestamp = document.createElement("small");
      timestamp.textContent = new Date(item.createdAt).toLocaleString();
      const actions = document.createElement("div");
      actions.className = "owner-escalation-actions";
      if ((item.type === "THRESHOLD_3_ALERT" || item.type === "ROLE_CLAIM_DISPUTE") && item.status === "unread") {
        const markRead = document.createElement("button");
        markRead.type = "button";
        markRead.className = "secondary-button";
        markRead.textContent = "Mark Read";
        markRead.addEventListener("click", () => markEscalationRead(item.id));
        actions.append(markRead);
      } else if (item.type === "PERMISSION_REQUEST_8" && item.status === "pending") {
        const approve = document.createElement("button");
        approve.type = "button";
        approve.className = "primary-button compact-button";
        approve.textContent = "Approve & Block";
        approve.addEventListener("click", () => resolvePermissionRequest(item.id, "approve"));
        const deny = document.createElement("button");
        deny.type = "button";
        deny.className = "secondary-button";
        deny.textContent = "Deny";
        deny.addEventListener("click", () => resolvePermissionRequest(item.id, "deny"));
        actions.append(approve, deny);
      }
      card.append(header, details, reason, timestamp, actions);
      ui.escalationList.append(card);
    });
  } catch (error) {
    updateEscalationBadge([]);
    const message = document.createElement("p");
    message.className = "form-message";
    message.setAttribute("role", "alert");
    message.textContent = error.message || "Could not load moderator escalations.";
    ui.escalationList.append(message);
  }
}

async function runRoleClaimAction(claimId, action) {
  if (!isOwner()) return;
  ui.roleClaimsMessage.textContent = "";
  try {
    await resolveRoleClaim(claimId, action);
    ui.roleClaimsMessage.textContent = action === "approve"
      ? "Leadership claim approved and permissions activated."
      : action === "reject"
        ? "Leadership claim rejected."
        : "Leadership permissions revoked.";
  } catch (error) {
    ui.roleClaimsMessage.textContent = error.message || "Could not update this leadership claim.";
  }
}

function renderRoleClaims(errorMessage = "") {
  ui.roleClaimsList.replaceChildren();
  if (!isOwner()) return;
  try {
    const claims = getRoleClaims().slice().sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    const escalations = readOwnerEscalations();
    if (errorMessage) {
      const error = document.createElement("p");
      error.className = "form-message";
      error.setAttribute("role", "alert");
      error.textContent = errorMessage;
      ui.roleClaimsList.append(error);
    }
    if (!claims.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "There are no Course Rep or Faculty Head claims yet.";
      ui.roleClaimsList.append(empty);
      return;
    }
    claims.forEach((claim) => {
      const card = document.createElement("article");
      card.className = "owner-role-claim";
      const roleName = claim.claimedRole === "COURSE_REP" ? "Course Rep" : "Faculty Head";
      const disputed = claim.noVoterIds.length > 0 || escalations.some((item) => (
        item.type === "ROLE_CLAIM_DISPUTE" &&
        item.targetStudentId === claim.claimantUserId &&
        item.reason.includes(claim.id)
      ));
      const heading = document.createElement("h3");
      heading.textContent = `${roleName} · ${usernameTag(claim.claimantUsername)} · ${redactEmailAddresses(claim.claimantName)}`;
      const scope = document.createElement("p");
      scope.textContent = claim.claimedRole === "COURSE_REP"
        ? `${claim.faculty} · ${claim.department} · ${claim.level}`
        : claim.faculty;
      const status = document.createElement("span");
      status.className = `complaint-status status-${claim.status}`;
      status.textContent = disputed ? "Disputed · Owner review" : claim.status;
      const progress = document.createElement("p");
      progress.textContent = `${claim.yesVoterIds.length} / 30 confirmations · ${claim.noVoterIds.length} rejection votes`;
      const header = document.createElement("header");
      header.append(heading, status);
      card.append(header, scope, progress);
      if (claim.status === "pending") {
        const actions = document.createElement("div");
        actions.className = "owner-escalation-actions";
        const approve = document.createElement("button");
        approve.type = "button";
        approve.className = "primary-button compact-button";
        approve.textContent = "Approve Immediately";
        approve.addEventListener("click", () => runRoleClaimAction(claim.id, "approve"));
        const reject = document.createElement("button");
        reject.type = "button";
        reject.className = "secondary-button";
        reject.textContent = "Reject Claim";
        reject.addEventListener("click", () => runRoleClaimAction(claim.id, "reject"));
        actions.append(approve, reject);
        card.append(actions);
      } else if (claim.status === "approved") {
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "secondary-button";
        revoke.textContent = "Revoke Role";
        revoke.addEventListener("click", () => runRoleClaimAction(claim.id, "revoke"));
        card.append(revoke);
      }
      const reassign = document.createElement("div");
      reassign.className = "owner-role-reassign";
      const username = document.createElement("input");
      username.type = "text";
      username.maxLength = 21;
      username.autocomplete = "off";
      username.placeholder = "@rightful_student";
      username.setAttribute("aria-label", `Student @username to reassign ${roleName}`);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = "Reassign Role";
      button.addEventListener("click", async () => {
        ui.roleClaimsMessage.textContent = "";
        try {
          ui.roleClaimsMessage.textContent = await reassignRoleClaim(claim.id, username.value);
        } catch (error) {
          ui.roleClaimsMessage.textContent = error.message || "Could not reassign this role.";
        }
      });
      reassign.append(username, button);
      card.append(reassign);
      ui.roleClaimsList.append(card);
    });
  } catch (error) {
    const message = document.createElement("p");
    message.className = "form-message";
    message.setAttribute("role", "alert");
    message.textContent = errorMessage || error.message || "Could not load leadership claims.";
    ui.roleClaimsList.append(message);
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `record-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readCollection(key, validate, label) {
  const raw = localStorage.getItem(key);
  if (raw === null) return [];
  let items;
  try {
    items = JSON.parse(raw);
  } catch {
    throw new Error(`Saved ${label} data is unreadable. Clear Acadex ${label} data to continue.`);
  }
  if (!Array.isArray(items) || !items.every(validate)) {
    throw new Error(`Saved ${label} data has an invalid format. Clear Acadex ${label} data to continue.`);
  }
  return items;
}

function saveCollection(key, value, label) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      throw new Error(`Browser storage is full; ${label} could not be saved.`);
    }
    throw new Error(`Could not save ${label}: ${error.message}`);
  }
}

function validSuspension(item) {
  if (!item || typeof item !== "object" || typeof item.id !== "string" ||
    !["faculty", "department"].includes(item.scopeType) ||
    typeof item.faculty !== "string" || typeof item.notice !== "string" ||
    typeof item.suspendedAt !== "string" || typeof item.suspendedBy !== "string") return false;
  const faculty = faculties.find((entry) => entry.name === item.faculty);
  return Boolean(faculty && (item.scopeType === "faculty" ||
    (typeof item.department === "string" && faculty.departments.includes(item.department))));
}

function readSuspensions() {
  return readCollection(KEYS.suspensions, validSuspension, "suspension");
}

function validComplaint(item) {
  return Boolean(
    item && typeof item === "object" &&
    typeof item.id === "string" &&
    (item.senderId === null || typeof item.senderId === "string") &&
    typeof item.senderName === "string" &&
    (item.senderEmail === undefined || typeof item.senderEmail === "string") &&
    complaintCategories.includes(item.category) &&
    typeof item.details === "string" &&
    complaintStatuses.includes(item.status) &&
    typeof item.createdAt === "string" &&
    typeof item.reply === "string"
  );
}

function readComplaints() {
  return readCollection(KEYS.complaints, validComplaint, "complaint");
}

export function getApplicableSuspension(user) {
  if (!user || user.role === "superAdmin") return null;
  const suspensions = readSuspensions();
  const department = suspensions.find((entry) => (
    entry.scopeType === "department" &&
    entry.faculty === user.faculty &&
    entry.department === user.department
  ));
  const faculty = suspensions.find((entry) => entry.scopeType === "faculty" && entry.faculty === user.faculty);
  const match = department || faculty;
  return match ? {
    id: match.id,
    scopeLabel: match.scopeType === "faculty" ? match.faculty : `${match.faculty} · ${match.department}`,
    notice: match.notice
  } : null;
}

function populateDepartments(faculty, department, selected = "") {
  const record = faculties.find((item) => item.name === faculty.value);
  department.replaceChildren(new Option("Select Department", ""));
  (record ? record.departments : []).forEach((name) => department.add(new Option(name, name)));
  department.value = record && record.departments.includes(selected) ? selected : "";
  department.disabled = !record;
}

function updateSuspensionScope() {
  const isDepartment = ui.suspensionScopeType.value === "department";
  ui.suspensionDepartmentField.hidden = !isDepartment;
  if (!isDepartment) {
    ui.suspensionDepartment.value = "";
    ui.suspensionDepartment.disabled = true;
  } else {
    populateDepartments(ui.suspensionFaculty, ui.suspensionDepartment, ui.suspensionDepartment.value);
  }
}

function renderSuspensions() {
  ui.suspensionList.replaceChildren();
  const suspensions = readSuspensions();
  if (!suspensions.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No faculty or department suspensions are active.";
    ui.suspensionList.append(empty);
    return;
  }
  suspensions.forEach((suspension) => {
    const card = document.createElement("article");
    card.className = "suspension-item";
    const copy = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = suspension.scopeType === "faculty"
      ? `Faculty: ${suspension.faculty}`
      : `Department: ${suspension.department}`;
    const detail = document.createElement("p");
    detail.textContent = suspension.notice;
    const date = document.createElement("small");
    date.textContent = `Suspended ${new Date(suspension.suspendedAt).toLocaleString()}`;
    copy.append(heading, detail, date);
    const unblock = document.createElement("button");
    unblock.type = "button";
    unblock.className = "secondary-button";
    unblock.textContent = "Unblock scope";
    unblock.addEventListener("click", () => removeSuspension(suspension.id));
    card.append(copy, unblock);
    ui.suspensionList.append(card);
  });
}

function notifySuspensionsChanged() {
  window.dispatchEvent(new CustomEvent("acadex:suspensions-updated"));
}

function submitSuspension(event) {
  event.preventDefault();
  ui.suspensionFormMessage.textContent = "";
  if (!isOwner()) return;
  const scopeType = ui.suspensionScopeType.value;
  const faculty = faculties.find((entry) => entry.name === ui.suspensionFaculty.value);
  const department = ui.suspensionDepartment.value;
  const notice = ui.suspensionNotice.value.trim();
  if (!faculty) {
    ui.suspensionFormMessage.textContent = "Select a valid faculty.";
    return;
  }
  if (scopeType === "department" && !faculty.departments.includes(department)) {
    ui.suspensionFormMessage.textContent = "Select a department within the chosen faculty.";
    return;
  }
  if (notice.length < 10) {
    ui.suspensionFormMessage.textContent = "Write a clear suspension notice of at least 10 characters.";
    return;
  }
  try {
    const suspensions = readSuspensions();
    const existing = suspensions.find((entry) => (
      entry.scopeType === scopeType && entry.faculty === faculty.name &&
      (scopeType === "faculty" || entry.department === department)
    ));
    const record = {
      id: existing ? existing.id : makeId(),
      scopeType,
      faculty: faculty.name,
      department: scopeType === "department" ? department : null,
      notice,
      suspendedAt: new Date().toISOString(),
      suspendedBy: currentUser.id
    };
    const next = existing
      ? suspensions.map((item) => item.id === existing.id ? record : item)
      : [...suspensions, record];
    saveCollection(KEYS.suspensions, next, "suspension");
    ui.suspensionForm.reset();
    populateDepartments(ui.suspensionFaculty, ui.suspensionDepartment);
    updateSuspensionScope();
    renderSuspensions();
    notifySuspensionsChanged();
    ui.suspensionFormMessage.textContent = "Suspension notice published for the selected scope.";
  } catch (error) {
    ui.suspensionFormMessage.textContent = error.message || "Could not suspend this scope.";
  }
}

function removeSuspension(suspensionId) {
  if (!isOwner()) return;
  try {
    const next = readSuspensions().filter((entry) => entry.id !== suspensionId);
    saveCollection(KEYS.suspensions, next, "suspension");
    renderSuspensions();
    notifySuspensionsChanged();
  } catch (error) {
    ui.suspensionFormMessage.textContent = error.message || "Could not unblock this scope.";
  }
}

function complaintElement(complaint, ownerView) {
  const article = document.createElement("article");
  article.className = "complaint-item";
  const header = document.createElement("header");
  const heading = document.createElement("h3");
  heading.textContent = complaint.category;
  const status = document.createElement("span");
  status.className = `complaint-status status-${complaint.status.toLowerCase()}`;
  status.textContent = complaint.status;
  header.append(heading, status);
  const sender = document.createElement("p");
  sender.className = "complaint-sender";
  const senderUser = complaint.senderId
    ? getUsers().find((user) => user.id === complaint.senderId)
    : null;
  const senderIdentity = senderUser
    ? `${usernameTag(senderUser.username)} · ${redactEmailAddresses(senderUser.fullName)} · ${redactEmailAddresses(senderUser.faculty)} · ${redactEmailAddresses(senderUser.department)} · ${redactEmailAddresses(senderUser.level)}`
    : redactEmailAddresses(complaint.senderName);
  sender.textContent = `${senderIdentity} · ${new Date(complaint.createdAt).toLocaleString()}`;
  const details = document.createElement("p");
  details.className = "complaint-details";
  details.textContent = redactEmailAddresses(complaint.details);
  article.append(header, sender, details);

  if (ownerView) {
    const tools = document.createElement("div");
    tools.className = "complaint-response-tools";
    const statusLabel = document.createElement("label");
    statusLabel.textContent = "Status";
    const statusSelect = document.createElement("select");
    statusSelect.dataset.complaintStatus = complaint.id;
    complaintStatuses.forEach((value) => statusSelect.add(new Option(value, value)));
    statusSelect.value = complaint.status;
    statusLabel.append(statusSelect);
    const replyLabel = document.createElement("label");
    replyLabel.textContent = "Reply to student";
    const reply = document.createElement("textarea");
    reply.rows = 3;
    reply.maxLength = 2000;
    reply.dataset.complaintReply = complaint.id;
    reply.value = complaint.reply;
    reply.placeholder = "Write a response visible in the student's support desk.";
    replyLabel.append(reply);
    const save = document.createElement("button");
    save.type = "button";
    save.className = "primary-button compact-button";
    save.textContent = "Save status / reply";
    save.addEventListener("click", () => saveComplaintResponse(complaint.id, statusSelect.value, reply.value));
    tools.append(statusLabel, replyLabel, save);
    if (complaint.senderId) {
      const target = getUsers().find((user) => user.id === complaint.senderId);
      if (target && target.role !== "superAdmin") {
        if (target.blocked) {
          const unblock = document.createElement("button");
          unblock.type = "button";
          unblock.className = "secondary-button complaint-unblock";
          unblock.textContent = "Unblock sender now";
          unblock.addEventListener("click", async () => {
            try {
              await updateUser(target.id, { blocked: null });
              renderInbox();
            } catch (error) {
              setComplaintNotice(error.message || "Could not unblock this sender.");
            }
          });
          tools.append(unblock);
        } else {
          const block = document.createElement("button");
          block.type = "button";
          block.className = "secondary-button complaint-block";
          block.textContent = "Block sender";
          block.addEventListener("click", () => {
            window.dispatchEvent(new CustomEvent("acadex:request-account-block", { detail: { userId: target.id } }));
          });
          tools.append(block);
        }
      }
    }
    if (complaint.category === "Chat Misconduct") {
      const reviewChat = document.createElement("button");
      reviewChat.type = "button";
      reviewChat.className = "secondary-button";
      reviewChat.textContent = "Review flagged chat";
      reviewChat.addEventListener("click", () => document.querySelector('[data-page-link="chat"]').click());
      tools.append(reviewChat);
    }
    article.append(tools);
  } else if (complaint.reply) {
    const reply = document.createElement("div");
    reply.className = "complaint-owner-reply";
    const label = document.createElement("strong");
    label.textContent = "Owner reply";
    const text = document.createElement("p");
    text.textContent = redactEmailAddresses(complaint.reply);
    reply.append(label, text);
    article.append(reply);
  }
  return article;
}

function renderInbox() {
  ui.inbox.replaceChildren();
  if (!isOwner()) return;
  const complaints = readComplaints().slice().sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  if (!complaints.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "The Student Complaints Inbox is empty.";
    ui.inbox.append(empty);
    return;
  }
  complaints.forEach((complaint) => ui.inbox.append(complaintElement(complaint, true)));
}

function renderMyComplaints() {
  ui.myComplaints.replaceChildren();
  if (!currentUser) return;
  const complaints = readComplaints()
    .filter((item) => item.senderId === currentUser.id)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  if (!complaints.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "You have not submitted any complaints yet.";
    ui.myComplaints.append(empty);
    return;
  }
  complaints.forEach((complaint) => ui.myComplaints.append(complaintElement(complaint, false)));
}

function setComplaintNotice(message) {
  ui.complaintMessage.textContent = message;
}

export function openComplaintDialog(category = "") {
  const loggedIn = Boolean(currentUser);
  ui.complaintSenderFields.hidden = loggedIn;
  ui.complaintSenderName.required = !loggedIn;
  ui.complaintSenderName.value = "";
  ui.complaintCategory.value = complaintCategories.includes(category) ? category : "";
  ui.complaintDetails.value = "";
  setComplaintNotice("");
  if (!ui.complaintDialog.open) ui.complaintDialog.showModal();
}

function submitComplaint(event) {
  event.preventDefault();
  setComplaintNotice("");
  const category = ui.complaintCategory.value;
  const details = ui.complaintDetails.value.trim();
  if (!complaintCategories.includes(category)) {
    setComplaintNotice("Choose a complaint category.");
    return;
  }
  if (details.length < 10) {
    setComplaintNotice("Provide at least 10 characters of detail.");
    return;
  }
  const senderName = currentUser ? currentUser.fullName : ui.complaintSenderName.value.trim();
  if (senderName.length < 2 || senderName.length > 80) {
    setComplaintNotice("Enter a name between 2 and 80 characters.");
    return;
  }
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(senderName)) {
    setComplaintNotice("Do not enter an email address as your display name.");
    return;
  }
  try {
    const complaints = readComplaints();
    complaints.push({
      id: makeId(),
      senderId: currentUser ? currentUser.id : null,
      senderName,
      senderUsername: currentUser ? usernameTag(currentUser.username) : "",
      category,
      details,
      status: "Pending",
      createdAt: new Date().toISOString(),
      reply: "",
      repliedAt: null
    });
    saveCollection(KEYS.complaints, complaints, "complaint");
    ui.complaintDialog.close();
    renderMyComplaints();
    renderInbox();
  } catch (error) {
    setComplaintNotice(error.message || "Could not send this complaint.");
  }
}

function saveComplaintResponse(complaintId, status, replyText) {
  if (!isOwner()) return;
  if (!complaintStatuses.includes(status)) {
    setComplaintNotice("Choose a valid complaint status.");
    return;
  }
  try {
    const complaints = readComplaints();
    const target = complaints.find((item) => item.id === complaintId);
    if (!target) throw new Error("This complaint no longer exists.");
    const reply = replyText.trim();
    const updated = {
      ...target,
      status,
      reply,
      repliedAt: reply ? new Date().toISOString() : target.repliedAt || null,
      repliedBy: reply ? currentUser.id : target.repliedBy || null
    };
    saveCollection(KEYS.complaints, complaints.map((item) => item.id === complaintId ? updated : item), "complaint");
    renderInbox();
  } catch (error) {
    setComplaintNotice(error.message || "Could not save the complaint response.");
  }
}

function setupEvents() {
  faculties.forEach((faculty) => ui.suspensionFaculty.add(new Option(faculty.name, faculty.name)));
  populateDepartments(ui.suspensionFaculty, ui.suspensionDepartment);
  ui.suspensionScopeType.addEventListener("change", updateSuspensionScope);
  ui.suspensionFaculty.addEventListener("change", () => populateDepartments(ui.suspensionFaculty, ui.suspensionDepartment));
  ui.suspensionForm.addEventListener("submit", submitSuspension);
  ui.ownerSecurityForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    ui.ownerSecurityMessage.textContent = "";
    if (!isOwner()) return;
    try {
      await updateOwnerSecurity({
        currentPasskey: ui.ownerCurrentPasskey.value,
        newEmail: ui.ownerNewEmail.value.trim().toLowerCase(),
        newPasskey: ui.ownerNewPasskey.value,
        newPasskeyConfirmation: ui.ownerNewPasskeyConfirm.value
      });
      ui.ownerSecurityForm.reset();
      ui.ownerSecurityEmail.value = currentUser.email;
      ui.ownerSecurityMessage.textContent = "Owner security settings updated.";
    } catch (error) {
      ui.ownerSecurityMessage.textContent = error.message || "Could not update Owner security settings.";
    }
  });
  ui.ownerSupportPhoneForm.addEventListener("submit", (event) => {
    event.preventDefault();
    ui.ownerSupportPhoneMessage.textContent = "";
    if (!isOwner()) return;
    const entered = ui.ownerSupportPhone.value.trim();
    const phone = entered ? normalizeNigerianPhoneNumber(entered) : "";
    if (entered && !phone) {
      ui.ownerSupportPhoneMessage.textContent = "Enter a valid Nigerian mobile number, such as 08012345678 or +2348012345678.";
      return;
    }
    try {
      localStorage.setItem(OWNER_SUPPORT_PHONE_KEY, phone);
      ui.ownerSupportPhone.value = phone;
      renderSupportHotlines();
      ui.ownerSupportPhoneMessage.textContent = phone ? "Supreme Owner support number updated." : "Supreme Owner support number removed.";
      window.dispatchEvent(new CustomEvent("acadex:owner-support-phone-updated"));
    } catch (error) {
      ui.ownerSupportPhoneMessage.textContent = error.message || "Could not save the support phone number.";
    }
  });
  ui.wipeDemoSeedButton.addEventListener("click", async () => {
    ui.wipeDemoSeedMessage.textContent = "";
    if (!isOwner()) return;
    ui.wipeDemoSeedButton.disabled = true;
    try {
      const result = await wipeDemoSeedData();
      ui.wipeDemoSeedMessage.textContent = result.removedAccounts
        ? `Removed ${result.removedAccounts} demo account${result.removedAccounts === 1 ? "" : "s"} and ${result.removedMessages} related chat message${result.removedMessages === 1 ? "" : "s"}. Other Acadex data was preserved.`
        : "No demo seed accounts were found. Other Acadex data was preserved.";
    } catch (error) {
      ui.wipeDemoSeedMessage.textContent = error.message || "Could not wipe demo seed data.";
    } finally {
      ui.wipeDemoSeedButton.disabled = false;
    }
  });

  document.querySelector("#public-complaint-button").addEventListener("click", () => openComplaintDialog());
  document.querySelector("#new-complaint-button").addEventListener("click", () => openComplaintDialog());
  document.querySelector("#suspension-appeal-button").addEventListener("click", () => openComplaintDialog("Suspension/Block Appeal"));
  ui.complaintForm.addEventListener("submit", submitComplaint);
  document.querySelectorAll('[data-close-dialog="complaint-dialog"]').forEach((button) => {
    button.addEventListener("click", () => ui.complaintDialog.close());
  });
  ui.complaintDialog.addEventListener("click", (event) => {
    if (event.target === ui.complaintDialog) ui.complaintDialog.close();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === KEYS.complaints) {
      renderInbox();
      renderMyComplaints();
    }
    if (event.key === KEYS.suspensions) renderSuspensions();
    if (event.key === OWNER_ESCALATIONS_KEY) renderEscalations();
    if (event.key === OWNER_SUPPORT_PHONE_KEY) {
      try {
        renderSupportHotlines();
        if (isOwner()) ui.ownerSupportPhone.value = getOwnerSupportPhone();
      } catch (error) {
        if (isOwner()) ui.ownerSupportPhoneMessage.textContent = error.message;
      }
    }
  });
  window.addEventListener("acadex:suspensions-updated", renderSuspensions);
  window.addEventListener("acadex:users-updated", () => {
    renderInbox();
    renderRoleClaims();
  });
  window.addEventListener("acadex:role-claims-updated", renderRoleClaims);
  window.addEventListener("acadex:owner-escalations-updated", () => renderEscalations());
  window.addEventListener("acadex:owner-support-phone-updated", () => renderSupportHotlines());
  window.addEventListener("storage", (event) => {
    if (event.key === "acadex:role-claims") renderRoleClaims();
  });
}

export function initializeOwner(options = {}) {
  if (initialized) return;
  initialized = true;
  getUsers = options.getUsers || getUsers;
  updateUser = options.updateUser || updateUser;
  updateOwnerSecurity = options.updateOwnerSecurity || updateOwnerSecurity;
  resolveModeratorEscalation = options.resolveModeratorEscalation || resolveModeratorEscalation;
  wipeDemoSeedData = options.wipeDemoSeedData || wipeDemoSeedData;
  getRoleClaims = options.getRoleClaims || getRoleClaims;
  resolveRoleClaim = options.resolveRoleClaim || resolveRoleClaim;
  reassignRoleClaim = options.reassignRoleClaim || reassignRoleClaim;
  setupEvents();
}

export function setOwnerUser(user) {
  currentUser = user;
  ui.ownerLink.hidden = !isOwner();
  if (!initialized) return;
  try {
    renderSupportHotlines();
    if (isOwner()) ui.ownerSupportPhone.value = getOwnerSupportPhone();
  } catch (error) {
    if (isOwner()) ui.ownerSupportPhoneMessage.textContent = error.message;
  }
  if (isOwner()) {
    ui.ownerSecurityEmail.value = user.email;
    try {
      renderSuspensions();
      renderInbox();
      renderEscalations();
      renderRoleClaims();
    } catch (error) {
      ui.suspensionFormMessage.textContent = error.message || "Could not load Owner controls.";
    }
  } else {
    ui.ownerSecurityForm.reset();
    ui.ownerSecurityEmail.value = "";
    ui.ownerSupportPhoneForm.reset();
    ui.suspensionList.replaceChildren();
    ui.inbox.replaceChildren();
    ui.roleClaimsList.replaceChildren();
    renderEscalations();
    ui.wipeDemoSeedMessage.textContent = "";
  }
  try {
    renderMyComplaints();
  } catch (error) {
    setComplaintNotice(error.message || "Could not load your support requests.");
  }
}