import React, { FC, useEffect, useState } from "react";
import styled, { useTheme } from "styled-components";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { FaTruckLoading, FaTruck, FaHeartbeat, FaExclamationTriangle, FaSave, FaClipboardList } from "react-icons/fa";
import { playUiSound } from "../../lib/sound";

export const Aircraft: FC = () => (
    <AircraftContainer>
        <StyledContent>
            <Outlet />
        </StyledContent>
        <TabSwitcher />
    </AircraftContainer>
);

const TabSwitcher: FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const theme = useTheme();
    const [tab, setTab] = useState<string>("ground-services");

    useEffect(() => {
        const segment = location.pathname.split("/")[2];
        if (segment) {
            setTab(segment);
        }
    }, [location.pathname]);

    const updateTab = (name: string) => {
        playUiSound("tab");
        setTab(name);
        navigate(`/aircraft/${name}`);
    };

    return (
        <StyledTabSwitcher>
            <div className="container">
                <Tab selected={tab === "ground-services"} onClick={() => updateTab("ground-services")}>
                    <FaTruck fill={tab === "ground-services" ? theme.select : theme.border} size={28} />
                    <div>Ground</div>
                </Tab>
                <Tab selected={tab === "payload"} onClick={() => updateTab("payload")}>
                    <FaTruckLoading fill={tab === "payload" ? theme.select : theme.border} size={28} />
                    <div>Fuel & Payload</div>
                </Tab>
                <Tab selected={tab === "systems"} onClick={() => updateTab("systems")}>
                    <FaHeartbeat fill={tab === "systems" ? theme.select : theme.border} size={28} />
                    <div>Systems</div>
                </Tab>
                <Tab selected={tab === "failures"} onClick={() => updateTab("failures")}>
                    <FaExclamationTriangle fill={tab === "failures" ? theme.select : theme.border} size={28} />
                    <div>Failures</div>
                </Tab>
                <Tab selected={tab === "states"} onClick={() => updateTab("states")}>
                    <FaSave fill={tab === "states" ? theme.select : theme.border} size={28} />
                    <div>Panel States</div>
                </Tab>
                <Tab selected={tab === "checklists"} onClick={() => updateTab("checklists")}>
                    <FaClipboardList fill={tab === "checklists" ? theme.select : theme.border} size={28} />
                    <div>Checklists</div>
                </Tab>
            </div>
        </StyledTabSwitcher>
    );
};

const Tab = styled.div<{ selected: boolean }>`
    display: flex;
    align-items: center;
    cursor: pointer;
    color: ${(props) => (props.selected ? props.theme.select : props.theme.border)};
    white-space: nowrap;

    * {
        margin: 0 7px;
    }
`;

const StyledContent = styled.div`
    width: 100%;
    flex: 1;
    background: #ffffff;
`;

const StyledTabSwitcher = styled.div`
    width: 100%;
    height: 90px;
    background: ${(props) => props.theme.primary};
    border-top: 1px solid ${(props) => props.theme.border};
    font-size: 18px;
    font-weight: 500;
    display: flex;
    justify-content: center;

    .container {
        width: 80%;
        height: 100%;
        display: flex;
        justify-content: space-around;
        align-items: center;
    }
`;

const AircraftContainer = styled.div`
    height: 100vh;
    width: 100vw;
    display: flex;
    flex-direction: column;
`;
