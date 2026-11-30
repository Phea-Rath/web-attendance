"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, Search } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useToast } from "@/providers/ToastProvider";
import { useI18n } from "@/providers/I18nProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect, AppleTextarea } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";

export interface CatalogRecord {
  id: string;
  name?: string | null;
  description?: string | null;
  status?: string | null;
}

export function SimpleCatalogManager({
  title,
  subtitle,
  singular,
  icon,
  fetchItems,
  createItem,
}: {
  title: string;
  subtitle: string;
  singular: string;
  icon: React.ReactNode;
  fetchItems: () => Promise<CatalogRecord[]>;
  createItem: (
    uid: string,
    data: { name: string; description?: string; status?: string },
  ) => Promise<string>;
}) {
  const toast = useToast();
  const { t } = useI18n();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<CatalogRecord[]>([]);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("active");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchItems();
      setItems(list);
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
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        (i.name ?? "").toLowerCase().includes(q) ||
        (i.description ?? "").toLowerCase().includes(q),
    );
  }, [items, search]);

  const openCreate = () => {
    setName("");
    setDescription("");
    setStatus("active");
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!user?.uid || !name.trim()) {
      toast.warning(t("catNameRequired", { item: singular }));
      return;
    }
    const normalized = name.trim().toLowerCase();
    if (items.some((i) => (i.name ?? "").trim().toLowerCase() === normalized)) {
      toast.warning(t("catAlreadyExists", { item: singular, name: name.trim() }));
      return;
    }
    setSaving(true);
    try {
      await createItem(user.uid, { name, description, status });
      toast.success(t("catCreated", { item: singular }));
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {title}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {t("refresh")}
          </AppleButton>
          <AppleButton onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t("catAdd", { item: singular })}
          </AppleButton>
        </div>
      </div>

      <GlassCard padding="sm">
        <AppleInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("catSearch", { items: title.toLowerCase() })}
          leftIcon={<Search className="h-4 w-4" />}
        />
      </GlassCard>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={icon}
          title={t("catNoneYet", { items: title })}
          subtitle={t("catNoneYetSub", { item: singular.toLowerCase() })}
          action={<AppleButton onClick={openCreate}>Add {singular}</AppleButton>}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((item) => (
            <GlassCard key={item.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {item.name}
                </h3>
                <StatusBadge label={item.status ?? "active"} />
              </div>
              {item.description && (
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                  {item.description}
                </p>
              )}
            </GlassCard>
          ))}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t("catNew", { item: singular })}
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setModalOpen(false)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton onClick={handleSave} loading={saving}>
              {t("catSave", { item: singular })}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <AppleInput
            label={t("catName", { item: singular })}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("catEgName", { item: singular })}
          />
          <AppleSelect
            label={t("status")}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="active">{t("statusActive")}</option>
            <option value="inactive">{t("statusInactive")}</option>
          </AppleSelect>
          <AppleTextarea
            label={t("description")}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("optionalDescription")}
          />
        </div>
      </ModalSheet>
    </div>
  );
}
