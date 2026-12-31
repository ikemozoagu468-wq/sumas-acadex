import { faculties, levels, seedResources } from "./data.js";
import { sanitizeNoteHtml } from "./hub.js";
import {
  getSupabaseSessionUserId,
  isSupabaseNetworkError,
  supabaseClient,
  SUPABASE_TABLES,
  toSupabaseResource
} from "./supabaseclient.js";

const STORAGE_KEY = "acadex:resources";
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_LOCAL_EBOOK_BYTES = 3 * 1024 * 1024;
const allowedTypes = new Set(["past-question", "lecture-note", "study-video", "ebook"]);
const allowedFileExtensions = /\.(pdf|epub|txt|doc|docx|ppt|pptx|mp4|webm)$/i;

const ui = {
  form: document.querySelector("#resource-upload-form"),
  type: document.querySelector("#upload-type"),
  faculty: document.querySelector("#upload-faculty"),
  department: document.querySelector("#upload-department"),
  level: document.querySelector("#upload-level"),
  semester: null,
  courseCode: document.querySelector("#upload-course-code"),
  title: document.querySelector("#upload-title"),
  url: document.querySelector("#upload-url"),
  content: document.querySelector("#upload-content"),
  textField: document.querySelector("#upload-text-field"),
  richField: document.querySelector("#upload-rich-field"),
  richContent: document.querySelector("#upload-rich-content"),
  fileField: document.querySelector("#ebook-file-field"),
  file: document.querySelector("#upload-file"),
  message: document.querySelector("#resource-upload-message"),
  submit: document.querySelector("#resource-upload-submit")
};

let currentUser = null;
let initialized = false;

function makeId() {
  return globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `resource-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function safeTextMarkup(value) {
  const paragraph = document.createElement("p");
  paragraph.textContent = value;
  return paragraph.innerHTML.replace(/\r?\n/g, "<br>");
}

function validStoredResource(item) {
  const validUrl = value => {
    if (typeof value !== "string") return false;
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  };
  return Boolean(item && typeof item.id === "string" && allowedTypes.has(item.type) &&
    typeof item.title === "string" && typeof item.courseCode === "string" &&
    typeof item.faculty === "string" && typeof item.department === "string" &&
    typeof item.level === "string" && typeof item.content === "string" &&
    (item.url === undefined || validUrl(item.url)) &&
    (item.fileData === undefined || (typeof item.fileData === "string" &&
      /^data:(?:application\/(?:pdf|epub\+zip|octet-stream)|text\/plain);base64,[A-Za-z0-9+/]+={0,2}$/.test(item.fileData))) &&
    (item.filePath === undefined || typeof item.filePath === "string") &&
    (item.fileName === undefined || typeof item.fileName === "string") &&
    (item.mimeType === undefined || typeof item.mimeType === "string"));
}

function readResources() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return seedResources.slice();
  let items;
  try {
    items = JSON.parse(raw);
  } catch {
    throw new Error("Saved academic resources are unreadable. Clear Acadex resource data to continue.");
  }
  if (!Array.isArray(items) || !items.every(validStoredResource)) {
    throw new Error("Saved academic resources have an invalid format. Clear Acadex resource data to continue.");
  }
  return items;
}

function writeResources(resources) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(resources));
  } catch (error) {
    if (error instanceof DOMException && ["QuotaExceededError", "NS_ERROR_DOM_QUOTA_REACHED"].includes(error.name)) {
      throw new Error("Browser storage is full. Use a smaller e-book or remove old site data, then try again.");
    }
    throw new Error(`Could not save this resource: ${error.message}`);
  }
  window.dispatchEvent(new CustomEvent("acadex:resources-updated"));
}

function setMessage(text, success = false) {
  ui.message.textContent = text;
  ui.message.classList.toggle("success-message", success && Boolean(text));
}

function populateSelect(select, placeholder, options) {
  if (!select) return;
  select.replaceChildren(new Option(placeholder, ""));
  options.forEach((value) => select.add(new Option(value, value)));
}

function updateTypeControls() {
  const type = ui.type.value;
  const usesFile = true;
  const usesRichEditor = type === "lecture-note";
  ui.fileField.hidden = !usesFile;
  const fileLabel = ui.fileField.querySelector("label");
  fileLabel.textContent = type === "study-video"
    ? "Attach a video or study resource file (max 50 MB)"
    : type === "ebook"
      ? "Attach an e-book file (PDF, EPUB, or text; max 50 MB)"
      : "Attach a resource file (PDF, EPUB, text, or common document; max 50 MB)";
  ui.file.required = false;
  ui.textField.hidden = usesRichEditor;
  ui.richField.hidden = !usesRichEditor;
  ui.content.required = !usesRichEditor;
  ui.url.required = (type === "study-video" || type === "ebook") && !ui.file.files.length;
  if (type === "ebook") {
    ui.url.required = !ui.file.files.length;
    ui.content.placeholder = "Add a short description of this reference book.";
  } else if (type === "study-video") {
    ui.content.placeholder = "Describe the lesson or topic covered by the video.";
  } else if (type === "past-question") {
    ui.content.placeholder = "Paste the questions or provide a useful summary of the paper.";
  } else {
    ui.content.placeholder = "Paste the lecture notes or missed-class summary.";
  }
}

function normalizeUrl(value) {
  const input = value.trim();
  if (!input) return "";
  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    throw new Error("Enter a valid complete URL starting with https://.");
  }
  if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) {
    throw new Error("Resource links must use a secure https:// address.");
  }
  return parsed.href;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result !== "string" || !reader.result.startsWith("data:")) {
        reject(new Error("The e-book file could not be read."));
        return;
      }
      resolve(reader.result);
    }, { once: true });
    reader.addEventListener("error", () => reject(new Error("The e-book file could not be read.")), { once: true });
    reader.readAsDataURL(file);
  });
}

function safeFileName(fileName) {
  return fileName.replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, "_").slice(0, 100);
}

async function uploadToSupabase(resource, file) {
  if (!supabaseClient || await getSupabaseSessionUserId() !== currentUser.id) return false;
  const fileName = safeFileName(file.name);
  const filePath = `${currentUser.id}/${resource.id}/${fileName}`;
  const { error: uploadError } = await supabaseClient.storage
    .from(SUPABASE_TABLES.storageBucket)
    .upload(filePath, file, { upsert: false, contentType: file.type || "application/octet-stream" });
  if (uploadError) throw uploadError;
  const { data: publicUrl } = supabaseClient.storage
    .from(SUPABASE_TABLES.storageBucket)
    .getPublicUrl(filePath);
  resource.url = publicUrl.publicUrl;
  resource.filePath = filePath;
  resource.fileName = fileName;
  resource.mimeType = file.type || "application/octet-stream";
  const { error: rowError } = await supabaseClient
    .from(SUPABASE_TABLES.academicResources)
    .insert(toSupabaseResource(resource));
  if (rowError) {
    const { error: cleanupError } = await supabaseClient.storage
      .from(SUPABASE_TABLES.storageBucket)
      .remove([filePath]);
    if (cleanupError) {
      throw new Error(`${rowError.message} The uploaded file could not be cleaned up: ${cleanupError.message}`);
    }
    throw rowError;
  }
  return true;
}

async function submitResource(event) {
  event.preventDefault();
  setMessage("");
  if (!currentUser || currentUser.blocked?.reason) {
    setMessage("Sign in with an active student account before sharing a resource.");
    return;
  }
  if (!ui.form.reportValidity()) return;

  const type = ui.type.value;
  const faculty = faculties.find((item) => item.name === ui.faculty.value);
  const department = ui.department.value;
  const level = ui.level.value;
  const title = ui.title.value.trim();
  const courseCode = ui.courseCode.value.trim().toUpperCase();
  const richContent = type === "lecture-note" ? ui.richContent.innerText.trim() : "";
  const content = (type === "lecture-note" ? richContent : ui.content.value.trim());
  const file = ui.file.files[0] || null;

  if (!allowedTypes.has(type)) {
    setMessage("Choose a supported resource type.");
    return;
  }
  if (!faculty || !faculty.departments.includes(department) || !levels.includes(level)) {
    setMessage("Choose a valid faculty, department, and level.");
    return;
  }
  if (!/^[A-Z0-9][A-Z0-9 &/-]{1,19}$/.test(courseCode)) {
    setMessage("Enter a course code using letters, numbers, spaces, or hyphens.");
    return;
  }
  if (title.length < 3 || content.length < 20 || content.length > 12000) {
    setMessage("Use a title of at least 3 characters and 20–12,000 characters of description or study content.");
    return;
  }
  if (file && (file.size === 0 || file.size > MAX_UPLOAD_BYTES || !allowedFileExtensions.test(file.name))) {
    setMessage("Choose a supported, non-empty file no larger than 50 MB.");
    return;
  }
  let url;
  try {
    url = normalizeUrl(ui.url.value);
    if (file && url) {
      setMessage("Choose either an attached file or an external URL, not both.");
      return;
    }
    if ((type === "study-video" || type === "ebook") && !url && !file) {
      setMessage("Add a secure resource URL or attach an e-book file.");
      return;
    }
    const resource = {
      id: makeId(),
      type,
      title,
      courseCode,
      courseTitle: title,
      faculty: faculty.name,
      department,
      level,
      semester: ui.semester?.value || "1st",
      year: new Date().getFullYear(),
      content: type === "lecture-note" ? sanitizeNoteHtml(ui.richContent.innerHTML) : safeTextMarkup(content),
      createdBy: currentUser.id,
      createdAt: new Date().toISOString()
    };
    if (url) resource.url = url;
    let remoteStored = false;
    if (file) {
      try {
        remoteStored = await uploadToSupabase(resource, file);
      } catch (error) {
        if (!isSupabaseNetworkError(error)) {
          setMessage(`Supabase file upload failed: ${error.message}`);
          return;
        }
      }
      if (!remoteStored) {
        if (type !== "ebook" || file.size > MAX_LOCAL_EBOOK_BYTES) {
          setMessage("File uploads need an active Supabase connection. You can still share this resource by URL or description while offline.");
          return;
        }
        resource.fileData = await readFileAsDataUrl(file);
        resource.fileName = safeFileName(file.name);
        resource.mimeType = file.type || "application/octet-stream";
      }
    } else if (supabaseClient && await getSupabaseSessionUserId() === currentUser.id) {
      const { error } = await supabaseClient
        .from(SUPABASE_TABLES.academicResources)
        .insert(toSupabaseResource(resource));
      if (error) {
        if (!isSupabaseNetworkError(error)) {
          setMessage(`Supabase resource sync failed: ${error.message}`);
          return;
        }
      } else {
        remoteStored = true;
      }
    }
    const resources = readResources();
    resources.unshift(resource);
    writeResources(resources);
    ui.form.reset();
    ui.richContent?.replaceChildren();
    setMessage(remoteStored && resource.filePath
      ? "Resource file uploaded and published to the Acadex library."
      : remoteStored
        ? "Resource published to the Acadex study library."
        : "Resource shared locally; cloud sync is unavailable.",
    true);
    updateTypeControls();
  } catch (error) {
    setMessage(error.message || "Could not share this resource.");
  }
}

export function initializeUploads() {
  if (initialized || !ui.form) return;
  initialized = true;
  populateSelect(ui.faculty, "Select Faculty", faculties.map((item) => item.name));
  populateSelect(ui.level, "Select Level", levels);
  if (ui.semester) populateSelect(ui.semester, "Select Semester", ["1st", "2nd"]);
  ui.department.disabled = true;
  ui.faculty.addEventListener("change", () => {
    const selected = faculties.find((item) => item.name === ui.faculty.value);
    populateSelect(ui.department, "Select Department", selected ? selected.departments : []);
    ui.department.disabled = !selected;
  });
  ui.type.addEventListener("change", updateTypeControls);
  ui.file.addEventListener("change", updateTypeControls);
  ui.form.querySelectorAll("[data-upload-format]").forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      ui.richContent.focus();
      const command = button.dataset.uploadFormat;
      const value = button.dataset.uploadFormatValue ? `<${button.dataset.uploadFormatValue}>` : null;
      document.execCommand(command, false, value);
    });
  });
  ui.form.addEventListener("submit", submitResource);
  updateTypeControls();
}

export function setUploadUser(user) {
  currentUser = user;
  if (!initialized) return;
  ui.submit.disabled = !user || Boolean(user.blocked?.reason);
}