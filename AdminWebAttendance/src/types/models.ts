import { Timestamp } from "firebase/firestore";
import { normalizeStoredTime } from "@/lib/utils/time";

export function parseFirestoreDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value;
  if (typeof value === "object" && value !== null && "toDate" in value && typeof (value as Timestamp).toDate === "function") {
    return (value as Timestamp).toDate();
  }
  if (typeof value === "number") return new Date(value);
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function toFirestoreTimestamp(date?: Date | null): Timestamp | null {
  return date ? Timestamp.fromDate(date) : null;
}

export interface Profile {
  userId: string;
  profileUrl?: string | null;
  phone?: string | null;
  email?: string | null;
  name?: string | null;
  dateOfBirth?: Date | null;
  role?: string | null;
  nationality?: string | null;
  lastLoginAt?: Date | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  sex?: string | null;
  isActive?: boolean;
  fcmTokens?: string[];
}

export function profileFromMap(map: Record<string, unknown>, id?: string): Profile {
  const rawTokens = map.fcm_tokens ?? map.fcm_token;
  const fcmTokens = Array.isArray(rawTokens)
    ? rawTokens.map((x) => String(x ?? "")).filter(Boolean)
    : typeof rawTokens === "string" && rawTokens
      ? [rawTokens]
      : [];
  return {
    userId: String(id ?? map.user_id ?? ""),
    profileUrl: (map.profile_url ?? map.profileUrl) as string | null | undefined,
    phone: map.phone as string | null | undefined,
    email: map.email as string | null | undefined,
    name: map.name as string | null | undefined,
    dateOfBirth: parseFirestoreDate(map.date_of_birth ?? map.dateOfBirth),
    role: map.role as string | null | undefined,
    nationality: map.nationality as string | null | undefined,
    lastLoginAt: parseFirestoreDate(map.last_login_at ?? map.lastLoginAt),
    createdAt: parseFirestoreDate(map.created_at ?? map.createdAt),
    updatedAt: parseFirestoreDate(map.updated_at ?? map.updatedAt),
    sex: map.sex as string | null | undefined,
    isActive: map.is_active === undefined ? true : Boolean(map.is_active),
    fcmTokens,
  };
}

export interface Company {
  id: string;
  name: string;
  code?: string | null;
  email?: string | null;
  distance?: number | null;
  logo?: string | null;
  phone?: string | null;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  chatId?: string | null;
  telegramName?: string | null;
  createdBy?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  isolationV1?: boolean;
}

export function companyFromMap(map: Record<string, unknown>, id: string): Company {
  return {
    id,
    name: String(map.name ?? ""),
    code: map.code as string | null | undefined,
    email: map.email as string | null | undefined,
    distance: typeof map.distance === "number" ? map.distance : Number(map.distance) || null,
    logo: map.logo as string | null | undefined,
    phone: map.phone as string | null | undefined,
    address: map.address as string | null | undefined,
    lat: typeof map.lat === "number" ? map.lat : Number(map.lat) || null,
    lng: typeof map.lng === "number" ? map.lng : Number(map.lng) || null,
    chatId: map.chat_id as string | null | undefined,
    telegramName: (map.telegram_name ?? map.telegramName) as string | null | undefined,
    createdBy: (map.created_by ?? map.createdBy) as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
    isolationV1: map.isolation_v1 === true,
  };
}

export interface Branch {
  id: string;
  companyId: string;
  name: string;
  address?: string | null;
  imageUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  distance?: number | null;
  isActive: boolean;
  blockedByLimit: boolean;
  createdAt?: Date | null;
}

export function branchFromMap(map: Record<string, unknown>, id: string): Branch {
  const num = (v: unknown) => {
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim() !== "") {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  };
  return {
    id,
    companyId: String(map.company_id ?? ""),
    name: String(map.name ?? ""),
    address: map.address as string | null | undefined,
    imageUrl: typeof map.image_url === "string" && map.image_url ? map.image_url : null,
    lat: num(map.lat),
    lng: num(map.lng),
    distance: num(map.distance),
    isActive: map.is_active === true,
    blockedByLimit: map.blocked_by_limit === true,
    createdAt: parseFirestoreDate(map.created_at),
  };
}

export interface Employee {
  id: string;
  staffId?: string | null;
  isActive: boolean;
  salary?: number | null;
  positionId?: string | null;
  departmentId?: string | null;
  companyId?: string | null;
  userId?: string | null;
  startWorkDate?: Date | null;
  endWorkDate?: Date | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  isDeleted: boolean;
}

export function employeeFromMap(map: Record<string, unknown>, id: string): Employee {
  const rawSalary = map.salary;
  const parsedSalary =
    typeof rawSalary === "number"
      ? Number.isFinite(rawSalary)
        ? rawSalary
        : null
      : rawSalary !== undefined && rawSalary !== null && String(rawSalary).trim() !== ""
        ? Number.isFinite(Number(rawSalary))
          ? Number(rawSalary)
          : null
        : null;
  return {
    id,
    staffId: (map.staff_id ?? map.staffId) as string | null | undefined,
    isActive: Boolean(map.is_active ?? map.isActive ?? true),
    salary: parsedSalary,
    positionId: (map.position_id ?? map.positionId) as string | null | undefined,
    departmentId: (map.department_id ?? map.departmentId) as string | null | undefined,
    companyId: (map.company_id ?? map.companyId) as string | null | undefined,
    userId: (map.user_id ?? map.userId) as string | null | undefined,
    startWorkDate: parseFirestoreDate(map.start_work_date ?? map.startWorkDate),
    endWorkDate: parseFirestoreDate(map.end_work_date ?? map.endWorkDate),
    createdAt: parseFirestoreDate(map.created_at ?? map.createdAt),
    updatedAt: parseFirestoreDate(map.updated_at ?? map.updatedAt),
    isDeleted: Boolean(map.is_deleted ?? map.isDeleted ?? false),
  };
}

export interface Attendance {
  id: string;
  shiftId?: string | null;
  timeId?: string | null;
  branchId?: string | null;
  companyId?: string | null;
  userId?: string | null;
  statusIn?: string | null;
  statusOut?: string | null;
  timeIn?: Date | null;
  timeOut?: Date | null;
  reasonIn?: string | null;
  reasonOut?: string | null;
  employeeInCompanyId?: string | null;
  currentDeviceCode?: string | null;
  createdAt?: Date | null;
  isOffline: boolean;
  syncedAt?: Date | null;
  isApproved: boolean;
  isApprovedIn: boolean;
  isApprovedOut: boolean;
}

export function attendanceFromMap(map: Record<string, unknown>, id: string): Attendance {
  return {
    id,
    shiftId: map.shift_id as string | null | undefined,
    timeId: map.time_id as string | null | undefined,
    branchId: map.branch_id as string | null | undefined,
    companyId: map.company_id as string | null | undefined,
    userId: map.user_id as string | null | undefined,
    statusIn: map.status_in as string | null | undefined,
    statusOut: map.status_out as string | null | undefined,
    timeIn: parseFirestoreDate(map.time_in),
    timeOut: parseFirestoreDate(map.time_out),
    reasonIn: map.reason_in as string | null | undefined,
    reasonOut: map.reason_out as string | null | undefined,
    employeeInCompanyId: map.employee_in_company_id as string | null | undefined,
    currentDeviceCode: (map.current_device_code ?? map.currentDeviceCode)?.toString() ?? null,
    createdAt: parseFirestoreDate(map.created_at),
    isOffline: map.is_offline === true,
    syncedAt: parseFirestoreDate(map.synced_at),
    isApproved: map.is_approved === true || map.isApproved === true || map.request_status === "approved",
    isApprovedIn: map.is_approved_in === true || map.isApprovedIn === true || map.request_status_in === "approved",
    isApprovedOut: map.is_approved_out === true || map.isApprovedOut === true || map.request_status_out === "approved",
  };
}

export interface AttendanceRequest {
  id: string;
  attendanceId?: string | null;
  employeeInCompanyId?: string | null;
  companyId?: string | null;
  userId?: string | null;
  checkType?: string | null;
  feedback?: string | null;
  status?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function attendanceRequestFromMap(map: Record<string, unknown>, id: string): AttendanceRequest {
  return {
    id,
    attendanceId: map.attendance_id as string | null | undefined,
    employeeInCompanyId: map.employee_in_company_id as string | null | undefined,
    companyId: map.company_id as string | null | undefined,
    userId: map.user_id as string | null | undefined,
    checkType: map.check_type as string | null | undefined,
    feedback: map.feedback as string | null | undefined,
    status: (map.status as string | null | undefined) ?? "pending",
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface RequestItem {
  id: string;
  employeeInCompanyId?: string | null;
  type?: string | null;
  employeeReason?: string | null;
  adminReason?: string | null;
  status: string;
  seen: boolean;
  createdAt?: Date | null;
  startDate?: Date | null;
  endDate?: Date | null;
}

export function requestFromMap(map: Record<string, unknown>, id: string): RequestItem {
  return {
    id,
    employeeInCompanyId: map.employee_in_company_id as string | null | undefined,
    type: map.type as string | null | undefined,
    employeeReason: map.employee_reason as string | null | undefined,
    adminReason: map.admin_reason as string | null | undefined,
    status: String(map.status ?? "pending"),
    seen: Boolean(map.seen ?? false),
    createdAt: parseFirestoreDate(map.created_at),
    startDate: parseFirestoreDate(map.start_date),
    endDate: parseFirestoreDate(map.end_date),
  };
}

export interface LeaveDetail {
  id: string;
  requestId?: string | null;
  dayName?: string | null;
  shiftIds?: string[];
  leaveType?: string | null;
}

export function leaveDetailFromMap(map: Record<string, unknown>, id: string): LeaveDetail {
  const sIds = map.shift_ids ?? map.shiftIds;
  return {
    id,
    requestId: map.request_id as string | null | undefined,
    dayName: map.day_name as string | null | undefined,
    shiftIds: Array.isArray(sIds) ? sIds.map(String) : undefined,
    leaveType: (map.leave_type ?? map.leaveType) as string | null | undefined,
  };
}

export interface TimeRangeDetail {
  id: string;
  requestId?: string | null;
  dayName?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  sourceCollection?: "over_times" | "out_of_office";
}

export function timeRangeDetailFromMap(
  map: Record<string, unknown>,
  id: string,
  sourceCollection?: "over_times" | "out_of_office",
): TimeRangeDetail {
  return {
    id,
    requestId: map.request_id as string | null | undefined,
    dayName: map.day_name as string | null | undefined,
    startTime: normalizeStoredTime((map.start_time ?? map.startTime)?.toString()),
    endTime: normalizeStoredTime((map.end_time ?? map.endTime)?.toString()),
    sourceCollection,
  };
}

export interface JoinRequest {
  id: string;
  seen: boolean;
  reason?: string | null;
  companyId?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  status: string;
  approvedAt?: Date | null;
  userId?: string | null;
  /** Branch asked for, when the request came from a branch QR code. */
  branchId?: string | null;
  /** Branch name as the QR code gave it (prefer the branch's current name). */
  branchName?: string | null;
}

export function joinRequestFromMap(map: Record<string, unknown>, id: string): JoinRequest {
  return {
    id,
    seen: Boolean(map.seen ?? false),
    reason: map.reason as string | null | undefined,
    companyId: map.company_id as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
    status: String(map.status ?? "pending"),
    approvedAt: parseFirestoreDate(map.approved_at),
    userId: map.user_id as string | null | undefined,
    branchId: map.branch_id ? String(map.branch_id) : null,
    branchName: map.branch_name ? String(map.branch_name) : null,
  };
}

export interface TimeSchedule {
  id: string;
  startTime?: string | null;
  endTime?: string | null;
  createdBy?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function timeScheduleFromMap(map: Record<string, unknown>, id: string): TimeSchedule {
  return {
    id,
    startTime: normalizeStoredTime(map.start_time?.toString()),
    endTime: normalizeStoredTime(map.end_time?.toString()),
    createdBy: map.created_by as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface DailySchedule {
  id: string;
  dayName?: string | null;
  companyId?: string | null;
  employeeInCompanyId?: string | null;
  userId?: string | null;
  workingHour?: number | null;
  branchId?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function dailyScheduleFromMap(map: Record<string, unknown>, id: string): DailySchedule {
  const wh = map.working_hour;
  return {
    id,
    dayName: map.day_name as string | null | undefined,
    companyId: (map.company_id ?? map.in_company_id) as string | null | undefined,
    employeeInCompanyId: map.employee_in_company_id as string | null | undefined,
    userId: map.user_id as string | null | undefined,
    workingHour: typeof wh === "number" ? wh : typeof wh === "string" ? Number(wh) || null : null,
    branchId: map.branch_id?.toString() ?? null,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface Shift {
  id: string;
  dailyId?: string | null;
  timeId?: string | null;
  note?: string | null;
  branchId?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function shiftFromMap(map: Record<string, unknown>, id: string): Shift {
  return {
    id,
    dailyId: map.daily_id as string | null | undefined,
    timeId: map.time_id as string | null | undefined,
    note: map.note as string | null | undefined,
    branchId: map.branch_id?.toString() ?? null,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

/** A shift an approved swap adds to an employee's day. */
export interface ScheduleOverrideAdd {
  shiftId: string;
  timeId?: string | null;
  /** The employee whose shift this is (who is being covered). */
  forEmployeeInCompanyId?: string | null;
  swapId?: string | null;
  branchId?: string | null;
}

/**
 * schedule_overrides/{eic}_{YYYY-MM-DD}: how approved shift swaps change
 * one employee's day (written only by the shift swap Cloud Functions).
 */
export interface ScheduleOverride {
  id: string;
  companyId?: string | null;
  employeeInCompanyId: string;
  /** YYYY-MM-DD (Asia/Phnom_Penh). */
  date: string;
  remove: string[];
  add: ScheduleOverrideAdd[];
}

export function scheduleOverrideFromMap(
  map: Record<string, unknown>,
  id: string,
): ScheduleOverride {
  const add = Array.isArray(map.add) ? map.add : [];
  return {
    id,
    companyId: map.company_id?.toString() ?? null,
    employeeInCompanyId: String(map.employee_in_company_id ?? ""),
    date: String(map.date ?? ""),
    remove: (Array.isArray(map.remove) ? map.remove : []).map(String),
    add: add
      .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === "object")
      .filter((a) => a.shift_id)
      .map((a) => ({
        shiftId: String(a.shift_id),
        timeId: a.time_id?.toString() ?? null,
        forEmployeeInCompanyId: a.for_eic?.toString() ?? null,
        swapId: a.swap_id?.toString() ?? null,
        branchId: a.branch_id?.toString() ?? null,
      })),
  };
}

export type GroupStatus = "active" | "inactive" | "expired";
export type GroupType = "overTime" | "outOfOffice" | "meeting";

export interface Group {
  id: string;
  name?: string | null;
  description?: string | null;
  address?: string | null;
  companyId?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  status: GroupStatus;
  type: GroupType;
  startDate?: Date | null;
  endDate?: Date | null;
  isPublish: boolean;
  publishExpired?: Date | null;
}

export function groupFromMap(map: Record<string, unknown>, id: string): Group {
  return {
    id,
    name: map.name as string | null | undefined,
    description: map.description as string | null | undefined,
    address: map.address as string | null | undefined,
    companyId: map.company_id as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
    status: (["active", "inactive", "expired"].includes(String(map.status))
      ? map.status
      : "active") as GroupStatus,
    type: (["overTime", "outOfOffice", "meeting"].includes(String(map.type))
      ? map.type
      : "overTime") as GroupType,
    startDate: parseFirestoreDate(map.start_date),
    endDate: parseFirestoreDate(map.end_date),
    isPublish: Boolean(map.is_publish ?? false),
    publishExpired: parseFirestoreDate(map.publish_expired),
  };
}

export interface GroupDetail {
  id: string;
  groupId?: string | null;
  employeeInCompanyId?: string | null;
  userId?: string | null;
  isAllowReject: boolean;
  status: "pending" | "approved" | "rejected";
  reason?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function groupDetailFromMap(map: Record<string, unknown>, id: string): GroupDetail {
  const isAllowReject = Boolean(map.is_allow_reject ?? false);
  const rawStatus = String(map.status ?? "");
  const status = ["pending", "approved", "rejected"].includes(rawStatus)
    ? (rawStatus as "pending" | "approved" | "rejected")
    : isAllowReject
      ? "pending"
      : "approved";
  return {
    id,
    groupId: map.group_id as string | null | undefined,
    employeeInCompanyId: (map.employee_in_company_id ?? map.employee_in_company) as string | null | undefined,
    userId: map.user_id as string | null | undefined,
    isAllowReject,
    status,
    reason: map.reason as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface GroupOnlyDay {
  id: string;
  groupId?: string | null;
  dayName?: string | null;
  startTime?: string | null;
  endTime?: string | null;
}

export function groupOnlyDayFromMap(map: Record<string, unknown>, id: string): GroupOnlyDay {
  return {
    id,
    groupId: map.group_id as string | null | undefined,
    dayName: map.day_name as string | null | undefined,
    startTime: normalizeStoredTime(map.start_time?.toString()),
    endTime: normalizeStoredTime(map.end_time?.toString()),
  };
}

export interface GroupQrConfig {
  id: string;
  groupId?: string | null;
  isLateReason: boolean;
  isEarlyOutReason: boolean;
  isRate: boolean;
  createdBy?: string | null;
}

export function groupQrFromMap(map: Record<string, unknown>, id: string): GroupQrConfig {
  return {
    id,
    groupId: map.group_id as string | null | undefined,
    isLateReason: Boolean(map.is_late_reason ?? false),
    isEarlyOutReason: Boolean(map.is_early_out_reason ?? false),
    isRate: Boolean(map.is_rate ?? false),
    createdBy: map.created_by as string | null | undefined,
  };
}

export interface GroupAttendance {
  id: string;
  groupId?: string | null;
  companyId?: string | null;
  userId?: string | null;
  statusIn?: string | null;
  statusOut?: string | null;
  timeIn?: Date | null;
  timeOut?: Date | null;
  reasonIn?: string | null;
  reasonOut?: string | null;
  createdBy?: string | null;
  ratingStar?: number | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function groupAttendanceFromMap(map: Record<string, unknown>, id: string): GroupAttendance {
  return {
    id,
    groupId: map.group_id as string | null | undefined,
    companyId: map.company_id as string | null | undefined,
    userId: map.user_id as string | null | undefined,
    statusIn: map.status_in as string | null | undefined,
    statusOut: map.status_out as string | null | undefined,
    timeIn: parseFirestoreDate(map.time_in),
    timeOut: parseFirestoreDate(map.time_out),
    reasonIn: map.reason_in as string | null | undefined,
    reasonOut: map.reason_out as string | null | undefined,
    createdBy: map.created_by as string | null | undefined,
    ratingStar: typeof map.rating_star === "number" ? map.rating_star : null,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface NewsItem {
  id: string;
  companyId?: string | null;
  imagesUrl: string[];
  title?: string | null;
  description?: string | null;
  reaction?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  publicAt?: Date | null;
  expiredAt?: Date | null;
}

export function isNewsExpired(news: NewsItem): boolean {
  if (!news.expiredAt) return false;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const exp = new Date(news.expiredAt.getFullYear(), news.expiredAt.getMonth(), news.expiredAt.getDate());
  return exp < today;
}

export function newsFromMap(map: Record<string, unknown>, id: string): NewsItem {
  return {
    id,
    companyId: map.company_id as string | null | undefined,
    imagesUrl: Array.isArray(map.images_url) ? map.images_url.map(String) : [],
    title: map.title as string | null | undefined,
    description: map.description as string | null | undefined,
    reaction: (map.reaction ?? map.reactions)?.toString() ?? null,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
    publicAt: parseFirestoreDate(map.public_at),
    expiredAt: parseFirestoreDate(map.expired_at),
  };
}

export interface NewsSeen {
  id: string;
  newsId: string;
  userId: string;
  reaction?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function newsSeenFromMap(map: Record<string, unknown>, id: string): NewsSeen {
  return {
    id,
    newsId: String(map.news_id ?? ""),
    userId: String(map.user_id ?? ""),
    reaction: map.reaction?.toString() ?? null,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface Department {
  id: string;
  name?: string | null;
  description?: string | null;
  status?: string | null;
  createdBy?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function departmentFromMap(map: Record<string, unknown>, id: string): Department {
  return {
    id,
    name: map.name as string | null | undefined,
    description: map.description as string | null | undefined,
    status: (map.status as string | null | undefined) ?? "active",
    createdBy: map.created_by as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface Position {
  id: string;
  name?: string | null;
  description?: string | null;
  status?: string | null;
  createdBy?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function positionFromMap(map: Record<string, unknown>, id: string): Position {
  return {
    id,
    name: map.name as string | null | undefined,
    description: map.description as string | null | undefined,
    status: (map.status as string | null | undefined) ?? "active",
    createdBy: map.created_by as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface LeaveType {
  id: string;
  companyId?: string | null;
  name?: string | null;
  limitDay?: number | null;
  description?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function leaveTypeFromMap(map: Record<string, unknown>, id: string): LeaveType {
  return {
    id,
    companyId: map.company_id as string | null | undefined,
    name: map.name as string | null | undefined,
    limitDay: typeof map.limit_day === "number" ? map.limit_day : Number(map.limit_day) || null,
    description: map.description as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export type HolidayType = "holiday" | "birthday" | "event";

export interface Holiday {
  id: string;
  holidayName?: string | null;
  startDate?: Date | null;
  endDate?: Date | null;
  description?: string | null;
  companyId?: string | null;
  createdBy?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  type?: string | null;
  color?: string | null;
}

export function holidayFromMap(map: Record<string, unknown>, id: string): Holiday {
  const sDate = parseFirestoreDate(map.start_date ?? map.holiday_date);
  const eDate = parseFirestoreDate(map.end_date ?? map.holiday_date);
  return {
    id,
    holidayName: (map.holiday_name ?? map.holidayName) as string | null | undefined,
    startDate: sDate,
    endDate: eDate,
    description: map.description as string | null | undefined,
    companyId: map.company_id as string | null | undefined,
    createdBy: map.created_by as string | null | undefined,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
    type: (map.type as string | null | undefined) ?? "holiday",
    color: map.color as string | null | undefined,
  };
}

export function isHolidayType(h: Holiday): boolean {
  return (h.type ?? "").trim().toLowerCase() === "holiday";
}

export function holidayCoversDate(h: Holiday, date: Date): boolean {
  if (!h.startDate) return false;
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const start = new Date(h.startDate.getFullYear(), h.startDate.getMonth(), h.startDate.getDate());
  const end = h.endDate
    ? new Date(h.endDate.getFullYear(), h.endDate.getMonth(), h.endDate.getDate())
    : start;
  return d >= start && d <= end;
}

export interface LoginDevice {
  id: string;
  userId?: string | null;
  oldDeviceCode?: string | null;
  oldDeviceName?: string | null;
  currentDeviceCode?: string | null;
  currentDeviceName?: string | null;
  loginAt?: Date | null;
}

export function loginDeviceFromMap(map: Record<string, unknown>, id: string): LoginDevice {
  return {
    id,
    userId: (map.user_id ?? map.userId)?.toString() ?? null,
    oldDeviceCode: (map.old_device_code ?? map.oldDeviceCode)?.toString() ?? null,
    oldDeviceName: (map.old_device_name ?? map.oldDeviceName)?.toString() ?? null,
    currentDeviceCode: (map.current_device_code ?? map.currentDeviceCode)?.toString() ?? null,
    currentDeviceName: (map.current_device_name ?? map.currentDeviceName)?.toString() ?? null,
    loginAt: parseFirestoreDate(map.login_at ?? map.loginAt),
  };
}

export interface NotificationItem {
  id: string;
  title?: string | null;
  body?: string | null;
  targetRole?: string | null;
  category: string;
  companyId?: string | null;
  employeeInCompanyId?: string | null;
  employeeName?: string | null;
  type?: string | null;
  data?: Record<string, unknown> | null;
  createdAt?: Date | null;
  seen: boolean;
}

function inferNotificationCategory(type?: string | null, title?: string | null, body?: string | null): string {
  const combined = `${type ?? ""} ${title ?? ""} ${body ?? ""}`.toLowerCase();
  if (combined.includes("attendance") || combined.includes("check-in") || combined.includes("check-out") || combined.includes("absent")) {
    return "attendance";
  }
  if (combined.includes("leave") || combined.includes("out of office")) return "leave";
  if (combined.includes("overtime") || combined.includes("ot ") || combined.includes("ot_")) return "overtime";
  if (combined.includes("schedule") || combined.includes("shift") || combined.includes("group")) return "schedule";
  return "announcement";
}

export function notificationFromMap(map: Record<string, unknown>, id: string): NotificationItem {
  const title = map.title as string | null | undefined;
  const body = map.body as string | null | undefined;
  const type = map.type as string | null | undefined;
  return {
    id,
    title,
    body,
    targetRole: map.target_role as string | null | undefined,
    category: (map.category as string | undefined) ?? inferNotificationCategory(type, title, body),
    companyId: map.company_id as string | null | undefined,
    employeeInCompanyId: map.employee_in_company_id as string | null | undefined,
    employeeName: (map.employee_name ?? map.name) as string | null | undefined,
    type,
    data: (map.data as Record<string, unknown> | undefined) ?? null,
    createdAt: parseFirestoreDate(map.created_at),
    seen: Boolean(map.seen ?? false),
  };
}

export interface TelegramService {
  id?: string;
  companyId: string;
  branchId?: string | null;
  chatId: string;
  telegramName: string;
  reportTime: string;
  telegramServiceEnabled: boolean;
}

export function telegramServiceFromMap(
  map: Record<string, unknown>,
  id?: string,
): TelegramService {
  const rawBranch = map.branch_id ?? map.branchId;
  return {
    id,
    companyId: String(map.company_id ?? map.companyId ?? ""),
    branchId: rawBranch ? String(rawBranch) : null,
    chatId: String(map.chat_id ?? map.chatId ?? ""),
    telegramName: String(map.telegram_name ?? map.telegramName ?? ""),
    reportTime: String(map.report_time ?? map.reportTime ?? "18:00"),
    telegramServiceEnabled: Boolean(map.telegram_service_enabled ?? map.telegramServiceEnabled ?? true),
  };
}

export interface SubscriptionPlan {
  id: string;
  saveMonth?: string | null;
  saveYear?: string | null;
  name: string;
  priceMonth: number;
  priceYear: number;
  setupFee: string;
  planFeatureId: string;
  userLimit: number;
  branchLimit?: number | null;
  subtitle?: string | null;
  duration?: string | null;
  isPopular: boolean;
}

export function subscriptionPlanFromMap(map: Record<string, unknown>, id: string): SubscriptionPlan {
  const parseNum = (v: unknown, def = 0) => {
    if (typeof v === "number") return v;
    if (typeof v === "string") {
      const cleaned = v.replace(/[^\d.]/g, "");
      const n = Number(cleaned);
      return Number.isFinite(n) && cleaned !== "" ? n : def;
    }
    return def;
  };
  const parseIntVal = (v: unknown, def = 5) => {
    if (typeof v === "number") return Math.trunc(v);
    if (typeof v === "string") {
      const cleaned = v.replace(/[^\d]/g, "");
      const n = parseInt(cleaned, 10);
      return Number.isFinite(n) ? n : def;
    }
    return def;
  };
  const rawFeat = map.plan_feature_id ?? map.plan_features_id ?? map.feature_id ?? map.planFeatureId;
  const featureId =
    rawFeat && typeof rawFeat === "object" && "id" in rawFeat
      ? String((rawFeat as { id: string }).id)
      : String(rawFeat ?? "");
  return {
    id,
    saveMonth: (map.saveMonth ?? map.save_month ?? map.annual_save)?.toString() ?? null,
    saveYear: (map.saveYear ?? map.save_year)?.toString() ?? null,
    name: String(map.name ?? map.title ?? id),
    priceMonth: parseNum(map.priceMonth ?? map.price_month ?? map.price, 0),
    priceYear: parseNum(map.priceYear ?? map.price_year, 0),
    setupFee: String(map.setup_fee ?? map.setupFee ?? "0").trim(),
    planFeatureId: featureId || id,
    userLimit: parseIntVal(map.user_limit ?? map.user_limt ?? map.userLimit, 5),
    branchLimit: map.branch_limit !== undefined ? parseIntVal(map.branch_limit, 1) : null,
    subtitle: (map.subtitle ?? map.description)?.toString() ?? null,
    duration: map.duration?.toString() ?? null,
    isPopular: Boolean(map.is_popular ?? map.isPopular ?? map.popular ?? false),
  };
}

export interface PlanFeature {
  id: string;
  en: string[];
  km: string[];
}

export function planFeatureFromMap(map: Record<string, unknown>, id: string): PlanFeature {
  return {
    id,
    en: Array.isArray(map.en) ? map.en.map(String) : Array.isArray(map.features) ? map.features.map(String) : [],
    km: Array.isArray(map.km) ? map.km.map(String) : [],
  };
}

export interface AboutSystems {
  id?: string;
  attVideoUrl: string;
  email: string;
  facebook: string;
  groupVideoUrl: string;
  joinVideoUrl: string;
  location: string;
  primaryPhone: string;
  promotVideoUrl: Record<string, string>;
  requestVideoUrl: string;
  scheduleVideoUrl: string;
  secondPhone: string;
  telegram: string;
}

export const DEFAULT_ABOUT_SYSTEMS: AboutSystems = {
  attVideoUrl: "https://youtu.be/CbIfwUbxCnA?si=iWxpL7N3QIqt2YNW",
  email: "mailto:chomnenhpos@gmail.com",
  facebook: "https://www.facebook.com/share/1DAEJf17MR/",
  groupVideoUrl: "https://youtu.be/CbIfwUbxCnA?si=iWxpL7N3QIqt2YNW",
  joinVideoUrl: "https://youtu.be/CbIfwUbxCnA?si=iWxpL7N3QIqt2YNW",
  location: "https://maps.app.goo.gl/HBQhrdPRQYfH9io16",
  primaryPhone: "+85517300242",
  promotVideoUrl: { Tutorial: "https://youtu.be/CbIfwUbxCnA?si=iWxpL7N3QIqt2YNW" },
  requestVideoUrl: "https://youtu.be/CbIfwUbxCnA?si=iWxpL7N3QIqt2YNW",
  scheduleVideoUrl: "https://youtu.be/CbIfwUbxCnA?si=iWxpL7N3QIqt2YNW",
  secondPhone: "+8556940142",
  telegram: "https://t.me/chomnenh_support",
};

export function aboutSystemsFromMap(map: Record<string, unknown>, id?: string): AboutSystems {
  const str = (v: unknown, def: string) => (typeof v === "string" && v ? v : def);
  const rawVideos = map.promot_video_url ?? map.promotVideoUrl ?? map.promote_video_url;
  let promotVideoUrl: Record<string, string> = DEFAULT_ABOUT_SYSTEMS.promotVideoUrl;
  if (rawVideos && typeof rawVideos === "object" && !Array.isArray(rawVideos)) {
    promotVideoUrl = Object.fromEntries(
      Object.entries(rawVideos as Record<string, unknown>).map(([k, v]) => [k, String(v ?? "")]),
    );
  } else if (typeof rawVideos === "string" && rawVideos) {
    promotVideoUrl = { Tutorial: rawVideos };
  }
  return {
    id,
    attVideoUrl: str(map.att_video_url ?? map.attVideoUrl, DEFAULT_ABOUT_SYSTEMS.attVideoUrl),
    email: str(map.email, DEFAULT_ABOUT_SYSTEMS.email),
    facebook: str(map.facebook, DEFAULT_ABOUT_SYSTEMS.facebook),
    groupVideoUrl: str(map.group_video_url ?? map.groupVideoUrl, DEFAULT_ABOUT_SYSTEMS.groupVideoUrl),
    joinVideoUrl: str(map.join_video_url ?? map.joinVideoUrl, DEFAULT_ABOUT_SYSTEMS.joinVideoUrl),
    location: str(map.location, DEFAULT_ABOUT_SYSTEMS.location),
    primaryPhone: str(map.primary_phone ?? map.primaryPhone, DEFAULT_ABOUT_SYSTEMS.primaryPhone),
    promotVideoUrl,
    requestVideoUrl: str(map.request_video_url ?? map.requestVideoUrl, DEFAULT_ABOUT_SYSTEMS.requestVideoUrl),
    scheduleVideoUrl: str(map.schedule_video_url ?? map.scheduleVideoUrl, DEFAULT_ABOUT_SYSTEMS.scheduleVideoUrl),
    secondPhone: str(map.second_phone ?? map.secondPhone, DEFAULT_ABOUT_SYSTEMS.secondPhone),
    telegram: str(map.telegram, DEFAULT_ABOUT_SYSTEMS.telegram),
  };
}

export interface ShiftSwapParty {
  dayName: string;
  start: string;
  end: string;
  dailyId?: string | null;
  shiftId?: string | null;
  timeId?: string | null;
}

export interface ShiftSwap {
  id: string;
  companyId: string;
  branchId?: string | null;
  /** change = one employee works their shift at another time. */
  type: "swap" | "cover" | "change";
  status: string;
  requesterName: string;
  targetName: string;
  requesterEic?: string | null;
  targetEic?: string | null;
  requesterUserId?: string | null;
  targetUserId?: string | null;
  requesterShift?: ShiftSwapParty | null;
  targetShift?: ShiftSwapParty | null;
  /** change: the time the shift moves to on these dates. */
  newShift?: ShiftSwapParty | null;
  dates: string[];
  startDate?: string | null;
  reason?: string | null;
  note?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function shiftSwapFromMap(map: Record<string, unknown>, id: string): ShiftSwap {
  const parseParty = (raw: unknown): ShiftSwapParty | null => {
    if (!raw || typeof raw !== "object") return null;
    const obj = raw as Record<string, unknown>;
    return {
      dayName: String(obj.day_name ?? obj.dayName ?? ""),
      start: String(obj.start ?? ""),
      end: String(obj.end ?? ""),
      dailyId: (obj.daily_id ?? obj.dailyId)?.toString() ?? null,
      shiftId: (obj.shift_id ?? obj.shiftId)?.toString() ?? null,
      timeId: (obj.time_id ?? obj.timeId)?.toString() ?? null,
    };
  };
  return {
    id,
    companyId: String(map.company_id ?? map.companyId ?? ""),
    branchId: (map.branch_id ?? map.branchId)?.toString() ?? null,
    type: map.type === "swap" ? "swap" : map.type === "change" ? "change" : "cover",
    status: String(map.status ?? "pending_owner"),
    requesterName: String(map.requester_name ?? map.requesterName ?? ""),
    targetName: String(map.target_name ?? map.targetName ?? ""),
    requesterEic: (map.requester_eic ?? map.requesterEic)?.toString() ?? null,
    targetEic: (map.target_eic ?? map.targetEic)?.toString() ?? null,
    requesterUserId: (map.requester_user_id ?? map.requesterUserId) as string | null | undefined,
    targetUserId: (map.target_user_id ?? map.targetUserId) as string | null | undefined,
    requesterShift: parseParty(map.requester_shift ?? map.requesterShift),
    targetShift: parseParty(map.target_shift ?? map.targetShift),
    newShift: parseParty(map.new_shift ?? map.newShift),
    dates: Array.isArray(map.dates) ? map.dates.map((d) => String(d ?? "")).filter(Boolean) : [],
    startDate: (map.start_date ?? map.startDate)?.toString() ?? null,
    reason: map.reason?.toString() ?? null,
    note: (map.owner_note ?? map.note)?.toString() ?? null,
    createdAt: parseFirestoreDate(map.created_at),
    updatedAt: parseFirestoreDate(map.updated_at),
  };
}

export interface UserSettings {
  darkModeEnabled: boolean;
  notificationEnabled: boolean;
  topEmployeeEnabled: boolean;
  language: string;
  companyId?: string | null;
}

export function userSettingsFromMap(map: Record<string, unknown>): UserSettings {
  return {
    darkModeEnabled: Boolean(map.darkModeEnabled ?? map.dark_mode_enabled ?? false),
    notificationEnabled: Boolean(map.notificationEnabled ?? map.notification_enabled ?? true),
    topEmployeeEnabled: Boolean(map.topEmployeeEnabled ?? map.top_employee_enabled ?? map.topEmployee ?? true),
    language: String(map.language ?? "English"),
    companyId: (map.company_id ?? map.companyId) as string | null | undefined,
  };
}
