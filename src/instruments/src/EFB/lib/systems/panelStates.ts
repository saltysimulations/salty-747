import { SaltyDataStore } from "@shared/persistence";
import { acLogger } from "./logger";
import { PanelStatePreset, SavedPanelState } from "./types";

const SAVED_STATE_KEY = "PANEL_STATE_LAST";
const DISPLAY_POTS = [25, 26, 27, 28, 29, 30, 50];
const DISPLAY_CIRCUITS = [21, 22, 23, 24, 25, 26, 27, 28, 29, 118];

export interface PresetVerificationReport {
    ok: boolean;
    preset: PanelStatePreset;
    message: string;
    issues: string[];
}

declare const RegisterViewListener: ((name: string, callback: () => void) => void) | undefined;

let keyListenerRequested = false;
let keyListenerReady = false;
const pendingKeyCalls: Array<{ name: string; bypass: boolean; val0: number; val1: number; val2: number }> = [];
let verifyTimerIds: number[] = [];

function clearVerifyTimers(): void {
    verifyTimerIds.forEach((id) => window.clearTimeout(id));
    verifyTimerIds = [];
}

function flushPendingKeys(): void {
    if (!keyListenerReady || typeof Coherent === "undefined" || typeof Coherent.call !== "function") return;
    while (pendingKeyCalls.length > 0) {
        const next = pendingKeyCalls.shift();
        if (next) {
            try {
                Coherent.call("TRIGGER_KEY_EVENT", next.name, next.bypass, next.val0, next.val1, next.val2);
            } catch (err) {
                acLogger.warn("KEY_EVT", `Queued ${next.name} failed: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }
}

function ensureKeyListener(): void {
    if (keyListenerRequested) return;
    keyListenerRequested = true;
    try {
        if (typeof RegisterViewListener === "function") {
            RegisterViewListener("JS_LISTENER_KEYEVENT", () => {
                keyListenerReady = true;
                flushPendingKeys();
            });
        }
    } catch (err) {
        acLogger.warn("KEY_EVT", `Failed to initialize JS_LISTENER_KEYEVENT: ${err instanceof Error ? err.message : String(err)}`);
    }
}

// Initialize JS_LISTENER_KEYEVENT immediately on load so events aren't dropped on first click.
ensureKeyListener();

/**
 * Triggers an MSFS key event via Coherent with explicit bypass control.
 * If JS_LISTENER_KEYEVENT has not yet finished its async handshake, queues the call and also fires a SimVar K: fallback when safe.
 */
function triggerKey(name: string, bypass: boolean, val0: number, val1 = 0, val2 = 0): void {
    ensureKeyListener();
    try {
        if (typeof Coherent !== "undefined" && typeof Coherent.call === "function") {
            if (keyListenerReady) {
                Coherent.call("TRIGGER_KEY_EVENT", name, bypass, val0, val1, val2);
            } else {
                pendingKeyCalls.push({ name, bypass, val0, val1, val2 });
                if (bypass) {
                    SimVar.SetSimVarValue(`K:${name}`, "Number", val0);
                }
            }
            return;
        }
    } catch (err) {
        acLogger.warn("KEY_EVT", `Coherent.call(${name}) failed, using SimVar fallback: ${err instanceof Error ? err.message : String(err)}`);
    }
    SimVar.SetSimVarValue(`K:${name}`, "Number", val0);
}

function setMasterBattery(on: boolean): void {
    // Only trigger MASTER_BATTERY_ON/OFF cleanly (avoid double-toggling buses 6<->7 or 12<->13 on frame 0).
    triggerKey(on ? "MASTER_BATTERY_ON" : "MASTER_BATTERY_OFF", false, 1, 0, 0);
}

function setScreenBrightness(pct: number): void {
    DISPLAY_POTS.forEach((pot) => {
        SimVar.SetSimVarValue(`K:LIGHT_POTENTIOMETER_${pot}_SET`, "Number", pct);
        triggerKey("LIGHT_POTENTIOMETER_SET", true, pot, pct, 0);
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
    triggerKey("SET_EXTERNAL_POWER", true, 1, on ? 1 : 0, 0);
    triggerKey("SET_EXTERNAL_POWER", true, 2, on ? 1 : 0, 0);
    SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:1", "Bool", on ? 1 : 0);
    SimVar.SetSimVarValue("L:EXT_PWR_COMMANDED:2", "Bool", on ? 1 : 0);
}

function setApuGenerator(index: 1 | 2, on: boolean): void {
    const cur = SimVar.GetSimVarValue(`APU GENERATOR SWITCH:${index}`, "Bool") === 1;
    if (cur !== on) {
        triggerKey("APU_GENERATOR_SWITCH_SET", true, on ? 1 : 0, index, 0);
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

function collectPowerAndEngineDiagnostics() {
    const xmlCmdPending = SimVar.GetSimVarValue("L:SALTY_PANEL_STATE_CMD", "Number");
    const battSwitch = SimVar.GetSimVarValue("L:XMLVAR_Battery_Switch_State", "Number");
    const stbyMode = SimVar.GetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number");
    const mainBusVolts = SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE", "volts");
    const ext1 = SimVar.GetSimVarValue("EXTERNAL POWER ON:1", "Bool") === 1;
    const ext2 = SimVar.GetSimVarValue("EXTERNAL POWER ON:2", "Bool") === 1;
    const pfd1 = SimVar.GetSimVarValue("CIRCUIT ON:21", "Bool") === 1;
    const mfd1 = SimVar.GetSimVarValue("CIRCUIT ON:23", "Bool") === 1;
    const eicas1 = SimVar.GetSimVarValue("CIRCUIT ON:25", "Bool") === 1;
    const cdu1 = SimVar.GetSimVarValue("CIRCUIT ON:27", "Bool") === 1;
    const mcp = SimVar.GetSimVarValue("CIRCUIT ON:13", "Bool") === 1;
    const avionics = SimVar.GetSimVarValue("CIRCUIT ON:118", "Bool") === 1;
    const pot25 = SimVar.GetSimVarValue("LIGHT POTENTIOMETER:25", "percent");
    const ductPsi = SimVar.GetSimVarValue("L:SALTY_BLEED_DUCT_PSI", "psi");
    const valves = [5, 6, 7, 8].map((v) => SimVar.GetSimVarValue(`FUELSYSTEM VALVE SWITCH:${v}`, "Bool") === 1);
    const comb = [1, 2, 3, 4].map((e) => SimVar.GetSimVarValue(`ENG COMBUSTION:${e}`, "Bool") === 1);

    return {
        xmlCmdPending,
        battSwitch,
        stbyMode,
        mainBusVolts,
        ext1,
        ext2,
        pfd1,
        mfd1,
        eicas1,
        cdu1,
        mcp,
        avionics,
        pot25,
        ductPsi,
        valves,
        comb,
    };
}

function recoverDisplayPower(targetBrightness: number): void {
    setMasterBattery(true);
    SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", 1);
    SimVar.SetSimVarValue("K:AVIONICS_MASTER_SET", "Number", 1);
    DISPLAY_CIRCUITS.forEach((idx) => {
        if (SimVar.GetSimVarValue(`CIRCUIT SWITCH ON:${idx}`, "Bool") === 0) {
            triggerKey("ELECTRICAL_CIRCUIT_TOGGLE", true, idx, 0, 0);
        }
    });
    triggerKey("ELECTRICAL_EXECUTE_PROCEDURE", true, 8, 0, 0);
    triggerKey("ELECTRICAL_EXECUTE_PROCEDURE", true, 9, 0, 0);
    setScreenBrightness(targetBrightness);
}

function schedulePresetVerification(
    preset: PanelStatePreset,
    onVerified?: (report: PresetVerificationReport) => void
): void {
    clearVerifyTimers();

    const firstTimer = window.setTimeout(() => {
        const d = collectPowerAndEngineDiagnostics();
        const issues: string[] = [];

        if (d.xmlCmdPending !== 0) {
            const msg = `XML panel-state handler did not consume L:SALTY_PANEL_STATE_CMD=${d.xmlCmdPending}.`;
            issues.push(msg);
            acLogger.error("STATE_XML", msg);
        }

        if (preset === "COLD_AND_DARK") {
            if (d.battSwitch !== 0) issues.push(`Battery switch stayed ON (${d.battSwitch}).`);
            if (d.ext1 || d.ext2) issues.push(`External power stayed connected.`);
            if (d.comb.some(Boolean)) issues.push("Engines still running.");
            if (issues.length > 0) {
                acLogger.warn("STATE_CD", `Cold & Dark incomplete: ${issues.join(" ")}`);
                onVerified?.({ ok: false, preset, message: "Cold & Dark partial", issues });
            } else {
                acLogger.info("STATE_CD", `Verified Cold & Dark (Bus=${d.mainBusVolts.toFixed(1)}V, BattSw=0).`);
                onVerified?.({ ok: true, preset, message: "Verified: Cold & Dark active.", issues: [] });
            }
            return;
        }

        if (preset === "TURNAROUND" || preset === "LAST_SAVED") {
            const displaysOk = d.pfd1 && d.mfd1 && d.eicas1 && d.cdu1 && d.mainBusVolts >= 18;
            if (!displaysOk) {
                acLogger.warn(
                    "STATE_PWR",
                    `${preset} displays partial at +1.4s (Bus=${d.mainBusVolts.toFixed(1)}V Batt=${d.battSwitch} Stby=${d.stbyMode} Ext=${d.ext1}/${d.ext2} PFD1=${d.pfd1} EICAS1=${d.eicas1} CDU1=${d.cdu1} Avionics=${d.avionics} Pot25=${d.pot25.toFixed(0)}%) — running recovery.`
                );
                if (preset === "TURNAROUND") {
                    recoverDisplayPower(80);
                    setExternalPower(true);
                }
                const recheck = window.setTimeout(() => {
                    const d2 = collectPowerAndEngineDiagnostics();
                    const recIssues: string[] = [];
                    if (d2.mainBusVolts < 18) recIssues.push(`Main bus voltage low (${d2.mainBusVolts.toFixed(1)}V).`);
                    if (!d2.pfd1 || !d2.mfd1 || !d2.eicas1 || !d2.cdu1) {
                        recIssues.push(`Displays off (PFD1=${d2.pfd1 ? 1 : 0}, MFD1=${d2.mfd1 ? 1 : 0}, EICAS1=${d2.eicas1 ? 1 : 0}, CDU1=${d2.cdu1 ? 1 : 0}).`);
                    }
                    if (recIssues.length > 0) {
                        acLogger.error("STATE_FAIL", `${preset} display power failed: ${recIssues.join(" ")}`);
                        onVerified?.({ ok: false, preset, message: `${preset} display power issue`, issues: recIssues });
                    } else {
                        acLogger.info("STATE", `${preset} recovered: Bus=${d2.mainBusVolts.toFixed(1)}V, displays ON.`);
                        onVerified?.({ ok: true, preset, message: `Verified: ${preset} active (Bus ${d2.mainBusVolts.toFixed(1)}V, Displays ON).`, issues: [] });
                    }
                }, 1500);
                verifyTimerIds.push(recheck);
            } else {
                acLogger.info("STATE", `${preset} verified: Bus=${d.mainBusVolts.toFixed(1)}V, PFD1/MFD1/EICAS1/CDU1 ON.`);
                onVerified?.({ ok: true, preset, message: `Verified: ${preset} active (Bus ${d.mainBusVolts.toFixed(1)}V, Displays ON).`, issues: [] });
            }
            return;
        }

        if (preset === "READY_FOR_TAKEOFF") {
            if (!d.pfd1 || !d.mfd1 || !d.eicas1 || !d.cdu1 || d.mainBusVolts < 18) {
                acLogger.warn(
                    "STATE_PWR",
                    `READY_FOR_TAKEOFF displays partial at +1.4s (Bus=${d.mainBusVolts.toFixed(1)}V Batt=${d.battSwitch} Stby=${d.stbyMode} PFD1=${d.pfd1} EICAS1=${d.eicas1} CDU1=${d.cdu1} MCP=${d.mcp}) — applying recovery.`
                );
                recoverDisplayPower(85);
            }

            d.valves.forEach((open, idx) => {
                if (!open) SimVar.SetSimVarValue("K:FUELSYSTEM_VALVE_OPEN", "Number", idx + 5);
            });
            d.comb.forEach((running, idx) => {
                if (!running) {
                    SimVar.SetSimVarValue(`K:MIXTURE${idx + 1}_SET`, "Number", 16384);
                    SimVar.SetSimVarValue(`K:TURBINE_IGNITION_SWITCH_SET${idx + 1}`, "Number", 1);
                    if (SimVar.GetSimVarValue(`GENERAL ENG STARTER:${idx + 1}`, "Bool") !== 1) {
                        SimVar.SetSimVarValue(`K:SET_STARTER${idx + 1}_HELD`, "Number", 1);
                    }
                }
            });

            const secondTimer = window.setTimeout(() => {
                const d2 = collectPowerAndEngineDiagnostics();
                const engCount = d2.comb.filter(Boolean).length;
                const finalIssues: string[] = [];

                if (d2.xmlCmdPending !== 0) {
                    finalIssues.push(`XML handler stalled (SALTY_PANEL_STATE_CMD=${d2.xmlCmdPending}).`);
                }
                if (d2.mainBusVolts < 18) {
                    finalIssues.push(`Main bus voltage low (${d2.mainBusVolts.toFixed(1)}V).`);
                }
                if (!d2.pfd1 || !d2.mfd1 || !d2.eicas1 || !d2.cdu1 || !d2.avionics) {
                    finalIssues.push(
                        `Displays/Avionics off (PFD1=${d2.pfd1 ? 1 : 0}, MFD1=${d2.mfd1 ? 1 : 0}, EICAS1=${d2.eicas1 ? 1 : 0}, CDU1=${d2.cdu1 ? 1 : 0}, MCP=${d2.mcp ? 1 : 0}, Avionics=${d2.avionics ? 1 : 0}).`
                    );
                }
                if (engCount < 4) {
                    const closedValves = d2.valves
                        .map((v, i) => (v ? null : `ENG${i + 1}`))
                        .filter(Boolean)
                        .join(",");
                    const offEngs = d2.comb
                        .map((c, i) => (c ? null : `${i + 1}`))
                        .filter(Boolean)
                        .join(",");
                    finalIssues.push(
                        `Engines ${engCount}/4 running (off: ${offEngs}; Bleed=${d2.ductPsi.toFixed(0)} PSI${closedValves ? `; closed fuel valves: ${closedValves}` : ""}).`
                    );
                }

                if (finalIssues.length > 0) {
                    acLogger.error("STATE_FAIL", `READY_FOR_TAKEOFF check at +4.8s failed: ${finalIssues.join(" ")}`);
                    onVerified?.({
                        ok: false,
                        preset,
                        message: "Ready for Takeoff reported issues",
                        issues: finalIssues,
                    });
                } else {
                    const okMsg = `READY_FOR_TAKEOFF verified: Bus=${d2.mainBusVolts.toFixed(1)}V, Displays ON (Pot=${d2.pot25.toFixed(0)}%), Engines 4/4 running.`;
                    acLogger.info("STATE", okMsg);
                    onVerified?.({
                        ok: true,
                        preset,
                        message: `Verified: Ready for Takeoff active (Bus ${d2.mainBusVolts.toFixed(1)}V, Displays ON, Engines 4/4).`,
                        issues: [],
                    });
                }
            }, 3400);
            verifyTimerIds.push(secondTimer);
        }
    }, 1400);

    verifyTimerIds.push(firstTimer);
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
    } catch (err) {
        acLogger.error("STATE_IO", `Corrupt saved panel state JSON: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
}

export function applySavedPanelState(s: SavedPanelState): void {
    setMasterBattery(Boolean(s.battery));
    SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", s.standbyPower ?? 0);
    if (s.battery) {
        SimVar.SetSimVarValue("K:AVIONICS_MASTER_SET", "Number", 1);
        setScreenBrightness(80);
    }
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

export function applyPanelPreset(
    preset: PanelStatePreset,
    onVerified?: (report: PresetVerificationReport) => void
): void {
    acLogger.info("STATE", `Requested panel state preset: ${preset}`);

    if (preset === "LAST_SAVED") {
        const saved = loadSavedPanelStateFromStore();
        if (!saved) {
            const msg = "No saved panel state found in persistence store.";
            acLogger.warn("STATE_IO", msg);
            onVerified?.({ ok: false, preset, message: msg, issues: [msg] });
            return;
        }
        applySavedPanelState(saved);
        schedulePresetVerification(preset, onVerified);
        return;
    }

    if (preset === "COLD_AND_DARK") {
        SimVar.SetSimVarValue("L:SALTY_PANEL_STATE_CMD", "Number", 1);
        SimVar.SetSimVarValue("L:SALTY_TAKEOFF_ASSIST", "Number", 0);
        SimVar.SetSimVarValue("L:SALTY_AIR_START_UNIT", "Bool", 0);
        setEngineFuelValves(false);
        setAllFuelPumps(false);
        SimVar.SetSimVarValue("K:ENGINE_AUTO_SHUTDOWN", "Number", 1);
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`K:MIXTURE${i}_SET`, "Number", 0);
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
        SimVar.SetSimVarValue("K:STROBES_SET", "Number", 0);
        SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", 0);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:1", "Bool", 0);
        SimVar.SetSimVarValue("L:WT_748_Yaw_Damper:2", "Bool", 0);
        SimVar.SetSimVarValue("K:YAW_DAMPER_OFF", "Number", 1);
        SimVar.SetSimVarValue("L:XMLVAR_EMER_LIGHTS_ARMED", "Number", 0);
        SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", 0);
        SimVar.SetSimVarValue("K:AVIONICS_MASTER_SET", "Number", 0);
        setMasterBattery(false);
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", 1);
        setParkingBrake(true);
        schedulePresetVerification(preset, onVerified);
        return;
    }

    if (preset === "TURNAROUND") {
        SimVar.SetSimVarValue("L:SALTY_PANEL_STATE_CMD", "Number", 2);
        SimVar.SetSimVarValue("L:SALTY_TAKEOFF_ASSIST", "Number", 0);
        setEngineFuelValves(false);
        setMasterBattery(true);
        SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", 1);
        SimVar.SetSimVarValue("K:AVIONICS_MASTER_SET", "Number", 1);
        setExternalPower(true);
        setScreenBrightness(80);
        SimVar.SetSimVarValue("L:XMLVAR_EMER_LIGHTS_ARMED", "Number", 1);
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool", 1);
            SimVar.SetSimVarValue(`L:XMLVAR_HYDRAULICS_DEMAND_${i}`, "Number", i === 4 ? 2 : 0);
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
        schedulePresetVerification(preset, onVerified);
        return;
    }

    if (preset === "READY_FOR_TAKEOFF") {
        SimVar.SetSimVarValue("L:SALTY_PANEL_STATE_CMD", "Number", 3);
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", 0);
        SimVar.SetSimVarValue("L:SALTY_AIR_START_UNIT", "Bool", 1);
        setMasterBattery(true);
        SimVar.SetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number", 1);
        SimVar.SetSimVarValue("K:AVIONICS_MASTER_SET", "Number", 1);
        setScreenBrightness(85);
        setExternalPower(true);
        SimVar.SetSimVarValue("L:XMLVAR_APU_StarterKnob_Pos", "Number", 2);
        SimVar.SetSimVarValue("K:APU_STARTER", "Number", 1);
        setApuGenerator(1, true);
        setApuGenerator(2, true);
        SimVar.SetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool", 1);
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
            SimVar.SetSimVarValue(`K:MIXTURE${i}_SET`, "Number", 16384);
        }
        SimVar.SetSimVarValue("K:NAV_LIGHTS_SET", "Number", 1);
        SimVar.SetSimVarValue("K:BEACON_LIGHTS_SET", "Number", 1);
        SimVar.SetSimVarValue("K:LOGO_LIGHTS_SET", "Number", 1);
        SimVar.SetSimVarValue("K:STROBES_SET", "Number", 1);
        SimVar.SetSimVarValue("L:WT_SEAT_BELTS_MODE", "Number", 2);
        SimVar.SetSimVarValue("K:AUTOBRAKE_SET", "Number", 0); // RTO
        SimVar.SetSimVarValue("K:ENGINE_AUTO_START", "Number", 1);
        schedulePresetVerification(preset, onVerified);
    }
}
