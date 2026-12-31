const q = (id, prompt, options, correctIndex, explanation) => ({
  id,
  prompt,
  options,
  correctIndex,
  explanation
});

export const levels = [
  "100 Level",
  "200 Level",
  "300 Level",
  "400 Level",
  "500 Level",
  "600 Level",
  "700 Level"
];

export const SUMAS_STRUCTURE = {
  "Natural and Applied Sciences": [
    "Computer Science",
    "Information and Communication Technology",
    "Cyber Security",
    "Software Engineering",
    "Biochemistry",
    "Microbiology",
    "Industrial Chemistry",
    "Physics with Electronics",
    "Mathematics",
    "Statistics"
  ],
  "Basic Medical Sciences": ["Human Anatomy", "Human Physiology"],
  "Allied Health Sciences": [
    "Nursing Science",
    "Medical Laboratory Science",
    "Physiotherapy",
    "Radiography and Radiation Science",
    "Public Health",
    "Optometry",
    "Health Information Management"
  ],
  "Clinical Sciences": ["Medicine and Surgery"],
  "Pharmaceutical Sciences": ["Pharmacy"]
};

export const faculties = [
  {
    name: "Faculty of Medical Sciences / Clinical Medicine",
    departments: ["Medicine and Surgery (MBBS)", "Dentistry & Dental Surgery"]
  },
  {
    name: "Faculty of Basic Medical Sciences",
    departments: ["Human Anatomy", "Human Physiology", "Pharmacology"]
  },
  {
    name: "Faculty of Allied Health Sciences",
    departments: [
      "Nursing Science",
      "Medical Laboratory Science (BMLS)",
      "Doctor of Physiotherapy",
      "Radiography & Radiation Science",
      "Human Nutrition & Dietetics",
      "Public Health",
      "Health Care Administration & Hospital Management",
      "Optometry",
      "Community Health",
      "Environmental Health Science",
      "Health Information Management",
      "Dental Therapy",
      "Dental Technology",
      "Prosthetics & Orthotics"
    ]
  },
  {
    name: "Faculty of Pharmacy",
    departments: ["Doctor of Pharmacy (Pharm.D)"]
  },
  {
    name: "Faculty of Natural & Applied Sciences",
    departments: [
      "Computer Science",
      "Information & Communication Technology (ICT)",
      "Biochemistry",
      "Applied Microbiology & Brewing",
      "Genetics & Biotechnology",
      "Molecular Biology",
      "Pure & Industrial Chemistry",
      "Industrial Physics"
    ]
  },
  {
    name: "Faculty of Engineering & Built Environment",
    departments: [
      "Biomedical Engineering",
      "Chemical Engineering",
      "Civil Engineering",
      "Computer Engineering",
      "Electrical/Electronic Engineering",
      "Mechanical Engineering",
      "Architecture",
      "Quantity Surveying"
    ]
  }
];

export const profileFaculties = [
  ...Object.entries(SUMAS_STRUCTURE).map(([name, departments]) => ({ name, departments })),
  ...faculties
];

export const roles = [
  {
    value: "student",
    label: "Student",
    description: "Study, practise CBT, save resources, and join peer chat."
  },
  {
    value: "classRep",
    label: "Class Rep / Faculty Head",
    description: "Post lecture notes, missed-class summaries, and study materials."
  },
  {
    value: "superAdmin",
    label: "Portal Owner / Super-Admin",
    description: "Owner-only access to all platform controls and moderation."
  }
];

export const registrationRoles = roles.filter((role) => ["student", "classRep"].includes(role.value));
export const signupRoles = [
  { value: "student", label: "Student", description: "Study, practise CBT, save resources, and join peer chat." },
  { value: "COURSE_REP", label: "Course Rep", description: "Request Course Rep permissions; peers in your department and level will verify the claim." },
  { value: "FACULTY_HEAD", label: "Faculty Head", description: "Request Faculty Head permissions; students in your faculty will verify the claim." }
];

export const OWNER_ESCALATIONS_KEY = "acadex:owner-escalations";
export const ownerEscalationTypes = ["THRESHOLD_3_ALERT", "PERMISSION_REQUEST_8", "ROLE_CLAIM_DISPUTE"];
export const ownerEscalationStatuses = ["unread", "read", "pending", "approved", "denied"];
export const CHAT_READ_STATE_KEY = "acadex:chat-read-state";
export const ROLE_CLAIMS_KEY = "acadex:role-claims";
export const CLASS_ROSTERS_KEY = "acadex:class-rosters";
export const NOTIFICATIONS_KEY = "acadex:notifications";
export const CHAT_PINS_KEY = "acadex:chat-pins";
export const CHAT_ALERTS_KEY = "acadex:chat-alerts";
export const OWNER_SUPPORT_PHONE_KEY = "acadex:owner-support-phone";
export const SUPABASE_TABLES = Object.freeze({
  profiles: "profiles",
  profileDirectory: "profile_directory",
  chatMessages: "chat_messages",
  academicResources: "academic_resources",
  storageBucket: "acadex-files"
});
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
const NIGERIAN_MOBILE_PATTERN = /^(?:0|\+234)(?:70|71|80|81|90|91)\d{8}$/;
export const roleClaimStatuses = ["pending", "approved", "rejected", "revoked"];
export const roleClaimTypes = ["COURSE_REP", "FACULTY_HEAD"];
export const roleStatusValues = ["active", "pending_verification", "rejected", "revoked"];
export const rosterStatuses = ["unmatched", "pending_consent", "accepted", "declined"];
export const notificationTypes = ["ROLE_CLAIM", "ROLE_CLAIM_APPROVED", "ROLE_CLAIM_REJECTED", "ROSTER_CONSENT"];

export function isValidUsername(username) {
  return typeof username === "string" && USERNAME_PATTERN.test(username);
}

export function normalizeNigerianPhoneNumber(value) {
  const phone = String(value || "").trim().replace(/[\s()-]/g, "");
  if (!NIGERIAN_MOBILE_PATTERN.test(phone)) return null;
  return phone.startsWith("+234") ? phone : `+234${phone.slice(1)}`;
}

export function usernameTag(username) {
  return isValidUsername(username) ? `@${username}` : "@unknown";
}

export function redactEmailAddresses(value) {
  return String(value || "").replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email hidden]");
}

export function normalizePersonName(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function hasVerifiedLeadership(user, claimedRole, faculty, department, level) {
  const leadership = user && user.verifiedLeadership;
  return Boolean(
    user &&
    user.roleStatus === "active" &&
    leadership &&
    leadership.claimedRole === claimedRole &&
    leadership.faculty === faculty &&
    (department === undefined || leadership.department === department) &&
    (level === undefined || leadership.level === level)
  );
}

export function createUniqueUsername(fullName, existingUsernames) {
  const taken = existingUsernames instanceof Set ? existingUsernames : new Set(existingUsernames || []);
  let base = String(fullName || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
  if (base.length < 3) base = `student_${base}`.slice(0, 20);
  if (!taken.has(base)) return base;

  for (let suffix = 2; ; suffix += 1) {
    const tail = `_${suffix}`;
    const candidate = `${base.slice(0, 20 - tail.length)}${tail}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export function normalizeKindredFriends(friends, ownUsername = "") {
  if (!Array.isArray(friends)) return [];
  const normalized = friends
    .filter((friend) => typeof friend === "string")
    .map((friend) => friend.trim().replace(/^@/, "").toLowerCase())
    .filter((username) => isValidUsername(username) && username !== ownUsername);
  return Array.from(new Set(normalized.map((username) => `@${username}`)));
}

export function readChatReadState() {
  const raw = localStorage.getItem(CHAT_READ_STATE_KEY);
  if (raw === null) return {};
  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    throw new Error("Saved chat read-state data is unreadable.");
  }
  const valid = state && typeof state === "object" && !Array.isArray(state) &&
    Object.values(state).every((threads) => (
      threads && typeof threads === "object" && !Array.isArray(threads) &&
      Object.values(threads).every((timestamp) => Number.isFinite(timestamp) && timestamp >= 0)
    ));
  if (!valid) throw new Error("Saved chat read-state data has an invalid format.");
  return state;
}

export function writeChatReadState(state) {
  try {
    localStorage.setItem(CHAT_READ_STATE_KEY, JSON.stringify(state));
  } catch (error) {
    if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      throw new Error("Browser storage is full; chat read status could not be saved.");
    }
    throw new Error(`Could not save chat read status: ${error.message}`);
  }
}

export function deduplicateIds(ids) {
  if (!Array.isArray(ids)) return [];
  return Array.from(new Set(ids.filter((id) => typeof id === "string" && id.trim().length > 0)));
}

export function normalizeModeratorBlockState(moderator) {
  return {
    ...moderator,
    blockedStudentIds: deduplicateIds(moderator.blockedStudentIds),
    hasTriggeredThreeBlockAlert: moderator.hasTriggeredThreeBlockAlert === true
  };
}

export function isOwnerEscalation(item) {
  return Boolean(
    item && typeof item === "object" && !Array.isArray(item) &&
    typeof item.id === "string" && item.id.length > 0 &&
    ownerEscalationTypes.includes(item.type) &&
    typeof item.modId === "string" && item.modId.length > 0 &&
    typeof item.modName === "string" &&
    typeof item.targetStudentId === "string" && item.targetStudentId.length > 0 &&
    typeof item.targetStudentName === "string" &&
    typeof item.reason === "string" &&
    ownerEscalationStatuses.includes(item.status) &&
    typeof item.createdAt === "string"
  );
}

export function readOwnerEscalations() {
  const raw = localStorage.getItem(OWNER_ESCALATIONS_KEY);
  if (raw === null) return [];
  let items;
  try {
    items = JSON.parse(raw);
  } catch {
    throw new Error("Saved Owner escalation data is unreadable.");
  }
  if (!Array.isArray(items) || !items.every(isOwnerEscalation)) {
    throw new Error("Saved Owner escalation data has an invalid format.");
  }
  return items;
}

export function writeOwnerEscalations(items) {
  if (!Array.isArray(items) || !items.every(isOwnerEscalation)) {
    throw new Error("The Owner escalation update is invalid.");
  }
  try {
    localStorage.setItem(OWNER_ESCALATIONS_KEY, JSON.stringify(items));
  } catch (error) {
    if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      throw new Error("Browser storage is full; the Owner escalation could not be saved.");
    }
    throw new Error(`Could not save the Owner escalation: ${error.message}`);
  }
  window.dispatchEvent(new CustomEvent("acadex:owner-escalations-updated"));
}

function readValidatedCollection(key, validate, label) {
  const raw = localStorage.getItem(key);
  if (raw === null) return [];
  let items;
  try {
    items = JSON.parse(raw);
  } catch {
    throw new Error(`Saved ${label} data is unreadable.`);
  }
  if (!Array.isArray(items) || !items.every(validate)) {
    throw new Error(`Saved ${label} data has an invalid format.`);
  }
  return items;
}

function writeValidatedCollection(key, items, validate, label, eventName) {
  if (!Array.isArray(items) || !items.every(validate)) throw new Error(`The ${label} update is invalid.`);
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch (error) {
    if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      throw new Error(`Browser storage is full; ${label} could not be saved.`);
    }
    throw new Error(`Could not save ${label}: ${error.message}`);
  }
  window.dispatchEvent(new CustomEvent(eventName));
}

export function isRoleClaim(item) {
  return Boolean(
    item && typeof item === "object" && !Array.isArray(item) &&
    typeof item.id === "string" && item.id.length > 0 &&
    typeof item.claimantUserId === "string" && item.claimantUserId.length > 0 &&
    typeof item.claimantName === "string" &&
    isValidUsername(item.claimantUsername) &&
    roleClaimTypes.includes(item.claimedRole) &&
    faculties.some((entry) => entry.name === item.faculty && entry.departments.includes(item.department)) &&
    levels.includes(item.level) &&
    Array.isArray(item.yesVoterIds) && item.yesVoterIds.every((id) => typeof id === "string" && id.length > 0) &&
    Array.isArray(item.noVoterIds) && item.noVoterIds.every((id) => typeof id === "string" && id.length > 0) &&
    new Set(item.yesVoterIds).size === item.yesVoterIds.length &&
    new Set(item.noVoterIds).size === item.noVoterIds.length &&
    !item.yesVoterIds.some((id) => item.noVoterIds.includes(id)) &&
    !item.yesVoterIds.includes(item.claimantUserId) &&
    !item.noVoterIds.includes(item.claimantUserId) &&
    roleClaimStatuses.includes(item.status) &&
    typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt)) &&
    typeof item.expiresAt === "string" &&
    Number.isFinite(Date.parse(item.expiresAt)) &&
    Date.parse(item.expiresAt) === Date.parse(item.createdAt) + 86400000
  );
}

export function readRoleClaims() {
  return readValidatedCollection(ROLE_CLAIMS_KEY, isRoleClaim, "role claim");
}

export function writeRoleClaims(items) {
  writeValidatedCollection(ROLE_CLAIMS_KEY, items, isRoleClaim, "role claims", "acadex:role-claims-updated");
}

export function isClassRosterEntry(item) {
  return Boolean(
    item && typeof item === "object" && !Array.isArray(item) &&
    typeof item.id === "string" && item.id.length > 0 &&
    faculties.some((entry) => entry.name === item.faculty && entry.departments.includes(item.department)) &&
    levels.includes(item.level) &&
    typeof item.submittedByUserId === "string" && item.submittedByUserId.length > 0 &&
    typeof item.rawFullName === "string" && item.rawFullName.length > 0 &&
    typeof item.normalizedName === "string" && item.normalizedName.length > 0 &&
    (item.matchedUserId === null || typeof item.matchedUserId === "string") &&
    rosterStatuses.includes(item.status) &&
    typeof item.updatedAt === "string" && Number.isFinite(Date.parse(item.updatedAt))
  );
}

export function readClassRosters() {
  return readValidatedCollection(CLASS_ROSTERS_KEY, isClassRosterEntry, "class roster");
}

export function writeClassRosters(items) {
  writeValidatedCollection(CLASS_ROSTERS_KEY, items, isClassRosterEntry, "class rosters", "acadex:class-rosters-updated");
}

export function isAcadexNotification(item) {
  return Boolean(
    item && typeof item === "object" && !Array.isArray(item) &&
    typeof item.id === "string" && item.id.length > 0 &&
    typeof item.recipientUserId === "string" && item.recipientUserId.length > 0 &&
    notificationTypes.includes(item.type) &&
    typeof item.message === "string" &&
    (item.claimId === null || typeof item.claimId === "string") &&
    (item.rosterId === null || typeof item.rosterId === "string") &&
    ["unread", "read"].includes(item.status) &&
    typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt))
  );
}

export function readNotifications() {
  return readValidatedCollection(NOTIFICATIONS_KEY, isAcadexNotification, "notification");
}

export function writeNotifications(items) {
  writeValidatedCollection(NOTIFICATIONS_KEY, items, isAcadexNotification, "notifications", "acadex:notifications-updated");
}

function isChatPin(item) {
  return Boolean(item && typeof item.id === "string" && typeof item.threadId === "string" &&
    typeof item.messageId === "string" && typeof item.pinnedBy === "string" &&
    Number.isFinite(item.pinnedAt) && Number.isFinite(item.expiresAt));
}

function isChatAlert(item) {
  return Boolean(item && typeof item.id === "string" &&
    ["COURSE_REP", "FACULTY_HEAD"].includes(item.type) &&
    typeof item.senderId === "string" && typeof item.content === "string" &&
    Array.isArray(item.threadIds) && item.threadIds.every((threadId) => typeof threadId === "string") &&
    Array.isArray(item.dismissedBy) && item.dismissedBy.every((userId) => typeof userId === "string") &&
    Number.isFinite(item.createdAt) && Number.isFinite(item.expiresAt));
}

export function readChatPins() {
  return readValidatedCollection(CHAT_PINS_KEY, isChatPin, "chat pin");
}

export function writeChatPins(items) {
  writeValidatedCollection(CHAT_PINS_KEY, items, isChatPin, "chat pins", "acadex:chat-pins-updated");
}

export function readChatAlerts() {
  return readValidatedCollection(CHAT_ALERTS_KEY, isChatAlert, "chat alert");
}

export function writeChatAlerts(items) {
  writeValidatedCollection(CHAT_ALERTS_KEY, items, isChatAlert, "chat alerts", "acadex:chat-alerts-updated");
}

export const courses = [
  {
    id: "bio-101",
    courseCode: "BIO 101",
    courseTitle: "Cell Biology and Introductory Genetics",
    faculty: "Faculty of Natural & Applied Sciences",
    department: "Biochemistry",
    level: "100 Level",
    semester: "1st",
    pastQuestions: [
      "Compare facilitated diffusion and primary active transport, referring to the direction of movement and energy source.",
      "Explain how the semiconservative model of DNA replication was experimentally distinguished from conservative replication.",
      "Describe how a nonsense mutation can alter the structure and function of a translated protein."
    ],
    quizBank: [
      q("bio101-1", "A cell is placed in a solution with lower water potential than its cytoplasm. Which outcome is most likely for a typical animal cell?", ["Net water entry and swelling", "Net water loss and shrinkage", "No water movement because water is uncharged", "Immediate active uptake of water"], 1, "Water moves by osmosis toward the lower water potential. The animal cell loses water and shrinks; it has no rigid cell wall to resist the change."),
      q("bio101-2", "A competitive inhibitor is added to an enzyme reaction. Which kinetic pattern is expected when substrate concentration is increased sufficiently?", ["Apparent Km decreases and Vmax decreases", "Apparent Km increases while Vmax is unchanged", "Both Km and Vmax become zero", "Vmax increases without a change in Km"], 1, "A competitive inhibitor competes at the active site. More substrate can outcompete it, preserving Vmax; the apparent Km increases."),
      q("bio101-3", "During DNA replication, which enzyme removes RNA primers and replaces them with DNA in a typical bacterial replication model?", ["DNA ligase", "DNA polymerase I", "RNA polymerase", "Topoisomerase I"], 1, "In the classical bacterial model, DNA polymerase I removes RNA primers using its 5′→3′ exonuclease activity and fills the resulting gaps with DNA."),
      q("bio101-4", "A codon changes from UAU to UAA. What is the most direct consequence during translation?", ["A conservative amino-acid substitution", "A premature termination signal", "A frameshift in the mRNA", "Failure of transcription initiation"], 1, "UAA is a stop codon. The change is a nonsense mutation and can terminate translation prematurely.")
    ]
  },
  {
    id: "phy-104",
    courseCode: "PHY 104",
    courseTitle: "Mechanics, Waves and Thermal Physics",
    faculty: "Faculty of Natural & Applied Sciences",
    department: "Industrial Physics",
    level: "100 Level",
    semester: "1st",
    pastQuestions: [
      "A body starts from rest and accelerates uniformly. Derive the relation between its displacement, acceleration, and final speed.",
      "Explain the conditions for constructive interference of two coherent waves.",
      "Use the first law of thermodynamics to distinguish heat supplied from work done by a gas."
    ],
    quizBank: [
      q("phy104-1", "A 2 kg body changes velocity from 3 m s⁻¹ to 11 m s⁻¹ in 4 s. What is the magnitude of the resultant force?", ["2 N", "4 N", "8 N", "16 N"], 1, "Acceleration is (11−3)/4 = 2 m s⁻². Newton's second law gives F = ma = 2 × 2 = 4 N."),
      q("phy104-2", "Two coherent waves of wavelength λ arrive in phase at a point. Which path difference gives destructive interference?", ["0", "λ", "3λ/2", "2λ"], 2, "Destructive interference occurs for a half-integer multiple of wavelength, including 3λ/2."),
      q("phy104-3", "For an ideal gas undergoing an isothermal expansion, which statement is correct?", ["Its internal energy increases", "Its internal energy remains constant", "Its temperature falls continuously", "No heat can enter the system"], 1, "For an ideal gas, internal energy depends only on temperature. An isothermal process has constant temperature, so ΔU = 0."),
      q("phy104-4", "A wave has frequency 50 Hz and wavelength 0.40 m. What is its propagation speed?", ["0.008 m s⁻¹", "20 m s⁻¹", "50.4 m s⁻¹", "125 m s⁻¹"], 1, "Wave speed v = fλ = 50 × 0.40 = 20 m s⁻¹.")
    ]
  },
  {
    id: "gsp-101",
    courseCode: "GSP 101",
    courseTitle: "Use of English, Reasoning and Academic Literacy",
    faculty: "University-wide",
    department: "General Studies Programme",
    level: "100 Level",
    semester: "1st",
    pastQuestions: [
      "Identify the claim, evidence, and warrant in a short academic argument.",
      "Explain how a paraphrase differs from a quotation and how each should be acknowledged.",
      "Discuss two techniques for evaluating the credibility of an online academic source."
    ],
    quizBank: [
      q("gsp101-1", "Which sentence is the clearest example of a defensible academic thesis?", ["Many people use phones.", "This essay is about public health.", "Targeted campus hand-hygiene stations can reduce missed opportunities because they improve access at points of care.", "Everyone knows hand hygiene matters."], 2, "A strong thesis makes a specific, arguable claim and signals a reason that can be supported with evidence."),
      q("gsp101-2", "A student restates an author's idea in new wording but retains the original idea. What is still required?", ["No citation because the wording changed", "A citation acknowledging the source", "Quotation marks around every word", "A bibliography entry without an in-text reference"], 1, "Paraphrasing changes the wording, not ownership of the idea. It still requires appropriate attribution."),
      q("gsp101-3", "Which source feature most directly supports evaluating a research article's authority?", ["The page has an attractive colour scheme", "The author, publication venue, and methods are identifiable", "The article is the first search result", "The abstract contains technical words"], 1, "Traceable authorship, a credible publication process, and transparent methods allow a reader to assess expertise and evidence."),
      q("gsp101-4", "In a valid deductive argument, what must be true if all premises are true?", ["The conclusion is probably popular", "The conclusion follows necessarily from the premises", "The premises use statistical data", "The conclusion introduces an unrelated claim"], 1, "Validity concerns logical form: if the premises are true, a valid deductive argument guarantees the conclusion.")
    ]
  },
  {
    id: "csc-201",
    courseCode: "CSC 201",
    courseTitle: "Data Structures and Algorithmic Thinking",
    faculty: "Faculty of Natural & Applied Sciences",
    department: "Computer Science",
    level: "200 Level",
    semester: "1st",
    pastQuestions: [
      "Compare the worst-case time complexity of linear search and binary search, stating the precondition for binary search.",
      "Trace insertion into a binary search tree and discuss how input order can affect its height.",
      "Give an invariant for an iterative algorithm that computes the sum of an array prefix."
    ],
    quizBank: [
      q("csc201-1", "Binary search is applied to an array of n distinct keys sorted in ascending order. What is its worst-case time complexity?", ["Θ(1)", "Θ(log n)", "Θ(n)", "Θ(n log n)"], 1, "Each comparison halves the remaining search interval. The number of halvings is proportional to log₂ n."),
      q("csc201-2", "Which structure is most directly suited to checking whether brackets in an expression are balanced?", ["Queue", "Stack", "Unordered graph", "Hash set alone"], 1, "A stack matches nested opening brackets with the most recently encountered unmatched opener."),
      q("csc201-3", "What is the worst-case lookup time in an unbalanced binary search tree containing n nodes?", ["Θ(log n) in every case", "Θ(1)", "Θ(n)", "Θ(n²)"], 2, "If insertion order creates a chain, lookup may visit every node, giving Θ(n) worst-case time."),
      q("csc201-4", "For a hash table with chaining, what does the load factor α usually represent?", ["Number of buckets divided by the number of keys", "Number of stored keys divided by the number of buckets", "The hash function's output range", "The maximum key length"], 1, "The conventional load factor is n/m, with n keys and m buckets; it estimates average chain occupancy.")
    ]
  },
  {
    id: "ana-213",
    courseCode: "ANA 213",
    courseTitle: "Regional Anatomy of the Thorax",
    faculty: "Faculty of Basic Medical Sciences",
    department: "Human Anatomy",
    level: "200 Level",
    semester: "2nd",
    pastQuestions: [
      "Trace the right coronary artery and discuss the structures supplied by its major branches.",
      "Describe the boundaries and contents of the middle mediastinum.",
      "Relate the surface projection of the cardiac valves to the sites used for auscultation."
    ],
    quizBank: [
      q("ana213-1", "A lesion affects the phrenic nerve in the thorax. Which motor deficit is most directly expected?", ["Ipsilateral hemidiaphragm paralysis", "Loss of intercostal muscle sensation only", "Bilateral loss of abdominal wall tone", "Inability to abduct the arm"], 0, "The phrenic nerve (C3–C5) supplies the diaphragm motorically. A unilateral lesion can paralyse the ipsilateral hemidiaphragm."),
      q("ana213-2", "Which structure passes through the caval opening of the diaphragm at approximately T8?", ["Oesophagus", "Azygos vein", "Inferior vena cava", "Thoracic duct"], 2, "The inferior vena cava passes through the caval opening near T8; the oesophagus passes at T10 and aorta at T12."),
      q("ana213-3", "The left recurrent laryngeal nerve loops inferior to which structure before ascending?", ["Right subclavian artery", "Arch of the aorta near the ligamentum arteriosum", "Pulmonary veins", "Superior vena cava"], 1, "The left recurrent laryngeal nerve loops under the aortic arch near the ligamentum arteriosum, then ascends in the tracheoesophageal groove."),
      q("ana213-4", "Which chamber forms most of the anterior surface of the heart?", ["Left atrium", "Right ventricle", "Left ventricle", "Right atrium"], 1, "The right ventricle forms most of the sternocostal (anterior) surface of the heart.")
    ]
  },
  {
    id: "phs-202",
    courseCode: "PHS 202",
    courseTitle: "Cardiovascular and Respiratory Physiology",
    faculty: "Faculty of Basic Medical Sciences",
    department: "Human Physiology",
    level: "200 Level",
    semester: "2nd",
    pastQuestions: [
      "Use the Frank–Starling mechanism to explain the effect of increased venous return on stroke volume.",
      "Explain how ventilation-perfusion mismatch can alter arterial oxygenation.",
      "Describe the baroreceptor reflex response to an acute fall in arterial pressure."
    ],
    quizBank: [
      q("phs202-1", "An acute reduction in arterial pressure decreases baroreceptor firing. Which immediate autonomic response is expected?", ["Reduced sympathetic outflow and bradycardia", "Increased sympathetic outflow and increased heart rate", "Increased vagal tone and vasodilation", "No change in cardiac output"], 1, "Reduced stretch lowers baroreceptor firing, disinhibiting sympathetic output and reducing parasympathetic tone. Heart rate, contractility, and vascular tone rise."),
      q("phs202-2", "At a constant heart rate, a rise in end-diastolic volume usually increases stroke volume through:", ["The Bohr effect", "The Frank–Starling mechanism", "The Haldane effect", "The diving reflex"], 1, "Greater ventricular filling stretches myocardial fibres and, within physiological limits, increases force of contraction and stroke volume."),
      q("phs202-3", "Which condition most directly lowers alveolar oxygen while ventilation is unchanged?", ["A reduced inspired oxygen fraction", "A reduced diffusion distance", "An increased pulmonary capillary surface area", "A higher haemoglobin concentration"], 0, "Lower inspired oxygen reduces alveolar oxygen tension even if ventilation is otherwise unchanged."),
      q("phs202-4", "A pulmonary embolus creates ventilated alveoli with little or no perfusion. This region has a relatively:", ["Low V/Q ratio", "High V/Q ratio", "Zero V/Q ratio from absent ventilation", "Normal V/Q ratio"], 1, "Ventilation without corresponding perfusion increases the local ventilation-to-perfusion ratio and creates physiological dead space.")
    ]
  },
  {
    id: "mls-334",
    courseCode: "MLS 334",
    courseTitle: "Clinical Haematology and Laboratory Diagnosis",
    faculty: "Faculty of Allied Health Sciences",
    department: "Medical Laboratory Science (BMLS)",
    level: "300 Level",
    semester: "1st",
    pastQuestions: [
      "Interpret a microcytic, hypochromic blood picture alongside ferritin and transferrin saturation results.",
      "Explain the principles and limitations of a peripheral blood film in classifying anaemia.",
      "Discuss internal and external quality assurance in a full blood count laboratory."
    ],
    quizBank: [
      q("mls334-1", "A patient has low haemoglobin, low MCV, low ferritin, and increased total iron-binding capacity. Which pattern is most consistent with these findings?", ["Iron deficiency", "Anaemia of inflammation with high ferritin", "Vitamin B12 deficiency", "Acute haemolysis with reticulocytosis"], 0, "Low ferritin indicates depleted iron stores; increased TIBC and microcytosis support iron deficiency. Clinical correlation and appropriate follow-up remain necessary."),
      q("mls334-2", "A blood film contains schistocytes with thrombocytopenia. What is the most appropriate laboratory interpretation?", ["A finding that warrants urgent correlation for microangiopathic haemolysis", "A specific diagnosis of iron deficiency", "A normal age-related morphology", "Proof of a hereditary spherocytosis"], 0, "Schistocytes with thrombocytopenia can indicate microangiopathic haemolysis and require prompt clinical correlation; a film alone is not a complete diagnosis."),
      q("mls334-3", "Why should a rejected clotted EDTA sample generally not be used for a routine platelet count?", ["Clots can trap platelets and produce an unreliable count", "EDTA always lyses red cells", "Clots make the analyser report plasma glucose", "Platelets cannot be counted in any anticoagulant"], 0, "Clot formation can sequester platelets and compromise the representativeness and validity of the count."),
      q("mls334-4", "A Levey–Jennings control chart shows one result beyond +3 SD. What is the safest immediate quality-control response?", ["Release all patient results and review later", "Investigate the run under the laboratory's rejection rules before releasing affected results", "Delete the control result", "Change the reference interval"], 1, "A result beyond a validated rejection limit signals a potentially out-of-control run. Investigate and follow the laboratory's documented QC procedure before release.")
    ]
  },
  {
    id: "ict-312",
    courseCode: "ICT 312",
    courseTitle: "Database Systems and Information Management",
    faculty: "Faculty of Natural & Applied Sciences",
    department: "Information & Communication Technology (ICT)",
    level: "300 Level",
    semester: "1st",
    pastQuestions: [
      "Normalize a relation with repeating groups to first, second, and third normal forms.",
      "Explain how a transaction's atomicity and isolation properties protect data integrity.",
      "Write a relational algebra expression for selecting students who completed a specified course."
    ],
    quizBank: [
      q("ict312-1", "A relation is in 2NF when it is in 1NF and every non-key attribute is:", ["Dependent on only part of a candidate key", "Fully functionally dependent on each candidate key", "Multivalued", "A foreign key"], 1, "Second normal form removes partial dependencies of non-key attributes on only part of a composite candidate key."),
      q("ict312-2", "Which ACID property ensures a committed transaction survives a system failure?", ["Atomicity", "Consistency", "Isolation", "Durability"], 3, "Durability means committed changes persist despite subsequent failures, subject to the DBMS guarantees."),
      q("ict312-3", "What does a foreign key primarily enforce?", ["Uniqueness of every value in the database", "Referential integrity between related tables", "Encryption of a column", "Physical ordering of records"], 1, "A foreign key constrains references to corresponding keys in a related table, enforcing referential integrity."),
      q("ict312-4", "An index on a frequently filtered column typically trades additional storage and write cost for:", ["Faster lookup for supported query patterns", "Guaranteed constant-time queries", "Automatic normalization", "Elimination of all table locks"], 0, "Indexes can accelerate suitable reads, but consume storage and add maintenance cost on writes; they do not guarantee constant time.")
    ]
  },
  {
    id: "nut-320",
    courseCode: "NUT 320",
    courseTitle: "Human Nutrition and Nutritional Assessment",
    faculty: "Faculty of Allied Health Sciences",
    department: "Human Nutrition & Dietetics",
    level: "300 Level",
    semester: "2nd",
    pastQuestions: [
      "Compare dietary recall and food-frequency methods, including one source of measurement error for each.",
      "Explain why anthropometry should be interpreted alongside clinical and dietary information.",
      "Discuss the role of dietary diversity in population-level nutritional assessment."
    ],
    quizBank: [
      q("nut320-1", "Which measure is most useful for tracking acute change in body weight over a short clinical interval?", ["Serial weight measured under consistent conditions", "A single waist circumference", "Hair colour", "A one-time mid-upper arm circumference in every adult"], 0, "Repeated weight under comparable conditions can detect short-term change; interpretation should include fluid status and clinical context."),
      q("nut320-2", "A 24-hour dietary recall is especially vulnerable to which limitation?", ["It can never record portion size", "One recalled day may not represent usual intake", "It directly measures nutrient absorption", "It cannot be conducted by an interviewer"], 1, "A single day's intake may vary substantially from usual patterns and is subject to recall and portion-estimation error."),
      q("nut320-3", "Which statement about body mass index is most accurate?", ["It directly measures body fat percentage", "It is a screening index that requires contextual interpretation", "It distinguishes muscle from adipose tissue precisely", "It is unaffected by age or population context"], 1, "BMI is a screening measure based on weight and height; it does not directly describe body composition and must be interpreted appropriately."),
      q("nut320-4", "Why is nutritional assessment commonly based on multiple methods?", ["Each method measures every nutritional domain", "Combining dietary, anthropometric, biochemical, and clinical evidence improves interpretation", "Biochemical tests replace patient history", "Multiple methods eliminate all measurement error"], 1, "Different assessment methods capture different aspects of nutritional status; triangulation can improve clinical interpretation without eliminating uncertainty.")
    ]
  },
  {
    id: "nsc-436",
    courseCode: "NSC 436",
    courseTitle: "Community Health Nursing and Epidemiology",
    faculty: "Faculty of Allied Health Sciences",
    department: "Nursing Science",
    level: "400 Level",
    semester: "2nd",
    pastQuestions: [
      "Differentiate incidence proportion from prevalence and identify the denominator used for each.",
      "Describe how a nurse can apply a community diagnosis to plan a health-promotion intervention.",
      "Explain the strengths and limitations of a cohort study for investigating an exposure-outcome relationship."
    ],
    quizBank: [
      q("nsc436-1", "In a closed cohort initially free of disease, cumulative incidence over one year estimates:", ["The proportion developing the outcome during that interval", "The number of existing cases at one instant", "The average duration of illness", "The proportion of all visits that are admissions"], 0, "Cumulative incidence is the proportion of initially at-risk individuals who develop the outcome over a specified period."),
      q("nsc436-2", "A screening programme is most defensible when the target condition is important, a suitable test exists, and:", ["Early treatment has an effective pathway", "The test is perfectly sensitive and specific", "The disease is always symptomatic at onset", "No confirmatory assessment is available"], 0, "Screening is useful when early detection can lead to effective action and the full programme is acceptable and feasible."),
      q("nsc436-3", "A high-sensitivity screening test is generally preferred when the immediate priority is to:", ["Minimize false negatives", "Minimize all follow-up", "Prove the diagnosis without confirmation", "Measure incidence directly"], 0, "High sensitivity reduces the probability of missing people who have the condition; positive screens may require confirmatory testing."),
      q("nsc436-4", "Which practice best supports an ethical community health survey?", ["Collecting identifiable data without explanation", "Explaining purpose, obtaining voluntary informed consent, and protecting confidentiality", "Promising guaranteed clinical benefit", "Sharing raw responses publicly"], 1, "Participants should understand the survey and consent voluntarily; personal information must be handled confidentially.")
    ]
  },
  {
    id: "bme-464",
    courseCode: "BME 464",
    courseTitle: "Biomedical Instrumentation and Safety",
    faculty: "Faculty of Engineering & Built Environment",
    department: "Biomedical Engineering",
    level: "400 Level",
    semester: "2nd",
    pastQuestions: [
      "Describe the signal path of an ECG system from electrode interface to digital display.",
      "Explain how common-mode rejection reduces mains interference in a biopotential amplifier.",
      "Discuss risk controls required before returning a repaired medical device to service."
    ],
    quizBank: [
      q("bme464-1", "Why is a high common-mode rejection ratio important in an ECG instrumentation amplifier?", ["It increases electrode offset", "It suppresses signals common to both inputs, including much common-mode interference", "It removes every differential cardiac signal", "It guarantees zero patient leakage current"], 1, "A high CMRR attenuates common-mode voltage while preserving the differential ECG signal; it does not replace electrical safety controls."),
      q("bme464-2", "A biopotential electrode interface is modelled with a changing half-cell potential. Which design measure helps limit artefact from this source?", ["Use a high-input-impedance differential front end and appropriate electrode preparation", "Short the amplifier inputs to earth", "Use the lowest possible input impedance", "Remove all patient isolation"], 0, "High input impedance limits loading of the electrode source, while sound electrode preparation and differential measurement reduce artefact susceptibility."),
      q("bme464-3", "Before a serviced patient-connected device is returned to clinical use, the best engineering practice is to:", ["Rely only on a successful power-on", "Perform documented functional and electrical-safety checks appropriate to the device", "Bypass protective earth to reduce noise", "Return it without recording the repair"], 1, "Documented post-service checks verify the repair and applicable safety performance before the device is returned."),
      q("bme464-4", "An analogue-to-digital converter samples a signal at 500 samples/s. Under ideal Nyquist conditions, what is the highest frequency that can be represented without aliasing?", ["125 Hz", "250 Hz", "500 Hz", "1000 Hz"], 1, "The Nyquist frequency is half the sampling rate: 500/2 = 250 Hz. Practical systems also use an anti-aliasing filter.")
    ]
  },
  {
    id: "phc-520",
    courseCode: "PHM 520",
    courseTitle: "Applied Pharmacology and Therapeutics",
    faculty: "Faculty of Basic Medical Sciences",
    department: "Pharmacology",
    level: "500 Level",
    semester: "1st",
    pastQuestions: [
      "Explain how renal impairment can alter the maintenance dose of a predominantly renally cleared medicine.",
      "Compare pharmacodynamic tolerance with pharmacokinetic enzyme induction.",
      "Discuss how a therapeutic index informs monitoring but does not replace individualized assessment."
    ],
    quizBank: [
      q("phc520-1", "A medicine is predominantly eliminated unchanged by the kidneys. In substantial renal impairment, which consideration is most important for maintenance dosing?", ["Potentially reduced clearance and prolonged exposure", "A guaranteed increase in hepatic metabolism", "Absence of any need for monitoring", "An automatic increase in dose"], 0, "Reduced renal clearance can increase exposure and prolong half-life; dose or interval adjustment and patient-specific monitoring may be required."),
      q("phc520-2", "Which statement best distinguishes pharmacokinetic from pharmacodynamic drug interaction?", ["Pharmacokinetic interactions alter drug concentration; pharmacodynamic interactions alter effect at a given concentration", "Both terms mean receptor binding only", "Pharmacodynamic interactions occur only in the kidney", "Pharmacokinetic interactions cannot affect toxicity"], 0, "Pharmacokinetic interactions change absorption, distribution, metabolism, or elimination; pharmacodynamic interactions change the response to a concentration."),
      q("phc520-3", "A loading dose is primarily determined by which parameter and target?", ["Clearance and trough concentration", "Volume of distribution and desired plasma concentration", "Half-life and urine pH only", "Bioavailability and renal function only"], 1, "A loading dose is conceptually related to target concentration × volume of distribution, adjusted for bioavailability and clinical context."),
      q("phc520-4", "Why can a narrow therapeutic index medicine require closer therapeutic drug monitoring?", ["Small concentration changes may separate therapeutic and toxic effects", "Its absorption is always complete", "It has no measurable plasma concentration", "It cannot interact with other medicines"], 0, "For narrow therapeutic index medicines, modest exposure changes may have clinically important effects, so monitoring may support safe individualization.")
    ]
  },
  {
    id: "mec-569",
    courseCode: "MEC 569",
    courseTitle: "Advanced Thermofluids and Heat Transfer",
    faculty: "Faculty of Engineering & Built Environment",
    department: "Mechanical Engineering",
    level: "500 Level",
    semester: "2nd",
    pastQuestions: [
      "Derive the steady one-dimensional heat-conduction equation for a plane wall with uniform volumetric generation.",
      "Use the Reynolds and Prandtl numbers to identify the relevant forced-convection regime.",
      "Explain why a control-volume energy balance is preferable to a system analysis for a steady-flow turbine."
    ],
    quizBank: [
      q("mec569-1", "For steady one-dimensional conduction through a plane wall with constant thermal conductivity and no heat generation, the temperature profile is:", ["Linear", "Exponential", "Sinusoidal", "Necessarily discontinuous"], 0, "Fourier's law with constant k and no generation yields d²T/dx² = 0, so temperature varies linearly through the wall."),
      q("mec569-2", "In a steady, adiabatic turbine with negligible kinetic and potential energy changes, the specific shaft work output is approximately:", ["h₂ − h₁", "h₁ − h₂", "u₂ − u₁ plus heat input", "Zero for every steady flow"], 1, "The steady-flow energy equation gives work output approximately equal to the enthalpy drop h₁−h₂ under the stated assumptions."),
      q("mec569-3", "The Prandtl number is the ratio of:", ["Momentum diffusivity to thermal diffusivity", "Thermal conductivity to density", "Pressure to dynamic viscosity", "Gravitational force to inertial force"], 0, "Pr = ν/α, the ratio of momentum diffusivity to thermal diffusivity."),
      q("mec569-4", "For a thermodynamic cycle returning to its initial state, the net change in system internal energy over the complete cycle is:", ["Positive", "Negative", "Zero", "Equal to the heat capacity"], 2, "Internal energy is a state function. Returning to the initial state makes the net change over a complete cycle zero.")
    ]
  },
  {
    id: "pch-621",
    courseCode: "PCH 621",
    courseTitle: "Advanced Pharmaceutical Chemistry and Drug Design",
    faculty: "Faculty of Pharmacy",
    department: "Doctor of Pharmacy (Pharm.D)",
    level: "600 Level",
    semester: "1st",
    pastQuestions: [
      "Discuss how ionization, lipophilicity, and hydrogen-bonding capacity jointly influence oral absorption.",
      "Explain the rationale and limitations of a structure-activity relationship in lead optimization.",
      "Compare reversible competitive inhibition with covalent target engagement in medicinal chemistry."
    ],
    quizBank: [
      q("pch621-1", "For a weak acid, what happens to the unionized fraction as the environment becomes more acidic relative to its pKa?", ["It generally increases", "It always falls to zero", "It is independent of pH", "It becomes permanently charged"], 0, "By the Henderson–Hasselbalch relationship, when pH is below the pKa of a weak acid, the protonated unionized form becomes more prevalent."),
      q("pch621-2", "A lead compound gains potency after a substituent change but also becomes poorly soluble. What is the most appropriate design interpretation?", ["Optimize potency alone because solubility is irrelevant", "Balance target activity with physicochemical and exposure properties", "Discard all structure-activity data", "Assume poor solubility guarantees higher bioavailability"], 1, "Drug design balances potency, selectivity, solubility, permeability, metabolism, and safety; a single-property gain may worsen developability."),
      q("pch621-3", "Which experiment most directly assesses whether a compound inhibits an enzyme competitively with respect to substrate?", ["Measure activity across substrate concentrations with and without inhibitor", "Measure only the compound's melting point", "Determine cell count without a vehicle control", "Compare two unrelated compounds at one concentration"], 0, "Kinetic measurements across substrate concentrations, performed with and without inhibitor, can distinguish competitive from other inhibition patterns."),
      q("pch621-4", "Why can a high lipophilicity value become a liability during oral drug optimization?", ["It may reduce aqueous solubility and increase nonspecific binding", "It guarantees fast renal excretion", "It prevents all membrane passage", "It removes the need to assess metabolism"], 0, "Excessive lipophilicity can impair aqueous solubility, increase nonspecific binding, and affect metabolic or safety properties.")
    ]
  },
  {
    id: "mbbs-701",
    courseCode: "MBBS 701",
    courseTitle: "Integrated Clinical Medicine: Case-Based Reasoning",
    faculty: "Faculty of Medical Sciences / Clinical Medicine",
    department: "Medicine and Surgery (MBBS)",
    level: "700 Level",
    semester: "1st",
    pastQuestions: [
      "A patient with acute dyspnoea has unilateral absent breath sounds and haemodynamic instability. Outline immediate assessment priorities and the rationale for urgent escalation.",
      "Discuss how pre-test probability changes interpretation of a diagnostic test result in a patient with suspected pulmonary embolism.",
      "Explain how to construct a problem representation and prioritized differential from a complex clinical vignette."
    ],
    quizBank: [
      q("mbbs701-1", "A 62-year-old presents with sudden severe dyspnoea, hypotension, distended neck veins, and markedly reduced breath sounds on one side after central venous access. What is the safest next educational-level action?", ["Treat as a time-critical suspected tension pneumothorax and activate urgent senior/emergency management", "Wait for routine outpatient spirometry", "Give oral fluids and discharge", "Order a non-urgent screening chest radiograph before seeking help"], 0, "The presentation is concerning for obstructive shock from tension pneumothorax. It is a time-critical emergency: immediate escalation and local emergency protocols take precedence; definitive actions require appropriately trained clinicians."),
      q("mbbs701-2", "A diagnostic test has a fixed sensitivity and specificity. Which factor most directly changes the positive predictive value between two populations?", ["Disease prevalence or pre-test probability", "The patient's height", "The laboratory's opening hours", "Whether the result is reported in bold"], 0, "Predictive values depend on pre-test probability. With the same sensitivity and specificity, a higher prevalence generally increases positive predictive value."),
      q("mbbs701-3", "In a patient with suspected sepsis, which principle best guides initial clinical reasoning?", ["Use a structured assessment, identify organ dysfunction, and escalate promptly while evaluating likely sources", "Wait for every culture result before reassessing", "Use a single normal temperature to exclude serious infection", "Assume all hypotension is due to dehydration"], 0, "Sepsis assessment requires timely structured evaluation for infection-associated organ dysfunction, prompt escalation, and ongoing reassessment; no single finding alone rules it in or out."),
      q("mbbs701-4", "A patient has pleuritic chest pain and tachycardia, but also has a clear alternative diagnosis. Which approach to pulmonary embolism testing is most appropriate?", ["Estimate clinical probability and use a validated pathway to select testing", "Order D-dimer in every patient regardless of probability", "Exclude PE because oxygen saturation is normal", "Diagnose PE from symptoms alone"], 0, "Testing should be guided by clinical probability and validated pathways. D-dimer interpretation depends on context, and neither symptoms nor a normal saturation alone settles the diagnosis.")
    ]
  },
  {
    id: "den-701",
    courseCode: "DDS 701",
    courseTitle: "Oral Diagnosis and Integrated Dental Case Review",
    faculty: "Faculty of Medical Sciences / Clinical Medicine",
    department: "Dentistry & Dental Surgery",
    level: "700 Level",
    semester: "1st",
    pastQuestions: [
      "Outline a structured oral examination for a patient presenting with a persistent ulcer, including red flags that require urgent referral.",
      "Discuss how medical history and medication review modify dental treatment planning.",
      "Compare pulpal and periapical sources of odontogenic pain using history and examination findings."
    ],
    quizBank: [
      q("den701-1", "A persistent oral ulcer has an indurated edge and has not healed after an appropriate observation interval. What is the most appropriate next step?", ["Arrange prompt specialist assessment and biopsy pathway according to local protocol", "Reassure indefinitely without documentation", "Prescribe repeated antibiotics without examination", "Ignore it if it is painless"], 0, "A persistent indurated ulcer is a red flag requiring timely diagnostic assessment and referral; absence of pain does not exclude serious pathology."),
      q("den701-2", "Why is medication reconciliation important before invasive dental treatment?", ["It identifies medicines and conditions that can alter bleeding, healing, or drug interactions", "It replaces a clinical examination", "It guarantees that no complication can occur", "It is needed only for paediatric patients"], 0, "A complete history can identify anticoagulants, antiresorptives, allergies, and other factors relevant to individualized planning and risk discussion."),
      q("den701-3", "Which finding most supports a pulpal source of pain rather than isolated gingival irritation?", ["Reproducible prolonged thermal pain from a tooth", "A painless shallow cheek abrasion", "Bleeding only after brushing", "A normal tooth with no response to any stimulus"], 0, "A characteristic prolonged response to thermal stimulation can suggest pulpal inflammation, but diagnosis requires a complete examination and appropriate tests."),
      q("den701-4", "Which principle is central to informed consent for a dental procedure?", ["Explain material benefits, risks, alternatives, and allow questions before voluntary agreement", "Obtain a signature without discussion", "Guarantee a perfect outcome", "Discuss alternatives only after the procedure"], 0, "Valid consent is an informed, voluntary process that includes material risks and alternatives, not simply a signed form.")
    ]
  },
  {
    id: "rds-342",
    courseCode: "RRS 342",
    courseTitle: "Radiation Physics, Imaging and Protection",
    faculty: "Faculty of Allied Health Sciences",
    department: "Radiography & Radiation Science",
    level: "300 Level",
    semester: "2nd",
    pastQuestions: [
      "Explain how kVp and mAs influence x-ray beam quality and quantity.",
      "Apply the inverse-square law to estimate intensity change with source-to-point distance.",
      "Discuss justification and optimization as separate principles of radiation protection."
    ],
    quizBank: [
      q("rds342-1", "If the distance from a point source is doubled, what happens to intensity under the inverse-square law?", ["It doubles", "It falls to one-half", "It falls to one-quarter", "It remains unchanged"], 2, "Intensity is proportional to 1/r². Doubling distance reduces intensity to 1/4, assuming the point-source approximation."),
      q("rds342-2", "Which statement best describes the ALARA principle?", ["Use the lowest dose reasonably achievable while meeting the imaging objective", "Always use zero exposure regardless of diagnostic need", "Increase exposure until every image is maximally dark", "Apply dose limits to patients exactly as to workers"], 0, "Optimization aims to keep exposure as low as reasonably achievable while still meeting the clinical purpose; it does not mean abandoning justified imaging."),
      q("rds342-3", "In projection radiography, increasing mAs while other factors remain constant primarily increases:", ["Photon quantity and receptor exposure", "Photon energy only", "Focal spot size only", "The patient's tissue thickness"], 0, "mAs is directly related to x-ray quantity and receptor exposure, all else being equal."),
      q("rds342-4", "Which protection measure most directly reduces occupational exposure during an exposure?", ["Appropriate distance, shielding, and minimizing time near the source", "Standing closer to the patient", "Holding the receptor by hand in the primary beam", "Repeating images routinely"], 0, "Time, distance, and shielding are fundamental measures for reducing occupational exposure, together with approved local procedures.")
    ]
  }
];

const seedPastQuestions = courses.map((course, index) => ({
  id: `seed-pq-${course.id}`,
  type: "past-question",
  title: `${course.courseCode} ${course.courseTitle} — Practice Paper`,
  courseCode: course.courseCode,
  courseTitle: course.courseTitle,
  faculty: course.faculty,
  department: course.department,
  level: course.level,
  semester: course.semester,
  year: 2025,
  content: `<h3>${course.courseCode} • ${course.semester} Semester</h3><p>Sample revision prompts for ${course.courseTitle}. These are study questions, not an official examination paper.</p><ol>${course.pastQuestions.map((item) => `<li>${item}</li>`).join("")}</ol>`,
  questions: course.quizBank,
  createdBy: "Acadex sample collection",
  createdAt: new Date(Date.UTC(2025, index % 12, 1)).toISOString()
}));

export const seedNotes = [
  {
    id: "note-cell-transport",
    type: "lecture-note",
    title: "Membrane Transport — Lecture Summary",
    courseCode: "BIO 101",
    courseTitle: "Cell Biology and Introductory Genetics",
    faculty: "Faculty of Natural & Applied Sciences",
    department: "Biochemistry",
    level: "100 Level",
    semester: "1st",
    year: 2025,
    content: "<h2>Membrane transport</h2><p>The plasma membrane is selectively permeable. Transport depends on the concentration or electrochemical gradient, membrane permeability, and (for active transport) an energy source.</p><h3>Passive transport</h3><ul><li><strong>Simple diffusion:</strong> movement down a gradient without a carrier.</li><li><strong>Facilitated diffusion:</strong> movement down a gradient through a channel or carrier; no direct ATP hydrolysis.</li><li><strong>Osmosis:</strong> net movement of water across a selectively permeable membrane.</li></ul><h3>Active transport</h3><p>Primary active transport directly couples movement to an energy source such as ATP hydrolysis. Secondary active transport couples one solute's downhill movement to another solute's uphill movement.</p><blockquote>Distinguish a process by its driving force and energy coupling, not only by the molecule being transported.</blockquote>"
  },
  {
    id: "note-cardiac-cycle",
    type: "lecture-note",
    title: "Cardiac Cycle: Pressure, Valves and Sounds",
    courseCode: "PHS 202",
    courseTitle: "Cardiovascular and Respiratory Physiology",
    faculty: "Faculty of Basic Medical Sciences",
    department: "Human Physiology",
    level: "200 Level",
    semester: "2nd",
    year: 2025,
    content: "<h2>Cardiac cycle overview</h2><p>The cardiac cycle coordinates atrial and ventricular events with pressure changes, valve movement, and heart sounds.</p><ol><li><strong>Ventricular filling:</strong> AV valves are open while ventricular pressure is below atrial pressure.</li><li><strong>Isovolumetric contraction:</strong> ventricular pressure rises after AV valve closure; all valves are closed.</li><li><strong>Ejection:</strong> semilunar valves open when ventricular pressure exceeds arterial pressure.</li><li><strong>Isovolumetric relaxation:</strong> semilunar valve closure precedes opening of the AV valves.</li></ol><p>Heart sounds reflect vibrations associated with valve closure and related blood flow. Interpret auscultation with the patient's clinical context.</p>"
  },
  {
    id: "note-lab-quality",
    type: "lecture-note",
    title: "Quality Control in the Haematology Laboratory",
    courseCode: "MLS 334",
    courseTitle: "Clinical Haematology and Laboratory Diagnosis",
    faculty: "Faculty of Allied Health Sciences",
    department: "Medical Laboratory Science (BMLS)",
    level: "300 Level",
    semester: "1st",
    year: 2025,
    content: "<h2>Internal quality control</h2><p>Internal QC monitors analytical performance using control material and documented acceptance rules. Control results must be reviewed before affected patient results are released.</p><ul><li>Confirm control identity, lot, expiry, storage, and preparation.</li><li>Review instrument flags, maintenance, calibration, and reagent status.</li><li>Apply the laboratory's validated rules and investigate trends or shifts.</li><li>Document corrective action and assess the impact on patient results.</li></ul><p>External quality assessment provides an independent comparison across laboratories; it complements rather than replaces internal QC.</p>"
  },
  {
    id: "note-ecg-safety",
    type: "lecture-note",
    title: "ECG Front Ends and Patient Electrical Safety",
    courseCode: "BME 464",
    courseTitle: "Biomedical Instrumentation and Safety",
    faculty: "Faculty of Engineering & Built Environment",
    department: "Biomedical Engineering",
    level: "400 Level",
    semester: "2nd",
    year: 2025,
    content: "<h2>ECG signal chain</h2><p>Surface electrodes acquire small differential potentials. A high-input-impedance instrumentation amplifier, filtering, conversion, and display stages condition the signal for interpretation.</p><h3>Safety and interference</h3><ul><li>Common-mode rejection reduces signals shared across amplifier inputs.</li><li>Patient isolation and leakage-current control are design and verification requirements.</li><li>Filtering must reduce interference without obscuring clinically relevant waveform features.</li><li>Post-repair safety checks must follow the device and facility procedure.</li></ul><blockquote>Signal quality measures never substitute for patient protection and documented safety verification.</blockquote>"
  },
  {
    id: "note-thermofluids",
    type: "lecture-note",
    title: "Control-Volume Energy Balance for Steady Flow",
    courseCode: "MEC 569",
    courseTitle: "Advanced Thermofluids and Heat Transfer",
    faculty: "Faculty of Engineering & Built Environment",
    department: "Mechanical Engineering",
    level: "500 Level",
    semester: "2nd",
    year: 2025,
    content: "<h2>Steady-flow energy equation</h2><p>For a control volume at steady state, mass and energy storage do not change with time. Energy crosses the control surface with heat, work, and flowing mass.</p><p>For one inlet and one outlet, a common specific-energy form is:</p><p><strong>q − w = (h₂ − h₁) + (V₂² − V₁²)/2 + g(z₂ − z₁)</strong></p><p>State assumptions explicitly. Turbines, compressors, nozzles, and heat exchangers simplify differently depending on heat transfer, shaft work, and kinetic or potential energy changes.</p>"
  },
  {
    id: "note-clinical-reasoning",
    type: "lecture-note",
    title: "Clinical Reasoning: From Problem Representation to Plan",
    courseCode: "MBBS 701",
    courseTitle: "Integrated Clinical Medicine: Case-Based Reasoning",
    faculty: "Faculty of Medical Sciences / Clinical Medicine",
    department: "Medicine and Surgery (MBBS)",
    level: "700 Level",
    semester: "1st",
    year: 2025,
    content: "<h2>Structured clinical reasoning</h2><ol><li>Identify immediate threats and stabilize according to local emergency protocols.</li><li>Build a concise problem representation using time course, key positives, and key negatives.</li><li>Generate and prioritize a differential using probability and consequence.</li><li>Select investigations that can change management, accounting for test performance and pre-test probability.</li><li>Reassess after interventions and communicate uncertainty and escalation needs.</li></ol><p>Case discussion is educational and does not replace supervision, current local guidance, or patient-specific clinical judgment.</p>"
  }
];

export const seedEBooks = [
  {
    id: "ebook-openstax-anatomy",
    type: "ebook",
    title: "Anatomy & Physiology 2e",
    courseCode: "ANA 101",
    courseTitle: "Human Anatomy and Physiology",
    faculty: "Faculty of Allied Health Sciences",
    department: "Nursing Science",
    level: "100 Level",
    semester: "1st",
    year: 2022,
    content: "<p>Open-access textbook covering human body organization, anatomy, physiology, and major organ systems. Open the official OpenStax book page to read online or download the book.</p>",
    url: "https://openstax.org/details/books/anatomy-and-physiology-2e",
    createdBy: "acadex-curated",
    createdAt: "2025-01-01T00:00:00.000Z"
  },
  {
    id: "ebook-openstax-biology",
    type: "ebook",
    title: "Biology 2e",
    courseCode: "BIO 101",
    courseTitle: "Cell Biology and Introductory Genetics",
    faculty: "Faculty of Natural & Applied Sciences",
    department: "Biochemistry",
    level: "100 Level",
    semester: "1st",
    year: 2020,
    content: "<p>Open-access introductory biology textbook with chapters on cells, genetics, evolution, and ecology. Open the official OpenStax book page for the online text and downloads.</p>",
    url: "https://openstax.org/details/books/biology-2e",
    createdBy: "acadex-curated",
    createdAt: "2025-01-01T00:00:00.000Z"
  },
  {
    id: "ebook-openstax-chemistry",
    type: "ebook",
    title: "Chemistry 2e",
    courseCode: "CHM 101",
    courseTitle: "General Chemistry",
    faculty: "Faculty of Natural & Applied Sciences",
    department: "Pure & Industrial Chemistry",
    level: "100 Level",
    semester: "1st",
    year: 2019,
    content: "<p>Open-access general chemistry text covering atomic structure, bonding, reactions, states of matter, and equilibrium. Open the official OpenStax book page for online reading and downloads.</p>",
    url: "https://openstax.org/details/books/chemistry-2e",
    createdBy: "acadex-curated",
    createdAt: "2025-01-01T00:00:00.000Z"
  },
  {
    id: "ebook-ncbi-bookshelf",
    type: "ebook",
    title: "NCBI Bookshelf: Biomedical and Life Sciences",
    courseCode: "MLS 201",
    courseTitle: "Biomedical Sciences Reference",
    faculty: "Faculty of Allied Health Sciences",
    department: "Medical Laboratory Science (BMLS)",
    level: "200 Level",
    semester: "1st",
    year: 2025,
    content: "<p>Search the U.S. National Library of Medicine's NCBI Bookshelf for free biomedical books and documents. Select a title appropriate to your course and verify its edition and scope with your lecturer.</p>",
    url: "https://www.ncbi.nlm.nih.gov/books/",
    createdBy: "acadex-curated",
    createdAt: "2025-01-01T00:00:00.000Z"
  }
];

export const seedResources = [...seedPastQuestions, ...seedNotes, ...seedEBooks];