"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, Save, Send, Unlink } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchAllTelegramSettings,
  fetchTelegramSetting,
  getTelegramBotUpdatesCF,
  getTelegramChatInfoCF,
  saveTelegramSetting,
  unlinkTelegramSetting,
} from "@/lib/firebase/repositories/telegram";
import type { TelegramService } from "@/types/models";
import { ApiRejectedError } from "@/lib/api/client";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

interface DiscoveredChat {
  id: string;
  title: string;
}

export default function TelegramServicePage() {
  const toast = useToast();
  const { activeCompany, branches } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [allChannels, setAllChannels] = useState<TelegramService[]>([]);
  const [chatId, setChatId] = useState("");
  const [telegramName, setTelegramName] = useState("");
  const [reportTime, setReportTime] = useState("18:00");
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [discoveredChats, setDiscoveredChats] = useState<DiscoveredChat[]>([]);

  const reloadChannels = async (companyId: string) => {
    const list = await fetchAllTelegramSettings(companyId);
    setAllChannels(list.filter((c) => Boolean(c.chatId)));
  };

  useEffect(() => {
    if (!activeCompany?.id) return;
    const companyId = activeCompany.id;
    queueMicrotask(() => {
      setLoading(true);
      Promise.all([
        fetchTelegramSetting(companyId, selectedBranchId || null),
        reloadChannels(companyId),
      ])
        .then(async ([res]) => {
          if (res) {
            setChatId(res.chatId);
            setTelegramName(res.telegramName);
            setReportTime(res.reportTime || "18:00");
            setEnabled(res.telegramServiceEnabled);
            if (res.chatId && !res.telegramName) {
              try {
                const info = await getTelegramChatInfoCF(companyId, res.chatId, lang);
                const result = (info.result ?? info.chat ?? info) as Record<string, unknown>;
                const resolvedName = String(
                  result.title ?? result.username ?? result.first_name ?? "",
                );
                if (resolvedName) setTelegramName(resolvedName);
              } catch {
                // ignore reverse lookup errors
              }
            }
          } else {
            setChatId("");
            setTelegramName("");
            setReportTime("18:00");
            setEnabled(true);
          }
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    });
  }, [activeCompany?.id, selectedBranchId, lang]);

  const handleVerifyChat = async () => {
    if (!activeCompany?.id || !chatId.trim()) {
      toast.warning(t("tgEnterChatId"));
      return;
    }
    setVerifying(true);
    try {
      const res = await getTelegramChatInfoCF(activeCompany.id, chatId, lang);
      const result = (res.result ?? res.chat ?? res) as Record<string, unknown>;
      const resolvedName = String(
        result.title ?? result.username ?? result.first_name ?? telegramName ?? "",
      );
      if (resolvedName) setTelegramName(resolvedName);
      toast.success(t("tgVerifiedChat", { name: resolvedName || chatId }));
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    } finally {
      setVerifying(false);
    }
  };

  const handleBrowseBot = async () => {
    if (!activeCompany?.id) return;
    setBrowsing(true);
    try {
      const res = await getTelegramBotUpdatesCF(activeCompany.id, lang);
      const list = Array.isArray(res.result) ? res.result : Array.isArray(res.updates) ? res.updates : [];
      const unique: Record<string, DiscoveredChat> = {};
      list.forEach((upd: Record<string, unknown>) => {
        const msg = (
          upd.message ??
          upd.edited_message ??
          upd.channel_post ??
          upd.edited_channel_post ??
          upd.my_chat_member ??
          upd.chat_member
        ) as Record<string, unknown> | undefined;
        const chat = msg?.chat as Record<string, unknown> | undefined;
        if (chat?.id) {
          const id = String(chat.id);
          const title = String(
            chat.title ??
              (chat.username ? `@${String(chat.username)}` : undefined) ??
              chat.first_name ??
              id,
          );
          unique[id] = { id, title };
        }
      });
      const chats = Object.values(unique);
      setDiscoveredChats(chats);
      if (chats.length === 0) {
        toast.info(t("tgNoChats"));
      }
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    } finally {
      setBrowsing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany?.id) return;
    if (enabled && !chatId.trim()) {
      toast.warning(t("tgChatIdRequired"));
      return;
    }
    setSaving(true);
    try {
      await saveTelegramSetting({
        companyId: activeCompany.id,
        branchId: selectedBranchId || null,
        chatId,
        telegramName: telegramName || chatId,
        reportTime,
        enabled,
      });
      await reloadChannels(activeCompany.id);
      toast.success(t("tgSaved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUnlink = async () => {
    if (!activeCompany?.id) return;
    setSaving(true);
    try {
      await unlinkTelegramSetting(activeCompany.id, selectedBranchId || null);
      setChatId("");
      setTelegramName("");
      setEnabled(false);
      await reloadChannels(activeCompany.id);
      toast.info(t("tgUnlinked"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("telegramService")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("tgSubtitle")}
          </p>
        </div>
        {chatId && <StatusBadge label={t("linked")} tone="green" />}
      </div>

      <GlassCard className="space-y-3 text-xs text-[var(--text-secondary)]">
        <p className="text-sm font-bold text-[var(--text-primary)]">
          {t("tgGuideTitle")}
        </p>
        <ol className="list-decimal pl-5 space-y-1">
          <li>{t("tgGuide1")}</li>
          <li>{t("tgGuide2a")} <strong>{t("browseBot")}</strong> {t("tgGuide2b")}</li>
          <li>{t("tgGuide3")}</li>
        </ol>
        <div>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={handleBrowseBot}
            loading={browsing}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("browseBot")}
          </AppleButton>
        </div>

        {discoveredChats.length > 0 && (
          <div className="grid gap-2 pt-2 sm:grid-cols-2">
            {discoveredChats.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setChatId(c.id);
                  setTelegramName(c.title);
                }}
                className="flex items-center justify-between rounded-xl border apple-hairline bg-[var(--bg-subtle)] p-2.5 text-left hover:bg-black/[0.06] cursor-pointer"
              >
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{c.title}</p>
                  <p className="font-mono text-[11px]">{c.id}</p>
                </div>
                <CheckCircle2 className="h-4 w-4 text-[#34c759]" />
              </button>
            ))}
          </div>
        )}
      </GlassCard>

      {allChannels.length > 0 && (
        <GlassCard padding="sm" className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            {t("tgConfiguredChannels")}
          </p>
          <div className="flex flex-wrap gap-2">
            {allChannels.map((ch) => {
              const label = ch.branchId
                ? branches.find((b) => b.id === ch.branchId)?.name ?? ch.branchId
                : t("tgCompanyWide");
              const isSelected = (ch.branchId ?? "") === selectedBranchId;
              return (
                <button
                  key={ch.id ?? ch.branchId ?? "company"}
                  type="button"
                  onClick={() => setSelectedBranchId(ch.branchId ?? "")}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    isSelected
                      ? "border-[var(--brand)] bg-[var(--brand)] text-white dark:border-[var(--brand-fill-dark)] dark:bg-[var(--brand-fill-dark)]"
                      : "apple-hairline bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-black/[0.06]"
                  }`}
                >
                  <span>{label}</span>
                  <span className="opacity-80">· {ch.telegramName || ch.chatId}</span>
                </button>
              );
            })}
          </div>
        </GlassCard>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <ChomnenhLoader size="sm" />
        </div>
      ) : (
        <GlassCard>
          <form onSubmit={handleSave} className="space-y-4">
            <AppleSelect
              label={t("tgScope")}
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
            >
              <option value="">{t("tgCompanyWide")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </AppleSelect>

            <div className="grid gap-3 sm:grid-cols-12 items-end">
              <div className="sm:col-span-8">
                <AppleInput
                  label={t("tgChatId")}
                  value={chatId}
                  onChange={(e) => setChatId(e.target.value)}
                  placeholder="-1001234567890"
                  leftIcon={<Send className="h-4 w-4" />}
                />
              </div>
              <div className="sm:col-span-4">
                <AppleButton
                  type="button"
                  variant="secondary"
                  className="w-full"
                  loading={verifying}
                  onClick={handleVerifyChat}
                >
                  {t("tgVerifyChatId")}
                </AppleButton>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <AppleInput
                label={t("telegramName")}
                value={telegramName}
                onChange={(e) => setTelegramName(e.target.value)}
                placeholder={t("tgEgGroup")}
              />
              <AppleInput
                label={t("tgReportTime")}
                type="time"
                value={reportTime}
                onChange={(e) => setReportTime(e.target.value)}
              />
            </div>

            <label className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {t("tgEnableDaily")}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t("tgEnableDailySub")}
                </p>
              </div>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-5 w-5 accent-[var(--brand)]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {chatId ? (
                <AppleButton
                  type="button"
                  variant="danger"
                  onClick={handleUnlink}
                  loading={saving}
                >
                  <Unlink className="h-4 w-4" />
                  {t("tgUnlinkBot")}
                </AppleButton>
              ) : (
                <span />
              )}
              <AppleButton type="submit" loading={saving}>
                <Save className="h-4 w-4" />
                {t("tgSaveSettings")}
              </AppleButton>
            </div>
          </form>
        </GlassCard>
      )}
    </div>
  );
}
