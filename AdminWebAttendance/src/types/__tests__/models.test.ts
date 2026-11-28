import { describe, expect, it } from "vitest";
import { chunkArray } from "@/lib/firebase/repositories/helpers";
import {
  companyFromMap,
  groupDetailFromMap,
  holidayCoversDate,
  holidayFromMap,
  isNewsExpired,
  newsFromMap,
} from "@/types/models";

describe("models & chunking helpers", () => {
  it("chunks Firestore whereIn lists into <= 30 items", () => {
    const items = Array.from({ length: 65 }, (_, i) => `id_${i}`);
    const chunks = chunkArray(items, 30);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(30);
    expect(chunks[1]).toHaveLength(30);
    expect(chunks[2]).toHaveLength(5);
  });

  it("parses legacy group_details missing status properly", () => {
    const rejectable = groupDetailFromMap({ is_allow_reject: true, employee_in_company: "e1" }, "gd1");
    expect(rejectable.status).toBe("pending");
    expect(rejectable.employeeInCompanyId).toBe("e1");

    const mandatory = groupDetailFromMap({ is_allow_reject: false }, "gd2");
    expect(mandatory.status).toBe("approved");
  });

  it("parses company isolation flag, holiday spans, and news expiration", () => {
    const c = companyFromMap({ name: "Chomnenh", isolation_v1: true }, "c1");
    expect(c.isolationV1).toBe(true);

    const h = holidayFromMap(
      {
        holiday_name: "Pchum Ben",
        start_date: "2026-10-10T00:00:00Z",
        end_date: "2026-10-12T23:59:59Z",
      },
      "h1",
    );
    expect(holidayCoversDate(h, new Date("2026-10-11T12:00:00Z"))).toBe(true);
    expect(holidayCoversDate(h, new Date("2026-10-15T12:00:00Z"))).toBe(false);

    const pastNews = newsFromMap(
      { title: "Old", expired_at: "2020-01-01T00:00:00Z" },
      "n1",
    );
    expect(isNewsExpired(pastNews)).toBe(true);
  });
});
