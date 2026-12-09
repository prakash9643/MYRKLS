import { describe, expect, it } from "vitest";
import {
  calculateVolumetricWeightKg,
  selectCheapestEligibleCourier,
} from "./courier-selection.server";

const courier = (overrides: Record<string, unknown> = {}) => ({
  courier_company_id: 1,
  courier_name: "Courier",
  rate: 100,
  freight_charge: 100,
  blocked: 0,
  cod: 1,
  min_weight: 0,
  air_max_weight: 0,
  surface_max_weight: 0,
  volumetric_max_weight: null,
  estimated_delivery_days: "3",
  ...overrides,
});

describe("selectCheapestEligibleCourier", () => {
  it("chooses the lowest eligible live rate, not the first returned courier", () => {
    const selected = selectCheapestEligibleCourier([
      courier({ courier_company_id: 7, courier_name: "Most expensive", rate: 200 }),
      courier({ courier_company_id: 8, courier_name: "Cheapest", rate: 75 }),
    ], { isCod: false, weightKg: 1, volumetricWeightKg: 0.5 });

    expect(selected?.courierId).toBe(8);
    expect(selected?.rate).toBe(75);
  });

  it("excludes blocked, non-COD, and overweight services", () => {
    const selected = selectCheapestEligibleCourier([
      courier({ courier_company_id: 1, rate: 1, blocked: 1 }),
      courier({ courier_company_id: 2, rate: 2, cod: 0 }),
      courier({ courier_company_id: 3, rate: 3, min_weight: 4 }),
      courier({ courier_company_id: 5, rate: 4, air_max_weight: 0.4, surface_max_weight: 0.5 }),
      courier({ courier_company_id: 4, rate: 120 }),
    ], { isCod: true, weightKg: 1, volumetricWeightKg: 0.5 });

    expect(selected?.courierId).toBe(4);
  });

  it("allows a surface service when its limit supports weight beyond the air limit", () => {
    const selected = selectCheapestEligibleCourier([
      courier({
        courier_company_id: 7,
        rate: 60,
        air_max_weight: 0.5,
        surface_max_weight: 5,
      }),
    ], { isCod: false, weightKg: 1, volumetricWeightKg: 0.5 });

    expect(selected?.courierId).toBe(7);
  });

  it("breaks equal-rate ties using fastest known ETA", () => {
    const selected = selectCheapestEligibleCourier([
      courier({ courier_company_id: 5, rate: 80, estimated_delivery_days: "4" }),
      courier({ courier_company_id: 6, rate: 80, estimated_delivery_days: "2" }),
    ], { isCod: false, weightKg: 1, volumetricWeightKg: 0.5 });

    expect(selected?.courierId).toBe(6);
  });

  it("returns no courier for an empty or entirely ineligible response", () => {
    expect(selectCheapestEligibleCourier([], {
      isCod: false,
      weightKg: 1,
      volumetricWeightKg: 0.5,
    })).toBeNull();
  });
});

describe("calculateVolumetricWeightKg", () => {
  it("computes configured volumetric weight and rejects invalid dimensions", () => {
    expect(calculateVolumetricWeightKg(20, 10, 5, 5000)).toBe(0.2);
    expect(() => calculateVolumetricWeightKg(0, 10, 5, 5000)).toThrow();
  });
});
