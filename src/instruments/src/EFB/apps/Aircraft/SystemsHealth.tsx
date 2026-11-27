import React, { FC } from "react";
import styled from "styled-components";
import { useSystems } from "../../lib/systems/SystemsContext";
import { PrimaryButton, SecondaryButton } from "../../components/Buttons";

export const SystemsHealth: FC = () => {
    const { snapshot, toggleFireTest, toggleLampTest } = useSystems();
    const { irus, hydraulics, brakes, electrical, pneumatics } = snapshot;

    return (
        <Container>
            <TopRow>
                <div>
                    <Heading>Aircraft Synoptic & Systems Health</Heading>
                    <SubHeading>Live 3-IRU, 4-System Hydraulic, Electrical, Bleed & Brake Thermal Simulation</SubHeading>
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
    font-size: 15px;
    color: ${(props) => props.theme.text};
    opacity: 0.72;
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
