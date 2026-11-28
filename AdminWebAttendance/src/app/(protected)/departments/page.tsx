"use client";

import React from "react";
import { Building2 } from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import {
  createDepartment,
  fetchDepartments,
} from "@/lib/firebase/repositories/org";
import { SimpleCatalogManager } from "@/components/features/SimpleCatalogManager";

export default function DepartmentsPage() {
  const { t } = useI18n();
  return (
    <SimpleCatalogManager
      title={t("departments")}
      subtitle={t("departmentsSubtitle")}
      singular={t("department")}
      icon={<Building2 className="h-6 w-6" />}
      fetchItems={fetchDepartments}
      createItem={createDepartment}
    />
  );
}
