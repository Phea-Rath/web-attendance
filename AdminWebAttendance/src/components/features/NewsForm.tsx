"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Palette,
  Quote,
  Save,
  Trash2,
  Underline,
  X,
} from "lucide-react";
import { Extension, Mark, useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { saveNewsCF, uploadNewsImages } from "@/lib/firebase/repositories/news";
import { ApiRejectedError } from "@/lib/api/client";
import {
  htmlToQuillDeltaJson,
  quillOrTextToHtml,
  toYmd,
} from "@/lib/utils/time";
import type { NewsItem } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";

const TextAlignExt = Extension.create({
  name: "textAlign",
  addGlobalAttributes() {
    return [
      {
        types: ["heading", "paragraph"],
        attributes: {
          textAlign: {
            default: "left",
            parseHTML: (el) => el.style.textAlign || "left",
            renderHTML: (attrs) =>
              attrs.textAlign && attrs.textAlign !== "left"
                ? { style: `text-align: ${attrs.textAlign}` }
                : {},
          },
        },
      },
    ];
  },
});

const TextColorMark = Mark.create({
  name: "textColor",
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => el.style.color || null,
        renderHTML: (attrs) =>
          attrs.color ? { style: `color: ${attrs.color}` } : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[style]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});

// label is a message key.
const PRESET_TEXT_COLORS = [
  { label: "colorDefault", value: "" },
  { label: "colorNavy", value: "#1A2B4C" },
  { label: "colorGold", value: "#C6A033" },
  { label: "colorBlue", value: "#007AFF" },
  { label: "colorRed", value: "#FF3B30" },
  { label: "colorGreen", value: "#34C759" },
];

export function NewsForm({
  initialNews,
}: {
  mode?: "create" | "edit";
  initialNews?: NewsItem | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [title, setTitle] = useState(initialNews?.title ?? "");
  const [publicAt, setPublicAt] = useState(
    initialNews?.publicAt ? toYmd(initialNews.publicAt) : toYmd(new Date()),
  );
  const [expiredAt, setExpiredAt] = useState(() =>
    initialNews?.expiredAt
      ? toYmd(initialNews.expiredAt)
      : toYmd(new Date(Date.now() + 14 * 86400000)),
  );
  const [images, setImages] = useState<string[]>(initialNews?.imagesUrl ?? []);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const pendingPreviews = useMemo(
    () =>
      pendingFiles.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      })),
    [pendingFiles],
  );

  useEffect(() => {
    return () => {
      pendingPreviews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [pendingPreviews]);

  const editor = useEditor({
    extensions: [StarterKit, TextAlignExt, TextColorMark],
    content: quillOrTextToHtml(initialNews?.description) || "<p></p>",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          "min-h-[220px] rounded-b-2xl bg-[var(--bg-elevated)] p-4 text-sm text-[var(--text-primary)] focus:outline-none prose prose-sm max-w-none dark:prose-invert",
      },
    },
  });

  useEffect(() => {
    if (editor && initialNews?.description) {
      editor.commands.setContent(quillOrTextToHtml(initialNews.description));
    }
  }, [editor, initialNews]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany?.id || !user?.uid || !editor) return;
    if (!title.trim()) {
      toast.warning(t("announcementTitleRequired"));
      return;
    }

    const pubDate = new Date(`${publicAt}T00:00:00`);
    const expDate = new Date(`${expiredAt}T23:59:59`);
    if (expDate.getTime() <= pubDate.getTime()) {
      toast.warning(t("expiryAfterPublish"));
      return;
    }

    setSaving(true);
    try {
      let uploaded: string[] = [];
      if (pendingFiles.length > 0) {
        uploaded = await uploadNewsImages(activeCompany.id, pendingFiles, (pct) => {
          setUploadProgress(pct);
        });
      }
      const allImages = [...images, ...uploaded];
      const htmlContent = editor.getHTML();
      const quillDeltaJson = htmlToQuillDeltaJson(htmlContent);

      await saveNewsCF({
        newsId: initialNews?.id,
        companyId: activeCompany.id,
        title: title.trim(),
        description: quillDeltaJson,
        publicAt: pubDate,
        expiredAt: expDate,
        images: allImages,
        createdBy: user.uid,
        lang,
      });

      toast.success(
        initialNews ? t("announcementUpdated") : t("announcementPublished"),
      );
      router.push("/news");
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  const applyAlignment = (align: "left" | "center" | "right") => {
    if (!editor) return;
    editor.chain().focus().updateAttributes("paragraph", { textAlign: align }).run();
    editor.chain().focus().updateAttributes("heading", { textAlign: align }).run();
  };

  const applyColor = (color: string) => {
    if (!editor) return;
    if (!color) {
      editor.chain().focus().unsetMark("textColor").run();
    } else {
      editor.chain().focus().setMark("textColor", { color }).run();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <GlassCard padding="lg" className="space-y-4">
        <AppleInput
          label={t("headlineTitle")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("egHeadline")}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <AppleInput
            label={t("publishDate")}
            type="date"
            value={publicAt}
            onChange={(e) => setPublicAt(e.target.value)}
          />
          <AppleInput
            label={t("expiryDate")}
            type="date"
            value={expiredAt}
            onChange={(e) => setExpiredAt(e.target.value)}
          />
        </div>

        {/* TipTap Rich Text Editor */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            {t("richContent")}
          </label>
          <div className="rounded-2xl border apple-hairline overflow-hidden">
            {editor && (
              <div className="flex flex-wrap items-center gap-1 border-b apple-hairline bg-[var(--bg-subtle)] px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive("bold") ? "bg-[var(--brand)] text-white" : "hover:bg-black/10"
                  }`}
                  title={t("fmtBold")}
                >
                  <Bold className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive("italic") ? "bg-[var(--brand)] text-white" : "hover:bg-black/10"
                  }`}
                  title={t("fmtItalic")}
                >
                  <Italic className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleUnderline().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive("underline") ? "bg-[var(--brand)] text-white" : "hover:bg-black/10"
                  }`}
                  title={t("fmtUnderline")}
                >
                  <Underline className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive("heading", { level: 2 })
                      ? "bg-[var(--brand)] text-white"
                      : "hover:bg-black/10"
                  }`}
                  title={t("fmtHeading")}
                >
                  <Heading2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleBulletList().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive("bulletList") ? "bg-[var(--brand)] text-white" : "hover:bg-black/10"
                  }`}
                  title={t("fmtBullet")}
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleOrderedList().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive("orderedList") ? "bg-[var(--brand)] text-white" : "hover:bg-black/10"
                  }`}
                  title={t("fmtNumbered")}
                >
                  <ListOrdered className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleBlockquote().run()}
                  className={`rounded-lg p-1.5 ${
                    editor.isActive("blockquote") ? "bg-[var(--brand)] text-white" : "hover:bg-black/10"
                  }`}
                  title={t("fmtQuote")}
                >
                  <Quote className="h-4 w-4" />
                </button>

                <span className="mx-1 h-4 w-px bg-[var(--text-secondary)]/20" />

                <button
                  type="button"
                  onClick={() => applyAlignment("left")}
                  className="rounded-lg p-1.5 hover:bg-black/10"
                  title={t("fmtAlignLeft")}
                >
                  <AlignLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyAlignment("center")}
                  className="rounded-lg p-1.5 hover:bg-black/10"
                  title={t("fmtAlignCenter")}
                >
                  <AlignCenter className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyAlignment("right")}
                  className="rounded-lg p-1.5 hover:bg-black/10"
                  title={t("fmtAlignRight")}
                >
                  <AlignRight className="h-4 w-4" />
                </button>

                <span className="mx-1 h-4 w-px bg-[var(--text-secondary)]/20" />

                <div className="flex items-center gap-1 pl-1">
                  <Palette className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  {PRESET_TEXT_COLORS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => applyColor(c.value)}
                      title={t(c.label)}
                      className="h-4 w-4 rounded-full border border-black/15 cursor-pointer"
                      style={{ backgroundColor: c.value || "var(--text-primary)" }}
                    />
                  ))}
                </div>
              </div>
            )}
            <EditorContent editor={editor} />
          </div>
        </div>

        {/* Images */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t("attachedPhotos", { count: images.length + pendingFiles.length })}
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-black/10">
              <ImagePlus className="h-4 w-4" />
              {t("addPhotos")}
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  setPendingFiles((prev) => [...prev, ...files]);
                }}
              />
            </label>
          </div>

          {uploadProgress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                <span>{t("uploadingPhotos")}</span>
                <span className="tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full bg-[var(--link)] transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {(images.length > 0 || pendingPreviews.length > 0) && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {images.map((url, idx) => (
                <div key={url} className="group relative aspect-video overflow-hidden rounded-xl border apple-hairline">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white opacity-90 hover:bg-[#ff3b30]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {pendingPreviews.map((item, idx) => (
                <div key={item.url} className="group relative aspect-video overflow-hidden rounded-xl border border-dashed border-[var(--link)]/60">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt="" className="h-full w-full object-cover" />
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-[var(--link)] dark:bg-[var(--brand-fill-dark)] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                    {t("newBadge")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white opacity-90 hover:bg-[#ff3b30]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </GlassCard>

      <div className="flex justify-end gap-3">
        <AppleButton type="button" variant="secondary" onClick={() => router.back()}>
          {t("cancel")}
        </AppleButton>
        <AppleButton type="submit" variant="primary" size="lg" loading={saving}>
          <Save className="h-4 w-4" />
          {initialNews ? t("updateAnnouncement") : t("publishAnnouncement")}
        </AppleButton>
      </div>
    </form>
  );
}
