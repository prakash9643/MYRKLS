export interface CourierCandidate {
  courier_company_id?: unknown;
  courier_name?: unknown;
  rate?: unknown;
  freight_charge?: unknown;
  blocked?: unknown;
  cod?: unknown;
  min_weight?: unknown;
  air_max_weight?: unknown;
  surface_max_weight?: unknown;
  volumetric_max_weight?: unknown;
  estimated_delivery_days?: unknown;
  etd_hours?: unknown;
  etd?: unknown;
}

export interface CourierSelectionInput {
  isCod: boolean;
  weightKg: number;
  volumetricWeightKg: number;
}

export interface SelectedCourier {
  courierId: number;
  courierName: string;
  rate: number;
  estimatedDays: number | null;
  reason: string;
}

const numeric = (value: unknown): number | null => {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (String(value).trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const deliveryDays = (candidate: CourierCandidate): number | null => {
  const days = numeric(candidate.estimated_delivery_days);
  if (days !== null && days >= 0) return days;
  const hours = numeric(candidate.etd_hours);
  return hours !== null && hours >= 0 ? hours / 24 : null;
};

export const selectCheapestEligibleCourier = (
  candidates: CourierCandidate[],
  input: CourierSelectionInput,
): SelectedCourier | null => {
  const eligible = candidates.flatMap((candidate): SelectedCourier[] => {
    const courierId = numeric(candidate.courier_company_id);
    const rate = numeric(candidate.rate) ?? numeric(candidate.freight_charge);
    const name = typeof candidate.courier_name === "string" ? candidate.courier_name.trim() : "";
    const blocked = numeric(candidate.blocked);
    const cod = numeric(candidate.cod);
    const minWeight = numeric(candidate.min_weight);
    const maxWeightLimits = [
      numeric(candidate.air_max_weight),
      numeric(candidate.surface_max_weight),
    ].filter((weight): weight is number => weight !== null && weight > 0);
    const volumetricMaxWeight = numeric(candidate.volumetric_max_weight);
    const chargeWeight = Math.max(input.weightKg, input.volumetricWeightKg);
    const exceedsWeightLimit =
      maxWeightLimits.length > 0 &&
      Math.max(...maxWeightLimits) < chargeWeight;

    if (
      courierId === null ||
      !Number.isInteger(courierId) ||
      rate === null ||
      rate < 0 ||
      !name ||
      blocked !== 0 ||
      (input.isCod && cod !== 1) ||
      (minWeight !== null && chargeWeight < minWeight) ||
      exceedsWeightLimit ||
      (volumetricMaxWeight !== null &&
        volumetricMaxWeight > 0 &&
        input.volumetricWeightKg > volumetricMaxWeight)
    ) {
      return [];
    }

    const estimatedDays = deliveryDays(candidate);
    return [{
      courierId,
      courierName: name,
      rate,
      estimatedDays,
      reason: `Lowest live Shiprocket rate among eligible couriers${estimatedDays === null ? "" : `; estimated ${estimatedDays} days`}.`,
    }];
  });

  eligible.sort((left, right) => {
    if (left.rate !== right.rate) return left.rate - right.rate;
    if (left.estimatedDays === null && right.estimatedDays !== null) return 1;
    if (right.estimatedDays === null && left.estimatedDays !== null) return -1;
    return (left.estimatedDays ?? Number.POSITIVE_INFINITY) -
      (right.estimatedDays ?? Number.POSITIVE_INFINITY);
  });
  return eligible[0] ?? null;
};

export const calculateVolumetricWeightKg = (
  lengthCm: number,
  breadthCm: number,
  heightCm: number,
  divisor: number,
): number => {
  if (
    ![lengthCm, breadthCm, heightCm, divisor].every((value) => Number.isFinite(value) && value > 0)
  ) {
    throw new Error("Package dimensions and volumetric divisor must be positive finite values.");
  }
  return (lengthCm * breadthCm * heightCm) / divisor;
};
