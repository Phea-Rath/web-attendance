#!/usr/bin/env node
// Read-only: lists schedule_overrides (approved shift swaps) of a company
// with employee names, to check swap / cover / change data.
//
// Setup (once, does not touch package.json):
//   npm i --no-save firebase-admin
//   gcloud auth application-default login      # or set GOOGLE_APPLICATION_CREDENTIALS
//
// Usage:
//   node scripts/list-schedule-overrides.mjs --project <firebase-project-id> \
//     --company <companyId> [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--json]
//
// It only reads; it never writes to Firestore.

import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const projectId = arg("project", process.env.GCLOUD_PROJECT);
const companyId = arg("company");
const from = arg("from", "0000-01-01");
const to = arg("to", "9999-12-31");
const asJson = process.argv.includes("--json");

if (!projectId || !companyId) {
  console.error("Usage: node scripts/list-schedule-overrides.mjs --project <id> --company <companyId> [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--json]");
  process.exit(1);
}

initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore();

// Query by company only and filter dates here: no composite index needed.
const [ovSnap, empSnap] = await Promise.all([
  db.collection("schedule_overrides").where("company_id", "==", companyId).get(),
  db.collection("employee_in_company").where("company_id", "==", companyId).get(),
]);

const empById = Object.fromEntries(empSnap.docs.map((d) => [d.id, d.data()]));
const profileCache = {};
async function nameOf(eic) {
  if (!eic) return "";
  const emp = empById[eic];
  if (!emp) return eic;
  const uid = emp.user_id;
  if (uid && !(uid in profileCache)) {
    const p = await db.collection("profiles").doc(uid).get();
    profileCache[uid] = p.exists ? p.data().name : null;
  }
  return (uid && profileCache[uid]) || emp.staff_id || eic;
}

const overrides = ovSnap.docs
  .map((d) => ({ id: d.id, ...d.data() }))
  .filter((o) => o.date >= from && o.date <= to)
  .sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));

const rows = [];
for (const o of overrides) {
  const add = [];
  for (const a of o.add ?? []) {
    add.push({
      shift_id: a.shift_id,
      time_id: a.time_id ?? null,
      for: await nameOf(a.for_eic),
      for_eic: a.for_eic ?? null,
      swap_id: a.swap_id ?? null,
    });
  }
  rows.push({
    date: o.date,
    employee: await nameOf(o.employee_in_company_id),
    eic: o.employee_in_company_id,
    remove: o.remove ?? [],
    add,
  });
}

if (asJson) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  console.log(`${rows.length} override(s) for company ${companyId} (${from} .. ${to})\n`);
  for (const r of rows) {
    console.log(`${r.date}  ${r.employee} (${r.eic})`);
    console.log(`   remove: ${r.remove.length ? r.remove.join(", ") : "-"}`);
    if (r.add.length === 0) console.log("   add:    -");
    for (const a of r.add) {
      console.log(
        `   add:    shift ${a.shift_id} time ${a.time_id ?? "-"}  for ${a.for || "-"}  swap ${a.swap_id ?? "-"}`,
      );
    }
  }
  // Same inference the reports use: a one-way cover has no reciprocal add.
  const byKey = Object.fromEntries(rows.map((r) => [`${r.eic}_${r.date}`, r]));
  const kinds = rows.flatMap((r) =>
    r.add
      .filter((a) => a.for_eic && a.for_eic !== r.eic)
      .map((a) => {
        const back = byKey[`${a.for_eic}_${r.date}`]?.add.some((x) => x.for_eic === r.eic);
        return `${r.date}  ${r.employee} <- ${a.for}: ${back ? "SWAP (two-way, no OT)" : "COVER (one-way, OT if completed)"}`;
      }),
  );
  if (kinds.length) console.log("\nInferred kind:\n" + kinds.join("\n"));
}
