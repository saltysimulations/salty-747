import React, { FC } from "react";
import styled, { css } from "styled-components";
import { playUiSound } from "../lib/sound";

const button = css`
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 15px 20px;
    border-radius: 30px;
    font-size: 26px;

    * {
        margin: 0 7.5px;
    }
`;

const StyledPrimaryButton = styled.div`
    ${button}
    background: ${(props) => props.theme.select};
    color: white;
`;

const StyledSecondaryButton = styled.div`
    ${button}
    background: ${(props) => props.theme.primary};
    color: ${(props) => props.theme.select};
`;

type ButtonProps = React.ComponentProps<typeof StyledPrimaryButton>;

export const PrimaryButton: FC<ButtonProps> = (props) => (
    <StyledPrimaryButton
        {...props}
        onMouseDown={(event: React.MouseEvent<HTMLDivElement>) => {
            playUiSound("button");
            props.onMouseDown?.(event);
        }}
    />
);

export const SecondaryButton: FC<ButtonProps> = (props) => (
    <StyledSecondaryButton
        {...props}
        onMouseDown={(event: React.MouseEvent<HTMLDivElement>) => {
            playUiSound("button");
            props.onMouseDown?.(event);
        }}
    />
);
