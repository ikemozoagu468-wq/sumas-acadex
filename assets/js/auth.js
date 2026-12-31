import {
  CHAT_READ_STATE_KEY,
  CLASS_ROSTERS_KEY,
  createUniqueUsername,
  deduplicateIds,
  faculties,
  profileFaculties,
  hasVerifiedLeadership,
  isValidUsername,
  isOwnerEscalation,
  isRoleClaim,
  isClassRosterEntry,
  isAcadexNotification,
  levels,
  normalizePersonName,
  normalizeKindredFriends,
  normalizeModeratorBlockState,
  normalizeNigerianPhoneNumber,
  NOTIFICATIONS_KEY,
  OWNER_ESCALATIONS_KEY,
  redactEmailAddresses,
  readChatReadState,
  readClassRosters,
  readNotifications,
  readOwnerEscalations,
  readRoleClaims,
  registrationRoles,
  ROLE_CLAIMS_KEY,
  roles,
  roleClaimTypes,
  roleStatusValues,
  signupRoles,
  usernameTag,
  writeChatReadState,
  writeOwnerEscalations
} from "./data.js";
import { initializeHub, setHubUser } from "./hub.js";
import { initializeUploads, setUploadUser } from "./upload.js";
import { initializeChat, setChatUser } from "./chat.js";
import { getApplicableSuspension, initializeOwner, setOwnerUser } from "./owner.js";
import {
  fromSupabaseProfile,
  isSupabaseNetworkError,
  supabaseClient,
  SUPABASE_TABLES,
  syncSupabaseProfile
} from "./supabaseclient.js";

const STORAGE_KEYS = {
  users: "acadex:users",
  session: "acadex:session",
  settings: "acadex:settings"
};
const HASH_ITERATIONS = 250000;
const DEMO_ACCOUNT = {
  email: "demo@sumas.edu.ng",
  password: "AcadexDemo2026!"
};

const elements = {
  authView: document.querySelector("#auth-view"),
  ownerAccessView: document.querySelector("#owner-access-view"),
  suspensionView: document.querySelector("#suspension-view"),
  dashboardView: document.querySelector("#dashboard-view"),
  authForm: document.querySelector("#auth-form"),
  formTitle: document.querySelector("#form-title"),
  submitButton: document.querySelector("#auth-submit"),
  submitLabel: document.querySelector("#auth-submit span"),
  loginTab: document.querySelector("#login-tab"),
  registerTab: document.querySelector("#register-tab"),
  registerFields: document.querySelector("#register-fields"),
  academicRegistrationFields: document.querySelector("#academic-registration-fields"),
  fullName: document.querySelector("#full-name"),
  username: document.querySelector("#username"),
  phoneNumber: document.querySelector("#phone-number"),
  faculty: document.querySelector("#faculty"),
  department: document.querySelector("#department"),
  level: document.querySelector("#level"),
  role: document.querySelector("#role"),
  leadershipStatus: document.querySelector("#leadership-status"),
  leadershipStatusText: document.querySelector("#leadership-status-text"),
  email: document.querySelector("#email"),
  password: document.querySelector("#password"),
  passwordHint: document.querySelector("#password-hint"),
  passwordVisibility: document.querySelector("#password-visibility"),
  message: document.querySelector("#auth-message"),
  demoLogin: document.querySelector("#demo-login"),
  ownerAuthForm: document.querySelector("#owner-auth-form"),
  ownerSetupFields: document.querySelector("#owner-setup-fields"),
  ownerSigninFields: document.querySelector("#owner-signin-fields"),
  ownerAccessDescription: document.querySelector("#owner-access-description"),
  ownerSetupName: document.querySelector("#owner-setup-name"),
  ownerSetupEmail: document.querySelector("#owner-setup-email"),
  ownerSetupPasskey: document.querySelector("#owner-setup-passkey"),
  ownerSetupConfirm: document.querySelector("#owner-setup-confirm"),
  ownerSigninEmail: document.querySelector("#owner-signin-email"),
  ownerSigninPasskey: document.querySelector("#owner-signin-passkey"),
  ownerAuthMessage: document.querySelector("#owner-auth-message"),
  ownerAuthSubmit: document.querySelector("#owner-auth-submit"),
  suspensionScope: document.querySelector("#suspension-scope"),
  suspensionNotice: document.querySelector("#suspension-notice"),
  logout: document.querySelector("#logout-button"),
  suspensionLogout: document.querySelector("#suspension-logout-button"),
  profile: document.querySelector("#active-profile"),
  welcomeName: document.querySelector("#welcome-name"),
  welcomeFaculty: document.querySelector("#welcome-faculty"),
  welcomeDepartment: document.querySelector("#welcome-department"),
  welcomeLevel: document.querySelector("#welcome-level"),
  themeToggle: document.querySelector("#theme-toggle"),
  storageAlert: document.querySelector("#storage-alert")
};

let mode = "login";
let currentUser = null;

function showStorageNotice(message) {
  elements.storageAlert.textContent = message;
  elements.storageAlert.hidden = false;
}

function showStorageError(message) {
  showStorageNotice(message);
  elements.authView.hidden = false;
  elements.dashboardView.hidden = true;
  elements.authForm.querySelectorAll("button, input, select").forEach((control) => {
    control.disabled = true;
  });
  elements.demoLogin.disabled = true;
  elements.themeToggle.disabled = true;
}

function readJson(key, fallback, validator) {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`Saved Acadex data for "${key}" is unreadable. Clear this browser's Acadex site data to continue.`);
  }
  if (!validator(value)) {
    throw new Error(`Saved Acadex data for "${key}" has an invalid format. Clear this browser's Acadex site data to continue.`);
  }
  return value;
}

function validRole(role) {
  return role === "admin" || roles.some((entry) => entry.value === role);
}

function validPlacement(faculty, department) {
  const facultyKey = faculty?.trim().toLowerCase();
  const departmentKey = department?.trim().toLowerCase();
  return profileFaculties.some((entry) => entry.name.toLowerCase() === facultyKey &&
    entry.departments.some((name) => name.toLowerCase() === departmentKey));
}

function validAccountPlacement(user) {
  if (user.supabaseRole === "supreme_owner") return true;
  const hasFaculty = profileFaculties.some(({ name }) => name.toLowerCase() === user.faculty?.trim().toLowerCase());
  if (user.supabaseRole === "faculty_head" && hasFaculty) return true;
  return validPlacement(user.faculty, user.department) && levels.includes(user.level);
}

function validRestriction(value, requiredFields) {
  if (value === undefined || value === null) return true;
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    requiredFields.every((field) => typeof value[field] === "string" && value[field].length > 0)
  );
}

function validChatMute(value) {
  if (value === undefined || value === null) return true;
  if (!value || typeof value !== "object" || Array.isArray(value) ||
    !["faculty", "department"].includes(value.scopeType) ||
    !["reason", "mutedAt", "mutedBy", "faculty"].every((field) => typeof value[field] === "string" && value[field].length > 0) ||
    !faculties.some((faculty) => faculty.name === value.faculty)) return false;
  return value.scopeType === "faculty"
    ? value.department === null || value.department === undefined
    : validPlacement(value.faculty, value.department);
}

function validModerator(moderator) {
  if (moderator === undefined || moderator === null) return true;
  if (!moderator || typeof moderator !== "object" || Array.isArray(moderator)) return false;
  if (!["faculty", "department"].includes(moderator.scopeType)) return false;
  if (!faculties.some((faculty) => faculty.name === moderator.faculty)) return false;
  if (moderator.scopeType === "department" && !validPlacement(moderator.faculty, moderator.department)) return false;
  const permissions = moderator.permissions;
  const validPermissions = permissions === undefined || (
    permissions &&
    typeof permissions === "object" &&
    typeof permissions.deleteNonAcademic === "boolean" &&
    typeof permissions.blockChatUsers === "boolean"
  );
  const validBlockedIds = moderator.blockedStudentIds === undefined ||
    (Array.isArray(moderator.blockedStudentIds) && moderator.blockedStudentIds.every((id) => typeof id === "string"));
  const validAlertFlag = moderator.hasTriggeredThreeBlockAlert === undefined ||
    typeof moderator.hasTriggeredThreeBlockAlert === "boolean";
  return validPermissions && validBlockedIds && validAlertFlag &&
    typeof moderator.grantedBy === "string" && typeof moderator.grantedAt === "string";
}

function validVerifiedLeadership(value) {
  if (value === undefined || value === null) return true;
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    roleClaimTypes.includes(value.claimedRole) &&
    validPlacement(value.faculty, value.department) &&
    levels.includes(value.level) &&
    typeof value.claimId === "string" &&
    typeof value.verifiedAt === "string"
  );
}

function isValidUser(user) {
  const isOwner = user && user.role === "superAdmin";
  return Boolean(
    user &&
    typeof user.id === "string" &&
    typeof user.email === "string" &&
    typeof user.fullName === "string" &&
    (user.phoneNumber === undefined || typeof user.phoneNumber === "string") &&
    (user.sharePhoneWithKindred === undefined || typeof user.sharePhoneWithKindred === "boolean") &&
    (user.sharePhonePublicly === undefined || typeof user.sharePhonePublicly === "boolean") &&
    (user.roleStatus === undefined || roleStatusValues.includes(user.roleStatus)) &&
    validVerifiedLeadership(user.verifiedLeadership) &&
    (user.demoSeed === undefined || typeof user.demoSeed === "boolean") &&
    (user.username === undefined || isValidUsername(user.username)) &&
    (user.kindredFriends === undefined || (Array.isArray(user.kindredFriends) && user.kindredFriends.every((friend) => typeof friend === "string"))) &&
    (isOwner || validAccountPlacement(user)) &&
    validRole(user.role) &&
    user.credential &&
    user.credential.algorithm === "PBKDF2" &&
    typeof user.credential.salt === "string" &&
    typeof user.credential.hash === "string" &&
    Number.isInteger(user.credential.iterations) &&
    typeof user.createdAt === "string" &&
    validRestriction(user.blocked, ["reason", "blockedAt", "blockedBy"]) &&
    validChatMute(user.chatMute) &&
    validModerator(user.moderator)
  );
}

function readUsers() {
  const users = readJson(STORAGE_KEYS.users, [], (value) => Array.isArray(value) && value.every(isValidUser));
  let migrated = false;
  const usernames = new Set();
  const normalized = users.map((user) => {
    const username = isValidUsername(user.username) && !usernames.has(user.username)
      ? user.username
      : createUniqueUsername(user.fullName, usernames);
    usernames.add(username);
    const kindredFriends = normalizeKindredFriends(user.kindredFriends, username);
    const phoneNumber = normalizeNigerianPhoneNumber(user.phoneNumber) || "";
    const moderator = user.moderator ? normalizeModeratorBlockState(user.moderator) : user.moderator;
    const normalizedUser = {
      ...user,
      username,
      kindredFriends,
      phoneNumber,
      sharePhoneWithKindred: user.sharePhoneWithKindred !== false,
      sharePhonePublicly: user.sharePhonePublicly === true,
      ...(user.email.toLowerCase() === DEMO_ACCOUNT.email ? { demoSeed: true } : {}),
      ...(moderator ? { moderator } : {})
    };
    if (JSON.stringify(normalizedUser) !== JSON.stringify(user)) migrated = true;
    return normalizedUser;
  });
  if (migrated) saveJson(STORAGE_KEYS.users, normalized);
  return normalized;
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      throw new Error("This browser's local storage is full. Remove some site data and try again.");
    }
    throw new Error(`Could not save Acadex data: ${error.message}`);
  }
}

function isSupabaseBackendError(error) {
  return Number(error?.status) > 0 || Boolean(error?.code);
}

async function syncProfileToSupabase(user, users = readUsers()) {
  if (!supabaseClient) return false;
  try {
    const friendUsernames = (user.kindredFriends || [])
      .map((tag) => tag.replace(/^@/, "").toLowerCase())
      .filter(Boolean);
    let friendIds = users
      .filter((account) => friendUsernames.includes(account.username))
      .map((account) => account.id);
    const sessionUserId = await supabaseClient.auth.getSession();
    if (sessionUserId.error) throw sessionUserId.error;
    if (sessionUserId.data.session?.user?.id !== user.id) return false;
    if (friendUsernames.length) {
      const { data, error } = await supabaseClient
        .from(SUPABASE_TABLES.profileDirectory)
        .select("id,username")
        .in("username", friendUsernames);
      if (error) throw error;
      friendIds = data.map((profile) => profile.id);
    }
    try {
      return await syncSupabaseProfile(user, friendIds);
    } catch (error) {
      showStorageNotice(error.message || "Supabase profile synchronization failed.");
      return false;
    }
  } catch (error) {
    if (isSupabaseNetworkError(error) && !isSupabaseBackendError(error)) {
      showStorageNotice(error.message || "Supabase profile synchronization is unavailable.");
      return false;
    }
    throw error;
  }
}

function restoreStorageValue(key, value) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
}

function commitModerationState(users, escalations = null) {
  const previousUsers = localStorage.getItem(STORAGE_KEYS.users);
  const previousEscalations = localStorage.getItem(OWNER_ESCALATIONS_KEY);
  try {
    saveJson(STORAGE_KEYS.users, users);
    if (escalations !== null) writeOwnerEscalations(escalations);
  } catch (error) {
    try {
      restoreStorageValue(STORAGE_KEYS.users, previousUsers);
      restoreStorageValue(OWNER_ESCALATIONS_KEY, previousEscalations);
      window.dispatchEvent(new CustomEvent("acadex:users-updated"));
      window.dispatchEvent(new CustomEvent("acadex:owner-escalations-updated"));
    } catch (rollbackError) {
      throw new Error(`${error.message} The partial update could not be rolled back: ${rollbackError.message}`);
    }
    throw error;
  }
  window.dispatchEvent(new CustomEvent("acadex:users-updated"));
}

function getCrypto() {
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error("Secure password hashing is unavailable in this browser context. Open Acadex through localhost or a secure connection.");
  }
  return globalThis.crypto;
}

function toBase64(bytes) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function derivePasswordHash(password, salt, iterations = HASH_ITERATIONS) {
  const cryptoApi = getCrypto();
  const material = await cryptoApi.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await cryptoApi.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    256
  );
  return new Uint8Array(bits);
}

async function createCredential(password) {
  const salt = getCrypto().getRandomValues(new Uint8Array(16));
  const hash = await derivePasswordHash(password, salt);
  return { algorithm: "PBKDF2", salt: toBase64(salt), hash: toBase64(hash), iterations: HASH_ITERATIONS };
}

async function verifyPassword(password, credential) {
  const derived = await derivePasswordHash(password, fromBase64(credential.salt), credential.iterations);
  const expected = fromBase64(credential.hash);
  if (derived.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < derived.length; index += 1) difference |= derived[index] ^ expected[index];
  return difference === 0;
}

function newId() {
  const cryptoApi = getCrypto();
  if (typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function setMessage(message = "") {
  elements.message.textContent = message;
}

function appendOptions(select, placeholder, options, selected = "") {
  if (!select) return;
  select.replaceChildren(new Option(placeholder, ""));
  options.forEach((value) => select.add(new Option(value, value)));
  select.value = options.includes(selected) ? selected : "";
}

function populateDepartments(facultySelect, departmentSelect, selectedDepartment = "") {
  const faculty = profileFaculties.find((entry) => entry.name === facultySelect.value);
  const departments = faculty ? faculty.departments : [];
  appendOptions(departmentSelect, "Select Department", departments, selectedDepartment);
  departmentSelect.disabled = !faculty;
}

function populateStaticChoices() {
  appendOptions(elements.faculty, "Select Faculty", profileFaculties.map((entry) => entry.name));
  populateDepartments(elements.faculty, elements.department);
  appendOptions(elements.level, "Select Level", levels);
  elements.role?.replaceChildren(...signupRoles.map((entry) => new Option(entry.label, entry.value)));
}

function setMode(nextMode) {
  mode = nextMode;
  const registering = mode === "register";
  elements.email.readOnly = false;
  elements.username.required = registering;
  elements.phoneNumber.required = registering;
  elements.registerFields.hidden = !registering;
  elements.academicRegistrationFields.hidden = !registering;
  elements.passwordHint.hidden = !registering;
  elements.passwordHint.textContent = "At least 8 characters";
  elements.password.autocomplete = registering ? "new-password" : "current-password";
  elements.password.placeholder = registering ? "Create a password" : "Enter your password";
  elements.password.minLength = registering ? 8 : 1;
  elements.formTitle.textContent = registering ? "Create your account" : "Sign in to your account";
  elements.submitLabel.textContent = registering ? "Create account" : "Sign in";
  elements.loginTab.classList.toggle("is-active", !registering);
  elements.registerTab.classList.toggle("is-active", registering);
  elements.loginTab.setAttribute("aria-selected", String(!registering));
  elements.registerTab.setAttribute("aria-selected", String(registering));
  elements.loginTab.disabled = false;
  elements.registerTab.disabled = false;
  setMessage();
}

function showDashboard(user) {
  currentUser = user;
  setOwnerUser(user);
  let suspension = null;
  try {
    suspension = getApplicableSuspension(user);
  } catch (error) {
    showStorageNotice(error.message || "Could not check academic access status.");
    elements.authView.hidden = true;
    elements.ownerAccessView.hidden = true;
    elements.dashboardView.hidden = true;
    elements.suspensionView.hidden = true;
    return;
  }
  if (suspension) {
    elements.authView.hidden = true;
    elements.ownerAccessView.hidden = true;
    elements.dashboardView.hidden = true;
    elements.suspensionView.hidden = false;
    elements.suspensionScope.textContent = suspension.scopeLabel;
    elements.suspensionNotice.textContent = suspension.notice;
    setHubUser(null);
    setChatUser(null);
    setUploadUser(null);
    return;
  }
  elements.suspensionView.hidden = true;
  elements.authView.hidden = true;
  elements.ownerAccessView.hidden = true;
  elements.dashboardView.hidden = false;
  elements.storageAlert.hidden = true;
  const role = roles.find((entry) => entry.value === user.role);
  const leadership = user.verifiedLeadership;
  const moderatorTag = user.moderator ? " · Chat Moderator" : "";
  const leadershipTag = leadership
    ? ` · ${leadership.claimedRole === "COURSE_REP" ? "Verified Course Rep" : "Verified Faculty Head"}`
    : "";
  elements.welcomeName.textContent = redactEmailAddresses(user.fullName).trim().split(/\s+/)[0];
  elements.welcomeFaculty.textContent = user.role === "superAdmin" ? "Portal Owner" : user.faculty;
  elements.welcomeDepartment.textContent = user.role === "superAdmin" ? "Global moderation scope" : user.department;
  elements.welcomeLevel.textContent = user.role === "superAdmin" ? "All levels" : user.level;
  elements.profile.textContent = `${redactEmailAddresses(user.fullName)} · ${usernameTag(user.username)} · ${role ? role.label : "Student"}${leadershipTag}${moderatorTag}`;
  elements.leadershipStatus.hidden = true;
  elements.leadershipStatusText.textContent = "";
  if (user.roleStatus === "pending_verification") {
    elements.leadershipStatus.hidden = false;
    elements.leadershipStatusText.textContent = "Your leadership claim is awaiting peer verification. The poll requires 30 confirmations, or 24 hours without opposition, before leadership permissions unlock. A reject vote sends the claim to the Supreme Owner for review.";
  } else if (leadership) {
    elements.leadershipStatus.hidden = false;
    elements.leadershipStatusText.textContent = `Your ${leadership.claimedRole === "COURSE_REP" ? "Course Rep" : "Faculty Head"} role is peer-verified and active.`;
  } else if (user.roleStatus === "rejected" || user.roleStatus === "revoked") {
    elements.leadershipStatus.hidden = false;
    elements.leadershipStatusText.textContent = user.roleStatus === "rejected"
      ? "Your leadership claim was not approved. Your student account remains active."
      : "Your leadership permissions were revoked. Your student account remains active.";
  }
  setHubUser(user);
  setChatUser(user);
  setUploadUser(user);
}

function showAuth(message = "") {
  currentUser = null;
  elements.dashboardView.hidden = true;
  elements.ownerAccessView.hidden = true;
  elements.suspensionView.hidden = true;
  elements.authView.hidden = false;
  elements.password.value = "";
  setHubUser(null);
  setChatUser(null);
  setUploadUser(null);
  setOwnerUser(null);
  setMode("login");
  setMessage(message);
  elements.email.focus();
}

function startSession(user) {
  checkExpiredRoleClaims();
  const refreshedUser = readUsers().find((account) => account.id === user.id);
  if (!refreshedUser) throw new Error("This account no longer exists.");
  user = refreshedUser;
  if (user.blocked) throw new Error(`This account is blocked: ${user.blocked.reason}`);
  saveJson(STORAGE_KEYS.session, { userId: user.id, signedInAt: new Date().toISOString() });
  if (user.role === "superAdmin" && location.hash !== "#owner-panel") location.hash = "#owner-panel";
  showDashboard(user);
}

function validateProfileForm() {
  const fullName = elements.fullName.value.trim();
  const username = elements.username.value.trim().replace(/^@/, "").toLowerCase();
  const phoneNumber = normalizeNigerianPhoneNumber(elements.phoneNumber.value);
  const faculty = elements.faculty.value;
  const department = elements.department.value;
  const level = elements.level.value;
  const password = elements.password.value;
  if (fullName.length < 2) throw new Error("Enter your full name.");
  if (fullName.length > 80) throw new Error("Your name must be 80 characters or fewer.");
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(fullName)) throw new Error("Do not include an email address in your display name.");
  if (!isValidUsername(username)) throw new Error("Username must be 3–20 lowercase letters, numbers, or underscores.");
  if (!phoneNumber) throw new Error("Enter a valid Nigerian mobile number, such as 08012345678 or +2348012345678.");
  if (!validPlacement(faculty, department)) throw new Error("Choose a faculty and a department within that faculty.");
  if (!levels.includes(level)) throw new Error("Choose your current level.");
  if (!signupRoles.some((entry) => entry.value === elements.role.value)) throw new Error("Choose a Student, Course Rep, or Faculty Head role.");
  if (password.length < 8) throw new Error("Your password must be at least 8 characters.");
  if (password.length > 128) throw new Error("Your password must be 128 characters or fewer.");
  return { fullName, username, phoneNumber, faculty, department, level, password, role: elements.role.value };
}

function createNotification(recipientUserId, type, message, claimId = null, rosterId = null) {
  return {
    id: newId(),
    recipientUserId,
    type,
    message,
    claimId,
    rosterId,
    status: "unread",
    createdAt: new Date().toISOString()
  };
}

function commitLeadershipState({ users, claims, notifications, rosters, escalations }) {
  const updates = [];
  if (users) updates.push([STORAGE_KEYS.users, users, (value) => Array.isArray(value) && value.every(isValidUser), "acadex:users-updated"]);
  if (claims) updates.push([ROLE_CLAIMS_KEY, claims, (value) => Array.isArray(value) && value.every(isRoleClaim), "acadex:role-claims-updated"]);
  if (notifications) updates.push([NOTIFICATIONS_KEY, notifications, (value) => Array.isArray(value) && value.every(isAcadexNotification), "acadex:notifications-updated"]);
  if (rosters) updates.push([CLASS_ROSTERS_KEY, rosters, (value) => Array.isArray(value) && value.every(isClassRosterEntry), "acadex:class-rosters-updated"]);
  if (escalations) updates.push([OWNER_ESCALATIONS_KEY, escalations, (value) => Array.isArray(value) && value.every(isOwnerEscalation), "acadex:owner-escalations-updated"]);
  updates.forEach(([, value, validate]) => {
    if (!validate(value)) throw new Error("The leadership or roster update is invalid.");
  });
  const previous = updates.map(([key]) => [key, localStorage.getItem(key)]);
  try {
    updates.forEach(([key, value]) => saveJson(key, value));
  } catch (error) {
    previous.forEach(([key, value]) => restoreStorageValue(key, value));
    throw error;
  }
  updates.forEach(([, , , eventName]) => window.dispatchEvent(new CustomEvent(eventName)));
}

function roleClaimScopeMatches(claim, faculty, department, level) {
  return claim.claimedRole === "COURSE_REP"
    ? claim.department === department && claim.level === level
    : claim.faculty === faculty;
}

function eligibleClaimVoters(claim, users) {
  return users.filter((user) => {
    if (user.id === claim.claimantUserId || user.role === "superAdmin") return false;
    return claim.claimedRole === "COURSE_REP"
      ? user.faculty === claim.faculty && user.department === claim.department && user.level === claim.level
      : user.faculty === claim.faculty;
  });
}

function claimNotifications(claim, users, notifications) {
  const roleName = claim.claimedRole === "COURSE_REP" ? "Course Rep" : "Faculty Head";
  const scope = claim.claimedRole === "COURSE_REP"
    ? `${claim.department}, ${claim.level}`
    : claim.faculty;
  const message = `${usernameTag(claim.claimantUsername)} is seeking peer verification as ${roleName} for ${scope}. Review the poll and confirm or reject.`;
  eligibleClaimVoters(claim, users).forEach((user) => {
    notifications.push(createNotification(user.id, "ROLE_CLAIM", message, claim.id));
  });
}

function applyClaimStatus(claim, status, users, notifications) {
  notifications.forEach((item) => {
    if (item.type === "ROLE_CLAIM" && item.claimId === claim.id) item.status = "read";
  });
  const claimantIndex = users.findIndex((user) => user.id === claim.claimantUserId);
  if (claimantIndex < 0) throw new Error("The claimant account no longer exists.");
  const claimant = users[claimantIndex];
  if (status === "approved") {
    if (claimant.verifiedLeadership && claimant.verifiedLeadership.claimId !== claim.id) {
      throw new Error("This student already holds a different verified leadership role.");
    }
    users[claimantIndex] = {
      ...claimant,
      roleStatus: "active",
      verifiedLeadership: {
        claimedRole: claim.claimedRole,
        faculty: claim.faculty,
        department: claim.department,
        level: claim.level,
        claimId: claim.id,
        verifiedAt: new Date().toISOString()
      }
    };
    notifications.push(createNotification(
      claimant.id,
      "ROLE_CLAIM_APPROVED",
      `Your ${claim.claimedRole === "COURSE_REP" ? "Course Rep" : "Faculty Head"} claim is approved. Your leadership permissions are now active.`,
      claim.id
    ));
  } else {
    users[claimantIndex] = {
      ...claimant,
      roleStatus: status,
      ...(claimant.verifiedLeadership?.claimId === claim.id ? { verifiedLeadership: null } : {})
    };
    if (status === "rejected") {
      notifications.push(createNotification(
        claimant.id,
        "ROLE_CLAIM_REJECTED",
        "The Supreme Owner did not approve this leadership claim. Your student account remains active.",
        claim.id
      ));
    }
  }
  return users;
}

function addRosterConsent(roster, user, notifications) {
  const updatedRoster = {
    ...roster,
    matchedUserId: user.id,
    status: "pending_consent",
    updatedAt: new Date().toISOString()
  };
  notifications.push(createNotification(
    user.id,
    "ROSTER_CONSENT",
    `Your Course Rep added you to the ${roster.department} ${roster.level} Class Directory. Accept to link your @username so classmates can find you?`,
    null,
    roster.id
  ));
  return updatedRoster;
}

function matchUnmatchedRostersForUser(rosters, user, notifications) {
  const normalizedName = normalizePersonName(user.fullName);
  return rosters.map((roster) => {
    if (roster.status !== "unmatched" ||
      roster.faculty !== user.faculty ||
      roster.department !== user.department ||
      roster.level !== user.level ||
      roster.normalizedName !== normalizedName) return roster;
    return addRosterConsent(roster, user, notifications);
  });
}

function findPendingScopeClaim(claims, role, faculty, department, level) {
  return claims.find((claim) => (
    claim.status === "pending" &&
    claim.claimedRole === role &&
    roleClaimScopeMatches(claim, faculty, department, level)
  ));
}

async function registerAccount(email) {
  const profile = validateProfileForm();
  checkExpiredRoleClaims();
  let users = readUsers();
  let claims = readRoleClaims();
  let notifications = readNotifications();
  let rosters = readClassRosters();
  if (users.some((user) => user.email.toLowerCase() === email.toLowerCase())) throw new Error("An account already uses this email. Sign in instead.");
  if (users.some((user) => user.username === profile.username)) throw new Error("That username is already taken. Choose another.");
  if (profile.role !== "student" && findPendingScopeClaim(claims, profile.role, profile.faculty, profile.department, profile.level)) {
    throw new Error("There is already a pending leadership claim for this scope. Wait for that verification poll to resolve.");
  }
  const credential = await createCredential(profile.password);
  users = readUsers();
  claims = readRoleClaims();
  notifications = readNotifications();
  rosters = readClassRosters();
  if (users.some((user) => user.email.toLowerCase() === email.toLowerCase())) throw new Error("An account already uses this email. Sign in instead.");
  if (users.some((user) => user.username === profile.username)) throw new Error("That username is already taken. Choose another.");
  if (profile.role !== "student" && findPendingScopeClaim(claims, profile.role, profile.faculty, profile.department, profile.level)) {
    throw new Error("There is already a pending leadership claim for this scope. Wait for that verification poll to resolve.");
  }
  let accountId = newId();
  let remoteSignup = null;
  let supabaseFailureMessage = "";
  if (supabaseClient) {
    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password: profile.password,
        options: {
          data: {
            full_name: profile.fullName,
            username: profile.username,
            phone_number: profile.phoneNumber,
            faculty: profile.faculty,
            department: profile.department,
            level: profile.level,
            role: "student"
          }
        }
      });
      if (error) throw error;
      if (!data.user) throw new Error("Supabase did not return a registered account.");
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error("An account already uses this email. Sign in instead.");
      }
      accountId = data.user.id;
      remoteSignup = data;
    } catch (error) {
      if (isSupabaseBackendError(error) || !isSupabaseNetworkError(error)) throw error;
      supabaseFailureMessage = error.message || "";
    }
  }
  const createdAt = new Date();
  const roleClaimId = profile.role === "student" ? null : newId();
  const user = {
    id: accountId,
    email,
    fullName: profile.fullName,
    username: profile.username,
    phoneNumber: profile.phoneNumber,
    sharePhoneWithKindred: true,
    sharePhonePublicly: false,
    kindredFriends: [],
    faculty: profile.faculty,
    department: profile.department,
    level: profile.level,
    role: "student",
    roleStatus: profile.role === "student" ? "active" : "pending_verification",
    credential,
    createdAt: createdAt.toISOString()
  };
  users.push(user);
  rosters = matchUnmatchedRostersForUser(rosters, user, notifications);
  if (roleClaimId) {
    const claim = {
      id: roleClaimId,
      claimantUserId: user.id,
      claimantName: user.fullName,
      claimantUsername: user.username,
      claimedRole: profile.role,
      faculty: user.faculty,
      department: user.department,
      level: user.level,
      yesVoterIds: [],
      noVoterIds: [],
      status: "pending",
      createdAt: createdAt.toISOString(),
      expiresAt: new Date(createdAt.getTime() + 86400000).toISOString()
    };
    claims.push(claim);
    claimNotifications(claim, users, notifications);
  }
  claims.forEach((claim) => {
    if (claim.status !== "pending" || claim.claimantUserId === user.id) return;
    const isEligible = claim.claimedRole === "COURSE_REP"
      ? user.faculty === claim.faculty && user.department === claim.department && user.level === claim.level
      : user.faculty === claim.faculty;
    if (isEligible && !notifications.some((item) => item.recipientUserId === user.id && item.claimId === claim.id)) {
      notifications.push(createNotification(
        user.id,
        "ROLE_CLAIM",
        `${usernameTag(claim.claimantUsername)} is seeking peer verification as ${claim.claimedRole === "COURSE_REP" ? "Course Rep" : "Faculty Head"}. Review the poll and confirm or reject.`,
        claim.id
      ));
    }
  });
  commitLeadershipState({ users, claims, notifications, rosters });
  if (remoteSignup?.session) {
    await syncProfileToSupabase(user, users);
  }
  if (remoteSignup && !remoteSignup.session) {
    return { confirmationRequired: true };
  }
  startSession(user);
  return { offlineMode: !remoteSignup, supabaseFailureMessage };
}

function checkExpiredRoleClaims() {
  const claims = readRoleClaims();
  const now = Date.now();
  const expired = claims.filter((claim) => (
    claim.status === "pending" &&
    claim.noVoterIds.length === 0 &&
    now >= Date.parse(claim.expiresAt)
  ));
  if (!expired.length) return 0;
  const users = readUsers();
  const notifications = readNotifications();
  expired.forEach((claim) => {
    applyClaimStatus(claim, "approved", users, notifications);
    claim.status = "approved";
  });
  commitLeadershipState({ users, claims, notifications });
  if (currentUser && expired.some((claim) => claim.claimantUserId === currentUser.id)) {
    updateCurrentUserFromStorage();
  }
  return expired.length;
}

function updateCurrentUserFromStorage() {
  if (!currentUser) return;
  const refreshed = readUsers().find((user) => user.id === currentUser.id);
  if (refreshed) showDashboard(refreshed);
}

async function voteRoleClaim(claimId, vote) {
  if (!currentUser) throw new Error("Sign in to vote on a leadership claim.");
  if (!["yes", "no"].includes(vote)) throw new Error("Choose Confirm or Reject.");
  checkExpiredRoleClaims();
  const users = readUsers();
  const voter = users.find((user) => user.id === currentUser.id);
  if (!voter || voter.role === "superAdmin" || voter.blocked) throw new Error("This account cannot vote on leadership claims.");
  const claims = readRoleClaims();
  const claim = claims.find((entry) => entry.id === claimId);
  if (!claim || claim.status !== "pending") throw new Error("This leadership poll is no longer open.");
  if (Date.now() >= Date.parse(claim.expiresAt)) throw new Error("The 24-hour voting period has ended. This claim is awaiting Supreme Owner review.");
  if (claim.claimantUserId === voter.id) throw new Error("You cannot vote on your own leadership claim.");
  const eligible = claim.claimedRole === "COURSE_REP"
    ? voter.faculty === claim.faculty && voter.department === claim.department && voter.level === claim.level
    : voter.faculty === claim.faculty;
  if (!eligible) throw new Error("This leadership poll is outside your academic voting scope.");
  if (claim.yesVoterIds.includes(voter.id) || claim.noVoterIds.includes(voter.id)) {
    throw new Error("You have already voted on this claim.");
  }
  if (vote === "yes") claim.yesVoterIds.push(voter.id);
  else claim.noVoterIds.push(voter.id);

  const notifications = readNotifications().map((item) => (
    item.type === "ROLE_CLAIM" && item.claimId === claim.id && item.recipientUserId === voter.id
      ? { ...item, status: "read" }
      : item
  ));
  const updates = { claims, notifications };
  if (vote === "no") {
    const escalations = readOwnerEscalations();
    const reason = `Reject vote for leadership claim ${claim.id}.`;
    const alreadyEscalated = escalations.some((item) => (
      item.type === "ROLE_CLAIM_DISPUTE" && item.targetStudentId === claim.claimantUserId && item.reason.includes(claim.id)
    ));
    if (!alreadyEscalated) {
      escalations.push({
        id: newId(),
        type: "ROLE_CLAIM_DISPUTE",
        modId: voter.id,
        modName: voter.fullName,
        targetStudentId: claim.claimantUserId,
        targetStudentName: claim.claimantName,
        reason,
        status: "unread",
        createdAt: new Date().toISOString()
      });
    }
    updates.escalations = escalations;
  }
  if (claim.yesVoterIds.length >= 30 && claim.noVoterIds.length === 0) {
    applyClaimStatus(claim, "approved", users, notifications);
    claim.status = "approved";
    updates.users = users;
  }
  commitLeadershipState(updates);
  return claim.status === "approved"
    ? "Thirty confirmations reached. The leadership role is now active."
    : vote === "no"
      ? "Your rejection was recorded. The claim is now flagged for Supreme Owner review."
      : `${claim.yesVoterIds.length} of 30 confirmations recorded.`;
}

async function reportRoleClaim(claimId) {
  if (!currentUser) throw new Error("Sign in to report a leadership claim.");
  const claims = readRoleClaims();
  const claim = claims.find((entry) => entry.id === claimId);
  if (!claim || !["pending", "approved"].includes(claim.status)) throw new Error("This claim is no longer reportable.");
  if (claim.claimantUserId === currentUser.id) throw new Error("You cannot report your own leadership claim.");
  const escalations = readOwnerEscalations();
  if (escalations.some((item) => (
    item.type === "ROLE_CLAIM_DISPUTE" &&
    item.modId === currentUser.id &&
    item.reason.includes(claim.id)
  ))) throw new Error("You have already reported this leadership claim.");
  escalations.push({
    id: newId(),
    type: "ROLE_CLAIM_DISPUTE",
    modId: currentUser.id,
    modName: currentUser.fullName,
    targetStudentId: claim.claimantUserId,
    targetStudentName: claim.claimantName,
    reason: `Reported possible mix-up or false claim ${claim.id}.`,
    status: "unread",
    createdAt: new Date().toISOString()
  });
  commitLeadershipState({ escalations });
  return "Your report was sent to the Supreme Owner.";
}

async function resolveRoleClaim(claimId, decision) {
  if (!currentUser || currentUser.role !== "superAdmin") throw new Error("Only the Supreme Owner can resolve leadership claims.");
  if (!["approve", "reject", "revoke"].includes(decision)) throw new Error("Choose approve, reject, or revoke.");
  const claims = readRoleClaims();
  const claim = claims.find((entry) => entry.id === claimId);
  if (!claim) throw new Error("This leadership claim no longer exists.");
  if ((decision === "approve" || decision === "reject") && claim.status !== "pending") {
    throw new Error("Only a pending claim can be approved or rejected.");
  }
  if (decision === "revoke" && claim.status !== "approved") throw new Error("Only an approved leadership role can be revoked.");
  const users = readUsers();
  const notifications = readNotifications();
  const status = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "revoked";
  applyClaimStatus(claim, status, users, notifications);
  claim.status = status;
  commitLeadershipState({ users, claims, notifications });
  updateCurrentUserFromStorage();
  return status;
}

async function reassignRoleClaim(claimId, usernameValue) {
  if (!currentUser || currentUser.role !== "superAdmin") throw new Error("Only the Supreme Owner can reassign leadership roles.");
  const username = String(usernameValue || "").trim().replace(/^@/, "").toLowerCase();
  if (!isValidUsername(username)) throw new Error("Enter a valid @username.");
  const claims = readRoleClaims();
  const claim = claims.find((entry) => entry.id === claimId);
  if (!claim) throw new Error("This claim no longer exists.");
  const users = readUsers();
  const target = users.find((user) => user.username === username);
  if (!target || target.role === "superAdmin") throw new Error("No student account matches that @username.");
  const matchesScope = claim.claimedRole === "COURSE_REP"
    ? target.faculty === claim.faculty && target.department === claim.department && target.level === claim.level
    : target.faculty === claim.faculty;
  if (!matchesScope) throw new Error("That student does not belong to this claim's faculty and department/level scope.");
  if (target.verifiedLeadership && target.verifiedLeadership.claimId !== claim.id) {
    throw new Error("That student already holds a different verified leadership role.");
  }
  if (readRoleClaims().some((entry) => (
    entry.id !== claim.id &&
    entry.claimantUserId === target.id &&
    entry.status === "pending"
  ))) throw new Error("That student already has another pending leadership claim.");
  const oldClaimant = users.find((user) => user.id === claim.claimantUserId);
  if (oldClaimant && oldClaimant.id !== target.id) {
    if (oldClaimant.verifiedLeadership?.claimId === claim.id) oldClaimant.verifiedLeadership = null;
    oldClaimant.roleStatus = "active";
  }
  claim.claimantUserId = target.id;
  claim.claimantName = target.fullName;
  claim.claimantUsername = target.username;
  claim.yesVoterIds = claim.yesVoterIds.filter((id) => id !== target.id);
  claim.noVoterIds = claim.noVoterIds.filter((id) => id !== target.id);
  claim.status = "approved";
  const notifications = readNotifications();
  applyClaimStatus(claim, "approved", users, notifications);
  commitLeadershipState({ users, claims, notifications });
  updateCurrentUserFromStorage();
  return "The leadership role was reassigned and activated.";
}

async function respondToRosterConsent(rosterId, decision) {
  if (!currentUser || !["accept", "decline"].includes(decision)) throw new Error("Choose whether to accept or decline the class directory link.");
  const rosters = readClassRosters();
  const roster = rosters.find((entry) => entry.id === rosterId);
  if (!roster || roster.matchedUserId !== currentUser.id || roster.status !== "pending_consent") {
    throw new Error("This class directory invitation is no longer available.");
  }
  if (decision === "accept" &&
    (currentUser.faculty !== roster.faculty || currentUser.department !== roster.department || currentUser.level !== roster.level)) {
    throw new Error("Your current academic scope no longer matches this class directory invitation.");
  }
  roster.status = decision === "accept" ? "accepted" : "declined";
  roster.updatedAt = new Date().toISOString();
  const notifications = readNotifications().map((item) => (
    item.rosterId === rosterId && item.recipientUserId === currentUser.id
      ? { ...item, status: "read" }
      : item
  ));
  commitLeadershipState({ rosters, notifications });
  return decision === "accept" ? "Your @username is now visible in the class directory." : "You declined the class directory invitation.";
}

async function markNotificationRead(notificationId) {
  if (!currentUser) throw new Error("Sign in to update notifications.");
  const notifications = readNotifications();
  const item = notifications.find((entry) => entry.id === notificationId && entry.recipientUserId === currentUser.id);
  if (!item) throw new Error("This notification is no longer available.");
  if (item.status === "read") return;
  item.status = "read";
  commitLeadershipState({ notifications });
}

async function uploadClassList({ faculty, department, level, names }) {
  if (!currentUser) throw new Error("Sign in to upload a class list.");
  const activeUser = readUsers().find((user) => user.id === currentUser.id);
  const isOwner = activeUser && activeUser.role === "superAdmin";
  if (!activeUser || activeUser.blocked || !validPlacement(faculty, department) || !levels.includes(level)) {
    throw new Error("Choose a valid faculty, department, and level for this class list.");
  }
  if (!isOwner && !hasVerifiedLeadership(activeUser, "COURSE_REP", faculty, department, level)) {
    throw new Error("Only the verified Course Rep for this department and level can upload its class list.");
  }
  if (typeof names !== "string" || names.length > 10000) throw new Error("Paste a class list of no more than 10,000 characters.");
  const parsedNames = [];
  const seen = new Set();
  names.split(/\r?\n/).forEach((line) => {
    const rawFullName = line.trim().replace(/\s+/g, " ");
    const normalizedName = normalizePersonName(rawFullName);
    if (!rawFullName || seen.has(normalizedName)) return;
    if (rawFullName.length < 2 || rawFullName.length > 80 || /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(rawFullName)) {
      throw new Error("Each class list entry must be a name between 2 and 80 characters, not an email address.");
    }
    seen.add(normalizedName);
    parsedNames.push({ rawFullName, normalizedName });
  });
  if (!parsedNames.length || parsedNames.length > 200) throw new Error("Paste between one and 200 student names.");
  const users = readUsers();
  const rosters = readClassRosters();
  const notifications = readNotifications();
  const now = new Date().toISOString();
  parsedNames.forEach(({ rawFullName, normalizedName }) => {
    const existing = rosters.find((entry) => (
      entry.faculty === faculty &&
      entry.department === department &&
      entry.level === level &&
      entry.normalizedName === normalizedName
    ));
    if (existing && existing.status !== "unmatched") return;
    const roster = existing || {
      id: newId(),
      faculty,
      department,
      level,
      submittedByUserId: activeUser.id,
      rawFullName,
      normalizedName,
      matchedUserId: null,
      status: "unmatched",
      updatedAt: now
    };
    roster.submittedByUserId = activeUser.id;
    roster.rawFullName = rawFullName;
    roster.updatedAt = now;
    const match = users.find((user) => (
      user.role !== "superAdmin" &&
      user.faculty === faculty &&
      user.department === department &&
      user.level === level &&
      normalizePersonName(user.fullName) === normalizedName
    ));
    if (match) Object.assign(roster, addRosterConsent(roster, match, notifications));
    else {
      roster.matchedUserId = null;
      roster.status = "unmatched";
    }
    if (!existing) rosters.push(roster);
  });
  commitLeadershipState({ rosters, notifications });
  return `Saved ${parsedNames.length} class list name${parsedNames.length === 1 ? "" : "s"}. Matched students will receive an opt-in invitation.`;
}

async function createOwnerAccount(fullName, email, passkey) {
  const users = readUsers();
  if (users.some((user) => user.role === "superAdmin")) throw new Error("A Portal Owner is already set up in this browser. Sign in instead.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid Owner email address.");
  if (users.some((user) => user.email.toLowerCase() === email.toLowerCase())) throw new Error("That email already belongs to another account. Choose a different Owner email.");
  if (fullName.length < 2 || fullName.length > 80) throw new Error("Enter a display name between 2 and 80 characters.");
  if (passkey.length < 12 || passkey.length > 128) throw new Error("Supreme Owner Passkey must be between 12 and 128 characters.");
  const user = {
    id: newId(),
    email,
    fullName,
    username: createUniqueUsername(fullName, new Set(users.map((account) => account.username).filter(isValidUsername))),
    kindredFriends: [],
    phoneNumber: "",
    sharePhoneWithKindred: true,
    sharePhonePublicly: false,
    faculty: "",
    department: "",
    level: "",
    role: "superAdmin",
    credential: await createCredential(passkey),
    createdAt: new Date().toISOString()
  };
  users.push(user);
  saveJson(STORAGE_KEYS.users, users);
  location.hash = "#owner-panel";
  startSession(user);
}

async function signIn(email, password) {
  if (!supabaseClient) throw new Error("The Supabase library did not load. Reload the page and try again.");
  const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const remoteUser = data?.user;
  if (!remoteUser) throw new Error("Supabase did not return an authenticated account.");

  try {
    const cachedUsers = readUsers();
    const cached = cachedUsers.find((account) => account.id === remoteUser.id);
    const metadata = remoteUser.user_metadata || {};
    const fallback = cached || {
      id: remoteUser.id,
      email,
      fullName: metadata.full_name || "",
      username: metadata.username || "",
      phoneNumber: metadata.phone_number || "",
      sharePhoneWithKindred: true,
      sharePhonePublicly: false,
      kindredFriends: [],
      faculty: metadata.faculty || "",
      department: metadata.department || "",
      level: metadata.level || "",
      role: "student",
      roleStatus: "active",
      createdAt: remoteUser.created_at || new Date().toISOString()
    };
    const { data: profile, error: profileError } = await supabaseClient
      .from(SUPABASE_TABLES.profiles)
      .select("*")
      .eq("id", remoteUser.id)
      .maybeSingle();
    if (profileError) {
      showStorageNotice(profileError.message);
    }
    const user = {
      ...fallback,
      ...(profile ? fromSupabaseProfile(profile, email, fallback) : {}),
      id: remoteUser.id,
      email,
      credential: cached?.credential || await createCredential(password),
      createdAt: fallback.createdAt || remoteUser.created_at || new Date().toISOString()
    };
    if (!user.username || !validAccountPlacement(user)) {
      throw new Error("Your Supabase profile is incomplete. Complete a valid Acadex profile before signing in.");
    }
    const nextUsers = cachedUsers.some((account) => account.id === user.id)
      ? cachedUsers.map((account) => account.id === user.id ? user : account)
      : [...cachedUsers, user];
    saveJson(STORAGE_KEYS.users, nextUsers);
    if (!profile) {
      try {
        await syncProfileToSupabase(user, nextUsers);
      } catch (error) {
        showStorageNotice(error.message);
      }
    }
    if (user.kindredFriendIds?.length) {
      try {
        const { data: friends, error } = await supabaseClient
          .from(SUPABASE_TABLES.profileDirectory)
          .select("id,username")
          .in("id", user.kindredFriendIds);
        if (error) throw error;
        user.kindredFriends = normalizeKindredFriends(friends.map((friend) => usernameTag(friend.username)), user.username);
        saveJson(STORAGE_KEYS.users, nextUsers.map((account) => account.id === user.id ? user : account));
      } catch (error) {
        showStorageNotice(`Your profile loaded, but Kindred Friends could not be synchronized: ${error.message}`);
      }
    }
    try {
      startSession(user);
    } catch (error) {
      await supabaseClient.auth.signOut();
      throw error;
    }
  } catch (error) {
    throw new Error(`Supabase sign-in failed: ${error.message || "the profile could not be loaded."}`);
  }
}

async function signInOwner(email, passkey) {
  const owner = readUsers().find((user) => user.role === "superAdmin" && user.email.toLowerCase() === email.toLowerCase());
  if (!owner || !(await verifyPassword(passkey, owner.credential))) {
    throw new Error("The Owner email or Supreme Owner Passkey is incorrect.");
  }
  location.hash = "#owner-panel";
  startSession(owner);
}

async function quickLogin() {
  setMessage();
  setBusy(true);
  try {
    const users = readUsers();
    let user = users.find((account) => account.email === DEMO_ACCOUNT.email);
    if (!user) {
      user = {
        id: newId(),
        email: DEMO_ACCOUNT.email,
        fullName: "SUMAS Demo Student",
        username: createUniqueUsername("SUMAS Demo Student", new Set(users.map((account) => account.username).filter(isValidUsername))),
        kindredFriends: [],
        phoneNumber: "",
        sharePhoneWithKindred: true,
        sharePhonePublicly: false,
        demoSeed: true,
        faculty: "Faculty of Natural & Applied Sciences",
        department: "Computer Science",
        level: "200 Level",
        role: "student",
        credential: await createCredential(DEMO_ACCOUNT.password),
        createdAt: new Date().toISOString()
      };
      users.push(user);
      saveJson(STORAGE_KEYS.users, users);
    } else if (!(await verifyPassword(DEMO_ACCOUNT.password, user.credential))) {
      throw new Error("The demo account already exists with a different password. Use regular sign-in or another email.");
    }
    if (user.role === "superAdmin") throw new Error("The demo account cannot be used for Owner access.");
    startSession(user);
  } catch (error) {
    setMessage(error.message || "Demo sign-in failed.");
  } finally {
    setBusy(false);
  }
}

function setBusy(isBusy) {
  elements.submitButton.disabled = isBusy;
  elements.demoLogin.disabled = isBusy;
  elements.submitButton.querySelector("svg").hidden = isBusy;
  elements.submitLabel.textContent = isBusy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account";
}

async function handleSubmit(event) {
  event.preventDefault();
  setMessage();
  if (!elements.authForm.reportValidity()) return;
  const email = elements.email.value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setMessage("Enter a valid email address.");
    elements.email.focus();
    return;
  }
  setBusy(true);
  try {
    if (mode === "register") {
      const result = await registerAccount(email);
      if (result?.confirmationRequired) {
        setMessage("Your account is registered with Supabase. Check your email to confirm it, then sign in.");
      } else if (result?.offlineMode) {
        showStorageNotice(result.supabaseFailureMessage || "Supabase is unavailable. Your account is stored in this browser and will not sync until online.");
      }
    }
    else await signIn(email, elements.password.value);
  } catch (error) {
    setMessage(error.message || "We couldn't complete your request. Please try again.");
  } finally {
    setBusy(false);
  }
}

function setOwnerAuthMode(isSetup) {
  elements.ownerSetupFields.hidden = !isSetup;
  elements.ownerSigninFields.hidden = isSetup;
  elements.ownerSetupFields.querySelectorAll("input").forEach((input) => { input.disabled = !isSetup; });
  elements.ownerSigninFields.querySelectorAll("input").forEach((input) => { input.disabled = isSetup; });
  elements.ownerAccessDescription.textContent = isSetup
    ? "Claim the local Owner account with an email you control and a private passkey. Setup closes after the Owner is created."
    : "Enter the registered Owner email and Supreme Owner Passkey.";
  elements.ownerAuthSubmit.textContent = isSetup ? "Create Supreme Owner Account" : "Owner Sign-In";
}

function showOwnerAccess() {
  try {
    const ownerExists = readUsers().some((user) => user.role === "superAdmin");
    elements.ownerSetupName.value = "";
    elements.ownerSetupEmail.value = "";
    elements.ownerSetupPasskey.value = "";
    elements.ownerSetupConfirm.value = "";
    elements.ownerSigninEmail.value = "";
    elements.ownerSigninPasskey.value = "";
    elements.authView.hidden = true;
    elements.dashboardView.hidden = true;
    elements.suspensionView.hidden = true;
    elements.ownerAccessView.hidden = false;
    setOwnerAuthMode(!ownerExists);
    elements.ownerAuthMessage.textContent = "";
    if (ownerExists) elements.ownerSigninEmail.focus();
    else elements.ownerSetupEmail.focus();
  } catch (error) {
    elements.ownerAccessView.hidden = true;
    elements.authView.hidden = false;
    elements.dashboardView.hidden = true;
    showStorageNotice(error.message || "Owner access could not read local account data.");
  }
}

async function handleOwnerAuthSubmit(event) {
  event.preventDefault();
  elements.ownerAuthMessage.textContent = "";
  const isSetup = elements.ownerSetupFields.hidden === false;
  const activeFields = isSetup ? elements.ownerSetupFields : elements.ownerSigninFields;
  if (!elements.ownerAuthForm.reportValidity()) return;
  elements.ownerAuthSubmit.disabled = true;
  try {
    if (isSetup) {
      const email = elements.ownerSetupEmail.value.trim().toLowerCase();
      const fullName = elements.ownerSetupName.value.trim() || "Supreme Owner";
      const passkey = elements.ownerSetupPasskey.value;
      if (passkey !== elements.ownerSetupConfirm.value) throw new Error("The passkey confirmation does not match.");
      await createOwnerAccount(fullName, email, passkey);
    } else {
      const email = elements.ownerSigninEmail.value.trim().toLowerCase();
      await signInOwner(email, elements.ownerSigninPasskey.value);
    }
  } catch (error) {
    elements.ownerAuthMessage.textContent = error.message || "Owner authentication failed.";
  } finally {
    elements.ownerAuthSubmit.disabled = false;
    elements.ownerSetupPasskey.value = "";
    elements.ownerSetupConfirm.value = "";
    elements.ownerSigninPasskey.value = "";
    activeFields.querySelectorAll("input").forEach((input) => { input.disabled = false; });
  }
}

function handleOwnerRoute() {
  const route = location.hash.slice(1);
  if (route === "owner-access") {
    if (currentUser && currentUser.role === "superAdmin") {
      location.hash = "#owner-panel";
      return;
    }
    showOwnerAccess();
    return;
  }
  if (route === "owner-panel") {
    if (!currentUser || currentUser.role !== "superAdmin") {
      location.hash = currentUser ? "#overview" : "";
      return;
    }
    elements.ownerAccessView.hidden = true;
    elements.suspensionView.hidden = true;
    elements.authView.hidden = true;
    elements.dashboardView.hidden = false;
    setHubUser(currentUser);
    setChatUser(currentUser);
    setOwnerUser(currentUser);
    return;
  }
  if (!elements.ownerAccessView.hidden) {
    elements.ownerAccessView.hidden = true;
    if (currentUser) showDashboard(currentUser);
    else elements.authView.hidden = false;
  }
}

async function saveProfile(changes) {
  if (!currentUser) throw new Error("Sign in before updating your profile.");
  if (currentUser.role === "superAdmin") throw new Error("Portal Owner does not use a student academic profile.");
  const username = String(changes.username || "").trim().replace(/^@/, "").toLowerCase();
  const phoneNumber = normalizeNigerianPhoneNumber(changes.phoneNumber);
  if (!isValidUsername(username)) throw new Error("Username must be 3–20 lowercase letters, numbers, or underscores.");
  if (!phoneNumber) throw new Error("Enter a valid Nigerian mobile number, such as 08012345678 or +2348012345678.");
  if (typeof changes.sharePhoneWithKindred !== "boolean" || typeof changes.sharePhonePublicly !== "boolean") {
    throw new Error("Choose valid phone visibility settings.");
  }
  if (currentUser.supabaseRole && (changes.faculty !== currentUser.faculty || changes.department !== currentUser.department)) {
    throw new Error("Your registered faculty and department are managed by an administrator.");
  }
  if (!currentUser.supabaseRole && !validPlacement(changes.faculty, changes.department)) throw new Error("Choose a department within the selected faculty.");
  if (!levels.includes(changes.level) || !registrationRoles.some((entry) => entry.value === changes.role)) throw new Error("Choose a valid level and Student or Class Rep role.");
  const placementChanged = changes.faculty !== currentUser.faculty ||
    changes.department !== currentUser.department ||
    changes.level !== currentUser.level;
  if ((currentUser.roleStatus === "pending_verification" || currentUser.verifiedLeadership) &&
    (placementChanged || changes.role !== currentUser.role)) {
    throw new Error("Your faculty, department, level, and account role are locked while a leadership claim is pending or active.");
  }
  const users = readUsers();
  if (users.some((user) => user.id !== currentUser.id && user.username === username)) {
    throw new Error("That username is already taken. Choose another.");
  }
  if (currentUser.role === "student" && changes.role !== "student") {
    throw new Error("Leadership permissions can only be granted through peer verification or the Supreme Owner.");
  }
  const oldTag = usernameTag(currentUser.username);
  const newTag = usernameTag(username);
  const updatedUser = {
    ...currentUser,
    fullName: changes.fullName.trim(),
    username,
    phoneNumber,
    sharePhoneWithKindred: changes.sharePhoneWithKindred,
    sharePhonePublicly: changes.sharePhonePublicly,
    faculty: changes.faculty,
    department: changes.department,
    level: changes.level,
    role: changes.role
  };
  if (updatedUser.fullName.length < 2 || updatedUser.fullName.length > 80) throw new Error("Name must contain 2–80 characters.");
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(updatedUser.fullName)) {
    throw new Error("Do not include an email address in your display name.");
  }
  const updatedUsers = users.map((user) => {
    if (user.id === currentUser.id) return updatedUser;
    if (oldTag === newTag || !user.kindredFriends.includes(oldTag)) return user;
    return {
      ...user,
      kindredFriends: normalizeKindredFriends(
        user.kindredFriends.map((friend) => friend === oldTag ? newTag : friend),
        user.username
      )
    };
  });
  await syncProfileToSupabase(updatedUser, updatedUsers);
  saveJson(STORAGE_KEYS.users, updatedUsers);
  currentUser = updatedUser;
  window.dispatchEvent(new CustomEvent("acadex:users-updated"));
  showDashboard(updatedUser);
  return updatedUser;
}

async function updateKindredFriend(peerUsername, shouldLink) {
  if (!currentUser || currentUser.role === "superAdmin") throw new Error("Sign in as a student to manage Kindred Friends.");
  const normalizedUsername = String(peerUsername || "").trim().replace(/^@/, "").toLowerCase();
  if (!isValidUsername(normalizedUsername)) throw new Error("Choose a valid Acadex username.");
  const users = readUsers();
  const activeUser = users.find((user) => user.id === currentUser.id);
  let peer = users.find((user) => user.username === normalizedUsername);
  if (!peer && supabaseClient) {
    const { data, error } = await supabaseClient
      .from(SUPABASE_TABLES.profileDirectory)
      .select("id,username,full_name,faculty,department,level,role")
      .eq("username", normalizedUsername)
      .maybeSingle();
    if (error) throw new Error(`Could not find that Supabase classmate: ${error.message}`);
    if (data) peer = { id: data.id, username: data.username, role: data.role };
  }
  if (!activeUser || activeUser.blocked) throw new Error("Your account is no longer available.");
  if (!peer || peer.id === activeUser.id || peer.role === "superAdmin" || peer.blocked || peer.chatMute) {
    throw new Error("This classmate is unavailable to link.");
  }
  const peerTag = usernameTag(peer.username);
  const friends = normalizeKindredFriends(activeUser.kindredFriends, activeUser.username);
  const updatedFriends = shouldLink
    ? Array.from(new Set([...friends, peerTag]))
    : friends.filter((friend) => friend !== peerTag);
  const updatedUser = { ...activeUser, kindredFriends: updatedFriends };
  await syncProfileToSupabase(updatedUser, [...users, peer]);
  saveJson(STORAGE_KEYS.users, users.map((user) => user.id === activeUser.id ? updatedUser : user));
  currentUser = updatedUser;
  window.dispatchEvent(new CustomEvent("acadex:users-updated"));
  showDashboard(updatedUser);
  return updatedUser;
}

function wipeDemoSeedData() {
  if (!currentUser || currentUser.role !== "superAdmin") throw new Error("Only the Supreme Owner can wipe demo seed data.");
  const users = readUsers();
  const activeOwner = users.find((user) => user.id === currentUser.id && user.role === "superAdmin");
  if (!activeOwner) throw new Error("The current session is no longer authorized.");
  const demoIds = new Set(users
    .filter((user) => user.role !== "superAdmin" && (user.demoSeed === true || user.email.toLowerCase() === DEMO_ACCOUNT.email))
    .map((user) => user.id));
  if (demoIds.size === 0) return { removedAccounts: 0, removedMessages: 0 };

  const messageKey = "acadex:messages";
  const rawMessages = localStorage.getItem(messageKey);
  let messages = [];
  if (rawMessages !== null) {
    try {
      messages = JSON.parse(rawMessages);
    } catch {
      throw new Error("Saved Study Chat data is unreadable. Demo data was not wiped.");
    }
    if (!Array.isArray(messages) || !messages.every((message) => (
      message && typeof message.id === "string" &&
      typeof message.threadId === "string" &&
      typeof message.senderId === "string" &&
      typeof message.content === "string" &&
      typeof message.createdAt === "string"
    ))) {
      throw new Error("Saved Study Chat data has an invalid format. Demo data was not wiped.");
    }
  }
  const keptMessages = messages.filter((message) => {
    if (demoIds.has(message.senderId) || demoIds.has(message.recipientId)) return false;
    return !message.threadId.startsWith("dm:") ||
      !message.threadId.slice(3).split(":").some((id) => demoIds.has(id));
  });
  const escalations = readOwnerEscalations().filter((item) => (
    !demoIds.has(item.modId) && !demoIds.has(item.targetStudentId)
  ));
  const readState = readChatReadState();
  demoIds.forEach((id) => delete readState[id]);
  const demoUserTags = new Set(users.filter((user) => demoIds.has(user.id)).map((user) => usernameTag(user.username)));
  const nextUsers = users
    .filter((user) => !demoIds.has(user.id))
    .map((user) => ({
      ...user,
      kindredFriends: user.kindredFriends.filter((tag) => !demoUserTags.has(tag))
    }));
  const keys = [STORAGE_KEYS.users, messageKey, OWNER_ESCALATIONS_KEY, CHAT_READ_STATE_KEY];
  const previousValues = new Map(keys.map((key) => [key, localStorage.getItem(key)]));
  try {
    localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(nextUsers));
    localStorage.setItem(messageKey, JSON.stringify(keptMessages));
    localStorage.setItem(OWNER_ESCALATIONS_KEY, JSON.stringify(escalations));
    writeChatReadState(readState);
  } catch (error) {
    try {
      previousValues.forEach((value, key) => restoreStorageValue(key, value));
    } catch (rollbackError) {
      throw new Error(`Demo data wipe failed and could not be fully rolled back: ${rollbackError.message}`);
    }
    throw new Error(`Demo data wipe failed: ${error.message}`);
  }
  window.dispatchEvent(new CustomEvent("acadex:users-updated"));
  window.dispatchEvent(new CustomEvent("acadex:messages-updated"));
  window.dispatchEvent(new CustomEvent("acadex:owner-escalations-updated"));
  return { removedAccounts: demoIds.size, removedMessages: messages.length - keptMessages.length };
}

function userInModeratorScope(target, moderator) {
  return Boolean(
    target &&
    moderator &&
    target.faculty === moderator.faculty &&
    (moderator.scopeType === "faculty" || target.department === moderator.department)
  );
}

async function updateUserForModeration(userId, changes) {
  if (!currentUser) throw new Error("Sign in to moderate accounts.");
  const allowedFields = new Set(["blocked", "chatMute", "moderator"]);
  const fields = Object.keys(changes);
  if (!fields.length || fields.some((field) => !allowedFields.has(field))) {
    throw new Error("This moderation update contains unsupported account fields.");
  }
  const users = readUsers();
  const activeUser = users.find((user) => user.id === currentUser.id);
  const target = users.find((user) => user.id === userId);
  if (!activeUser || activeUser.blocked) throw new Error("Your account is no longer authorized to moderate.");
  if (!target) throw new Error("The target account no longer exists.");
  if (target.role === "superAdmin" || target.id === activeUser.id) throw new Error("The Portal Owner account cannot be modified by this action.");

  let moderatorUser = null;
  let nextEscalations = null;
  if (activeUser.role !== "superAdmin") {
    if (!activeUser.moderator || fields.length !== 1 || fields[0] !== "chatMute") {
      throw new Error("Only the Portal Owner can change account or moderator authority.");
    }
    const mute = changes.chatMute;
    const moderator = normalizeModeratorBlockState(activeUser.moderator);
    const blockReason = mute && typeof mute.reason === "string" ? mute.reason.trim() : "";
    if (!moderator.permissions?.blockChatUsers || !mute) {
      throw new Error("You do not have permission to block students in Study Chat.");
    }
    if (blockReason.length < 5 || blockReason.length > 500) {
      throw new Error("Enter a brief reason of 5–500 characters.");
    }
    if (target.blocked || target.chatMute) throw new Error("This student is already blocked or muted.");
    if (!userInModeratorScope(target, moderator) ||
      mute.mutedBy !== activeUser.id ||
      mute.faculty !== moderator.faculty ||
      mute.scopeType !== moderator.scopeType ||
      (mute.scopeType === "department" && mute.department !== moderator.department)) {
      throw new Error("The target is outside your moderator scope.");
    }
    if (moderator.blockedStudentIds.includes(target.id)) {
      throw new Error("You have already blocked this student. Ask the Owner to reset your block quota if needed.");
    }

    const currentCount = moderator.blockedStudentIds.length;
    if (currentCount >= 7) {
      const escalations = readOwnerEscalations();
      const alreadyPending = escalations.some((item) => (
        item.type === "PERMISSION_REQUEST_8" &&
        item.status === "pending" &&
        item.modId === activeUser.id &&
        item.targetStudentId === target.id
      ));
      if (alreadyPending) throw new Error("Supreme Owner approval is already pending for this student.");
      const escalation = {
        id: newId(),
        type: "PERMISSION_REQUEST_8",
        modId: activeUser.id,
        modName: activeUser.fullName,
        targetStudentId: target.id,
        targetStudentName: target.fullName,
        reason: blockReason,
        status: "pending",
        createdAt: new Date().toISOString()
      };
      writeOwnerEscalations([...escalations, escalation]);
      return {
        status: "pending-approval",
        message: "Supreme Owner permission is required for this block. Your request is pending."
      };
    }

    const blockedStudentIds = deduplicateIds([...moderator.blockedStudentIds, target.id]);
    let hasTriggeredThreeBlockAlert = moderator.hasTriggeredThreeBlockAlert;
    if (currentCount < 3) {
      hasTriggeredThreeBlockAlert = moderator.hasTriggeredThreeBlockAlert;
    } else if (currentCount === 3) {
      if (!moderator.hasTriggeredThreeBlockAlert) {
        nextEscalations = [...readOwnerEscalations(), {
          id: newId(),
          type: "THRESHOLD_3_ALERT",
          modId: activeUser.id,
          modName: activeUser.fullName,
          targetStudentId: target.id,
          targetStudentName: target.fullName,
          reason: blockReason,
          status: "unread",
          createdAt: new Date().toISOString()
        }];
      }
      hasTriggeredThreeBlockAlert = true;
    } else if (currentCount >= 4 && currentCount < 7) {
      hasTriggeredThreeBlockAlert = moderator.hasTriggeredThreeBlockAlert;
    } else {
      throw new Error("The moderator block threshold state is invalid.");
    }
    moderatorUser = {
      ...activeUser,
      moderator: {
        ...moderator,
        blockedStudentIds,
        hasTriggeredThreeBlockAlert
      }
    };
  }

  if (changes.chatMute && (target.blocked || target.chatMute)) {
    throw new Error("This student is already blocked or muted.");
  }
  const updated = {
    ...target,
    ...changes,
    ...(changes.moderator ? { moderator: normalizeModeratorBlockState(changes.moderator) } : {})
  };
  if (!isValidUser(updated)) throw new Error("The moderation update is invalid.");
  const nextUsers = users.map((user) => {
    if (user.id === userId) return updated;
    return moderatorUser && user.id === activeUser.id ? moderatorUser : user;
  });
  commitModerationState(nextUsers, nextEscalations);
  if (moderatorUser) {
    currentUser = moderatorUser;
    setChatUser(moderatorUser);
  }
  return updated;
}

async function updateUsersForModeration(userIds, changes) {
  if (!currentUser || currentUser.role !== "superAdmin") throw new Error("Only the Supreme Owner can apply group account restrictions.");
  if (!Array.isArray(userIds) || !userIds.length || userIds.length > 200) throw new Error("Select between one and 200 student accounts.");
  const uniqueIds = Array.from(new Set(userIds));
  const users = readUsers();
  const targets = users.filter((user) => uniqueIds.includes(user.id));
  if (targets.length !== uniqueIds.length || targets.some((user) => user.role === "superAdmin" || user.id === currentUser.id)) {
    throw new Error("The selected group contains an unavailable or protected account.");
  }
  const allowedFields = new Set(["blocked"]);
  const fields = Object.keys(changes);
  if (fields.length !== 1 || fields.some((field) => !allowedFields.has(field))) {
    throw new Error("Group actions may only block or unblock student accounts.");
  }
  const updatedUsers = users.map((user) => uniqueIds.includes(user.id) ? { ...user, ...changes } : user);
  if (!updatedUsers.every(isValidUser)) throw new Error("The group access update is invalid.");
  saveJson(STORAGE_KEYS.users, updatedUsers);
  window.dispatchEvent(new CustomEvent("acadex:users-updated"));
}

async function resolveModeratorEscalation(escalationId, decision) {
  if (!currentUser || currentUser.role !== "superAdmin") throw new Error("Only the Supreme Owner can resolve moderator escalations.");
  const escalations = readOwnerEscalations();
  const escalation = escalations.find((item) => item.id === escalationId);
  if (!escalation || escalation.type !== "PERMISSION_REQUEST_8" || escalation.status !== "pending") {
    throw new Error("This moderator permission request is no longer pending.");
  }
  if (decision === "deny") {
    writeOwnerEscalations(escalations.map((item) => (
      item.id === escalationId ? { ...item, status: "denied" } : item
    )));
    return;
  }
  if (decision !== "approve") throw new Error("Choose approve or deny for this request.");

  const users = readUsers();
  const owner = users.find((user) => user.id === currentUser.id);
  if (!owner || owner.role !== "superAdmin" || owner.blocked) {
    throw new Error("Owner access is no longer authorized.");
  }
  const moderatorUser = users.find((user) => user.id === escalation.modId);
  const target = users.find((user) => user.id === escalation.targetStudentId);
  const moderator = moderatorUser && moderatorUser.moderator
    ? normalizeModeratorBlockState(moderatorUser.moderator)
    : null;
  if (!moderator || !moderator.permissions?.blockChatUsers || !target ||
    target.id === moderatorUser.id || target.role === "superAdmin" || target.blocked || target.chatMute ||
    !userInModeratorScope(target, moderator)) {
    throw new Error("The moderator or student is no longer eligible for this block.");
  }
  const updatedModerator = {
    ...moderatorUser,
    moderator: {
      ...moderator,
      blockedStudentIds: deduplicateIds([...moderator.blockedStudentIds, target.id])
    }
  };
  const updatedTarget = {
    ...target,
    chatMute: {
      reason: escalation.reason,
      mutedAt: new Date().toISOString(),
      mutedBy: moderatorUser.id,
      faculty: moderator.faculty,
      department: moderator.scopeType === "department" ? moderator.department : null,
      scopeType: moderator.scopeType
    }
  };
  if (!isValidUser(updatedModerator) || !isValidUser(updatedTarget)) {
    throw new Error("The approved moderator block is invalid.");
  }
  const nextUsers = users.map((user) => (
    user.id === moderatorUser.id ? updatedModerator : user.id === target.id ? updatedTarget : user
  ));
  const nextEscalations = escalations.map((item) => (
    item.id === escalationId ? { ...item, status: "approved" } : item
  ));
  commitModerationState(nextUsers, nextEscalations);
}

async function updateOwnerSecurity(changes) {
  if (!currentUser || currentUser.role !== "superAdmin") throw new Error("Owner access is required.");
  if (!(await verifyPassword(changes.currentPasskey, currentUser.credential))) {
    throw new Error("The current Supreme Owner Passkey is incorrect.");
  }
  const newEmail = changes.newEmail || currentUser.email;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) throw new Error("Enter a valid Owner email address.");
  if (newEmail.toLowerCase() !== currentUser.email.toLowerCase() &&
    readUsers().some((user) => user.id !== currentUser.id && user.email.toLowerCase() === newEmail.toLowerCase())) {
    throw new Error("That email already belongs to another account.");
  }
  const changingPasskey = Boolean(changes.newPasskey);
  if (changingPasskey && changes.newPasskey.length < 12) throw new Error("New Supreme Owner Passkey must be at least 12 characters.");
  if (changingPasskey && changes.newPasskey !== changes.newPasskeyConfirmation) throw new Error("The new passkey confirmation does not match.");
  if (!changingPasskey && changes.newPasskeyConfirmation) throw new Error("Enter a new passkey before confirming it.");
  if (newEmail.toLowerCase() === currentUser.email.toLowerCase() && !changingPasskey) {
    throw new Error("Enter a new email address or a new passkey.");
  }
  const updatedUser = {
    ...currentUser,
    email: newEmail,
    credential: changingPasskey ? await createCredential(changes.newPasskey) : currentUser.credential
  };
  const users = readUsers().map((user) => user.id === currentUser.id ? updatedUser : user);
  const claims = readRoleClaims().map((claim) => claim.claimantUserId === currentUser.id
    ? { ...claim, claimantName: updatedUser.fullName, claimantUsername: updatedUser.username }
    : claim);
  commitLeadershipState({ users, claims });
  showDashboard(updatedUser);
}

function restoreSession() {
  const session = readJson(STORAGE_KEYS.session, null, (value) => (
    value === null || (value && typeof value.userId === "string" && typeof value.signedInAt === "string")
  ));
  if (!session) return;
  const user = readUsers().find((account) => account.id === session.userId);
  if (!user) {
    localStorage.removeItem(STORAGE_KEYS.session);
    setMessage("Your saved session is no longer valid. Sign in to continue.");
    return;
  }
  if (user.blocked) {
    localStorage.removeItem(STORAGE_KEYS.session);
    setMessage(`This account is blocked: ${user.blocked.reason}`);
    return;
  }
  showDashboard(user);
}

window.addEventListener("storage", (event) => {
  if (event.key === "acadex:organization-suspensions" && currentUser) {
    showDashboard(currentUser);
    return;
  }
  if (event.key === STORAGE_KEYS.session && currentUser) {
    if (event.newValue === null) {
      showAuth("Your session was ended in another Acadex tab.");
      return;
    }
    try {
      const session = JSON.parse(event.newValue);
      if (!session || typeof session.userId !== "string") throw new Error("The shared session data is invalid.");
      if (session.userId === currentUser.id) return;
      const user = readUsers().find((account) => account.id === session.userId);
      if (!user || user.blocked) {
        localStorage.removeItem(STORAGE_KEYS.session);
        showAuth(user ? `This account is blocked: ${user.blocked.reason}` : "This account no longer exists.");
        return;
      }
      showDashboard(user);
    } catch (error) {
      showStorageNotice(error.message || "Could not refresh the shared session.");
    }
    return;
  }
  if (event.key !== STORAGE_KEYS.users || !currentUser) return;
  try {
    const updatedUser = readUsers().find((user) => user.id === currentUser.id);
    if (!updatedUser || updatedUser.blocked) {
      localStorage.removeItem(STORAGE_KEYS.session);
      showAuth(updatedUser ? `This account is blocked: ${updatedUser.blocked.reason}` : "This account no longer exists.");
      return;
    }
    showDashboard(updatedUser);
  } catch (error) {
    showStorageNotice(error.message || "Could not refresh account access.");
  }
});

window.addEventListener("acadex:suspensions-updated", () => {
  if (currentUser) showDashboard(currentUser);
});

function setTheme(theme) {
  const normalized = theme === "dark" ? "dark" : "light";
  document.body.dataset.theme = normalized;
  elements.themeToggle.setAttribute("aria-label", normalized === "dark" ? "Switch to light theme" : "Switch to dark theme");
  elements.themeToggle.title = normalized === "dark" ? "Switch to light theme" : "Switch to dark theme";
}

function initializeTheme() {
  const settings = readJson(STORAGE_KEYS.settings, {}, (value) => (
    value && typeof value === "object" && !Array.isArray(value) &&
    (value.theme === undefined || value.theme === "light" || value.theme === "dark")
  ));
  const systemTheme = globalThis.matchMedia && globalThis.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  setTheme(settings.theme || systemTheme);
}

elements.loginTab.addEventListener("click", () => setMode("login"));
elements.registerTab.addEventListener("click", () => setMode("register"));
elements.authForm.addEventListener("submit", handleSubmit);
elements.faculty.addEventListener("change", () => populateDepartments(elements.faculty, elements.department));
elements.demoLogin.addEventListener("click", quickLogin);
elements.ownerAuthForm.addEventListener("submit", handleOwnerAuthSubmit);
window.addEventListener("hashchange", handleOwnerRoute);
window.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "o") {
    event.preventDefault();
    location.hash = "#owner-access";
  }
});
elements.logout.addEventListener("click", async () => {
  try {
    localStorage.removeItem(STORAGE_KEYS.session);
    if (location.hash) location.hash = "";
    showAuth();
    if (supabaseClient) {
      const { error } = await supabaseClient.auth.signOut();
      if (error && !isSupabaseNetworkError(error)) showStorageNotice(`Local sign-out succeeded, but Supabase sign-out failed: ${error.message}`);
    }
  } catch (error) {
    showStorageNotice(`Could not end the saved session: ${error.message}`);
  }
});
elements.suspensionLogout.addEventListener("click", async () => {
  try {
    localStorage.removeItem(STORAGE_KEYS.session);
    if (location.hash) location.hash = "";
    showAuth();
    if (supabaseClient) {
      const { error } = await supabaseClient.auth.signOut();
      if (error && !isSupabaseNetworkError(error)) showStorageNotice(`Local sign-out succeeded, but Supabase sign-out failed: ${error.message}`);
    }
  } catch (error) {
    showStorageNotice(`Could not end the saved session: ${error.message}`);
  }
});
elements.passwordVisibility.addEventListener("click", () => {
  const showing = elements.password.type === "password";
  elements.password.type = showing ? "text" : "password";
  elements.passwordVisibility.textContent = showing ? "Hide" : "Show";
  elements.passwordVisibility.setAttribute("aria-label", showing ? "Hide password" : "Show password");
  elements.passwordVisibility.setAttribute("aria-pressed", String(showing));
});
elements.themeToggle.addEventListener("click", () => {
  try {
    const nextTheme = document.body.dataset.theme === "dark" ? "light" : "dark";
    const settings = readJson(STORAGE_KEYS.settings, {}, (value) => value && typeof value === "object" && !Array.isArray(value));
    settings.theme = nextTheme;
    saveJson(STORAGE_KEYS.settings, settings);
    setTheme(nextTheme);
  } catch (error) {
    showStorageNotice(error.message || "Could not save the theme preference.");
  }
});

try {
  initializeHub({ onProfileSave: saveProfile });
  initializeUploads();
  initializeChat({
    getUsers: readUsers,
    updateUser: updateUserForModeration,
    updateUsers: updateUsersForModeration,
    updateKindredFriend,
    getRoleClaims: readRoleClaims,
    getClassRosters: readClassRosters,
    getNotifications: () => currentUser
      ? readNotifications().filter((item) => item.recipientUserId === currentUser.id)
      : [],
    voteRoleClaim,
    reportRoleClaim,
    markNotificationRead,
    respondToRosterConsent,
    uploadClassList,
    checkExpiredRoleClaims
  });
  initializeOwner({
    getUsers: readUsers,
    updateUser: updateUserForModeration,
    updateOwnerSecurity,
    resolveModeratorEscalation,
    wipeDemoSeedData,
    getRoleClaims: readRoleClaims,
    resolveRoleClaim,
    reassignRoleClaim
  });
  populateStaticChoices();
  initializeTheme();
  checkExpiredRoleClaims();
  restoreSession();
  handleOwnerRoute();
} catch (error) {
  showStorageError(error.message || "Acadex could not read local browser storage.");
}