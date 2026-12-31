import { SUMAS_STRUCTURE } from "./data.js";

export const SCHOOL_THREAD_ID = "channel:school";

const facultyAliases = {
  "faculty of natural & applied sciences": "Natural and Applied Sciences",
  "faculty of basic medical sciences": "Basic Medical Sciences",
  "faculty of allied health sciences": "Allied Health Sciences",
  "faculty of medical sciences / clinical medicine": "Clinical Sciences",
  "faculty of pharmacy": "Pharmaceutical Sciences"
};

const departmentAliases = {
  "information & communication technology (ict)": "Information and Communication Technology",
  "medical laboratory science (bmls)": "Medical Laboratory Science",
  "doctor of physiotherapy": "Physiotherapy",
  "radiography & radiation science": "Radiography and Radiation Science",
  "medicine and surgery (mbbs)": "Medicine and Surgery",
  "doctor of pharmacy (pharm.d)": "Pharmacy"
};

export function normalizeChatProfile(profile) {
  if (!profile) return null;
  const facultyKey = normalize(profile.faculty);
  const departmentKey = normalize(profile.department);
  const faculty = Object.keys(SUMAS_STRUCTURE).find((name) => normalize(name) === facultyKey)
    || (Object.hasOwn(facultyAliases, facultyKey) ? facultyAliases[facultyKey] : undefined);
  const department = SUMAS_STRUCTURE[faculty]?.find((name) =>
    normalize(name) === departmentKey || name === departmentAliases[departmentKey]
  );
  return { role: normalize(profile.role), faculty, department };
}

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function channelThreadId({ faculty, department }) {
  if (!faculty) return SCHOOL_THREAD_ID;
  const encodedFaculty = encodeURIComponent(faculty);
  return department
    ? `channel:department:${encodedFaculty}:${encodeURIComponent(department)}`
    : `channel:faculty:${encodedFaculty}`;
}

const schoolRoom = { type: "school", title: "SUMAS Whole-School Hall", kind: "WHOLE SCHOOL" };

const facultyRooms = Object.keys(SUMAS_STRUCTURE).map((faculty) => ({
  type: "faculty", faculty, title: `Faculty Hall · ${faculty}`, kind: "FACULTY HALL"
}));

export function departmentRooms(faculty) {
  return SUMAS_STRUCTURE[faculty].map((department) => ({
    type: "department", faculty, department, title: `Department Lounge · ${department}`, kind: "DEPARTMENT LOUNGE"
  }));
}

export function visibleGroupRooms(faculty) {
  return faculty
    ? [facultyRooms.find((room) => room.faculty === faculty), ...departmentRooms(faculty)]
    : [schoolRoom, ...facultyRooms];
}

const roomsByThread = new Map(
  [schoolRoom, ...facultyRooms, ...facultyRooms.flatMap(({ faculty }) => departmentRooms(faculty))]
    .map((room) => [channelThreadId(room), room])
);

export function parseChannelThread(threadId) {
  return roomsByThread.get(threadId);
}

export function canEnterGroupRoom(room, profile) {
  if (!room) return false;
  if (room.type === "school") return true;
  if (profile?.role === "supreme_owner") return true;
  if (!profile || room.faculty !== profile.faculty) return false;
  return room.type === "faculty" || profile.role === "faculty_head" || room.department === profile.department;
}

export function chatRoomScope(threadId) {
  const room = parseChannelThread(threadId);
  if (room) {
    return {
      room_type: room.type,
      room_id: room.department ?? room.faculty ?? "school",
      faculty_parent: room.faculty ?? null
    };
  }
  if (threadId.startsWith("dm:")) {
    return { room_type: "direct", room_id: threadId, faculty_parent: null };
  }
  throw new Error("Unknown Study Chat room.");
}

export function filterChatRoom(query, scope) {
  const scoped = query.eq("room_type", scope.room_type).eq("room_id", scope.room_id);
  return scope.faculty_parent === null
    ? scoped.is("faculty_parent", null)
    : scoped.eq("faculty_parent", scope.faculty_parent);
}