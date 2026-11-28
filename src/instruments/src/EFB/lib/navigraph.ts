import { SaltyDataStore } from "@shared/persistence";

import { initializeApp, Scope, NavigraphApp } from "navigraph/app";
import { getAuth } from "navigraph/auth";
import { Chart, ChartCategory, getChartsAPI } from "navigraph/charts";
import { acLogger } from "./systems/logger";

const clientId = (typeof process !== "undefined" && process.env ? process.env.CLIENT_ID : undefined) || "";
const clientSecret = (typeof process !== "undefined" && process.env ? process.env.CLIENT_SECRET : undefined) || "";

const config: NavigraphApp = {
    clientId,
    clientSecret,
    scopes: [Scope.CHARTS, Scope.TILES],
};

let auth: ReturnType<typeof getAuth>;
let charts: ReturnType<typeof getChartsAPI>;

try {
    initializeApp(config);
    auth = getAuth({
        storage: {
            getItem: (key) => SaltyDataStore.get("NG" + key, ""),
            setItem: (key, value) => SaltyDataStore.set("NG" + key, value),
        },
        keys: {
            accessToken: "ACCESS_TOKEN",
            refreshToken: "REFRESH_TOKEN",
        },
    });
    charts = getChartsAPI();
    if (!clientId || !clientSecret) {
        acLogger.warn("NAVIGRAPH", "Local build has no Navigraph CLIENT_ID/CLIENT_SECRET; Charts login disabled");
    }
} catch (err) {
    acLogger.warn("NAVIGRAPH", `Navigraph init skipped: ${err instanceof Error ? err.message : String(err)}`);
    auth = {
        onAuthStateChanged: (cb: (u: null) => void) => {
            cb(null);
            return () => {};
        },
        signInWithDeviceFlow: () => Promise.reject(new Error("Navigraph credentials not configured")),
        signOut: () => Promise.resolve(),
        getUser: () => Promise.resolve(null),
    } as unknown as ReturnType<typeof getAuth>;
    charts = {
        getChartsIndex: async () => null,
        getChartImage: async () => null,
        getAirportInfo: async () => null,
    } as unknown as ReturnType<typeof getChartsAPI>;
}

export { auth, charts };

export const getChartsByCategory = (chartIndex: Chart[], category: ChartCategory): Chart[] => {
    return chartIndex.filter((chart) => chart.category === category);
};
