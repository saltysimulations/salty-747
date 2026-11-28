import { SaltyDataStore } from "@shared/persistence";

export type LogLevel = "INFO" | "WARN" | "ERROR";

export interface AcLogEntry {
    id: number;
    time: string;
    level: LogLevel;
    source: string;
    message: string;
}

const LOG_STORAGE_KEY = "AC_DIAG_LOG_V1";
const MAX_ENTRIES = 120;

class AcDiagnosticLogger {
    private entries: AcLogEntry[] = [];
    private nextId = 1;
    private listeners = new Set<() => void>();
    private bootStage = "INIT";
    private lastTickIso: string | null = null;
    private tickCount = 0;

    constructor() {
        const raw = SaltyDataStore.get(LOG_STORAGE_KEY, "");
        if (raw) {
            try {
                const parsed = JSON.parse(raw) as AcLogEntry[];
                if (Array.isArray(parsed)) {
                    this.entries = parsed.slice(-MAX_ENTRIES);
                    this.nextId = (this.entries[this.entries.length - 1]?.id ?? 0) + 1;
                }
            } catch {
                // Ignore corrupted history
            }
        }
        this.installGlobalHandlers();
        this.info("EFB", "A/C diagnostic logger initialized");
    }

    private installGlobalHandlers(): void {
        if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
        window.addEventListener("error", (ev) => {
            this.error("WINDOW", `${ev.message} (${ev.filename}:${ev.lineno})`);
        });
        window.addEventListener("unhandledrejection", (ev) => {
            const reason = ev.reason instanceof Error ? ev.reason.message : String(ev.reason);
            this.error("PROMISE", reason);
        });
    }

    private add(level: LogLevel, source: string, message: string): void {
        const entry: AcLogEntry = {
            id: this.nextId++,
            time: new Date().toISOString().substring(11, 19),
            level,
            source,
            message,
        };
        this.entries = [...this.entries.slice(-(MAX_ENTRIES - 1)), entry];
        if (level !== "INFO") {
            SaltyDataStore.set(LOG_STORAGE_KEY, JSON.stringify(this.entries.slice(-40)));
        }
        this.listeners.forEach((cb) => cb());
    }

    public info(source: string, message: string): void {
        this.add("INFO", source, message);
    }

    public warn(source: string, message: string): void {
        this.add("WARN", source, message);
    }

    public error(source: string, message: string): void {
        this.add("ERROR", source, message);
    }

    public setBootStage(stage: string): void {
        this.bootStage = stage;
        this.listeners.forEach((cb) => cb());
    }

    public recordTick(): void {
        this.tickCount += 1;
        this.lastTickIso = new Date().toISOString().substring(11, 19);
        if (this.tickCount === 1) {
            this.bootStage = "RUNNING";
            this.info("SYS", "Systems 2Hz simulation loop active");
        }
    }

    public getEntries(): AcLogEntry[] {
        return this.entries;
    }

    public getStatus() {
        let errors = 0;
        let warnings = 0;
        for (const e of this.entries) {
            if (e.level === "ERROR") errors += 1;
            else if (e.level === "WARN") warnings += 1;
        }
        return {
            bootStage: this.bootStage,
            lastTickIso: this.lastTickIso,
            tickCount: this.tickCount,
            errors,
            warnings,
        };
    }

    public clear(): void {
        this.entries = [];
        SaltyDataStore.set(LOG_STORAGE_KEY, "[]");
        this.info("EFB", "Diagnostic log cleared");
    }

    public subscribe(cb: () => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }
}

export const acLogger = new AcDiagnosticLogger();
