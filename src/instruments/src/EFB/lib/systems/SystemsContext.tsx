import React, { createContext, FC, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { SaltyDataStore } from "@shared/persistence";
import { useSetting } from "../../hooks/useSettings";
import { BoeingIrsAlignTimeMode } from "../settings";
import { applyFailureSideEffects, FAILURE_CATALOG } from "./failures";
import { createDefaultCoupling, updateCoupling } from "./coupling";
import {
    applyPanelPreset,
    captureCurrentPanelState,
    loadSavedPanelStateFromStore,
    PresetVerificationReport,
    savePanelStateToStore,
} from "./panelStates";
import { acLogger } from "./logger";
import {
    AirframeWearState,
    BrakeUnitState,
    FailureId,
    HydraulicSystemState,
    IruMode,
    IruUnitState,
    PanelStatePreset,
    SystemsSnapshot,
} from "./types";

const WEAR_KEY = "AIRFRAME_WEAR_V1";
const AUTO_SAVE_KEY = "PANEL_STATE_AUTOSAVE";

const defaultWear: AirframeWearState = {
    flightHours: 0,
    cycles: 0,
    brakeWearPct: [4, 4, 4, 4],
    hydFluidPct: [100, 100, 100, 100],
    oilLevelPct: [96, 97, 95, 96],
};

function loadWear(): AirframeWearState {
    const raw = SaltyDataStore.get(WEAR_KEY, "");
    if (!raw) return defaultWear;
    try {
        return { ...defaultWear, ...JSON.parse(raw) };
    } catch {
        return defaultWear;
    }
}

export interface PresetStatusState {
    pending: boolean;
    ok: boolean;
    preset: PanelStatePreset;
    message: string;
    issues: string[];
    timestamp: string;
}

interface SystemsContextValue {
    snapshot: SystemsSnapshot;
    lastPresetStatus: PresetStatusState | null;
    triggerFailure: (id: FailureId) => void;
    clearFailure: (id: FailureId) => void;
    clearAllFailures: () => void;
    setRandomFailuresEnabled: (enabled: boolean) => void;
    setMtbfHours: (hours: number) => void;
    serviceAirframe: () => void;
    loadPanelPreset: (preset: PanelStatePreset) => void;
    saveCurrentState: () => void;
    setAutoSaveEnabled: (enabled: boolean) => void;
    toggleChocks: () => void;
    toggleAirStartUnit: () => void;
    toggleFireTest: () => void;
    toggleLampTest: () => void;
}

const initialSnapshot: SystemsSnapshot = {
    irus: [
        { index: 1, knobPos: 0, mode: "OFF", alignSecondsRemaining: 0, alignTotalSeconds: 0, driftNm: 0, motionFault: false },
        { index: 2, knobPos: 0, mode: "OFF", alignSecondsRemaining: 0, alignTotalSeconds: 0, driftNm: 0, motionFault: false },
        { index: 3, knobPos: 0, mode: "OFF", alignSecondsRemaining: 0, alignTotalSeconds: 0, driftNm: 0, motionFault: false },
    ],
    hydraulics: [
        { index: 1, pressurePsi: 0, reservoirQtyPct: 100, fluidTempC: 22, demandMode: 0, edpActive: false, leaking: false },
        { index: 2, pressurePsi: 0, reservoirQtyPct: 100, fluidTempC: 22, demandMode: 0, edpActive: false, leaking: false },
        { index: 3, pressurePsi: 0, reservoirQtyPct: 100, fluidTempC: 22, demandMode: 0, edpActive: false, leaking: false },
        { index: 4, pressurePsi: 0, reservoirQtyPct: 100, fluidTempC: 22, demandMode: 0, edpActive: false, leaking: false },
    ],
    brakes: [
        { bogie: "L WING", tempC: 24, boeingIndex: 0, wearPct: 4, overheat: false },
        { bogie: "R WING", tempC: 24, boeingIndex: 0, wearPct: 4, overheat: false },
        { bogie: "L BODY", tempC: 24, boeingIndex: 0, wearPct: 4, overheat: false },
        { bogie: "R BODY", tempC: 24, boeingIndex: 0, wearPct: 4, overheat: false },
    ],
    electrical: {
        batteryOn: false,
        standbyMode: 0,
        extPwr1On: false,
        extPwr2On: false,
        apuGen1On: false,
        apuGen2On: false,
        idgConnected: [true, true, true, true],
        idgFailed: [false, false, false, false],
        utilityPowerL: true,
        utilityPowerR: true,
        mainBusVolts: 0,
        batteryAmps: 0,
    },
    pneumatics: {
        bleedOn: [false, false, false, false],
        apuBleedOn: false,
        packOn: [false, false, false],
        islnClosed: [false, false],
        cabinAltFt: 0,
        cabinDiffPsi: 0,
        cabinVsFpm: 0,
        outflowManualL: false,
        outflowManualR: false,
    },
    coupling: createDefaultCoupling(),
    activeFailures: [],
    randomFailuresEnabled: false,
    mtbfHours: 250,
    chocksSet: false,
    airStartConnected: false,
    fireTestActive: false,
    lampTestActive: false,
    wear: defaultWear,
    lastSavedTimestamp: null,
    autoSaveEnabled: false,
};

const SystemsContext = createContext<SystemsContextValue>({
    snapshot: initialSnapshot,
    lastPresetStatus: null,
    triggerFailure: () => {},
    clearFailure: () => {},
    clearAllFailures: () => {},
    setRandomFailuresEnabled: () => {},
    setMtbfHours: () => {},
    serviceAirframe: () => {},
    loadPanelPreset: () => {},
    saveCurrentState: () => {},
    setAutoSaveEnabled: () => {},
    toggleChocks: () => {},
    toggleAirStartUnit: () => {},
    toggleFireTest: () => {},
    toggleLampTest: () => {},
});

export const useSystems = (): SystemsContextValue => useContext(SystemsContext);

export const SystemsProvider: FC<{ children: ReactNode | ReactNode[] }> = ({ children }) => {
    const [irsAlignSetting] = useSetting("boeingMsfsIrsAlignTime");
    const [snapshot, setSnapshot] = useState<SystemsSnapshot>(() => {
        const saved = loadSavedPanelStateFromStore();
        return {
            ...initialSnapshot,
            wear: loadWear(),
            lastSavedTimestamp: saved?.timestamp ?? null,
            autoSaveEnabled: SaltyDataStore.get(AUTO_SAVE_KEY, "0") === "1",
        };
    });

    const activeFailuresRef = useRef<Set<FailureId>>(new Set());
    const [lastPresetStatus, setLastPresetStatus] = useState<PresetStatusState | null>(null);
    const randomEnabledRef = useRef<boolean>(false);
    const mtbfRef = useRef<number>(250);
    const wearRef = useRef<AirframeWearState>(loadWear());
    const irusRef = useRef<[IruUnitState, IruUnitState, IruUnitState]>(initialSnapshot.irus);
    const brakeTempsRef = useRef<[number, number, number, number]>([25, 25, 25, 25]);
    const hydTempsRef = useRef<[number, number, number, number]>([25, 25, 25, 25]);
    const lastOnGroundRef = useRef<boolean>(true);
    const tickCountRef = useRef<number>(0);
    const irsSettingRef = useRef(irsAlignSetting);

    useEffect(() => {
        irsSettingRef.current = irsAlignSetting;
    }, [irsAlignSetting]);

    const triggerFailure = useCallback((id: FailureId) => {
        activeFailuresRef.current.add(id);
        acLogger.warn("FAIL", `Triggered failure: ${id}`);
    }, []);

    const clearFailure = useCallback((id: FailureId) => {
        activeFailuresRef.current.delete(id);
        const matchEng = id.match(/(\d)$/);
        if (matchEng) {
            const idx = parseInt(matchEng[1], 10);
            if (id.startsWith("ENG_FIRE_")) {
                SimVar.SetSimVarValue(`L:SALTY_FIRE_ENG_${idx}`, "Bool", 0);
                SimVar.SetSimVarValue(`L:SALTY_FIRE_HANDLE_${idx}`, "Bool", 0);
                SimVar.SetSimVarValue(`L:SALTY_FIRE_BOTTLE_A_${idx}`, "Bool", 0);
                SimVar.SetSimVarValue(`L:SALTY_FIRE_BOTTLE_B_${idx}`, "Bool", 0);
            }
            if (id.startsWith("IDG_FAIL_")) {
                SimVar.SetSimVarValue(`L:SALTY_IDG_FAULT_${idx}`, "Bool", 0);
            }
            if (id.startsWith("HYD_LEAK_")) {
                SimVar.SetSimVarValue(`L:SALTY_HYD_LEAK_${idx}`, "Bool", 0);
                wearRef.current.hydFluidPct[idx - 1] = 100;
            }
            if (id.startsWith("PACK_FAIL_")) {
                SimVar.SetSimVarValue(`L:SALTY_PACK_FAULT_${idx}`, "Bool", 0);
            }
            if (id.startsWith("YAW_DAMPER_FAIL_")) {
                SimVar.SetSimVarValue(`L:WT_748_Yaw_Damper_Fail:${idx}`, "Bool", 0);
            }
        }
        if (id === "APU_FIRE") {
            SimVar.SetSimVarValue("L:SALTY_APU_FIRE", "Bool", 0);
            SimVar.SetSimVarValue("L:SALTY_FIRE_APU_HANDLE", "Bool", 0);
            SimVar.SetSimVarValue("L:SALTY_FIRE_APU_DISCH", "Bool", 0);
        }
        if (id === "BRAKE_OVERHEAT") {
            brakeTempsRef.current = [35, 35, 35, 35];
            SimVar.SetSimVarValue("L:SALTY_BRAKE_OVERHEAT", "Bool", 0);
        }
    }, []);

    const clearAllFailures = useCallback(() => {
        const list = Array.from(activeFailuresRef.current);
        list.forEach(clearFailure);
    }, [clearFailure]);

    const setRandomFailuresEnabled = useCallback((enabled: boolean) => {
        randomEnabledRef.current = enabled;
        setSnapshot((prev) => ({ ...prev, randomFailuresEnabled: enabled }));
    }, []);

    const setMtbfHours = useCallback((hours: number) => {
        const clamped = Math.max(10, Math.min(2000, hours));
        mtbfRef.current = clamped;
        setSnapshot((prev) => ({ ...prev, mtbfHours: clamped }));
    }, []);

    const serviceAirframe = useCallback(() => {
        clearAllFailures();
        brakeTempsRef.current = [25, 25, 25, 25];
        wearRef.current = {
            ...wearRef.current,
            brakeWearPct: [0, 0, 0, 0],
            hydFluidPct: [100, 100, 100, 100],
            oilLevelPct: [100, 100, 100, 100],
        };
        SaltyDataStore.set(WEAR_KEY, JSON.stringify(wearRef.current));
        for (let i = 1; i <= 4; i++) {
            SimVar.SetSimVarValue(`L:SALTY_IDG_DISC_${i}`, "Bool", 0);
        }
    }, [clearAllFailures]);

    const loadPanelPreset = useCallback((preset: PanelStatePreset) => {
        try {
            if (preset === "READY_FOR_TAKEOFF") {
                clearAllFailures();
            }
            setLastPresetStatus({
                pending: true,
                ok: true,
                preset,
                message: `Applying ${preset}... verifying SimVars & buses`,
                issues: [],
                timestamp: new Date().toISOString(),
            });
            applyPanelPreset(preset, (report: PresetVerificationReport) => {
                setLastPresetStatus({
                    pending: false,
                    ok: report.ok,
                    preset: report.preset,
                    message: report.message,
                    issues: report.issues,
                    timestamp: new Date().toISOString(),
                });
            });
        } catch (err) {
            const msg = `Failed to apply ${preset}: ${err instanceof Error ? err.message : String(err)}`;
            acLogger.error("STATE", msg);
            setLastPresetStatus({
                pending: false,
                ok: false,
                preset,
                message: msg,
                issues: [msg],
                timestamp: new Date().toISOString(),
            });
        }
    }, [clearAllFailures]);

    const saveCurrentState = useCallback(() => {
        const state = captureCurrentPanelState();
        savePanelStateToStore(state);
        setSnapshot((prev) => ({ ...prev, lastSavedTimestamp: state.timestamp }));
    }, []);

    const setAutoSaveEnabled = useCallback((enabled: boolean) => {
        SaltyDataStore.set(AUTO_SAVE_KEY, enabled ? "1" : "0");
        setSnapshot((prev) => ({ ...prev, autoSaveEnabled: enabled }));
    }, []);

    const toggleChocks = useCallback(() => {
        const cur = SimVar.GetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool") === 1;
        SimVar.SetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool", cur ? 0 : 1);
    }, []);

    const toggleAirStartUnit = useCallback(() => {
        const cur = SimVar.GetSimVarValue("L:SALTY_AIR_START_UNIT", "Bool") === 1;
        SimVar.SetSimVarValue("L:SALTY_AIR_START_UNIT", "Bool", cur ? 0 : 1);
    }, []);

    const toggleFireTest = useCallback(() => {
        const cur = SimVar.GetSimVarValue("L:SALTY_FIRE_TEST", "Bool") === 1;
        SimVar.SetSimVarValue("L:SALTY_FIRE_TEST", "Bool", cur ? 0 : 1);
    }, []);

    const toggleLampTest = useCallback(() => {
        const cur = SimVar.GetSimVarValue("L:SALTY_LAMP_TEST", "Bool") === 1;
        SimVar.SetSimVarValue("L:SALTY_LAMP_TEST", "Bool", cur ? 0 : 1);
    }, []);

    useEffect(() => {
        const DT = 0.5; // 2 Hz simulation tick

        const interval = window.setInterval(() => {
            try {
            tickCountRef.current += 1;
            acLogger.recordTick();

            const onGround = SimVar.GetSimVarValue("SIM ON GROUND", "Bool") === 1;
            const groundSpeedKts = SimVar.GetSimVarValue("GROUND VELOCITY", "knots");
            const oatC = SimVar.GetSimVarValue("AMBIENT TEMPERATURE", "celsius");
            const latDeg = Math.abs(SimVar.GetSimVarValue("PLANE LATITUDE", "degrees"));
            const gearPos = SimVar.GetSimVarValue("GEAR HANDLE POSITION", "Bool") === 1;

            // Flight hours & landing cycles
            if (!onGround) {
                wearRef.current.flightHours += DT / 3600;
            }
            if (!lastOnGroundRef.current && onGround) {
                wearRef.current.cycles += 1;
            }
            lastOnGroundRef.current = onGround;

            // Wheel chocks enforcement on ground
            const chocksSet = SimVar.GetSimVarValue("L:SALTY_WHEEL_CHOCKS", "Bool") === 1;
            if (chocksSet && onGround && !SimVar.GetSimVarValue("BRAKE PARKING INDICATOR", "Bool")) {
                SimVar.SetSimVarValue("K:PARKING_BRAKES", "Number", 1);
            }

            // Air Start Unit & Bleed Duct Pressure + Bleed-Air Engine Start Gating
            const airStartConnected = SimVar.GetSimVarValue("L:SALTY_AIR_START_UNIT", "Bool") === 1;
            const apuRpm = SimVar.GetSimVarValue("APU PCT RPM", "percent");
            const apuBleedSwitch = SimVar.GetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool") === 1;
            const asuPsi = airStartConnected && onGround ? 42 : 0;
            SimVar.SetSimVarValue("L:SALTY_PNEU_ASU_PSI", "psi", asuPsi);

            let maxEngBleedPsi = 0;
            for (let i = 1; i <= 4; i++) {
                const n2 = SimVar.GetSimVarValue(`ENG N2 RPM:${i}`, "percent");
                const bleedOn = SimVar.GetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool") === 1;
                if (n2 > 50 && bleedOn) {
                    maxEngBleedPsi = Math.max(maxEngBleedPsi, 36);
                }
            }
            const apuBleedPsi = apuRpm > 85 && apuBleedSwitch ? 38 : 0;
            const ductPsi = Math.max(asuPsi, apuBleedPsi, maxEngBleedPsi);
            SimVar.SetSimVarValue("L:SALTY_BLEED_DUCT_PSI", "psi", ductPsi);

            // High-speed outboard aileron lockout & hydraulic degradation state
            const iasKts = SimVar.GetSimVarValue("AIRSPEED INDICATED", "knots");
            const flapsPct = SimVar.GetSimVarValue("TRAILING EDGE FLAPS LEFT PERCENT", "percent");
            SimVar.SetSimVarValue("L:SALTY_OUTBD_AIL_LOCKOUT", "Bool", iasKts > 240 && flapsPct < 1 ? 1 : 0);

            // Reset any tripped pack fault on Pack Reset pushbutton press
            if (SimVar.GetSimVarValue("L:SALTY_PACK_RESET", "Bool") === 1) {
                SimVar.SetSimVarValue("L:SALTY_PACK_RESET", "Bool", 0);
                for (let p = 1; p <= 3; p++) {
                    if (activeFailuresRef.current.has(`PACK_FAIL_${p}` as FailureId)) {
                        activeFailuresRef.current.delete(`PACK_FAIL_${p}` as FailureId);
                        SimVar.SetSimVarValue(`L:SALTY_PACK_FAULT_${p}`, "Bool", 0);
                    }
                }
            }

            // 1) Random MTBF failures
            if (randomEnabledRef.current && tickCountRef.current % 10 === 0) {
                const probPer5Sec = 5 / (mtbfRef.current * 3600);
                if (Math.random() < probPer5Sec) {
                    const available = FAILURE_CATALOG.filter((f) => !activeFailuresRef.current.has(f.id));
                    if (available.length > 0) {
                        const pick = available[Math.floor(Math.random() * available.length)];
                        activeFailuresRef.current.add(pick.id);
                    }
                }
            }

            // 2) Apply active failure side effects
            applyFailureSideEffects(activeFailuresRef.current);

            // 3) 3-IRU Simulation (latitude-dependent alignment, motion fault, drift)
            const battOrAc =
                SimVar.GetSimVarValue("ELECTRICAL MASTER BATTERY:1", "Bool") === 1 ||
                SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE", "volts") > 18;
            const alignMode = irsSettingRef.current;
            const latFactor = 1 / Math.max(0.35, Math.cos((Math.min(latDeg, 78) * Math.PI) / 180));
            const baseAlignSec =
                alignMode === BoeingIrsAlignTimeMode.Instant
                    ? 2
                    : alignMode === BoeingIrsAlignTimeMode.Accelerated
                    ? 60
                    : Math.round(420 * latFactor);

            const nextIrus: [IruUnitState, IruUnitState, IruUnitState] = [1, 2, 3].map((idx) => {
                const prev = irusRef.current[idx - 1];
                const knobPos = SimVar.GetSimVarValue(`L:B748_IRS_Knob_State:${idx}`, "Number");
                let mode: IruMode = prev.mode;
                let alignRem = prev.alignSecondsRemaining;
                let alignTotal = prev.alignTotalSeconds;
                let driftNm = prev.driftNm;
                let motionFault = prev.motionFault;

                if (!battOrAc || knobPos === 0) {
                    mode = "OFF";
                    alignRem = 0;
                    alignTotal = 0;
                    driftNm = 0;
                    motionFault = false;
                } else if (knobPos === 3) {
                    mode = "ATT";
                    alignRem = 0;
                } else if (knobPos === 1 || knobPos === 2) {
                    if (prev.mode === "OFF") {
                        mode = "ALIGN";
                        alignTotal = baseAlignSec;
                        alignRem = baseAlignSec;
                        motionFault = false;
                    } else if (prev.mode === "ALIGN") {
                        if (groundSpeedKts > 2.5) {
                            motionFault = true;
                            mode = "FAULT";
                        } else {
                            alignRem = Math.max(0, prev.alignSecondsRemaining - DT);
                            if (alignRem <= 0) {
                                mode = "NAV";
                            }
                        }
                    } else if (prev.mode === "NAV") {
                        // Typical Schuler-tuned RLG drift ~0.4-0.8 nm/hr when un-updated
                        driftNm = Math.min(12, prev.driftNm + (0.45 / 3600) * DT);
                    }
                }

                const stateCode = mode === "OFF" ? 0 : mode === "ALIGN" ? 1 : mode === "NAV" ? 2 : mode === "ATT" ? 3 : 4;
                SimVar.SetSimVarValue(`L:SALTY_IRS_STATE:${idx}`, "Enum", stateCode);
                SimVar.SetSimVarValue(`L:SALTY_IRS_ALIGN_REM:${idx}`, "seconds", Math.ceil(alignRem));

                return {
                    index: idx as 1 | 2 | 3,
                    knobPos,
                    mode,
                    alignSecondsRemaining: alignRem,
                    alignTotalSeconds: alignTotal,
                    driftNm,
                    motionFault,
                };
            }) as [IruUnitState, IruUnitState, IruUnitState];
            irusRef.current = nextIrus;
            SimVar.SetSimVarValue("L:SALTY_IRS_DRIFT_NM", "nmiles", nextIrus[0].driftNm);

            // 4) Hydraulics & Leak/Thermal Model
            const nextHyds: [HydraulicSystemState, HydraulicSystemState, HydraulicSystemState, HydraulicSystemState] = [1, 2, 3, 4].map((idx) => {
                const leaking = activeFailuresRef.current.has(`HYD_LEAK_${idx}` as FailureId);
                let qty = wearRef.current.hydFluidPct[idx - 1];
                if (leaking) {
                    qty = Math.max(0, qty - 1.5 * DT);
                    wearRef.current.hydFluidPct[idx - 1] = qty;
                }
                const demandMode = SimVar.GetSimVarValue(`L:XMLVAR_HYDRAULICS_DEMAND_${idx}`, "Number");
                const edpActive = SimVar.GetSimVarValue(`ENG N2 RPM:${idx}`, "percent") > 45;
                const rawPress = SimVar.GetSimVarValue(`HYDRAULIC PRESSURE:${idx}`, "psi");
                const pressurePsi = qty < 15 ? Math.round((qty / 15) * 400) : Math.round(rawPress);

                const targetTemp = Math.max(oatC + 10, (pressurePsi / 3000) * 58 + (demandMode === 2 ? 12 : 0));
                hydTempsRef.current[idx - 1] += (targetTemp - hydTempsRef.current[idx - 1]) * 0.04 * DT;

                return {
                    index: idx as 1 | 2 | 3 | 4,
                    pressurePsi,
                    reservoirQtyPct: Math.round(qty),
                    fluidTempC: Math.round(hydTempsRef.current[idx - 1]),
                    demandMode,
                    edpActive,
                    leaking,
                };
            }) as [HydraulicSystemState, HydraulicSystemState, HydraulicSystemState, HydraulicSystemState];

            const healthyHydCount = nextHyds.filter((h) => h.pressurePsi > 1200).length;
            SimVar.SetSimVarValue("L:SALTY_HYD_DEGRADED", "Bool", healthyHydCount <= 2 ? 1 : 0);

            // Close the loop between the systems model and the simulator:
            // demand pumps, crossfeed valves, bleed channels, battery/IDG and
            // engine channels are all synchronised here.
            const coupling = updateCoupling(nextHyds, activeFailuresRef.current, ductPsi);

            // 5) Brake Thermal & Wear Model
            const brakeL = SimVar.GetSimVarValue("BRAKE LEFT POSITION", "position");
            const brakeR = SimVar.GetSimVarValue("BRAKE RIGHT POSITION", "position");
            const bogieLabels: BrakeUnitState["bogie"][] = ["L WING", "R WING", "L BODY", "R BODY"];
            let anyOverheat = activeFailuresRef.current.has("BRAKE_OVERHEAT");

            const nextBrakes: [BrakeUnitState, BrakeUnitState, BrakeUnitState, BrakeUnitState] = [0, 1, 2, 3].map((i) => {
                const sideBrake = i % 2 === 0 ? brakeL : brakeR;
                const isMovingBrake = onGround && groundSpeedKts > 2 && sideBrake > 0.05;
                let temp = brakeTempsRef.current[i];

                if (isMovingBrake) {
                    // Kinetic heating proportional to ground speed & brake pedal pressure
                    const heatRate = 0.095 * groundSpeedKts * sideBrake;
                    temp = Math.min(950, temp + heatRate * DT);
                    wearRef.current.brakeWearPct[i] = Math.min(100, wearRef.current.brakeWearPct[i] + 0.004 * sideBrake * (groundSpeedKts / 50) * DT);
                } else {
                    // Cooling faster in airflow when gear is down in flight
                    const coolingCoeff = !onGround && gearPos ? 0.045 : onGround ? 0.008 : 0.005;
                    temp = Math.max(oatC, temp - (temp - oatC) * coolingCoeff * DT);
                }

                if (activeFailuresRef.current.has("BRAKE_OVERHEAT") && temp < 560) {
                    temp = 560;
                }

                brakeTempsRef.current[i] = temp;
                const boeingIndex = Math.min(9.9, Math.max(0, Number(((temp - 25) / 85).toFixed(1))));
                const overheat = boeingIndex >= 5.0;
                if (overheat) anyOverheat = true;

                SimVar.SetSimVarValue(`L:SALTY_BRAKE_TEMP:${i + 1}`, "celsius", Math.round(temp));
                return {
                    bogie: bogieLabels[i],
                    tempC: Math.round(temp),
                    boeingIndex,
                    wearPct: Number(wearRef.current.brakeWearPct[i].toFixed(1)),
                    overheat,
                };
            }) as [BrakeUnitState, BrakeUnitState, BrakeUnitState, BrakeUnitState];
            SimVar.SetSimVarValue("L:SALTY_BRAKE_OVERHEAT", "Bool", anyOverheat ? 1 : 0);

            // 6) Persist wear & optional auto-save every 10 seconds
            if (tickCountRef.current % 20 === 0) {
                SaltyDataStore.set(WEAR_KEY, JSON.stringify(wearRef.current));
                if (SaltyDataStore.get(AUTO_SAVE_KEY, "0") === "1") {
                    const st = captureCurrentPanelState();
                    savePanelStateToStore(st);
                }
            }

            // 7) Electrical & Pneumatic Snapshots
            const electrical = {
                batteryOn: SimVar.GetSimVarValue("ELECTRICAL MASTER BATTERY:1", "Bool") === 1,
                standbyMode: SimVar.GetSimVarValue("L:XMLVAR_StandbyPower_Selector", "Number"),
                extPwr1On: SimVar.GetSimVarValue("EXTERNAL POWER ON:1", "Bool") === 1,
                extPwr2On: SimVar.GetSimVarValue("EXTERNAL POWER ON:2", "Bool") === 1,
                apuGen1On: SimVar.GetSimVarValue("APU GENERATOR ACTIVE:1", "Bool") === 1,
                apuGen2On: SimVar.GetSimVarValue("APU GENERATOR ACTIVE:2", "Bool") === 1,
                idgConnected: [1, 2, 3, 4].map((i) => SimVar.GetSimVarValue(`L:SALTY_IDG_DISC_${i}`, "Bool") !== 1) as [boolean, boolean, boolean, boolean],
                idgFailed: [1, 2, 3, 4].map((i) => activeFailuresRef.current.has(`IDG_FAIL_${i}` as FailureId)) as [boolean, boolean, boolean, boolean],
                utilityPowerL: SimVar.GetSimVarValue("L:SALTY_UTILITY_PWR_L", "Bool") !== 1,
                utilityPowerR: SimVar.GetSimVarValue("L:SALTY_UTILITY_PWR_R", "Bool") !== 1,
                mainBusVolts: Number(SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE", "volts").toFixed(1)),
                batteryAmps: Number(SimVar.GetSimVarValue("ELECTRICAL BATTERY LOAD", "amperes").toFixed(1)),
            };

            const cabinLeak = activeFailuresRef.current.has("CABIN_LEAK");
            const simCabinAlt = SimVar.GetSimVarValue("PRESSURIZATION CABIN ALTITUDE", "feet");
            const planeAlt = SimVar.GetSimVarValue("INDICATED ALTITUDE", "feet");
            const effectiveCabinAlt = cabinLeak ? Math.max(simCabinAlt, planeAlt * 0.85) : simCabinAlt;
            SimVar.SetSimVarValue("L:SALTY_CABIN_ALT_WARN", "Bool", effectiveCabinAlt > 10000 ? 1 : 0);

            const pneumatics = {
                bleedOn: [1, 2, 3, 4].map((i) => SimVar.GetSimVarValue(`L:WT_748_BLEED_ON:${i}`, "Bool") === 1) as [boolean, boolean, boolean, boolean],
                apuBleedOn: SimVar.GetSimVarValue("L:ELECTRICAL_APU_Bleed", "Bool") === 1,
                packOn: [1, 2, 3].map((p) => SimVar.GetSimVarValue(`L:WT_748_PACK_ON:${p}`, "Bool") === 1) as [boolean, boolean, boolean],
                islnClosed: [1, 2].map((i) => SimVar.GetSimVarValue(`L:WT_748_AIR_ISLN_CLOSED:${i}`, "Bool") === 1) as [boolean, boolean],
                cabinAltFt: Math.round(effectiveCabinAlt),
                cabinDiffPsi: Number(SimVar.GetSimVarValue("PRESSURIZATION PRESSURE DIFFERENTIAL", "psi").toFixed(1)),
                cabinVsFpm: Math.round(SimVar.GetSimVarValue("PRESSURIZATION CABIN ALTITUDE RATE", "feet per minute")),
                outflowManualL: SimVar.GetSimVarValue("L:SALTY_PRESS_MAN_L", "Bool") === 1,
                outflowManualR: SimVar.GetSimVarValue("L:SALTY_PRESS_MAN_R", "Bool") === 1,
            };

            setSnapshot((prev) => ({
                ...prev,
                irus: nextIrus,
                hydraulics: nextHyds,
                brakes: nextBrakes,
                electrical,
                pneumatics,
                coupling,
                activeFailures: Array.from(activeFailuresRef.current),
                chocksSet,
                airStartConnected,
                fireTestActive: SimVar.GetSimVarValue("L:SALTY_FIRE_TEST", "Bool") === 1,
                lampTestActive: SimVar.GetSimVarValue("L:SALTY_LAMP_TEST", "Bool") === 1,
                wear: { ...wearRef.current },
            }));
            } catch (err) {
                acLogger.error("SYS_TICK", err instanceof Error ? err.message : String(err));
            }
        }, DT * 1000);

        return () => window.clearInterval(interval);
    }, []);

    return (
        <SystemsContext.Provider
            value={{
                snapshot,
                lastPresetStatus,
                triggerFailure,
                clearFailure,
                clearAllFailures,
                setRandomFailuresEnabled,
                setMtbfHours,
                serviceAirframe,
                loadPanelPreset,
                saveCurrentState,
                setAutoSaveEnabled,
                toggleChocks,
                toggleAirStartUnit,
                toggleFireTest,
                toggleLampTest,
            }}
        >
            {children}
        </SystemsContext.Provider>
    );
};
