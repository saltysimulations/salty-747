import { FailureDefinition, FailureId } from "./types";

export const FAILURE_CATALOG: FailureDefinition[] = [
    {
        id: "ENG_FIRE_1",
        name: "Engine 1 Fire",
        category: "Engines",
        description: "Severe nacelle fire on Engine 1. Pull Fire Handle 1 and discharge Bottle A/B.",
        melNote: "NO DISPATCH — Immediate land nearest suitable airport.",
        severity: "WARNING",
    },
    {
        id: "ENG_FIRE_2",
        name: "Engine 2 Fire",
        category: "Engines",
        description: "Severe nacelle fire on Engine 2. Pull Fire Handle 2 and discharge Bottle A/B.",
        melNote: "NO DISPATCH — Immediate land nearest suitable airport.",
        severity: "WARNING",
    },
    {
        id: "ENG_FIRE_3",
        name: "Engine 3 Fire",
        category: "Engines",
        description: "Severe nacelle fire on Engine 3. Pull Fire Handle 3 and discharge Bottle A/B.",
        melNote: "NO DISPATCH — Immediate land nearest suitable airport.",
        severity: "WARNING",
    },
    {
        id: "ENG_FIRE_4",
        name: "Engine 4 Fire",
        category: "Engines",
        description: "Severe nacelle fire on Engine 4. Pull Fire Handle 4 and discharge Bottle A/B.",
        melNote: "NO DISPATCH — Immediate land nearest suitable airport.",
        severity: "WARNING",
    },
    {
        id: "ENG_FLAMEOUT_1",
        name: "Engine 1 Flameout",
        category: "Engines",
        description: "Uncommanded loss of combustion in Engine 1.",
        melNote: "NO DISPATCH — All 4 engines required for dispatch.",
        severity: "WARNING",
    },
    {
        id: "ENG_FLAMEOUT_2",
        name: "Engine 2 Flameout",
        category: "Engines",
        description: "Uncommanded loss of combustion in Engine 2.",
        melNote: "NO DISPATCH — All 4 engines required for dispatch.",
        severity: "WARNING",
    },
    {
        id: "ENG_FLAMEOUT_3",
        name: "Engine 3 Flameout",
        category: "Engines",
        description: "Uncommanded loss of combustion in Engine 3.",
        melNote: "NO DISPATCH — All 4 engines required for dispatch.",
        severity: "WARNING",
    },
    {
        id: "ENG_FLAMEOUT_4",
        name: "Engine 4 Flameout",
        category: "Engines",
        description: "Uncommanded loss of combustion in Engine 4.",
        melNote: "NO DISPATCH — All 4 engines required for dispatch.",
        severity: "WARNING",
    },
    {
        id: "IDG_FAIL_1",
        name: "IDG 1 Oil / Drive Fault",
        category: "Electrical",
        description: "Engine 1 Integrated Drive Generator fault. Disconnect IDG 1 via overhead panel.",
        melNote: "MEL 24-21: Dispatch allowed with 3 operational IDGs + APU Gen.",
        severity: "CAUTION",
    },
    {
        id: "IDG_FAIL_2",
        name: "IDG 2 Oil / Drive Fault",
        category: "Electrical",
        description: "Engine 2 Integrated Drive Generator fault. Disconnect IDG 2 via overhead panel.",
        melNote: "MEL 24-21: Dispatch allowed with 3 operational IDGs + APU Gen.",
        severity: "CAUTION",
    },
    {
        id: "IDG_FAIL_3",
        name: "IDG 3 Oil / Drive Fault",
        category: "Electrical",
        description: "Engine 3 Integrated Drive Generator fault. Disconnect IDG 3 via overhead panel.",
        melNote: "MEL 24-21: Dispatch allowed with 3 operational IDGs + APU Gen.",
        severity: "CAUTION",
    },
    {
        id: "IDG_FAIL_4",
        name: "IDG 4 Oil / Drive Fault",
        category: "Electrical",
        description: "Engine 4 Integrated Drive Generator fault. Disconnect IDG 4 via overhead panel.",
        melNote: "MEL 24-21: Dispatch allowed with 3 operational IDGs + APU Gen.",
        severity: "CAUTION",
    },
    {
        id: "HYD_LEAK_1",
        name: "Hydraulic System 1 Leak",
        category: "Hydraulics",
        description: "Reservoir fluid loss on Hydraulic System 1 causing low pressure.",
        melNote: "NO DISPATCH — All 4 hydraulic systems required.",
        severity: "CAUTION",
    },
    {
        id: "HYD_LEAK_2",
        name: "Hydraulic System 2 Leak",
        category: "Hydraulics",
        description: "Reservoir fluid loss on Hydraulic System 2 causing low pressure.",
        melNote: "NO DISPATCH — All 4 hydraulic systems required.",
        severity: "CAUTION",
    },
    {
        id: "HYD_LEAK_3",
        name: "Hydraulic System 3 Leak",
        category: "Hydraulics",
        description: "Reservoir fluid loss on Hydraulic System 3 causing low pressure.",
        melNote: "NO DISPATCH — All 4 hydraulic systems required.",
        severity: "CAUTION",
    },
    {
        id: "HYD_LEAK_4",
        name: "Hydraulic System 4 Leak",
        category: "Hydraulics",
        description: "Reservoir fluid loss on Hydraulic System 4 causing low pressure.",
        melNote: "NO DISPATCH — All 4 hydraulic systems required.",
        severity: "CAUTION",
    },
    {
        id: "PACK_FAIL_1",
        name: "Air Conditioning Pack 1 Trip",
        category: "Pneumatics",
        description: "Pack 1 overtemperature / compressor trip.",
        melNote: "MEL 21-51: Dispatch allowed with 2 packs, max FL350.",
        severity: "CAUTION",
    },
    {
        id: "PACK_FAIL_2",
        name: "Air Conditioning Pack 2 Trip",
        category: "Pneumatics",
        description: "Pack 2 overtemperature / compressor trip.",
        melNote: "MEL 21-51: Dispatch allowed with 2 packs, max FL350.",
        severity: "CAUTION",
    },
    {
        id: "PACK_FAIL_3",
        name: "Air Conditioning Pack 3 Trip",
        category: "Pneumatics",
        description: "Pack 3 overtemperature / compressor trip.",
        melNote: "MEL 21-51: Dispatch allowed with 2 packs, max FL350.",
        severity: "CAUTION",
    },
    {
        id: "YAW_DAMPER_FAIL_1",
        name: "Yaw Damper Lower Fault",
        category: "Flight Controls",
        description: "Lower Yaw Damper channel fault.",
        melNote: "MEL 22-21: Dispatch allowed with 1 operational yaw damper.",
        severity: "CAUTION",
    },
    {
        id: "YAW_DAMPER_FAIL_2",
        name: "Yaw Damper Upper Fault",
        category: "Flight Controls",
        description: "Upper Yaw Damper channel fault.",
        melNote: "MEL 22-21: Dispatch allowed with 1 operational yaw damper.",
        severity: "CAUTION",
    },
    {
        id: "BRAKE_OVERHEAT",
        name: "Wheel Brake Overheat",
        category: "Brakes & Gear",
        description: "Excessive brake thermal energy on main landing gear.",
        melNote: "Delay takeoff until brake index < 5 and wheel well cool.",
        severity: "CAUTION",
    },
    {
        id: "CABIN_LEAK",
        name: "Rapid Cabin Depressurization",
        category: "Pneumatics",
        description: "Structural seal / outflow fault causing cabin altitude climb.",
        melNote: "Emergency descent to 10,000 ft / MEA required.",
        severity: "WARNING",
    },
    {
        id: "APU_FIRE",
        name: "APU Fire",
        category: "Engines",
        description: "APU compartment fire detected. Pull APU Fire Handle & discharge bottle.",
        melNote: "MEL 49-10: Dispatch allowed with APU inoperative (check ETOPS).",
        severity: "WARNING",
    },
];

export function applyFailureSideEffects(activeFailures: Set<FailureId>): void {
    for (let i = 1; i <= 4; i++) {
        const fireId = `ENG_FIRE_${i}` as FailureId;
        const flameoutId = `ENG_FLAMEOUT_${i}` as FailureId;
        const idgId = `IDG_FAIL_${i}` as FailureId;
        const hydId = `HYD_LEAK_${i}` as FailureId;

        const fireHandlePulled = SimVar.GetSimVarValue(`L:SALTY_FIRE_HANDLE_${i}`, "Bool") === 1;
        const bottleADisch = SimVar.GetSimVarValue(`L:SALTY_FIRE_BOTTLE_A_${i}`, "Bool") === 1;
        const bottleBDisch = SimVar.GetSimVarValue(`L:SALTY_FIRE_BOTTLE_B_${i}`, "Bool") === 1;

        const hasActiveFire = activeFailures.has(fireId) && !(fireHandlePulled && (bottleADisch || bottleBDisch));
        SimVar.SetSimVarValue(`L:SALTY_FIRE_ENG_${i}`, "Bool", hasActiveFire ? 1 : 0);

        const simEngOnFire = SimVar.GetSimVarValue(`ENG ON FIRE:${i}`, "Bool") === 1;
        if (hasActiveFire && !simEngOnFire) {
            SimVar.SetSimVarValue(`K:TOGGLE_ENGINE${i}_FAILURE`, "Number", 0);
        }

        // Enforce fuel cutoff if fire handle pulled or flameout active
        const combustion = SimVar.GetSimVarValue(`ENG COMBUSTION:${i}`, "Bool") === 1;
        if ((activeFailures.has(flameoutId) || fireHandlePulled) && combustion) {
            SimVar.SetSimVarValue(`B:FUEL_Valve_Flow_Ctrl_${i}_Set`, "Number", 0);
            SimVar.SetSimVarValue(`K:FUELSYSTEM_VALVE_CLOSE`, "Number", i + 4);
        }

        // Enforce IDG failure or manual disconnect
        const idgDisc = SimVar.GetSimVarValue(`L:SALTY_IDG_DISC_${i}`, "Bool") === 1;
        const idgFault = activeFailures.has(idgId);
        SimVar.SetSimVarValue(`L:SALTY_IDG_FAULT_${i}`, "Bool", idgFault ? 1 : 0);
        const genOn = SimVar.GetSimVarValue(`GENERAL ENG GENERATOR SWITCH:${i}`, "Bool") === 1;
        if ((idgDisc || idgFault || fireHandlePulled) && genOn) {
            SimVar.SetSimVarValue(`K:TOGGLE_ALTERNATOR${i}`, "Number", 0);
        }

        // Hydraulic leak flag
        SimVar.SetSimVarValue(`L:SALTY_HYD_LEAK_${i}`, "Bool", activeFailures.has(hydId) ? 1 : 0);
    }

    // Packs 1..3
    for (let p = 1; p <= 3; p++) {
        const packFail = activeFailures.has(`PACK_FAIL_${p}` as FailureId);
        SimVar.SetSimVarValue(`L:SALTY_PACK_FAULT_${p}`, "Bool", packFail ? 1 : 0);
        if (packFail && SimVar.GetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool") === 1) {
            SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool", 0);
        }
    }

    // Yaw dampers 1..2
    for (let y = 1; y <= 2; y++) {
        const ydFail = activeFailures.has(`YAW_DAMPER_FAIL_${y}` as FailureId);
        SimVar.SetSimVarValue(`L:WT_748_Yaw_Damper_Fail:${y}`, "Bool", ydFail ? 1 : 0);
    }

    // APU Fire
    const apuHandlePulled = SimVar.GetSimVarValue("L:SALTY_FIRE_APU_HANDLE", "Bool") === 1;
    const apuDisch = SimVar.GetSimVarValue("L:SALTY_FIRE_APU_DISCH", "Bool") === 1;
    const apuFireActive = activeFailures.has("APU_FIRE") && !(apuHandlePulled && apuDisch);
    SimVar.SetSimVarValue("L:SALTY_APU_FIRE", "Bool", apuFireActive ? 1 : 0);
    if (apuHandlePulled && SimVar.GetSimVarValue("APU PCT RPM", "percent") > 5) {
        SimVar.SetSimVarValue("B:ELECTRICAL_APU_Starter_Set", "Number", 0);
    }
}
