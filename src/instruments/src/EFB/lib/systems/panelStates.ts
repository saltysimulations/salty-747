import { SaltyDataStore } from "@shared/persistence";
import { PanelStatePreset, SavedPanelState } from "./types";

const SAVED_STATE_KEY = "PANEL_STATE_LAST";

function triggerKey(name: string, val0: number, val1 = 0, val2 = 0): void {
    try {
        if (typeof Coherent !== "undefined" && typeof Coherent.call === "function") {
            Coherent.call("TRIGGER_KEY_EVENT", name, false, val0, val1, val2);
            return;
        }
    } catch {
        // Fallback to SimVar K: event
    }
    SimVar.SetSimVarValue(`K:${name}`, "Number", val0);
}

function setMasterBattery(on: boolean): void {
    SimVar.SetSimVarValue("L:XMLVAR_Battery_Switch_State", "Number", on ? 1 : 0);
    SimVar.SetSimVarValue("K:MASTER_BATTERY_ON", "Number", 1);
    SimVar.SetSimVarValue("K:MASTER_BATTERY_ON", "Number", 2);
}

function setScreenBrightness(pct: number): void {
    [25, 26, 27, 28, 29, 30, 50].forEach((pot) => {
        triggerKey("LIGHT_POTENTIOMETER_SET", pct, pot);
    });
}

function ensureGeneratorsOn(): void {
    for (let i = 1; i <= 4; i++) {
        if (SimVar.GetSimVarValue(`GENERAL ENG GENERATOR SWITCH:${i}`, "Bool") !== 1) {
            SimVar.SetSimVarValue(`K:TOGGLE_ALTERNATOR${i}`, "Number", 1);
        }
    }
}

function setExternalPower(on: boolean): void {
    triggerKey("SET_EXTERNAL_POWER", on ? 1 : 0, 1);
    triggerKey("SET_EXTERNAL_POWER", on ? 1 : 0, 2);
    SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:1", "Bool", on ? 1 : 0);
    SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:2", "Bool", on ? 1 : 0);
}

function setApuGenerator(index: 1 | 2, on: boolean): void {
    const cur = SimVar.GetSimVarValue(`APU GENERATOR SWITCH:${index}`, "Bool") === 1;
    if (cur !== on) {
        triggerKey("APU_GENERATOR_SWITCH_SET", on ? 1 : 0, index);
    }
}

function setEngineFuelValves(open: boolean): void {
    for (let i = 1; i <= 4; i++) {
        // FuelSystem valves 5..8 correspond to Engines 1..4
        SimVar.SetSimVarValue(
            open ? "K:FUELSYSTEM_VALVE_OPEN" : "K:FUELSYSTEM_VALVE_CLOSE",
            "Number",
            i + 4
        );
    }
}

function setAllFuelPumps(on: boolean): void {
    const key = on ? "K:FUELSYSTEM_PUMP_ON" : "K:FUELSYSTEM_PUMP_OFF";
    for (let p = 1; p <= 16; p++) {
        SimVar.SetSimVarValue(key, "Number", p);
    }
    SimVar.SetSimVarValue("L:WT_748_FUEL_PUMP_2_AFT_ON", "Bool", on ? 1 : 0);
    SimVar.SetSimVarValue("L:WT_748_FUEL_PUMP_3_AFT_ON", "Bool", on ? 1 : 0);
}

function setParkingBrake(set: boolean): void {
    const cur = SimVar.GetSimVarValue("BRAKE PARKING INDICATOR", "Bool") === 1;
    if (cur !== set) {
        SimVar.SetSimVarValue("K:PARKING_BRAKES", "Number", 1);
    }
}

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
            SimVar.GetSimVarValue("FUELSYSTEM VALVE SWITCH:5", "Bool"),
            SimVar.GetSimVarValue("FUELSYSTEM VALVE SWITCH:6", "Bool"),
            SimVar.GetSimVarValue("FUELSYSTEM VALVE SWITCH:7", "Bool"),
            SimVar.GetSimVarValue("FUELSYSTEM VALVE SWITCH:8", "Bool"),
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
    setMasterBattery(Boolean(s.battery));
    SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", s.standbyPower ?? 0);
    setExternalPower(Boolean(s.extPower1 || s.extPower2));
    SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:1", "Bool", s.extPower1 ? 1 : 0);
    SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:2", "Bool", s.extPower2 ? 1 : 0);

    const apuOn = (s.apuKnob ?? 0) > 0;
    SimVar.SetSimVarValue("L:XMLVAR_APU_StarterKnob_Pos", "Number", s.apuKnob ?? 0);
    SimVar.SetSimVarValue(apuOn ? "K:APU_STARTER" : "K:APU_OFF_SWITCH", "Number", 1);
    setApuGenerator(1, Boolean(s.apuGen1));
    setApuGenerator(2, Boolean(s.apuGen2));

    s.irsKnobs.forEach((val, idx) => {
        SimVar.SetSimVarValue(`L:B748_IRS_Knob_State:${idx + 1}`, "Number", val);
    });
    if (s.irsKnobs.some((v) => v === 2)) {
        SimVar.SetSimVarValue("H:WT_AUTO_SET_IRS_POS", "Number", 1);
    }
    s.hydDemand.forEach((val, idx) => {
        SimVar.SetSimVarValue(`L:XMLVAR_HYDRAULICS_DEMAND_${idx + 1}`, "Number", val);
    });
    s.bleedOn.forEach((val, idx) => {
        SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${idx + 1}`, "Bool", val ? 1 : 0);
    });
    s.packOn.forEach((val, idx) => {
        SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${idx + 1}`, "Bool", val ? 1 : 0);
    });
    SimVar.SetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool", s.apuBleed ? 1 : 0);
    SimVar.SetSimVarValue("K:NAV_LIGHTS_SET", "Number", s.navLight ? 1 : 0);
    SimVar.SetSimVarValue("K:BEACON_LIGHTS_SET", "Number", s.beaconLight ? 1 : 0);
    SimVar.SetSimVarValue("K:LOGO_LIGHTS_SET", "Number", s.logoLight ? 1 : 0);
    SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", s.seatbelts ?? 0);
    SimVar.SetSimVarValue("L:XMLVAR_EMER_LIGHTS_ARMED", "Number", s.emerLightsArmed ? 1 : 0);
    SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", s.yawDampers[0] ? 1 : 0);
    SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", s.yawDampers[1] ? 1 : 0);
    SimVar.SetSimVarValue(s.yawDampers[0] || s.yawDampers[1] ? "K:YAW_DAMPER_ON" : "K:YAW_DAMPER_OFF", "Number", 1);
    SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", s.chocks ? 1 : 0);
    s.fuelValveCtrl.forEach((val, idx) => {
        SimVar.SetSimVarValue(
            val ? "K:FUELSYSTEM_VALVE_OPEN" : "K:FUELSYSTEM_VALVE_CLOSE",
            "Number",
            idx + 5
        );
    });
}

export function applyPanelPreset(preset: PanelStatePreset): void {
    if (preset === "LAST_SAVED") {
        const saved = loadSavedPanelStateFromStore();
        if (saved) applySavedPanelState(saved);
        return;
    }

    if (preset === "COLD_AND_DARK") {
        // Trigger native RPN ModelBehavior B: commands in 747_8I_INTERIOR.xml
        SimVar.SetSimVarValue("L:SALTY_PANEL_STATE_CMD", "Number", 1);
        // Immediate JS K:/L: enforcement
        setEngineFuelValves(false);
        setAllFuelPumps(false);
        SimVar.SetSimVarValue("K:ENGINE_AUTO_SHUTDOWN", "Number", 1);
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool", 0);
            SimVar.SetSimVarValue(`L:XMLVAR_HYDRAULICS_DEMAND_${i}`, "Number", 0);
        }
        for (let p = 1; p <= 3; p++) {
            SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool", 0);
            SimVar.SetSimVarValue(`L:B748_IRS_Knob_State:${p}`, "Number", 0);
        }
        setApuGenerator(1, false);
        setApuGenerator(2, false);
        SimVar.SetSimVarValue("L:XMLVAR_APU_StarterKnob_Pos", "Number", 0);
        SimVar.SetSimVarValue("K:APU_OFF_SWITCH", "Number", 1);
        SimVar.SetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool", 0);
        setExternalPower(false);
        SimVar.SetSimVarValue("K:NAV_LIGHTS_SET", "Number", 0);
        SimVar.SetSimVarValue("K:BEACON_LIGHTS_SET", "Number", 0);
        SimVar.SetSimVarValue("K:LOGO_LIGHTS_SET", "Number", 0);
        SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", 0);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", 0);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", 0);
        SimVar.SetSimVarValue("K:YAW_DAMPER_OFF", "Number", 1);
        SimVar.SetSimVarValue("L:XMLVAR_EMER_LIGHTS_ARMED", "Number", 0);
        SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", 0);
        setMasterBattery(false);
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", 1);
        setParkingBrake(true);
        return;
    }

    if (preset === "TURNAROUND") {
        // Trigger native RPN ModelBehavior update in 747_8I_INTERIOR.xml (handles B-bus connections)
        SimVar.SetSimVarValue("L:SALTY_PANEL_STATE_CMD", "Number", 2);
        setEngineFuelValves(false);
        setMasterBattery(true);
        SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", 1);
        SimVar.SetSimVarValue("K:AVIONICS_MASTER_SET", "Number", 1);
        setExternalPower(true);
        setScreenBrightness(80);
        SimVar.SetSimVarValue("L:XMLVAR_EMER_LIGHTS_ARMED", "Number", 1);
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool", 1);
            SimVar.SetSimVarValue(`L:XMLVAR_HYDRAULICS_DEMAND_${i}`, "Number", i === 4 ? 3 : 0);
        }
        for (let p = 1; p <= 3; p++) {
            SimVar.SetSimVarValue(`L:B748_IRS_Knob_State:${p}`, "Number", 2);
            SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool", p <= 2 ? 1 : 0);
        }
        SimVar.SetSimVarValue("H:WT_AUTO_SET_IRS_POS", "Number", 1);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", 1);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", 1);
        SimVar.SetSimVarValue("K:YAW_DAMPER_ON", "Number", 1);
        SimVar.SetSimVarValue("K:NAV_LIGHTS_SET", "Number", 1);
        SimVar.SetSimVarValue("K:LOGO_LIGHTS_SET", "Number", 1);
        SimVar.SetSimVarValue("K:BEACON_LIGHTS_SET", "Number", 0);
        SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", 1);
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", 1);
        setParkingBrake(true);
        return;
    }

    if (preset === "READY_FOR_TAKEOFF") {
        // Trigger native RPN ModelBehavior update in 747_8I_INTERIOR.xml (connects buses + autostart)
        SimVar.SetSimVarValue("L:SALTY_PANEL_STATE_CMD", "Number", 3);
        // Immediate JS K:/L: configuration
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", 0);
        SimVar.SetSimVarValue("L:SALTY_AIR_START_UNIT", "Bool", 0);
        setMasterBattery(true);
        SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", 1);
        SimVar.SetSimVarValue("K:AVIONICS_MASTER_SET", "Number", 1);
        setScreenBrightness(85);
        setExternalPower(true);
        SimVar.SetSimVarValue("L:XMLVAR_APU_StarterKnob_Pos", "Number", 2);
        SimVar.SetSimVarValue("K:APU_STARTER", "Number", 1);
        setApuGenerator(1, true);
        setApuGenerator(2, true);
        ensureGeneratorsOn();
        SimVar.SetSimVarValue("L:XMLVAR_EMER_LIGHTS_ARMED", "Number", 1);
        for (let p = 1; p <= 3; p++) {
            SimVar.SetSimVarValue(`L:B748_IRS_Knob_State:${p}`, "Number", 2);
            SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool", 1);
        }
        SimVar.SetSimVarValue("H:WT_AUTO_SET_IRS_POS", "Number", 1);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", 1);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", 1);
        SimVar.SetSimVarValue("K:YAW_DAMPER_ON", "Number", 1);
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool", 1);
            SimVar.SetSimVarValue(`L:XMLVAR_HYDRAULICS_DEMAND_${i}`, "Number", 1);
        }
        setAllFuelPumps(true);
        setEngineFuelValves(true);
        SimVar.SetSimVarValue("K:MIXTURE_RICH", "Number", 1);
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`K:MIXTURE${i}_RICH`, "Number", 1);
        }
        SimVar.SetSimVarValue("K:NAV_LIGHTS_SET", "Number", 1);
        SimVar.SetSimVarValue("K:BEACON_LIGHTS_SET", "Number", 1);
        SimVar.SetSimVarValue("K:LOGO_LIGHTS_SET", "Number", 1);
        SimVar.SetSimVarValue("K:STROBES_SET", "Number", 1);
        SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", 2);
        SimVar.SetSimVarValue("K:AUTOBRAKE_SET", "Number", 0); // RTO
        SimVar.SetSimVarValue("K:ENGINE_AUTO_START", "Number", 1);
        window.setTimeout(() => {
            setEngineFuelValves(true);
            ensureGeneratorsOn();
            SimVar.SetSimVarValue("K:ENGINE_AUTO_START", "Number", 1);
        }, 600);
    }
}
