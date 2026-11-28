"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { fetchNewsById } from "@/lib/firebase/repositories/news";
import type { NewsItem } from "@/types/models";
import { NewsForm } from "@/components/features/NewsForm";

export default function EditNewsPage() {
  const params = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [news, setNews] = useState<NewsItem | null>(null);

  useEffect(() => {
    if (!params.id) return;
    fetchNewsById(params.id)
      .then(setNews)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
      </div>
    );
  }

  return <NewsForm mode="edit" initialNews={news} />;
}
