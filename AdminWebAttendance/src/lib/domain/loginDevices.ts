import type { Attendance, LoginDevice } from "@/types/models";
import { isSameDay, toYmd } from "@/lib/utils/time";

export interface AnalyzedLoginDevice {
  device: LoginDevice;
  isSameDeviceConflict: boolean;
  hasDeviceChanged: boolean;
  isTodayLogin: boolean;
  conflictingUserIds: string[];
}

export interface SharedAttendanceScanRecord {
  attendance: Attendance;
  deviceCode: string;
  dateYmd: string;
  isTodayScan: boolean;
  isSameDeviceConflict: boolean;
  conflictingUserIds: string[];
}

export interface DeviceCollisionSummary {
  analyzedDevices: AnalyzedLoginDevice[];
  sharedDeviceConflictsCount: number;
  sharedDevicesCount: number;
  changedDevicesCount: number;
  todayLoginsCount: number;
  analyzedScans: SharedAttendanceScanRecord[];
  conflictingScansCount: number;
  sharedScanDevicesTodayCount: number;
}

const INVALID_DEVICE_CODES = new Set(["", "unknown", "null", "undefined", "none", "n/a"]);

export function isValidDeviceCode(code?: string | null): boolean {
  const cleaned = (code ?? "").trim().toLowerCase();
  return !INVALID_DEVICE_CODES.has(cleaned);
}

/**
 * Computes multi-user shared device collisions across login_devices and 90-day attendance scans,
 * matching Flutter's LoginDeviceHistoryController collision model.
 */
export function buildDeviceCollisionAnalysis(params: {
  devices: LoginDevice[];
  attendances: Attendance[];
  allowedUserIds: string[];
  now?: Date;
}): DeviceCollisionSummary {
  const { devices, attendances, allowedUserIds, now = new Date() } = params;
  const allowedSet = new Set(allowedUserIds.filter(Boolean));
  const cutoffMs = now.getTime() - 90 * 24 * 60 * 60 * 1000;

  // Keep latest record per userId when duplicates exist
  const latestPerUser = new Map<string, LoginDevice>();
  for (const d of devices) {
    if (!d.userId || (allowedSet.size > 0 && !allowedSet.has(d.userId))) continue;
    const prev = latestPerUser.get(d.userId);
    if (!prev || (d.loginAt?.getTime() ?? 0) >= (prev.loginAt?.getTime() ?? 0)) {
      latestPerUser.set(d.userId, d);
    }
  }

  const dedupedDevices = Array.from(latestPerUser.values()).sort(
    (a, b) => (b.loginAt?.getTime() ?? 0) - (a.loginAt?.getTime() ?? 0),
  );

  const deviceToUsers = new Map<string, Set<string>>();
  for (const d of dedupedDevices) {
    if (!d.userId || !isValidDeviceCode(d.currentDeviceCode)) continue;
    const code = d.currentDeviceCode!.trim();
    if (!deviceToUsers.has(code)) deviceToUsers.set(code, new Set());
    deviceToUsers.get(code)!.add(d.userId);
  }

  const sharedDeviceCodes = new Set<string>();
  const analyzedDevices: AnalyzedLoginDevice[] = dedupedDevices.map((d) => {
    const code = d.currentDeviceCode?.trim() ?? "";
    const users = code ? deviceToUsers.get(code) : undefined;
    const conflictingUserIds = users
      ? Array.from(users).filter((uid) => uid !== d.userId)
      : [];
    const isSameDeviceConflict = conflictingUserIds.length > 0;
    if (isSameDeviceConflict && code) sharedDeviceCodes.add(code);

    const hasDeviceChanged = Boolean(
      isValidDeviceCode(d.oldDeviceCode) &&
        isValidDeviceCode(d.currentDeviceCode) &&
        d.oldDeviceCode!.trim() !== d.currentDeviceCode!.trim(),
    );
    const isTodayLogin = isSameDay(d.loginAt, now);

    return {
      device: d,
      isSameDeviceConflict,
      hasDeviceChanged,
      isTodayLogin,
      conflictingUserIds,
    };
  });

  // Same-day attendance scan collisions within last 90 days
  const recentScans = attendances.filter((a) => {
    const ref = a.timeIn ?? a.createdAt;
    if (!ref || ref.getTime() < cutoffMs) return false;
    if (!a.userId || !isValidDeviceCode(a.currentDeviceCode)) return false;
    if (allowedSet.size > 0 && !allowedSet.has(a.userId)) return false;
    return true;
  });

  const deviceDateToUsers = new Map<string, Set<string>>();
  for (const a of recentScans) {
    const ref = (a.timeIn ?? a.createdAt)!;
    const key = `${a.currentDeviceCode!.trim()}__${toYmd(ref)}`;
    if (!deviceDateToUsers.has(key)) deviceDateToUsers.set(key, new Set());
    deviceDateToUsers.get(key)!.add(a.userId!);
  }

  const todayYmd = toYmd(now);
  const sharedScanDevicesToday = new Set<string>();

  const analyzedScans: SharedAttendanceScanRecord[] = recentScans
    .map((a) => {
      const ref = (a.timeIn ?? a.createdAt)!;
      const code = a.currentDeviceCode!.trim();
      const dateYmd = toYmd(ref);
      const users = deviceDateToUsers.get(`${code}__${dateYmd}`);
      const conflictingUserIds = users
        ? Array.from(users).filter((uid) => uid !== a.userId)
        : [];
      const isSameDeviceConflict = conflictingUserIds.length > 0;
      const isTodayScan = dateYmd === todayYmd;
      if (isSameDeviceConflict && isTodayScan) {
        sharedScanDevicesToday.add(code);
      }
      return {
        attendance: a,
        deviceCode: code,
        dateYmd,
        isTodayScan,
        isSameDeviceConflict,
        conflictingUserIds,
      };
    })
    .sort(
      (a, b) =>
        (b.attendance.timeIn?.getTime() ?? b.attendance.createdAt?.getTime() ?? 0) -
        (a.attendance.timeIn?.getTime() ?? a.attendance.createdAt?.getTime() ?? 0),
    );

  return {
    analyzedDevices,
    sharedDeviceConflictsCount: analyzedDevices.filter((x) => x.isSameDeviceConflict).length,
    sharedDevicesCount: sharedDeviceCodes.size,
    changedDevicesCount: analyzedDevices.filter((x) => x.hasDeviceChanged).length,
    todayLoginsCount: analyzedDevices.filter((x) => x.isTodayLogin).length,
    analyzedScans,
    conflictingScansCount: analyzedScans.filter((x) => x.isSameDeviceConflict).length,
    sharedScanDevicesTodayCount: sharedScanDevicesToday.size,
  };
}
