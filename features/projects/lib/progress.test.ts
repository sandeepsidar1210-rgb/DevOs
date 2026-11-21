import { describe, expect, it } from "vitest";
import { isActive, projectProgress } from "./progress";

const task = (done: boolean) => ({ id: String(Math.random()), title: "t", done });

describe("projectProgress", () => {
  it("is 0 for a project without tasks", () => expect(projectProgress({ tasks: [] })).toBe(0));
  it("rounds the share of done tasks", () => {
    expect(projectProgress({ tasks: [task(true), task(false), task(false)] })).toBe(33);
    expect(projectProgress({ tasks: [task(true), task(true)] })).toBe(100);
  });
});

describe("isActive", () => {
  it("treats in-progress and shipping projects as active", () => {
    expect(isActive("In progress")).toBe(true);
    expect(isActive("Shipping")).toBe(true);
    expect(isActive("Planning")).toBe(false);
    expect(isActive("Paused")).toBe(false);
  });
});
