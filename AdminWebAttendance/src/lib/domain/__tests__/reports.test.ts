import { describe, expect, it } from "vitest";
import {
  calculateAbsentRecords,
  calculateEmployeeSummaries,
  effectiveDayShifts,
  formatCheckInOut,
} from "@/lib/domain/reports";
import {
  attendanceFromMap,
  attendanceRequestFromMap,
  branchFromMap,
  dailyScheduleFromMap,
  departmentFromMap,
  employeeFromMap,
  holidayFromMap,
  leaveDetailFromMap,
  positionFromMap,
  profileFromMap,
  requestFromMap,
  scheduleOverrideFromMap,
  shiftFromMap,
  timeRangeDetailFromMap,
  timeScheduleFromMap,
} from "@/types/models";

describe("reports & absent domain calculations", () => {
  const emp = employeeFromMap(
    {
      company_id: "c1",
      user_id: "u1",
      staff_id: "EMP-01",
      department_id: "d1",
      position_id: "p1",
      is_active: true,
      is_deleted: false,
    },
    "eic1",
  );
  const profile = profileFromMap({ user_id: "u1", name: "Sokha" }, "u1");
  const dept = departmentFromMap({ name: "Engineering" }, "d1");
  const pos = positionFromMap({ name: "Developer" }, "p1");
  const branch = branchFromMap({ company_id: "c1", name: "HQ", is_active: true }, "b1");
  const slot = timeScheduleFromMap({ start_time: "08:00 AM", end_time: "05:00 PM" }, "ts1");

  // Schedule for Monday, Tuesday, Wednesday
  const monDaily = dailyScheduleFromMap(
    { company_id: "c1", employee_in_company_id: "eic1", day_name: "Monday" },
    "ds_mon",
  );
  const tueDaily = dailyScheduleFromMap(
    { company_id: "c1", employee_in_company_id: "eic1", day_name: "Tuesday" },
    "ds_tue",
  );
  const wedDaily = dailyScheduleFromMap(
    { company_id: "c1", employee_in_company_id: "eic1", day_name: "Wednesday" },
    "ds_wed",
  );

  const shifts = [
    shiftFromMap({ daily_id: "ds_mon", time_id: "ts1" }, "sh_mon"),
    shiftFromMap({ daily_id: "ds_tue", time_id: "ts1" }, "sh_tue"),
    shiftFromMap({ daily_id: "ds_wed", time_id: "ts1" }, "sh_wed"),
  ];

  it("computes present, late minutes, OT hours, and skips absences on holidays", () => {
    // 2026-06-01 Mon (late 15m), 2026-06-02 Tue (holiday - absent waived), 2026-06-03 Wed (absent)
    const start = new Date(2026, 5, 1, 0, 0, 0);
    const end = new Date(2026, 5, 3, 23, 59, 59);
    const now = new Date(2026, 5, 4, 10, 0, 0);

    const attMon = attendanceFromMap(
      {
        company_id: "c1",
        employee_in_company_id: "eic1",
        branch_id: "b1",
        shift_id: "sh_mon",
        time_id: "ts1",
        status_in: "late",
        status_out: "On Time",
        time_in: new Date(2026, 5, 1, 8, 15, 0),
        time_out: new Date(2026, 5, 1, 17, 0, 0),
        created_at: new Date(2026, 5, 1, 8, 15, 0),
      },
      "a1",
    );

    const tueHoliday = holidayFromMap(
      {
        company_id: "c1",
        holiday_name: "Royal Day",
        type: "holiday",
        start_date: new Date(2026, 5, 2, 0, 0, 0),
        end_date: new Date(2026, 5, 2, 23, 59, 59),
      },
      "h1",
    );

    const otReq = requestFromMap(
      {
        employee_in_company_id: "eic1",
        type: "overTime",
        status: "approved",
        start_date: new Date(2026, 5, 1, 0, 0, 0),
        end_date: new Date(2026, 5, 1, 23, 59, 59),
      },
      "r_ot",
    );
    const otRange = timeRangeDetailFromMap(
      {
        request_id: "r_ot",
        day_name: "Monday",
        start_time: "05:30 PM",
        end_time: "07:30 PM",
      },
      "tr1",
    );

    const summaries = calculateEmployeeSummaries({
      startDate: start,
      endDate: end,
      employees: [emp],
      profilesByUserId: { u1: profile },
      attendances: [attMon],
      requests: [otReq],
      timeRangeDetails: [otRange],
      dailySchedules: [monDaily, tueDaily, wedDaily],
      shifts,
      timeSchedules: [slot],
      holidays: [tueHoliday],
      branches: [branch],
      departments: [dept],
      positions: [pos],
      now,
    });

    expect(summaries).toHaveLength(1);
    const s = summaries[0];
    expect(s.name).toBe("Sokha");
    expect(s.presentDays).toBe(1);
    expect(s.lateCount).toBe(1);
    expect(s.lateMinutes).toBe(15);
    expect(s.absentCount).toBe(1); // Only Wednesday; Tuesday is holiday
    expect(s.otHours).toBe(2);
    expect(s.totalWorkedHours).toBe(8.75);
  });

  it("identifies absent and on-leave employees cleanly", () => {
    const wed = new Date(2026, 5, 3, 12, 0, 0);
    const absents = calculateAbsentRecords({
      date: wed,
      employees: [{ employee: emp, profile }],
      attendances: [],
      requests: [],
      dailySchedules: [wedDaily],
      shifts,
      timeSchedules: [slot],
      holidays: [],
      departments: [dept],
      positions: [pos],
    });
    expect(absents).toHaveLength(1);
    expect(absents[0].status).toBe("Absent");
    expect(formatCheckInOut(null, null)).toBe("--:--");
  });

  it("applies 5m grace, attendance request penalty waiver, >=10m unapproved leave deduction, fractional leaves, and >=60m OT floor", () => {
    // 2026-06-08 Mon (4m late -> on time, 10m early in -> earlyTimes: 1, earlyMinutes: 10),
    // 2026-06-09 Tue (24m late unapproved -> >=10m deducts 24/480 = 0.05 leave),
    // 2026-06-10 Wed (approved 1-of-2 shift leave = 0.5 day + 90m OT -> floor(90/60) = 1h)
    const start = new Date(2026, 5, 8, 0, 0, 0);
    const end = new Date(2026, 5, 10, 23, 59, 59);
    const now = new Date(2026, 5, 11, 10, 0, 0);

    const morningSlot = timeScheduleFromMap(
      { start_time: "08:00 AM", end_time: "12:00 PM" },
      "ts_am",
    );
    const afternoonSlot = timeScheduleFromMap(
      { start_time: "01:00 PM", end_time: "05:00 PM" },
      "ts_pm",
    );

    const wedShifts = [
      shiftFromMap({ daily_id: "ds_wed", time_id: "ts_am" }, "sh_wed_am"),
      shiftFromMap({ daily_id: "ds_wed", time_id: "ts_pm" }, "sh_wed_pm"),
    ];

    const attMonGrace = attendanceFromMap(
      {
        company_id: "c1",
        employee_in_company_id: "eic1",
        shift_id: "sh_mon",
        time_id: "ts1",
        time_in: new Date(2026, 5, 8, 8, 4, 0),
        time_out: new Date(2026, 5, 8, 17, 0, 0),
        created_at: new Date(2026, 5, 8, 8, 4, 0),
      },
      "a_grace",
    );

    const attTueUnapproved = attendanceFromMap(
      {
        company_id: "c1",
        employee_in_company_id: "eic1",
        shift_id: "sh_tue",
        time_id: "ts1",
        status_in: "late",
        time_in: new Date(2026, 5, 9, 8, 24, 0),
        time_out: new Date(2026, 5, 9, 17, 0, 0),
        created_at: new Date(2026, 5, 9, 8, 24, 0),
      },
      "a_late_unapproved",
    );

    const attWedAmOnly = attendanceFromMap(
      {
        company_id: "c1",
        employee_in_company_id: "eic1",
        shift_id: "sh_wed_am",
        time_id: "ts_am",
        time_in: new Date(2026, 5, 10, 7, 50, 0), // 10m early
        time_out: new Date(2026, 5, 10, 12, 0, 0),
        created_at: new Date(2026, 5, 10, 7, 50, 0),
      },
      "a_wed_am",
    );

    const leaveWedPm = requestFromMap(
      {
        employee_in_company_id: "eic1",
        type: "leave",
        status: "approved",
        start_date: new Date(2026, 5, 10, 0, 0, 0),
        end_date: new Date(2026, 5, 10, 23, 59, 59),
      },
      "r_leave_half",
    );
    const leaveDetailPm = leaveDetailFromMap(
      {
        request_id: "r_leave_half",
        day_name: "Wednesday",
        shift_ids: ["sh_wed_pm"],
        leave_type: "Annual",
      },
      "ld_1",
    );

    const ot90Req = requestFromMap(
      {
        employee_in_company_id: "eic1",
        type: "over_time",
        status: "approved",
        start_date: new Date(2026, 5, 10, 0, 0, 0),
        end_date: new Date(2026, 5, 10, 23, 59, 59),
      },
      "r_ot_90",
    );
    const ot90Range = timeRangeDetailFromMap(
      {
        request_id: "r_ot_90",
        day_name: "Wednesday",
        start_time: "05:00 PM",
        end_time: "06:30 PM",
      },
      "tr_90",
    );

    const waivedReq = attendanceRequestFromMap(
      { attendance_id: "a_grace", check_type: "in", status: "approved" },
      "ar_1",
    );

    const summaries = calculateEmployeeSummaries({
      startDate: start,
      endDate: end,
      employees: [emp],
      profilesByUserId: { u1: profile },
      attendances: [attMonGrace, attTueUnapproved, attWedAmOnly],
      requests: [leaveWedPm, ot90Req],
      leaveDetails: [leaveDetailPm],
      attendanceRequests: [waivedReq],
      timeRangeDetails: [ot90Range],
      dailySchedules: [monDaily, tueDaily, wedDaily],
      shifts: [
        shiftFromMap({ daily_id: "ds_mon", time_id: "ts1" }, "sh_mon"),
        shiftFromMap({ daily_id: "ds_tue", time_id: "ts1" }, "sh_tue"),
        ...wedShifts,
      ],
      timeSchedules: [slot, morningSlot, afternoonSlot],
      holidays: [],
      branches: [branch],
      departments: [dept],
      positions: [pos],
      now,
    });

    const s = summaries[0];
    expect(s.workingDays).toBe(3);
    expect(s.lateCount).toBe(1); // Mon 4m < 5m grace
    expect(s.lateMinutes).toBe(24);
    expect(s.earlyTimes).toBe(1);
    expect(s.earlyMinutes).toBe(10);
    // 0.5 (half-day) + 24 / 540 (Tuesday has no working_hour: its 9-hour shift)
    expect(s.leaveCount).toBe(0.544);
    expect(s.otHours).toBe(1); // floor(90/60)
    expect(s.absentCount).toBe(0);
  });

  describe("approved shift swaps (schedule_overrides)", () => {
    // 2026-06-01 (Mon): Sokha's Monday shift is covered by Dara, who has no
    // Monday schedule of their own.
    const dara = employeeFromMap(
      { company_id: "c1", user_id: "u2", staff_id: "EMP-02", is_active: true },
      "eic2",
    );
    const daraProfile = profileFromMap({ user_id: "u2", name: "Dara" }, "u2");
    const overrides = [
      scheduleOverrideFromMap(
        {
          company_id: "c1",
          employee_in_company_id: "eic1",
          date: "2026-06-01",
          remove: ["sh_mon"],
          add: [],
        },
        "eic1_2026-06-01",
      ),
      scheduleOverrideFromMap(
        {
          company_id: "c1",
          employee_in_company_id: "eic2",
          date: "2026-06-01",
          remove: [],
          add: [{ shift_id: "sh_mon", time_id: "ts1", for_eic: "eic1", swap_id: "w1" }],
        },
        "eic2_2026-06-01",
      ),
    ];
    const day = new Date(2026, 5, 1, 0, 0, 0);
    const dayEnd = new Date(2026, 5, 1, 23, 59, 59);
    const now = new Date(2026, 5, 2, 10, 0, 0);
    const daraScan = attendanceFromMap(
      {
        company_id: "c1",
        employee_in_company_id: "eic2",
        shift_id: "sh_mon",
        time_id: "ts1",
        time_in: new Date(2026, 5, 1, 8, 20, 0),
        time_out: new Date(2026, 5, 1, 17, 0, 0),
        created_at: new Date(2026, 5, 1, 8, 20, 0),
      },
      "a_dara",
    );
    const base = {
      startDate: day,
      endDate: dayEnd,
      employees: [emp, dara],
      profilesByUserId: { u1: profile, u2: daraProfile },
      requests: [],
      timeRangeDetails: [],
      dailySchedules: [monDaily],
      shifts,
      timeSchedules: [slot],
      holidays: [],
      branches: [branch],
      departments: [dept],
      positions: [pos],
      now,
    };

    it("moves the shift from the covered employee to the one covering", () => {
      const [sokha, daraSummary] = calculateEmployeeSummaries({
        ...base,
        attendances: [daraScan],
        scheduleOverrides: overrides,
      });
      expect(sokha.scheduledShiftsCount).toBe(0);
      expect(sokha.absentCount).toBe(0);
      expect(sokha.workingDays).toBe(0);

      expect(daraSummary.scheduledShiftsCount).toBe(1);
      expect(daraSummary.scheduledHours).toBe(9);
      expect(daraSummary.presentDays).toBe(1);
      expect(daraSummary.lateMinutes).toBe(20);
      expect(daraSummary.dailyLogs[0].remark).toContain("Covering Sokha");
    });

    it("counts the covering employee absent, not the covered one", () => {
      const [sokha, daraSummary] = calculateEmployeeSummaries({
        ...base,
        attendances: [],
        scheduleOverrides: overrides,
      });
      expect(sokha.absentCount).toBe(0);
      expect(daraSummary.absentCount).toBe(1);

      const absents = calculateAbsentRecords({
        date: new Date(2026, 5, 1, 12, 0, 0),
        employees: [
          { employee: emp, profile },
          { employee: dara, profile: daraProfile },
        ],
        attendances: [],
        requests: [],
        dailySchedules: [monDaily],
        shifts,
        timeSchedules: [slot],
        holidays: [],
        departments: [dept],
        positions: [pos],
        scheduleOverrides: overrides,
      });
      expect(absents.map((r) => r.employee.id)).toEqual(["eic2"]);
    });

    it("without overrides the weekly schedule is unchanged", () => {
      const [sokha, daraSummary] = calculateEmployeeSummaries({
        ...base,
        attendances: [],
      });
      expect(sokha.absentCount).toBe(1);
      expect(daraSummary.scheduledShiftsCount).toBe(0);
    });

    it("effectiveDayShifts trades both shifts in a swap", () => {
      const a = shiftFromMap({ daily_id: "dA", time_id: "t1" }, "sA");
      const b = shiftFromMap({ daily_id: "dB", time_id: "t2" }, "sB");
      const swap = scheduleOverrideFromMap(
        {
          employee_in_company_id: "eA",
          date: "2026-06-01",
          remove: ["sA"],
          add: [{ shift_id: "sB", time_id: "t2", for_eic: "eB" }],
        },
        "eA_2026-06-01",
      );
      expect(effectiveDayShifts([a], swap, { sA: a, sB: b }).map((s) => s.id)).toEqual(["sB"]);
      expect(effectiveDayShifts([a], undefined, {}).map((s) => s.id)).toEqual(["sA"]);
      // A shift not loaded with the company's shifts still counts, by its time.
      expect(effectiveDayShifts([], swap, {})[0]).toMatchObject({ id: "sB", timeId: "t2" });
    });
  });

  it("judges a scan covering a 2-shift day like the admin app", () => {
    // Monday: 08:00 AM-05:00 PM and 08:00 PM-10:00 PM, stored evening first.
    // One scan 08:18:40 AM -> 05:09 PM for the morning shift.
    const day = dailyScheduleFromMap(
      { company_id: "c1", employee_in_company_id: "eic1", day_name: "Monday", working_hour: 11 },
      "ds_two",
    );
    const evening = timeScheduleFromMap({ start_time: "08:00 PM", end_time: "10:00 PM" }, "ts_pm");
    const twoShifts = [
      shiftFromMap({ daily_id: "ds_two", time_id: "ts_pm" }, "sh_pm"),
      shiftFromMap({ daily_id: "ds_two", time_id: "ts1" }, "sh_am"),
    ];
    const scan = attendanceFromMap(
      {
        company_id: "c1",
        employee_in_company_id: "eic1",
        shift_id: "sh_am",
        time_id: "ts1",
        time_in: new Date(2026, 5, 1, 8, 18, 40),
        time_out: new Date(2026, 5, 1, 17, 9, 0),
        created_at: new Date(2026, 5, 1, 8, 18, 40),
      },
      "a_two",
    );
    const [s] = calculateEmployeeSummaries({
      startDate: new Date(2026, 5, 1, 0, 0, 0),
      endDate: new Date(2026, 5, 1, 23, 59, 59),
      employees: [emp],
      profilesByUserId: { u1: profile },
      attendances: [scan],
      requests: [],
      timeRangeDetails: [],
      dailySchedules: [day],
      shifts: twoShifts,
      timeSchedules: [slot, evening],
      holidays: [],
      branches: [branch],
      departments: [dept],
      positions: [pos],
      now: new Date(2026, 5, 2, 10, 0, 0),
    });
    // Whole minutes truncated (18m40s -> 18), against the morning shift only.
    expect(s.lateMinutes).toBe(18);
    expect(s.earlyMinutes).toBe(0);
    expect(s.earlyOutMinutes).toBe(0);
    // 18 unapproved late minutes over an 11-hour day.
    expect(s.leaveCount).toBe(0.027);
    // Late for the morning; the evening shift (after the scan out) is not covered.
    expect(s.onTimeShiftCount).toBe(0);
  });

  describe("leave days from unapproved late / early-out (owner rules 2026-11-28)", () => {
    // Monday 2026-06-01: 08:00 AM-12:00 PM and 01:00 PM-05:00 PM, no working_hour.
    const am = timeScheduleFromMap({ start_time: "08:00 AM", end_time: "12:00 PM" }, "t_am");
    const pm = timeScheduleFromMap({ start_time: "01:00 PM", end_time: "05:00 PM" }, "t_pm");
    const daily = dailyScheduleFromMap(
      { company_id: "c1", employee_in_company_id: "eic1", day_name: "Monday" },
      "d_mon",
    );
    const two = [
      shiftFromMap({ daily_id: "d_mon", time_id: "t_am" }, "s_am"),
      shiftFromMap({ daily_id: "d_mon", time_id: "t_pm" }, "s_pm"),
    ];
    const at = (h: number, m: number) => new Date(2026, 5, 1, h, m, 0);
    const scan = (id: string, shift: string, timeIn: Date, timeOut: Date, extra = {}) =>
      attendanceFromMap(
        {
          company_id: "c1",
          employee_in_company_id: "eic1",
          shift_id: shift,
          time_id: shift === "s_am" ? "t_am" : "t_pm",
          time_in: timeIn,
          time_out: timeOut,
          created_at: timeIn,
          ...extra,
        },
        id,
      );
    const run = (opts: {
      attendances: ReturnType<typeof scan>[];
      holidays?: ReturnType<typeof holidayFromMap>[];
      attendanceRequests?: ReturnType<typeof attendanceRequestFromMap>[];
      requests?: ReturnType<typeof requestFromMap>[];
    }) =>
      calculateEmployeeSummaries({
        startDate: at(0, 0),
        endDate: new Date(2026, 5, 1, 23, 59, 59),
        employees: [emp],
        profilesByUserId: { u1: profile },
        attendances: opts.attendances,
        requests: opts.requests ?? [],
        attendanceRequests: opts.attendanceRequests ?? [],
        timeRangeDetails: [],
        dailySchedules: [daily],
        shifts: two,
        timeSchedules: [am, pm],
        holidays: opts.holidays ?? [],
        branches: [branch],
        departments: [dept],
        positions: [pos],
        now: new Date(2026, 5, 2, 10, 0, 0),
      })[0];

    it("judges each late / early-out on its own from 10 minutes", () => {
      // Late 6m in both shifts: 12 minutes in the day, but neither reaches 10.
      const s = run({
        attendances: [
          scan("a1", "s_am", at(8, 6), at(12, 0)),
          scan("a2", "s_pm", at(13, 6), at(17, 0)),
        ],
      });
      expect(s.lateMinutes).toBe(12);
      expect(s.leaveCount).toBe(0);
    });

    it("divides by the day's real shift hours when there is no working_hour", () => {
      // Late 48m: 48 / (4h + 4h = 480m) = 0.1 day.
      const s = run({ attendances: [scan("a1", "s_am", at(8, 48), at(12, 0)), scan("a2", "s_pm", at(13, 0), at(17, 0))] });
      expect(s.leaveCount).toBe(0.1);
    });

    it("measures one scan over both shifts: in vs first start, out vs last end", () => {
      // In 08:00, out 04:30 PM: early-out 30 minutes against 5:00 PM.
      const s = run({ attendances: [scan("a1", "s_am", at(8, 0), at(16, 30))] });
      expect(s.earlyOutMinutes).toBe(30);
      expect(s.leaveCount).toBe(0.063); // 30 / 480
    });

    it("does not deduct on a holiday", () => {
      const holiday = holidayFromMap(
        { company_id: "c1", holiday_name: "Royal Day", type: "holiday", start_date: at(0, 0), end_date: at(23, 0) },
        "h1",
      );
      const s = run({
        attendances: [scan("a1", "s_am", at(8, 48), at(12, 0))],
        holidays: [holiday],
      });
      expect(s.lateMinutes).toBe(48);
      expect(s.leaveCount).toBe(0);
    });

    it("never counts more than one leave day in a day", () => {
      // Approved leave for the morning (0.5) + late 300m in the afternoon.
      const leave = requestFromMap(
        { employee_in_company_id: "eic1", type: "leave", status: "approved", start_date: at(0, 0), end_date: at(23, 0) },
        "r_leave",
      );
      const s = calculateEmployeeSummaries({
        startDate: at(0, 0),
        endDate: new Date(2026, 5, 1, 23, 59, 59),
        employees: [emp],
        profilesByUserId: { u1: profile },
        attendances: [scan("a2", "s_pm", at(18, 0), at(18, 30))],
        requests: [leave],
        leaveDetails: [leaveDetailFromMap({ request_id: "r_leave", day_name: "Monday", shift_ids: ["s_am"] }, "ld1")],
        timeRangeDetails: [],
        dailySchedules: [daily],
        shifts: two,
        timeSchedules: [am, pm],
        holidays: [],
        branches: [branch],
        departments: [dept],
        positions: [pos],
        now: new Date(2026, 5, 2, 10, 0, 0),
      })[0];
      expect(s.lateMinutes).toBe(300);
      expect(s.leaveCount).toBe(1);
    });

    it("waives only what was approved: in for late, out for early-out", () => {
      const both = scan("a1", "s_am", at(8, 20), at(11, 40));
      const approvedIn = attendanceRequestFromMap(
        { company_id: "c1", attendance_id: "a1", check_type: "in", status: "approved" },
        "ar1",
      );
      const s = run({ attendances: [both], attendanceRequests: [approvedIn] });
      // Late 20 approved; early-out 20 still deducts: 20 / 480.
      expect(s.leaveCount).toBe(0.042);
    });

    it("does not treat status_in on_time as an approval", () => {
      // Scanner said on_time (judged on another shift), report finds 20m late.
      const s = run({
        attendances: [scan("a1", "s_am", at(8, 20), at(12, 0), { status_in: "on_time" })],
      });
      expect(s.leaveCount).toBe(0.042);
    });
  });
});
