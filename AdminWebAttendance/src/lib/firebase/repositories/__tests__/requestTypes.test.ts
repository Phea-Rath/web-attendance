import { describe, expect, it } from "vitest";
import { countRequestTypes, parseRequestTypeParam } from "../request";

describe("countRequestTypes", () => {
  it("counts each kind separately, whatever the stored spelling", () => {
    expect(
      countRequestTypes(["leave", "over_time", "OT", "Out of Office", "ooo", "ooo", null]),
    ).toEqual({ leave: 2, over_time: 2, out_of_office: 3 });
  });

  it("returns zeros for no requests", () => {
    expect(countRequestTypes([])).toEqual({ leave: 0, over_time: 0, out_of_office: 0 });
  });
});

describe("parseRequestTypeParam", () => {
  it("accepts known types and falls back to all types", () => {
    expect(parseRequestTypeParam("over_time")).toBe("over_time");
    expect(parseRequestTypeParam("nonsense")).toBe("");
    expect(parseRequestTypeParam(null)).toBe("");
  });
});
