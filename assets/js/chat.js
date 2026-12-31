import {
  canEnterGroupRoom,
  channelThreadId,
  chatRoomScope,
  filterChatRoom,
  normalizeChatProfile,
  parseChannelThread,
  SCHOOL_THREAD_ID,
  visibleGroupRooms
} from "./app.js";
import {
  CHAT_READ_STATE_KEY,
  CHAT_ALERTS_KEY,
  CHAT_PINS_KEY,
  deduplicateIds,
  hasVerifiedLeadership,
  levels,
  normalizeKindredFriends,
  SUMAS_STRUCTURE,
  normalizeModeratorBlockState,
  normalizeNigerianPhoneNumber,
  redactEmailAddresses,
  readChatReadState,
  readChatAlerts,
  readChatPins,
  roles,
  usernameTag,
  writeChatReadState,
  writeChatAlerts,
  writeChatPins
} from "./data.js";
import {
  fromSupabaseMessage,
  getSupabaseSessionUserId,
  supabaseClient,
  SUPABASE_TABLES,
  toSupabaseMessage
} from "./supabaseclient.js";

const MESSAGE_KEY = "acadex:messages";
const MESSAGE_COOLDOWN_MS = 1500;
const USERNAME_SEARCH_COOLDOWN_MS = 600;

const ui = {
  adminLink: document.querySelector("#admin-nav-link"),
  chatNavCount: document.querySelector("#chat-flag-count"),
  chatFeedback: document.querySelector("#chat-feedback"),
  groupBack: document.querySelector("#chat-group-back"),
  roomFeedback: document.querySelector("#chat-room-feedback"),
  groupList: document.querySelector("#chat-group-list"),
  usernameSearch: document.querySelector("#username-search"),
  usernameSearchFeedback: document.querySelector("#username-search-feedback"),
  usernameSearchResults: document.querySelector("#username-search-results"),
  notifications: document.querySelector("#chat-notifications"),
  rolePolls: document.querySelector("#role-claim-polls"),
  departmentTools: document.querySelector("#department-tools"),
  directoryTab: document.querySelector("#directory-tab"),
  rosterUploadTab: document.querySelector("#roster-upload-tab"),
  directoryPanel: document.querySelector("#class-directory-panel"),
  directory: document.querySelector("#class-directory"),
  rosterForm: document.querySelector("#class-roster-form"),
  rosterLevel: document.querySelector("#roster-level"),
  rosterScopeHint: document.querySelector("#roster-scope-hint"),
  rosterNames: document.querySelector("#roster-names"),
  rosterUploadMessage: document.querySelector("#roster-upload-message"),
  kindredFriendsList: document.querySelector("#kindred-friends-list"),
  dmThreads: document.querySelector("#direct-thread-list"),
  threadTitle: document.querySelector("#chat-thread-title"),
  threadKind: document.querySelector("#chat-thread-kind"),
  messages: document.querySelector("#chat-messages"),
  chatForm: document.querySelector("#chat-form"),
  messageInput: document.querySelector("#chat-message-input"),
  sendButton: document.querySelector("#send-chat-message"),
  emojiToggle: document.querySelector("#emoji-picker-toggle"),
  emojiPicker: document.querySelector("#emoji-picker"),
  courseRepBell: document.querySelector("#course-rep-bell"),
  facultyHeadBell: document.querySelector("#faculty-head-bell"),
  pinnedBanner: document.querySelector("#pinned-message-banner"),
  urgentAlerts: document.querySelector("#urgent-chat-alerts"),
  pinDialog: document.querySelector("#pin-message-dialog"),
  pinForm: document.querySelector("#pin-message-form"),
  pinDuration: document.querySelector("#pin-duration"),
  pinFeedback: document.querySelector("#pin-message-feedback"),
  adminFlaggedCount: document.querySelector("#admin-flagged-count"),
  adminUserCount: document.querySelector("#admin-user-count"),
  adminBlockedCount: document.querySelector("#admin-blocked-count"),
  flaggedList: document.querySelector("#admin-flagged-list"),
  userSearch: document.querySelector("#admin-user-search"),
  userTable: document.querySelector("#admin-user-table-body"),
  selectedUserCount: document.querySelector("#selected-user-count"),
  blockSelectedUsers: document.querySelector("#block-selected-users"),
  unblockSelectedUsers: document.querySelector("#unblock-selected-users"),
  accessWarning: document.querySelector("#admin-access-warning"),
  moderationDialog: document.querySelector("#moderation-dialog"),
  moderationForm: document.querySelector("#moderation-form"),
  moderationTitle: document.querySelector("#moderation-dialog-title"),
  moderationTarget: document.querySelector("#moderation-target"),
  moderationReason: document.querySelector("#moderation-reason"),
  moderationMessage: document.querySelector("#moderation-form-message"),
  confirmModeration: document.querySelector("#confirm-moderation")
};

let getUsers = () => [];
let updateUser = async () => { throw new Error("User moderation is unavailable."); };
let updateUsers = async () => { throw new Error("Group account controls are unavailable."); };
let currentUser = null;
let selectedThreadId = SCHOOL_THREAD_ID;
let selectedFaculty = null;
let chatProfile = null;
let cloudChatReady = false;
let profileRequest = 0;
let roomRequest = 0;
const remoteMessages = new Map();
const dismissedCloudAlerts = new Set();
let pendingRestriction = null;
const selectedUserIds = new Set();
let broadcastChannel = null;
let groupRealtime = null;
let directRealtime = null;
let remoteUsers = [];
let supabaseChatGeneration = 0;
let initialized = false;
let updateKindredFriends = async () => { throw new Error("Kindred Friends are unavailable."); };
let getRoleClaims = () => [];
let getClassRosters = () => [];
let getNotifications = () => [];
let voteRoleClaim = async () => { throw new Error("Leadership voting is unavailable."); };
let reportRoleClaim = async () => { throw new Error("Leadership reporting is unavailable."); };
let markNotificationRead = async () => { throw new Error("Notifications are unavailable."); };
let respondToRosterConsent = async () => { throw new Error("Class directory consent is unavailable."); };
let uploadClassList = async () => { throw new Error("Class list uploads are unavailable."); };
let checkExpiredRoleClaims = () => 0;
let directoryFilter = "level";
let lastMessageSentAt = 0;
let lastUsernameSearchAt = 0;
let usernameSearchTimer = null;
let rosterToolThreadId = null;
let pinTargetMessageId = null;
let longPressTimer = null;
const alertPulseTimers = new Map();
let alertAudioContext = null;
let notificationGestureReady = false;

function isSuperAdmin(user = currentUser) {
  return Boolean(user && user.role === "superAdmin");
}

function isRestricted(user) {
  return Boolean(user && user.blocked && user.blocked.reason);
}

function isUnavailableInChat(user) {
  return isRestricted(user) || Boolean(user && user.chatMute);
}

function readLocalMessages() {
  const raw = localStorage.getItem(MESSAGE_KEY);
  if (raw === null) return [];
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Saved Study Chat data is unreadable. Clear Acadex message data to continue.");
  }
  if (!Array.isArray(value) || !value.every((message) => (
    message && typeof message.id === "string" &&
    typeof message.threadId === "string" &&
    typeof message.senderId === "string" &&
    typeof message.content === "string" &&
    typeof message.createdAt === "string"
  ))) {
    throw new Error("Saved Study Chat data has an invalid format. Clear Acadex message data to continue.");
  }
  const local = value.filter(({ threadId }) =>
    !threadId.startsWith("channel:faculty:") && !threadId.startsWith("channel:department:")
  );
  let migrated = local.length !== value.length;
  const normalized = local.map((message) => {
    if (!message.threadId.startsWith("channel:")) return message;
    const channelName = message.threadId.slice("channel:".length);
    if (!["general-academic", "100L-200L-help", "300L-400L-help", "500L-700L-clinical-final"].includes(channelName)) {
      return message;
    }
    migrated = true;
    return { ...message, threadId: SCHOOL_THREAD_ID };
  });
  if (migrated) {
    try {
      localStorage.setItem(MESSAGE_KEY, JSON.stringify(normalized));
    } catch (error) {
      throw new Error(`Could not migrate prior Study Chat messages: ${error.message}`);
    }
  }
  return normalized;
}

function readMessages() {
  return [...readLocalMessages().filter(({ id }) => !remoteMessages.has(id)), ...remoteMessages.values()];
}

function writeLocalMessages(messages) {
  try {
    localStorage.setItem(MESSAGE_KEY, JSON.stringify(messages));
  } catch (error) {
    if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      throw new Error("Browser storage is full. Remove old local chat messages before sending more.");
    }
    throw new Error(`Could not save your message: ${error.message}`);
  }
  if (broadcastChannel) broadcastChannel.postMessage({ type: "messages-updated" });
  window.dispatchEvent(new CustomEvent("acadex:messages-updated"));
}

function allUsers() {
  const users = getUsers();
  const ids = new Set(users.map((user) => user.id));
  return [...users, ...remoteUsers.filter((user) => !ids.has(user.id))];
}

async function saveCloudMessages(messages) {
  const userId = currentUser?.id;
  const generation = supabaseChatGeneration;
  if (!cloudChatReady || await getSupabaseSessionUserId() !== userId || currentUser?.id !== userId) {
    throw new Error("Sign in to Supabase to send messages in this room.");
  }
  if (!messages.every((message) => canAccessThread(message.threadId))) {
    throw new Error("You do not have access to this room.");
  }
  const { error } = await supabaseClient
    .from(SUPABASE_TABLES.chatMessages)
    .insert(messages.map((message) => toSupabaseMessage(message, chatRoomScope(message.threadId))));
  if (error) throw error;
  if (generation === supabaseChatGeneration) {
    messages.forEach((message) => remoteMessages.set(message.id, message));
  }
}

function storeRemoteRow(row, expectedThread) {
  if ((expectedThread && row.thread_id !== expectedThread) || !canAccessThread(row.thread_id)) return;
  const scope = chatRoomScope(row.thread_id);
  if (row.room_type !== scope.room_type || row.room_id !== scope.room_id || row.faculty_parent !== scope.faculty_parent) return;
  remoteMessages.set(row.id, fromSupabaseMessage(row));
}

async function loadCloudMessages() {
  if (!cloudChatReady) return;
  const request = ++roomRequest;
  const threadId = selectedThreadId;
  const userId = currentUser.id;
  const group = parseChannelThread(threadId);
  const previousMessages = new Map(remoteMessages);
  const table = () => supabaseClient.from(SUPABASE_TABLES.chatMessages).select("*");
  const queries = [];
  if (group && canAccessThread(threadId)) {
    queries.push(filterChatRoom(table(), chatRoomScope(threadId)));
  }
  // The inbox spans the signed-in user's direct conversations.
  queries.push(table().eq("room_type", "direct").is("faculty_parent", null)
    .or(`room_id.like.dm:${userId}:*,room_id.like.dm:*:${userId}`));
  try {
    const results = await Promise.all(queries.map((query) => query.order("created_at", { ascending: false }).limit(1000)));
    if (request !== roomRequest) return;
    const returnedIds = new Set();
    for (const { data, error } of results) {
      if (error) throw error;
      for (const row of data) {
        returnedIds.add(row.id);
        if (remoteMessages.get(row.id) === previousMessages.get(row.id)) {
          storeRemoteRow(row, row.room_type === "direct" ? undefined : threadId);
        }
      }
    }
    for (const [id, message] of previousMessages) {
      const fetchedThread = message.threadId === threadId || message.threadId.startsWith("dm:");
      if (fetchedThread && !returnedIds.has(id) && remoteMessages.get(id) === message) {
        remoteMessages.delete(id);
      }
    }
    refreshChat();
  } catch {
    if (request === roomRequest) setChatFeedback("Study Chat history could not load from Supabase.");
  }
}

function listenForMessages(channel, filter, threadId) {
  const generation = supabaseChatGeneration;
  const apply = ({ new: row }) => {
    if (generation !== supabaseChatGeneration || (threadId && selectedThreadId !== threadId)) return;
    storeRemoteRow(row, threadId);
    refreshChat();
  };
  const changes = { schema: "public", table: SUPABASE_TABLES.chatMessages, filter };
  return channel
    .on("postgres_changes", { ...changes, event: "INSERT" }, apply)
    .on("postgres_changes", { ...changes, event: "UPDATE" }, apply)
    .subscribe((status) => {
      if (status === "SUBSCRIBED" && generation === supabaseChatGeneration &&
        (!threadId || threadId === selectedThreadId)) void loadCloudMessages();
    });
}

function connectSelectedRoom() {
  ++roomRequest;
  if (groupRealtime) {
    void supabaseClient.removeChannel(groupRealtime);
    groupRealtime = null;
  }
  if (!cloudChatReady) return;
  if (parseChannelThread(selectedThreadId) && canAccessThread(selectedThreadId)) {
    const { room_id: roomId } = chatRoomScope(selectedThreadId);
    groupRealtime = listenForMessages(supabaseClient.channel(`acadex-room-${roomRequest}`),
      `room_id=eq.${roomId}`, selectedThreadId);
  }
  void loadCloudMessages();
}

function remoteUserFromRow(row) {
  return {
    id: row.id,
    email: "",
    fullName: row.full_name || "",
    username: row.username || "",
    phoneNumber: row.phone_number || "",
    sharePhoneWithKindred: row.share_phone_with_kindred !== false,
    sharePhonePublicly: row.share_phone_publicly === true,
    kindredFriends: [],
    faculty: row.faculty || "",
    department: row.department || "",
    level: row.level || "",
    role: row.role === "classRep" ? "classRep" : "student",
    remoteDirectory: true
  };
}

async function connectSupabaseChat(user) {
  const generation = ++supabaseChatGeneration;
  ++roomRequest;
  cloudChatReady = false;
  chatProfile = null;
  remoteUsers = [];
  remoteMessages.clear();
  dismissedCloudAlerts.clear();
  for (const channel of [groupRealtime, directRealtime]) {
    if (channel) void supabaseClient.removeChannel(channel);
  }
  groupRealtime = null;
  directRealtime = null;
  if (!supabaseClient || !user) return;
  try {
    if (await getSupabaseSessionUserId() !== user.id || generation !== supabaseChatGeneration) return;
    const profile = await fetchChatProfile(user.id);
    if (generation !== supabaseChatGeneration) return;
    chatProfile = profile;
    cloudChatReady = true;
    directRealtime = listenForMessages(supabaseClient.channel(`acadex-direct-${generation}`), "room_type=eq.direct");
    connectSelectedRoom();
    refreshChat();

    const { data: directory, error: directoryError } = await supabaseClient
      .from(SUPABASE_TABLES.profileDirectory)
      .select("id,full_name,username,phone_number,share_phone_with_kindred,share_phone_publicly,faculty,department,level,role")
      .limit(2000);
    if (generation !== supabaseChatGeneration) return;
    if (directoryError) throw new Error("The classmate directory could not load from Supabase.");
    remoteUsers = directory.map(remoteUserFromRow);
    if (ui.usernameSearch.value.trim()) renderSearchResults();
    refreshChat();
  } catch (error) {
    if (generation === supabaseChatGeneration) setChatFeedback(error.message || "Supabase Study Chat is unavailable.");
  }
}

async function fetchChatProfile(userId) {
  const { data, error } = await supabaseClient.from(SUPABASE_TABLES.profiles)
    .select("faculty,department,role").eq("id", userId).maybeSingle();
  if (error || !data) throw new Error("Your Supabase chat profile could not be loaded.");
  return normalizeChatProfile(data);
}

async function refreshChatProfile() {
  if (!cloudChatReady) return;
  const request = ++profileRequest;
  const generation = supabaseChatGeneration;
  const userId = currentUser.id;
  let profile = null;
  try {
    if (await getSupabaseSessionUserId() === userId) profile = await fetchChatProfile(userId);
  } catch {
    // A private room requires a verified profile.
  }
  if (generation !== supabaseChatGeneration || request !== profileRequest) return;
  if (!profile) {
    void connectSupabaseChat(currentUser);
    selectThread(SCHOOL_THREAD_ID);
    return;
  }
  const changed = profile.role !== chatProfile.role || profile.faculty !== chatProfile.faculty ||
    profile.department !== chatProfile.department;
  chatProfile = profile;
  if (changed) {
    for (const [id, message] of remoteMessages) {
      if (!canAccessThread(message.threadId)) remoteMessages.delete(id);
    }
    if (!canAccessThread(selectedThreadId)) selectThread(SCHOOL_THREAD_ID);
    else if (selectedFaculty && !canAccessThread(channelThreadId({ faculty: selectedFaculty }))) selectedFaculty = null;
    refreshChat();
  }
  void loadCloudMessages();
}

function userById(id) {
  return allUsers().find((user) => user.id === id);
}

function roleLabel(role) {
  const entry = roles.find((item) => item.value === role);
  return entry ? entry.label : "Student";
}

function identityLine(user) {
  if (!user) return "Former member";
  const name = redactEmailAddresses(user.fullName);
  return `${usernameTag(user.username)} · ${name}`;
}

function academicLine(user) {
  if (!user || user.role === "superAdmin") return "Portal-wide";
  return `${redactEmailAddresses(user.faculty)} · ${redactEmailAddresses(user.department)} · ${redactEmailAddresses(user.level)}`;
}

function activeThreadMeta(threadId = selectedThreadId) {
  if (threadId.startsWith("channel:")) {
    const channelInfo = parseChannelThread(threadId);
    return channelInfo ? { ...channelInfo, type: "channel" } : { type: "invalid", title: "Unavailable group chat", kind: "UNAVAILABLE" };
  }
  const ids = threadId.slice("dm:".length).split(":");
  if (isSuperAdmin() && !ids.includes(currentUser.id)) {
    return { type: "direct", title: "Direct message review", kind: "DIRECT MESSAGE" };
  }
  const peer = allUsers().find((user) => user.id !== currentUser?.id && ids.includes(user.id));
  return {
    type: "direct",
    title: peer ? identityLine(peer) : "Direct peer message",
    kind: "DIRECT MESSAGE"
  };
}

function canAccessThread(threadId, user = currentUser) {
  if (!user) return false;
  if (threadId.startsWith("channel:")) {
    return canEnterGroupRoom(parseChannelThread(threadId), chatProfile);
  }
  if (!threadId.startsWith("dm:")) return false;
  const participants = threadId.slice(3).split(":");
  return participants.includes(user.id) || user.role === "superAdmin";
}

function lockedRoomMessage(threadId) {
  return threadId.startsWith("dm:")
    ? "Direct messages are visible only to their participants."
    : "This Study Chat room is locked for your registered role, faculty and department.";
}

function dmThreadId(firstId, secondId) {
  return `dm:${[firstId, secondId].sort().join(":")}`;
}

function sendIsRestricted() {
  if (isRestricted(currentUser)) return `Your account is blocked: ${currentUser.blocked.reason}`;
  if (currentUser && currentUser.chatMute) return `Chat access is muted: ${currentUser.chatMute.reason}`;
  return "";
}

function setChatFeedback(message = "", kind = "error") {
  ui.chatFeedback.textContent = message;
  ui.chatFeedback.classList.toggle("success-message", kind === "success" && Boolean(message));
}

function flagReason(text) {
  const reasons = [];
  if (/\b(?:bruh|lmao|wtf|smh|idk|stfu|noob)\b/i.test(text)) reasons.push("informal slang");
  if (/\b(?:buy now|click here|free money|crypto giveaway|subscribe|cash giveaway|work from home income)\b/i.test(text)) {
    reasons.push("promotional or spam phrasing");
  }
  if (/https?:\/\/\S+/i.test(text)) reasons.push("external link");
  if (/(.)\1{8,}/u.test(text)) reasons.push("repeated-character spam");
  return reasons.length ? reasons.join(", ") : "";
}

function renderGroupChannels() {
  ui.groupBack.hidden = !selectedFaculty;
  ui.groupList.replaceChildren();
  if (!currentUser) return;
  visibleGroupRooms(selectedFaculty).forEach((room) => {
    const threadId = channelThreadId(room);
    const locked = !canAccessThread(threadId);
    const button = makeChatButton(room.title, "chat-thread-button", () => {
      selectThread(threadId);
      const activeButton = ui.groupList.querySelector('[aria-current="true"]');
      if (!locked) activeButton?.focus();
    });
    if (selectedThreadId === threadId) {
      button.classList.add("is-active");
      button.setAttribute("aria-current", "true");
    }
    if (locked) {
      const icon = document.createElement("span");
      icon.className = "chat-lock-icon";
      icon.setAttribute("aria-hidden", "true");
      button.prepend(icon);
      button.setAttribute("aria-label", `${room.title} (locked)`);
    }
    ui.groupList.append(button);
  });
}

function currentDepartmentChannel() {
  const channelInfo = parseChannelThread(selectedThreadId);
  if (channelInfo?.type !== "department" || !canAccessThread(selectedThreadId)) return null;
  // Existing rosters are stored under the academic names in the user's profile.
  const placement = normalizeChatProfile(currentUser);
  return {
    ...channelInfo,
    faculty: placement.faculty === channelInfo.faculty ? currentUser.faculty : channelInfo.faculty,
    department: placement.department === channelInfo.department ? currentUser.department : channelInfo.department
  };
}

function roleClaimAppearsInChannel(claim, channelInfo) {
  if (!channelInfo || !["pending", "approved"].includes(claim.status)) return false;
  const placement = normalizeChatProfile(claim);
  if (claim.claimedRole === "COURSE_REP") {
    return channelInfo.type === "department" &&
      placement.faculty === channelInfo.faculty &&
      placement.department === channelInfo.department;
  }
  return ["faculty", "department"].includes(channelInfo.type) && placement.faculty === channelInfo.faculty;
}

function roleClaimThread(claim) {
  const { faculty, department } = normalizeChatProfile(claim);
  if (!faculty || (claim.claimedRole === "COURSE_REP" && !department)) return "";
  return channelThreadId({ faculty, department: claim.claimedRole === "COURSE_REP" ? department : null });
}

function claimTimeRemaining(claim) {
  const remaining = Math.max(0, Date.parse(claim.expiresAt) - Date.now());
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  return `${hours}h ${minutes}m remaining`;
}

function makeChatButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function canVoteOnClaim(claim) {
  if (!currentUser || currentUser.role === "superAdmin" || currentUser.id === claim.claimantUserId) return false;
  return claim.claimedRole === "COURSE_REP"
    ? currentUser.faculty === claim.faculty &&
      currentUser.department === claim.department &&
      currentUser.level === claim.level
    : currentUser.faculty === claim.faculty;
}

function renderRoleClaimPolls() {
  ui.rolePolls.replaceChildren();
  if (!currentUser) return;
  const channelInfo = parseChannelThread(selectedThreadId);
  const claims = getRoleClaims().filter((claim) => roleClaimAppearsInChannel(claim, channelInfo));
  claims.forEach((claim) => {
    const card = document.createElement("article");
    card.className = "role-claim-card";
    const title = document.createElement("h3");
    title.textContent = `${usernameTag(claim.claimantUsername)} · ${claim.claimedRole === "COURSE_REP" ? "Course Rep claim" : "Faculty Head claim"}`;
    const scope = document.createElement("p");
    scope.textContent = claim.claimedRole === "COURSE_REP"
      ? `${claim.department} · ${claim.level}`
      : claim.faculty;
    const progress = document.createElement("p");
    progress.className = "role-claim-progress";
    progress.textContent = `${claim.yesVoterIds.length} / 30 confirmations · ${claim.status === "pending" ? claimTimeRemaining(claim) : claim.status}`;
    card.append(title, scope, progress);
    if (claim.noVoterIds.length) {
      const dispute = document.createElement("p");
      dispute.className = "role-claim-disputed";
      dispute.textContent = `${claim.noVoterIds.length} rejection vote${claim.noVoterIds.length === 1 ? "" : "s"} · awaiting Supreme Owner review`;
      card.append(dispute);
    }
    if (claim.status === "pending" && canVoteOnClaim(claim)) {
      const voted = claim.yesVoterIds.includes(currentUser.id) || claim.noVoterIds.includes(currentUser.id);
      if (voted) {
        const voteState = document.createElement("p");
        voteState.textContent = "Your vote has been recorded.";
        card.append(voteState);
      } else {
        const actions = document.createElement("div");
        actions.className = "role-claim-actions";
        actions.append(
          makeChatButton("✓ Confirm", "primary-button compact-button", async () => {
            try {
              setChatFeedback(await voteRoleClaim(claim.id, "yes"), "success");
              refreshChat();
            } catch (error) {
              setChatFeedback(error.message || "Your confirmation could not be recorded.");
            }
          }),
          makeChatButton("✕ Reject", "secondary-button compact-button", async () => {
            try {
              setChatFeedback(await voteRoleClaim(claim.id, "no"), "success");
              refreshChat();
            } catch (error) {
              setChatFeedback(error.message || "Your rejection could not be recorded.");
            }
          })
        );
        card.append(actions);
      }
    }
    if (currentUser.id !== claim.claimantUserId && ["pending", "approved"].includes(claim.status)) {
      const report = makeChatButton("Report Mix-Up / False Claim to Supreme Owner", "text-button", async () => {
        try {
          setChatFeedback(await reportRoleClaim(claim.id), "success");
          refreshChat();
        } catch (error) {
          setChatFeedback(error.message || "The report could not be submitted.");
        }
      });
      card.append(report);
    }
    ui.rolePolls.append(card);
  });
}

async function openNotificationPoll(notification) {
  try {
    await markNotificationRead(notification.id);
    const claim = getRoleClaims().find((item) => item.id === notification.claimId);
    if (claim) selectThread(roleClaimThread(claim));
    else refreshChat();
  } catch (error) {
    setChatFeedback(error.message || "The notification could not be opened.");
  }
}

async function handleRosterConsent(notification, decision) {
  try {
    setChatFeedback(await respondToRosterConsent(notification.rosterId, decision), "success");
    refreshChat();
  } catch (error) {
    setChatFeedback(error.message || "The class directory response could not be saved.");
  }
}

function renderNotifications() {
  ui.notifications.replaceChildren();
  if (!currentUser) {
    ui.notifications.hidden = true;
    return;
  }
  const notifications = getNotifications()
    .filter((item) => item.status === "unread")
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  ui.notifications.hidden = notifications.length === 0;
  notifications.forEach((notification) => {
    const card = document.createElement("article");
    card.className = "chat-notification";
    const text = document.createElement("p");
    text.textContent = notification.message;
    card.append(text);
    const actions = document.createElement("div");
    actions.className = "chat-notification-actions";
    if (notification.type === "ROSTER_CONSENT") {
      actions.append(
        makeChatButton("✓ Accept", "primary-button compact-button", () => handleRosterConsent(notification, "accept")),
        makeChatButton("✕ Decline", "secondary-button compact-button", () => handleRosterConsent(notification, "decline"))
      );
    } else if (notification.type === "ROLE_CLAIM") {
      actions.append(makeChatButton("Open verification poll", "secondary-button compact-button", () => openNotificationPoll(notification)));
    } else {
      actions.append(makeChatButton("Mark Read", "secondary-button compact-button", async () => {
        try {
          await markNotificationRead(notification.id);
          refreshChat();
        } catch (error) {
          setChatFeedback(error.message || "The notification could not be updated.");
        }
      }));
    }
    card.append(actions);
    ui.notifications.append(card);
  });
}

function canUploadRoster(channelInfo, level) {
  if (!currentUser || !channelInfo || channelInfo.type !== "department") return false;
  return currentUser.role === "superAdmin" ||
    hasVerifiedLeadership(currentUser, "COURSE_REP", channelInfo.faculty, channelInfo.department, level);
}

function visiblePhoneNumber(peer) {
  const phone = normalizeNigerianPhoneNumber(peer.phoneNumber);
  if (!phone) return "";
  const linked = normalizeKindredFriends(currentUser?.kindredFriends, currentUser?.username)
    .includes(usernameTag(peer.username));
  return peer.sharePhonePublicly === true || (linked && peer.sharePhoneWithKindred !== false)
    ? phone
    : "";
}

function appendPhoneContactActions(container, peer) {
  const phone = visiblePhoneNumber(peer);
  if (!phone) return;
  const contact = document.createElement("div");
  contact.className = "peer-contact-actions";
  const number = document.createElement("span");
  number.className = "peer-phone-number";
  number.textContent = phone;
  const call = document.createElement("a");
  call.className = "secondary-button compact-button";
  call.href = `tel:${phone}`;
  call.textContent = "Call";
  const whatsapp = document.createElement("a");
  whatsapp.className = "secondary-button compact-button";
  whatsapp.href = `https://wa.me/${phone.slice(1)}`;
  whatsapp.target = "_blank";
  whatsapp.rel = "noopener noreferrer";
  whatsapp.textContent = "WhatsApp";
  contact.append(number, call, whatsapp);
  container.append(contact);
}

function renderClassDirectory(channelInfo) {
  ui.directory.replaceChildren();
  if (!channelInfo || !currentUser) return;
  const rosters = getClassRosters().filter((entry) => entry.status === "accepted");
  const visible = rosters.filter((entry) => {
    if (directoryFilter === "faculty") return entry.faculty === channelInfo.faculty;
    if (entry.faculty !== channelInfo.faculty || entry.department !== channelInfo.department) return false;
    if (directoryFilter === "level") {
      const selectedLevel = currentUser.role === "superAdmin" ? ui.rosterLevel.value : currentUser.level;
      return entry.level === selectedLevel;
    }
    return true;
  });
  const users = allUsers();
  const classmates = visible
    .map((entry) => ({ entry, user: users.find((user) => user.id === entry.matchedUserId) }))
    .filter(({ entry, user }) => user &&
      user.faculty === entry.faculty &&
      user.department === entry.department &&
      user.level === entry.level &&
      user.id !== currentUser.id &&
      user.role !== "superAdmin" &&
      !isUnavailableInChat(user))
    .sort((left, right) => left.user.username.localeCompare(right.user.username));
  if (!classmates.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = directoryFilter === "level" && !currentUser.level
      ? "Choose a directory filter to browse accepted classmates."
      : "No accepted classmates are listed for this directory filter yet.";
    ui.directory.append(empty);
    return;
  }
  const linked = new Set(normalizeKindredFriends(currentUser.kindredFriends, currentUser.username));
  classmates.forEach(({ entry, user }) => {
    const card = document.createElement("article");
    card.className = "directory-student-card";
    const identity = document.createElement("strong");
    identity.textContent = `${usernameTag(user.username)} · ${redactEmailAddresses(user.fullName)}`;
    const academic = document.createElement("small");
    academic.textContent = `${entry.department} · ${entry.level}`;
    const actions = document.createElement("div");
    actions.className = "username-search-actions";
    actions.append(makeChatButton("Direct Message", "secondary-button compact-button", () => openDirectMessage(user)));
    const alreadyLinked = linked.has(usernameTag(user.username));
    actions.append(makeChatButton(alreadyLinked ? "Unlink Kindred Friend" : "Add to Kindred Friends", "secondary-button compact-button", async () => {
      try {
        await updateKindredFriends(user.username, !alreadyLinked);
        refreshChat();
      } catch (error) {
        setChatFeedback(error.message || "Kindred Friend status could not be updated.");
      }
    }));
    card.append(identity, academic, actions);
    appendPhoneContactActions(card, user);
    ui.directory.append(card);
  });
}

function renderDepartmentTools() {
  const channelInfo = currentDepartmentChannel();
  if (!channelInfo || !currentUser) rosterToolThreadId = null;
  else if (rosterToolThreadId !== selectedThreadId) {
    rosterToolThreadId = selectedThreadId;
    ui.rosterUploadMessage.textContent = "";
  }
  ui.departmentTools.hidden = !channelInfo || !currentUser;
  ui.directoryPanel.hidden = false;
  ui.rosterForm.hidden = true;
  ui.rosterUploadTab.hidden = true;
  ui.directoryTab.setAttribute("aria-selected", "true");
  ui.rosterUploadTab.setAttribute("aria-selected", "false");
  if (!channelInfo || !currentUser) return;

  const leadership = currentUser.verifiedLeadership;
  const repLevel = leadership?.claimedRole === "COURSE_REP" &&
    leadership.faculty === channelInfo.faculty &&
    leadership.department === channelInfo.department
    ? leadership.level
    : "";
  const selectedLevel = currentUser.role === "superAdmin" ? ui.rosterLevel.value : repLevel;
  const uploadAllowed = canUploadRoster(channelInfo, selectedLevel);
  ui.rosterUploadTab.hidden = !uploadAllowed;
  const levelsForRoster = levels;
  ui.rosterLevel.replaceChildren(new Option("Select Level", ""), ...levelsForRoster.map((level) => new Option(level, level)));
  ui.rosterLevel.value = selectedLevel || (currentUser.role === "superAdmin" ? "100 Level" : "");
  ui.rosterLevel.disabled = currentUser.role !== "superAdmin";
  ui.rosterScopeHint.textContent = currentUser.role === "superAdmin"
    ? `${channelInfo.department} · ${channelInfo.faculty}`
    : `Verified scope: ${channelInfo.department} · ${repLevel}`;
  if (directoryFilter === "level") {
    document.querySelectorAll("[data-directory-filter]").forEach((button) => {
      button.textContent = button.dataset.directoryFilter === "level" && currentUser.role === "superAdmin"
        ? "Selected Level"
        : button.dataset.directoryFilter === "level"
          ? `My Level (${currentUser.level})`
          : button.dataset.directoryFilter === "department"
            ? "All Department Levels"
            : "All Accepted Students in Faculty";
    });
  }
  document.querySelectorAll("[data-directory-filter]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.directoryFilter === directoryFilter);
  });
  renderClassDirectory(channelInfo);
}

function submitClassRoster(event) {
  event.preventDefault();
  const channelInfo = currentDepartmentChannel();
  if (!channelInfo) return;
  ui.rosterUploadMessage.textContent = "";
  uploadClassList({
    faculty: channelInfo.faculty,
    department: channelInfo.department,
    level: ui.rosterLevel.value,
    names: ui.rosterNames.value
  }).then((message) => {
    ui.rosterUploadMessage.textContent = message;
    ui.rosterNames.value = "";
    refreshChat();
  }).catch((error) => {
    ui.rosterUploadMessage.textContent = error.message || "The class list could not be uploaded.";
  });
}

function readStateForCurrentUser() {
  const state = readChatReadState();
  return state[currentUser.id] || {};
}

function unreadCount(threadId, messages, readState) {
  const lastReadAt = Number(readState[threadId] || 0);
  return messages.filter((message) => (
    message.threadId === threadId &&
    message.senderId !== currentUser.id &&
    Date.parse(message.createdAt) > lastReadAt
  )).length;
}

function appendUnreadIndicator(container, count) {
  if (!count) return;
  const badge = document.createElement("span");
  badge.className = "chat-unread-badge";
  badge.textContent = count > 99 ? "99+" : String(count);
  badge.setAttribute("aria-label", `${count} unread message${count === 1 ? "" : "s"}`);
  container.append(badge);
}

function openDirectMessage(peer) {
  if (!peer || !currentUser || peer.role === "superAdmin" || isUnavailableInChat(peer)) {
    setChatFeedback("Choose an available classmate to start a direct message.");
    return;
  }
  selectThread(dmThreadId(currentUser.id, peer.id));
}

function renderSearchResults() {
  ui.usernameSearchResults.replaceChildren();
  ui.usernameSearchFeedback.textContent = "";
  const query = ui.usernameSearch.value.trim().replace(/^@/, "").toLowerCase();
  if (!query) return;
  if (!/^[a-z0-9_]{1,20}$/.test(query)) {
    ui.usernameSearchFeedback.textContent = "Search with a username only; email addresses are not supported.";
    return;
  }
  if (query.length < 2) {
    ui.usernameSearchFeedback.textContent = "Enter at least two username characters.";
    return;
  }
  lastUsernameSearchAt = Date.now();
  const matches = allUsers()
    .filter((user) => (
      user.id !== currentUser?.id &&
      user.role !== "superAdmin" &&
      !isUnavailableInChat(user) &&
      user.username.includes(query)
    ))
    .sort((left, right) => left.username.localeCompare(right.username))
    .slice(0, 20);
  if (!matches.length) {
    ui.usernameSearchFeedback.textContent = "No available classmates match that username.";
    return;
  }
  const linked = new Set(normalizeKindredFriends(currentUser?.kindredFriends, currentUser?.username));
  matches.forEach((user) => {
    const result = document.createElement("article");
    result.className = "username-search-result";
    const identity = document.createElement("strong");
    identity.textContent = identityLine(user);
    const academic = document.createElement("small");
    academic.textContent = academicLine(user);
    const actions = document.createElement("div");
    actions.className = "username-search-actions";
    const message = document.createElement("button");
    message.type = "button";
    message.textContent = "Direct Message";
    message.addEventListener("click", () => openDirectMessage(user));
    const link = document.createElement("button");
    link.type = "button";
    const isLinked = linked.has(usernameTag(user.username));
    link.textContent = isLinked ? "Unlink Kindred Friend" : "Link as Kindred Friend";
    link.addEventListener("click", async () => {
      try {
        await updateKindredFriends(user.username, !isLinked);
        renderSearchResults();
        ui.usernameSearchFeedback.textContent = isLinked ? "Kindred Friend unlinked." : "Kindred Friend linked.";
      } catch (error) {
        ui.usernameSearchFeedback.textContent = error.message || "Could not update Kindred Friends.";
      }
    });
    actions.append(message, link);
    result.append(identity, academic, actions);
    appendPhoneContactActions(result, user);
    ui.usernameSearchResults.append(result);
  });
}

function scheduleUsernameSearch() {
  if (usernameSearchTimer) clearTimeout(usernameSearchTimer);
  const wait = Math.max(100, USERNAME_SEARCH_COOLDOWN_MS - (Date.now() - lastUsernameSearchAt));
  usernameSearchTimer = setTimeout(() => {
    usernameSearchTimer = null;
    renderSearchResults();
  }, wait);
}

function renderKindredFriends(messages, readState) {
  ui.kindredFriendsList.replaceChildren();
  if (!currentUser) return;
  const linked = normalizeKindredFriends(currentUser.kindredFriends, currentUser.username);
  const peers = linked
    .map((tag) => allUsers().find((user) => usernameTag(user.username) === tag))
    .filter((user) => user && user.role !== "superAdmin" && !isUnavailableInChat(user))
    .sort((left, right) => left.username.localeCompare(right.username));
  if (!peers.length) {
    const empty = document.createElement("p");
    empty.className = "chat-sidebar-empty";
    empty.textContent = "Search for a classmate and link them here.";
    ui.kindredFriendsList.append(empty);
    return;
  }
  peers.forEach((peer) => {
    const threadId = dmThreadId(currentUser.id, peer.id);
    const card = document.createElement("article");
    card.className = "kindred-friend-card";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "kindred-friend-button";
    button.classList.toggle("is-active", selectedThreadId === threadId);
    const identity = document.createElement("strong");
    identity.textContent = identityLine(peer);
    const details = document.createElement("small");
    details.textContent = academicLine(peer);
    button.append(identity, details);
    appendUnreadIndicator(button, unreadCount(threadId, messages, readState));
    button.addEventListener("click", () => selectThread(threadId));
    card.append(button);
    appendPhoneContactActions(card, peer);
    ui.kindredFriendsList.append(card);
  });
}

function renderDirectThreads() {
  ui.dmThreads.replaceChildren();
  if (!currentUser) return;
  const messages = readMessages();
  const readState = readStateForCurrentUser();
  const threadIds = new Set(
    messages
      .filter((message) => message.threadId.startsWith("dm:") && message.threadId.split(":").includes(currentUser.id))
      .map((message) => message.threadId)
  );
  Array.from(threadIds).forEach((threadId) => {
    const peerId = threadId.slice(3).split(":").find((id) => id !== currentUser.id);
    const peer = userById(peerId);
    if (!peer || peer.role === "superAdmin" || isUnavailableInChat(peer)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "direct-thread-button";
    button.classList.toggle("is-active", selectedThreadId === threadId);
    const identity = document.createElement("span");
    identity.textContent = identityLine(peer);
    button.append(identity);
    appendUnreadIndicator(button, unreadCount(threadId, messages, readState));
    button.addEventListener("click", () => selectThread(threadId));
    ui.dmThreads.append(button);
  });
}

function markThreadRead(threadId, messages) {
  if (!currentUser || document.visibilityState === "hidden" ||
    !threadId.startsWith("dm:") ||
    !threadId.slice(3).split(":").includes(currentUser.id)) return;
  const state = readChatReadState();
  const userState = state[currentUser.id] || {};
  if (unreadCount(threadId, messages, userState) === 0) return;
  state[currentUser.id] = { ...userState, [threadId]: Date.now() };
  writeChatReadState(state);
}

function selectThread(threadId) {
  if (!canAccessThread(threadId)) {
    if (threadId.startsWith("dm:")) setChatFeedback(lockedRoomMessage(threadId));
    else ui.roomFeedback.textContent = lockedRoomMessage(threadId);
    return;
  }
  ui.roomFeedback.textContent = "";
  const changedThread = selectedThreadId !== threadId;
  selectedThreadId = threadId;
  const room = parseChannelThread(threadId);
  if (room) selectedFaculty = room.faculty ?? null;
  if (changedThread) {
    ui.messageInput.value = "";
    ui.courseRepBell.setAttribute("aria-pressed", "false");
    ui.facultyHeadBell.setAttribute("aria-pressed", "false");
    connectSelectedRoom();
  }
  setChatFeedback();
  refreshChat();
}

function appendActionButton(container, label, callback, danger = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (danger) button.classList.add("danger-action");
  button.addEventListener("click", callback);
  container.append(button);
  return button;
}

function userMatchesScope(user, moderator) {
  if (!user || !moderator || !moderator.faculty) return false;
  if (user.faculty !== moderator.faculty) return false;
  return moderator.scopeType === "faculty" || user.department === moderator.department;
}

function canModerateMessage(message) {
  if (isSuperAdmin()) return true;
  if (!currentUser || !currentUser.moderator || !message.flagged) return false;
  if (!currentUser.moderator.permissions?.deleteNonAcademic) return false;
  return userMatchesScope(userById(message.senderId), currentUser.moderator);
}

function canDeleteMessage(message) {
  return Boolean(currentUser && (
    isSuperAdmin() ||
    message.senderId === currentUser.id ||
    canModerateMessage(message)
  ));
}

function canMuteUser(target) {
  if (!currentUser || !target || target.id === currentUser.id || target.role === "superAdmin" ||
    isRestricted(target) || target.chatMute) return false;
  if (isSuperAdmin()) return true;
  return Boolean(
    currentUser.moderator?.permissions?.blockChatUsers &&
    userMatchesScope(target, currentUser.moderator)
  );
}

function messageNode(message) {
  const sender = userById(message.senderId);
  const item = document.createElement("li");
  item.className = "chat-message";
  item.classList.toggle("is-own", message.senderId === currentUser?.id);
  item.classList.toggle("is-flagged", Boolean(message.flagged));

  const header = document.createElement("div");
  header.className = "chat-message-header";
  const name = document.createElement("strong");
  name.textContent = identityLine(sender);
  const academic = document.createElement("small");
  academic.textContent = academicLine(sender);
  const time = document.createElement("time");
  time.dateTime = message.createdAt;
  time.textContent = new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  header.append(name, academic, time);
  if (message.flagged) {
    const flag = document.createElement("span");
    flag.className = "chat-flag-badge";
    flag.title = `Flagged for moderator review: ${message.flagReason}`;
    flag.textContent = "Review flag";
    header.append(flag);
  }
  if (message.editedAt) {
    const edited = document.createElement("span");
    edited.className = "chat-edited-label";
    edited.textContent = "(edited)";
    header.append(edited);
  }
  if (message.alertType) {
    const urgent = document.createElement("span");
    urgent.className = `chat-flag-badge ${message.alertType === "FACULTY_HEAD" ? "is-gold" : "is-urgent"}`;
    urgent.textContent = message.alertType === "FACULTY_HEAD" ? "Faculty alert" : "Department alert";
    header.append(urgent);
  }

  const body = document.createElement("p");
  body.className = "chat-message-body";
  body.textContent = redactEmailAddresses(message.content);
  item.append(header, body);

  const canDelete = canDeleteMessage(message);
  const target = sender;
  const canMute = Boolean(target && canMuteUser(target) && !isSuperAdmin());
  const canBlock = Boolean(target && isSuperAdmin() && target.role !== "superAdmin" && !isRestricted(target));
  const actions = document.createElement("div");
  actions.className = "chat-message-actions";
  if (message.senderId === currentUser?.id && !message.alertType) {
    appendActionButton(actions, "Edit", () => beginEditMessage(message, item));
  }
  if (canDelete) appendActionButton(actions, "Delete", () => deleteMessage(message.id), true);
  appendActionButton(actions, "Pin", () => openPinDialog(message.id));
  if (canMute) appendActionButton(actions, "Mute in my scope", () => openRestrictionDialog("mute", target.id), true);
  if (canBlock) appendActionButton(actions, "Block account", () => openRestrictionDialog("block", target.id), true);
  item.append(actions);
  item.addEventListener("contextmenu", (event) => {
    if (event.target.closest("button, textarea")) return;
    event.preventDefault();
    openPinDialog(message.id);
  });
  item.addEventListener("touchstart", () => {
    clearTimeout(longPressTimer);
    longPressTimer = window.setTimeout(() => openPinDialog(message.id), 650);
  }, { passive: true });
  ["touchend", "touchcancel", "touchmove"].forEach((eventName) => {
    item.addEventListener(eventName, () => clearTimeout(longPressTimer), { passive: true });
  });
  return item;
}

function renderMessages() {
  ui.messages.replaceChildren();
  if (!currentUser) return;
  if (!canAccessThread(selectedThreadId)) {
    const empty = document.createElement("li");
    empty.className = "chat-empty";
    empty.textContent = lockedRoomMessage(selectedThreadId);
    ui.messages.append(empty);
    return;
  }
  let messages;
  try {
    const allMessages = readMessages();
    markThreadRead(selectedThreadId, allMessages);
    messages = allMessages.filter((message) => message.threadId === selectedThreadId);
  } catch (error) {
    setChatFeedback(error.message);
    return;
  }
  messages.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  if (!messages.length) {
    const empty = document.createElement("li");
    empty.className = "chat-empty";
    empty.textContent = "No messages yet. Start with a course question or a helpful note reference.";
    ui.messages.append(empty);
    return;
  }
  messages.forEach((message) => ui.messages.append(messageNode(message)));
  ui.messages.scrollTop = ui.messages.scrollHeight;
}

async function sendMessage(event) {
  event.preventDefault();
  setChatFeedback();
  const now = Date.now();
  if (now - lastMessageSentAt < MESSAGE_COOLDOWN_MS) {
    const wait = Math.ceil((MESSAGE_COOLDOWN_MS - (now - lastMessageSentAt)) / 1000);
    setChatFeedback(`Please wait ${wait} second${wait === 1 ? "" : "s"} before sending another message.`);
    return;
  }
  const restriction = sendIsRestricted();
  if (restriction) {
    setChatFeedback(restriction);
    return;
  }
  const alertType = ui.courseRepBell.getAttribute("aria-pressed") === "true"
    ? "COURSE_REP"
    : ui.facultyHeadBell.getAttribute("aria-pressed") === "true" ? "FACULTY_HEAD" : "";
  const rawContent = ui.messageInput.value.trim();
  const content = alertType
    ? `${alertType === "COURSE_REP" ? "@everyone " : "@faculty "}${rawContent}`
    : rawContent;
  if (content.length < 2) {
    setChatFeedback("Write at least two characters before sending.");
    return;
  }
  if (content.length > 1200) {
    setChatFeedback("Messages must be 1,200 characters or fewer.");
    return;
  }
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(content)) {
    setChatFeedback("Do not share email addresses in chat. Use Acadex @usernames instead.");
    return;
  }
  if (!canAccessThread(selectedThreadId)) {
    setChatFeedback("You do not have access to this academic group.");
    return;
  }
  const meta = activeThreadMeta();
  if (meta.type === "direct") {
    const ids = selectedThreadId.slice(3).split(":");
    if (!ids.includes(currentUser.id)) {
      setChatFeedback("Only direct-message participants can send in this thread.");
      return;
    }
    const recipient = allUsers().find((user) => user.id !== currentUser.id && ids.includes(user.id));
    if (!recipient || isUnavailableInChat(recipient)) {
      setChatFeedback("This classmate is unavailable for direct messages.");
      return;
    }
  }
  const alertThreadIds = alertType ? eligibleBellTargets(alertType) : [];
  if (alertType && !alertThreadIds.length) {
    setChatFeedback("Your verified leadership role does not have alert access in this chat.");
    return;
  }
  const flagged = flagReason(content);
  try {
    const now = Date.now();
    const alertId = alertType ? makeId() : null;
    const messageThreads = alertType ? alertThreadIds : [selectedThreadId];
    const newMessages = messageThreads.map((threadId) => ({
      id: makeId(),
      threadId,
      senderId: currentUser.id,
      recipientId: null,
      content,
      createdAt: new Date(now).toISOString(),
      flagged: Boolean(flagged),
      flagReason: flagged,
      ...(alertType ? { alertType, alertId } : {})
    }));
    const senderId = currentUser.id;
    const originalThread = selectedThreadId;
    const cloudSynced = cloudChatReady;
    lastMessageSentAt = now;
    if (cloudSynced) {
      await saveCloudMessages(newMessages);
    } else {
      writeLocalMessages([...readLocalMessages(), ...newMessages]);
    }
    if (currentUser?.id !== senderId || selectedThreadId !== originalThread) return;
    if (alertType && !cloudSynced) {
      const duration = alertType === "FACULTY_HEAD" ? 180000 : 60000;
      const alerts = readChatAlerts();
      alerts.push({
        id: alertId,
        type: alertType,
        senderId: currentUser.id,
        content,
        threadIds: alertThreadIds,
        dismissedBy: [],
        createdAt: now,
        expiresAt: now + duration
      });
      writeChatAlerts(alerts);
    }
    ui.messageInput.value = "";
    ui.courseRepBell.setAttribute("aria-pressed", "false");
    ui.facultyHeadBell.setAttribute("aria-pressed", "false");
    const localOnlyNotice = cloudSynced ? "" : " (saved locally)";
    setChatFeedback(flagged
      ? `Message sent and flagged for moderator review: ${flagged}.${localOnlyNotice}`
      : `Message sent.${localOnlyNotice}`,
    flagged ? "error" : "success");
    refreshChat();
  } catch (error) {
    setChatFeedback(error.message || "Could not send this message.");
    refreshChat();
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `msg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function deleteMessage(messageId) {
  try {
    const messages = readMessages();
    const message = messages.find((item) => item.id === messageId);
    if (!message || !canAccessThread(message.threadId) || !canDeleteMessage(message)) {
      setChatFeedback("You can delete only your own messages or messages within your moderation authority.");
      return;
    }
    if (remoteMessages.has(messageId)) {
      const scope = chatRoomScope(message.threadId);
      const { data, error } = await filterChatRoom(supabaseClient.from(SUPABASE_TABLES.chatMessages).delete(), scope)
        .eq("id", messageId).select("id");
      if (error) throw error;
      if (!data.length) throw new Error("Supabase did not authorize the delete.");
      remoteMessages.delete(messageId);
    } else {
      writeLocalMessages(readLocalMessages().filter((item) => item.id !== messageId));
    }
    const pins = readChatPins();
    const remainingPins = pins.filter((item) => item.messageId !== messageId);
    if (remainingPins.length !== pins.length) writeChatPins(remainingPins);
    setChatFeedback("Message deleted.", "success");
    refreshChat();
  } catch (error) {
    setChatFeedback(error.message || "Could not delete the message.");
  }
}

function beginEditMessage(message, item) {
  if (!currentUser || message.senderId !== currentUser.id) return;
  const body = item.querySelector(".chat-message-body");
  if (!body) return;
  const form = document.createElement("form");
  form.className = "chat-edit-form";
  const editor = document.createElement("textarea");
  editor.maxLength = 1200;
  editor.rows = 3;
  editor.value = redactEmailAddresses(message.content);
  const actions = document.createElement("div");
  actions.className = "chat-message-actions";
  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "Save edit";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", refreshChat);
  actions.append(save, cancel);
  form.append(editor, actions);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const content = editor.value.trim();
    if (content.length < 2 || content.length > 1200) {
      setChatFeedback("Edited messages must contain 2–1,200 characters.");
      return;
    }
    if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(content)) {
      setChatFeedback("Do not share email addresses in chat. Use Acadex @usernames instead.");
      return;
    }
    try {
      const messages = readMessages();
      const index = messages.findIndex((entry) => entry.id === message.id && entry.senderId === currentUser.id);
      if (index < 0 || !canAccessThread(message.threadId)) {
        setChatFeedback("This message is no longer available to edit.");
        refreshChat();
        return;
      }
      const flagged = flagReason(content);
      const editedAt = new Date().toISOString();
      const edited = { ...messages[index], content, editedAt, flagged: Boolean(flagged), flagReason: flagged };
      if (remoteMessages.has(edited.id)) {
        const scope = chatRoomScope(edited.threadId);
        const { data, error } = await filterChatRoom(
          supabaseClient.from(SUPABASE_TABLES.chatMessages).update({
            content,
            edited_at: editedAt,
            flagged: Boolean(flagged),
            flag_reason: flagged || null
          }), scope
        ).eq("id", edited.id).select("*");
        if (error) throw error;
        if (!data.length) throw new Error("Supabase did not authorize the edit.");
        storeRemoteRow(data[0], edited.threadId);
      } else {
        writeLocalMessages(readLocalMessages().map((entry) => entry.id === edited.id ? edited : entry));
      }
      setChatFeedback("Message updated.", "success");
      refreshChat();
    } catch (error) {
      setChatFeedback(error.message || "Could not edit this message.");
    }
  });
  body.replaceWith(form);
  editor.focus();
}

function openPinDialog(messageId) {
  if (!currentUser) return;
  try {
    const message = readMessages().find((item) => item.id === messageId);
    if (!message || !canAccessThread(message.threadId)) {
      setChatFeedback("This message is not available in your chat scope.");
      return;
    }
    pinTargetMessageId = messageId;
    ui.pinFeedback.textContent = "";
    if (!ui.pinDialog.open) ui.pinDialog.showModal();
  } catch (error) {
    setChatFeedback(error.message || "Could not open pin controls.");
  }
}

async function pinMessage(event) {
  event.preventDefault();
  if (!currentUser || !pinTargetMessageId) return;
  try {
    const message = readMessages().find((item) => item.id === pinTargetMessageId);
    const duration = Number(ui.pinDuration.value);
    if (!message || !canAccessThread(message.threadId) || ![86400000, 604800000, 2592000000].includes(duration)) {
      ui.pinFeedback.textContent = "Choose a valid pin duration for a message in your chat scope.";
      return;
    }
    const now = Date.now();
    if (remoteMessages.has(message.id)) {
      const scope = chatRoomScope(message.threadId);
      const { error } = await supabaseClient.rpc("set_acadex_chat_pin", {
        p_message_id: message.id,
        p_pinned_until: new Date(now + duration).toISOString(),
        p_room_type: scope.room_type,
        p_room_id: scope.room_id,
        p_faculty_parent: scope.faculty_parent
      });
      if (error) throw error;
      void loadCloudMessages();
    } else {
      const pins = readChatPins().filter((item) => item.expiresAt > now && item.threadId !== message.threadId);
      pins.unshift({
        id: makeId(),
        threadId: message.threadId,
        messageId: message.id,
        pinnedBy: currentUser.id,
        pinnedAt: now,
        expiresAt: now + duration
      });
      writeChatPins(pins);
    }
    ui.pinDialog.close();
    pinTargetMessageId = null;
    setChatFeedback("Message pinned for the selected duration.", "success");
    refreshChat();
  } catch (error) {
    ui.pinFeedback.textContent = error.message || "Could not pin this message.";
  }
}

function renderPinnedMessage() {
  ui.pinnedBanner.replaceChildren();
  ui.pinnedBanner.hidden = true;
  if (!canAccessThread(selectedThreadId)) return;
  const now = Date.now();
  const pins = readChatPins();
  const messages = readMessages();
  const activePins = pins.filter((pin) =>
    pin.expiresAt > now && messages.some((message) => message.id === pin.messageId)
  );
  if (activePins.length !== pins.length) writeChatPins(activePins);
  const pin = activePins.find((item) => item.threadId === selectedThreadId);
  const message = messages.find((item) => item.threadId === selectedThreadId && item.pinnedUntil > now)
    ?? messages.find((item) => item.id === pin?.messageId && item.threadId === selectedThreadId);
  if (!message) return;
  const label = document.createElement("strong");
  label.textContent = "Pinned";
  const content = document.createElement("p");
  content.textContent = `${usernameTag(userById(message.senderId)?.username)} · ${redactEmailAddresses(message.content)}`;
  const expiry = document.createElement("small");
  expiry.textContent = `Expires ${new Date(pin.expiresAt).toLocaleString()}`;
  ui.pinnedBanner.append(label, content, expiry);
  if (pin.pinnedBy === currentUser.id || isSuperAdmin() || canModerateMessage(message)) {
    const unpin = document.createElement("button");
    unpin.type = "button";
    unpin.className = "text-button";
    unpin.textContent = "Unpin";
    unpin.addEventListener("click", () => {
      try {
        writeChatPins(readChatPins().filter((item) => item.id !== pin.id));
        refreshChat();
      } catch (error) {
        setChatFeedback(error.message || "Could not unpin this message.");
      }
    });
    ui.pinnedBanner.append(unpin);
  }
  ui.pinnedBanner.hidden = false;
}

function stopAlertPulse(alertId) {
  const timer = alertPulseTimers.get(alertId);
  if (timer) clearTimeout(timer);
  alertPulseTimers.delete(alertId);
}

function playAlertChime() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    if (!alertAudioContext) alertAudioContext = new AudioContextClass();
    const oscillator = alertAudioContext.createOscillator();
    const gain = alertAudioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0.0001, alertAudioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.035, alertAudioContext.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, alertAudioContext.currentTime + 0.35);
    oscillator.connect(gain);
    gain.connect(alertAudioContext.destination);
    oscillator.start();
    oscillator.stop(alertAudioContext.currentTime + 0.36);
    if (alertAudioContext.state === "suspended") {
      alertAudioContext.resume().catch(() => setChatFeedback("Browser audio is unavailable; the alert banner and vibration remain active."));
    }
  } catch {
    setChatFeedback("Browser audio is unavailable; the alert banner and vibration remain active.");
  }
}

function pulseAlert(alert) {
  const duration = alert.type === "FACULTY_HEAD" ? 180000 : 60000;
  const pulseLimit = alert.type === "FACULTY_HEAD" ? 18 : 6;
  const elapsed = Math.max(0, Date.now() - alert.createdAt);
  const pulsesAlreadyDue = Math.floor(elapsed / 10000);
  if (!notificationGestureReady || elapsed >= duration || pulsesAlreadyDue >= pulseLimit || !currentUser || alert.dismissedBy.includes(currentUser.id)) return;
  const pattern = alert.type === "FACULTY_HEAD" ? [500, 200, 500] : [400, 200, 400];
  if (alert.type === "FACULTY_HEAD") playAlertChime();
  if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
  const nextDelay = 10000 - (elapsed % 10000);
  const timer = window.setTimeout(() => {
    alertPulseTimers.delete(alert.id);
    pulseAlert(alert);
  }, nextDelay);
  alertPulseTimers.set(alert.id, timer);
}

function dismissAlert(alertId) {
  if (!currentUser) return;
  try {
    const alerts = readChatAlerts();
    const alert = alerts.find((item) => item.id === alertId);
    if (alert) {
      alert.dismissedBy = deduplicateIds([...alert.dismissedBy, currentUser.id]);
      writeChatAlerts(alerts);
    } else {
      dismissedCloudAlerts.add(alertId);
    }
    stopAlertPulse(alertId);
    if (typeof navigator.vibrate === "function") navigator.vibrate(0);
    renderUrgentAlerts();
  } catch (error) {
    setChatFeedback(error.message || "Could not dismiss this alert.");
  }
}

function renderUrgentAlerts() {
  ui.urgentAlerts.replaceChildren();
  if (!canAccessThread(selectedThreadId)) return;
  const now = Date.now();
  const alerts = readChatAlerts();
  const active = alerts.filter((alert) => alert.expiresAt > now);
  if (active.length !== alerts.length) writeChatAlerts(active);
  const cloudAlerts = [...remoteMessages.values()]
    .filter((message) => message.threadId === selectedThreadId && message.alertType && message.alertId &&
      !dismissedCloudAlerts.has(message.alertId))
    .map((message) => ({
      id: message.alertId,
      type: message.alertType,
      senderId: message.senderId,
      content: message.content,
      threadIds: [message.threadId],
      dismissedBy: [],
      createdAt: Date.parse(message.createdAt),
      expiresAt: Date.parse(message.createdAt) + (message.alertType === "FACULTY_HEAD" ? 180000 : 60000)
    }))
    .filter((alert) => alert.expiresAt > now);
  [...active, ...cloudAlerts].filter((alert) => alert.threadIds.includes(selectedThreadId) && !alert.dismissedBy.includes(currentUser.id))
    .forEach((alert) => {
      const card = document.createElement("article");
      card.className = `urgent-alert-card ${alert.type === "FACULTY_HEAD" ? "is-faculty-alert" : "is-department-alert"}`;
      const heading = document.createElement("strong");
      heading.textContent = alert.type === "FACULTY_HEAD" ? "Faculty Head urgent alert" : "Course Rep urgent alert";
      const sender = document.createElement("span");
      sender.textContent = usernameTag(userById(alert.senderId)?.username);
      const content = document.createElement("p");
      content.textContent = redactEmailAddresses(alert.content);
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.className = "secondary-button";
      dismiss.textContent = "Dismiss Alert";
      dismiss.addEventListener("click", () => dismissAlert(alert.id));
      card.append(heading, sender, content, dismiss);
      ui.urgentAlerts.append(card);
    });
  const eligible = active.filter((alert) => !alert.dismissedBy.includes(currentUser.id) &&
    alert.threadIds.some((threadId) => canAccessThread(threadId)));
  const eligibleIds = new Set(eligible.map((alert) => alert.id));
  Array.from(alertPulseTimers.keys()).forEach((alertId) => {
    if (!eligibleIds.has(alertId)) stopAlertPulse(alertId);
  });
  eligible.forEach((alert) => {
    if (!alertPulseTimers.has(alert.id)) pulseAlert(alert);
  });
}

function eligibleBellTargets(type) {
  if (!currentUser || !selectedThreadId.startsWith("channel:")) return [];
  const thread = parseChannelThread(selectedThreadId);
  if (!thread || !canAccessThread(selectedThreadId)) return [];
  if (type === "COURSE_REP") {
    if (!hasVerifiedLeadership(currentUser, type, currentUser.faculty, currentUser.department, currentUser.level) ||
      thread.type !== "department" || thread.faculty !== chatProfile?.faculty || thread.department !== chatProfile.department) return [];
    return [selectedThreadId];
  }
  if (chatProfile?.role !== "faculty_head" || !thread.faculty) return [];
  return [
    channelThreadId({ faculty: thread.faculty }),
    ...SUMAS_STRUCTURE[thread.faculty].map((department) => channelThreadId({ faculty: thread.faculty, department }))
  ].filter((threadId) => canAccessThread(threadId));
}

function updateChatComposerControls() {
  const courseTargets = eligibleBellTargets("COURSE_REP");
  const facultyTargets = eligibleBellTargets("FACULTY_HEAD");
  ui.courseRepBell.hidden = courseTargets.length === 0;
  ui.facultyHeadBell.hidden = facultyTargets.length === 0;
  if (!courseTargets.length) ui.courseRepBell.setAttribute("aria-pressed", "false");
  if (!facultyTargets.length) ui.facultyHeadBell.setAttribute("aria-pressed", "false");
}

function openRestrictionDialog(action, userId) {
  const target = userById(userId);
  if (!target || target.role === "superAdmin") {
    setChatFeedback("The Portal Owner account cannot be restricted.");
    return;
  }
  if (action === "block" && !isSuperAdmin()) {
    setChatFeedback("Only the Portal Owner can block account sign-in.");
    return;
  }
  if (action === "mute" && !canMuteUser(target)) {
    setChatFeedback("The user is outside your moderator scope.");
    return;
  }
  pendingRestriction = { action, userId };
  ui.moderationTitle.textContent = action === "block" ? "Block account access" : "Mute chat access";
  ui.moderationTarget.textContent = `${identityLine(target)} · ${academicLine(target)}`;
  ui.moderationReason.value = "";
  ui.moderationMessage.textContent = "";
  ui.confirmModeration.textContent = action === "block" ? "Block account" : "Mute in my scope";
  ui.moderationDialog.showModal();
}

function openGroupBlockDialog() {
  if (!isSuperAdmin() || !selectedUserIds.size) return;
  pendingRestriction = { action: "block-group", userIds: Array.from(selectedUserIds) };
  ui.moderationTitle.textContent = `Block ${selectedUserIds.size} selected account${selectedUserIds.size === 1 ? "" : "s"}`;
  ui.moderationTarget.textContent = "This blocks sign-in for each selected account until the Owner unblocks them.";
  ui.moderationReason.value = "";
  ui.moderationMessage.textContent = "";
  ui.confirmModeration.textContent = "Block selected accounts";
  ui.moderationDialog.showModal();
}

async function submitRestriction(event) {
  event.preventDefault();
  ui.moderationMessage.textContent = "";
  if (!pendingRestriction) return;
  const reason = ui.moderationReason.value.trim();
  if (reason.length < 5) {
    ui.moderationMessage.textContent = "Add a clear reason of at least five characters.";
    return;
  }
  const now = new Date().toISOString();
  const action = pendingRestriction.action;
  try {
    if (action === "block-group") {
      if (!isSuperAdmin()) throw new Error("Only the Supreme Owner can block a group of accounts.");
      const userIds = pendingRestriction.userIds.filter((id) => {
        const user = userById(id);
        return user && user.role !== "superAdmin" && user.id !== currentUser.id;
      });
      if (!userIds.length) throw new Error("Select at least one unprotected account.");
      await updateUsers(userIds, {
        blocked: { reason, blockedAt: now, blockedBy: currentUser.id }
      });
      userIds.forEach((id) => selectedUserIds.delete(id));
      ui.moderationDialog.close();
      pendingRestriction = null;
      setChatFeedback(`${userIds.length} account${userIds.length === 1 ? "" : "s"} blocked.`, "success");
      renderAdmin();
      return;
    }
    const target = userById(pendingRestriction.userId);
    if (!target || target.role === "superAdmin" || target.id === currentUser.id) {
      ui.moderationMessage.textContent = "This account cannot be restricted.";
      return;
    }
    if (action === "block") {
      if (!isSuperAdmin()) throw new Error("Only the Portal Owner can block account sign-in.");
      await updateUser(target.id, {
        blocked: { reason, blockedAt: now, blockedBy: currentUser.id }
      });
    } else {
      if (!canMuteUser(target)) throw new Error("The user is outside your moderator scope.");
      const scope = currentUser.moderator;
      const result = await updateUser(target.id, {
        chatMute: {
          reason,
          mutedAt: now,
          mutedBy: currentUser.id,
          faculty: scope.faculty,
          department: scope.scopeType === "department" ? scope.department : null,
          scopeType: scope.scopeType
        }
      });
      if (result && result.status === "pending-approval") {
        ui.moderationDialog.close();
        pendingRestriction = null;
        setChatFeedback(result.message, "error");
        return;
      }
    }
    ui.moderationDialog.close();
    pendingRestriction = null;
    setChatFeedback(action === "mute" ? "Chat access muted." : "Account access blocked.", "success");
    renderAdmin();
    renderMessages();
  } catch (error) {
    ui.moderationMessage.textContent = error.message || "Could not apply this moderation action.";
  }
}

function canAdminister() {
  return isSuperAdmin();
}

function renderFlaggedMessages(messages) {
  ui.flaggedList.replaceChildren();
  const flagged = messages.filter((message) => message.flagged);
  ui.adminFlaggedCount.textContent = String(flagged.length);
  ui.chatNavCount.textContent = String(flagged.length);
  ui.chatNavCount.hidden = flagged.length === 0;
  if (!flagged.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const title = document.createElement("strong");
    title.textContent = "No flagged messages.";
    const text = document.createElement("p");
    text.textContent = "The academic filter will list detected spam, slang, and external links here for review.";
    empty.append(title, text);
    ui.flaggedList.append(empty);
    return;
  }
  flagged.slice().reverse().forEach((message) => {
    const sender = userById(message.senderId);
    const row = document.createElement("article");
    row.className = "flagged-item";
    const heading = document.createElement("h3");
    const channelInfo = parseChannelThread(message.threadId);
    const threadLabel = channelInfo
      ? channelInfo.title
      : `Direct message · ${message.threadId.slice(3).split(":").map((id) => identityLine(userById(id))).join(" ↔ ")}`;
    heading.textContent = `${identityLine(sender)} · ${threadLabel}`;
    const content = document.createElement("p");
    content.textContent = redactEmailAddresses(message.content);
    const footer = document.createElement("footer");
    const reason = document.createElement("span");
    reason.textContent = `Flag: ${message.flagReason || "Review requested"} · ${new Date(message.createdAt).toLocaleString()}`;
    const actions = document.createElement("span");
    const open = document.createElement("button");
    open.type = "button";
    open.textContent = "Open thread";
    open.addEventListener("click", () => {
      selectThread(message.threadId);
      document.querySelector('[data-page-link="chat"]').click();
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Delete message";
    remove.addEventListener("click", () => deleteMessage(message.id));
    actions.append(open, document.createTextNode(" "), remove);
    footer.append(reason, actions);
    row.append(heading, content, footer);
    ui.flaggedList.append(row);
  });
}

function renderUserRow(user) {
  const row = document.createElement("tr");
  const selectCell = document.createElement("td");
  const selectUser = document.createElement("input");
  selectUser.type = "checkbox";
  selectUser.checked = selectedUserIds.has(user.id);
  selectUser.disabled = user.role === "superAdmin" || user.id === currentUser.id;
  selectUser.dataset.groupUserId = user.id;
  selectUser.setAttribute("aria-label", `Select ${user.fullName}`);
  selectCell.append(selectUser);

  const account = document.createElement("td");
  const name = document.createElement("strong");
  name.textContent = identityLine(user);
  const accountDetails = document.createElement("small");
  accountDetails.textContent = academicLine(user);
  account.append(name, accountDetails);

  const academic = document.createElement("td");
  const faculty = document.createElement("strong");
  faculty.textContent = user.faculty || "University-wide";
  const department = document.createElement("small");
  department.textContent = `${user.department || "Portal Owner"} · ${user.level || "Global scope"}`;
  academic.append(faculty, department);

  const status = document.createElement("td");
  const role = document.createElement("strong");
  role.textContent = roleLabel(user.role);
  const badge = document.createElement("span");
  badge.className = `access-badge${isRestricted(user) || user.chatMute ? " is-restricted" : ""}`;
  badge.textContent = isRestricted(user) ? "Blocked" : user.chatMute ? "Chat muted" : "Active";
  const scopeText = document.createElement("small");
  scopeText.textContent = user.blocked
    ? `Reason: ${redactEmailAddresses(user.blocked.reason)}`
    : user.chatMute ? `Reason: ${redactEmailAddresses(user.chatMute.reason)}` : "Can access portal";
  status.append(role, badge, scopeText);

  const moderatorCell = document.createElement("td");
  const isEditable = user.id !== currentUser.id && user.role !== "superAdmin" && Boolean(user.faculty && user.department);
  if (!isEditable) {
    const protectedText = document.createElement("small");
    protectedText.textContent = "Owner protected";
    moderatorCell.append(protectedText);
  } else {
    const select = document.createElement("select");
    select.setAttribute("aria-label", `Moderator scope for ${user.fullName}`);
    select.dataset.moderatorScope = user.id;
    select.add(new Option(`Department: ${user.department}`, "department"));
    select.add(new Option(`Faculty: ${user.faculty}`, "faculty"));
    if (user.moderator) select.value = user.moderator.scopeType || "department";
    moderatorCell.append(select);
    const permissions = user.moderator?.permissions || {};
    [
      ["deleteNonAcademic", "Can Delete Non-Academic Messages in Study Chat"],
      ["blockChatUsers", "Can Block / Mute Individual Violating Students in Study Chat"]
    ].forEach(([permission, labelText]) => {
      const label = document.createElement("label");
      label.className = "moderator-permission-toggle";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(permissions[permission]);
      checkbox.dataset.moderatorPermission = permission;
      checkbox.dataset.userId = user.id;
      label.append(checkbox, document.createTextNode(labelText));
      moderatorCell.append(label);
    });
    if (user.moderator) {
      const blockCount = document.createElement("small");
      blockCount.className = "moderator-block-count";
      blockCount.textContent = `${deduplicateIds(user.moderator.blockedStudentIds).length} unique students blocked`;
      moderatorCell.append(blockCount);
    }
  }

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "user-actions";
  if (user.id === currentUser.id || user.role === "superAdmin") {
    const protectedText = document.createElement("small");
    protectedText.textContent = "Owner protected";
    actions.append(protectedText);
  } else {
    if (user.moderator) {
      appendActionButton(actions, "Reset Moderator Block Quota", () => resetModeratorBlockQuota(user.id));
    }
    if (isRestricted(user)) {
      appendActionButton(actions, "Unblock", () => unblockUser(user.id));
    } else {
      appendActionButton(actions, "Block", () => openRestrictionDialog("block", user.id), true);
    }
    if (user.chatMute) {
      appendActionButton(actions, "Unmute chat", () => clearChatMute(user.id));
    }
  }
  actionsCell.append(actions);
  row.append(selectCell, account, academic, status, moderatorCell, actionsCell);
  return row;
}

function renderUsersTable() {
  ui.userTable.replaceChildren();
  if (!canAdminister()) return;
  const query = ui.userSearch.value.trim().toLowerCase();
  const users = allUsers()
    .filter((user) => !query || [user.username, redactEmailAddresses(user.fullName), user.faculty, user.department, user.level, user.role]
      .some((value) => String(value || "").toLowerCase().includes(query)))
    .sort((left, right) => left.username.localeCompare(right.username));
  users.forEach((user) => ui.userTable.append(renderUserRow(user)));
  renderGroupSelectionControls();
}

function renderGroupSelectionControls() {
  const selectable = Array.from(selectedUserIds).filter((id) => {
    const user = userById(id);
    return user && user.role !== "superAdmin" && user.id !== currentUser.id;
  });
  ui.selectedUserCount.textContent = `${selectable.length} selected`;
  ui.blockSelectedUsers.disabled = !canAdminister() || selectable.length === 0;
  ui.unblockSelectedUsers.disabled = !canAdminister() || selectable.length === 0;
}

function renderAdmin() {
  const owner = canAdminister();
  ui.adminLink.hidden = !owner;
  ui.accessWarning.hidden = owner;
  if (!owner) {
    ui.accessWarning.textContent = "The Portal Owner account is required to open this panel.";
    ui.flaggedList.replaceChildren();
    ui.userTable.replaceChildren();
    ui.adminFlaggedCount.textContent = "0";
    ui.adminUserCount.textContent = "0";
    ui.adminBlockedCount.textContent = "0";
    selectedUserIds.clear();
    renderGroupSelectionControls();
    return;
  }
  let messages;
  let users;
  try {
    messages = readMessages();
    users = allUsers();
  } catch (error) {
    ui.accessWarning.hidden = false;
    ui.accessWarning.textContent = error.message;
    return;
  }
  renderFlaggedMessages(messages);
  ui.adminUserCount.textContent = String(users.length);
  ui.adminBlockedCount.textContent = String(users.filter((user) => isRestricted(user) || user.chatMute).length);
  renderUsersTable();
}

async function saveModeratorPermissions(userId, row) {
  if (!canAdminister()) return;
  const target = userById(userId);
  if (!target || target.role === "superAdmin" || target.id === currentUser.id) return;
  if (!target.faculty || !target.department) {
    setChatFeedback("This account needs a faculty and department before moderator permissions can be assigned.");
    renderAdmin();
    return;
  }
  try {
    const permissions = {
      deleteNonAcademic: row.querySelector('[data-moderator-permission="deleteNonAcademic"]').checked,
      blockChatUsers: row.querySelector('[data-moderator-permission="blockChatUsers"]').checked
    };
    if (!permissions.deleteNonAcademic && !permissions.blockChatUsers) {
      await updateUser(target.id, { moderator: null });
    } else {
      const select = Array.from(ui.userTable.querySelectorAll("[data-moderator-scope]"))
        .find((item) => item.dataset.moderatorScope === target.id);
      const scopeType = select ? select.value : "department";
      await updateUser(target.id, {
        moderator: {
          scopeType,
          faculty: target.faculty,
          department: scopeType === "department" ? target.department : null,
          grantedBy: target.moderator?.grantedBy || currentUser.id,
          grantedAt: target.moderator?.grantedAt || new Date().toISOString(),
          permissions
        }
      });
    }
    setChatFeedback(`Moderator permissions updated for ${target.fullName}.`, "success");
    renderAdmin();
  } catch (error) {
    setChatFeedback(error.message || "Could not update moderator authority.");
  }
}

async function resetModeratorBlockQuota(userId) {
  if (!canAdminister()) return;
  const target = userById(userId);
  if (!target || target.role === "superAdmin" || !target.moderator) return;
  try {
    await updateUser(target.id, {
      moderator: {
        ...normalizeModeratorBlockState(target.moderator),
        blockedStudentIds: [],
        hasTriggeredThreeBlockAlert: false
      }
    });
    setChatFeedback(`Block quota reset for ${target.fullName}.`, "success");
    renderAdmin();
  } catch (error) {
    setChatFeedback(error.message || "Could not reset the moderator block quota.");
  }
}

async function unblockSelectedUsers() {
  if (!canAdminister() || !selectedUserIds.size) return;
  const userIds = Array.from(selectedUserIds).filter((id) => {
    const user = userById(id);
    return user && user.role !== "superAdmin" && user.id !== currentUser.id;
  });
  if (!userIds.length) return;
  try {
    await updateUsers(userIds, { blocked: null });
    userIds.forEach((id) => selectedUserIds.delete(id));
    setChatFeedback(`${userIds.length} account${userIds.length === 1 ? "" : "s"} unblocked.`, "success");
    renderAdmin();
    refreshChat();
  } catch (error) {
    setChatFeedback(error.message || "Could not unblock the selected accounts.");
  }
}

async function unblockUser(userId) {
  if (!canAdminister()) return;
  const target = userById(userId);
  if (!target || target.role === "superAdmin") return;
  try {
    await updateUser(target.id, { blocked: null });
    setChatFeedback(`${target.fullName}'s account access was restored.`, "success");
    renderAdmin();
    refreshChat();
  } catch (error) {
    setChatFeedback(error.message || "Could not unblock this account.");
  }
}

async function clearChatMute(userId) {
  const target = userById(userId);
  if (!target || !target.chatMute) return;
  try {
    await updateUser(target.id, { chatMute: null });
    setChatFeedback(`${target.fullName}'s chat mute was removed.`, "success");
    renderAdmin();
  } catch (error) {
    setChatFeedback(error.message || "Could not remove the chat mute.");
  }
}

function refreshChat() {
  try {
    checkExpiredRoleClaims();
    renderGroupChannels();
    const meta = currentUser ? activeThreadMeta() : { title: "Study Chat", kind: "CHAT" };
    ui.threadTitle.textContent = meta.title;
    ui.threadKind.textContent = meta.kind;
    renderMessages();
    renderPinnedMessage();
    renderUrgentAlerts();
    updateChatComposerControls();
    renderRoleClaimPolls();
    renderDepartmentTools();
    renderNotifications();
    const messages = readMessages();
    const readState = currentUser ? readStateForCurrentUser() : {};
    renderKindredFriends(messages, readState);
    renderDirectThreads();
  } catch (error) {
    setChatFeedback(error.message || "Study Chat could not refresh.");
  }
  renderAdmin();
}

function setupEvents() {
  const enableAlertNotifications = () => {
    notificationGestureReady = true;
    refreshChat();
  };
  window.addEventListener("pointerdown", enableAlertNotifications, { once: true });
  window.addEventListener("keydown", enableAlertNotifications, { once: true });
  ui.groupBack.addEventListener("click", () => {
    selectThread(SCHOOL_THREAD_ID);
    ui.groupList.querySelector('[aria-current="true"]')?.focus();
  });
  ui.chatForm.addEventListener("submit", sendMessage);
  ui.pinForm.addEventListener("submit", pinMessage);
  ui.pinDialog.addEventListener("close", () => { pinTargetMessageId = null; });
  ui.emojiToggle.addEventListener("click", () => {
    const open = ui.emojiPicker.hidden;
    ui.emojiPicker.hidden = !open;
    ui.emojiToggle.setAttribute("aria-expanded", String(open));
  });
  ["📚", "🧪", "🧠", "🩺", "🎓", "✍️", "✅", "❓", "👏", "💡"].forEach((emoji) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "emoji-choice";
    button.textContent = emoji;
    button.setAttribute("aria-label", `Insert ${emoji}`);
    button.addEventListener("click", () => {
      const input = ui.messageInput;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      input.setRangeText(emoji, start, end, "end");
      input.focus();
      ui.emojiPicker.hidden = true;
      ui.emojiToggle.setAttribute("aria-expanded", "false");
    });
    ui.emojiPicker.append(button);
  });
  ui.courseRepBell.addEventListener("click", () => {
    const selected = ui.courseRepBell.getAttribute("aria-pressed") !== "true";
    ui.courseRepBell.setAttribute("aria-pressed", String(selected));
    ui.facultyHeadBell.setAttribute("aria-pressed", "false");
  });
  ui.facultyHeadBell.addEventListener("click", () => {
    const selected = ui.facultyHeadBell.getAttribute("aria-pressed") !== "true";
    ui.facultyHeadBell.setAttribute("aria-pressed", String(selected));
    ui.courseRepBell.setAttribute("aria-pressed", "false");
  });
  ui.rosterForm.addEventListener("submit", submitClassRoster);
  ui.directoryTab.addEventListener("click", () => {
    ui.directoryPanel.hidden = false;
    ui.rosterForm.hidden = true;
    ui.directoryTab.setAttribute("aria-selected", "true");
    ui.rosterUploadTab.setAttribute("aria-selected", "false");
  });
  ui.rosterUploadTab.addEventListener("click", () => {
    ui.directoryPanel.hidden = true;
    ui.rosterForm.hidden = false;
    ui.directoryTab.setAttribute("aria-selected", "false");
    ui.rosterUploadTab.setAttribute("aria-selected", "true");
  });
  document.querySelectorAll("[data-directory-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      directoryFilter = button.dataset.directoryFilter;
      renderDepartmentTools();
    });
  });
  ui.rosterLevel.addEventListener("change", renderDepartmentTools);
  ui.usernameSearch.addEventListener("input", scheduleUsernameSearch);
  ui.userSearch.addEventListener("input", renderUsersTable);
  ui.blockSelectedUsers.addEventListener("click", openGroupBlockDialog);
  ui.unblockSelectedUsers.addEventListener("click", unblockSelectedUsers);
  ui.userTable.addEventListener("change", (event) => {
    if (event.target.matches("[data-group-user-id]")) {
      const userId = event.target.dataset.groupUserId;
      if (event.target.checked) selectedUserIds.add(userId);
      else selectedUserIds.delete(userId);
      renderGroupSelectionControls();
      return;
    }
    const userId = event.target.dataset.userId || event.target.dataset.moderatorScope;
    if (!userId) return;
    if (event.target.matches("[data-moderator-permission]") || event.target.matches("[data-moderator-scope]")) {
      saveModeratorPermissions(userId, event.target.closest("tr"));
    }
  });
  ui.moderationForm.addEventListener("submit", submitRestriction);
  document.querySelectorAll('[data-close-dialog="moderation-dialog"]').forEach((button) => {
    button.addEventListener("click", () => ui.moderationDialog.close());
  });
  ui.moderationDialog.addEventListener("click", (event) => {
    if (event.target === ui.moderationDialog) ui.moderationDialog.close();
  });
  window.addEventListener("acadex:request-account-block", (event) => {
    if (event.detail && typeof event.detail.userId === "string") openRestrictionDialog("block", event.detail.userId);
  });
  window.addEventListener("storage", (event) => {
    if (event.key === MESSAGE_KEY || event.key === "acadex:users" || event.key === CHAT_READ_STATE_KEY ||
      event.key === "acadex:role-claims" || event.key === "acadex:class-rosters" || event.key === "acadex:notifications" ||
      event.key === CHAT_PINS_KEY || event.key === CHAT_ALERTS_KEY) refreshChat();
    if (event.key === "acadex:users" && ui.usernameSearch.value.trim()) renderSearchResults();
  });
  window.addEventListener("acadex:messages-updated", refreshChat);
  window.addEventListener("acadex:role-claims-updated", refreshChat);
  window.addEventListener("acadex:class-rosters-updated", refreshChat);
  window.addEventListener("acadex:notifications-updated", refreshChat);
  window.addEventListener("acadex:chat-pins-updated", refreshChat);
  window.addEventListener("acadex:chat-alerts-updated", refreshChat);
  window.addEventListener("acadex:users-updated", () => {
    refreshChat();
    if (ui.usernameSearch.value.trim()) renderSearchResults();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      refreshChat();
      void refreshChatProfile();
    }
  });
  if (globalThis.BroadcastChannel) {
    broadcastChannel = new BroadcastChannel("acadex:study-chat");
    broadcastChannel.addEventListener("message", refreshChat);
  }
}

export function initializeChat(options = {}) {
  if (initialized) return;
  initialized = true;
  getUsers = options.getUsers || getUsers;
  updateUser = options.updateUser || updateUser;
  updateUsers = options.updateUsers || updateUsers;
  updateKindredFriends = options.updateKindredFriend || updateKindredFriends;
  getRoleClaims = options.getRoleClaims || getRoleClaims;
  getClassRosters = options.getClassRosters || getClassRosters;
  getNotifications = options.getNotifications || getNotifications;
  voteRoleClaim = options.voteRoleClaim || voteRoleClaim;
  reportRoleClaim = options.reportRoleClaim || reportRoleClaim;
  markNotificationRead = options.markNotificationRead || markNotificationRead;
  respondToRosterConsent = options.respondToRosterConsent || respondToRosterConsent;
  uploadClassList = options.uploadClassList || uploadClassList;
  checkExpiredRoleClaims = options.checkExpiredRoleClaims || checkExpiredRoleClaims;
  ui.rosterLevel.replaceChildren(new Option("Select Level", ""), ...levels.map((level) => new Option(level, level)));
  setupEvents();
  window.setInterval(() => {
    if (!currentUser || document.visibilityState !== "visible") return;
    const chatPanel = document.querySelector('[data-page-panel="chat"]');
    if (!chatPanel || chatPanel.hidden) return;
    try {
      checkExpiredRoleClaims();
      renderRoleClaimPolls();
      void refreshChatProfile();
    } catch (error) {
      setChatFeedback(error.message || "Leadership polls could not refresh.");
    }
  }, 60000);
  try {
    readLocalMessages();
    const alerts = readChatAlerts();
    const localAlerts = alerts.filter(({ threadIds }) =>
      !threadIds.some((threadId) => threadId.startsWith("channel:faculty:") || threadId.startsWith("channel:department:"))
    );
    if (localAlerts.length !== alerts.length) writeChatAlerts(localAlerts);
    refreshChat();
  } catch (error) {
    setChatFeedback(error.message || "Study Chat could not load.");
  }
}

export function setChatUser(user) {
  const changedUser = !user || currentUser?.id !== user.id;
  if (changedUser) {
    selectedUserIds.clear();
    alertPulseTimers.forEach((timer) => clearTimeout(timer));
    alertPulseTimers.clear();
    if (notificationGestureReady && typeof navigator.vibrate === "function") navigator.vibrate(0);
  }
  if (changedUser) {
    ui.usernameSearch.value = "";
    ui.usernameSearchResults.replaceChildren();
    ui.usernameSearchFeedback.textContent = "";
    directoryFilter = "level";
    lastMessageSentAt = 0;
    selectedThreadId = SCHOOL_THREAD_ID;
    selectedFaculty = null;
    ui.roomFeedback.textContent = "";
    ui.messageInput.value = "";
    if (ui.pinDialog.open) ui.pinDialog.close();
  }
  currentUser = user;
  if (changedUser) void connectSupabaseChat(user);
  if (!user || !canAccessThread(selectedThreadId, user)) selectedThreadId = SCHOOL_THREAD_ID;
  if (!initialized) return;
  setChatFeedback(sendIsRestricted());
  ui.chatForm.querySelector("textarea").disabled = !user || isRestricted(user);
  ui.sendButton.disabled = !user || isRestricted(user) || Boolean(user.chatMute);
  ui.usernameSearch.disabled = !user || user.role === "superAdmin";
  ui.emojiToggle.disabled = !user || isRestricted(user) || Boolean(user.chatMute);
  ui.courseRepBell.disabled = !user || isRestricted(user) || Boolean(user.chatMute);
  ui.facultyHeadBell.disabled = !user || isRestricted(user) || Boolean(user.chatMute);
  if (!user) {
    ui.usernameSearch.value = "";
    ui.usernameSearchResults.replaceChildren();
    ui.usernameSearchFeedback.textContent = "";
  }
  refreshChat();
}