import { describe, expect, it } from "vitest";
import { doTimeSlotsOverlap, minutesBetweenTimes } from "@/lib/utils/time";
import {
  calculateAbsentRangeRecords,
  isDateWithinEmploymentBounds,
} from "@/lib/domain/reports";
import { normalizeRequestType } from "@/lib/firebase/repositories/request";
import type { DailySchedule, Employee, Shift, TimeSchedule } from "@/types/models";

describe("overnight schedule math & overlap detection", () => {
  it("computes overnight shift minutes accurately", () => {
    expect(minutesBetweenTimes("22:00", "06:00")).toBe(480);
    expect(minutesBetweenTimes("08:00 AM", "05:00 PM")).toBe(540);
  });

  it("detects overlapping shifts including overnight ranges", () => {
    expect(doTimeSlotsOverlap("08:00", "12:00", "11:30", "17:00")).toBe(true);
    expect(doTimeSlotsOverlap("08:00", "12:00", "13:00", "17:00")).toBe(false);
    expect(doTimeSlotsOverlap("22:00", "06:00", "05:00", "09:00")).toBe(true);
    expect(doTimeSlotsOverlap("22:00", "06:00", "08:00", "17:00")).toBe(false);
  });
});

describe("employment bounds, absent ranges & request type normalization", () => {
  const emp: Employee = {
    id: "eic-1",
    isActive: true,
    isDeleted: false,
    companyId: "comp-1",
    userId: "user-1",
    startWorkDate: new Date(2026, 4, 10),
    endWorkDate: new Date(2026, 4, 12),
  };

  it("checks startWorkDate and endWorkDate employment bounds inclusively", () => {
    expect(isDateWithinEmploymentBounds(emp, new Date(2026, 4, 9))).toBe(false);
    expect(isDateWithinEmploymentBounds(emp, new Date(2026, 4, 10))).toBe(true);
    expect(isDateWithinEmploymentBounds(emp, new Date(2026, 4, 12))).toBe(true);
    expect(isDateWithinEmploymentBounds(emp, new Date(2026, 4, 13))).toBe(false);
  });

  it("calculates absent range records respecting employment bounds", () => {
    const timeSlot: TimeSchedule = {
      id: "ts-1",
      startTime: "08:00",
      endTime: "17:00",
    };
    const daily: DailySchedule = {
      id: "ds-1",
      dayName: "Monday",
      employeeInCompanyId: "eic-1",
      companyId: "comp-1",
    };
    const shift: Shift = {
      id: "sh-1",
      dailyId: "ds-1",
      timeId: "ts-1",
    };
    // 2026-05-11 is a Monday and within [2026-05-10, 2026-05-12]
    const records = calculateAbsentRangeRecords({
      startDate: new Date(2026, 4, 11),
      endDate: new Date(2026, 4, 11),
      employees: [{ employee: emp, profile: null }],
      attendances: [],
      requests: [],
      dailySchedules: [daily],
      shifts: [shift],
      timeSchedules: [timeSlot],
      departments: [],
      positions: [],
      holidays: [],
      now: new Date(2026, 4, 15),
    });
    expect(records.length).toBe(1);
    expect(records[0].absentCount).toBe(1);
  });

  it("normalizes request types consistently", () => {
    expect(normalizeRequestType("overtime")).toBe("over_time");
    expect(normalizeRequestType("Over_Time")).toBe("over_time");
    expect(normalizeRequestType("outOfOffice")).toBe("out_of_office");
    expect(normalizeRequestType("ooo")).toBe("out_of_office");
    expect(normalizeRequestType("annual_leave")).toBe("leave");
  });
});
