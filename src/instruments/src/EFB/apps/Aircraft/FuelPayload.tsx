import React, { FC, useContext, useEffect, useState } from "react";
import styled, { useTheme } from "styled-components";

import { ItemGroup } from "../../components/ItemGroup";
import { Input } from "../../components/Input";
import { ListItem } from "../../components/ListItem";
import { ChartWidget } from "./components/chart/ChartWidget";
import { chartLimits, envelope } from "./components/chart/Constants";
import { useSimVar } from "react-msfs";
import { PrimaryButton, SecondaryButton } from "../../components/Buttons";
import { AiOutlineCloudDownload } from "react-icons/ai";
import { SimbriefClient } from "@microsoft/msfs-sdk";
import { InfoModal } from "../../components/InfoModal";
import { FlightContext } from "../../lib/FlightContext";
import { ModalContext } from "../..";
import { useSetting } from "../../hooks/useSettings";

const MAX_PAX = 363;
const MAX_CARGO_LBS = 120000;
const MAX_ZFW_LBS = 651000;
const MAX_FUEL_LBS = 408880;
const STD_PAX_WEIGHT_LBS = 185;
const FALLBACK_OEW_LBS = 474000;
const LB_PER_KG = 2.20462;

export const FuelPayload: FC = () => {
    const [plannedPax, setPlannedPax] = useState<number>();
    const [plannedCargo, setPlannedCargo] = useState<number>();
    const [plannedZfw, setPlannedZfw] = useState<number>();
    const [plannedFuel, setPlannedFuel] = useState<number>();
    const [useExplicitZfw, setUseExplicitZfw] = useState<boolean>(false);
    const [statusMessage, setStatusMessage] = useState<string>("");

    const { setOfp } = useContext(FlightContext);
    const { setModal } = useContext(ModalContext);

    const [simbriefUsername] = useSetting("boeingMsfsSimbriefUsername");

    const [cg] = useSimVar("CG PERCENT", "percent");
    const [gw] = useSimVar("TOTAL WEIGHT", "lbs");
    const metric = SimVar.GetGameVarValue("GAME UNIT IS METRIC", "boolean");
    const [pax, setPax] = useSimVar("L:SALTY_EFB_PAX_COUNT", "enum");
    const [cargo, setCargo] = useSimVar("L:SALTY_EFB_CARGO_WEIGHT", "enum");
    const [zfw, setZfw] = useSimVar("L:SALTY_EFB_ZFW", "enum");
    const [fuel, setFuel] = useSimVar("L:SALTY_EFB_FUEL_WEIGHT", "enum");

    const theme = useTheme();
    const unitString = metric ? "kg" : "lbs";
    const toDisplayWeight = (lbs: number) => (metric ? Math.round(lbs / LB_PER_KG) : Math.round(lbs));
    const toLbs = (displayVal: number) => Math.round(metric ? displayVal * LB_PER_KG : displayVal);

    const inferredOewLbs =
        zfw > 100000 ? Math.max(400000, Math.round(zfw - Math.round(pax) * STD_PAX_WEIGHT_LBS - cargo)) : FALLBACK_OEW_LBS;

    // Seed Planned values from Actual once loaded so users can adjust from current weight without guessing
    useEffect(() => {
        if (plannedPax === undefined && pax > 0) {
            setPlannedPax(Math.round(pax));
        }
        if (plannedCargo === undefined && cargo > 0) {
            setPlannedCargo(toDisplayWeight(cargo));
        }
        if (plannedZfw === undefined && zfw > 0) {
            setPlannedZfw(toDisplayWeight(zfw));
        }
        if (plannedFuel === undefined && fuel > 0) {
            setPlannedFuel(toDisplayWeight(fuel));
        }
    }, [pax, cargo, zfw, fuel]);

    const itemGroupStyle = { boxShadow: "2px 2px 13.5px 7px rgba(0, 0, 0, 0.1)", margin: 0 };

    const parseNumericInput = (val: string): number | undefined => {
        const cleaned = val.replace(/[^0-9]/g, "");
        if (!cleaned) return undefined;
        const parsed = parseInt(cleaned, 10);
        return isNaN(parsed) ? undefined : parsed;
    };

    const weightInputFilter = (val: string) => {
        const num = parseNumericInput(val);
        if (num === undefined) return "";
        return `${num} ${unitString}`;
    };

    const paxInputFilter = (val: string) => {
        const raw = val.includes("/") ? val.split("/")[0] : val;
        const num = parseNumericInput(raw);
        if (num === undefined) return "";
        return `${Math.min(num, MAX_PAX)}/${MAX_PAX}`;
    };

    const updatePax = (nextPax: number | undefined) => {
        const clamped = nextPax === undefined ? undefined : Math.max(0, Math.min(MAX_PAX, Math.round(nextPax)));
        setUseExplicitZfw(false);
        setPlannedPax(clamped);
        if (clamped !== undefined) {
            const cargoLbs = toLbs(plannedCargo ?? toDisplayWeight(cargo));
            setPlannedZfw(toDisplayWeight(inferredOewLbs + clamped * STD_PAX_WEIGHT_LBS + cargoLbs));
        }
    };

    const updateCargo = (nextCargo: number | undefined) => {
        const maxDisplay = toDisplayWeight(MAX_CARGO_LBS);
        const clamped = nextCargo === undefined ? undefined : Math.max(0, Math.min(maxDisplay, Math.round(nextCargo)));
        setUseExplicitZfw(false);
        setPlannedCargo(clamped);
        if (clamped !== undefined) {
            const paxCount = plannedPax ?? Math.round(pax);
            setPlannedZfw(toDisplayWeight(inferredOewLbs + paxCount * STD_PAX_WEIGHT_LBS + toLbs(clamped)));
        }
    };

    const updateZfw = (nextZfw: number | undefined) => {
        const minDisplay = toDisplayWeight(inferredOewLbs);
        const maxDisplay = toDisplayWeight(MAX_ZFW_LBS);
        const clamped = nextZfw === undefined ? undefined : Math.max(minDisplay, Math.min(maxDisplay, Math.round(nextZfw)));
        setUseExplicitZfw(clamped !== undefined);
        setPlannedZfw(clamped);
    };

    const updateFuel = (nextFuel: number | undefined) => {
        const maxDisplay = toDisplayWeight(MAX_FUEL_LBS);
        const minDisplay = toDisplayWeight(2500);
        const clamped = nextFuel === undefined ? undefined : Math.max(minDisplay, Math.min(maxDisplay, Math.round(nextFuel)));
        setPlannedFuel(clamped);
    };

    const applyPreset = (paxVal: number, cargoLbs: number, fuelLbs: number) => {
        setUseExplicitZfw(false);
        setPlannedPax(paxVal);
        setPlannedCargo(toDisplayWeight(cargoLbs));
        setPlannedZfw(toDisplayWeight(inferredOewLbs + paxVal * STD_PAX_WEIGHT_LBS + cargoLbs));
        setPlannedFuel(toDisplayWeight(fuelLbs));
        setStatusMessage("Preset staged — press Refuel & Load");
    };

    const handleUplink = async () => {
        try {
            const newOfp = await SimbriefClient.getOfp(await SimbriefClient.getSimbriefUserIDFromUsername(simbriefUsername as string));
            setOfp(newOfp);

            let convert = 1;
            if (newOfp.params.units === "kgs" && !metric) {
                convert = LB_PER_KG;
            } else if (newOfp.params.units === "lbs" && metric) {
                convert = 1 / LB_PER_KG;
            }

            setUseExplicitZfw(false);
            setPlannedPax(parseInt(newOfp.weights.pax_count, 10));
            setPlannedCargo(Math.round(parseInt(newOfp.weights.cargo, 10) * convert));
            setPlannedZfw(Math.round(parseInt(newOfp.weights.est_zfw, 10) * convert));
            setPlannedFuel(Math.round(parseInt(newOfp.fuel.plan_ramp, 10) * convert));
            setStatusMessage("SimBrief OFP staged — press Refuel & Load");
        } catch (_) {
            setModal(<InfoModal title="Error" description="Failed to fetch SimBrief OFP" />);
        }
    };

    const load = () => {
        if (useExplicitZfw && plannedZfw !== undefined) {
            setZfw(toLbs(plannedZfw));
        } else {
            if (plannedPax !== undefined) {
                setPax(plannedPax);
            }
            if (plannedCargo !== undefined) {
                setCargo(toLbs(plannedCargo));
            }
        }

        if (plannedFuel !== undefined) {
            setFuel(toLbs(plannedFuel));
        }
        setStatusMessage("Loading aircraft fuel & payload...");
        setTimeout(() => setStatusMessage(""), 3500);
    };

    const weightStep = metric ? 1000 : 2000;
    const fuelStep = metric ? 5000 : 10000;
    const displayZfw = plannedZfw ?? toDisplayWeight(zfw);
    const displayFuel = plannedFuel ?? toDisplayWeight(fuel);

    return (
        <Container>
            <ChartWidgetContainer>
                <ChartWidget
                    width={525}
                    height={511}
                    envelope={envelope}
                    limits={chartLimits}
                    cg={cg}
                    gw={toDisplayWeight(gw)}
                    mldwCg={cg}
                    mldw={toDisplayWeight(gw)}
                    zfwCg={cg}
                    zfw={toDisplayWeight(zfw)}
                />
            </ChartWidgetContainer>

            <ValueSection>
                <WeightInputContainer>
                    <ItemGroupContainer>
                        <Label>Actual</Label>
                        <ItemGroup style={itemGroupStyle} spacing={0}>
                            <InfoColumn label="Pax" value={`${Math.round(pax)}/${MAX_PAX}`} />
                            <InfoColumn label="Cargo" value={`${toDisplayWeight(cargo)} ${unitString}`} />
                            <InfoColumn label="ZFW" value={`${toDisplayWeight(zfw)} ${unitString}`} />
                            <InfoColumn label="CG" value={`${cg.toFixed(2)}%`} />
                        </ItemGroup>
                    </ItemGroupContainer>
                    <ItemGroupContainer>
                        <Label>Planned</Label>
                        <ItemGroup style={itemGroupStyle} spacing={0}>
                            <InputColumn
                                label="Pax"
                                placeholder={`0/${MAX_PAX}`}
                                value={plannedPax}
                                setter={updatePax}
                                filterFn={paxInputFilter}
                                parseFn={(val) => {
                                    const num = parseNumericInput(val.includes("/") ? val.split("/")[0] : val);
                                    return num === undefined ? undefined : Math.min(num, MAX_PAX);
                                }}
                                step={10}
                                currentFallback={Math.round(pax)}
                            />
                            <InputColumn
                                label="Cargo"
                                placeholder={`0 ${unitString}`}
                                value={plannedCargo}
                                setter={updateCargo}
                                filterFn={weightInputFilter}
                                parseFn={parseNumericInput}
                                step={weightStep}
                                currentFallback={toDisplayWeight(cargo)}
                            />
                            <InputColumn
                                label="ZFW"
                                placeholder={`${displayZfw} ${unitString}`}
                                value={plannedZfw}
                                setter={updateZfw}
                                filterFn={weightInputFilter}
                                parseFn={parseNumericInput}
                                step={weightStep}
                                currentFallback={toDisplayWeight(zfw)}
                            />
                            <InfoColumn label="CG" value={`${cg.toFixed(2)}%`} />
                        </ItemGroup>
                    </ItemGroupContainer>
                </WeightInputContainer>
                <WeightInputContainer>
                    <ItemGroupContainer>
                        <ItemGroup style={itemGroupStyle} spacing={0}>
                            <InfoColumn label="Fuel" value={`${toDisplayWeight(fuel)} ${unitString}`} />
                        </ItemGroup>
                    </ItemGroupContainer>
                    <ItemGroupContainer>
                        <ItemGroup style={itemGroupStyle} spacing={0}>
                            <InputColumn
                                label="Fuel"
                                placeholder={`${displayFuel} ${unitString}`}
                                value={plannedFuel}
                                setter={updateFuel}
                                filterFn={weightInputFilter}
                                parseFn={parseNumericInput}
                                step={fuelStep}
                                currentFallback={toDisplayWeight(fuel)}
                            />
                        </ItemGroup>
                    </ItemGroupContainer>
                </WeightInputContainer>
                <PresetRow>
                    <PresetButton onClick={() => applyPreset(0, 0, 12000)}>Empty</PresetButton>
                    <PresetButton onClick={() => applyPreset(220, 14000, 75000)}>Short Haul</PresetButton>
                    <PresetButton onClick={() => applyPreset(320, 28000, 220000)}>Long Haul</PresetButton>
                    <PresetButton onClick={() => applyPreset(363, 45000, 395000)}>Heavy</PresetButton>
                </PresetRow>
                {statusMessage && <StatusText>{statusMessage}</StatusText>}
                <Buttons>
                    <SecondaryButton style={{ marginRight: "25px" }} onClick={handleUplink}>
                        <AiOutlineCloudDownload size={35} color={theme.select} style={{ padding: 0, margin: 0 }} />
                        <div>SimBrief</div>
                    </SecondaryButton>
                    <PrimaryButton onClick={load}>Refuel & Load</PrimaryButton>
                </Buttons>
            </ValueSection>
        </Container>
    );
};

const InfoColumn: FC<{ label: string; value: string }> = ({ label, value }) => (
    <ListItem>
        <WeightLabel>{label}</WeightLabel>
        <WeightLabel>{value}</WeightLabel>
    </ListItem>
);

type InputColumnProps = {
    label: string;
    placeholder: string;
    value: number | undefined;
    setter: (val: number | undefined) => void;
    filterFn: (val: string) => string;
    parseFn: (val: string) => number | undefined;
    step: number;
    currentFallback: number;
};

const InputColumn: FC<InputColumnProps> = ({ label, placeholder, value, setter, filterFn, parseFn, step, currentFallback }) => {
    const baseVal = value ?? currentFallback;
    return (
        <ListItem>
            <WeightLabel>{label}</WeightLabel>
            <InputControls>
                <StepButton onClick={() => setter(Math.max(0, baseVal - step))}>-</StepButton>
                <Input
                    placeholder={placeholder}
                    centerPlaceholder={false}
                    placeholderAlign="right"
                    style={{ borderBottom: "none", padding: "0 8px", width: "100%", textAlign: "right", fontSize: "24px" }}
                    applyFilters={filterFn}
                    onUpdateValue={(val) => {
                        const parsed = parseFn(val);
                        if (parsed !== undefined) {
                            setter(parsed);
                        }
                    }}
                    onFocusOut={(val) => setter(parseFn(val))}
                    manualValue={value !== undefined ? value.toString() : ""}
                />
                <StepButton onClick={() => setter(baseVal + step)}>+</StepButton>
            </InputControls>
        </ListItem>
    );
};

const InputControls = styled.div`
    display: flex;
    align-items: center;
    flex: 1;
    justify-content: flex-end;
    gap: 6px;
    padding-right: 8px;
`;

const StepButton = styled.button`
    min-width: 32px;
    height: 32px;
    border-radius: 6px;
    border: 1px solid ${(props) => props.theme.select};
    background: ${(props) => props.theme.primary};
    color: ${(props) => props.theme.text};
    font-size: 20px;
    font-weight: 600;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;

    &:active {
        background: ${(props) => props.theme.select};
        color: #ffffff;
    }
`;

const PresetRow = styled.div`
    display: flex;
    width: calc(100% - 60px);
    gap: 10px;
    margin: 0 30px 6px 30px;
`;

const PresetButton = styled.button`
    flex: 1;
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid ${(props) => props.theme.select};
    background: ${(props) => props.theme.primary};
    color: ${(props) => props.theme.text};
    font-size: 16px;
    font-weight: 500;
    cursor: pointer;

    &:active {
        background: ${(props) => props.theme.select};
        color: #ffffff;
    }
`;

const StatusText = styled.div`
    align-self: start;
    margin: 4px 30px 0 30px;
    font-size: 16px;
    font-weight: 500;
    color: ${(props) => props.theme.select};
`;

const Buttons = styled.div`
    display: flex;
    align-self: start;
    margin: 20px 30px;
`;

const ValueSection = styled.div`
    display: flex;
    flex: 1 0;
    flex-direction: column;
    justify-content: center;
    align-items: center;
`;

const ItemGroupContainer = styled.div`
    flex: 1 0;
    margin: 30px 30px;
`;

const WeightLabel = styled.div`
    padding: 0 15px;
`;

const Container = styled.div`
    width: 100%;
    height: 100%;
    display: flex;
    background: ${(props) => props.theme.bg};
`;

const WeightInputContainer = styled.div`
    display: flex;
    justify-content: center;
    align-items: center;
    font-size: 26px;
    width: 100%;
`;

const Label = styled.div`
    font-size: 22px;
    font-weight: 500;
    color: ${(props) => props.theme.select};
    margin: 10px 0;
`;

const ChartWidgetContainer = styled.div`
    flex: 1 0;
    display: flex;
    justify-content: center;
    align-items: center;
`;
