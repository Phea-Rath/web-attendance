"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Timestamp, doc, updateDoc } from "firebase/firestore";
import { ArrowLeft, Camera, Save } from "lucide-react";
import { db } from "@/lib/firebase/config";
import { useAuth } from "@/providers/AuthProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { uploadStorageFile } from "@/lib/firebase/repositories/helpers";
import { compressImageFile } from "@/lib/utils/image";
import { toYmd } from "@/lib/utils/time";
import type { Profile } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";

function PersonalProfileForm({
  uid,
  profile,
}: {
  uid: string;
  profile: Profile | null;
}) {
  const toast = useToast();
  const { t } = useI18n();

  const [name, setName] = useState(profile?.name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [sex, setSex] = useState(() => {
    const s = (profile?.sex ?? "male").trim().toLowerCase();
    return s === "female" ? "female" : s === "other" ? "other" : "male";
  });
  const [nationality, setNationality] = useState(
    profile?.nationality ?? "Cambodian",
  );
  const [dob, setDob] = useState(
    profile?.dateOfBirth ? toYmd(profile.dateOfBirth) : "",
  );
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let profileUrl = profile?.profileUrl ?? null;
      if (avatarFile) {
        const compressed = await compressImageFile(avatarFile, 512);
        profileUrl = await uploadStorageFile(
          `profiles/${uid}/${Date.now()}-${compressed.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`,
          compressed,
        );
      }
      await updateDoc(doc(db, "profiles", uid), {
        name: name.trim(),
        phone: phone.trim() || null,
        sex,
        nationality: nationality.trim(),
        date_of_birth: dob ? Timestamp.fromDate(new Date(`${dob}T00:00:00`)) : null,
        profile_url: profileUrl,
        updated_at: Timestamp.now(),
      });
      toast.success(t("personalUpdated"));
      setAvatarFile(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassCard padding="lg" className="space-y-6">
      <div className="flex items-center gap-4">
        <div
          className={`flex h-16 w-16 items-center justify-center overflow-hidden rounded-full ${
            profile?.profileUrl ? "bg-transparent" : "bg-[#1A2B4C] text-lg font-bold text-white"
          }`}
        >
          {profile?.profileUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.profileUrl}
              alt={name}
              className="h-full w-full object-cover"
            />
          ) : (
            (name || "AD").slice(0, 2).toUpperCase()
          )}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold hover:bg-black/10">
          <Camera className="h-4 w-4" />
          <span>{avatarFile ? avatarFile.name : t("changePhoto")}</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
        <AppleInput
          label={t("fullName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <AppleInput
          label={t("phone")}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <AppleSelect
          label={t("gender")}
          value={sex}
          onChange={(e) => setSex(e.target.value)}
        >
          <option value="male">{t("male")}</option>
          <option value="female">{t("female")}</option>
          <option value="other">{t("other")}</option>
        </AppleSelect>
        <AppleInput
          label={t("nationality")}
          value={nationality}
          onChange={(e) => setNationality(e.target.value)}
        />
        <div className="sm:col-span-2">
          <AppleInput
            label={t("dateOfBirth")}
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
          />
        </div>

        <div className="sm:col-span-2 flex justify-end pt-2">
          <AppleButton type="submit" loading={saving}>
            <Save className="h-4 w-4" />
            {t("saveProfile")}
          </AppleButton>
        </div>
      </form>
    </GlassCard>
  );
}

export default function PersonalProfilePage() {
  const { user, profile } = useAuth();
  const { t } = useI18n();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/profile"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("backToPage", { page: t("profile") })}
      </Link>

      {user?.uid && (
        <PersonalProfileForm
          key={
            profile
              ? `${profile.userId}-${profile.updatedAt?.getTime() ?? 0}`
              : user.uid
          }
          uid={user.uid}
          profile={profile}
        />
      )}
    </div>
  );
}
