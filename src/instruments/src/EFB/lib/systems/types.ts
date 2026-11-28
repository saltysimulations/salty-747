export type FailureCategory = "Engines" | "Electrical" | "Hydraulics" | "Pneumatics" | "Flight Controls" | "Brakes & Gear";

export type FailureId =
    | "ENG_FIRE_1"
    | "ENG_FIRE_2"
    | "ENG_FIRE_3"
    | "ENG_FIRE_4"
    | "ENG_FLAMEOUT_1"
    | "ENG_FLAMEOUT_2"
    | "ENG_FLAMEOUT_3"
    | "ENG_FLAMEOUT_4"
    | "IDG_FAIL_1"
    | "IDG_FAIL_2"
    | "IDG_FAIL_3"
    | "IDG_FAIL_4"
    | "HYD_LEAK_1"
    | "HYD_LEAK_2"
    | "HYD_LEAK_3"
    | "HYD_LEAK_4"
    | "PACK_FAIL_1"
    | "PACK_FAIL_2"
    | "PACK_FAIL_3"
    | "YAW_DAMPER_FAIL_1"
    | "YAW_DAMPER_FAIL_2"
    | "BRAKE_OVERHEAT"
    | "CABIN_LEAK"
    | "APU_FIRE"
    | "HYD_PUMP_FAIL_1"
    | "HYD_PUMP_FAIL_2"
    | "HYD_PUMP_FAIL_3"
    | "HYD_PUMP_FAIL_4"
    | "BLEED_LEAK_1"
    | "BLEED_LEAK_2"
    | "BLEED_LEAK_3"
    | "BLEED_LEAK_4"
    | "FUEL_LEAK_1"
    | "FUEL_LEAK_2"
    | "FUEL_LEAK_3"
    | "FUEL_LEAK_4"
    | "APU_FAIL";

export interface FailureDefinition {
    id: FailureId;
    name: string;
    category: FailureCategory;
    description: string;
    melNote: string;
    severity: "CAUTION" | "WARNING";
}

export type IruMode = "OFF" | "ALIGN" | "NAV" | "ATT" | "FAULT";

export interface IruUnitState {
    index: 1 | 2 | 3;
    knobPos: number;
    mode: IruMode;
    alignSecondsRemaining: number;
    alignTotalSeconds: number;
    driftNm: number;
    motionFault: boolean;
}

export interface HydraulicSystemState {
    index: 1 | 2 | 3 | 4;
    pressurePsi: number;
    reservoirQtyPct: number;
    fluidTempC: number;
    demandMode: number;
    edpActive: boolean;
    leaking: boolean;
}

export interface BrakeUnitState {
    bogie: "L WING" | "R WING" | "L BODY" | "R BODY";
    tempC: number;
    boeingIndex: number;
    wearPct: number;
    overheat: boolean;
}

export interface ElectricalSnapshot {
    batteryOn: boolean;
    standbyMode: number;
    extPwr1On: boolean;
    extPwr2On: boolean;
    apuGen1On: boolean;
    apuGen2On: boolean;
    idgConnected: [boolean, boolean, boolean, boolean];
    idgFailed: [boolean, boolean, boolean, boolean];
    utilityPowerL: boolean;
    utilityPowerR: boolean;
    mainBusVolts: number;
    batteryAmps: number;
}

export interface PneumaticSnapshot {
    bleedOn: [boolean, boolean, boolean, boolean];
    apuBleedOn: boolean;
    packOn: [boolean, boolean, boolean];
    islnClosed: [boolean, boolean];
    cabinAltFt: number;
    cabinDiffPsi: number;
    cabinVsFpm: number;
    outflowManualL: boolean;
    outflowManualR: boolean;
}

/**
 * Snapshot of the systems-coupling layer: values the EFB/EICAS uses to show
 * how the simulated systems are actually driving the MSFS aircraft.
 */
export interface CouplingSnapshot {
    hydraulicPumpOn: [boolean, boolean, boolean, boolean];
    ductPsi: number;
    apuBleedPsi: number;
    engineBleedPsi: number;
    asuPsi: number;
    fuelCrossfeed: [boolean, boolean, boolean, boolean];
    fuelJettison: boolean;
    fuelImbalanceLbs: number;
    batteryCharging: boolean;
    batteryAmps: number;
    idgOnline: [boolean, boolean, boolean, boolean];
    n1: [number, number, number, number];
    n2: [number, number, number, number];
    egt: [number, number, number, number];
}

export interface AirframeWearState {
    flightHours: number;
    cycles: number;
    brakeWearPct: [number, number, number, number];
    hydFluidPct: [number, number, number, number];
    oilLevelPct: [number, number, number, number];
}

export type PanelStatePreset = "COLD_AND_DARK" | "TURNAROUND" | "READY_FOR_TAKEOFF" | "LAST_SAVED";

export interface SavedPanelState {
    timestamp: string;
    battery: number;
    standbyPower: number;
    extPower1: number;
    extPower2: number;
    apuKnob: number;
    apuGen1: number;
    apuGen2: number;
    irsKnobs: [number, number, number];
    hydDemand: [number, number, number, number];
    bleedOn: [number, number, number, number];
    packOn: [number, number, number];
    apuBleed: number;
    navLight: number;
    beaconLight: number;
    logoLight: number;
    seatbelts: number;
    emerLightsArmed: number;
    yawDampers: [number, number];
    chocks: number;
    fuelValveCtrl: [number, number, number, number];
}

export interface SystemsSnapshot {
    irus: [IruUnitState, IruUnitState, IruUnitState];
    hydraulics: [HydraulicSystemState, HydraulicSystemState, HydraulicSystemState, HydraulicSystemState];
    brakes: [BrakeUnitState, BrakeUnitState, BrakeUnitState, BrakeUnitState];
    electrical: ElectricalSnapshot;
    pneumatics: PneumaticSnapshot;
    coupling: CouplingSnapshot;
    activeFailures: FailureId[];
    randomFailuresEnabled: boolean;
    mtbfHours: number;
    chocksSet: boolean;
    airStartConnected: boolean;
    fireTestActive: boolean;
    lampTestActive: boolean;
    wear: AirframeWearState;
    lastSavedTimestamp: string | null;
    autoSaveEnabled: boolean;
}
