import { SaltyDataStore } from "@shared/persistence";
import { PanelStatePreset, SavedPanelState } from "./types";

const SAVED_STATE_KEY = "PANEL_STATE_LAST";

export function captureCurrentPanelState(): SavedPanelState {
    return {
        timestamp: new Date().toISOString(),
        battery: SimVar.GetSimVarValue("ELECTRICAL MASTER BATTERY:1", "Bool"),
        standbyPower: SimVar.GetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number"),
        extPower1: SimVar.GetSimVarValue("EXTERNAL POWER ON:1", "Bool"),
        extPower2: SimVar.GetSimVarValue("EXTERNAL POWER ON:2", "Bool"),
        apuKnob: SimVar.GetSimVarValue("L:XMLVAR_APU_StarterKnob_Pos", "Number"),
        apuGen1: SimVar.GetSimVarValue("APU GENERATOR SWITCH:1", "Bool"),
        apuGen2: SimVar.GetSimVarValue("APU GENERATOR SWITCH:2", "Bool"),
        irsKnobs: [
            SimVar.GetSimVarValue("L:B748_IRS_Knob_State:1", "Number"),
            SimVar.GetSimVarValue("L:B748_IRS_Knob_State:2", "Number"),
            SimVar.GetSimVarValue("L:B748_IRS_Knob_State:3", "Number"),
        ],
        hydDemand: [
            SimVar.GetSimVarValue("L:XMLVAR_HYDRAULICS_DEMAND_1", "Number"),
            SimVar.GetSimVarValue("L:XMLVAR_HYDRAULICS_DEMAND_2", "Number"),
            SimVar.GetSimVarValue("L:XMLVAR_HYDRAULICS_DEMAND_3", "Number"),
            SimVar.GetSimVarValue("L:XMLVAR_HYDRAULICS_DEMAND_4", "Number"),
        ],
        bleedOn: [
            SimVar.GetSimVarValue("L:WT_748_BLEED_ON:1", "Bool"),
            SimVar.GetSimVarValue("L:WT_748_BLEED_ON:2", "Bool"),
            SimVar.GetSimVarValue("L:WT_748_BLEED_ON:3", "Bool"),
            SimVar.GetSimVarValue("L:WT_748_BLEED_ON:4", "Bool"),
        ],
        packOn: [
            SimVar.GetSimVarValue("L:WT_748_PACK_ON:1", "Bool"),
            SimVar.GetSimVarValue("L:WT_748_PACK_ON:2", "Bool"),
            SimVar.GetSimVarValue("L:WT_748_PACK_ON:3", "Bool"),
        ],
        apuBleed: SimVar.GetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool"),
        navLight: SimVar.GetSimVarValue("LIGHT NAV", "Bool"),
        beaconLight: SimVar.GetSimVarValue("LIGHT BEACON", "Bool"),
        logoLight: SimVar.GetSimVarValue("LIGHT LOGO", "Bool"),
        seatbelts: SimVar.GetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number"),
        emerLightsArmed: SimVar.GetSimVarValue("L:XMLVAR_EMER_LIGHTS_ARMED", "Number"),
        yawDampers: [
            SimVar.GetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool"),
            SimVar.GetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool"),
        ],
        chocks: SimVar.GetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool"),
        fuelValveCtrl: [
            SimVar.GetSimVarValue("GENERAL ENG FUEL VALVE:1", "Bool"),
            SimVar.GetSimVarValue("GENERAL ENG FUEL VALVE:2", "Bool"),
            SimVar.GetSimVarValue("GENERAL ENG FUEL VALVE:3", "Bool"),
            SimVar.GetSimVarValue("GENERAL ENG FUEL VALVE:4", "Bool"),
        ],
    };
}

export function savePanelStateToStore(state: SavedPanelState): void {
    SaltyDataStore.set(SAVED_STATE_KEY, JSON.stringify(state));
}

export function loadSavedPanelStateFromStore(): SavedPanelState | null {
    const raw = SaltyDataStore.get(SAVED_STATE_KEY, "");
    if (!raw) return null;
    try {
        return JSON.parse(raw) as SavedPanelState;
    } catch {
        return null;
    }
}

export function applySavedPanelState(s: SavedPanelState): void {
    SimVar.SetSimVarValue("B:ELECTRICAL_Battery_Switch_Set", "Number", s.battery ? 1 : 0);
    SimVar.SetSimVarValue("B:AIRLINER_Standby_Power_Selector_Set", "Number", s.standbyPower ?? 0);
    SimVar.SetSimVarValue("K:2:SET_EXTERNAL_POWER", "Number", s.extPower1 ? 1 : 0);
    SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:1", "Bool", s.extPower1 ? 1 : 0);
    SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:2", "Bool", s.extPower2 ? 1 : 0);
    SimVar.SetSimVarValue("B:ELECTRICAL_APU_Starter_Set", "Number", s.apuKnob ?? 0);
    SimVar.SetSimVarValue("B:ELECTRICAL_APU_Generator_1_Set", "Number", s.apuGen1 ? 1 : 0);
    SimVar.SetSimVarValue("B:ELECTRICAL_APU_Generator_2_Set", "Number", s.apuGen2 ? 1 : 0);

    s.irsKnobs.forEach((val, idx) => {
        SimVar.SetSimVarValue(`B:AIRLINER_IRS_Switch_${idx + 1}_Set`, "Number", val);
    });
    s.hydDemand.forEach((val, idx) => {
        SimVar.SetSimVarValue(`B:AIRLINER_hydraulic_elec_pump_${idx + 5}_Set`, "Number", val);
    });
    s.bleedOn.forEach((val, idx) => {
        SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${idx + 1}`, "Bool", val ? 1 : 0);
    });
    s.packOn.forEach((val, idx) => {
        SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${idx + 1}`, "Bool", val ? 1 : 0);
    });
    SimVar.SetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool", s.apuBleed ? 1 : 0);
    SimVar.SetSimVarValue("B:LIGHTING_NAV_0_Set", "Number", s.navLight ? 1 : 0);
    SimVar.SetSimVarValue("B:LIGHTING_BEACON_1_Set", "Number", s.beaconLight ? 1 : 0);
    SimVar.SetSimVarValue("B:LIGHTING_LOGO_0_Set", "Number", s.logoLight ? 1 : 0);
    SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", s.seatbelts ?? 0);
    SimVar.SetSimVarValue("B:ELECTRICAL_EmerLights_Cover_Set", "Number", s.emerLightsArmed ? 0 : 1);
    SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", s.yawDampers[0] ? 1 : 0);
    SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", s.yawDampers[1] ? 1 : 0);
    SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", s.chocks ? 1 : 0);
    s.fuelValveCtrl.forEach((val, idx) => {
        SimVar.SetSimVarValue(`B:FUEL_Valve_Flow_Ctrl_${idx + 1}_Set`, "Number", val ? 1 : 0);
    });
}

export function applyPanelPreset(preset: PanelStatePreset): void {
    if (preset === "LAST_SAVED") {
        const saved = loadSavedPanelStateFromStore();
        if (saved) applySavedPanelState(saved);
        return;
    }

    if (preset === "COLD_AND_DARK") {
        // Shut down engines and cut fuel valves
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`B:FUEL_Valve_Flow_Ctrl_${i}_Set`, "Number", 0);
            SimVar.SetSimVarValue(`B:ENGINE_Throttle_${i}_Set`, "Number", 0);
            SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool", 0);
            SimVar.SetSimVarValue(`B:AIRLINER_hydraulic_elec_pump_${i + 4}_Set`, "Number", 0);
        }
        for (let p = 1; p <= 3; p++) {
            SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool", 0);
            SimVar.SetSimVarValue(`B:AIRLINER_IRS_Switch_${p}_Set`, "Number", 0);
        }
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Fwd_1_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Aft_1_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Fwd_2_Set", "Number", 0);
        SimVar.SetSimVarValue("L:WT_748_FUEL_PUMP_2_AFT_ON", "Bool", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Fwd_2_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Aft_2_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Ctr_Tank_L_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Ctr_Tank_R_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Stab_L_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Stab_R_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Fwd_3_Set", "Number", 0);
        SimVar.SetSimVarValue("L:WT_748_FUEL_PUMP_3_AFT_ON", "Bool", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Fwd_3_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Aft_3_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Fwd_4_Set", "Number", 0);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Aft_4_Set", "Number", 0);

        SimVar.SetSimVarValue("B:ELECTRICAL_APU_Generator_1_Set", "Number", 0);
        SimVar.SetSimVarValue("B:ELECTRICAL_APU_Generator_2_Set", "Number", 0);
        SimVar.SetSimVarValue("B:ELECTRICAL_APU_Starter_Set", "Number", 0);
        SimVar.SetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool", 0);
        SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:1", "Bool", 0);
        SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:2", "Bool", 0);
        SimVar.SetSimVarValue("B:LIGHTING_NAV_0_Set", "Number", 0);
        SimVar.SetSimVarValue("B:LIGHTING_BEACON_1_Set", "Number", 0);
        SimVar.SetSimVarValue("B:LIGHTING_LOGO_0_Set", "Number", 0);
        SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", 0);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", 0);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", 0);
        SimVar.SetSimVarValue("B:ELECTRICAL_EmerLights_Cover_Set", "Number", 1);
        SimVar.SetSimVarValue("B:ELECTRICAL_EmerLights_Set", "Number", 0);
        SimVar.SetSimVarValue("B:AIRLINER_Standby_Power_Selector_Set", "Number", 0);
        SimVar.SetSimVarValue("B:ELECTRICAL_Battery_Switch_Set", "Number", 0);
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", 1);
        if (!SimVar.GetSimVarValue("BRAKE PARKING INDICATOR", "Bool")) {
            SimVar.SetSimVarValue("K:PARKING_BRAKES", "Number", 1);
        }
        return;
    }

    if (preset === "TURNAROUND") {
        // Aircraft parked at gate on external power, IRS aligning/nav, packs running, fuel & engines off
        SimVar.SetSimVarValue("B:ELECTRICAL_Battery_Switch_Set", "Number", 1);
        SimVar.SetSimVarValue("B:AIRLINER_Standby_Power_Selector_Set", "Number", 1);
        SimVar.SetSimVarValue("K:SET_EXTERNAL_POWER", "Number", 1);
        SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:1", "Bool", 1);
        SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:2", "Bool", 1);
        SimVar.SetSimVarValue("B:ELECTRICAL_EmerLights_Cover_Set", "Number", 0);
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`B:FUEL_Valve_Flow_Ctrl_${i}_Set`, "Number", 0);
            SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool", 1);
            SimVar.SetSimVarValue(`B:AIRLINER_hydraulic_elec_pump_${i + 4}_Set`, "Number", i === 4 ? 3 : 0);
        }
        for (let p = 1; p <= 3; p++) {
            SimVar.SetSimVarValue(`B:AIRLINER_IRS_Switch_${p}_Set`, "Number", 2);
            SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool", p <= 2 ? 1 : 0);
        }
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", 1);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", 1);
        SimVar.SetSimVarValue("B:LIGHTING_NAV_0_Set", "Number", 1);
        SimVar.SetSimVarValue("B:LIGHTING_LOGO_0_Set", "Number", 1);
        SimVar.SetSimVarValue("B:LIGHTING_BEACON_1_Set", "Number", 0);
        SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", 1);
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", 1);
        SimVar.SetSimVarValue("H:WT_AUTO_SET_IRS_POS", "Number", 1);
        return;
    }

    if (preset === "READY_FOR_TAKEOFF") {
        SimVar.SetSimVarValue("B:ELECTRICAL_Battery_Switch_Set", "Number", 1);
        SimVar.SetSimVarValue("B:AIRLINER_Standby_Power_Selector_Set", "Number", 1);
        SimVar.SetSimVarValue("B:ELECTRICAL_EmerLights_Cover_Set", "Number", 0);
        for (let p = 1; p <= 3; p++) {
            SimVar.SetSimVarValue(`B:AIRLINER_IRS_Switch_${p}_Set`, "Number", 2);
            SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool", 1);
        }
        SimVar.SetSimVarValue("H:WT_AUTO_SET_IRS_POS", "Number", 1);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", 1);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", 1);
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool", 1);
            SimVar.SetSimVarValue(`B:AIRLINER_hydraulic_elec_pump_${i + 4}_Set`, "Number", 1);
            SimVar.SetSimVarValue(`B:FUEL_Valve_Flow_Ctrl_${i}_Set`, "Number", 1);
        }
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Fwd_1_Set", "Number", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Aft_1_Set", "Number", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Fwd_2_Set", "Number", 1);
        SimVar.SetSimVarValue("L:WT_748_FUEL_PUMP_2_AFT_ON", "Bool", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Fwd_2_Set", "Number", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Aft_2_Set", "Number", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Fwd_3_Set", "Number", 1);
        SimVar.SetSimVarValue("L:WT_748_FUEL_PUMP_3_AFT_ON", "Bool", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Fwd_3_Set", "Number", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Aft_3_Set", "Number", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Fwd_4_Set", "Number", 1);
        SimVar.SetSimVarValue("B:FUEL_Pump_Main_Aft_4_Set", "Number", 1);
        SimVar.SetSimVarValue("B:LIGHTING_NAV_0_Set", "Number", 1);
        SimVar.SetSimVarValue("B:LIGHTING_BEACON_1_Set", "Number", 1);
        SimVar.SetSimVarValue("B:LIGHTING_LOGO_0_Set", "Number", 1);
        SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", 2);
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", 0);
        SimVar.SetSimVarValue("K:AUTOBRAKE_SET", "Number", 0); // RTO
        SimVar.SetSimVarValue("K:ENGINE_AUTO_START", "Number", 1);
    }
}
