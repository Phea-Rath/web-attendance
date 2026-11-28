import { describe, expect, it } from "vitest";
import { buildDeviceCollisionAnalysis, isValidDeviceCode } from "../loginDevices";
import type { Attendance, LoginDevice } from "@/types/models";

describe("loginDevices multi-user collision engine", () => {
  it("validates device codes properly", () => {
    expect(isValidDeviceCode("IPHONE-15-XYZ")).toBe(true);
    expect(isValidDeviceCode("unknown")).toBe(false);
    expect(isValidDeviceCode(null)).toBe(false);
    expect(isValidDeviceCode("   ")).toBe(false);
  });

  it("flags two users sharing the same currentDeviceCode and counts unique shared devices", () => {
    const now = new Date(2026, 10, 28, 12, 0, 0);
    const devices: LoginDevice[] = [
      {
        id: "d1",
        userId: "u1",
        currentDeviceCode: "DEV-SHARED",
        currentDeviceName: "iPhone 15",
        loginAt: now,
      },
      {
        id: "d2",
        userId: "u2",
        currentDeviceCode: "DEV-SHARED",
        currentDeviceName: "iPhone 15",
        loginAt: now,
      },
      {
        id: "d3",
        userId: "u3",
        currentDeviceCode: "DEV-SOLO",
        oldDeviceCode: "DEV-OLD",
        currentDeviceName: "Pixel 9",
        loginAt: new Date(2026, 10, 20, 9, 0, 0),
      },
    ];

    const summary = buildDeviceCollisionAnalysis({
      devices,
      attendances: [],
      allowedUserIds: ["u1", "u2", "u3"],
      now,
    });

    expect(summary.sharedDeviceConflictsCount).toBe(2);
    expect(summary.sharedDevicesCount).toBe(1);
    expect(summary.changedDevicesCount).toBe(1);
    expect(summary.todayLoginsCount).toBe(2);
    const u1 = summary.analyzedDevices.find((d) => d.device.userId === "u1");
    expect(u1?.isSameDeviceConflict).toBe(true);
    expect(u1?.conflictingUserIds).toEqual(["u2"]);
  });

  it("flags multi-employee attendance scans sharing the same device on the same day", () => {
    const now = new Date(2026, 10, 28, 14, 0, 0);
    const atts: Attendance[] = [
      {
        id: "a1",
        userId: "u1",
        currentDeviceCode: "PHONE-A",
        timeIn: new Date(2026, 10, 28, 8, 5, 0),
        isOffline: false,
        isApproved: false,
        isApprovedIn: false,
        isApprovedOut: false,
      },
      {
        id: "a2",
        userId: "u2",
        currentDeviceCode: "PHONE-A",
        timeIn: new Date(2026, 10, 28, 8, 6, 0),
        isOffline: false,
        isApproved: false,
        isApprovedIn: false,
        isApprovedOut: false,
      },
      {
        id: "a3",
        userId: "u1",
        currentDeviceCode: "PHONE-A",
        timeIn: new Date(2026, 10, 27, 8, 0, 0),
        isOffline: false,
        isApproved: false,
        isApprovedIn: false,
        isApprovedOut: false,
      },
    ];

    const summary = buildDeviceCollisionAnalysis({
      devices: [],
      attendances: atts,
      allowedUserIds: ["u1", "u2"],
      now,
    });

    expect(summary.conflictingScansCount).toBe(2);
    expect(summary.sharedScanDevicesTodayCount).toBe(1);
  });
});
