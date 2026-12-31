import { courses, faculties, profileFaculties, levels, redactEmailAddresses, registrationRoles, roles, seedResources } from "./data.js";
import {
  fromSupabaseResource,
  getSupabaseSessionUserId,
  supabaseClient,
  SUPABASE_TABLES
} from "./supabaseclient.js";

const KEYS = {
  resources: "acadex:resources",
  bookmarks: "acadex:bookmarks",
  scores: "acadex:quiz-scores",
  settings: "acadex:settings"
};
const ALLOWED_NOTE_TAGS = new Set(["P", "BR", "STRONG", "B", "EM", "I", "U", "UL", "OL", "LI", "H2", "H3", "BLOCKQUOTE"]);
const DROP_NOTE_TAGS = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "SVG", "MATH"]);
const pageTitles = {
  overview: "Overview",
  resources: "Past Questions",
  notes: "Class Notes",
  library: "E-Books Library",
  cbt: "Timed CBT",
  chat: "Study Chat",
  "owner-panel": "Owner Access Panel",
  complaints: "Report / Contact Admin",
  saved: "Bookmarks",
  results: "Quiz Results",
  profile: "My Profile"
};

const el = {
  storageAlert: document.querySelector("#storage-alert"),
  dashboard: document.querySelector("#dashboard-view"),
  nav: document.querySelector("#primary-navigation"),
  pageTitle: document.querySelector("#current-page-title"),
  resourceSearch: document.querySelector("#resource-search"),
  resourceFaculty: document.querySelector("#resource-faculty"),
  resourceDepartment: document.querySelector("#resource-department"),
  resourceLevel: document.querySelector("#resource-level"),
  resourceSemester: document.querySelector("#resource-semester"),
  resourceGrid: document.querySelector("#resource-grid"),
  resourceCount: document.querySelector("#resource-result-count"),
  notesSearch: document.querySelector("#notes-search"),
  notesFaculty: document.querySelector("#notes-faculty"),
  notesDepartment: document.querySelector("#notes-department"),
  notesLevel: document.querySelector("#notes-level"),
  notesGrid: document.querySelector("#notes-grid"),
  notesCount: document.querySelector("#notes-result-count"),
  librarySearch: document.querySelector("#library-search"),
  libraryFaculty: document.querySelector("#library-faculty"),
  libraryDepartment: document.querySelector("#library-department"),
  libraryLevel: document.querySelector("#library-level"),
  libraryGrid: document.querySelector("#library-grid"),
  libraryCount: document.querySelector("#library-result-count"),
  savedGrid: document.querySelector("#saved-grid"),
  bookmarkCount: document.querySelector("#bookmark-count"),
  summaryResources: document.querySelector("#summary-resource-count"),
  summaryBookmarks: document.querySelector("#summary-bookmark-count"),
  summaryQuizzes: document.querySelector("#summary-quiz-count"),
  courseGrid: document.querySelector("#course-grid"),
  courseCount: document.querySelector("#course-count"),
  cbtFaculty: document.querySelector("#cbt-faculty"),
  cbtDepartment: document.querySelector("#cbt-department"),
  cbtLevel: document.querySelector("#cbt-level"),
  cbtCourse: document.querySelector("#cbt-course"),
  cbtCourseInfo: document.querySelector("#cbt-course-info"),
  cbtTimeLimit: document.querySelector("#cbt-time-limit"),
  cbtCustomTimeField: document.querySelector("#cbt-custom-time-field"),
  cbtCustomTime: document.querySelector("#cbt-custom-time"),
  cbtQuestionCount: document.querySelector("#cbt-question-count"),
  startQuiz: document.querySelector("#start-quiz"),
  cbtSetup: document.querySelector("#cbt-setup"),
  quizStage: document.querySelector("#quiz-stage"),
  quizCourseLabel: document.querySelector("#quiz-course-label"),
  quizTitle: document.querySelector("#quiz-title"),
  quizTimer: document.querySelector("#quiz-timer"),
  quizTimerBox: document.querySelector("#quiz-timer-box"),
  quizModeLabel: document.querySelector("#quiz-mode-label"),
  questionPosition: document.querySelector("#question-position"),
  answeredCount: document.querySelector("#answered-count"),
  questionPrompt: document.querySelector("#question-prompt"),
  questionOptions: document.querySelector("#question-options"),
  questionPrevious: document.querySelector("#question-previous"),
  questionNext: document.querySelector("#question-next"),
  questionFlag: document.querySelector("#question-flag"),
  practiceExplanation: document.querySelector("#practice-explanation"),
  questionGrid: document.querySelector("#question-grid"),
  submitQuiz: document.querySelector("#submit-quiz"),
  resultsList: document.querySelector("#results-list"),
  profileForm: document.querySelector("#profile-form"),
  profileOwnerNote: document.querySelector("#profile-owner-note"),
  profileName: document.querySelector("#profile-full-name"),
  profileUsername: document.querySelector("#profile-username"),
  profilePhoneNumber: document.querySelector("#profile-phone-number"),
  profileSharePhoneWithKindred: document.querySelector("#profile-share-phone-kindred"),
  profileSharePhonePublicly: document.querySelector("#profile-share-phone-publicly"),
  profileFaculty: document.querySelector("#profile-faculty"),
  profileDepartment: document.querySelector("#profile-department"),
  profileLevel: document.querySelector("#profile-level"),
  profileRole: document.querySelector("#profile-role"),
  profileRoleDescription: document.querySelector("#profile-role-description"),
  profileMessage: document.querySelector("#profile-message"),
  resourceDialog: document.querySelector("#resource-dialog"),
  resourceDialogType: document.querySelector("#dialog-resource-type"),
  resourceDialogTitle: document.querySelector("#resource-dialog-title"),
  resourceDialogMeta: document.querySelector("#resource-dialog-meta"),
  resourceDialogContent: document.querySelector("#resource-dialog-content"),
  dialogBookmark: document.querySelector("#dialog-bookmark"),
  dialogCopy: document.querySelector("#dialog-copy"),
  dialogDownload: document.querySelector("#dialog-download"),
  dialogMessage: document.querySelector("#dialog-message"),
  resultDialog: document.querySelector("#quiz-result-dialog"),
  resultSummary: document.querySelector("#result-summary"),
  answerReview: document.querySelector("#answer-review"),
  closeResult: document.querySelector("#close-result")
};

let currentUser = null;
let onProfileSave = null;
let resources = [];
let bookmarks = [];
let scores = [];
let currentResourceId = null;
let activeQuiz = null;
let quizTimer = null;
let hubInitialized = false;
let libraryType = "ebook";
let cbtMode = "exam";

function readJson(key, fallback, validator) {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`Acadex data for "${key}" is unreadable. Clear this browser's Acadex site data to continue.`);
  }
  if (!validator(value)) throw new Error(`Acadex data for "${key}" has an invalid format. Clear this browser's Acadex site data to continue.`);
  return value;
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      throw new Error("This browser's local storage is full. Remove some site data and try again.");
    }
    throw new Error(`Could not save Acadex data: ${error.message}`);
  }
}

function isResource(value) {
  return Boolean(value && typeof value.id === "string" &&
    ["past-question", "lecture-note", "study-video", "ebook"].includes(value.type) &&
    typeof value.title === "string" && typeof value.courseCode === "string" &&
    typeof value.faculty === "string" && typeof value.department === "string" &&
    typeof value.level === "string" && typeof value.content === "string" &&
    (value.url === undefined || isSafeExternalUrl(value.url)) &&
    (value.fileData === undefined || isSafeEbookDataUrl(value.fileData)) &&
    (value.fileName === undefined || typeof value.fileName === "string"));
}

function isSafeEbookDataUrl(value) {
  return typeof value === "string" &&
    /^data:(?:application\/(?:pdf|epub\+zip|octet-stream)|text\/plain);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

function isSafeExternalUrl(value) {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function loadCollection(key, seed, validator) {
  const raw = localStorage.getItem(key);
  if (raw === null) {
    writeJson(key, seed);
    return seed.slice();
  }
  return readJson(key, seed, validator);
}

function getResources() {
  const stored = loadCollection(KEYS.resources, seedResources, (value) => Array.isArray(value) && value.every(isResource));
  const knownIds = new Set(stored.map((item) => item.id));
  const addedSeeds = seedResources.filter((item) => !knownIds.has(item.id));
  if (!addedSeeds.length) return stored;
  const migrated = [...stored, ...addedSeeds];
  writeJson(KEYS.resources, migrated);
  return migrated;
}

function getBookmarks() {
  return loadCollection(KEYS.bookmarks, [], (value) => Array.isArray(value) && value.every((item) => (
    item && typeof item.userId === "string" && typeof item.resourceId === "string" && typeof item.createdAt === "string"
  )));
}

function getScores() {
  return loadCollection(KEYS.scores, [], (value) => Array.isArray(value) && value.every((item) => (
    item && typeof item.id === "string" && typeof item.userId === "string" &&
    typeof item.resourceId === "string" && Number.isFinite(item.scorePercent) &&
    Array.isArray(item.answers) && typeof item.completedAt === "string"
  )));
}

function errorNotice(message) {
  el.storageAlert.textContent = message;
  el.storageAlert.hidden = false;
}

function clearNotice() {
  el.storageAlert.textContent = "";
  el.storageAlert.hidden = true;
}

function setFormMessage(element, message = "", kind = "error") {
  element.textContent = message;
  element.classList.toggle("success-message", kind === "success" && Boolean(message));
}

function buildSelect(select, placeholder, options, selected = "") {
  select.replaceChildren(new Option(placeholder, ""));
  options.forEach((value) => select.add(new Option(value, value)));
  select.value = options.includes(selected) ? selected : "";
}

function connectCascade(facultySelect, departmentSelect, allFacultyLabel) {
  buildSelect(facultySelect, allFacultyLabel, faculties.map((faculty) => faculty.name));
  departmentSelect.disabled = true;
  facultySelect.addEventListener("change", () => {
    const faculty = faculties.find((entry) => entry.name === facultySelect.value);
    buildSelect(departmentSelect, "Select Department", faculty ? faculty.departments : []);
    departmentSelect.disabled = !faculty;
    refreshForFilter(facultySelect);
  });
  departmentSelect.addEventListener("change", () => refreshForFilter(departmentSelect));
}

function populateLevels(select, placeholder) {
  buildSelect(select, placeholder, levels);
}

function currentRole() {
  return currentUser ? currentUser.role : "student";
}

function userBookmark(resourceId) {
  return bookmarks.some((item) => item.userId === currentUser?.id && item.resourceId === resourceId);
}

function escapeText(text) {
  const node = document.createElement("span");
  node.textContent = text;
  return node.innerHTML;
}

export function sanitizeNoteHtml(input) {
  const parsed = new DOMParser().parseFromString(String(input || ""), "text/html");
  const safeRoot = document.createElement("div");
  const copyChildren = (source, target) => {
    Array.from(source.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        target.append(document.createTextNode(node.textContent || ""));
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const tag = node.tagName.toUpperCase();
      if (DROP_NOTE_TAGS.has(tag)) return;
      if (!ALLOWED_NOTE_TAGS.has(tag)) {
        copyChildren(node, target);
        return;
      }
      const safeElement = document.createElement(tag.toLowerCase());
      copyChildren(node, safeElement);
      target.append(safeElement);
    });
  };
  copyChildren(parsed.body, safeRoot);
  return safeRoot.innerHTML;
}

function richTextToPlain(markup) {
  const safe = sanitizeNoteHtml(markup);
  const container = document.createElement("div");
  container.innerHTML = safe;
  return (container.innerText || container.textContent || "").trim();
}

function formatName(resource) {
  return ({
    "past-question": "Past questions",
    "lecture-note": "Class note",
    "study-video": "Study video",
    ebook: "E-book"
  })[resource.type] || "Study resource";
}

function getFacultyDepartments(faculty) {
  const entry = profileFaculties.find((item) => item.name === faculty);
  return entry ? entry.departments : [];
}

function applyFilters(list, { search, faculty, department, level, semester, type } = {}) {
  const query = (search || "").trim().toLowerCase();
  return list.filter((item) => {
    const matchesText = !query || [item.title, item.courseCode, item.courseTitle, item.department, item.faculty]
      .some((value) => String(value || "").toLowerCase().includes(query));
    return matchesText &&
      (!faculty || item.faculty === faculty) &&
      (!department || item.department === department) &&
      (!level || item.level === level) &&
      (!semester || item.semester === semester) &&
      (!type || item.type === type);
  });
}

function createResourceCard(resource) {
  const card = document.createElement("article");
  card.className = "resource-card";
  const header = document.createElement("div");
  header.className = "resource-card-header";
  const type = document.createElement("span");
  type.className = "resource-type";
  type.textContent = formatName(resource);
  const saveButton = document.createElement("button");
  saveButton.className = "bookmark-button";
  saveButton.type = "button";
  saveButton.dataset.bookmarkId = resource.id;
  saveButton.setAttribute("aria-label", userBookmark(resource.id) ? "Remove bookmark" : "Bookmark resource");
  saveButton.setAttribute("aria-pressed", String(userBookmark(resource.id)));
  saveButton.textContent = userBookmark(resource.id) ? "★ Saved" : "☆ Save";
  header.append(type, saveButton);

  const title = document.createElement("h3");
  title.textContent = resource.title;
  const code = document.createElement("p");
  code.className = "resource-code";
  code.textContent = `${resource.courseCode} · ${resource.courseTitle || "Course resource"}`;
  const detail = document.createElement("p");
  detail.className = "resource-detail";
  detail.textContent = `${resource.faculty} / ${resource.department}`;
  const foot = document.createElement("div");
  foot.className = "resource-card-footer";
  const tags = document.createElement("span");
  tags.textContent = `${resource.level} · ${resource.semester || "Semester not specified"}`;
  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "text-button";
  openButton.dataset.openResource = resource.id;
  openButton.textContent = resource.url ? "Open resource →" : resource.fileData ? "View e-book →" :
    resource.type === "lecture-note" ? "Read notes →" : "Preview resource →";
  foot.append(tags, openButton);
  card.append(header, title, code, detail, foot);
  return card;
}

function renderResourceList(container, list, countElement, noun) {
  container.replaceChildren();
  if (countElement) countElement.textContent = `${list.length} ${noun}${list.length === 1 ? "" : "s"}`;
  if (!list.length) {
    container.append(createEmptyState("No materials match these filters.", "Try changing the faculty, level, or search terms."));
    return;
  }
  list.forEach((resource) => container.append(createResourceCard(resource)));
}

function createEmptyState(title, text) {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const description = document.createElement("p");
  description.textContent = text;
  empty.append(heading, description);
  return empty;
}

function resourceFilters(prefix) {
  if (prefix === "resource") {
    return {
      search: el.resourceSearch.value,
      faculty: el.resourceFaculty.value,
      department: el.resourceDepartment.value,
      level: el.resourceLevel.value,
      semester: el.resourceSemester.value,
      type: "past-question"
    };
  }
  if (prefix === "library") {
    return {
      search: el.librarySearch.value,
      faculty: el.libraryFaculty.value,
      department: el.libraryDepartment.value,
      level: el.libraryLevel.value,
      type: libraryType
    };
  }
  return {
    search: el.notesSearch.value,
    faculty: el.notesFaculty.value,
    department: el.notesDepartment.value,
    level: el.notesLevel.value,
    type: "lecture-note"
  };
}

function renderResources() {
  resources = getResources();
  bookmarks = getBookmarks();
  scores = getScores();
  const papers = applyFilters(resources, resourceFilters("resource"));
  const notes = applyFilters(resources, resourceFilters("notes"));
  const library = applyFilters(resources, resourceFilters("library"));
  const userSaved = currentUser ? resources.filter((resource) => userBookmark(resource.id)) : [];
  renderResourceList(el.resourceGrid, papers, el.resourceCount, "paper");
  renderResourceList(el.notesGrid, notes, el.notesCount, "note");
  renderResourceList(el.libraryGrid, library, el.libraryCount, libraryType === "ebook" ? "e-book" : "video");
  renderResourceList(el.savedGrid, userSaved, null, "resource");
  updateCounts();
  renderResults();
}

function updateCounts() {
  const userBookmarks = currentUser ? bookmarks.filter((item) => item.userId === currentUser.id).length : 0;
  const userScores = currentUser ? scores.filter((item) => item.userId === currentUser.id).length : 0;
  el.bookmarkCount.textContent = String(userBookmarks);
  el.summaryResources.textContent = String(resources.length);
  el.summaryBookmarks.textContent = String(userBookmarks);
  el.summaryQuizzes.textContent = String(userScores);
}

function renderCourseCatalogue() {
  el.courseCount.textContent = `${courses.length} course banks`;
  el.courseGrid.replaceChildren();
  courses.forEach((course) => {
    const card = document.createElement("article");
    card.className = "course-card";
    const top = document.createElement("div");
    top.className = "course-card-top";
    const code = document.createElement("span");
    code.className = "course-code";
    code.textContent = course.courseCode;
    const level = document.createElement("span");
    level.className = "course-level";
    level.textContent = course.level;
    top.append(code, level);
    const title = document.createElement("h3");
    title.textContent = course.courseTitle;
    const department = document.createElement("p");
    department.className = "course-department";
    department.textContent = course.department;
    const foot = document.createElement("div");
    foot.className = "course-card-foot";
    const semester = document.createElement("span");
    semester.textContent = `${course.semester} semester`;
    const questions = document.createElement("span");
    questions.textContent = `${course.quizBank.length} CBT questions`;
    foot.append(semester, questions);
    card.append(top, title, department, foot);
    el.courseGrid.append(card);
  });
}

function setPage(page, updateHistory = false) {
  let validPage = Object.hasOwn(pageTitles, page) ? page : "overview";
  if (validPage === "owner-panel" && currentRole() !== "superAdmin") validPage = "overview";
  document.querySelectorAll("[data-page-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.pagePanel !== validPage;
  });
  el.nav.querySelectorAll("[data-page-link]").forEach((link) => {
    const selected = link.dataset.pageLink === validPage;
    link.classList.toggle("is-current", selected);
    if (selected) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  el.pageTitle.textContent = pageTitles[validPage];
  if (updateHistory && location.hash !== `#${validPage}`) history.pushState(null, "", `#${validPage}`);
  if (validPage === "cbt") renderQuizStage();
  if (validPage === "profile") renderProfileForm();
  if (validPage === "results") renderResults();
}

function refreshForFilter(source) {
  if (source === el.resourceFaculty || source === el.resourceDepartment || source === el.resourceLevel || source === el.resourceSemester || source === el.resourceSearch) {
    renderResources();
  }
  if (source === el.notesFaculty || source === el.notesDepartment || source === el.notesLevel || source === el.notesSearch) {
    renderResources();
  }
  if (source === el.libraryFaculty || source === el.libraryDepartment || source === el.libraryLevel || source === el.librarySearch) {
    renderResources();
  }
  if (source === el.cbtFaculty || source === el.cbtDepartment || source === el.cbtLevel) updateCourseOptions();
}

function makeId() {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toggleBookmark(resourceId) {
  if (!currentUser) {
    errorNotice("Sign in to save resources.");
    return;
  }
  const exists = userBookmark(resourceId);
  if (exists) {
    bookmarks = bookmarks.filter((item) => !(item.userId === currentUser.id && item.resourceId === resourceId));
  } else {
    bookmarks.push({ userId: currentUser.id, resourceId, createdAt: new Date().toISOString() });
  }
  try {
    writeJson(KEYS.bookmarks, bookmarks);
    clearNotice();
    renderResources();
    if (currentResourceId === resourceId && el.resourceDialog.open) updateDialogBookmark();
  } catch (error) {
    errorNotice(error.message || "Could not update your bookmarks.");
  }
}

function getResource(resourceId) {
  return resources.find((resource) => resource.id === resourceId);
}

function openResource(resourceId) {
  const resource = getResource(resourceId);
  if (!resource) {
    errorNotice("This resource is no longer available.");
    return;
  }
  currentResourceId = resourceId;
  el.resourceDialogType.textContent = formatName(resource).toUpperCase();
  el.resourceDialogTitle.textContent = resource.title;
  el.resourceDialogMeta.textContent = `${resource.courseCode} · ${resource.faculty} / ${resource.department} · ${resource.level} · ${resource.semester || "Semester not specified"}`;
  const content = sanitizeNoteHtml(resource.content);
  el.resourceDialogContent.innerHTML = content;
  if (resource.url && isSafeExternalUrl(resource.url)) {
    const link = document.createElement("a");
    link.className = "resource-external-link";
    link.href = resource.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = resource.type === "study-video" ? "Open study video in a new tab" : "Open e-book or reference in a new tab";
    el.resourceDialogContent.append(link);
  }
  if (resource.fileData) {
    const fileNote = document.createElement("p");
    fileNote.className = "resource-file-note";
    fileNote.textContent = `Attached file: ${resource.fileName || "e-book"}`;
    el.resourceDialogContent.append(fileNote);
  }
  if (resource.questions && resource.type === "past-question") {
    const questionSection = document.createElement("section");
    questionSection.className = "sample-question-section";
    const heading = document.createElement("h3");
    heading.textContent = "Sample CBT questions";
    questionSection.append(heading);
    resource.questions.slice(0, 3).forEach((item, index) => {
      const block = document.createElement("article");
      block.className = "sample-question";
      const prompt = document.createElement("p");
      prompt.textContent = `${index + 1}. ${item.prompt}`;
      const options = document.createElement("ol");
      options.type = "A";
      item.options.forEach((choice) => {
        const option = document.createElement("li");
        option.textContent = choice;
        options.append(option);
      });
      block.append(prompt, options);
      questionSection.append(block);
    });
    el.resourceDialogContent.append(questionSection);
  }
  el.dialogMessage.textContent = "";
  el.dialogDownload.textContent = resource.fileData || resource.filePath ? "Download attached resource" : "Download study sheet";
  updateDialogBookmark();
  el.resourceDialog.showModal();
}

function updateDialogBookmark() {
  const saved = userBookmark(currentResourceId);
  el.dialogBookmark.textContent = saved ? "★ Remove bookmark" : "☆ Save resource";
  el.dialogBookmark.setAttribute("aria-pressed", String(saved));
}

function currentDialogText() {
  return richTextToPlain(el.resourceDialogContent.innerHTML);
}

function copyWithExecCommand(text) {
  const temporary = document.createElement("textarea");
  temporary.value = text;
  temporary.setAttribute("readonly", "");
  temporary.style.position = "fixed";
  temporary.style.opacity = "0";
  document.body.append(temporary);
  let copied;
  try {
    temporary.select();
    copied = document.execCommand("copy");
  } finally {
    temporary.remove();
  }
  if (!copied) throw new Error("Clipboard access is unavailable in this browser.");
}

async function copyText(text, messageElement) {
  try {
    if (navigator.clipboard && globalThis.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      copyWithExecCommand(text);
    }
    messageElement.textContent = "Copied to clipboard.";
  } catch (error) {
    if (navigator.clipboard && globalThis.isSecureContext) {
      try {
        copyWithExecCommand(text);
        messageElement.textContent = "Copied to clipboard.";
        return;
      } catch {
        messageElement.textContent = `Copy failed: ${error.message}`;
        return;
      }
    }
    messageElement.textContent = `Copy failed: ${error.message}`;
  }
}

function downloadText(filename, content, mimeType = "text/html;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadCurrentResource() {
  const resource = getResource(currentResourceId);
  if (!resource) {
    el.dialogMessage.textContent = "This resource is no longer available to download.";
    return;
  }
  if (resource.fileData) {
    const anchor = document.createElement("a");
    anchor.href = resource.fileData;
    anchor.download = resource.fileName || "acadex-ebook";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    el.dialogMessage.textContent = "E-book download started.";
    return;
  }
  if (resource.filePath && resource.url && isSafeExternalUrl(resource.url)) {
    const anchor = document.createElement("a");
    anchor.href = resource.url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.textContent = "";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    el.dialogMessage.textContent = "Attached resource opened in a new tab.";
    return;
  }
  const safeContent = sanitizeNoteHtml(resource.content);
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escapeText(resource.title)}</title><body><main><h1>${escapeText(resource.title)}</h1><p>${escapeText(resource.courseCode)} · ${escapeText(resource.faculty)} · ${escapeText(resource.department)} · ${escapeText(resource.level)}</p>${safeContent}</main></body></html>`;
  const safeName = resource.courseCode.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  downloadText(`${safeName}-study-sheet.html`, html);
  el.dialogMessage.textContent = "Study sheet downloaded.";
}

function fillCascades() {
  connectCascade(el.resourceFaculty, el.resourceDepartment, "Select Faculty (all)");
  connectCascade(el.notesFaculty, el.notesDepartment, "Select Faculty (all)");
  connectCascade(el.libraryFaculty, el.libraryDepartment, "Select Faculty (all)");
  connectCascade(el.cbtFaculty, el.cbtDepartment, "Select Faculty (all)");
  buildSelect(el.profileFaculty, "Select Faculty", profileFaculties.map((faculty) => faculty.name));
  el.profileDepartment.replaceChildren(new Option("Select Department", ""));
  el.profileDepartment.disabled = true;
  populateLevels(el.resourceLevel, "All Levels");
  populateLevels(el.notesLevel, "All Levels");
  populateLevels(el.libraryLevel, "All Levels");
  populateLevels(el.cbtLevel, "All Levels");
  populateLevels(el.profileLevel, "Select Level");
}

function updateCourseOptions() {
  const faculty = el.cbtFaculty.value;
  const department = el.cbtDepartment.value;
  const level = el.cbtLevel.value;
  const filtered = courses.filter((course) =>
    (!faculty || course.faculty === faculty) &&
    (!department || course.department === department) &&
    (!level || course.level === level)
  );
  const selected = el.cbtCourse.value;
  el.cbtCourse.replaceChildren(new Option("Select a course", ""));
  filtered.forEach((course) => el.cbtCourse.add(new Option(
    `${course.courseCode} — ${course.courseTitle} (${course.level})`,
    course.id
  )));
  if (filtered.some((course) => course.id === selected)) el.cbtCourse.value = selected;
  updateSelectedCourseInfo();
}

function updateSelectedCourseInfo() {
  el.startQuiz.textContent = cbtMode === "practice" ? "Start practice" : "Start timed CBT";
  const course = courses.find((item) => item.id === el.cbtCourse.value);
  if (!course) {
    el.cbtCourseInfo.textContent = "Choose a course to see its question count and time limit.";
    el.startQuiz.disabled = true;
    return;
  }
  const requested = el.cbtQuestionCount.value === "all" ? course.quizBank.length : Number(el.cbtQuestionCount.value);
  const count = Math.min(requested, course.quizBank.length);
  const practiceMode = cbtMode === "practice";
  const minutes = selectedQuizMinutes();
  if (!practiceMode && (!Number.isInteger(minutes) || minutes < 1 || minutes > 180)) {
    el.cbtCourseInfo.textContent = "Choose a time limit from 1 to 180 minutes.";
    el.startQuiz.disabled = true;
    return;
  }
  const shortened = count < requested ? ` · only ${count} questions currently available` : "";
  const mode = practiceMode ? "Untimed practice · instant explanations" : `Exam mode · ${minutes} minutes`;
  el.cbtCourseInfo.textContent = `${count} of ${course.quizBank.length} questions · ${mode} · ${course.faculty}${shortened}`;
  el.startQuiz.disabled = false;
}

function selectedQuizMinutes() {
  return el.cbtTimeLimit.value === "custom" ? Number(el.cbtCustomTime.value) : Number(el.cbtTimeLimit.value);
}

function renderQuizStage() {
  const isActive = Boolean(activeQuiz);
  el.cbtSetup.hidden = isActive;
  el.quizStage.hidden = !isActive;
  if (isActive) renderQuestion();
}

function startQuiz() {
  const course = courses.find((item) => item.id === el.cbtCourse.value);
  if (!course || !course.quizBank.length) {
    el.cbtCourseInfo.textContent = "Choose a course with available questions before starting.";
    return;
  }
  const requested = el.cbtQuestionCount.value === "all" ? course.quizBank.length : Number(el.cbtQuestionCount.value);
  const questions = course.quizBank.slice(0, Math.min(requested, course.quizBank.length));
  const mode = cbtMode;
  const minutes = mode === "exam" ? selectedQuizMinutes() : 0;
  if (mode === "exam" && (!Number.isInteger(minutes) || minutes < 1 || minutes > 180)) {
    el.cbtCourseInfo.textContent = "Choose a whole number of minutes from 1 to 180.";
    return;
  }
  activeQuiz = {
    course,
    questions,
    mode,
    timeLimitMinutes: minutes,
    startedAt: new Date().toISOString(),
    expiresAt: mode === "exam" ? Date.now() + minutes * 60 * 1000 : null,
    currentIndex: 0,
    answers: Array(questions.length).fill(null),
    flagged: Array(questions.length).fill(false),
    submitted: false
  };
  renderQuizStage();
  if (mode === "exam") startCountdown();
  setPage("cbt", true);
}

function startCountdown() {
  if (quizTimer) clearInterval(quizTimer);
  updateTimer();
  quizTimer = setInterval(updateTimer, 1000);
}

function updateTimer() {
  if (!activeQuiz || activeQuiz.mode !== "exam" || !activeQuiz.expiresAt) return;
  const remaining = Math.max(0, Math.ceil((activeQuiz.expiresAt - Date.now()) / 1000));
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  el.quizTimer.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  el.quizTimer.classList.toggle("timer-warning", remaining <= 60);
  if (remaining === 0) completeQuiz(true);
}

function renderQuestion() {
  if (!activeQuiz) return;
  const { course, questions, mode, currentIndex, answers, flagged } = activeQuiz;
  const item = questions[currentIndex];
  el.quizCourseLabel.textContent = course.courseCode;
  el.quizTitle.textContent = course.courseTitle;
  el.quizModeLabel.textContent = mode === "exam" ? "EXAM MODE" : "PRACTICE MODE · EXPLANATIONS ON";
  el.quizTimerBox.hidden = mode !== "exam";
  el.questionPosition.textContent = `Question ${currentIndex + 1} of ${questions.length}`;
  el.answeredCount.textContent = `${answers.filter((answer) => answer !== null).length} answered`;
  el.questionPrompt.textContent = item.prompt;
  el.questionOptions.replaceChildren();
  item.options.forEach((option, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "question-option";
    button.setAttribute("aria-pressed", String(answers[currentIndex] === index));
    const letter = document.createElement("span");
    letter.className = "option-letter";
    letter.textContent = String.fromCharCode(65 + index);
    const text = document.createElement("span");
    text.textContent = option;
    button.append(letter, text);
    button.addEventListener("click", () => {
      if (!activeQuiz) return;
      activeQuiz.answers[currentIndex] = index;
      renderQuestion();
    });
    el.questionOptions.append(button);
  });
  const selectedAnswer = answers[currentIndex];
  el.practiceExplanation.hidden = mode !== "practice" || selectedAnswer === null;
  el.practiceExplanation.classList.toggle("answer-correct", selectedAnswer === item.correctIndex);
  el.practiceExplanation.classList.toggle("answer-incorrect", selectedAnswer !== null && selectedAnswer !== item.correctIndex);
  el.practiceExplanation.textContent = selectedAnswer === null
    ? ""
    : `${selectedAnswer === item.correctIndex ? "Correct." : `Not quite. Correct answer: ${item.options[item.correctIndex]}.`} ${item.explanation}`;
  el.questionFlag.setAttribute("aria-pressed", String(flagged[currentIndex]));
  el.questionFlag.textContent = flagged[currentIndex] ? "⚑ Unflag question" : "⚑ Flag for review";
  el.questionFlag.classList.toggle("is-flagged", flagged[currentIndex]);
  el.questionPrevious.disabled = currentIndex === 0;
  el.questionNext.disabled = currentIndex === questions.length - 1;
  el.questionGrid.replaceChildren();
  questions.forEach((question, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "question-number";
    button.textContent = String(index + 1);
    const state = flagged[index] ? "flagged for review" : answers[index] === null ? "unanswered" : "answered";
    button.setAttribute("aria-label", `Go to question ${index + 1}, ${state}`);
    button.setAttribute("aria-current", String(index === currentIndex));
    button.classList.toggle("is-current", index === currentIndex);
    button.classList.toggle("is-answered", answers[index] !== null);
    button.classList.toggle("is-flagged", flagged[index]);
    button.addEventListener("click", () => {
      activeQuiz.currentIndex = index;
      renderQuestion();
    });
    el.questionGrid.append(button);
  });
}

function moveQuestion(delta) {
  if (!activeQuiz) return;
  activeQuiz.currentIndex = Math.max(0, Math.min(activeQuiz.questions.length - 1, activeQuiz.currentIndex + delta));
  renderQuestion();
}

function toggleQuestionFlag() {
  if (!activeQuiz) return;
  activeQuiz.flagged[activeQuiz.currentIndex] = !activeQuiz.flagged[activeQuiz.currentIndex];
  renderQuestion();
}

function completeQuiz(timedOut = false) {
  if (!activeQuiz || activeQuiz.submitted) return;
  activeQuiz.submitted = true;
  if (quizTimer) clearInterval(quizTimer);
  quizTimer = null;
  const finished = activeQuiz;
  const correctCount = finished.answers.reduce((count, answer, index) => (
    count + (answer === finished.questions[index].correctIndex ? 1 : 0)
  ), 0);
  const scorePercent = Math.round((correctCount / finished.questions.length) * 100);
  const result = {
    id: makeId(),
    userId: currentUser.id,
    resourceId: `seed-pq-${finished.course.id}`,
    courseCode: finished.course.courseCode,
    mode: finished.mode,
    startedAt: finished.startedAt,
    completedAt: new Date().toISOString(),
    durationSeconds: Math.max(0, Math.round((Date.now() - new Date(finished.startedAt).getTime()) / 1000)),
    questionCount: finished.questions.length,
    correctCount,
    scorePercent,
    grade: gradeFor(scorePercent),
    timedOut,
    answers: finished.answers.map((selectedIndex, index) => ({
      questionId: finished.questions[index].id,
      selectedIndex,
      correctIndex: finished.questions[index].correctIndex
    }))
  };
  try {
    scores = getScores();
    scores.unshift(result);
    writeJson(KEYS.scores, scores);
    clearNotice();
  } catch (error) {
    errorNotice(`Quiz result could not be saved: ${error.message}`);
  }
  activeQuiz = null;
  el.cbtSetup.hidden = false;
  el.quizStage.hidden = true;
  showResult(result);
  renderResources();
  setPage("cbt");
}

function gradeFor(percent) {
  if (percent >= 70) return "Excellent";
  if (percent >= 60) return "Very good";
  if (percent >= 50) return "Good";
  if (percent >= 45) return "Pass";
  return "Keep practising";
}

function showResult(result) {
  const course = courses.find((item) => item.courseCode === result.courseCode);
  const summary = document.createElement("div");
  summary.className = "score-summary-card";
  const score = document.createElement("strong");
  score.className = "score-percent";
  score.textContent = `${result.scorePercent}%`;
  const detail = document.createElement("p");
  detail.textContent = `${result.correctCount} of ${result.questionCount} correct · ${result.grade || gradeFor(result.scorePercent)} · ${result.mode === "practice" ? "Practice mode" : "Exam mode"}${result.timedOut ? " · Auto-submitted at timeout" : ""}`;
  summary.append(score, detail);
  el.resultSummary.replaceChildren(summary);
  el.answerReview.replaceChildren();
  if (!course) {
    el.answerReview.append(createEmptyState("Answer review unavailable.", "This course question bank is no longer present."));
  } else {
    result.answers.forEach((answer, index) => {
      const question = course.quizBank.find((item) => item.id === answer.questionId);
      if (!question) return;
      const section = document.createElement("article");
      section.className = "review-item";
      const heading = document.createElement("h3");
      heading.textContent = `${index + 1}. ${question.prompt}`;
      const selected = document.createElement("p");
      const selectedChoice = answer.selectedIndex === null ? "Not answered" : question.options[answer.selectedIndex];
      selected.textContent = `Your answer: ${selectedChoice}`;
      selected.className = answer.selectedIndex === answer.correctIndex ? "answer-correct" : "answer-incorrect";
      const correct = document.createElement("p");
      correct.textContent = `Correct answer: ${question.options[question.correctIndex]}`;
      const explanation = document.createElement("p");
      explanation.textContent = question.explanation;
      section.append(heading, selected, correct, explanation);
      el.answerReview.append(section);
    });
  }
  el.resultDialog.showModal();
}

function renderResults() {
  if (!el.resultsList) return;
  let userScores = currentUser ? getScores().filter((score) => score.userId === currentUser.id) : [];
  el.resultsList.replaceChildren();
  if (!userScores.length) {
    el.resultsList.append(createEmptyState("No completed quizzes yet.", "Start a timed CBT to see your scores and answer reviews here."));
    return;
  }
  userScores.forEach((result) => {
    const row = document.createElement("article");
    row.className = "result-row";
    const info = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = `${result.courseCode} · ${result.grade || gradeFor(result.scorePercent)}`;
    const date = document.createElement("p");
    date.textContent = `${new Date(result.completedAt).toLocaleString()} · ${result.correctCount}/${result.questionCount} correct${result.timedOut ? " · timed out" : ""}`;
    info.append(title, date);
    const score = document.createElement("strong");
    score.className = "result-score";
    score.textContent = `${result.scorePercent}%`;
    const review = document.createElement("button");
    review.type = "button";
    review.className = "secondary-button";
    review.textContent = "Review answers";
    review.addEventListener("click", () => showResult(result));
    row.append(info, score, review);
    el.resultsList.append(row);
  });
}

function populateRoleSelect(select, selectedValue = "student") {
  const options = currentUser?.role === "classRep"
    ? registrationRoles
    : registrationRoles.filter((role) => role.value === "student");
  select.replaceChildren(...options.map((role) => new Option(role.label, role.value)));
  select.value = options.some((role) => role.value === selectedValue) ? selectedValue : "student";
}

function renderProfileForm() {
  if (!currentUser) return;
  if (currentUser.role === "superAdmin") {
    el.profileForm.hidden = true;
    el.profileOwnerNote.hidden = false;
    return;
  }
  el.profileForm.hidden = false;
  el.profileOwnerNote.hidden = true;
  el.profileName.value = redactEmailAddresses(currentUser.fullName);
  el.profileUsername.value = currentUser.username;
  el.profilePhoneNumber.value = currentUser.phoneNumber || "";
  el.profileSharePhoneWithKindred.checked = currentUser.sharePhoneWithKindred !== false;
  el.profileSharePhonePublicly.checked = currentUser.sharePhonePublicly === true;
  const lockedPlacement = Boolean(currentUser.supabaseRole);
  const facultyChoices = profileFaculties.map(({ name }) => name);
  if (currentUser.faculty && !facultyChoices.includes(currentUser.faculty)) facultyChoices.push(currentUser.faculty);
  buildSelect(el.profileFaculty, "Select Faculty", facultyChoices, currentUser.faculty);
  el.profileFaculty.disabled = lockedPlacement;
  const departments = [...getFacultyDepartments(currentUser.faculty)];
  if (currentUser.department && !departments.includes(currentUser.department)) departments.push(currentUser.department);
  buildSelect(el.profileDepartment, "Select Department", departments, currentUser.department);
  el.profileDepartment.disabled = lockedPlacement;
  el.profileLevel.value = currentUser.level;
  populateRoleSelect(el.profileRole, currentUser.role);
  updateProfileRoleDescription();
  setFormMessage(el.profileMessage);
}

function updateProfileRoleDescription() {
  const role = roles.find((item) => item.value === el.profileRole.value);
  el.profileRoleDescription.textContent = role ? role.description : "";
}

async function submitProfile(event) {
  event.preventDefault();
  setFormMessage(el.profileMessage);
  if (!el.profileForm.reportValidity()) return;
  if (typeof onProfileSave !== "function") {
    setFormMessage(el.profileMessage, "Profile updates are temporarily unavailable.");
    return;
  }
  try {
    const updated = await onProfileSave({
      fullName: el.profileName.value,
      username: el.profileUsername.value,
      phoneNumber: el.profilePhoneNumber.value,
      sharePhoneWithKindred: el.profileSharePhoneWithKindred.checked,
      sharePhonePublicly: el.profileSharePhonePublicly.checked,
      faculty: el.profileFaculty.value,
      department: el.profileDepartment.value,
      level: el.profileLevel.value,
      role: el.profileRole.value
    });
    currentUser = updated;
    setFormMessage(el.profileMessage, "Profile updated successfully.", "success");
  } catch (error) {
    setFormMessage(el.profileMessage, error.message || "Could not update your profile.");
  }
}

function renderResultsSafely() {
  try {
    renderResources();
  } catch (error) {
    errorNotice(error.message || "Could not load the academic library.");
  }
}

async function loadSupabaseResources(user) {
  if (!supabaseClient || !user || user.role === "superAdmin") return;
  try {
    if (await getSupabaseSessionUserId() !== user.id) return;
    const { data, error } = await supabaseClient
      .from(SUPABASE_TABLES.academicResources)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    const merged = new Map(getResources().map((resource) => [resource.id, resource]));
    data.map(fromSupabaseResource).forEach((resource) => merged.set(resource.id, resource));
    const nextResources = [...merged.values()];
    writeJson(KEYS.resources, nextResources);
    resources = nextResources;
    window.dispatchEvent(new CustomEvent("acadex:resources-updated"));
  } catch (error) {
    errorNotice(`Cloud resources could not be loaded; the local library remains available. ${error.message}`);
  }
}

function clearFilters(group) {
  if (group === "resources") {
    el.resourceSearch.value = "";
    el.resourceFaculty.value = "";
    el.resourceDepartment.replaceChildren(new Option("Select Department", ""));
    el.resourceDepartment.disabled = true;
    el.resourceLevel.value = "";
    el.resourceSemester.value = "";
  } else if (group === "notes") {
    el.notesSearch.value = "";
    el.notesFaculty.value = "";
    el.notesDepartment.replaceChildren(new Option("Select Department", ""));
    el.notesDepartment.disabled = true;
    el.notesLevel.value = "";
  } else {
    el.librarySearch.value = "";
    el.libraryFaculty.value = "";
    el.libraryDepartment.replaceChildren(new Option("Select Department", ""));
    el.libraryDepartment.disabled = true;
    el.libraryLevel.value = "";
  }
  renderResultsSafely();
}

function setupEvents() {
  document.querySelectorAll("[data-page-link]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      setPage(link.dataset.pageLink, true);
    });
  });
  window.addEventListener("hashchange", () => setPage(location.hash.slice(1)));
  window.addEventListener("popstate", () => setPage(location.hash.slice(1)));
  el.resourceSearch.addEventListener("input", () => refreshForFilter(el.resourceSearch));
  el.resourceLevel.addEventListener("change", () => refreshForFilter(el.resourceLevel));
  el.resourceSemester.addEventListener("change", () => refreshForFilter(el.resourceSemester));
  el.notesSearch.addEventListener("input", () => refreshForFilter(el.notesSearch));
  el.notesLevel.addEventListener("change", () => refreshForFilter(el.notesLevel));
  el.librarySearch.addEventListener("input", () => refreshForFilter(el.librarySearch));
  el.libraryLevel.addEventListener("change", () => refreshForFilter(el.libraryLevel));
  document.querySelectorAll("[data-library-type]").forEach((button) => {
    button.addEventListener("click", () => {
      libraryType = button.dataset.libraryType;
      document.querySelectorAll("[data-library-type]").forEach((tab) => {
        const selected = tab === button;
        tab.classList.toggle("is-active", selected);
        tab.setAttribute("aria-selected", String(selected));
      });
      renderResources();
    });
  });
  el.cbtLevel.addEventListener("change", updateCourseOptions);
  el.cbtCourse.addEventListener("change", updateSelectedCourseInfo);
  el.cbtTimeLimit.addEventListener("change", () => {
    el.cbtCustomTimeField.hidden = el.cbtTimeLimit.value !== "custom";
    updateSelectedCourseInfo();
  });
  el.cbtCustomTime.addEventListener("input", updateSelectedCourseInfo);
  el.cbtQuestionCount.addEventListener("change", updateSelectedCourseInfo);
  document.querySelectorAll("[data-cbt-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      cbtMode = button.dataset.cbtMode;
      document.querySelectorAll("[data-cbt-mode]").forEach((modeButton) => {
        const selected = modeButton === button;
        modeButton.classList.toggle("is-active", selected);
        modeButton.setAttribute("aria-pressed", String(selected));
      });
      updateSelectedCourseInfo();
    });
  });
  el.startQuiz.addEventListener("click", startQuiz);
  el.questionPrevious.addEventListener("click", () => moveQuestion(-1));
  el.questionNext.addEventListener("click", () => moveQuestion(1));
  el.questionFlag.addEventListener("click", toggleQuestionFlag);
  el.submitQuiz.addEventListener("click", () => {
    if (activeQuiz && window.confirm("Submit this CBT now? Unanswered questions will be marked incorrect.")) completeQuiz(false);
  });
  el.profileFaculty.addEventListener("change", () => {
    const departments = getFacultyDepartments(el.profileFaculty.value);
    buildSelect(el.profileDepartment, "Select Department", departments);
    el.profileDepartment.disabled = departments.length === 0;
  });
  el.profileRole.addEventListener("change", updateProfileRoleDescription);
  el.profileForm.addEventListener("submit", submitProfile);
  document.querySelectorAll("[data-clear-filters]").forEach((button) => {
    button.addEventListener("click", () => clearFilters(button.dataset.clearFilters));
  });
  el.resourceGrid.addEventListener("click", resourceAction);
  el.notesGrid.addEventListener("click", resourceAction);
  el.libraryGrid.addEventListener("click", resourceAction);
  el.savedGrid.addEventListener("click", resourceAction);
  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => document.querySelector(`#${button.dataset.closeDialog}`).close());
  });
  [el.resourceDialog, el.resultDialog].forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  });
  el.dialogBookmark.addEventListener("click", () => {
    if (currentResourceId) toggleBookmark(currentResourceId);
  });
  el.dialogCopy.addEventListener("click", () => copyText(currentDialogText(), el.dialogMessage));
  el.dialogDownload.addEventListener("click", downloadCurrentResource);
  el.closeResult.addEventListener("click", () => el.resultDialog.close());
  window.addEventListener("acadex:resources-updated", renderResultsSafely);
  window.addEventListener("storage", (event) => {
    if (event.key === KEYS.resources) renderResultsSafely();
  });
}

function resourceAction(event) {
  const bookmarkButton = event.target.closest("[data-bookmark-id]");
  if (bookmarkButton) {
    toggleBookmark(bookmarkButton.dataset.bookmarkId);
    return;
  }
  const openButton = event.target.closest("[data-open-resource]");
  if (openButton) openResource(openButton.dataset.openResource);
}

function initStorage() {
  resources = getResources();
  bookmarks = getBookmarks();
  scores = getScores();
}

export function initializeHub(options = {}) {
  if (hubInitialized) return;
  hubInitialized = true;
  onProfileSave = options.onProfileSave;
  fillCascades();
  setupEvents();
  renderCourseCatalogue();
  try {
    initStorage();
    renderResources();
    updateCourseOptions();
    setPage(location.hash.slice(1) || "overview");
  } catch (error) {
    errorNotice(error.message || "Acadex could not initialize local academic data.");
  }
}

export function setHubUser(user) {
  currentUser = user;
  if (!hubInitialized) return;
  if (user) {
    void loadSupabaseResources(user);
    renderProfileForm();
    setPage(location.hash.slice(1) || "overview");
  } else {
    if (quizTimer) clearInterval(quizTimer);
    quizTimer = null;
    activeQuiz = null;
    if (el.resourceDialog.open) el.resourceDialog.close();
    if (el.resultDialog.open) el.resultDialog.close();
    el.dashboard.hidden = true;
  }
  renderResultsSafely();
  updateCounts();
}