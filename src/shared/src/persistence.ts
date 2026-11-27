declare function GetStoredData(property: string, defaultValue?: string);
declare function SetStoredData(property: string, newValue: string);

type SubscribeCallback = (key: string, value: string) => void;
type SubscribeCancellation = () => void;

/**
 * Allows interacting with the persistent storage
 */
export class SaltyDataStore {
    private static mListener: ViewListener.ViewListener;

    private static get listener() {
        if (this.mListener === undefined) {
            this.mListener = RegisterViewListener("JS_LISTENER_SIMVARS", null, true);
        }
        return this.mListener;
    }

    /**
     * Reads a value from persistent storage
     * @param key The property key
     * @param defaultVal The default value if the property is not set
     */
    static get(key: string, defaultVal: string): string;
    static get(key: string, defaultVal?: string): string | undefined;
    static get(key: string, defaultVal?: string): any {
        try {
            if (typeof GetStoredData !== "function") {
                return defaultVal;
            }
            const val = GetStoredData(`74S_${key}`);
            if (val === null || val === undefined || typeof val !== "string" || val.length === 0) {
                return defaultVal;
            }
            return val;
        } catch {
            return defaultVal;
        }
    }

    /**
     * Sets a value in persistent storage
     *
     * @param key The property key
     * @param val The value to assign to the property
     */
    static set(key: string, val: string): void {
        try {
            if (typeof SetStoredData === "function") {
                SetStoredData(`74S_${key}`, val);
            }
            if (typeof Coherent !== "undefined" && this.listener) {
                this.listener.triggerToAllSubscribers("74S_SALTYDATASTORE_UPDATE", key, val);
            }
        } catch {
            // Storage may not be ready during early gauge init
        }
    }

    static subscribe(key: string, callback: SubscribeCallback): SubscribeCancellation {
        return Coherent.on("74S_SALTYDATASTORE_UPDATE", (updatedKey: string, value: string) => {
            if (key === "*" || key === updatedKey) {
                callback(updatedKey, value);
            }
        }).clear;
    }

    static getAndSubscribe(key: string, callback: SubscribeCallback, defaultVal?: string): SubscribeCancellation {
        callback(key, SaltyDataStore.get(key, defaultVal));
        return SaltyDataStore.subscribe(key, callback);
    }
}
