import ExcelJS from "exceljs";
import type { ReportEmployeeSummary } from "@/lib/domain/reports";
import type { Group, GroupAttendance } from "@/types/models";
import { buildSafeReportFilename } from "@/lib/export/pdfExport";
import { formatDateTimeDisplay } from "@/lib/utils/time";
import { triggerBlobDownload, tryNativeShare } from "@/lib/utils/webShare";

function makeExcelBlob(buffer: ArrayBuffer): Blob {
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

const NAVY_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF1A2B4C" },
};
const STRIPE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF5F7FA" },
};
const ABSENT_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFEF2F2" },
};
const LEAVE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFEFF6FF" },
};
const HOLIDAY_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFFFBEB" },
};

const CALCULATION_GUIDE_ROWS: Array<{
  metric: string;
  source: string;
  desc: string;
}> = [
  {
    metric: "Working Days (ថ្ងៃធ្វើការ)",
    source: "Schedules / Shifts",
    desc: "រាប់ថ្ងៃដែលមានកាលវិភាគវេនការងារ (hasSchedule == true) និងមិនមែនជាថ្ងៃបុណ្យ (isHoliday == false) ក្នុងចន្លោះកាលបរិច្ឆេទ។ / Scheduled non-holiday working days (plus any worked holiday).",
  },
  {
    metric: "Present On-Time (វត្តមានទាន់ពេល)",
    source: "Attendance Shifts",
    desc: "រាប់ចំនួនវេនស្កេនចូលទាន់ពេល ឬយឺតក្នុងរង្វង់អនុគ្រោះ < 5 នាទី (< 5m grace) និងមិនមែន Leave ។ / Shifts with arrival before +5m grace period.",
  },
  {
    metric: "Absent Days (ថ្ងៃអវត្តមាន)",
    source: "Attendance & Leaves",
    desc: "បូកសរុបថ្ងៃអតីតកាលដែលមានកាលវិភាគ តែគ្មានការស្កេន គ្មានច្បាប់ Approved និងមិនមែន OOO ឬថ្ងៃបុណ្យ។ / Scheduled past days with no scan, leave, OOO, or holiday.",
  },
  {
    metric: "Leave Days (ថ្ងៃច្បាប់សរុប)",
    source: "Leaves & Unapproved Late/D/E",
    desc: "បូកសរុបច្បាប់ Approved និងកាត់ភ្លាមៗនូវនាទីយឺត ឬចេញមុន (D/E) ចាប់ពី >= ១០ នាទីឡើងទៅដែលគ្មានការអនុម័ត (Unapproved) ចែកនឹងម៉ោងធ្វើការក្នុងមួយថ្ងៃ (មិនចាំចប់ថ្ងៃឡើយ)។ / Approved leave requests plus immediate deduction for unapproved late or D/E >= 10m divided by day working minutes.",
  },
  {
    metric: "Late Times / Minutes (យឺត)",
    source: "Check-in Variance",
    desc: "រាប់ចំនួនដង និងផលបូកនាទីយឺតចាប់ពី >= ៥ នាទីឡើងទៅ (មិនថាយឺត Approved ឬ Unapproved)។ / Count and sum of late minutes (>= 5m threshold).",
  },
  {
    metric: "Early Times / Minutes (ចូលមុន)",
    source: "Check-in Variance",
    desc: "រាប់ចំនួនដង និងផលបូកនាទីស្កេនចូលមុនម៉ោងកាលវិភាគ (មិនកាត់ជាច្បាប់ឡើយ)។ / Count and sum of early arrival minutes before shift start.",
  },
  {
    metric: "Depart Early Times / Minutes (ចេញមុន)",
    source: "Check-out Variance",
    desc: "រាប់ចំនួនដង និងផលបូកនាទីស្កេនចេញមុនម៉ោងកាលវិភាគ (>= ៥ នាទី)។ / Departures >= 5m prior to scheduled shift end.",
  },
  {
    metric: "OT Hour (ម៉ោងថែមម៉ោង)",
    source: "Approved OT Requests",
    desc: "បូកសរុបនាទីថែមម៉ោងពីសំណើ OT ដែល Approved តែប៉ុណ្ណោះ ដោយគិតជាម៉ោងពេញចាប់ពី ៦០ នាទីឡើងទៅ floor(mins/60)។ / Approved OT requests only, counted as whole hours >= 60m per day.",
  },
  {
    metric: "Performance Rating (ផ្កាយ)",
    source: "RatingCalculator",
    desc: "គណនាដោយប្រៀបធៀបម៉ោងធ្វើការសរុប និងម៉ោងកាលវិភាគសរុប (totalWorkedMinutes / totalScheduledMinutes) × 5 ។ / Ratio of worked minutes to scheduled minutes scaled 0–5.",
  },
];

export async function buildCompanyReportExcelWorkbook(params: {
  companyName: string;
  periodLabel: string;
  branchLabel?: string;
  summaries: ReportEmployeeSummary[];
}): Promise<{ blob: Blob; filename: string }> {
  const { companyName, periodLabel, branchLabel, summaries } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Chomnenh Attendance Admin Web";
  wb.created = new Date();

  // Sheet 1: Rich Attendance Report (Matching Flutter ExcelReportService)
  const reportSheet = wb.addWorksheet("Attendance Report");
  const maxShifts = Math.max(1, ...summaries.map((s) => s.maxDayShifts || 1));

  const titleRow = reportSheet.addRow([
    `${companyName}${branchLabel ? ` (${branchLabel})` : ""} — Attendance Report`,
  ]);
  titleRow.font = { bold: true, size: 15, color: { argb: "FF1A2B4C" } };
  reportSheet.addRow([`Period: ${periodLabel}`]);
  reportSheet.addRow([
    `Employees Included: ${summaries.length}`,
    branchLabel ? `Branch: ${branchLabel}` : "Branch: All",
    `Generated: ${new Date().toLocaleDateString("en-US")}`,
  ]);

  // Executive 10-Metric Summary Totals Banner on Sheet 1
  const totalWorkingDays =
    summaries.length === 1
      ? summaries[0].workingDays
      : summaries.reduce((acc, s) => acc + s.workingDays, 0);
  const totalPresentShifts = summaries.reduce((a, s) => a + s.onTimeShiftCount, 0);
  const totalAbsent = summaries.reduce((a, s) => a + s.absentCount, 0);
  const totalLeave = Math.round(summaries.reduce((a, s) => a + s.leaveCount, 0) * 1000) / 1000;
  const totalLateTimes = summaries.reduce((a, s) => a + s.lateCount, 0);
  const totalLateMin = summaries.reduce((a, s) => a + s.lateMinutes, 0);
  const totalEarlyTimes = summaries.reduce((a, s) => a + s.earlyTimes, 0);
  const totalEarlyMin = summaries.reduce((a, s) => a + s.earlyMinutes, 0);
  const totalDeTimes = summaries.reduce((a, s) => a + s.earlyOutCount, 0);
  const totalDeMin = summaries.reduce((a, s) => a + s.earlyOutMinutes, 0);
  const totalOt = Math.round(summaries.reduce((a, s) => a + s.otHours, 0) * 100) / 100;

  reportSheet.addRow([]);
  const kpiHeader = reportSheet.addRow([
    "Working Days",
    "Present (On-Time)",
    "Absent (Days)",
    "Leave (Days)",
    "Late (Times)",
    "Late (Min)",
    "Early (Times)",
    "Early (Min)",
    "D/E (Times/Min)",
    "OT (Hours)",
  ]);
  kpiHeader.eachCell((cell) => {
    cell.fill = STRIPE_FILL;
    cell.font = { bold: true, size: 10, color: { argb: "FF1A2B4C" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });
  const kpiValues = reportSheet.addRow([
    totalWorkingDays,
    totalPresentShifts,
    totalAbsent,
    totalLeave,
    totalLateTimes,
    totalLateMin,
    totalEarlyTimes,
    totalEarlyMin,
    `${totalDeTimes} (${totalDeMin}m)`,
    totalOt,
  ]);
  kpiValues.eachCell((cell) => {
    cell.font = { bold: true, size: 11 };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });
  reportSheet.addRow([]);

  const shiftHeaders: string[] = [];
  for (let s = 1; s <= maxShifts; s++) {
    shiftHeaders.push(`Check-in(${s})`, `Check-out(${s})`);
  }

  const reportHeader = reportSheet.addRow([
    "Date",
    "Day",
    "Employee Name",
    "Staff ID",
    "Branch",
    ...shiftHeaders,
    "Late (m)",
    "Early (m)",
    "D/E (m)",
    "Absent",
    "Leave",
    "OT (h)",
    "Remark",
  ]);
  reportHeader.eachCell((cell) => {
    cell.fill = NAVY_FILL;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  const chronologicalLogs = summaries
    .flatMap((s) =>
      s.dailyLogs.map((log) => ({
        ...log,
        empName: log.empName ?? s.name,
        staffId: log.staffId ?? s.staffId,
      })),
    )
    .sort((a, b) => {
      const timeDiff = a.date.getTime() - b.date.getTime();
      if (timeDiff !== 0) return timeDiff;
      return (a.empName ?? "").localeCompare(b.empName ?? "");
    });

  chronologicalLogs.forEach((log) => {
    const paddedCells: string[] = [];
    for (let s = 0; s < maxShifts; s++) {
      const cell = log.shiftCells[s];
      paddedCells.push(cell?.checkInText ?? "--", cell?.checkOutText ?? "--");
    }
    const row = reportSheet.addRow([
      log.dateYmd,
      log.dayName,
      log.empName ?? "",
      log.staffId || "-",
      log.branchName || "--",
      ...paddedCells,
      log.lateMinutes || 0,
      log.earlyInMinutes || 0,
      log.earlyOutMinutes || 0,
      log.absentDayValue || 0,
      log.leaveDayValue || 0,
      log.otHoursValue || 0,
      log.remark || "",
    ]);
    row.eachCell((cell) => {
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      if (log.statusLabel === "Absent") cell.fill = ABSENT_FILL;
      else if (log.statusLabel === "Leave" || log.statusLabel === "OOO") cell.fill = LEAVE_FILL;
      else if (log.statusLabel === "Holiday") cell.fill = HOLIDAY_FILL;
    });
  });

  reportSheet.columns.forEach((col, i) => {
    col.width = i === reportHeader.cellCount - 1 ? 28 : 16;
  });
  reportSheet.getColumn(3).width = 24;
  reportSheet.getColumn(5).width = 18;

  // Sheet 2: Employee Summary
  addEmployeeSummaryWorksheet(wb, { companyName, periodLabel, branchLabel, summaries });

  // Sheet 3: Bilingual Calculation Guide
  addCalculationGuideWorksheet(wb);

  const buffer = await wb.xlsx.writeBuffer();
  return {
    blob: makeExcelBlob(buffer),
    filename: buildSafeReportFilename(companyName, "Attendance_Report.xlsx"),
  };
}

function addEmployeeSummaryWorksheet(
  wb: ExcelJS.Workbook,
  params: {
    companyName: string;
    periodLabel: string;
    branchLabel?: string;
    summaries: ReportEmployeeSummary[];
  },
) {
  const { companyName, periodLabel, branchLabel, summaries } = params;
  const summarySheet = wb.addWorksheet("Employee Summary");
  summarySheet.addRow([
    `${companyName}${branchLabel ? ` (${branchLabel})` : ""} — Employee Summary (${periodLabel})`,
  ]);
  summarySheet.getRow(1).font = { bold: true, size: 14, color: { argb: "FF1A2B4C" } };
  summarySheet.addRow([`Employees: ${summaries.length} · Generated: ${new Date().toLocaleDateString("en-US")}`]);
  summarySheet.addRow([]);

  const headerRow = summarySheet.addRow([
    "#",
    "Employee Name",
    "Staff ID",
    "Department",
    "Position",
    "Branch",
    "Working Days",
    "Present (Days)",
    "Late (Times)",
    "Late (Mins)",
    "Early (Times)",
    "Early (Mins)",
    "D/E (Times)",
    "D/E (Mins)",
    "Absent (Days)",
    "Leave (Days)",
    "OT (Hours)",
    "OOO (Hours)",
    "Worked (Hours)",
    "Compliance %",
    "Rating",
  ]);
  headerRow.eachCell((cell) => {
    cell.fill = NAVY_FILL;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  summaries.forEach((s, idx) => {
    const row = summarySheet.addRow([
      idx + 1,
      s.name,
      s.staffId || "-",
      s.departmentName,
      s.positionName,
      s.branchName || "--",
      s.workingDays,
      s.presentDays,
      s.lateCount,
      s.lateMinutes,
      s.earlyTimes,
      s.earlyMinutes,
      s.earlyOutCount,
      s.earlyOutMinutes,
      s.absentCount,
      s.leaveCount,
      s.otHours,
      s.oooHours,
      s.totalWorkedHours,
      `${s.compliancePct}%`,
      s.ratingStar,
    ]);
    if (idx % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = STRIPE_FILL;
      });
    }
  });

  // Totals footer row
  const totalsRow = summarySheet.addRow([
    "",
    `Total (${summaries.length} Staff)`,
    "",
    "",
    "",
    "",
    summaries.reduce((a, s) => a + s.workingDays, 0),
    summaries.reduce((a, s) => a + s.presentDays, 0),
    summaries.reduce((a, s) => a + s.lateCount, 0),
    summaries.reduce((a, s) => a + s.lateMinutes, 0),
    summaries.reduce((a, s) => a + s.earlyTimes, 0),
    summaries.reduce((a, s) => a + s.earlyMinutes, 0),
    summaries.reduce((a, s) => a + s.earlyOutCount, 0),
    summaries.reduce((a, s) => a + s.earlyOutMinutes, 0),
    summaries.reduce((a, s) => a + s.absentCount, 0),
    Math.round(summaries.reduce((a, s) => a + s.leaveCount, 0) * 1000) / 1000,
    Math.round(summaries.reduce((a, s) => a + s.otHours, 0) * 100) / 100,
    Math.round(summaries.reduce((a, s) => a + s.oooHours, 0) * 100) / 100,
    Math.round(summaries.reduce((a, s) => a + s.totalWorkedHours, 0) * 100) / 100,
    "",
    "",
  ]);
  totalsRow.eachCell((cell) => {
    cell.fill = STRIPE_FILL;
    cell.font = { bold: true, color: { argb: "FF1A2B4C" } };
  });

  summarySheet.columns.forEach((col) => {
    col.width = 15;
  });
  summarySheet.getColumn(1).width = 6;
  summarySheet.getColumn(2).width = 24;
}

function addCalculationGuideWorksheet(wb: ExcelJS.Workbook) {
  const guideSheet = wb.addWorksheet("Calculation Guide");
  const guideTitle = guideSheet.addRow([
    "NOTES & CALCULATION GUIDE / កំណត់សម្គាល់ និងរូបមន្តគណនា",
  ]);
  guideTitle.font = { bold: true, size: 13, color: { argb: "FF1A2B4C" } };
  guideSheet.addRow([]);

  const guideHeader = guideSheet.addRow([
    "No.",
    "Metric / ទិន្នន័យ",
    "Data Source / ប្រភពទិន្នន័យ",
    "Calculation Formula & Description / រូបមន្ត និងការពន្យល់",
  ]);
  guideHeader.eachCell((cell) => {
    cell.fill = NAVY_FILL;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  CALCULATION_GUIDE_ROWS.forEach((item, idx) => {
    const r = guideSheet.addRow([idx + 1, item.metric, item.source, item.desc]);
    r.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    r.getCell(2).font = { bold: true };
    r.getCell(4).alignment = { wrapText: true, vertical: "middle" };
  });

  guideSheet.getColumn(1).width = 8;
  guideSheet.getColumn(2).width = 30;
  guideSheet.getColumn(3).width = 26;
  guideSheet.getColumn(4).width = 72;
}

export async function buildCompanySummaryExcelWorkbook(params: {
  companyName: string;
  periodLabel: string;
  branchLabel?: string;
  summaries: ReportEmployeeSummary[];
}): Promise<{ blob: Blob; filename: string }> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Chomnenh Attendance Admin Web";
  wb.created = new Date();
  addEmployeeSummaryWorksheet(wb, params);
  addCalculationGuideWorksheet(wb);
  const buffer = await wb.xlsx.writeBuffer();
  return {
    blob: makeExcelBlob(buffer),
    filename: buildSafeReportFilename(params.companyName, "Attendance_Summary.xlsx"),
  };
}

export async function exportCompanySummaryExcel(params: {
  companyName: string;
  periodLabel: string;
  branchLabel?: string;
  summaries: ReportEmployeeSummary[];
}) {
  const { blob, filename } = await buildCompanySummaryExcelWorkbook(params);
  triggerBlobDownload(blob, filename);
}

export async function exportCompanyReportExcel(params: {
  companyName: string;
  periodLabel: string;
  branchLabel?: string;
  summaries: ReportEmployeeSummary[];
}) {
  const { blob, filename } = await buildCompanyReportExcelWorkbook(params);
  triggerBlobDownload(blob, filename);
}

export async function shareCompanyReportExcel(params: {
  companyName: string;
  periodLabel: string;
  branchLabel?: string;
  summaries: ReportEmployeeSummary[];
}): Promise<{
  outcome: "shared" | "cancelled" | "fallback";
  blob: Blob;
  file: File;
  filename: string;
}> {
  const { blob, filename } = await buildCompanyReportExcelWorkbook(params);
  const file = new File([blob], filename, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const nativeOutcome = await tryNativeShare({
    title: `${params.companyName} — Attendance Report`,
    text: `Attendance Report (${params.periodLabel})`,
    file,
  });
  return {
    outcome: nativeOutcome === "unsupported" ? "fallback" : nativeOutcome,
    blob,
    file,
    filename,
  };
}

export async function exportGroupAttendanceExcel(params: {
  group: Group;
  records: GroupAttendance[];
  userNameMap: Record<string, string>;
  dateColumns?: string[];
}) {
  const { group, records, userNameMap, dateColumns } = params;
  const wb = new ExcelJS.Workbook();

  // Sheet 1: Detailed Records
  const sheet = wb.addWorksheet("Group Attendance");
  sheet.addRow([`Group Report: ${group.name ?? "Group"}`]);
  sheet.getRow(1).font = { bold: true, size: 14, color: { argb: "FF1A2B4C" } };
  sheet.addRow([]);

  const header = sheet.addRow([
    "#",
    "Employee",
    "Date",
    "Check In",
    "In Status",
    "In Reason",
    "Check Out",
    "Out Status",
    "Out Reason",
    "Rating",
  ]);
  header.eachCell((cell) => {
    cell.fill = NAVY_FILL;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
  });

  records.forEach((r, idx) => {
    const refDate = r.timeIn ?? r.createdAt;
    sheet.addRow([
      idx + 1,
      (r.userId && userNameMap[r.userId]) || r.userId || "Member",
      refDate ? refDate.toISOString().slice(0, 10) : "--",
      r.timeIn ? formatDateTimeDisplay(r.timeIn) : "--",
      r.statusIn ?? "--",
      r.reasonIn ?? "",
      r.timeOut ? formatDateTimeDisplay(r.timeOut) : "--",
      r.statusOut ?? "--",
      r.reasonOut ?? "",
      r.ratingStar ?? "",
    ]);
  });

  sheet.columns.forEach((col) => {
    col.width = 18;
  });

  // Sheet 2: Multi-Day Matrix when group spans multiple days
  const derivedDates =
    dateColumns && dateColumns.length > 0
      ? dateColumns
      : Array.from(
          new Set(
            records
              .map((r) => (r.timeIn ?? r.createdAt)?.toISOString().slice(0, 10))
              .filter(Boolean) as string[],
          ),
        ).sort();

  if (derivedDates.length > 0) {
    const matrixSheet = wb.addWorksheet("Attendance Matrix");
    matrixSheet.addRow([`${group.name ?? "Group"} — Multi-Day Matrix`]);
    matrixSheet.getRow(1).font = { bold: true, size: 13, color: { argb: "FF1A2B4C" } };
    matrixSheet.addRow([]);

    const mHeader = matrixSheet.addRow(["Member", ...derivedDates, "Total Scans"]);
    mHeader.eachCell((cell) => {
      cell.fill = NAVY_FILL;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    });

    const memberIds = Array.from(
      new Set([
        ...Object.keys(userNameMap),
        ...records.map((r) => r.userId ?? "").filter(Boolean),
      ]),
    );

    memberIds.forEach((uid) => {
      const memberRecs = records.filter((r) => r.userId === uid);
      const dayCells = derivedDates.map((dKey) => {
        const rec = memberRecs.find(
          (r) => (r.timeIn ?? r.createdAt)?.toISOString().slice(0, 10) === dKey,
        );
        if (!rec) return "--";
        const inStr = rec.timeIn ? rec.timeIn.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "--";
        const outStr = rec.timeOut ? rec.timeOut.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "--";
        return `${inStr} - ${outStr}`;
      });
      matrixSheet.addRow([
        userNameMap[uid] ?? uid,
        ...dayCells,
        memberRecs.length,
      ]);
    });

    matrixSheet.columns.forEach((col, i) => {
      col.width = i === 0 ? 24 : 20;
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  triggerBlobDownload(
    makeExcelBlob(buffer),
    `Group_${(group.name ?? "Report").replace(/[^a-zA-Z0-9_-]/g, "_")}.xlsx`,
  );
}
