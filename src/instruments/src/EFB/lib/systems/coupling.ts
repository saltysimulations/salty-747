import { CouplingSnapshot, FailureId, HydraulicSystemState } from "./types";

/**
 * Systems-coupling layer.
 *
 * The EFB/EICAS systems model used to be mostly "display only": it computed
 * pressures, leaks and temperatures but did not tell the simulator what to do.
 * This module closes that loop for the parts MSFS exposes:
 *
 *  - hydraulic demand pumps are switched with the real HYDRAULIC SWITCH events
 *    (OFF / AUTO / ON + engine N2 + leak/low-quantity protection),
 *  - the centre crossfeed valves (2/3) are driven from their cockpit switches,
 *  - APU / engine / ASU bleed pressures are published for EICAS/synoptics,
 *  - battery charging and IDG online states are published,
 *  - engine N1/N2/EGT are sampled for limit awareness,
 *  - fuel crossfeed/jettison/imbalance state is exposed.
 *
 * Values that MSFS does not let us write (e.g. individual hydraulic line
 * pressure) are published as L:vars for the displays and documented as
 * limitations in docs/PMDG_REALISM_UPGRADE.md.
 */

const HYD_PUMP_COOLDOWN_MS = 1500;
const lastPumpToggle: number[] = [0, 0, 0, 0];
let lastCrossfeedToggle = 0;

export function createDefaultCoupling(): CouplingSnapshot {
    return {
        hydraulicPumpOn: [true, true, true, true],
        ductPsi: 0,
        apuBleedPsi: 0,
        engineBleedPsi: 0,
        asuPsi: 0,
        fuelCrossfeed: [false, false, false, false],
        fuelJettison: false,
        fuelImbalanceLbs: 0,
        batteryCharging: false,
        batteryAmps: 0,
        idgOnline: [true, true, true, true],
        n1: [0, 0, 0, 0],
        n2: [0, 0, 0, 0],
        egt: [0, 0, 0, 0],
    };
}

function n2Percent(index: number): number {
    return SimVar.GetSimVarValue(`ENG N2 RPM:${index}`, "percent");
}

function isFailure(activeFailures: Set<FailureId>, id: FailureId): boolean {
    return activeFailures.has(id);
}

/**
 * Updates the coupled hydraulic pumps and publishes pump state. Returns the
 * four pump-on booleans.
 */
function syncHydraulicPumps(hyds: HydraulicSystemState[], activeFailures: Set<FailureId>): boolean[] {
    const now = Date.now();
    const result: boolean[] = [false, false, false, false];

    for (let index = 1; index <= 4; index++) {
        const slot = index - 1;
        const mode = SimVar.GetSimVarValue(`L:XMLVAR_HYDRAULICS_DEMAND_${index}`, "Number");
        const current = SimVar.GetSimVarValue(`HYDRAULIC SWITCH:${index}`, "Bool") === 1;
        const pressure = hyds[slot]?.pressurePsi ?? 0;
        const quantity = hyds[slot]?.reservoirQtyPct ?? 100;
        const leaking = SimVar.GetSimVarValue(`L:SALTY_HYD_LEAK_${index}`, "Bool") === 1;
        const pumpFailed = isFailure(activeFailures, `HYD_PUMP_FAIL_${index}` as FailureId);
        const engineDrivenAvailable = n2Percent(index) > 45;

        let desired: boolean;
        if (pumpFailed) {
            desired = false;
        } else if (mode <= 0) {
            desired = false;
        } else if (mode >= 2) {
            desired = true;
        } else {
            // AUTO: the electric demand pump runs when the engine-driven pump
            // cannot carry the system (engine below idle or pressure low).
            // Hysteresis avoids pump chatter around the threshold.
            const threshold = current ? 2200 : 2600;
            desired = !engineDrivenAvailable || pressure < threshold;
        }

        // A leaking system with a low reservoir is protected by shedding the
        // electric pump, which is what the real demand-pump logic does.
        if (leaking && quantity < 15) {
            desired = false;
        }

        if (current !== desired && now - lastPumpToggle[slot] > HYD_PUMP_COOLDOWN_MS) {
            SimVar.SetSimVarValue("K:HYDRAULIC_SWITCH_TOGGLE", "Number", index);
            lastPumpToggle[slot] = now;
            result[slot] = desired;
        } else {
            result[slot] = current;
        }

        SimVar.SetSimVarValue(`L:SALTY_HYD_PUMP_ON:${index}`, "Bool", result[slot] ? 1 : 0);
        SimVar.SetSimVarValue(`L:SALTY_HYD_MODE:${index}`, "Number", mode);
        SimVar.SetSimVarValue(`L:SALTY_HYD_PRESS:${index}`, "psi", hyds[slot]?.pressurePsi ?? 0);
        SimVar.SetSimVarValue(`L:SALTY_HYD_QTY:${index}`, "percent", hyds[slot]?.reservoirQtyPct ?? 0);
        SimVar.SetSimVarValue(`L:SALTY_HYD_TEMP:${index}`, "celsius", hyds[slot]?.fluidTempC ?? 0);
    }

    return result;
}

/**
 * The centre crossfeed valves (2 and 3) are modelled by the Salty switch
 * template as an L:var only. Drive the real sim valves from those switches so
 * the fuel synoptic, imbalance and engine feed react correctly. Valves 1 and 4
 * already use the Asobo valve template, so we only read them back.
 */
function syncFuelCrossfeed(): [boolean, boolean, boolean, boolean] {
    const now = Date.now();
    const result: boolean[] = [false, false, false, false];

    for (let index = 1; index <= 4; index++) {
        const slot = index - 1;
        const valveSwitch = SimVar.GetSimVarValue(`FUELSYSTEM VALVE SWITCH:${index}`, "Bool") === 1;

        if (index === 2 || index === 3) {
            const desired = SimVar.GetSimVarValue(`L:WT_748_FUEL_XFEED:${index}`, "Bool") === 1;
            if (desired !== valveSwitch && now - lastCrossfeedToggle > 1000) {
                SimVar.SetSimVarValue(
                    desired ? "K:FUELSYSTEM_VALVE_OPEN" : "K:FUELSYSTEM_VALVE_CLOSE",
                    "Number",
                    index
                );
                lastCrossfeedToggle = now;
            }
            result[slot] = desired;
        } else {
            result[slot] = valveSwitch;
            SimVar.SetSimVarValue(`L:WT_748_FUEL_XFEED:${index}`, "Bool", valveSwitch ? 1 : 0);
        }

        SimVar.SetSimVarValue(`L:SALTY_FUEL_XFEED_${index}`, "Bool", result[slot] ? 1 : 0);
    }

    return result as [boolean, boolean, boolean, boolean];
}

function publishPneumatics(ductPsi: number): { apuPsi: number; engPsi: number; asuPsi: number } {
    const apuRpm = SimVar.GetSimVarValue("APU PCT RPM", "percent");
    const apuBleedSwitch = SimVar.GetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool") === 1;
    const asuConnected =
        SimVar.GetSimVarValue("L:SALTY_AIR_START_UNIT", "Bool") === 1 &&
        SimVar.GetSimVarValue("SIM ON GROUND", "Bool") === 1;

    const apuPsi = apuBleedSwitch && apuRpm > 85 ? 38 : 0;
    let engPsi = 0;
    for (let index = 1; index <= 4; index++) {
        const n2 = n2Percent(index);
        const bleedOn = SimVar.GetSimVarValue(`L:WT_748_BLEED_ON:${index}`, "Bool") === 1;
        if (n2 > 50 && bleedOn) {
            engPsi = Math.max(engPsi, 36);
        }
    }
    const asuPsi = asuConnected ? 42 : 0;

    SimVar.SetSimVarValue("L:SALTY_APU_BLEED_PSI", "psi", apuPsi);
    SimVar.SetSimVarValue("L:SALTY_ENG_BLEED_PSI", "psi", engPsi);
    SimVar.SetSimVarValue("L:SALTY_ASU_BLEED_PSI", "psi", asuPsi);
    SimVar.SetSimVarValue("L:SALTY_BLEED_DUCT_PSI", "psi", ductPsi);

    return { apuPsi, engPsi, asuPsi };
}

function publishElectrical(activeFailures: Set<FailureId>): {
    batteryCharging: boolean;
    batteryAmps: number;
    idgOnline: [boolean, boolean, boolean, boolean];
} {
    const batteryAmps = Number(SimVar.GetSimVarValue("ELECTRICAL BATTERY LOAD", "amperes").toFixed(1));
    const batteryCharging = batteryAmps < -0.5;

    const idgOnline = [1, 2, 3, 4].map((index) => {
        const switchOn = SimVar.GetSimVarValue(`GENERAL ENG GENERATOR SWITCH:${index}`, "Bool") === 1;
        const failed = isFailure(activeFailures, `IDG_FAIL_${index}` as FailureId);
        const disconnected = SimVar.GetSimVarValue(`L:SALTY_IDG_DISC_${index}`, "Bool") === 1;
        return switchOn && !failed && !disconnected;
    }) as [boolean, boolean, boolean, boolean];

    idgOnline.forEach((online, index) => {
        SimVar.SetSimVarValue(`L:SALTY_IDG_ONLINE_${index + 1}`, "Bool", online ? 1 : 0);
    });
    SimVar.SetSimVarValue("L:SALTY_BAT_CHARGING", "Bool", batteryCharging ? 1 : 0);

    return { batteryCharging, batteryAmps, idgOnline };
}

function publishEngines(): {
    n1: [number, number, number, number];
    n2: [number, number, number, number];
    egt: [number, number, number, number];
} {
    const n1 = [1, 2, 3, 4].map((index) => Number(SimVar.GetSimVarValue(`ENG N1 RPM:${index}`, "percent").toFixed(1))) as [
        number,
        number,
        number,
        number,
    ];
    const n2 = [1, 2, 3, 4].map((index) => Number(SimVar.GetSimVarValue(`ENG N2 RPM:${index}`, "percent").toFixed(1))) as [
        number,
        number,
        number,
        number,
    ];
    const egt = [1, 2, 3, 4].map((index) =>
        Number(SimVar.GetSimVarValue(`ENG EXHAUST GAS TEMPERATURE:${index}`, "celsius").toFixed(0))
    ) as [number, number, number, number];

    for (let index = 1; index <= 4; index++) {
        SimVar.SetSimVarValue(`L:SALTY_ENG_N1_${index}`, "percent", n1[index - 1]);
        SimVar.SetSimVarValue(`L:SALTY_ENG_N2_${index}`, "percent", n2[index - 1]);
        SimVar.SetSimVarValue(`L:SALTY_ENG_EGT_${index}`, "celsius", egt[index - 1]);
        // Limit awareness for EICAS/checklist use (not a full FADEC override).
        SimVar.SetSimVarValue(
            `L:SALTY_ENG_OVERLIMIT_${index}`,
            "Bool",
            n1[index - 1] > 105 || n2[index - 1] > 105 || egt[index - 1] > 950 ? 1 : 0
        );
    }

    return { n1, n2, egt };
}

export function updateCoupling(
    hyds: HydraulicSystemState[],
    activeFailures: Set<FailureId>,
    ductPsi: number
): CouplingSnapshot {
    const hydraulicPumpOn = syncHydraulicPumps(hyds, activeFailures) as [boolean, boolean, boolean, boolean];
    const fuelCrossfeed = syncFuelCrossfeed();
    const { apuPsi, engPsi, asuPsi } = publishPneumatics(ductPsi);
    const { batteryCharging, batteryAmps, idgOnline } = publishElectrical(activeFailures);
    const { n1, n2, egt } = publishEngines();

    // Fuel imbalance is published for the fuel synoptic / checklists. Quantities
    // come from the sim's own tanks so it also reacts to crossfeed and burn.
    const leftLbs =
        SimVar.GetSimVarValue("FUEL TANK LEFT MAIN QUANTITY", "pounds") +
        SimVar.GetSimVarValue("FUEL TANK LEFT AUX QUANTITY", "pounds") +
        SimVar.GetSimVarValue("FUEL TANK LEFT TIP QUANTITY", "pounds");
    const rightLbs =
        SimVar.GetSimVarValue("FUEL TANK RIGHT MAIN QUANTITY", "pounds") +
        SimVar.GetSimVarValue("FUEL TANK RIGHT AUX QUANTITY", "pounds") +
        SimVar.GetSimVarValue("FUEL TANK RIGHT TIP QUANTITY", "pounds");
    const fuelImbalanceLbs = Math.round(leftLbs - rightLbs);
    const fuelJettison = SimVar.GetSimVarValue("L:SALTY_FUEL_JETTISON", "Bool") === 1;

    SimVar.SetSimVarValue("L:SALTY_FUEL_IMBALANCE_LBS", "pounds", fuelImbalanceLbs);
    SimVar.SetSimVarValue("L:SALTY_FUEL_JETTISON", "Bool", fuelJettison ? 1 : 0);

    return {
        hydraulicPumpOn,
        ductPsi,
        apuBleedPsi: apuPsi,
        engineBleedPsi: engPsi,
        asuPsi,
        fuelCrossfeed,
        fuelJettison,
        fuelImbalanceLbs,
        batteryCharging,
        batteryAmps,
        idgOnline,
        n1,
        n2,
        egt,
    };
}
