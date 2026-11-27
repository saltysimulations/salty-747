import React, { FC, useEffect, useState } from "react";
import styled from "styled-components";
import { useSystems } from "../../lib/systems/SystemsContext";
import { acLogger, AcLogEntry } from "../../lib/systems/logger";
import { PrimaryButton, SecondaryButton } from "../../components/Buttons";

export const SystemsHealth: FC = () => {
    const { snapshot, toggleFireTest, toggleLampTest } = useSystems();
    const { irus, hydraulics, brakes, electrical, pneumatics } = snapshot;

    const [logEntries, setLogEntries] = useState<AcLogEntry[]>(() => acLogger.getEntries());
    const [onlyErrors, setOnlyErrors] = useState<boolean>(false);

    useEffect(() => {
        return acLogger.subscribe(() => {
            setLogEntries(acLogger.getEntries());
        });
    }, []);

    const diagStatus = acLogger.getStatus();
    const ductPsi = Math.round(SimVar.GetSimVarValue("L:SALTY_BLEED_DUCT_PSI", "psi") || 0);
    const ailLockout = SimVar.GetSimVarValue("L:SALTY_OUTBD_AIL_LOCKOUT", "Bool") === 1;
    const hydDegraded = SimVar.GetSimVarValue("L:SALTY_HYD_DEGRADED", "Bool") === 1;
    const visibleLogs = (onlyErrors ? logEntries.filter((e) => e.level !== "INFO") : logEntries).slice().reverse();

    return (
        <Container>
            <TopRow>
                <div>
                    <Heading>Aircraft Synoptic, Status & Error Log</Heading>
                    <SubHeading>
                        State: <b>{diagStatus.bootStage}</b> | Last Tick: <b>{diagStatus.lastTickIso ?? "—"}</b> | Duct:{" "}
                        <b>{ductPsi} PSI</b> | Outbd Ail Lockout: <b>{ailLockout ? "ACTIVE" : "OFF"}</b> | Hyd:{" "}
                        <b style={{ color: hydDegraded ? "#ef4444" : "#22c55e" }}>{hydDegraded ? "DEGRADED" : "NORM"}</b>
                    </SubHeading>
                </div>
                <ButtonGroup>
                    <SecondaryButton onClick={toggleFireTest} style={{ transform: "scale(0.86)" }}>
                        {snapshot.fireTestActive ? "Fire Test: ON" : "Fire/Overheat Test"}
                    </SecondaryButton>
                    <PrimaryButton onClick={toggleLampTest} style={{ transform: "scale(0.86)" }}>
                        {snapshot.lampTestActive ? "Lamp Test: ON" : "Master Lamp Test"}
                    </PrimaryButton>
                </ButtonGroup>
            </TopRow>

            <CardsGrid>
                <Card>
                    <CardTitle>Inertial Reference Units (IRS 1–3)</CardTitle>
                    {irus.map((iru) => (
                        <Row key={iru.index}>
                            <span>IRU {iru.index}</span>
                            <Badge tone={iru.mode === "NAV" ? "ok" : iru.mode === "FAULT" ? "err" : "warn"}>
                                {iru.mode}
                                {iru.mode === "ALIGN" ? ` (${Math.ceil(iru.alignSecondsRemaining)}s)` : ""}
                            </Badge>
                            <Mono>Drift: {iru.driftNm.toFixed(2)} NM</Mono>
                        </Row>
                    ))}
                </Card>

                <Card>
                    <CardTitle>Hydraulic Systems (1–4)</CardTitle>
                    {hydraulics.map((h) => (
                        <Row key={h.index}>
                            <span>SYS {h.index}</span>
                            <Badge tone={h.pressurePsi > 2400 ? "ok" : h.pressurePsi > 1000 ? "warn" : "err"}>
                                {h.pressurePsi} PSI
                            </Badge>
                            <Mono>
                                Qty {h.reservoirQtyPct}% | {h.fluidTempC}°C {h.leaking ? "(LEAK)" : ""}
                            </Mono>
                        </Row>
                    ))}
                </Card>

                <Card>
                    <CardTitle>Wheel Brakes (Thermal & Wear)</CardTitle>
                    {brakes.map((b) => (
                        <Row key={b.bogie}>
                            <span>{b.bogie}</span>
                            <Badge tone={b.overheat ? "err" : b.boeingIndex >= 3 ? "warn" : "ok"}>
                                IDX {b.boeingIndex.toFixed(1)} ({b.tempC}°C)
                            </Badge>
                            <Mono>Wear: {b.wearPct}%</Mono>
                        </Row>
                    ))}
                </Card>

                <Card>
                    <CardTitle>Electrical & IDG Status</CardTitle>
                    <Row>
                        <span>Main Bus / Batt</span>
                        <Mono>{electrical.mainBusVolts} V / {electrical.batteryAmps} A</Mono>
                    </Row>
                    <Row>
                        <span>External / APU</span>
                        <Mono>
                            EXT1:{electrical.extPwr1On ? "ON" : "OFF"} EXT2:{electrical.extPwr2On ? "ON" : "OFF"} | APU:{electrical.apuGen1On || electrical.apuGen2On ? "ON" : "OFF"}
                        </Mono>
                    </Row>
                    <Row>
                        <span>IDG 1–4</span>
                        <Mono>
                            {electrical.idgConnected.map((c, idx) => (
                                <span key={idx} style={{ marginRight: 8, color: electrical.idgFailed[idx] ? "#ef4444" : c ? "#22c55e" : "#f59e0b" }}>
                                    #{idx + 1}:{electrical.idgFailed[idx] ? "FAULT" : c ? "OK" : "DISC"}
                                </span>
                            ))}
                        </Mono>
                    </Row>
                    <Row>
                        <span>Utility Bus L / R</span>
                        <Mono>{electrical.utilityPowerL ? "ON" : "OFF"} / {electrical.utilityPowerR ? "ON" : "OFF"}</Mono>
                    </Row>
                </Card>

                <Card style={{ gridColumn: "1 / span 2" }}>
                    <CardTitle>Pneumatics, Packs & Cabin Pressurization</CardTitle>
                    <PneuGrid>
                        <div>
                            <Mono>
                                Engine Bleeds: {pneumatics.bleedOn.map((on, i) => `E${i + 1}:${on ? "ON" : "OFF"}`).join("  ")}
                            </Mono>
                            <Mono style={{ marginTop: 6 }}>
                                Packs 1–3: {pneumatics.packOn.map((on, i) => `P${i + 1}:${on ? "ON" : "OFF"}`).join("  ")} | APU Bleed: {pneumatics.apuBleedOn ? "ON" : "OFF"}
                            </Mono>
                        </div>
                        <div style={{ textAlign: "right" }}>
                            <Mono>
                                Cabin Alt: <b>{pneumatics.cabinAltFt.toLocaleString()} ft</b> | ΔP: <b>{pneumatics.cabinDiffPsi} PSI</b> | V/S: <b>{pneumatics.cabinVsFpm} fpm</b>
                            </Mono>
                            <Mono style={{ marginTop: 6 }}>
                                Outflow Manual L/R: {pneumatics.outflowManualL ? "MAN" : "AUTO"} / {pneumatics.outflowManualR ? "MAN" : "AUTO"}
                            </Mono>
                        </div>
                    </PneuGrid>
                </Card>

                <Card style={{ gridColumn: "1 / span 2" }}>
                    <LogHeader>
                        <CardTitle style={{ marginBottom: 0 }}>
                            A/C Diagnostic Log Reference (Errors: {diagStatus.errors} | Warnings: {diagStatus.warnings})
                        </CardTitle>
                        <ButtonGroup>
                            <FilterBtn active={onlyErrors} onClick={() => setOnlyErrors(!onlyErrors)}>
                                {onlyErrors ? "Showing Warn/Error" : "All Events"}
                            </FilterBtn>
                            <FilterBtn active={false} onClick={() => acLogger.clear()}>
                                Clear Log
                            </FilterBtn>
                        </ButtonGroup>
                    </LogHeader>
                    <LogBox>
                        {visibleLogs.length === 0 ? (
                            <Mono>No matching diagnostic entries.</Mono>
                        ) : (
                            visibleLogs.map((entry) => (
                                <LogLine key={entry.id} lvl={entry.level}>
                                    [{entry.time}] [{entry.level}] [{entry.source}] {entry.message}
                                </LogLine>
                            ))
                        )}
                    </LogBox>
                </Card>
            </CardsGrid>
        </Container>
    );
};

const Container = styled.div`
    width: 100%;
    height: 100%;
    padding: 95px 38px 20px 38px;
    box-sizing: border-box;
    background: ${(props) => props.theme.bg};
    color: ${(props) => props.theme.text};
    overflow-y: auto;
`;

const TopRow = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
`;

const Heading = styled.div`
    font-size: 28px;
    font-weight: 700;
`;

const SubHeading = styled.div`
    font-size: 14px;
    color: ${(props) => props.theme.text};
    opacity: 0.78;
`;

const ButtonGroup = styled.div`
    display: flex;
    gap: 10px;
`;

const CardsGrid = styled.div`
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
`;

const Card = styled.div`
    background: ${(props) => props.theme.primary};
    border: 1px solid ${(props) => props.theme.border};
    border-radius: 12px;
    padding: 16px 18px;
`;

const CardTitle = styled.div`
    font-size: 18px;
    font-weight: 600;
    color: #4fa0fc;
    margin-bottom: 10px;
`;

const Row = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 0;
    font-size: 15px;
    border-bottom: 1px solid rgba(128, 128, 128, 0.15);
    &:last-child {
        border-bottom: none;
    }
`;

const Badge = styled.span<{ tone: "ok" | "warn" | "err" }>`
    padding: 2px 10px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 700;
    background: ${(props) =>
        props.tone === "ok"
            ? "rgba(34, 197, 94, 0.18)"
            : props.tone === "warn"
            ? "rgba(245, 158, 11, 0.18)"
            : "rgba(239, 68, 68, 0.22)"};
    color: ${(props) => (props.tone === "ok" ? "#22c55e" : props.tone === "warn" ? "#f59e0b" : "#ef4444")};
`;

const Mono = styled.div`
    font-size: 14px;
    color: ${(props) => props.theme.text};
    opacity: 0.78;
`;

const PneuGrid = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
`;

const LogHeader = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
`;

const FilterBtn = styled.button<{ active: boolean }>`
    border: 1px solid ${(props) => (props.active ? props.theme.select : props.theme.border)};
    background: ${(props) => (props.active ? props.theme.select : props.theme.bg)};
    color: ${(props) => (props.active ? "#fff" : props.theme.text)};
    border-radius: 6px;
    padding: 5px 11px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
`;

const LogBox = styled.div`
    max-height: 155px;
    overflow-y: auto;
    background: ${(props) => props.theme.bg};
    border: 1px solid ${(props) => props.theme.border};
    border-radius: 8px;
    padding: 8px 12px;
    font-family: monospace;
`;

const LogLine = styled.div<{ lvl: "INFO" | "WARN" | "ERROR" }>`
    font-size: 13px;
    padding: 2px 0;
    color: ${(props) => (props.lvl === "ERROR" ? "#ef4444" : props.lvl === "WARN" ? "#f59e0b" : props.theme.text)};
`;
