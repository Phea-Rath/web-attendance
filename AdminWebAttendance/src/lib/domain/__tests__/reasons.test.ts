import { describe, expect, it } from "vitest";
import {
  computeCheckInVariance,
  computeCheckOutVariance,
  resolveAttendanceReasons,
  resolveAttendanceTimeSchedule,
} from "../reasons";
import { indexScheduleOverrides } from "../reports";
import type {
  Attendance,
  AttendanceRequest,
  DailySchedule,
  Shift,
  TimeSchedule,
} from "@/types/models";
import { scheduleOverrideFromMap } from "@/types/models";

describe("attendance reasons timing helpers", () => {
  it("computes late and early arrival minutes against shift start", () => {
    const lateIn = new Date(2026, 10, 28, 8, 25, 0);
    expect(computeCheckInVariance(lateIn, "08:00 AM")).toEqual({
      kind: "late",
      minutes: 25,
    });

    const earlyIn = new Date(2026, 10, 28, 7, 45, 0);
    expect(computeCheckInVariance(earlyIn, "08:00 AM")).toEqual({
      kind: "earlyIn",
      minutes: 15,
    });

    const onTimeIn = new Date(2026, 10, 28, 8, 0, 30);
    expect(computeCheckInVariance(onTimeIn, "08:00 AM")).toEqual({
      kind: "onTime",
      minutes: 0,
    });
  });

  it("computes early leave and overtime minutes against shift end", () => {
    const earlyOut = new Date(2026, 10, 28, 16, 40, 0);
    expect(computeCheckOutVariance(earlyOut, "05:00 PM")).toEqual({
      kind: "earlyOut",
      minutes: 20,
    });

    const otOut = new Date(2026, 10, 28, 17, 35, 0);
    expect(computeCheckOutVariance(otOut, "05:00 PM")).toEqual({
      kind: "overtime",
      minutes: 35,
    });
  });

  it("resolves check-in / check-out reasons and schedule linkage", () => {
    const slot: TimeSchedule = {
      id: "t1",
      startTime: "08:00 AM",
      endTime: "05:00 PM",
    };
    const shift: Shift = {
      id: "s1",
      timeId: "t1",
    };
    const attendance: Attendance = {
      id: "a1",
      shiftId: "s1",
      reasonIn: "Traffic jam on Monivong",
      reasonOut: "Doctor appointment",
      isOffline: false,
      isApproved: false,
      isApprovedIn: false,
      isApprovedOut: false,
    };

    expect(
      resolveAttendanceTimeSchedule({
        attendance,
        timeMap: { t1: slot },
        shiftMap: { s1: shift },
      }),
    ).toEqual(slot);

    const outReq: AttendanceRequest = {
      id: "r1",
      attendanceId: "a1",
      checkType: "out",
    };
    expect(resolveAttendanceReasons(outReq, attendance)).toEqual([
      { kind: "out", text: "Doctor appointment" },
    ]);

    const bothReq: AttendanceRequest = {
      id: "r2",
      attendanceId: "a1",
    };
    expect(resolveAttendanceReasons(bothReq, attendance)).toEqual([
      { kind: "in", text: "Traffic jam on Monivong" },
      { kind: "out", text: "Doctor appointment" },
    ]);
  });

  it("uses an approved swap to find the schedule of a covering employee", () => {
    // Monday 2026-06-01. Dara has no Monday schedule; she covers Sokha's shift.
    const slot: TimeSchedule = { id: "t1", startTime: "08:00 AM", endTime: "05:00 PM" };
    const sokhaShift: Shift = { id: "s1", dailyId: "d1", timeId: "t1" };
    const attendance: Attendance = {
      id: "a1",
      employeeInCompanyId: "eic2",
      timeIn: new Date(2026, 5, 1, 8, 10, 0),
      isOffline: false,
      isApproved: false,
      isApprovedIn: false,
      isApprovedOut: false,
    };
    const dailies: DailySchedule[] = [
      { id: "d1", employeeInCompanyId: "eic1", dayName: "Monday" } as DailySchedule,
    ];
    const base = {
      attendance,
      timeMap: { t1: slot },
      shiftMap: { s1: sokhaShift },
      dailySchedules: dailies,
      shiftsByDaily: { d1: [sokhaShift] },
    };
    expect(resolveAttendanceTimeSchedule(base)).toBeUndefined();
    const overridesByKey = indexScheduleOverrides([
      scheduleOverrideFromMap(
        {
          employee_in_company_id: "eic2",
          date: "2026-06-01",
          remove: [],
          add: [{ shift_id: "s1", time_id: "t1", for_eic: "eic1" }],
        },
        "eic2_2026-06-01",
      ),
    ]);
    expect(resolveAttendanceTimeSchedule({ ...base, overridesByKey })).toEqual(slot);
  });
});
