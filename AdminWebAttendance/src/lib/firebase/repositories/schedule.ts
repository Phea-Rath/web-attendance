import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import {
  type DailySchedule,
  type ScheduleOverride,
  type Shift,
  type TimeSchedule,
  dailyScheduleFromMap,
  scheduleOverrideFromMap,
  shiftFromMap,
  timeScheduleFromMap,
} from "@/types/models";
import { minutesBetweenTimes, normalizeStoredTime } from "@/lib/utils/time";
import { chunkedWhereIn } from "@/lib/firebase/repositories/helpers";

export const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export async function fetchTimeSchedules(): Promise<TimeSchedule[]> {
  const snap = await getDocs(collection(db, "time_schedules"));
  return snap.docs
    .map((d) => timeScheduleFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
}

export async function createTimeSchedule(
  uid: string,
  startTime: string,
  endTime: string,
): Promise<string> {
  const now = Timestamp.now();
  const res = await addDoc(collection(db, "time_schedules"), {
    start_time: normalizeStoredTime(startTime) ?? startTime,
    end_time: normalizeStoredTime(endTime) ?? endTime,
    created_by: uid,
    created_at: now,
    updated_at: now,
  });
  return res.id;
}

export async function updateTimeSchedule(
  id: string,
  startTime: string,
  endTime: string,
): Promise<void> {
  await updateDoc(doc(db, "time_schedules", id), {
    start_time: normalizeStoredTime(startTime) ?? startTime,
    end_time: normalizeStoredTime(endTime) ?? endTime,
    updated_at: Timestamp.now(),
  });
}

export async function deleteTimeSchedule(id: string): Promise<void> {
  await deleteDoc(doc(db, "time_schedules", id));
}

export async function fetchDailySchedulesForCompany(
  companyId: string,
): Promise<DailySchedule[]> {
  const snap = await getDocs(
    query(collection(db, "daily_schedules"), where("company_id", "==", companyId)),
  );
  return snap.docs.map((d) =>
    dailyScheduleFromMap(d.data() as Record<string, unknown>, d.id),
  );
}

/**
 * The company's approved shift swap changes between two days (YYYY-MM-DD,
 * inclusive). The range is filtered on the server (needs a composite index
 * on company_id + date); if that index is not deployed yet it falls back to
 * asking by company only and filtering here, so reports keep working.
 */
export async function fetchScheduleOverrides(
  companyId: string,
  fromYmd: string,
  toYmd: string,
): Promise<ScheduleOverride[]> {
  const col = collection(db, "schedule_overrides");
  const inRange = (o: ScheduleOverride) => o.date >= fromYmd && o.date <= toYmd;
  const parse = (d: { data(): unknown; id: string }) =>
    scheduleOverrideFromMap(d.data() as Record<string, unknown>, d.id);
  try {
    const snap = await getDocs(
      query(
        col,
        where("company_id", "==", companyId),
        where("date", ">=", fromYmd),
        where("date", "<=", toYmd),
      ),
    );
    return snap.docs.map(parse).filter(inRange);
  } catch (err) {
    if ((err as { code?: string }).code !== "failed-precondition") throw err;
    const snap = await getDocs(query(col, where("company_id", "==", companyId)));
    return snap.docs.map(parse).filter(inRange);
  }
}

export async function fetchShiftsForDailies(dailyIds: string[]): Promise<Shift[]> {
  return chunkedWhereIn(collection(db, "shifts"), "daily_id", dailyIds, shiftFromMap);
}

export async function fetchShiftsByIds(
  ids: string[],
): Promise<Record<string, Shift>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return {};
  const map: Record<string, Shift> = {};
  await Promise.all(
    unique.map(async (id) => {
      try {
        const snap = await getDoc(doc(db, "shifts", id));
        if (snap.exists()) {
          map[id] = shiftFromMap(snap.data() as Record<string, unknown>, snap.id);
        }
      } catch {
        // Ignore missing or unreadable shift documents
      }
    }),
  );
  return map;
}

export interface DayShiftSelection {
  dayName: string;
  slots: Array<{
    timeId: string;
    note?: string;
    branchId?: string | null;
  }>;
}

export async function assignEmployeeWeeklySchedules(params: {
  companyId: string;
  employees: Array<{ id: string; userId?: string | null }>;
  days: DayShiftSelection[];
  timeSchedules: TimeSchedule[];
  defaultBranchId?: string | null;
}): Promise<void> {
  const { companyId, employees, days, timeSchedules, defaultBranchId } = params;
  const now = Timestamp.now();
  const timeById = Object.fromEntries(timeSchedules.map((t) => [t.id, t]));

  const existingDailies = await fetchDailySchedulesForCompany(companyId);

  for (const emp of employees) {
    for (const daySpec of days) {
      const existing = existingDailies.find(
        (d) =>
          d.employeeInCompanyId === emp.id &&
          d.dayName?.toLowerCase() === daySpec.dayName.toLowerCase(),
      );

      let totalMinutes = 0;
      for (const s of daySpec.slots) {
        const slot = timeById[s.timeId];
        if (slot) {
          totalMinutes += minutesBetweenTimes(slot.startTime, slot.endTime);
        }
      }
      const workingHours = Math.round((totalMinutes / 60) * 100) / 100;

      let dailyId = existing?.id;
      if (daySpec.slots.length === 0) {
        if (dailyId) {
          const oldShifts = await getDocs(
            query(collection(db, "shifts"), where("daily_id", "==", dailyId)),
          );
          const batch = writeBatch(db);
          oldShifts.docs.forEach((sd) => batch.delete(sd.ref));
          batch.delete(doc(db, "daily_schedules", dailyId));
          await batch.commit();
        }
        continue;
      }

      if (!dailyId) {
        const created = await addDoc(collection(db, "daily_schedules"), {
          company_id: companyId,
          employee_in_company_id: emp.id,
          user_id: emp.userId ?? null,
          day_name: daySpec.dayName,
          working_hour: workingHours,
          branch_id: null,
          created_at: now,
          updated_at: now,
        });
        dailyId = created.id;
        const shiftBatch = writeBatch(db);
        for (const slot of daySpec.slots) {
          const shiftRef = doc(collection(db, "shifts"));
          shiftBatch.set(shiftRef, {
            daily_id: dailyId,
            time_id: slot.timeId,
            note: slot.note?.trim() ?? "",
            branch_id: slot.branchId ?? defaultBranchId ?? null,
            created_at: now,
            updated_at: now,
          });
        }
        await shiftBatch.commit();
      } else {
        await updateDoc(doc(db, "daily_schedules", dailyId), {
          working_hour: workingHours,
          branch_id: null,
          updated_at: now,
        });
        const oldSnap = await getDocs(
          query(collection(db, "shifts"), where("daily_id", "==", dailyId)),
        );
        const remainingOld = oldSnap.docs.map((sd) => ({
          ref: sd.ref,
          data: sd.data() as Record<string, unknown>,
        }));
        const shiftBatch = writeBatch(db);
        const matchedOld = new Set<string>();
        for (const slot of daySpec.slots) {
          // Reuse existing shift document ID for the same time slot so shift_swaps & attendances remain linked.
          const reuse = remainingOld.find(
            (o) => !matchedOld.has(o.ref.id) && o.data.time_id === slot.timeId,
          );
          const resolvedBranchId = slot.branchId !== undefined ? slot.branchId : defaultBranchId ?? null;
          if (reuse) {
            matchedOld.add(reuse.ref.id);
            shiftBatch.update(reuse.ref, {
              time_id: slot.timeId,
              note: slot.note?.trim() ?? "",
              branch_id: resolvedBranchId ?? null,
              updated_at: now,
            });
          } else {
            const shiftRef = doc(collection(db, "shifts"));
            shiftBatch.set(shiftRef, {
              daily_id: dailyId,
              time_id: slot.timeId,
              note: slot.note?.trim() ?? "",
              branch_id: resolvedBranchId ?? null,
              created_at: now,
              updated_at: now,
            });
          }
        }
        remainingOld.forEach((o) => {
          if (!matchedOld.has(o.ref.id)) {
            shiftBatch.delete(o.ref);
          }
        });
        await shiftBatch.commit();
      }
    }

    // Notify employee
    await addDoc(collection(db, "notifications"), {
      company_id: companyId,
      employee_in_company_id: emp.id,
      target_role: "employee",
      title: "Schedule Updated",
      body: "Your work schedule has been updated. Please review your new schedule.",
      type: "schedule_updated",
      seen: false,
      created_at: now,
    }).catch(() => {});
  }
}

export async function deleteShiftById(shiftId: string): Promise<void> {
  await deleteDoc(doc(db, "shifts", shiftId));
}

export async function updateShiftMetadata(
  shiftId: string,
  data: {
    branchId?: string | null;
    note?: string;
    dailyId?: string | null;
    legacyDayBranchId?: string | null;
  },
): Promise<void> {
  const now = Timestamp.now();
  const batch = writeBatch(db);
  batch.update(doc(db, "shifts", shiftId), {
    branch_id: data.branchId ?? null,
    note: data.note?.trim() ?? "",
    updated_at: now,
  });
  if (data.dailyId && data.legacyDayBranchId) {
    // Migrate legacy daily_schedules.branch_id down onto sibling shifts before clearing it.
    const siblingSnap = await getDocs(
      query(collection(db, "shifts"), where("daily_id", "==", data.dailyId)),
    );
    siblingSnap.docs.forEach((sd) => {
      if (sd.id === shiftId) return;
      const raw = sd.data() as Record<string, unknown>;
      if (!raw.branch_id) {
        batch.update(sd.ref, {
          branch_id: data.legacyDayBranchId,
          updated_at: now,
        });
      }
    });
    batch.update(doc(db, "daily_schedules", data.dailyId), {
      branch_id: null,
      updated_at: now,
    });
  }
  await batch.commit();
}
