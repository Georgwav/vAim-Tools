import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@vaim-coach/contracts";
import { PACKAGE } from "../src/index.js";

describe("canary", () => {
  it("can import contracts", () => {
    expect(PACKAGE).toBe("canary");
    expect(DEFAULT_CONFIG.schemaVersion).toBe(1);
  });
});
