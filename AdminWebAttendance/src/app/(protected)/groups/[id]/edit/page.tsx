"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  fetchGroupById,
  fetchGroupDetails,
  fetchGroupOnlyDays,
} from "@/lib/firebase/repositories/group";
import type { Group, GroupDetail, GroupOnlyDay } from "@/types/models";
import { GroupForm } from "@/components/features/GroupForm";

export default function EditGroupPage() {
  const params = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<Group | null>(null);
  const [details, setDetails] = useState<GroupDetail[]>([]);
  const [days, setDays] = useState<GroupOnlyDay[]>([]);

  useEffect(() => {
    if (!params.id) return;
    Promise.all([
      fetchGroupById(params.id),
      fetchGroupDetails(params.id),
      fetchGroupOnlyDays(params.id),
    ])
      .then(([g, dList, oList]) => {
        setGroup(g);
        setDetails(dList);
        setDays(oList);
      })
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

  return (
    <GroupForm
      mode="edit"
      initialGroup={group}
      initialDetails={details}
      initialOnlyDays={days}
    />
  );
}
