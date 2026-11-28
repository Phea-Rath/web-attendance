"use client";

import React from "react";
import { Briefcase } from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import {
  createPosition,
  fetchPositions,
} from "@/lib/firebase/repositories/org";
import { SimpleCatalogManager } from "@/components/features/SimpleCatalogManager";

export default function PositionsPage() {
  const { t } = useI18n();
  return (
    <SimpleCatalogManager
      title={t("positions")}
      subtitle={t("positionsSubtitle")}
      singular={t("position")}
      icon={<Briefcase className="h-6 w-6" />}
      fetchItems={fetchPositions}
      createItem={createPosition}
    />
  );
}
