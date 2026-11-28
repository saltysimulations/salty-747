export type RunwayCondition = "DRY" | "WET" | "CONTAMINATED";
export type TakeoffFlaps = 10 | 20;
export type ThrustRating = "TO" | "TO1" | "TO2";
export type LandingFlaps = 25 | 30;
export type AutobrakeSetting = "1" | "2" | "3" | "4" | "MAX";

export interface TakeoffInput {
    weightLbs: number;
    cgPct: number;
    runwayLengthFt: number;
    runwayElevationFt: number;
    runwaySlopePct: number;
    headwindKts: number; // positive = headwind, negative = tailwind
    crosswindKts?: number;
    oatC: number;
    qnhHpa: number;
    condition: RunwayCondition;
    flaps: TakeoffFlaps;
    rating: ThrustRating;
    assumedTempC: number | null;
    packsOn: boolean;
    antiIceOn: boolean;
}

export interface TakeoffResult {
    v1: number;
    vr: number;
    v2: number;
    stabTrimUnits: number;
    todrFt: number;
    marginFt: number;
    maxAssumedTempC: number;
    deratePct: number;
    valid: boolean;
    warnings: string[];
}

export interface LandingInput {
    weightLbs: number;
    runwayLengthFt: number;
    runwayElevationFt: number;
    runwaySlopePct: number;
    headwindKts: number;
    crosswindKts?: number;
    gustKts: number;
    oatC: number;
    condition: RunwayCondition;
    flaps: LandingFlaps;
    autobrake: AutobrakeSetting;
    reversersActive: boolean;
}

export interface LandingResult {
    vref: number;
    vapp: number;
    ldrActualFt: number;
    ldrFactoredFt: number;
    marginFt: number;
    valid: boolean;
    warnings: string[];
}

export function calculateTakeoffPerformance(input: TakeoffInput): TakeoffResult {
    const warnings: string[] = [];
    const wTons = Math.max(400, Math.min(1000, input.weightLbs / 1000)); // in 1000 lbs

    if (input.weightLbs > 987000) {
        warnings.push("Weight exceeds 747-8i MTOW (987,000 lbs)");
    }
    if (input.headwindKts < -15) {
        warnings.push("Tailwind exceeds 15 kt operational limit");
    }
    const maxXwind = input.condition === "DRY" ? 35 : input.condition === "WET" ? 25 : 15;
    if ((input.crosswindKts ?? 0) > maxXwind) {
        warnings.push(`Crosswind (${input.crosswindKts} kt) exceeds ${maxXwind} kt ${input.condition} limit`);
    }

    // Base V-speeds calibrated to Boeing 747-8i QRH/FCOM trends
    const weightRatio = (wTons - 500) / 487; // 0 at 500k, 1 at 987k
    const flapsDelta = input.flaps === 20 ? -8 : 0;
    const baseV1 = 122 + 44 * weightRatio + flapsDelta;
    const baseVr = 128 + 47 * weightRatio + flapsDelta;
    const baseV2 = 138 + 47 * weightRatio + (input.flaps === 20 ? -7 : 0);

    // Thrust rating & Assumed Temp effect
    const ratingDerate = input.rating === "TO" ? 0 : input.rating === "TO1" ? 10 : 20;
    const refFlatTempC = 30 + input.runwayElevationFt * 0.0005;
    let atmExtraDerate = 0;
    if (input.assumedTempC !== null && input.assumedTempC > input.oatC) {
        if (input.assumedTempC > 65) {
            warnings.push("Assumed Temp capped at +65°C");
        }
        const effectiveAtm = Math.min(65, input.assumedTempC);
        atmExtraDerate = Math.max(0, (effectiveAtm - Math.max(input.oatC, refFlatTempC)) * 0.45);
    }
    const totalDeratePct = Math.min(25, ratingDerate + atmExtraDerate);
    const maxAssumedTempC = Math.round(Math.min(65, Math.max(input.oatC, refFlatTempC + (25 - ratingDerate) / 0.45)));

    // Wet/Contaminated V1 reduction
    const condV1Adj = input.condition === "DRY" ? 0 : input.condition === "WET" ? -5 : -10;
    const windV1Adj = input.headwindKts < 0 ? input.headwindKts * 0.35 : input.headwindKts * 0.1;

    const v1 = Math.round(Math.max(105, baseV1 + condV1Adj + windV1Adj - totalDeratePct * 0.15));
    const vr = Math.round(Math.max(v1 + 2, baseVr));
    const v2 = Math.round(Math.max(vr + 6, baseV2));

    // Stabilizer Trim: 747-8i ~8.5 units at 11% MAC down to ~2.8 units at 33% MAC
    const clampedCg = Math.max(11, Math.min(33, input.cgPct || 22));
    const stabTrimUnits = Number((8.5 - ((clampedCg - 11) / 22) * 5.7).toFixed(1));

    // Takeoff Distance Required (TODR)
    const baseDist = 5200 + weightRatio * 5250; // ~5,200 ft light to ~10,450 ft MTOW sea level ISA
    const elevFactor = 1 + (Math.max(0, input.runwayElevationFt) / 1000) * 0.075;
    const tempAboveIsa = Math.max(0, input.oatC - (15 - 0.00198 * input.runwayElevationFt));
    const tempFactor = 1 + tempAboveIsa * 0.011;
    const derateFactor = 1 + totalDeratePct * 0.0135;
    const flapFactor = input.flaps === 20 ? 0.93 : 1.0;
    const windFactor = input.headwindKts >= 0 ? 1 - input.headwindKts * 0.006 : 1 + Math.abs(input.headwindKts) * 0.022;
    const slopeFactor = 1 + input.runwaySlopePct * 0.04;
    const condFactor = input.condition === "DRY" ? 1.0 : input.condition === "WET" ? 1.14 : 1.32;
    const bleedFactor = (input.packsOn ? 1.025 : 1.0) * (input.antiIceOn ? 1.03 : 1.0);
    const qnhFactor = 1 + ((1013.25 - input.qnhHpa) / 34) * 0.03;

    const todrFt = Math.round(
        baseDist * elevFactor * tempFactor * derateFactor * flapFactor * windFactor * slopeFactor * condFactor * bleedFactor * qnhFactor
    );
    const marginFt = Math.round(input.runwayLengthFt - todrFt);
    const valid = marginFt >= 0 && warnings.length === 0;
    if (marginFt < 0) {
        warnings.push(`Runway insufficient by ${Math.abs(marginFt).toLocaleString()} ft`);
    }

    return {
        v1,
        vr,
        v2,
        stabTrimUnits,
        todrFt,
        marginFt,
        maxAssumedTempC,
        deratePct: Number(totalDeratePct.toFixed(1)),
        valid,
        warnings,
    };
}

export function calculateLandingPerformance(input: LandingInput): LandingResult {
    const warnings: string[] = [];
    const wTons = Math.max(400, Math.min(900, input.weightLbs / 1000));

    if (input.weightLbs > 763000) {
        warnings.push("Weight exceeds 747-8i MLW (763,000 lbs)");
    }
    const maxXwind = input.condition === "DRY" ? 35 : input.condition === "WET" ? 25 : 15;
    if ((input.crosswindKts ?? 0) > maxXwind) {
        warnings.push(`Crosswind (${input.crosswindKts} kt) exceeds ${maxXwind} kt ${input.condition} limit`);
    }

    const weightRatio = (wTons - 450) / 313; // 0 at 450k, 1 at 763k
    const flapBaseVref = input.flaps === 30 ? 124 : 131;
    const vref = Math.round(flapBaseVref + weightRatio * 34);
    const windAdditive = Math.min(20, Math.max(5, Math.round(Math.max(0, input.headwindKts) * 0.5 + input.gustKts)));
    const vapp = vref + windAdditive;

    const abMultiplier: Record<AutobrakeSetting, number> = {
        "1": 1.38,
        "2": 1.24,
        "3": 1.12,
        "4": 1.03,
        MAX: 0.94,
    };

    const baseLdr = (4200 + weightRatio * 1950) * (input.flaps === 25 ? 1.07 : 1.0);
    const elevFactor = 1 + (Math.max(0, input.runwayElevationFt) / 1000) * 0.035;
    const windFactor = input.headwindKts >= 0 ? 1 - input.headwindKts * 0.006 : 1 + Math.abs(input.headwindKts) * 0.025;
    const slopeFactor = 1 - input.runwaySlopePct * 0.03;
    const condFactor = input.condition === "DRY" ? 1.0 : input.condition === "WET" ? 1.25 : 1.58;
    const revFactor = input.reversersActive ? 1.0 : 1.12;

    const ldrActualFt = Math.round(
        baseLdr * abMultiplier[input.autobrake] * elevFactor * windFactor * slopeFactor * condFactor * revFactor
    );
    const ldrFactoredFt = Math.round(ldrActualFt * 1.15);
    const marginFt = Math.round(input.runwayLengthFt - ldrFactoredFt);
    const valid = marginFt >= 0 && warnings.length === 0;

    if (marginFt < 0) {
        warnings.push(`Factored LDR exceeds LDA by ${Math.abs(marginFt).toLocaleString()} ft`);
    }

    return {
        vref,
        vapp,
        ldrActualFt,
        ldrFactoredFt,
        marginFt,
        valid,
        warnings,
    };
}
