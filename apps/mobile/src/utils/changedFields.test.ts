import { describe, expect, it } from "vitest";
import { changedFields } from "./changedFields";

const before = { name: "Pip", ac: 15, initiative: 10 };

describe("changedFields", () => {
  it("keeps only what was edited", () => {
    expect(changedFields(before, { name: "Pip", ac: 16, initiative: 10 })).toEqual({ ac: 16 });
  });

  it("is empty when nothing was edited", () => {
    expect(changedFields(before, { ...before })).toEqual({});
  });

  it("keeps a change to 0", () => {
    expect(changedFields(before, { initiative: 0 })).toEqual({ initiative: 0 });
  });
});
