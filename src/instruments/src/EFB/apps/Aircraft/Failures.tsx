import React, { FC, useState } from "react";
import styled from "styled-components";
import { FAILURE_CATALOG } from "../../lib/systems/failures";
import { useSystems } from "../../lib/systems/SystemsContext";
import { FailureCategory } from "../../lib/systems/types";
import { PrimaryButton, SecondaryButton } from "../../components/Buttons";
import { playUiSound } from "../../lib/sound";

const CATEGORIES: FailureCategory[] = ["Engines", "Electrical", "Hydraulics", "Pneumatics", "Flight Controls", "Brakes & Gear"];

export const Failures: FC = () => {
    const {
        snapshot,
        triggerFailure,
        clearFailure,
        clearAllFailures,
        setRandomFailuresEnabled,
        setMtbfHours,
        serviceAirframe,
    } = useSystems();
    const [selectedCat, setSelectedCat] = useState<FailureCategory | "ALL">("ALL");

    const filtered = selectedCat === "ALL" ? FAILURE_CATALOG : FAILURE_CATALOG.filter((f) => f.category === selectedCat);

    return (
        <Container>
            <TopBar>
                <div>
                    <Title>Failures, MEL & Airframe Maintenance</Title>
                    <SubTitle>
                        Flight Hours: {snapshot.wear.flightHours.toFixed(1)}h | Cycles: {snapshot.wear.cycles} | Active Failures:{" "}
                        <b style={{ color: snapshot.activeFailures.length > 0 ? "#ef4444" : "#22c55e" }}>
                            {snapshot.activeFailures.length}
                        </b>
                    </SubTitle>
                </div>
                <ActionRow>
                    <SecondaryButton onClick={clearAllFailures} style={{ transform: "scale(0.86)" }}>
                        Clear All Failures
                    </SecondaryButton>
                    <PrimaryButton onClick={serviceAirframe} style={{ transform: "scale(0.86)" }}>
                        Service & Repair
                    </PrimaryButton>
                </ActionRow>
            </TopBar>

            <ControlsBar>
                <FilterRow>
                    <FilterChip active={selectedCat === "ALL"} onClick={() => { playUiSound("tab"); setSelectedCat("ALL"); }}>
                        ALL ({FAILURE_CATALOG.length})
                    </FilterChip>
                    {CATEGORIES.map((c) => (
                        <FilterChip key={c} active={selectedCat === c} onClick={() => { playUiSound("tab"); setSelectedCat(c); }}>
                            {c}
                        </FilterChip>
                    ))}
                </FilterRow>

                <RandomBox>
                    <FilterChip
                        active={snapshot.randomFailuresEnabled}
                        onClick={() => {
                            playUiSound(snapshot.randomFailuresEnabled ? "toggleOff" : "warning");
                            setRandomFailuresEnabled(!snapshot.randomFailuresEnabled);
                        }}
                    >
                        Random Failures: {snapshot.randomFailuresEnabled ? "ARMED" : "OFF"}
                    </FilterChip>
                    <span style={{ fontSize: 14 }}>MTBF (hrs):</span>
                    <MtbfInput
                        type="number"
                        value={snapshot.mtbfHours}
                        onChange={(e) => setMtbfHours(Number(e.target.value) || 250)}
                    />
                </RandomBox>
            </ControlsBar>

            <List>
                {filtered.map((f) => {
                    const isActive = snapshot.activeFailures.includes(f.id);
                    return (
                        <FailureCard key={f.id} active={isActive}>
                            <div>
                                <FailHeader>
                                    <span className="name">{f.name}</span>
                                    <SeverityTag sev={f.severity}>{f.severity}</SeverityTag>
                                    <CatTag>{f.category}</CatTag>
                                </FailHeader>
                                <div className="desc">{f.description}</div>
                                <div className="mel">{f.melNote}</div>
                            </div>
                            <div>
                                <FailButton
                                    active={isActive}
                                    onClick={() => {
                                        playUiSound(isActive ? "toggleOff" : "warning");
                                        if (isActive) clearFailure(f.id);
                                        else triggerFailure(f.id);
                                    }}
                                >
                                    {isActive ? "ACTIVE — REPAIR" : "Inject Failure"}
                                </FailButton>
                            </div>
                        </FailureCard>
                    );
                })}
            </List>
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
    display: flex;
    flex-direction: column;
`;

const TopBar = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
`;

const Title = styled.div`
    font-size: 28px;
    font-weight: 700;
`;

const SubTitle = styled.div`
    font-size: 15px;
    color: ${(props) => props.theme.text};
    opacity: 0.75;
`;

const ActionRow = styled.div`
    display: flex;
    gap: 10px;
`;

const ControlsBar = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
    flex-wrap: wrap;
`;

const FilterRow = styled.div`
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
`;

const FilterChip = styled.button<{ active: boolean }>`
    border: 1px solid ${(props) => (props.active ? props.theme.select : props.theme.border)};
    background: ${(props) => (props.active ? props.theme.select : props.theme.primary)};
    color: ${(props) => (props.active ? "#fff" : props.theme.text)};
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
`;

const RandomBox = styled.div`
    display: flex;
    align-items: center;
    gap: 8px;
`;

const MtbfInput = styled.input`
    width: 72px;
    padding: 5px 8px;
    border-radius: 6px;
    border: 1px solid ${(props) => props.theme.border};
    background: ${(props) => props.theme.primary};
    color: ${(props) => props.theme.text};
    font-size: 14px;
    font-weight: 600;
`;

const List = styled.div`
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-right: 4px;
`;

const FailureCard = styled.div<{ active: boolean }>`
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    border-radius: 10px;
    background: ${(props) => props.theme.primary};
    border: 1px solid ${(props) => (props.active ? "#ef4444" : props.theme.border)};

    .desc {
        font-size: 14px;
        margin-top: 4px;
        color: ${(props) => props.theme.text};
    }
    .mel {
        font-size: 12px;
        margin-top: 3px;
        color: ${(props) => props.theme.text};
        opacity: 0.7;
    }
`;

const FailHeader = styled.div`
    display: flex;
    align-items: center;
    gap: 8px;
    .name {
        font-size: 17px;
        font-weight: 700;
    }
`;

const SeverityTag = styled.span<{ sev: "CAUTION" | "WARNING" }>`
    font-size: 11px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 5px;
    background: ${(props) => (props.sev === "WARNING" ? "rgba(239,68,68,0.2)" : "rgba(245,158,11,0.2)")};
    color: ${(props) => (props.sev === "WARNING" ? "#ef4444" : "#f59e0b")};
`;

const CatTag = styled.span`
    font-size: 11px;
    padding: 2px 7px;
    border-radius: 5px;
    background: rgba(79, 160, 252, 0.16);
    color: #4fa0fc;
`;

const FailButton = styled.button<{ active: boolean }>`
    border: 1px solid ${(props) => (props.active ? "#ef4444" : props.theme.border)};
    border-radius: 8px;
    padding: 9px 16px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    background: ${(props) => (props.active ? "#ef4444" : "rgba(255,255,255,0.06)")};
    color: ${(props) => (props.active ? "#fff" : props.theme.text)};
`;
