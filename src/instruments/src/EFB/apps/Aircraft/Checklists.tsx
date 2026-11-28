import React, { FC, useEffect, useMemo, useState } from "react";
import styled from "styled-components";
import { useSystems } from "../../lib/systems/SystemsContext";
import { FailureId } from "../../lib/systems/types";
import { PrimaryButton, SecondaryButton } from "../../components/Buttons";
import { playUiSound } from "../../lib/sound";

interface CheckItem {
    id: string;
    label: string;
    note?: string;
    check?: () => boolean;
}

interface Checklist {
    id: string;
    title: string;
    subtitle: string;
    items: CheckItem[];
}

const bool = (name: string): boolean => {
    try {
        return SimVar.GetSimVarValue(name, "Bool") === 1;
    } catch {
        return false;
    }
};

const num = (name: string, unit = "Number"): number => {
    try {
        return Number(SimVar.GetSimVarValue(name, unit));
    } catch {
        return 0;
    }
};

const NORMAL_CHECKLISTS: Checklist[] = [
    {
        id: "prelim",
        title: "Preliminary",
        subtitle: "Battery, standby power, IRS, fuel pumps",
        items: [
            { id: "battery", label: "Battery switch ON", check: () => bool("ELECTRICAL MASTER BATTERY:1") },
            { id: "standby", label: "Standby power selector AUTO", check: () => num("L:XMLVAR_StandbyPower_Selector") === 1 },
            { id: "ext-pwr", label: "External power connected (if available)", check: () => bool("EXTERNAL POWER ON:1") || bool("EXTERNAL POWER ON:2") },
            {
                id: "irs",
                label: "IRS selectors NAV",
                check: () =>
                    [1, 2, 3].every((i) => num(`L:B748_IRS_Knob_State:${i}`) === 2),
            },
            { id: "fuel-pumps", label: "Fuel pumps ON", check: () => [1, 2, 3, 4, 5, 6, 7, 8].every((p) => num(`FUELSYSTEM PUMP SWITCH:${p}`) === 1) },
            { id: "beacon", label: "Beacon light ON", check: () => bool("LIGHT BEACON") },
        ],
    },
    {
        id: "before-start",
        title: "Before Start",
        subtitle: "APU, bleed, packs, fuel control",
        items: [
            { id: "apu", label: "APU running (RPM > 90%)", check: () => num("APU PCT RPM", "percent") > 90 },
            { id: "apu-bleed", label: "APU bleed ON", check: () => bool("L:ELECTRICAL_APU_Bleed") },
            { id: "packs-off", label: "Packs OFF", check: () => [1, 2, 3].every((p) => num(`L:WT_748_PACK_ON:${p}`) === 0) },
            {
                id: "fuel-ctrl",
                label: "Fuel control switches RUN",
                check: () => [5, 6, 7, 8].every((v) => bool(`FUELSYSTEM VALVE SWITCH:${v}`)),
            },
            { id: "hyd-auto", label: "Hydraulic demand pumps AUTO/ON", check: () => [1, 2, 3, 4].every((i) => num(`L:XMLVAR_HYDRAULICS_DEMAND_${i}`) >= 1) },
            { id: "chocks", label: "Wheel chocks removed / parking brake set", note: "Ground crew coordinate." },
        ],
    },
    {
        id: "engine-start",
        title: "Engine Start",
        subtitle: "Monitor N2, EGT, fuel flow and oil pressure",
        items: [
            { id: "start-4", label: "Start engine 4", note: "N2 > 20%, EGT within limits, fuel flow stable.", check: () => bool("ENG COMBUSTION:4") },
            { id: "start-3", label: "Start engine 3", check: () => bool("ENG COMBUSTION:3") },
            { id: "start-2", label: "Start engine 2", check: () => bool("ENG COMBUSTION:2") },
            { id: "start-1", label: "Start engine 1", check: () => bool("ENG COMBUSTION:1") },
            { id: "gens", label: "Engine generators online", check: () => [1, 2, 3, 4].every((i) => bool(`GENERAL ENG GENERATOR SWITCH:${i}`)) },
            { id: "packs-on", label: "Packs ON / APU bleed as required", check: () => [1, 2, 3].every((p) => num(`L:WT_748_PACK_ON:${p}`) === 1) },
        ],
    },
    {
        id: "before-taxi",
        title: "Before Taxi",
        subtitle: "Flight controls, trim, flaps, autobrake",
        items: [
            { id: "flight-controls", label: "Flight controls free & correct", note: "Full sweep of column, wheel and rudder." },
            { id: "trim", label: "Stabilizer trim set for takeoff", check: () => Math.abs(num("ELEVATOR TRIM PCT", "percent")) > 1 },
            { id: "flaps", label: "Flaps set (10/20)", check: () => num("TRAILING EDGE FLAPS LEFT PERCENT", "percent") > 5 },
            { id: "autobrake", label: "Autobrake RTO", check: () => num("AUTO BRAKE SWITCH CB") === 0 },
            { id: "xpdr", label: "Transponder TA/RA", check: () => num("TRANSPONDER STATE:1") >= 3 },
        ],
    },
    {
        id: "before-takeoff",
        title: "Before Takeoff",
        subtitle: "V-speeds, lights, packs, TCAS",
        items: [
            { id: "v1", label: "V1 set", check: () => num("L:AIRLINER_V1_SPEED") > 100 },
            { id: "vr", label: "VR set", check: () => num("L:AIRLINER_VR_SPEED") > 100 },
            { id: "v2", label: "V2 set", check: () => num("L:AIRLINER_V2_SPEED") > 100 },
            { id: "lights", label: "Landing / strobe lights ON", check: () => bool("LIGHT LANDING") && bool("LIGHT STROBE") },
            { id: "tcas", label: "TCAS test complete", note: "Verify TCAS display and aural." },
            { id: "brief", label: "Takeoff brief complete", note: "Engine failure / rejected takeoff plan." },
        ],
    },
    {
        id: "after-takeoff",
        title: "After Takeoff",
        subtitle: "Clean up and climb",
        items: [
            { id: "gear-up", label: "Landing gear UP", check: () => num("GEAR HANDLE POSITION", "Bool") === 0 },
            { id: "flaps-up", label: "Flaps retracted on schedule", check: () => num("TRAILING EDGE FLAPS LEFT PERCENT", "percent") < 1 },
            { id: "ap", label: "Autopilot engaged as required", check: () => bool("AUTOPILOT MASTER") },
        ],
    },
    {
        id: "descent",
        title: "Descent",
        subtitle: "Altimeters, brief, cabin",
        items: [
            { id: "altimeters", label: "Altimeters set / STD as required", check: () => num("KOHLSMAN SETTING MB", "millibars") > 0 },
            { id: "seatbelts", label: "Seat belt sign ON", check: () => num("L:WT_SEAT_BELTS_MODE") >= 1 },
            { id: "brief", label: "Approach brief complete", note: "Runway, minima, missed approach." },
            { id: "cabin", label: "Cabin secured", note: "Notify cabin crew." },
        ],
    },
    {
        id: "approach",
        title: "Approach",
        subtitle: "Approach setup and landing data",
        items: [
            { id: "autobrake", label: "Autobrake set", check: () => num("AUTO BRAKE SWITCH CB") >= 3 },
            { id: "flaps", label: "Flaps set for approach", check: () => num("TRAILING EDGE FLAPS LEFT PERCENT", "percent") > 10 },
            { id: "gear", label: "Landing gear DOWN", check: () => num("GEAR HANDLE POSITION", "Bool") === 1 },
            { id: "speedbrake", label: "Speedbrake armed", check: () => bool("SPOILERS ARMED") },
            { id: "vref", label: "VREF set", check: () => num("L:AIRLINER_VREF_SPEED") > 100 },
        ],
    },
    {
        id: "landing",
        title: "Landing",
        subtitle: "Final checks",
        items: [
            { id: "gear-down", label: "Gear down and locked", check: () => num("GEAR TOTAL PCT EXTENDED", "percent") > 99 },
            { id: "flaps-land", label: "Flaps 25/30", check: () => num("TRAILING EDGE FLAPS LEFT PERCENT", "percent") > 20 },
            { id: "lights-land", label: "Landing lights ON", check: () => bool("LIGHT LANDING") },
            { id: "min", label: "Minimums set", check: () => num("DECISION HEIGHT", "feet") > 0 || num("DECISION ALTITUDE MSL", "feet") > 0 },
        ],
    },
];

const ABNORMAL_PROCEDURES: Partial<Record<FailureId, string[]>> = {
    ENG_FIRE_1: ["Fire handle 1 — PULL", "Discharge bottle A (or B)", "Fuel control switch 1 — CUTOFF", "Land at nearest suitable airport"],
    ENG_FIRE_2: ["Fire handle 2 — PULL", "Discharge bottle A (or B)", "Fuel control switch 2 — CUTOFF", "Land at nearest suitable airport"],
    ENG_FIRE_3: ["Fire handle 3 — PULL", "Discharge bottle A (or B)", "Fuel control switch 3 — CUTOFF", "Land at nearest suitable airport"],
    ENG_FIRE_4: ["Fire handle 4 — PULL", "Discharge bottle A (or B)", "Fuel control switch 4 — CUTOFF", "Land at nearest suitable airport"],
    ENG_FLAMEOUT_1: ["Fuel control switch 1 — CUTOFF then RUN", "Start switch 1 — START", "APU bleed ON if N2 below 30%", "If no relight — secure engine"],
    ENG_FLAMEOUT_2: ["Fuel control switch 2 — CUTOFF then RUN", "Start switch 2 — START", "APU bleed ON if N2 below 30%", "If no relight — secure engine"],
    ENG_FLAMEOUT_3: ["Fuel control switch 3 — CUTOFF then RUN", "Start switch 3 — START", "APU bleed ON if N2 below 30%", "If no relight — secure engine"],
    ENG_FLAMEOUT_4: ["Fuel control switch 4 — CUTOFF then RUN", "Start switch 4 — START", "APU bleed ON if N2 below 30%", "If no relight — secure engine"],
    IDG_FAIL_1: ["Generator 1 — OFF / disconnect IDG", "Verify bus 2 powered from another source", "Reduce electrical load"],
    IDG_FAIL_2: ["Generator 2 — OFF / disconnect IDG", "Verify bus 3 powered from another source", "Reduce electrical load"],
    IDG_FAIL_3: ["Generator 3 — OFF / disconnect IDG", "Verify bus 4 powered from another source", "Reduce electrical load"],
    IDG_FAIL_4: ["Generator 4 — OFF / disconnect IDG", "Verify bus 5 powered from another source", "Reduce electrical load"],
    HYD_LEAK_1: ["System 1 demand pump — OFF", "Monitor reservoir quantity", "Plan for degraded flight controls"],
    HYD_LEAK_2: ["System 2 demand pump — OFF", "Monitor reservoir quantity", "Plan for degraded flight controls"],
    HYD_LEAK_3: ["System 3 demand pump — OFF", "Monitor reservoir quantity", "Plan for degraded flight controls"],
    HYD_LEAK_4: ["System 4 demand pump — OFF", "Monitor reservoir quantity", "Plan for degraded flight controls"],
    HYD_PUMP_FAIL_1: ["System 1 — verify EDP pressure", "Limit unnecessary control inputs", "Land when practicable"],
    HYD_PUMP_FAIL_2: ["System 2 — verify EDP pressure", "Limit unnecessary control inputs", "Land when practicable"],
    HYD_PUMP_FAIL_3: ["System 3 — verify EDP pressure", "Limit unnecessary control inputs", "Land when practicable"],
    HYD_PUMP_FAIL_4: ["System 4 — verify EDP pressure", "Limit unnecessary control inputs", "Land when practicable"],
    PACK_FAIL_1: ["Pack 1 — OFF", "Isolate affected pack", "Descend if cabin altitude rises"],
    PACK_FAIL_2: ["Pack 2 — OFF", "Isolate affected pack", "Descend if cabin altitude rises"],
    PACK_FAIL_3: ["Pack 3 — OFF", "Isolate affected pack", "Descend if cabin altitude rises"],
    BLEED_LEAK_1: ["Engine 1 bleed — OFF", "Isolate affected duct", "Verify remaining bleed sources"],
    BLEED_LEAK_2: ["Engine 2 bleed — OFF", "Isolate affected duct", "Verify remaining bleed sources"],
    BLEED_LEAK_3: ["Engine 3 bleed — OFF", "Isolate affected duct", "Verify remaining bleed sources"],
    BLEED_LEAK_4: ["Engine 4 bleed — OFF", "Isolate affected duct", "Verify remaining bleed sources"],
    FUEL_LEAK_1: ["Engine 1 fuel control — CUTOFF", "Close affected fuel valve", "Land at nearest suitable airport"],
    FUEL_LEAK_2: ["Engine 2 fuel control — CUTOFF", "Close affected fuel valve", "Land at nearest suitable airport"],
    FUEL_LEAK_3: ["Engine 3 fuel control — CUTOFF", "Close affected fuel valve", "Land at nearest suitable airport"],
    FUEL_LEAK_4: ["Engine 4 fuel control — CUTOFF", "Close affected fuel valve", "Land at nearest suitable airport"],
    CABIN_LEAK: ["Oxygen masks — ON", "Emergency descent to 10,000 ft", "Squawk 7700 / notify ATC"],
    APU_FIRE: ["APU fire handle — PULL", "Discharge APU bottle", "APU switch — OFF"],
    APU_FAIL: ["APU switch — OFF", "Check APU bleed / generators", "Alternate electrical and bleed sources"],
    BRAKE_OVERHEAT: ["Stop using affected brakes", "Allow brake cooling", "Do not dispatch until index < 5"],
    YAW_DAMPER_FAIL_1: ["Yaw damper 1 — OFF", "Limit rudder inputs", "Land when practicable"],
    YAW_DAMPER_FAIL_2: ["Yaw damper 2 — OFF", "Limit rudder inputs", "Land when practicable"],
};

export const Checklists: FC = () => {
    const { snapshot } = useSystems();
    const [mode, setMode] = useState<"normal" | "abnormal">("normal");
    const [selected, setSelected] = useState<string>(NORMAL_CHECKLISTS[0].id);
    const [done, setDone] = useState<Record<string, boolean>>({});
    const [, setTick] = useState(0);

    useEffect(() => {
        const id = window.setInterval(() => setTick((t) => t + 1), 1000);
        return () => window.clearInterval(id);
    }, []);

    const checklist = useMemo(
        () => NORMAL_CHECKLISTS.find((c) => c.id === selected) ?? NORMAL_CHECKLISTS[0],
        [selected]
    );

    const autoState = (item: CheckItem): "auto" | "manual" | "satisfied" | "unsatisfied" => {
        if (!item.check) return "manual";
        return item.check() ? "satisfied" : "unsatisfied";
    };

    const toggleItem = (item: CheckItem) => {
        playUiSound(done[item.id] ? "toggleOff" : "toggleOn");
        setDone((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
    };

    const checkAutomatic = () => {
        const next = { ...done };
        checklist.items.forEach((item) => {
            if (item.check && item.check()) next[item.id] = true;
        });
        setDone(next);
        playUiSound("complete");
    };

    const completeAll = () => {
        const next = { ...done };
        checklist.items.forEach((item) => {
            next[item.id] = true;
        });
        setDone(next);
        playUiSound("complete");
    };

    const reset = () => {
        setDone({});
        playUiSound("click");
    };

    const completed = checklist.items.filter((item) => done[item.id]).length;

    return (
        <Container>
            <Header>
                <div>
                    <Title>Flight Checklists & QRH</Title>
                    <SubTitle>
                        {checklist.title} — {completed}/{checklist.items.length} complete
                    </SubTitle>
                </div>
                <ModeRow>
                    <ModeChip active={mode === "normal"} onClick={() => { setMode("normal"); playUiSound("tab"); }}>
                        Normal
                    </ModeChip>
                    <ModeChip active={mode === "abnormal"} onClick={() => { setMode("abnormal"); playUiSound("tab"); }}>
                        Abnormal / QRH
                    </ModeChip>
                </ModeRow>
            </Header>

            {mode === "normal" ? (
                <>
                    <ChipRow>
                        {NORMAL_CHECKLISTS.map((c) => (
                            <Chip
                                key={c.id}
                                active={selected === c.id}
                                onClick={() => {
                                    setSelected(c.id);
                                    playUiSound("tab");
                                }}
                            >
                                {c.title}
                            </Chip>
                        ))}
                    </ChipRow>

                    <Card>
                        <CardTitle>{checklist.title}</CardTitle>
                        <CardSub>{checklist.subtitle}</CardSub>
                        <ItemList>
                            {checklist.items.map((item) => {
                                const state = autoState(item);
                                return (
                                    <CheckRow key={item.id} done={!!done[item.id]} onClick={() => toggleItem(item)}>
                                        <CheckBox done={!!done[item.id]} />
                                        <div className="content">
                                            <div className="label">{item.label}</div>
                                            {item.note && <div className="note">{item.note}</div>}
                                        </div>
                                        <AutoTag state={state}>
                                            {state === "manual" ? "MANUAL" : state === "satisfied" ? "SATISFIED" : "AUTO"}
                                        </AutoTag>
                                    </CheckRow>
                                );
                            })}
                        </ItemList>
                        <ButtonRow>
                            <SecondaryButton onClick={checkAutomatic} style={{ transform: "scale(0.82)" }}>
                                Check Auto Items
                            </SecondaryButton>
                            <SecondaryButton onClick={reset} style={{ transform: "scale(0.82)" }}>
                                Reset
                            </SecondaryButton>
                            <PrimaryButton onClick={completeAll} style={{ transform: "scale(0.82)" }}>
                                Complete All
                            </PrimaryButton>
                        </ButtonRow>
                    </Card>
                </>
            ) : (
                <AbnormalContainer>
                    {snapshot.activeFailures.length === 0 && (
                        <EmptyState>
                            No active failures. Inject a failure from the Failures page to see its QRH procedure.
                        </EmptyState>
                    )}
                    {snapshot.activeFailures.map((failure) => (
                        <Card key={failure}>
                            <CardTitle>{failure.replace(/_/g, " ")}</CardTitle>
                            <CardSub>Non-normal checklist / QRH</CardSub>
                            <OrderedList>
                                {(ABNORMAL_PROCEDURES[failure] ?? ["No QRH entry for this failure yet."]).map((step, idx) => (
                                    <li key={idx}>{step}</li>
                                ))}
                            </OrderedList>
                        </Card>
                    ))}
                </AbnormalContainer>
            )}
        </Container>
    );
};

const Container = styled.div`
    width: 100%;
    height: 100%;
    padding: 90px 38px 20px 38px;
    box-sizing: border-box;
    background: ${(props) => props.theme.bg};
    color: ${(props) => props.theme.text};
    overflow-y: auto;
`;

const Header = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 16px;
    gap: 20px;
`;

const Title = styled.div`
    font-size: 28px;
    font-weight: 700;
`;

const SubTitle = styled.div`
    font-size: 15px;
    opacity: 0.72;
`;

const ModeRow = styled.div`
    display: flex;
    gap: 10px;
`;

const ModeChip = styled.div<{ active: boolean }>`
    padding: 8px 16px;
    border-radius: 18px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
    border: 1px solid ${(p) => (p.active ? p.theme.select : p.theme.border)};
    color: ${(p) => (p.active ? p.theme.select : p.theme.text)};
    background: ${(p) => (p.active ? "rgba(79,160,252,0.12)" : "transparent")};
`;

const ChipRow = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 14px;
`;

const Chip = styled.div<{ active: boolean }>`
    padding: 7px 14px;
    border-radius: 16px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    border: 1px solid ${(p) => (p.active ? p.theme.select : p.theme.border)};
    color: ${(p) => (p.active ? p.theme.select : p.theme.text)};
    background: ${(p) => (p.active ? "rgba(79,160,252,0.10)" : "transparent")};
`;

const Card = styled.div`
    background: ${(p) => p.theme.primary};
    border: 1px solid ${(p) => p.theme.border};
    border-radius: 12px;
    padding: 16px 18px;
    margin-bottom: 14px;
`;

const CardTitle = styled.div`
    font-size: 20px;
    font-weight: 700;
    color: #4fa0fc;
    text-transform: capitalize;
`;

const CardSub = styled.div`
    font-size: 13px;
    opacity: 0.7;
    margin-bottom: 10px;
`;

const ItemList = styled.div`
    display: flex;
    flex-direction: column;
    gap: 6px;
`;

const CheckRow = styled.div<{ done: boolean }>`
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 10px;
    border-radius: 8px;
    cursor: pointer;
    border: 1px solid ${(p) => (p.done ? "rgba(34,197,94,0.45)" : p.theme.border)};
    background: ${(p) => (p.done ? "rgba(34,197,94,0.10)" : "transparent")};

    .content {
        flex: 1;
    }
    .label {
        font-size: 15px;
        font-weight: 600;
        text-decoration: ${(p) => (p.done ? "line-through" : "none")};
        opacity: ${(p) => (p.done ? 0.7 : 1)};
    }
    .note {
        font-size: 12px;
        opacity: 0.62;
        margin-top: 2px;
    }
`;

const CheckBox = styled.div<{ done: boolean }>`
    width: 22px;
    height: 22px;
    border-radius: 5px;
    border: 2px solid ${(p) => (p.done ? "#22c55e" : p.theme.border)};
    background: ${(p) => (p.done ? "#22c55e" : "transparent")};
`;

const AutoTag = styled.div<{ state: string }>`
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.6px;
    padding: 4px 8px;
    border-radius: 10px;
    border: 1px solid
        ${(p) => (p.state === "satisfied" ? "#22c55e" : p.state === "unsatisfied" ? "#f59e0b" : p.theme.border)};
    color: ${(p) => (p.state === "satisfied" ? "#22c55e" : p.state === "unsatisfied" ? "#f59e0b" : p.theme.text)};
    opacity: ${(p) => (p.state === "manual" ? 0.65 : 1)};
    white-space: nowrap;
`;

const ButtonRow = styled.div`
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 14px;
`;

const AbnormalContainer = styled.div`
    display: flex;
    flex-direction: column;
`;

const OrderedList = styled.ol`
    margin: 6px 0 0 20px;
    padding: 0;
    font-size: 14px;
    line-height: 1.6;
`;

const EmptyState = styled.div`
    padding: 30px;
    text-align: center;
    opacity: 0.65;
    font-size: 15px;
    border: 1px dashed ${(p) => p.theme.border};
    border-radius: 12px;
`;
