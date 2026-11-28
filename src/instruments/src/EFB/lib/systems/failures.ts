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
    {
        id: "APU_FAIL",
        name: "APU Failure",
        category: "Engines",
        description: "APU fails and runs down. APU generators and bleed air are lost.",
        melNote: "MEL 49-10: Dispatch allowed with APU inoperative (check ETOPS/air start).",
        severity: "CAUTION",
    },
    {
        id: "HYD_PUMP_FAIL_1",
        name: "Hydraulic Demand Pump 1 Failure",
        category: "Hydraulics",
        description: "System 1 electric demand pump fails; EDP-only operation.",
        melNote: "MEL 29-10: Verify system 1 pressure with EDP before dispatch.",
        severity: "CAUTION",
    },
    {
        id: "HYD_PUMP_FAIL_2",
        name: "Hydraulic Demand Pump 2 Failure",
        category: "Hydraulics",
        description: "System 2 electric demand pump fails; EDP-only operation.",
        melNote: "MEL 29-10: Verify system 2 pressure with EDP before dispatch.",
        severity: "CAUTION",
    },
    {
        id: "HYD_PUMP_FAIL_3",
        name: "Hydraulic Demand Pump 3 Failure",
        category: "Hydraulics",
        description: "System 3 electric demand pump fails; EDP-only operation.",
        melNote: "MEL 29-10: Verify system 3 pressure with EDP before dispatch.",
        severity: "CAUTION",
    },
    {
        id: "HYD_PUMP_FAIL_4",
        name: "Hydraulic Demand Pump 4 Failure",
        category: "Hydraulics",
        description: "System 4 electric demand pump fails; EDP-only operation.",
        melNote: "MEL 29-10: Verify system 4 pressure with EDP before dispatch.",
        severity: "CAUTION",
    },
    {
        id: "BLEED_LEAK_1",
        name: "Engine 1 Bleed Leak",
        category: "Pneumatics",
        description: "Bleed duct leak on engine 1. Bleed valve closes automatically.",
        melNote: "MEL 36-10: Isolate affected bleed and verify duct pressure.",
        severity: "CAUTION",
    },
    {
        id: "BLEED_LEAK_2",
        name: "Engine 2 Bleed Leak",
        category: "Pneumatics",
        description: "Bleed duct leak on engine 2. Bleed valve closes automatically.",
        melNote: "MEL 36-10: Isolate affected bleed and verify duct pressure.",
        severity: "CAUTION",
    },
    {
        id: "BLEED_LEAK_3",
        name: "Engine 3 Bleed Leak",
        category: "Pneumatics",
        description: "Bleed duct leak on engine 3. Bleed valve closes automatically.",
        melNote: "MEL 36-10: Isolate affected bleed and verify duct pressure.",
        severity: "CAUTION",
    },
    {
        id: "BLEED_LEAK_4",
        name: "Engine 4 Bleed Leak",
        category: "Pneumatics",
        description: "Bleed duct leak on engine 4. Bleed valve closes automatically.",
        melNote: "MEL 36-10: Isolate affected bleed and verify duct pressure.",
        severity: "CAUTION",
    },
    {
        id: "FUEL_LEAK_1",
        name: "Engine 1 Fuel Leak",
        category: "Engines",
        description: "Fuel leak downstream of the engine 1 fuel control unit.",
        melNote: "MEL 28-10: Do not dispatch with an active fuel leak.",
        severity: "WARNING",
    },
    {
        id: "FUEL_LEAK_2",
        name: "Engine 2 Fuel Leak",
        category: "Engines",
        description: "Fuel leak downstream of the engine 2 fuel control unit.",
        melNote: "MEL 28-10: Do not dispatch with an active fuel leak.",
        severity: "WARNING",
    },
    {
        id: "FUEL_LEAK_3",
        name: "Engine 3 Fuel Leak",
        category: "Engines",
        description: "Fuel leak downstream of the engine 3 fuel control unit.",
        melNote: "MEL 28-10: Do not dispatch with an active fuel leak.",
        severity: "WARNING",
    },
    {
        id: "FUEL_LEAK_4",
        name: "Engine 4 Fuel Leak",
        category: "Engines",
        description: "Fuel leak downstream of the engine 4 fuel control unit.",
        melNote: "MEL 28-10: Do not dispatch with an active fuel leak.",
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
            SimVar.SetSimVarValue("K:FUELSYSTEM_VALVE_CLOSE", "Number", i + 4);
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

        // Demand pump failure (the coupling layer forces the pump off)
        SimVar.SetSimVarValue(
            `L:SALTY_HYD_PUMP_FAIL_${i}`,
            "Bool",
            activeFailures.has(`HYD_PUMP_FAIL_${i}` as FailureId) ? 1 : 0
        );

        // Bleed duct leak: the affected bleed valve is driven closed and the
        // duct pressure calculation in the coupling layer loses that source.
        const bleedLeak = activeFailures.has(`BLEED_LEAK_${i}` as FailureId);
        SimVar.SetSimVarValue(`L:SALTY_BLEED_LEAK_${i}`, "Bool", bleedLeak ? 1 : 0);
        if (bleedLeak) {
            SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool", 0);
        }

        // Fuel leak flag (MSFS has no writable tank quantity; exposed for EICAS
        // and checklist guidance).
        SimVar.SetSimVarValue(
            `L:SALTY_FUEL_LEAK_${i}`,
            "Bool",
            activeFailures.has(`FUEL_LEAK_${i}` as FailureId) ? 1 : 0
        );
    }

    // APU failure: run the APU down and remove bleed.
    if (activeFailures.has("APU_FAIL")) {
        SimVar.SetSimVarValue("L:XMLVAR_APU_StarterKnob_Pos", "Number", 0);
        SimVar.SetSimVarValue("K:APU_OFF_SWITCH", "Number", 1);
        SimVar.SetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool", 0);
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
        SimVar.SetSimVarValue("L:XMLVAR_APU_StarterKnob_Pos", "Number", 0);
        SimVar.SetSimVarValue("K:APU_OFF_SWITCH", "Number", 1);
    }
}
