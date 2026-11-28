/**
 * Cockpit UI sound helper.
 *
 * MSFS HTML gauges can play entries from the aircraft's sound.xml through
 * Coherent.call("PLAY_INSTRUMENT_SOUND", <WwiseEvent>). The Salty sound.xml
 * defines the events used below, so no extra audio assets are required.
 *
 * The call is best-effort: if audio is disabled or the event is missing it
 * simply does nothing.
 */
export type UiSound =
    | "click"
    | "toggleOn"
    | "toggleOff"
    | "button"
    | "tab"
    | "complete"
    | "warning"
    | "door"
    | "fuel";

const SOUND_EVENTS: Record<UiSound, string> = {
    click: "lighting_knob_generic",
    toggleOn: "battery_switch_on",
    toggleOff: "battery_switch_off",
    button: "fuel_pump_push_button_on",
    tab: "lighting_knob_generic",
    complete: "fuel_pump_push_button_on",
    warning: "engine_starter_switch",
    door: "fuel_valve_switch_on",
    fuel: "fuel_valve_switch_on",
};

export function playUiSound(kind: UiSound): void {
    try {
        if (typeof Coherent !== "undefined" && typeof Coherent.call === "function") {
            Coherent.call("PLAY_INSTRUMENT_SOUND", SOUND_EVENTS[kind]);
        }
    } catch {
        // Audio is optional; never let a missing sound break an interaction.
    }
}
