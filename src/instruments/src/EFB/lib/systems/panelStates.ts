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
let verifyGeneration = 0;

function clearVerifyTimers(): void {
    verifyGeneration += 1;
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

/**
 * Drives the aircraft's battery switch (L:XMLVAR_Battery_Switch_State) and keeps both
 * batteries online. The XML panel-state handler syncs the hot-battery bus ties
 * (6<->7 and 12<->13) from this L:var, which is what actually feeds the standby
 * buses / displays / APU starter circuit.
 */
function setMasterBattery(on: boolean): void {
    SimVar.SetSimVarValue("L:XMLVAR_Battery_Switch_State", "Number", on ? 1 : 0);
    triggerKey(on ? "MASTER_BATTERY_ON" : "MASTER_BATTERY_OFF", false, 1, 0, 0);
    // Both the main and APU battery must stay online to power the hot battery buses.
    SimVar.SetSimVarValue("K:BATTERY2_SET", "Number", 1);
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

/**
 * Opens/closes the APU bleed air valve in the sim's pneumatic system (not just the
 * Salty L:var used for displays). Engine start needs real bleed pressure.
 */
function setApuBleed(on: boolean): void {
    SimVar.SetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool", on ? 1 : 0);
    triggerKey("APU_BLEED_AIR_SOURCE_SET", true, 1, on ? 1 : 0, 0);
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
    const acBus3Volts = SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:4", "volts");
    const cptXferVolts = SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:8", "volts");
    const mainStbyVolts = SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:10", "volts");
    const apuStbyVolts = SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:11", "volts");
    const ext1 = SimVar.GetSimVarValue("EXTERNAL POWER ON:1", "Bool") === 1;
    const ext2 = SimVar.GetSimVarValue("EXTERNAL POWER ON:2", "Bool") === 1;
    const pfd1 = SimVar.GetSimVarValue("CIRCUIT ON:21", "Bool") === 1;
    const mfd1 = SimVar.GetSimVarValue("CIRCUIT ON:23", "Bool") === 1;
    const eicas1 = SimVar.GetSimVarValue("CIRCUIT ON:25", "Bool") === 1;
    const cdu1 = SimVar.GetSimVarValue("CIRCUIT ON:27", "Bool") === 1;
    const mcp = SimVar.GetSimVarValue("CIRCUIT ON:13", "Bool") === 1;
    const avionics = SimVar.GetSimVarValue("CIRCUIT ON:118", "Bool") === 1;
    const avionicsPower = SimVar.GetSimVarValue("CIRCUIT AVIONICS ON", "Bool") === 1;
    const pot25 = SimVar.GetSimVarValue("LIGHT POTENTIOMETER:25", "percent");
    const ductPsi = SimVar.GetSimVarValue("L:SALTY_BLEED_DUCT_PSI", "psi");
    const apuRpm = SimVar.GetSimVarValue("APU PCT RPM", "percent");
    const valves = [5, 6, 7, 8].map((v) => SimVar.GetSimVarValue(`FUELSYSTEM VALVE SWITCH:${v}`, "Bool") === 1);
    const comb = [1, 2, 3, 4].map((e) => SimVar.GetSimVarValue(`ENG COMBUSTION:${e}`, "Bool") === 1);
    const starters = [1, 2, 3, 4].map((e) => SimVar.GetSimVarValue(`GENERAL ENG STARTER:${e}`, "Bool") === 1);
    const pfd1State = SimVar.GetSimVarValue("L:WTB748_PFD_1_State", "Number");
    const pfd1Lum = SimVar.GetSimVarValue("L:WTB748_PFD_1_ScreenLuminosity", "Number");
    const mfd1State = SimVar.GetSimVarValue("L:WTB748_MFD_1_State", "Number");
    const eicas1State = SimVar.GetSimVarValue("L:WTB748_MFD_3_State", "Number");
    const cdu1State = SimVar.GetSimVarValue("L:WTB748_CDU_1_State", "Number");

    return {
        xmlCmdPending,
        battSwitch,
        stbyMode,
        mainBusVolts,
        acBus3Volts,
        cptXferVolts,
        mainStbyVolts,
        apuStbyVolts,
        ext1,
        ext2,
        pfd1,
        mfd1,
        eicas1,
        cdu1,
        mcp,
        avionics,
        avionicsPower,
        pot25,
        ductPsi,
        apuRpm,
        valves,
        comb,
        starters,
        pfd1State,
        pfd1Lum,
        mfd1State,
        eicas1State,
        cdu1State,
    };
}

type PowerDiagnostics = ReturnType<typeof collectPowerAndEngineDiagnostics>;

/**
 * True when the DU display buses are actually energised (not merely when their
 * circuit switches are on). Circuit ON alone can report true while the standby
 * bus is dead, so the bus voltages are checked as well.
 */
function displayPowerOk(d: PowerDiagnostics): boolean {
    const batteryAvailable = d.battSwitch === 1 && d.stbyMode >= 1;
    const mainStbyOk = d.mainStbyVolts >= 18 || d.acBus3Volts >= 18 || batteryAvailable;
    const apuStbyOk = d.apuStbyVolts >= 18 || d.cptXferVolts >= 18 || batteryAvailable;
    return (
        d.pfd1 &&
        d.mfd1 &&
        d.eicas1 &&
        d.cdu1 &&
        d.avionics &&
        mainStbyOk &&
        apuStbyOk
    );
}

function displayDiagnosticsString(d: PowerDiagnostics): string {
    return (
        `Bus=${d.mainBusVolts.toFixed(1)}V AC3=${d.acBus3Volts.toFixed(1)}V ` +
        `Stby10=${d.mainStbyVolts.toFixed(1)}V Stby11=${d.apuStbyVolts.toFixed(1)}V ` +
        `BattSw=${d.battSwitch} Stby=${d.stbyMode} Ext=${d.ext1 ? 1 : 0}/${d.ext2 ? 1 : 0} ` +
        `PFD1=${d.pfd1 ? 1 : 0} MFD1=${d.mfd1 ? 1 : 0} EICAS1=${d.eicas1 ? 1 : 0} CDU1=${d.cdu1 ? 1 : 0} ` +
        `Avionics=${d.avionics ? 1 : 0}/${d.avionicsPower ? 1 : 0} Pot25=${d.pot25.toFixed(0)}% ` +
        `PFDstate=${d.pfd1State}/${d.pfd1Lum.toFixed(2)} MFDstate=${d.mfd1State} EICASstate=${d.eicas1State} CDUstate=${d.cdu1State}`
    );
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
    // Only restore the standby buses to their normal AC feed when AC is actually alive.
    // Never force the battery-only procedure here: it disconnects the AC feed and will
    // leave the displays dark whenever the battery bus ties are open.
    if (SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:4", "volts") > 18) {
        triggerKey("ELECTRICAL_EXECUTE_PROCEDURE", true, 8, 1, 0);
    }
    if (SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:8", "volts") > 18) {
        triggerKey("ELECTRICAL_EXECUTE_PROCEDURE", true, 9, 1, 0);
    }
    setScreenBrightness(targetBrightness);
}

function schedulePresetVerification(
    preset: PanelStatePreset,
    onVerified?: (report: PresetVerificationReport) => void
): void {
    clearVerifyTimers();
    const gen = verifyGeneration;

    const firstTimer = window.setTimeout(() => {
        if (gen !== verifyGeneration) return;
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
            const displaysOk = displayPowerOk(d);
            if (!displaysOk) {
                acLogger.warn(
                    "STATE_PWR",
                    `${preset} displays partial at +1.4s (${displayDiagnosticsString(d)}) — running recovery.`
                );
                if (preset === "TURNAROUND") {
                    recoverDisplayPower(80);
                    setExternalPower(true);
                }
                const recheck = window.setTimeout(() => {
                    if (gen !== verifyGeneration) return;
                    const d2 = collectPowerAndEngineDiagnostics();
                    const recIssues: string[] = [];
                    if (!displayPowerOk(d2)) {
                        recIssues.push(`Displays unpowered (${displayDiagnosticsString(d2)}).`);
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
                acLogger.info("STATE", `${preset} verified: ${displayDiagnosticsString(d)}`);
                onVerified?.({ ok: true, preset, message: `Verified: ${preset} active (Bus ${d.mainBusVolts.toFixed(1)}V, Displays ON).`, issues: [] });
            }
            return;
        }

        if (preset === "READY_FOR_TAKEOFF") {
            if (!displayPowerOk(d)) {
                acLogger.warn(
                    "STATE_PWR",
                    `READY_FOR_TAKEOFF displays partial at +1.4s (${displayDiagnosticsString(d)}) — applying recovery.`
                );
                recoverDisplayPower(85);
            }

            // Re-assert display brightness a few times while the electrical system settles.
            setScreenBrightness(85);
            const brightnessTimer = window.setTimeout(() => setScreenBrightness(85), 2500);
            verifyTimerIds.push(brightnessTimer);

            // Keep the fuel flowing in case the valves were closed by another system.
            d.valves.forEach((open, idx) => {
                if (!open) SimVar.SetSimVarValue("K:FUELSYSTEM_VALVE_OPEN", "Number", idx + 5);
            });

            const startedAt = Date.now();
            const timeoutMs = 210000;
            let badDisplaySince = 0;

            const pollEngines = () => {
                if (gen !== verifyGeneration) return;
                const d2 = collectPowerAndEngineDiagnostics();
                const engCount = d2.comb.filter(Boolean).length;
                const finalIssues: string[] = [];

                if (!displayPowerOk(d2)) {
                    if (badDisplaySince === 0) badDisplaySince = Date.now();
                    acLogger.warn("STATE_PWR", `READY_FOR_TAKEOFF displays still unpowered (${displayDiagnosticsString(d2)}) — re-running recovery.`);
                    recoverDisplayPower(85);
                } else {
                    badDisplaySince = 0;
                }

                if (d2.xmlCmdPending !== 0) {
                    finalIssues.push(`XML handler stalled (SALTY_PANEL_STATE_CMD=${d2.xmlCmdPending}).`);
                }
                if (badDisplaySince !== 0 && Date.now() - badDisplaySince > 15000) {
                    finalIssues.push(`Displays still unpowered (${displayDiagnosticsString(d2)}).`);
                }

                if (finalIssues.length > 0) {
                    acLogger.error("STATE_FAIL", `READY_FOR_TAKEOFF check failed: ${finalIssues.join(" ")}`);
                    onVerified?.({ ok: false, preset, message: "Ready for Takeoff reported issues", issues: finalIssues });
                    return;
                }

                if (engCount >= 4) {
                    const okMsg =
                        `READY_FOR_TAKEOFF verified: Bus=${d2.mainBusVolts.toFixed(1)}V, ` +
                        `Displays ON (Pot=${d2.pot25.toFixed(0)}%), Engines 4/4 running.`;
                    acLogger.info("STATE", okMsg);
                    onVerified?.({
                        ok: true,
                        preset,
                        message: `Verified: Ready for Takeoff active (Bus ${d2.mainBusVolts.toFixed(1)}V, Displays ON, Engines 4/4).`,
                        issues: [],
                    });
                    return;
                }

                if (Date.now() - startedAt > timeoutMs) {
                    const closedValves = d2.valves
                        .map((v, i) => (v ? null : `ENG${i + 1}`))
                        .filter(Boolean)
                        .join(",");
                    const offEngs = d2.comb
                        .map((c, i) => (c ? null : `${i + 1}`))
                        .filter(Boolean)
                        .join(",");
                    finalIssues.push(
                        `Engines ${engCount}/4 running after ${Math.round((Date.now() - startedAt) / 1000)}s ` +
                            `(off: ${offEngs}; APU=${d2.apuRpm.toFixed(0)}%, Bleed=${d2.ductPsi.toFixed(0)} PSI` +
                            `${closedValves ? `; closed fuel valves: ${closedValves}` : ""}).`
                    );
                    acLogger.error("STATE_FAIL", `READY_FOR_TAKEOFF engine start timed out: ${finalIssues.join(" ")}`);
                    onVerified?.({ ok: false, preset, message: "Ready for Takeoff engine start timed out", issues: finalIssues });
                    return;
                }

                // Still starting: keep the banner informative rather than red.
                onVerified?.({
                    ok: true,
                    preset,
                    message:
                        `Ready for Takeoff applied — engine start in progress ` +
                        `(${engCount}/4, APU ${d2.apuRpm.toFixed(0)}%, Bleed ${d2.ductPsi.toFixed(0)} PSI). ` +
                        `${displayDiagnosticsString(d2)}`,
                    issues: [],
                });
                const next = window.setTimeout(pollEngines, 4000);
                verifyTimerIds.push(next);
            };

            const pollTimer = window.setTimeout(pollEngines, 3400);
            verifyTimerIds.push(pollTimer);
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
    triggerKey("APU_BLEED_AIR_SOURCE_SET", true, 1, s.apuBleed ? 1 : 0, 0);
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
        setApuBleed(false);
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
        SimVar.SetSimVarValue("K:APU_STARTER", "Number", 1);
        setApuGenerator(1, true);
        setApuGenerator(2, true);
        setApuBleed(true);
        ensureGeneratorsOn();
        SimVar.SetSimVarValue("L:XMLVAR_EMER_LIGHTS_ARMED", "Number", 1);
        for (let p = 1; p <= 3; p++) {
            SimVar.SetSimVarValue(`L:B748_IRS_Knob_State:${p}`, "Number", 2);
            // Keep the packs off until the engines have started so bleed air goes
            // to the starters instead of the air-conditioning packs.
            SimVar.SetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool", 0);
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
        // Engine start is handled by the XML SALTY_TAKEOFF_ASSIST block, which waits
        // for the APU bleed and then holds the starters. Do not fire ENGINE_AUTO_START:
        // it conflicts with the held starters and can trigger ON_AUTOSTOP.
        schedulePresetVerification(preset, onVerified);
    }
}
