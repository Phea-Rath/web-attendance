"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, Edit3, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  createHoliday,
  deleteHoliday,
  fetchHolidays,
  updateHoliday,
} from "@/lib/firebase/repositories/org";
import { formatDateDisplay, isSameDay, toYmd } from "@/lib/utils/time";
import { holidayCoversDate, type Holiday } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect, AppleTextarea } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

const PRESET_COLORS = [
  "#FF3B30",
  "#FF9F0A",
  "#34C759",
  "#007AFF",
  "#AF52DE",
  "#C6A033",
  "#5856D6",
  "#FF2D55",
  "#00C7BE",
];

const CATEGORY_COLORS: Record<string, string> = {
  holiday: "#FF3B30",
  event: "#007AFF",
  birthday: "#FF9F0A",
};

export default function HolidaysPage() {
  const toast = useToast();
  const { user } = useAuth();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [cursorDate, setCursorDate] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | "holiday" | "event" | "birthday">("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [name, setName] = useState("");
  const [startStr, setStartStr] = useState(() => toYmd(new Date()));
  const [endStr, setEndStr] = useState(() => toYmd(new Date()));
  const [type, setType] = useState("holiday");
  const [color, setColor] = useState("#FF3B30");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Holiday | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    try {
      setHolidays(await fetchHolidays(activeCompany.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id]);

  const calendarCells = useMemo(() => {
    if (viewMode === "week") {
      const base = selectedDay ?? new Date();
      const dayOfWeek = (base.getDay() + 6) % 7;
      const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() - dayOfWeek);
      return Array.from({ length: 7 }, (_, i) => ({
        date: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i),
      }));
    }

    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ date: Date | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ date: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(year, month, d) });
    }
    while (cells.length % 7 !== 0) cells.push({ date: null });
    return cells;
  }, [cursorDate, viewMode, selectedDay]);

  const monthHolidays = useMemo(() => {
    const m = cursorDate.getMonth();
    const y = cursorDate.getFullYear();
    return holidays.filter((h) => {
      if (!h.startDate) return false;
      return (
        (h.startDate.getFullYear() === y && h.startDate.getMonth() === m) ||
        (h.endDate && h.endDate.getFullYear() === y && h.endDate.getMonth() === m)
      );
    });
  }, [holidays, cursorDate]);

  const filteredList = useMemo(() => {
    return holidays.filter((h) => {
      if (typeFilter !== "all" && (h.type ?? "holiday") !== typeFilter) return false;
      if (selectedDay && !holidayCoversDate(h, selectedDay)) return false;
      return true;
    });
  }, [holidays, typeFilter, selectedDay]);

  const openCreate = (day?: Date) => {
    const ymd = toYmd(day ?? selectedDay ?? new Date());
    setEditing(null);
    setName("");
    setStartStr(ymd);
    setEndStr(ymd);
    setType("holiday");
    setColor(CATEGORY_COLORS.holiday);
    setDescription("");
    setModalOpen(true);
  };

  const openEdit = (h: Holiday) => {
    setEditing(h);
    setName(h.holidayName ?? "");
    setStartStr(h.startDate ? toYmd(h.startDate) : toYmd(new Date()));
    setEndStr(h.endDate ? toYmd(h.endDate) : toYmd(new Date()));
    setType(h.type ?? "holiday");
    setColor(h.color ?? "#FF3B30");
    setDescription(h.description ?? "");
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!activeCompany?.id || !user?.uid || !name.trim()) {
      toast.warning(t("holTitleRequired"));
      return;
    }
    const sDate = new Date(`${startStr}T00:00:00`);
    const eDate = new Date(`${endStr || startStr}T23:59:59`);
    if (eDate.getTime() < sDate.getTime()) {
      toast.warning(t("endBeforeStart"));
      return;
    }
    const normalizedName = name.trim().toLowerCase();
    const duplicate = holidays.some(
      (h) =>
        h.id !== editing?.id &&
        (h.holidayName ?? "").trim().toLowerCase() === normalizedName &&
        h.startDate &&
        toYmd(h.startDate) === startStr,
    );
    if (duplicate) {
      toast.warning(t("holAlreadyScheduled", { name: name.trim(), date: startStr }));
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateHoliday(editing.id, {
          holidayName: name,
          startDate: sDate,
          endDate: eDate,
          description,
          type,
          color,
        });
        toast.success(t("holUpdated"));
      } else {
        await createHoliday(activeCompany.id, user.uid, {
          holidayName: name,
          startDate: sDate,
          endDate: eDate,
          description,
          type,
          color,
        });
        toast.success(t("holAdded"));
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const today = new Date();
  const monthLabel = new Intl.DateTimeFormat(lang === "km" ? "km-KH" : "en-US", {
    month: "long",
    year: "numeric",
  }).format(cursorDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("holPageTitle")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("holSubtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            value={viewMode}
            onChange={(v) => setViewMode(v as "month" | "week")}
            options={[
              { value: "month", label: t("month") },
              { value: "week", label: t("week") },
            ]}
          />
          <AppleButton onClick={() => openCreate()}>
            <Plus className="h-4 w-4" />
            {t("addHolidayEvent")}
          </AppleButton>
        </div>
      </div>

      {/* Calendar Card */}
      <GlassCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)]">
            <Calendar className="h-5 w-5 text-[#C6A033]" />
            {monthLabel}
          </h2>
          <div className="flex items-center gap-2">
            <AppleButton
              size="sm"
              variant="secondary"
              onClick={() => {
                if (viewMode === "week") {
                  const base = selectedDay ?? new Date();
                  const prev = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 7);
                  setSelectedDay(prev);
                  setCursorDate(new Date(prev.getFullYear(), prev.getMonth(), 1));
                } else {
                  setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() - 1, 1));
                }
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </AppleButton>
            <AppleButton
              size="sm"
              variant="secondary"
              onClick={() => {
                setSelectedDay(null);
                setCursorDate(new Date(today.getFullYear(), today.getMonth(), 1));
              }}
            >
              {t("today")}
            </AppleButton>
            <AppleButton
              size="sm"
              variant="secondary"
              onClick={() => {
                if (viewMode === "week") {
                  const base = selectedDay ?? new Date();
                  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 7);
                  setSelectedDay(next);
                  setCursorDate(new Date(next.getFullYear(), next.getMonth(), 1));
                } else {
                  setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 1));
                }
              }}
            >
              <ChevronRight className="h-4 w-4" />
            </AppleButton>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[var(--text-secondary)]">
          {["wdMon", "wdTue", "wdWed", "wdThu", "wdFri", "wdSat", "wdSun"].map((d) => (
            <div key={d} className="py-1.5">
              {t(d)}
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <ChomnenhLoader size="sm" />
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.date) {
                return <div key={idx} className="min-h-20 rounded-xl bg-[var(--bg-subtle)]/30" />;
              }
              const day = cell.date;
              const dayEvents = holidays.filter(
                (h) =>
                  (typeFilter === "all" || (h.type ?? "holiday") === typeFilter) &&
                  holidayCoversDate(h, day),
              );
              const isTodayCell = isSameDay(day, today);
              const isSelectedCell = Boolean(selectedDay && isSameDay(day, selectedDay));
              return (
                <div
                  key={day.toISOString()}
                  onClick={() => setSelectedDay((prev) => (prev && isSameDay(prev, day) ? null : day))}
                  onDoubleClick={() => openCreate(day)}
                  className={`min-h-20 rounded-xl border p-1.5 text-left transition-colors cursor-pointer hover:bg-[var(--bg-subtle)] ${
                    isSelectedCell
                      ? "border-[#C6A033] ring-2 ring-[#C6A033]/40 bg-[#C6A033]/5"
                      : isTodayCell
                        ? "border-[var(--brand)] ring-1 ring-[var(--brand)]/30 dark:border-[var(--brand-fill-dark)]"
                        : "apple-hairline bg-[var(--bg-elevated)]/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                        isTodayCell
                          ? "bg-[var(--brand)] text-white dark:bg-[var(--brand-fill-dark)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {day.getDate()}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCreate(day);
                      }}
                      className="rounded p-0.5 text-[var(--text-secondary)] opacity-0 hover:opacity-100 hover:bg-black/10 focus:opacity-100"
                      title={t("addOnThisDay")}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(ev);
                        }}
                        className="truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: ev.color || "#FF3B30" }}
                      >
                        {ev.holidayName}
                      </div>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="text-[10px] text-[var(--text-secondary)]">
                        +{dayEvents.length - 2} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      {/* Upcoming / Month Events List */}
      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {selectedDay
                ? t("holEventsOn", { date: formatDateDisplay(selectedDay, lang), count: filteredList.length })
                : t("holScheduledList", { month: monthHolidays.length, total: holidays.length })}
            </h3>
            {selectedDay && (
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="text-xs font-semibold text-[var(--link)] hover:underline cursor-pointer"
              >
                {t("showAll")}
              </button>
            )}
          </div>
          <SegmentedControl
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as "all" | "holiday" | "event" | "birthday")}
            options={[
              { value: "all", label: t("all") },
              { value: "holiday", label: t("holiday") },
              { value: "event", label: t("statusEvent") },
              { value: "birthday", label: t("statusBirthday") },
            ]}
          />
        </div>

        <div className="divide-y apple-hairline">
          {filteredList.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              {t("holNoEntries")}
            </p>
          ) : (
            filteredList.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: h.color || "#FF3B30" }}
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--text-primary)] truncate">
                      {h.holidayName}
                    </p>
                    <p className="text-[var(--text-secondary)] tabular-nums">
                      {formatDateDisplay(h.startDate, lang)}
                      {h.endDate && !isSameDay(h.startDate, h.endDate)
                        ? ` → ${formatDateDisplay(h.endDate, lang)}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <StatusBadge label={h.type ?? "holiday"} />
                  <button
                    type="button"
                    onClick={() => openEdit(h)}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(h)}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[#ff3b30] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </GlassCard>

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("editCalendarEvent") : t("addHolidayEvent")}
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setModalOpen(false)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton onClick={handleSave} loading={saving}>
              {t("saveEntry")}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <AppleInput
            label={t("title")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("egKhmerNewYear")}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <AppleInput
              label={t("startDate")}
              type="date"
              value={startStr}
              onChange={(e) => setStartStr(e.target.value)}
            />
            <AppleInput
              label={t("endDate")}
              type="date"
              value={endStr}
              onChange={(e) => setEndStr(e.target.value)}
            />
          </div>
          <AppleSelect
            label={t("category")}
            value={type}
            onChange={(e) => {
              const nextType = e.target.value;
              setType(nextType);
              if (!editing && CATEGORY_COLORS[nextType]) {
                setColor(CATEGORY_COLORS[nextType]);
              }
            }}
          >
            <option value="holiday">{t("holOptPublic")}</option>
            <option value="event">{t("holOptEvent")}</option>
            <option value="birthday">{t("holOptBirthday")}</option>
          </AppleSelect>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              {t("accentColor")}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full cursor-pointer transition-transform ${
                    color === c ? "scale-110 ring-2 ring-[var(--brand)] ring-offset-2" : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <AppleTextarea
            label={t("description")}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await deleteHoliday(deleteTarget.id);
            toast.success(t("holDeleted"));
            setDeleteTarget(null);
            await load();
          } catch (err) {
            toast.error(err instanceof Error ? err.message : String(err));
          } finally {
            setDeleting(false);
          }
        }}
        loading={deleting}
        title={t("holDeleteTitle")}
        message={t("holDeleteMsg", { name: deleteTarget?.holidayName ?? "" })}
        confirmLabel={t("delete")}
      />
    </div>
  );
}
