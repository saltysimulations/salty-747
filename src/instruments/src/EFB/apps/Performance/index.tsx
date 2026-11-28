import React, { FC, useContext, useState } from "react";
import styled from "styled-components";
import { AirportRunway, FacilityType } from "@microsoft/msfs-sdk";
import { parseMetar } from "@ninjomcs/metar-taf-parser-msfs";
import { FlightContext } from "../../lib/FlightContext";
import { SettingsContext } from "../Settings/SettingsContext";
import { facilityLoader, getAirportIcaoFromIdent } from "../../lib/facility";
import { WeatherData } from "../../lib/weather";
import { SecondaryButton } from "../../components/Buttons";
import { acLogger } from "../../lib/systems/logger";
import {
    AutobrakeSetting,
    calculateLandingPerformance,
    calculateTakeoffPerformance,
    LandingFlaps,
    RunwayCondition,
    TakeoffFlaps,
    ThrustRating,
} from "./calculations";

type TabMode = "TAKEOFF" | "LANDING";

interface ParsedRunwayEnd {
    ident: string;
    headingTrue: number;
    lengthFt: number;
    elevationFt: number;
    slopePct: number;
}

function expandRunways(runways: readonly AirportRunway[]): ParsedRunwayEnd[] {
    const list: ParsedRunwayEnd[] = [];
    for (const r of runways) {
        const parts = r.designation.split("-");
        const lengthFt = Math.round(r.length * 3.28084);
        const primaryElev = Math.round((r.primaryElevation || r.elevation) * 3.28084);
        const secondaryElev = Math.round((r.secondaryElevation || r.elevation) * 3.28084);
        const slopePrimary = r.length > 0 ? Number((((r.secondaryElevation - r.primaryElevation) / r.length) * 100).toFixed(1)) : 0;

        list.push({
            ident: parts[0] || r.designation,
            headingTrue: Math.round(r.direction),
            lengthFt,
            elevationFt: primaryElev,
            slopePct: slopePrimary,
        });
        if (parts[1]) {
            list.push({
                ident: parts[1],
                headingTrue: Math.round((r.direction + 180) % 360),
                lengthFt,
                elevationFt: secondaryElev,
                slopePct: -slopePrimary,
            });
        }
    }
    return list;
}

export const Performance: FC = () => {
    const { ofp } = useContext(FlightContext);
    const { metarSource } = useContext(SettingsContext);
    const [tab, setTab] = useState<TabMode>("TAKEOFF");

    // Airport & METAR lookup state
    const [icaoInput, setIcaoInput] = useState<string>("");
    const [runwayOptions, setRunwayOptions] = useState<ParsedRunwayEnd[]>([]);
    const [selectedRwy, setSelectedRwy] = useState<string>("");
    const [metarWindDir, setMetarWindDir] = useState<number | null>(null);
    const [metarWindSpd, setMetarWindSpd] = useState<number>(0);
    const [lookupStatus, setLookupStatus] = useState<string>("");

    // Shared airport / weather state
    const [runwayLengthFt, setRunwayLengthFt] = useState<number>(11500);
    const [runwayElevFt, setRunwayElevFt] = useState<number>(200);
    const [runwaySlopePct, setRunwaySlopePct] = useState<number>(0);
    const [headwindKts, setHeadwindKts] = useState<number>(8);
    const [crosswindKts, setCrosswindKts] = useState<number>(0);
    const [oatC, setOatC] = useState<number>(18);
    const [qnhHpa, setQnhHpa] = useState<number>(1013);
    const [condition, setCondition] = useState<RunwayCondition>("DRY");

    // Takeoff state
    const [towLbs, setTowLbs] = useState<number>(825000);
    const [cgPct, setCgPct] = useState<number>(22.4);
    const [toFlaps, setToFlaps] = useState<TakeoffFlaps>(10);
    const [rating, setRating] = useState<ThrustRating>("TO");
    const [assumedTempInput, setAssumedTempInput] = useState<string>("42");
    const [packsOn, setPacksOn] = useState<boolean>(true);
    const [antiIceOn, setAntiIceOn] = useState<boolean>(false);

    // Landing state
    const [ldwLbs, setLdwLbs] = useState<number>(640000);
    const [ldgFlaps, setLdgFlaps] = useState<LandingFlaps>(30);
    const [autobrake, setAutobrake] = useState<AutobrakeSetting>("2");
    const [gustKts, setGustKts] = useState<number>(0);
    const [reversersActive, setReversersActive] = useState<boolean>(true);

    const applyRunwayWind = (rwy: ParsedRunwayEnd, windDir: number | null, windSpd: number) => {
        setSelectedRwy(rwy.ident);
        setRunwayLengthFt(rwy.lengthFt);
        setRunwayElevFt(rwy.elevationFt);
        setRunwaySlopePct(rwy.slopePct);
        if (windDir !== null) {
            const diffRad = ((windDir - rwy.headingTrue) * Math.PI) / 180;
            setHeadwindKts(Math.round(windSpd * Math.cos(diffRad)));
            setCrosswindKts(Math.round(Math.abs(windSpd * Math.sin(diffRad))));
        }
    };

    const lookupAirport = async (overrideIcao?: string) => {
        const icao = (overrideIcao ?? icaoInput).trim().toUpperCase();
        if (icao.length < 3) return;
        setIcaoInput(icao);
        setLookupStatus("Loading...");

        try {
            const fac = await facilityLoader.getFacility(FacilityType.Airport, getAirportIcaoFromIdent(icao));
            const expanded = expandRunways(fac.runways || []);
            setRunwayOptions(expanded);

            let windDir: number | null = null;
            let windSpd = 0;
            let gust = 0;
            try {
                const rawMetar = await WeatherData.fetchMetar(icao, metarSource);
                if (rawMetar) {
                    const m = parseMetar(rawMetar);
                    if (m.temperature !== undefined) setOatC(m.temperature);
                    if (m.altimeter) {
                        const qnh = m.altimeter.unit === "inHg" ? Math.round(m.altimeter.value * 33.8639) : Math.round(m.altimeter.value);
                        setQnhHpa(qnh);
                    }
                    if (m.wind) {
                        windDir = m.wind.degrees ?? null;
                        windSpd = m.wind.speed ?? 0;
                        gust = m.wind.gust ? Math.max(0, m.wind.gust - windSpd) : 0;
                        setMetarWindDir(windDir);
                        setMetarWindSpd(windSpd);
                        setGustKts(gust);
                    }
                    setLookupStatus(`${icao} METAR & ${expanded.length} RWYs loaded`);
                } else {
                    setLookupStatus(`${icao}: ${expanded.length} RWYs loaded (no METAR)`);
                }
            } catch {
                setLookupStatus(`${icao}: ${expanded.length} RWYs loaded`);
            }

            if (expanded.length > 0) {
                applyRunwayWind(expanded[0], windDir, windSpd);
            }
            acLogger.info("OPT", `Loaded ${icao} (${expanded.length} runways)`);
        } catch (err) {
            setRunwayOptions([]);
            setLookupStatus(`Airport ${icao} not found`);
            acLogger.warn("OPT", `Airport lookup failed for ${icao}: ${err instanceof Error ? err.message : String(err)}`);
        }
    };

    const syncFromSimAndOfp = () => {
        const simWeight = Math.round(SimVar.GetSimVarValue("TOTAL WEIGHT", "lbs"));
        const simCg = Number(SimVar.GetSimVarValue("CG PERCENT", "percent").toFixed(1));
        const simOat = Math.round(SimVar.GetSimVarValue("AMBIENT TEMPERATURE", "celsius"));
        const simQnh = Math.round(SimVar.GetSimVarValue("SEA LEVEL PRESSURE", "millibars"));
        const simElev = Math.round(SimVar.GetSimVarValue("INDICATED ALTITUDE", "feet"));

        if (simWeight > 300000) {
            setTowLbs(simWeight);
            setLdwLbs(Math.min(763000, simWeight));
        }
        if (simCg > 5 && simCg < 45) setCgPct(simCg);
        setOatC(simOat);
        if (simQnh > 900 && simQnh < 1060) setQnhHpa(simQnh);
        if (simElev >= -1000 && simElev < 15000) setRunwayElevFt(simElev);

        if (ofp?.weights?.est_zfw) {
            const unitFactor = ofp.params?.units === "kgs" ? 2.20462 : 1;
            const zfw = Number(ofp.weights.est_zfw) || 0;
            const rampFuel = Number(ofp.fuel?.plan_ramp || 0);
            const estTow = Math.round((zfw + Math.max(0, rampFuel - 2000)) * unitFactor);
            const estLdw = Math.round((zfw + rampFuel * 0.25) * unitFactor);
            if (estTow > 300000) setTowLbs(estTow);
            if (estLdw > 300000) setLdwLbs(Math.min(763000, estLdw));
        }
        const targetIcao = tab === "TAKEOFF" ? ofp?.origin?.icao_code : ofp?.destination?.icao_code;
        if (targetIcao) {
            lookupAirport(targetIcao);
        }
    };

    const parsedAtm = assumedTempInput.trim() === "" ? null : Number(assumedTempInput);
    const toResult = calculateTakeoffPerformance({
        weightLbs: towLbs,
        cgPct,
        runwayLengthFt,
        runwayElevationFt: runwayElevFt,
        runwaySlopePct,
        headwindKts,
        crosswindKts,
        oatC,
        qnhHpa,
        condition,
        flaps: toFlaps,
        rating,
        assumedTempC: parsedAtm !== null && !isNaN(parsedAtm) ? parsedAtm : null,
        packsOn,
        antiIceOn,
    });

    const ldgResult = calculateLandingPerformance({
        weightLbs: ldwLbs,
        runwayLengthFt,
        runwayElevationFt: runwayElevFt,
        runwaySlopePct,
        headwindKts,
        crosswindKts,
        gustKts,
        oatC,
        condition,
        flaps: ldgFlaps,
        autobrake,
        reversersActive,
    });

    const isValid = tab === "TAKEOFF" ? toResult.valid : ldgResult.valid;
    const warnings = tab === "TAKEOFF" ? toResult.warnings : ldgResult.warnings;

    return (
        <Page>
            <Header>
                <div>
                    <Title>Boeing 747-8i Onboard Performance Tool (OPT)</Title>
                    <SubTitle>Runway, METAR Wind, Thrust Derate, Trim & V-Speed Dispatch Calculator</SubTitle>
                </div>
                <HeaderActions>
                    <SecondaryButton onClick={syncFromSimAndOfp} style={{ transform: "scale(0.88)" }}>
                        Sync Sim / OFP
                    </SecondaryButton>
                    <ModeSwitch>
                        <ModeBtn active={tab === "TAKEOFF"} onClick={() => setTab("TAKEOFF")}>
                            TAKEOFF
                        </ModeBtn>
                        <ModeBtn active={tab === "LANDING"} onClick={() => setTab("LANDING")}>
                            LANDING
                        </ModeBtn>
                    </ModeSwitch>
                </HeaderActions>
            </Header>

            <LookupBar>
                <IcaoInput
                    type="text"
                    maxLength={4}
                    placeholder="ICAO (e.g. KJFK)"
                    value={icaoInput}
                    onChange={(e) => setIcaoInput(e.target.value.toUpperCase())}
                />
                <Pill active onClick={() => lookupAirport()}>
                    Lookup Airport & METAR
                </Pill>
                {lookupStatus && <StatusText>{lookupStatus}</StatusText>}
                {runwayOptions.length > 0 && (
                    <RunwayScroll>
                        {runwayOptions.map((r) => (
                            <Pill
                                key={r.ident}
                                active={selectedRwy === r.ident}
                                onClick={() => applyRunwayWind(r, metarWindDir, metarWindSpd)}
                            >
                                RWY {r.ident} ({r.lengthFt}ft)
                            </Pill>
                        ))}
                    </RunwayScroll>
                )}
            </LookupBar>

            <Grid>
                <Card>
                    <SectionTitle>Airport & Conditions</SectionTitle>
                    <FieldGrid>
                        <Field label="Runway Length (ft)">
                            <NumInput type="number" value={runwayLengthFt} onChange={(e) => setRunwayLengthFt(Number(e.target.value) || 0)} />
                        </Field>
                        <Field label="Elevation (ft)">
                            <NumInput type="number" value={runwayElevFt} onChange={(e) => setRunwayElevFt(Number(e.target.value) || 0)} />
                        </Field>
                        <Field label="Slope (%)">
                            <NumInput type="number" step="0.1" value={runwaySlopePct} onChange={(e) => setRunwaySlopePct(Number(e.target.value) || 0)} />
                        </Field>
                        <Field label="Headwind (+ / - kt)">
                            <NumInput type="number" value={headwindKts} onChange={(e) => setHeadwindKts(Number(e.target.value) || 0)} />
                        </Field>
                        <Field label="Crosswind (kt)">
                            <NumInput type="number" value={crosswindKts} onChange={(e) => setCrosswindKts(Math.max(0, Number(e.target.value) || 0))} />
                        </Field>
                        <Field label="OAT (°C) / QNH">
                            <DualRow>
                                <NumInput type="number" value={oatC} onChange={(e) => setOatC(Number(e.target.value) || 0)} />
                                <NumInput type="number" value={qnhHpa} onChange={(e) => setQnhHpa(Number(e.target.value) || 1013)} />
                            </DualRow>
                        </Field>
                    </FieldGrid>

                    <RowLabel>Surface Condition</RowLabel>
                    <PillRow>
                        {(["DRY", "WET", "CONTAMINATED"] as RunwayCondition[]).map((c) => (
                            <Pill key={c} active={condition === c} onClick={() => setCondition(c)}>
                                {c}
                            </Pill>
                        ))}
                    </PillRow>

                    {tab === "TAKEOFF" ? (
                        <>
                            <SectionTitle style={{ marginTop: 14 }}>Takeoff Configuration</SectionTitle>
                            <FieldGrid>
                                <Field label="TOW (lbs)">
                                    <NumInput type="number" value={towLbs} onChange={(e) => setTowLbs(Number(e.target.value) || 0)} />
                                </Field>
                                <Field label="CG (% MAC)">
                                    <NumInput type="number" step="0.1" value={cgPct} onChange={(e) => setCgPct(Number(e.target.value) || 22)} />
                                </Field>
                                <Field label="Assumed Temp (°C)">
                                    <NumInput
                                        type="text"
                                        placeholder="None"
                                        value={assumedTempInput}
                                        onChange={(e) => setAssumedTempInput(e.target.value)}
                                    />
                                </Field>
                            </FieldGrid>

                            <RowLabel>Flaps & Thrust Rating</RowLabel>
                            <PillRow>
                                <Pill active={toFlaps === 10} onClick={() => setToFlaps(10)}>FLAPS 10</Pill>
                                <Pill active={toFlaps === 20} onClick={() => setToFlaps(20)}>FLAPS 20</Pill>
                                <Pill active={rating === "TO"} onClick={() => setRating("TO")}>TO</Pill>
                                <Pill active={rating === "TO1"} onClick={() => setRating("TO1")}>TO-1</Pill>
                                <Pill active={rating === "TO2"} onClick={() => setRating("TO2")}>TO-2</Pill>
                            </PillRow>

                            <PillRow style={{ marginTop: 10 }}>
                                <Pill active={packsOn} onClick={() => setPacksOn(!packsOn)}>PACKS: {packsOn ? "ON" : "OFF"}</Pill>
                                <Pill active={antiIceOn} onClick={() => setAntiIceOn(!antiIceOn)}>ANTI-ICE: {antiIceOn ? "ON" : "OFF"}</Pill>
                            </PillRow>
                        </>
                    ) : (
                        <>
                            <SectionTitle style={{ marginTop: 14 }}>Landing Configuration</SectionTitle>
                            <FieldGrid>
                                <Field label="LDW (lbs)">
                                    <NumInput type="number" value={ldwLbs} onChange={(e) => setLdwLbs(Number(e.target.value) || 0)} />
                                </Field>
                                <Field label="Wind Gust (kt)">
                                    <NumInput type="number" value={gustKts} onChange={(e) => setGustKts(Math.max(0, Number(e.target.value) || 0))} />
                                </Field>
                            </FieldGrid>

                            <RowLabel>Landing Flaps & Reversers</RowLabel>
                            <PillRow>
                                <Pill active={ldgFlaps === 25} onClick={() => setLdgFlaps(25)}>FLAPS 25</Pill>
                                <Pill active={ldgFlaps === 30} onClick={() => setLdgFlaps(30)}>FLAPS 30</Pill>
                                <Pill active={reversersActive} onClick={() => setReversersActive(!reversersActive)}>
                                    REV: {reversersActive ? "ALL" : "IDLE"}
                                </Pill>
                            </PillRow>

                            <RowLabel>Autobrake</RowLabel>
                            <PillRow>
                                {(["1", "2", "3", "4", "MAX"] as AutobrakeSetting[]).map((ab) => (
                                    <Pill key={ab} active={autobrake === ab} onClick={() => setAutobrake(ab)}>
                                        {ab === "MAX" ? "MAX AUTO" : `AB ${ab}`}
                                    </Pill>
                                ))}
                            </PillRow>
                        </>
                    )}
                </Card>

                <Card>
                    <SectionTitle>Computed Results</SectionTitle>
                    <StatusBanner valid={isValid}>
                        {isValid ? "DISPATCH GO — WITHIN LIMITS" : "PERFORMANCE LIMIT EXCEEDED"}
                    </StatusBanner>

                    {tab === "TAKEOFF" ? (
                        <ResultsGrid>
                            <MetricBox label="V1" value={`${toResult.v1} kt`} highlight />
                            <MetricBox label="VR" value={`${toResult.vr} kt`} highlight />
                            <MetricBox label="V2" value={`${toResult.v2} kt`} highlight />
                            <MetricBox label="STAB TRIM" value={`${toResult.stabTrimUnits} U`} />
                            <MetricBox label="TODR" value={`${toResult.todrFt.toLocaleString()} ft`} />
                            <MetricBox
                                label="RWY MARGIN"
                                value={`${toResult.marginFt >= 0 ? "+" : ""}${toResult.marginFt.toLocaleString()} ft`}
                                alert={toResult.marginFt < 0}
                            />
                            <MetricBox label="THRUST DERATE" value={`${toResult.deratePct}%`} />
                            <MetricBox label="MAX ASSUMED" value={`+${toResult.maxAssumedTempC}°C`} />
                        </ResultsGrid>
                    ) : (
                        <ResultsGrid>
                            <MetricBox label="VREF" value={`${ldgResult.vref} kt`} highlight />
                            <MetricBox label="VAPP" value={`${ldgResult.vapp} kt`} highlight />
                            <MetricBox label="ACTUAL LDR" value={`${ldgResult.ldrActualFt.toLocaleString()} ft`} />
                            <MetricBox label="FACTORED LDR (1.15x)" value={`${ldgResult.ldrFactoredFt.toLocaleString()} ft`} />
                            <MetricBox
                                label="LDA MARGIN"
                                value={`${ldgResult.marginFt >= 0 ? "+" : ""}${ldgResult.marginFt.toLocaleString()} ft`}
                                alert={ldgResult.marginFt < 0}
                            />
                            <MetricBox label="CONFIG" value={`F${ldgFlaps} / AB ${autobrake}`} />
                        </ResultsGrid>
                    )}

                    {warnings.length > 0 && (
                        <WarningList>
                            {warnings.map((w) => (
                                <div key={w}>• {w}</div>
                            ))}
                        </WarningList>
                    )}

                    <FmcHint>
                        Enter V1 / VR / V2 and Stab Trim ({toResult.stabTrimUnits} units) on the CDU <b>TAKEOFF REF</b> page, and{" "}
                        <b>{rating}{assumedTempInput ? ` / +${assumedTempInput}°C` : ""}</b> on <b>THRUST LIM</b>.
                    </FmcHint>
                </Card>
            </Grid>
        </Page>
    );
};

const Field: FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <FieldWrap>
        <FieldLabel>{label}</FieldLabel>
        {children}
    </FieldWrap>
);

const MetricBox: FC<{ label: string; value: string; highlight?: boolean; alert?: boolean }> = ({
    label,
    value,
    highlight,
    alert,
}) => (
    <MetricCard highlight={highlight} alert={alert}>
        <div className="lbl">{label}</div>
        <div className="val">{value}</div>
    </MetricCard>
);

const Page = styled.div`
    width: 100%;
    height: 100%;
    background: ${(props) => props.theme.bg};
    color: ${(props) => props.theme.text};
    padding: 90px 34px 20px 34px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
`;

const Header = styled.div`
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
    opacity: 0.7;
    margin-top: 2px;
`;

const HeaderActions = styled.div`
    display: flex;
    align-items: center;
    gap: 12px;
`;

const ModeSwitch = styled.div`
    display: flex;
    background: ${(props) => props.theme.primary};
    border: 1px solid ${(props) => props.theme.border};
    border-radius: 10px;
    overflow: hidden;
`;

const ModeBtn = styled.button<{ active: boolean }>`
    border: none;
    padding: 9px 20px;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
    background: ${(props) => (props.active ? props.theme.select : "transparent")};
    color: ${(props) => (props.active ? "#fff" : props.theme.text)};
`;

const LookupBar = styled.div`
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 14px;
    background: ${(props) => props.theme.primary};
    border: 1px solid ${(props) => props.theme.border};
    border-radius: 10px;
    padding: 8px 12px;
    flex-wrap: wrap;
`;

const IcaoInput = styled.input`
    width: 150px;
    background: ${(props) => props.theme.bg};
    color: ${(props) => props.theme.text};
    border: 1px solid ${(props) => props.theme.border};
    border-radius: 8px;
    padding: 7px 10px;
    font-size: 15px;
    font-weight: 700;
    text-transform: uppercase;
`;

const StatusText = styled.span`
    font-size: 13px;
    color: #4fa0fc;
    font-weight: 600;
`;

const RunwayScroll = styled.div`
    display: flex;
    gap: 6px;
    overflow-x: auto;
    max-width: 100%;
`;

const Grid = styled.div`
    display: grid;
    grid-template-columns: 1.15fr 1fr;
    gap: 20px;
    flex: 1;
`;

const Card = styled.div`
    background: ${(props) => props.theme.primary};
    border: 1px solid ${(props) => props.theme.border};
    border-radius: 14px;
    padding: 18px 22px;
    display: flex;
    flex-direction: column;
`;

const SectionTitle = styled.div`
    font-size: 19px;
    font-weight: 600;
    color: #4fa0fc;
    margin-bottom: 10px;
`;

const FieldGrid = styled.div`
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
`;

const DualRow = styled.div`
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
`;

const FieldWrap = styled.div`
    display: flex;
    flex-direction: column;
    gap: 4px;
`;

const FieldLabel = styled.label`
    font-size: 12px;
    color: ${(props) => props.theme.text};
    opacity: 0.72;
`;

const NumInput = styled.input`
    background: ${(props) => props.theme.bg};
    color: ${(props) => props.theme.text};
    border: 1px solid ${(props) => props.theme.border};
    border-radius: 8px;
    padding: 7px 9px;
    font-size: 16px;
    font-weight: 600;
    width: 100%;
    box-sizing: border-box;
`;

const RowLabel = styled.div`
    font-size: 13px;
    color: ${(props) => props.theme.text};
    opacity: 0.72;
    margin: 10px 0 5px 0;
`;

const PillRow = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
`;

const Pill = styled.button<{ active: boolean }>`
    border: 1px solid ${(props) => (props.active ? props.theme.select : props.theme.border)};
    background: ${(props) => (props.active ? props.theme.select : props.theme.bg)};
    color: ${(props) => (props.active ? "#fff" : props.theme.text)};
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
`;

const StatusBanner = styled.div<{ valid: boolean }>`
    padding: 10px 14px;
    border-radius: 10px;
    font-size: 16px;
    font-weight: 700;
    text-align: center;
    margin-bottom: 14px;
    background: ${(props) => (props.valid ? "rgba(34, 197, 94, 0.16)" : "rgba(239, 68, 68, 0.2)")};
    color: ${(props) => (props.valid ? "#22c55e" : "#ef4444")};
    border: 1px solid ${(props) => (props.valid ? "#22c55e" : "#ef4444")};
`;

const ResultsGrid = styled.div`
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
`;

const MetricCard = styled.div<{ highlight?: boolean; alert?: boolean }>`
    background: ${(props) => props.theme.bg};
    border: 1px solid ${(props) => (props.alert ? "#ef4444" : props.highlight ? "#4fa0fc" : props.theme.border)};
    border-radius: 10px;
    padding: 10px 14px;

    .lbl {
        font-size: 12px;
        color: ${(props) => props.theme.text};
        opacity: 0.72;
    }
    .val {
        font-size: 24px;
        font-weight: 700;
        margin-top: 2px;
        color: ${(props) => (props.alert ? "#ef4444" : props.highlight ? "#4fa0fc" : props.theme.text)};
    }
`;

const WarningList = styled.div`
    margin-top: 12px;
    padding: 10px 14px;
    border-radius: 8px;
    background: rgba(239, 68, 68, 0.12);
    color: #ef4444;
    font-size: 13px;
    font-weight: 600;
`;

const FmcHint = styled.div`
    margin-top: auto;
    padding-top: 12px;
    font-size: 13px;
    color: ${(props) => props.theme.text};
    opacity: 0.75;
`;
