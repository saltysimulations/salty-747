import React, { FC, useState } from "react";
import styled from "styled-components";
import { useSystems } from "../../lib/systems/SystemsContext";
import { PanelStatePreset } from "../../lib/systems/types";
import { PrimaryButton, SecondaryButton } from "../../components/Buttons";
import { Toggle } from "../Settings/components/Toggle";
import { ItemGroup } from "../../components/ItemGroup";

const PRESETS: { id: PanelStatePreset; title: string; desc: string }[] = [
    {
        id: "COLD_AND_DARK",
        title: "Cold & Dark",
        desc: "All power, fuel pumps, packs, hydraulics, IRS, and engines shut down. Wheel chocks & parking brake set.",
    },
    {
        id: "TURNAROUND",
        title: "Turnaround (Gate / GPU)",
        desc: "External power 1 & 2 connected, batteries ON, IRS aligning/NAV, Packs 1–2 running, ready for preflight & boarding.",
    },
    {
        id: "READY_FOR_TAKEOFF",
        title: "Ready for Takeoff",
        desc: "Engines started, IRS aligned & position set, all 4 bleeds/hydraulics/fuel pumps active, RTO autobrake set.",
    },
    {
        id: "LAST_SAVED",
        title: "Load Last Saved State",
        desc: "Restores the exact cockpit switch, electrical, bleed, IRS, and fuel cutoff state saved manually or via Auto-Save.",
    },
];

export const PanelStates: FC = () => {
    const { snapshot, lastPresetStatus, loadPanelPreset, saveCurrentState, setAutoSaveEnabled } = useSystems();
    const [statusMsg, setStatusMsg] = useState<string | null>(null);

    const bannerState = lastPresetStatus ?? (statusMsg ? { pending: false, ok: true, message: statusMsg, issues: [] as string[] } : null);

    return (
        <Container>
            <Header>
                <div>
                    <Title>Panel State Manager</Title>
                    <SubTitle>
                        Last Saved:{" "}
                        {snapshot.lastSavedTimestamp ? new Date(snapshot.lastSavedTimestamp).toLocaleString() : "No saved panel state yet"}
                    </SubTitle>
                </div>
                <PrimaryButton
                    onClick={() => {
                        saveCurrentState();
                        setStatusMsg("Saved current cockpit switch & systems state.");
                    }}
                    style={{ transform: "scale(0.9)" }}
                >
                    Save Current Panel State
                </PrimaryButton>
            </Header>

            {bannerState && (
                <StatusBanner $ok={bannerState.ok} $pending={bannerState.pending}>
                    <div>{bannerState.message}</div>
                    {bannerState.issues.length > 0 && (
                        <IssueList>
                            {bannerState.issues.map((issue, idx) => (
                                <li key={idx}>{issue}</li>
                            ))}
                            <li>See Systems → A/C Diagnostic Log Reference for full SimVar trace.</li>
                        </IssueList>
                    )}
                </StatusBanner>
            )}

            <ItemGroup style={{ marginBottom: 18 }}>
                <Toggle
                    label="Auto-Save Panel State Every 10 Seconds"
                    enabled={snapshot.autoSaveEnabled}
                    onClick={() => setAutoSaveEnabled(!snapshot.autoSaveEnabled)}
                />
            </ItemGroup>

            <Grid>
                {PRESETS.map((p) => (
                    <PresetCard key={p.id}>
                        <div>
                            <PresetTitle>{p.title}</PresetTitle>
                            <PresetDesc>{p.desc}</PresetDesc>
                        </div>
                        <SecondaryButton
                            onClick={() => {
                                if (!(p.id === "LAST_SAVED" && !snapshot.lastSavedTimestamp)) {
                                    loadPanelPreset(p.id);
                                    setStatusMsg(`Applied preset: ${p.title}`);
                                }
                            }}
                            style={{
                                alignSelf: "flex-start",
                                transform: "scale(0.9)",
                                opacity: p.id === "LAST_SAVED" && !snapshot.lastSavedTimestamp ? 0.45 : 1,
                            }}
                        >
                            Load State
                        </SecondaryButton>
                    </PresetCard>
                ))}
            </Grid>
        </Container>
    );
};

const StatusBanner = styled.div<{ $ok?: boolean; $pending?: boolean }>`
    margin-bottom: 14px;
    padding: 10px 14px;
    border-radius: 8px;
    background: ${(p) =>
        p.$pending ? "rgba(234, 179, 8, 0.14)" : p.$ok === false ? "rgba(239, 68, 68, 0.16)" : "rgba(34, 197, 94, 0.14)"};
    border: 1px solid ${(p) => (p.$pending ? "#eab308" : p.$ok === false ? "#ef4444" : "#22c55e")};
    color: ${(p) => (p.$pending ? "#facc15" : p.$ok === false ? "#fca5a5" : "#22c55e")};
    font-size: 14px;
    font-weight: 600;
`;

const IssueList = styled.ul`
    margin: 6px 0 0 18px;
    padding: 0;
    font-size: 12px;
    font-weight: 400;
    line-height: 1.45;
`;

const Container = styled.div`
    width: 100%;
    height: 100%;
    padding: 95px 38px 20px 38px;
    box-sizing: border-box;
    background: ${(props) => props.theme.bg};
    color: ${(props) => props.theme.text};
    overflow-y: auto;
`;

const Header = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
`;

const Title = styled.div`
    font-size: 28px;
    font-weight: 700;
`;

const SubTitle = styled.div`
    font-size: 15px;
    color: ${(props) => props.theme.text};
    opacity: 0.72;
`;

const Grid = styled.div`
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
`;

const PresetCard = styled.div`
    background: ${(props) => props.theme.primary};
    border: 1px solid ${(props) => props.theme.border};
    border-radius: 12px;
    padding: 18px 20px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 14px;
`;

const PresetTitle = styled.div`
    font-size: 20px;
    font-weight: 700;
    color: #4fa0fc;
`;

const PresetDesc = styled.div`
    font-size: 14px;
    margin-top: 6px;
    color: ${(props) => props.theme.text};
    opacity: 0.75;
    line-height: 1.4;
`;
