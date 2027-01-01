import { SUPABASE_TABLES } from "./data.js";

export const SUPABASE_URL = "https://zqvkeibddmxrflyttgrt.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN6dmRrY2liZGRtdXhybHl0cWdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2NDYzMTksImV4cCI6MjExNDIyMjMxOX0.JXYaG8AnhIfwRIKaRhn4P1VGCm-GJv5sNKM4zV7ZQ3w";

const supabaseFactory = globalThis.supabase?.createClient;
export const supabaseClient = typeof supabaseFactory === "function"
  ? supabaseFactory(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  })
  : null;

export function isSupabaseNetworkError(error) {
  const message = String(error?.message || "");
  return !navigator.onLine || /failed to fetch|network|load failed|fetch failed|offline/i.test(message);
}

export async function getSupabaseSessionUserId() {
  if (!supabaseClient) return null;
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) throw error;
  return data.session?.user?.id || null;
}

export async function syncSupabaseProfile(user, kindredFriendIds = []) {
  if (!supabaseClient) return false;
  const userId = await getSupabaseSessionUserId();
  if (userId !== user.id) return false;
  const { error } = await supabaseClient
    .from(SUPABASE_TABLES.profiles)
    .upsert(toSupabaseProfile(user, kindredFriendIds), { onConflict: "id" });
  if (error) throw error;
  return true;
}

export function toSupabaseProfile(user, kindredFriendIds = []) {
  return {
    id: user.id,
    full_name: user.fullName,
    username: user.username,
    phone_number: user.phoneNumber || null,
    share_phone_with_kindred: user.sharePhoneWithKindred !== false,
    share_phone_publicly: user.sharePhonePublicly === true,
    faculty: user.faculty,
    department: user.department,
    level: user.level,
    kindred_friends: kindredFriendIds
  };
}

export function fromSupabaseProfile(profile, email, fallback = {}) {
  return {
    ...fallback,
    id: profile.id,
    email,
    fullName: profile.full_name || fallback.fullName || "",
    username: profile.username || fallback.username || "",
    phoneNumber: profile.phone_number || "",
    sharePhoneWithKindred: profile.share_phone_with_kindred !== false,
    sharePhonePublicly: profile.share_phone_publicly === true,
    faculty: profile.faculty || fallback.faculty || "",
    department: profile.department || fallback.department || "",
    level: profile.level || fallback.level || "",
    role: fallback.role === "classRep" && fallback.verifiedLeadership ? "classRep" : "student",
    supabaseRole: String(profile.role ?? "").trim().toLowerCase(),
    kindredFriendIds: Array.isArray(profile.kindred_friends) ? profile.kindred_friends : []
  };
}

export function toSupabaseResource(resource) {
  return {
    id: resource.id,
    type: resource.type,
    title: resource.title,
    course_code: resource.courseCode,
    faculty: resource.faculty,
    department: resource.department,
    level: resource.level,
    semester: resource.semester,
    year: resource.year,
    content: resource.content,
    url: resource.url || null,
    file_path: resource.filePath || null,
    file_name: resource.fileName || null,
    mime_type: resource.mimeType || null,
    created_by: resource.createdBy,
    created_at: resource.createdAt
  };
}

export function fromSupabaseResource(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    courseCode: row.course_code,
    courseTitle: row.title,
    faculty: row.faculty,
    department: row.department,
    level: row.level,
    semester: row.semester || "1st",
    year: row.year || new Date(row.created_at).getFullYear(),
    content: row.content || "",
    ...(row.url ? { url: row.url } : {}),
    ...(row.file_path ? { filePath: row.file_path } : {}),
    ...(row.file_name ? { fileName: row.file_name } : {}),
    ...(row.mime_type ? { mimeType: row.mime_type } : {}),
    createdBy: row.created_by,
    createdAt: row.created_at
  };
}

export function toSupabaseMessage(message, room) {
  return {
    id: message.id,
    thread_id: message.threadId,
    ...room,
    thread_kind: room.room_type,
    faculty: room.faculty_parent,
    department: room.room_type === "department" ? room.room_id : null,
    sender_id: message.senderId,
    content: message.content,
    flagged: Boolean(message.flagged),
    flag_reason: message.flagReason || null,
    alert_type: message.alertType || null,
    alert_id: message.alertId || null,
    edited_at: message.editedAt || null,
    pinned_by: message.pinnedBy || null,
    pinned_until: message.pinnedUntil ? new Date(message.pinnedUntil).toISOString() : null,
    created_at: message.createdAt
  };
}

export function fromSupabaseMessage(row) {
  return {
    id: row.id,
    threadId: row.thread_id,
    senderId: row.sender_id,
    recipientId: null,
    content: row.content,
    createdAt: row.created_at,
    flagged: row.flagged === true,
    flagReason: row.flag_reason || "",
    ...(row.alert_type ? { alertType: row.alert_type, alertId: row.alert_id } : {}),
    ...(row.edited_at ? { editedAt: row.edited_at } : {}),
    pinnedUntil: row.pinned_until ? Date.parse(row.pinned_until) : null,
    pinnedBy: row.pinned_by || null
  };
}

export { SUPABASE_TABLES };