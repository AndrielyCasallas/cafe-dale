import { describe, expect, it } from "vitest";
import { canCreateFarm, canCreateHarvest, canManagePhase, roleForPhase } from "./model";

describe("role-based platform capabilities", () => {
  it("assigns each processing stage to its responsible role", () => {
    expect([1, 2, 3, 4, 5, 6].map(roleForPhase)).toEqual([
      "productor",
      "intermediario",
      "centro_acopio",
      "exportadora",
      "comprador_exterior",
      "comprador_exterior",
    ]);
  });

  it("limits farm and harvest creation to producers and administrators", () => {
    expect(canCreateFarm("productor")).toBe(true);
    expect(canCreateHarvest("admin")).toBe(true);
    expect(canCreateFarm("intermediario")).toBe(false);
    expect(canCreateHarvest("comprador_exterior")).toBe(false);
  });

  it("allows evidence and phase management to the assigned role or an administrator", () => {
    expect(canManagePhase("intermediario", 2)).toBe(true);
    expect(canManagePhase("centro_acopio", 2)).toBe(false);
    expect(canManagePhase("admin", 3)).toBe(true);
  });
});
