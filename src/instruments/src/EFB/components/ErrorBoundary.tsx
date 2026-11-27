import React, { Component, ErrorInfo, ReactNode } from "react";
import { acLogger } from "../lib/systems/logger";

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    errorMessage: string;
    stack: string;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        errorMessage: "",
        stack: "",
    };

    public static getDerivedStateFromError(error: Error): State {
        return {
            hasError: true,
            errorMessage: error?.message || String(error),
            stack: error?.stack || "",
        };
    }

    public componentDidCatch(error: Error, info: ErrorInfo): void {
        try {
            SimVar.SetSimVarValue("L:SALTY_EFB_BRIGHTNESS", "enum", 2);
        } catch {
            // ignore
        }
        acLogger.error("REACT", `${error.message} ${info.componentStack?.split("\n")[1]?.trim() || ""}`);
    }

    public render(): ReactNode {
        if (!this.state.hasError) {
            return this.props.children;
        }

        const recent = acLogger.getEntries().slice(-10).reverse();

        return (
            <div
                style={{
                    width: "100vw",
                    height: "100vh",
                    background: "#0f172a",
                    color: "#f8fafc",
                    padding: 36,
                    boxSizing: "border-box",
                    fontFamily: "sans-serif",
                    overflowY: "auto",
                }}
            >
                <div style={{ fontSize: 28, fontWeight: 700, color: "#f87171", marginBottom: 8 }}>
                    Salty 747-8i EFB Diagnostic Recovery
                </div>
                <div style={{ fontSize: 16, marginBottom: 16, color: "#cbd5e1" }}>
                    An instrument runtime error was caught instead of showing a black screen:
                </div>
                <pre
                    style={{
                        background: "#1e293b",
                        padding: 16,
                        borderRadius: 10,
                        color: "#fca5a5",
                        whiteSpace: "pre-wrap",
                        fontSize: 14,
                    }}
                >
                    {this.state.errorMessage}
                    {"\n"}
                    {this.state.stack}
                </pre>
                <button
                    onClick={() => this.setState({ hasError: false, errorMessage: "", stack: "" })}
                    style={{
                        marginTop: 14,
                        padding: "10px 20px",
                        borderRadius: 8,
                        border: "none",
                        background: "#3b82f6",
                        color: "#fff",
                        fontSize: 16,
                        fontWeight: 700,
                        cursor: "pointer",
                    }}
                >
                    Attempt EFB Recovery
                </button>
                <div style={{ marginTop: 22, fontSize: 16, fontWeight: 700, color: "#60a5fa" }}>
                    Recent A/C Diagnostic Log
                </div>
                <div style={{ marginTop: 8, fontSize: 13, fontFamily: "monospace" }}>
                    {recent.map((e) => (
                        <div key={e.id} style={{ padding: "3px 0", color: e.level === "ERROR" ? "#f87171" : "#cbd5e1" }}>
                            [{e.time}] [{e.level}] [{e.source}] {e.message}
                        </div>
                    ))}
                </div>
            </div>
        );
    }
}
