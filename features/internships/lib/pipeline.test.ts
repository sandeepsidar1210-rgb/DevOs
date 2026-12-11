import { describe, expect, it } from "vitest";
import type { Application, ApplicationStage } from "../types";
import { groupByStage, responseRate, submitted } from "./pipeline";

const app = (id: string, stage: ApplicationStage): Application => ({
  id,
  company: id,
  role: "Intern",
  location: "Remote",
  stage,
  updatedAt: "2026-11-21",
  url: null,
  notes: null,
  rounds: [],
});

const apps = [app("a", "Wishlist"), app("b", "Applied"), app("c", "Applied"), app("d", "Interview"), app("e", "Rejected")];

describe("groupByStage", () => {
  it("puts each application in its column and leaves rejected ones out of the board", () => {
    const groups = groupByStage(apps);
    expect(groups.Applied.map((a) => a.id)).toEqual(["b", "c"]);
    expect(groups.Offer).toEqual([]);
    expect(Object.values(groups).flat()).toHaveLength(4);
  });
});

describe("responseRate", () => {
  it("ignores the wishlist and counts rejections as responses", () => {
    expect(submitted(apps)).toHaveLength(4);
    expect(responseRate(apps)).toBe(50); // d + e out of b, c, d, e
  });
  it("is 0 with nothing submitted", () => expect(responseRate([app("a", "Wishlist")])).toBe(0));
});
