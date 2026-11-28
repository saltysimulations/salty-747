# Salty 747-8i — PMDG-Style Realism Upgrade Notes

This document records the work done to move the Salty 747-8i closer to PMDG-level
system depth, and lists the remaining gaps with a concrete roadmap.

It is written for whoever maintains the aircraft next: every new SimVar, L:var,
event and file is listed, together with the reasoning and the limitations that
MSFS imposes.

---

## 1. Executive summary

The upgrade focused on the highest-impact gap: **the custom systems model was
mostly display-only**. It computed hydraulic pressures, bleed pressures, fuel
state and failures for the EFB/EICAS, but did not consistently drive the
simulator. The result was an aircraft that looked system-rich in the EFB but
did not behave like one.

Implemented in this pass:

| Area | What changed |
|---|---|
| **Display/CDU fix** | Added the missing `Promise.prototype.finally` polyfill. Without it the CDU constructor threw, the FMS flight plan was never created, and every WT display stayed black (the original "black screens" bug). |
| **Hydraulics** | Real demand-pump management through `HYDRAULIC_SWITCH_TOGGLE` (OFF/AUTO/ON, engine N2, leak/low-quantity protection), plus published pressure/quantity/temperature/pump state. |
| **Fuel** | Centre crossfeed valves (2/3) now drive the real `FUELSYSTEM VALVE` events instead of only an L:var; crossfeed, imbalance and jettison state are published. |
| **Pneumatics** | APU, engine and ASU bleed contributions are calculated and published separately for EICAS/synoptics. |
| **Electrical** | Battery charging and IDG-online state are published; IDG failures/disconnects are reflected. |
| **Engines** | N1/N2/EGT are sampled and published with an over-limit flag for EICAS/checklists. |
| **Failures** | Added APU failure, hydraulic demand-pump failures, bleed leaks and fuel leaks, with real side effects where MSFS exposes them. |
| **Checklists/QRH** | New EFB **Checklists** app with normal flows, automatic SimVar checks, and QRH procedures driven by active failures. |
| **Interaction sounds** | EFB tabs, toggles, buttons and checklist items now play the aircraft's existing Wwise events through `PLAY_INSTRUMENT_SOUND`. |
| **Weather radar** | WX / WX+T / TFR / MAP / GCS / AUTO / L-R / TEST panel coupling, TILT and GAIN, range-dependent colours, active-mode lamps, and a live ND mode/tilt/gain readout. |
| **Cockpit panels** | 4 HYD brake gauge fixed, alternate-gear/flaps guards, autobrake, GND PROX overrides with guard covers, and click sounds on the affected buttons. |
| **Documentation** | This file. |

What is **not** done (and cannot honestly be called PMDG parity yet) is listed in
section 8 with an effort/impact roadmap: full FADEC/flight-model tuning, full FMS
depth, complete EICAS/CAS, full QRH/MEL catalog, full sound pack and visual model.

---

## 2. The critical display fix (context)

### Symptom

All six DUs and the CDUs were pitch black while the MCP, overhead panel, EFB and
engine indications were alive. The EFB showed the aircraft powered, all buses at
~30.6 V and all display circuits ON.

### Root cause

MSFS 2020 uses the **Coherent GT** HTML engine, which does not implement
`Promise.prototype.finally` (ES2018). The Salty CDU bundle
(`html_ui/.../b74s/cdu/CDU.js`) calls it in `BoeingWeightAndBalanceManager`:

```js
this.fetchCurrentWeightsFromSim().finally(() => { ... });
```

That throws while the CDU instrument is being constructed. The CDU is the
instrument that creates the FMS flight plan. The PFD/MFD/EICAS `doInit()`
methods wait for `flightPlanner.hasFlightPlan(...)` before rendering, so they
waited forever with empty containers. The MCP and EFB do not need the flight
plan, which is why they stayed lit.

### Fix

1. `Promise.prototype.finally` polyfill prepended to `b74s/cdu/CDU.js`
   (guaranteed to execute before any CDU code).
2. `b74s/polyfills.js` imported before the CDU and MFD bundles in
   `WTB748_CDU.html` / `WTB748_MFD.html` (survives a future bundle rebuild).
3. The same polyfill added to the EFB bundle (`src/instruments/src/EFB/polyfills.ts`,
   imported first in `index.tsx`) because the Navigraph SDK also uses `.finally`.
4. `layout.json` regenerated with `npm run build:layout`.

This fix must be preserved: if the CDU bundle is ever rebuilt from upstream,
keep either the inline polyfill or the HTML import.

---

## 3. Systems coupling layer

**File:** `src/instruments/src/EFB/lib/systems/coupling.ts`

**Called from:** the 2 Hz systems tick in
`src/instruments/src/EFB/lib/systems/SystemsContext.tsx`.

The coupling layer runs every 0.5 s and has a per-system cooldown to avoid
oscillating the sim's switches.

### 3.1 Hydraulic demand pumps

The 747 has four hydraulic systems, each with an engine-driven pump (EDP) and an
electric demand pump. The cockpit knob writes
`L:XMLVAR_HYDRAULICS_DEMAND_<n>` (0 = OFF, 1 = AUTO, 2 = ON), but previously it
only moved the animation. The coupling now drives the **real**
`HYDRAULIC SWITCH:<n>` state with `K:HYDRAULIC_SWITCH_TOGGLE`:

| Demand mode | Pump behaviour |
|---|---|
| OFF (0) | Pump commanded off. |
| AUTO (1) | Pump runs when the EDP is unavailable (`ENG N2 RPM < 45%`) or system pressure is low. Hysteresis: on below 2600 psi if currently off, off above 2200 psi if currently on. |
| ON (2) | Pump always on. |
| Leak + reservoir < 15% | Pump forced off (protection). |
| `HYD_PUMP_FAIL_<n>` active | Pump forced off. |

Published L:vars (for EICAS/synoptics/EFB):

```
L:SALTY_HYD_PUMP_ON:1..4     Bool
L:SALTY_HYD_MODE:1..4        Number (0/1/2)
L:SALTY_HYD_PRESS:1..4       psi
L:SALTY_HYD_QTY:1..4         percent
L:SALTY_HYD_TEMP:1..4        celsius
L:SALTY_HYD_LEAK:1..4        Bool
L:SALTY_HYD_PUMP_FAIL:1..4   Bool
```

> Limitation: MSFS does not allow writing individual hydraulic line pressures.
> The sim pressure is produced by the real EDP/electric pump model; the coupling
> influences it by switching pumps and by the failure side effects. A leaking
> system therefore loses pressure through the sim when its pump is shed.

### 3.2 Fuel crossfeed

Valves 1 and 4 use the Asobo `ASOBO_FUEL_Push_Valve_Template` and already drive
the sim. Valves 2 and 3 use the Salty `WT_B74_Airliner_Fuel_XFeed_Switch_Template`,
which only wrote `L:WT_748_FUEL_XFEED:<n>`. The coupling now drives the real
`K:FUELSYSTEM_VALVE_OPEN/CLOSE` for valves 2 and 3 from those switches, and
mirrors the real valve state back into the L:var for valves 1 and 4.

Published L:vars:

```
L:SALTY_FUEL_XFEED_1..4      Bool
L:SALTY_FUEL_IMBALANCE_LBS   pounds (left minus right main/aux/tip)
L:SALTY_FUEL_JETTISON       Bool
```

> Limitation: MSFS has no writable "dump fuel" quantity. Jettison is published
> for the synoptic/checklists but cannot remove fuel without a custom fuel model.

### 3.3 Pneumatics / bleed

The coupling calculates the bleed contribution from each source and publishes
them separately:

```
L:SALTY_APU_BLEED_PSI   psi   (APU RPM > 85% and APU bleed switch on)
L:SALTY_ENG_BLEED_PSI   psi   (engine N2 > 50% and engine bleed on)
L:SALTY_ASU_BLEED_PSI   psi   (air start unit connected on the ground)
L:SALTY_BLEED_DUCT_PSI  psi   (max of the above; also used by the EFB)
L:SALTY_BLEED_LEAK:1..4 Bool
```

> Important limitation: the ASU is a **ground cart**, not a native MSFS source.
> It shows duct pressure and is useful for the EFB/synoptic, but the native
> starter N2 model in `engines.cfg` needs APU or engine bleed. For a reliable
> engine start, start the APU first (the Ready for Takeoff preset now does this
> and waits for APU RPM/bleed before engaging the starters).

### 3.4 Electrical

The coupling publishes:

```
L:SALTY_BAT_CHARGING      Bool   (ELECTRICAL BATTERY LOAD < 0)
L:SALTY_IDG_ONLINE:1..4   Bool   (generator switch on, not failed, not disconnected)
```

It reads the real `ELECTRICAL BATTERY LOAD` and `GENERAL ENG GENERATOR SWITCH`
values, so the indication follows the sim. IDG failure/disconnect side effects
already command the real alternator off in `failures.ts`.

### 3.5 Engines

For EICAS/checklists:

```
L:SALTY_ENG_N1_1..4        percent
L:SALTY_ENG_N2_1..4        percent
L:SALTY_ENG_EGT_1..4       celsius
L:SALTY_ENG_OVERLIMIT:1..4 Bool (N1 > 105%, N2 > 105%, or EGT > 950 C)
```

> The over-limit flag is advisory. It is not a FADEC override; see the roadmap.

---

## 4. Checklists & QRH app

**Files:**
- `src/instruments/src/EFB/apps/Aircraft/Checklists.tsx`
- route added in `src/instruments/src/EFB/index.tsx`
- tab added in `src/instruments/src/EFB/apps/Aircraft/index.tsx`

Features:

- **Normal checklists** grouped by phase:
  Preliminary, Before Start, Engine Start, Before Taxi, Before Takeoff,
  After Takeoff, Descent, Approach, Landing.
- Each item can have an **automatic SimVar check**. The UI shows
  `SATISFIED`, `AUTO` (check exists but not met) or `MANUAL` (pilot action).
- **Check Auto Items** marks every satisfied automatic item done.
- **Complete All** marks the whole card done (for flows the sim cannot verify).
- **Reset** clears the card.
- **Abnormal / QRH** mode lists a procedure for every active failure from the
  Failures page. The procedures are keyed by failure id in
  `ABNORMAL_PROCEDURES` and cover the engine, electrical, hydraulic, pneumatic,
  fuel, APU, brake and yaw-damper failures.
- Every interaction plays a sound (see section 5).

The check functions read real SimVars (`ENG COMBUSTION`, `APU PCT RPM`,
`FUELSYSTEM VALVE SWITCH`, `GEAR TOTAL PCT EXTENDED`, etc.), so a checklist is a
live verification of the aircraft, not just a static list.

---

## 5. Interaction sounds

**File:** `src/instruments/src/EFB/lib/sound.ts`

The EFB calls:

```ts
Coherent.call("PLAY_INSTRUMENT_SOUND", <WwiseEvent>);
```

with existing events from `SimObjects/Airplanes/Salty_B747_8i/sound/sound.xml`.
No new audio bank is required.

| UI action | Wwise event |
|---|---|
| Tab switch | `lighting_knob_generic` |
| List item / toggle press | `lighting_knob_generic` |
| Toggle on | `battery_switch_on` |
| Toggle off | `battery_switch_off` |
| Button press | `fuel_pump_push_button_on` |
| Checklist complete | `fuel_pump_push_button_on` |
| Warning / unusual action | `engine_starter_switch` |

Wired into:
- `components/ListItem.tsx` (all list rows and toggles),
- `components/Buttons.tsx` (Primary/Secondary buttons),
- `apps/Aircraft/index.tsx` (tab switches),
- `apps/Aircraft/Checklists.tsx` (item, auto-check, complete, reset).

3D cockpit switches already carry Wwise events in the model templates
(`WWISE_EVENT_1/2`, e.g. battery, fuel valves, APU, starters, hydraulic knobs),
so the physical cockpit remains voiced independently of the EFB.

> If a sound id is unavailable on a given install the helper silently does
> nothing; it never blocks an interaction.

---

## 6. Failure expansion

**Files:** `types.ts`, `failures.ts`

Added failure ids:

```
APU_FAIL
HYD_PUMP_FAIL_1..4
BLEED_LEAK_1..4
FUEL_LEAK_1..4
```

Side effects in `applyFailureSideEffects`:

| Failure | Real effect |
|---|---|
| `APU_FAIL` | APU knob to OFF, `K:APU_OFF_SWITCH`, APU bleed OFF. |
| `HYD_PUMP_FAIL_n` | `L:SALTY_HYD_PUMP_FAIL:n` set; coupling forces the demand pump off. |
| `BLEED_LEAK_n` | `L:SALTY_BLEED_LEAK:n` set; `L:WT_748_BLEED_ON:n` driven closed; duct pressure loses that source. |
| `FUEL_LEAK_n` | `L:SALTY_FUEL_LEAK:n` set; QRH instructs fuel control CUTOFF (MSFS has no writable leak quantity). |

Existing failures were already partly coupled: engine fire/flameout close the
fuel valve and disable the generator, IDG failure disconnects the alternator,
pack failure closes the pack, hydraulic leaks reduce quantity and now shed the
pump, brake overheat drives the brake temperature model.

---

## 7. Architecture / data flow

```
SystemsContext tick (2 Hz)
  ├─ reads sim: hydraulic pressure, APU RPM, N2, cabin pressure, battery load...
  ├─ computes custom state: IRU align/drift, brake temperature, leak quantities...
  ├─ calls updateCoupling(...)
  │     ├─ writes sim: HYDRAULIC_SWITCH_TOGGLE, FUELSYSTEM_VALVE_OPEN/CLOSE
  │     └─ writes L:vars: SALTY_HYD_*, SALTY_*_BLEED_PSI, SALTY_FUEL_*, ...
  └─ publishes SystemsSnapshot to React (EFB)
        ├─ Systems page
        ├─ Failures page
        ├─ Panel States page
        └─ Checklists page
```

Rules used throughout:

- **Sim-owned values are read, not faked.** Engine N1/N2/EGT, hydraulic
  pressure, fuel quantities and bus voltages come from the sim.
- **Custom state is published with `SALTY_` L:vars** so EICAS/synoptics/EFB can
  consume it without duplicating physics.
- **Real events are used where available** (`HYDRAULIC_SWITCH_TOGGLE`,
  `FUELSYSTEM_VALVE_*`, `MASTER_BATTERY_*`, `APU_BLEED_AIR_SOURCE_SET`, etc.).
- **No silent failures:** the tick catches errors and logs them through
  `acLogger` (`SYS_TICK`).

---

## 8. Remaining gap vs PMDG (roadmap)

PMDG-level depth is a multi-year effort. The following are the concrete next
steps, ordered by impact.

### Phase 2 — Flight model & engines (weeks–months)

- **FADEC/EEC**: authoritative N1/N2/EGT/ITT limits, TO/TO1/TO2 ratings,
  assumed-temperature derate, fuel-flow schedule, oil pressure/temp, vibration.
  (`engines.cfg` already has GEnx tables; the control laws need to own them.)
- **Start model**: per-engine start valve, starter duty cycle, hot start,
  hung start, EGT peak, N2 light-off, auto-relight.
- **Flight model**: CL/CD vs Mach, ground effect, spoiler/flap lift and drag,
  trim, inertia, turbulence; tune against FCOM/QRH data.
- **AFDS**: verify every 747 mode (LNAV/VNAV, FLCH, V/S, ALT, APP, LOC/GS,
  TO/GA, go-around, flare/rollout, autoland) and A/T protections.

### Phase 3 — FMS / avionics (months)

- RNP/ANP and required navigation performance, RNAV approaches, full ARINC leg
  types, holds, offsets, ETP, step climbs, winds.
- Datalink/CPDLC/ACARS, route/performance/winds uplink, ATIS, FIX,
  pilot-defined routes.
- Full EICAS/CAS message set and synoptics (ELEC, HYD, FUEL, ECS, STAT, DOOR,
  GEAR, FCTL); aural alert coverage.

### Phase 4 — Failures & QRH (weeks–months)

- Expand from ~37 failures to a full catalog with correct EICAS, cascading
  effects, reset/restore, MEL and MTBF.
- Add QRH performance data and memory items; tie failures to the real sim
  where possible (fuel leak quantity, control jams, generator drive faults).
- Persist active failures in the panel state.

### Phase 5 — Ground, EFB, sound, visuals (continuous)

- **Ground services**: real pneumatic cart/ASU effect, cargo loading, deicing,
  jetway/doors, pushback.
- **Performance**: actual FCOM/QRH tables (current calculator is formula-based),
  obstacle/clearway/stopway, brake cooling, tire speed.
- **Sound**: complete Wwise soundscape (systems, cockpit, wind, ground roll,
  warnings) rather than reused event ids.
- **Visuals**: interior/exterior detail, cabin, wing flex, lighting.
- **Multi-crew/FO flows**: PMDG itself relies on FS2Crew for this; optional.

### Known MSFS limitations to document for users

- No writable hydraulic line pressure; only pump/source control.
- No writable fuel tank quantity; jettison/leak are indicated, not drained.
- No native air-start cart; the ASU is cosmetic, the APU is the reliable
  pneumatic source.
- Coherent GT lacks `Promise.prototype.finally`; keep the polyfill.
- The legacy electrical system (v1.00) is used; modern `systems.cfg` v2 lines
  are not available.

---

## 9. Testing checklist

1. `npm run build:instruments` (EFB) and `npm run build:layout`.
2. Load a flight (the package is normally a junction to the repo, so a flight
   reload is enough; a full sim restart is the safest after bundle changes).
3. **Displays**: PFD/MFD/EICAS/CDU must render (the `finally` polyfill test).
4. **Electrical**: battery ON, standby AUTO, external/APU power; all buses
   ~28–30 V.
5. **Hydraulics**: set demand knobs OFF/AUTO/ON and watch
   `L:SALTY_HYD_MODE/PUMP_ON/PRESS`; inject `HYD_LEAK_1` and verify the pump is
   shed at low quantity.
6. **Fuel**: toggle crossfeed 2/3 and verify `FUELSYSTEM VALVE SWITCH:2/3`;
   check `L:SALTY_FUEL_IMBALANCE_LBS`.
7. **Pneumatics**: APU RPM > 90%, APU bleed ON → `L:SALTY_APU_BLEED_PSI` 38;
   engines > 50% N2 with bleed → `L:SALTY_ENG_BLEED_PSI` 36.
8. **Engines**: idle N1/N2/EGT published; over-limit flag stays 0 in normal ops.
9. **Failures**: inject `APU_FAIL`, `BLEED_LEAK_2`, `HYD_PUMP_FAIL_3`,
   `FUEL_LEAK_4`; check side effects and QRH entries.
10. **Checklists**: complete a normal flow with **Check Auto Items**; verify
    automatic items turn green; inject a failure and open **Abnormal / QRH**.
11. **Sounds**: click tabs, toggles, buttons and checklist rows; each should
    produce a cockpit click/tick.

Useful debuggers used during development:

- SimConnect (read live SimVars and L:vars).
- Coherent inspector: `http://127.0.0.1:19999/pagelist.json`, then a WebSocket
  to `ws://127.0.0.1:19999/<pageId>` with
  `{"id":1,"method":"Runtime.evaluate","params":{"expression":"...","returnByValue":true}}`.

---

## 10. File index

| File | Purpose |
|---|---|
| `src/instruments/src/EFB/lib/systems/coupling.ts` | Systems ↔ sim coupling (pumps, fuel, bleed, electrical, engines). |
| `src/instruments/src/EFB/lib/systems/SystemsContext.tsx` | 2 Hz tick; calls the coupling and publishes the snapshot. |
| `src/instruments/src/EFB/lib/systems/types.ts` | `CouplingSnapshot`, expanded `FailureId`. |
| `src/instruments/src/EFB/lib/systems/failures.ts` | Failure catalog + real side effects. |
| `src/instruments/src/EFB/apps/Aircraft/Checklists.tsx` | Normal/abnormal checklist & QRH UI. |
| `src/instruments/src/EFB/apps/Aircraft/index.tsx` | Aircraft tab bar (adds Checklists). |
| `src/instruments/src/EFB/index.tsx` | Route for `/aircraft/checklists`. |
| `src/instruments/src/EFB/lib/sound.ts` | UI sound helper. |
| `src/instruments/src/EFB/components/ListItem.tsx` | Click sound for list rows/toggles. |
| `src/instruments/src/EFB/components/Buttons.tsx` | Button click sound. |
| `src/instruments/src/EFB/polyfills.ts` | `Promise.prototype.finally` for the EFB bundle. |
| `salty-747/html_ui/.../b74s/polyfills.js` | Same polyfill for CDU/MFD bundles. |
| `salty-747/html_ui/.../b74s/cdu/CDU.js` | Inline polyfill (critical for displays). |
| `salty-747/html_ui/.../b74s/mfd/MFD.js` | Weather-radar panel coupling, range-dependent colour palette. |
| `salty-747/html_ui/.../b74s/cdu/WTB748_CDU.html` | Imports the polyfill/CDU bundle with a cache-busting query. |
| `salty-747/html_ui/.../b74s/mfd/WTB748_MFD.html` | Imports the polyfill/MFD bundle with a cache-busting query. |
| `scripts/patch-efb-template.js` | Patches the mach-generated EFB template with a unique script version. |
| `salty-747/SimObjects/.../model/747_8I_INTERIOR.xml` | Panel-state electrical/engine start fixes, brake gauge, weather-radar panel, alternate gear/flaps guards, GND PROX overrides and sounds. |
| `src/instruments/src/EFB/lib/systems/panelStates.ts` | Panel-state application, recovery, verification and diagnostics. |
| `src/instruments/src/EFB/apps/Aircraft/PanelStates.tsx` | Panel-state UI (the live power diagnostics component remains in the file for development but is not rendered in release). |
| `salty-747/layout.json` | Regenerated after bundle/file changes. |

---

## 11. Build & deploy

```powershell
cd D:\salty-747
npm run build:instruments   # EFB bundle (mach)
npm run build:layout        # layout.json sizes
```

The development install is a junction:

```
D:\msfs\Community\salty-747  ->  D:\salty-747\salty-747
```

so no copy step is required. XML/model changes need a flight reload; HTML/JS
changes are cached by the Coherent package VFS, so a **sim restart** is the only
reliable way to load a changed EFB/MFD/CDU bundle or a changed model/XML file.
`layout.json` must be regenerated after any file-size change.

---

## 12. Changelog (this pass)

- Added `Promise.prototype.finally` compatibility (CDU/MFD/EFB).
- Added the systems coupling layer and `CouplingSnapshot`.
- Added hydraulic demand-pump control and protection.
- Fixed crossfeed valves 2/3 to drive the real fuel valves.
- Added APU/engine/ASU bleed channel publishing.
- Added battery charging / IDG online publishing.
- Added engine N1/N2/EGT publishing and over-limit flag.
- Added APU failure, hydraulic pump failures, bleed leaks, fuel leaks.
- Added the Checklists & QRH EFB app with automatic checks.
- Added UI interaction sounds.
- Added the live power diagnostics box on Panel States (hidden again before release; the component remains for development).
- Fixed the 4 HYD brake-pressure gauge (both system-4 feeds plus accumulator, no battery gate).
- Coupled the weather-radar panel to the WT MFD: WX/WX+T/TFR/MAP/GCS/AUTO/L-R/TEST, TILT/GAIN, range-dependent colours, active-mode lamps.
- Added a live WXR mode/tilt/gain annunciation on the ND and a `window.__SALTY_WXR_STATE` diagnostic.
- Added guard-cover gating for alternate gear and GND PROX override buttons.
- Added a shared GPWS override inhibit (best effort on MSFS).
- Corrected checklist autobrake/V-speed/standby SimVars.
- Added the EFB template cache-buster to the build script.
- Fixed the WXR/brake/GPWS init block (`ONCE` → `UPDATE_ONCE`) so panel states no longer reset every second.
- Kept radar mode decals visible at 35% when unselected.
- Documented limitations and the PMDG-parity roadmap.

---

## 13. Weather radar, brake gauge and cockpit controls (latest pass)

### 13.1 Weather radar control panel

The 747 weather-radar panel (`WX_Radar` component in `747_8I_INTERIOR.xml`) was
already modelled but its controls only wrote L:vars. The Bing weather layer in
the WT MFD now consumes them.

Runtime coupling lives in `MFD.js`:
`B748NdFormatController.updateSaltyWeatherRadar()` runs at 4 Hz and is created
only for the two ND maps (MFD 1 = captain/left, MFD 2 = first officer/right).
MFD 3/4 are EICAS displays and do not create this ND controller.

| Cockpit control | L:var / event | Effect |
|---|---|---|
| WX / WX+T / TFR buttons | `L:SALTY_WXR_MODE_L/R` = 1/2/5 + `L:SALTY_WXR_REQ_L/R` | Selects the radar mode, forces the weather layer on, and lights only the selected button. |
| MAP button | `L:SALTY_WXR_MODE_L/R` = 3 + request counter | Radar returns hidden; the ND map remains. |
| TEST button | `L:SALTY_WXR_MODE_L/R` = 4 + both request counters | TEST mode, more sensitive palette, both TEST lamps on. |
| GCS button | `L:SALTY_WXR_GCS` | Ground-clutter suppression: raises the threshold so weak returns drop out; the radar stays on. |
| AUTO button | `L:SALTY_WXR_AUTO`, tilt = -2.5 | Auto tilt preset; turning either TILT knob clears AUTO. |
| L/R button | `L:SALTY_WXR_LR` + both request counters | Swaps the left/right radar source feeding each ND. |
| TILT knob | `L:SALTY_WXR_TILT_L/R` (-15…+15) | Shifts the precipitation thresholds (down tilt = more returns). |
| GAIN button | `L:SALTY_WXR_GAIN_L/R` (-8…+8, 0 = CAL) | Shifts the precipitation thresholds (higher gain = more returns). |

The panel is off at spawn (`MODE = 0`). Each mode button bumps a per-side
request counter. The MFD only changes its `terrWxState` when that counter
changes, so the separate EFIS **WXR** button can still toggle the weather layer
independently without being fought by the radar panel. Pressing the radar WX
button again re-asserts the layer even if the EFIS button turned it off.

`weatherRadarArc` is 180° for the 747 ND arc. True antenna tilt and gain are not
exposed by the Bing radar API; they are folded into the colour/rate table,
which is the closest MSFS permits.

**Range-dependent colour palette:** the palette is rebuilt from the MFD
`mapRange` setting (actual NM value from `MapUserSettings.mapRanges`):

| Range | Sensitivity scale | Result |
|---|---|---|
| ≤ 10 NM | 0.55 | Light/dark green detail visible for weak cells. |
| ≤ 20 NM | 0.75 | More detail than default. |
| ≤ 40 NM | 1.0 | Standard weather palette. |
| ≤ 80 NM | 1.3 | Only moderate/strong cells. |
| > 80 NM | 1.6 | Only significant cells. |

Gain, tilt, GCS and TEST multiply this scale. The colour stops remain the
standard Boeing palette: transparent → dark green → green → yellow → orange →
red → magenta.

For troubleshooting, each ND publishes the live values on its own window:

```
window.__SALTY_WXR_STATE = { side, mode, gain, tilt, gcs, range, factor, enabled }
```

> Limitation: MSFS Bing radar does not render a true vertical TFR sweep, a
> synthetic TEST pattern, or ground-clutter geometry. TFR/TEST/GCS change the
> page label, sensitivity and palette, not the radar physics. A custom radar
> renderer would be required for full fidelity.

### 13.2 4 HYD brake pressure gauge

The pedestal gauge (`Brakes_Indicator` / `Brake_Gauge_Needle`) previously used
only `HYDRAULIC PRESSURE:4` and gated the brake accumulator behind the battery
switch. On the 747 the hydraulic systems are exposed as indexes 5–8 (system 4 =
index 8), and system 4 also has an engine-pump feed on index 4, so the gauge
must take the maximum of both feeds.

Now:

```
ANIM_CODE = max(HYDRAULIC PRESSURE:4,
                HYDRAULIC PRESSURE:8,
                SALTY_BRAKE_ACCUM_PSI) / 40
            clamped 0…100
```

- 0–4000 psi maps to the 1–4 scale on the gauge.
- The normal brake accumulator (2850 psi at spawn, 3000 psi after pressing the
  accumulator button) is a real backup source.
- No battery dependency: the gauge is hydraulic/mechanical and reads with the
  aircraft unpowered.
- The **NORMAL BRAKE ACCUMULATOR** push button plays a click sound.

### 13.3 Alternate gear/flaps and autobrake panel

- **ALTN GEAR NOSE/BODY** and **ALTN GEAR WING** buttons now require the red
  guard to be open (`L:SALTY_COVER_ALTN_GEAR_NB` / `_WG`), then set the
  alternate-gear state and command the emergency gear handle + gear down.
- **ALTN FLAPS ARM** arms the system. The three-position ALTN FLAPS knob moves
  the flap direction up/neutral/down; repeated clicks at the down or up stop
  command `FLAPS_INCR` / `FLAPS_DECR`. The knob is gated by the arm button.
- **Lock override** toggles the emergency gear-handle lock override.
- **Autobrake** uses the native Asobo `ASOBO_HANDLING_Knob_Autobrakes_Template`
  (Boeing 8-position knob: RTO, OFF, DISARM, 1, 2, 3, 4, MAX AUTO). It drives
  `K:SET_AUTOBRAKE_CONTROL` and `L:XMLVAR_Autobrake_Level_Armed`.
- All push buttons in this panel have `pushbutton_in` / `pushbutton_out` sounds;
  the flap knob has the `knob` sound.

### 13.4 Ground-proximity (GND PROX) panel

The five guarded buttons are now wired:

| Button | L:var | Behaviour |
|---|---|---|
| G/S INHIBIT | `L:SALTY_GPWS_GS_INHIBIT` | Toggles the glideslope-inhibit state and lamp. |
| FLAP OVRD | `L:SALTY_GPWS_FLAP_OVRD` | Toggles flap-configuration-warning override. |
| GEAR OVRD | `L:SALTY_GPWS_GEAR_OVRD` | Toggles gear-configuration-warning override. |
| TERR OVRD | `L:SALTY_GPWS_TERR_OVRD` | Toggles terrain-alert override. |
| RWY OVRD | `L:SALTY_GPWS_RWY_OVRD` | Toggles runway/approach-callout override. |

Every button except G/S is guarded: its cover must be open before the button
will change state. The model has no separate G/S cover node or animation, so
G/S inhibit remains unguarded. All five buttons have click sounds and
active-state lamps.

MSFS has no per-mode GPWS inhibit event. The four override buttons therefore
feed one shared inhibit state (`L:SALTY_GPWS_NATIVE_INHIBIT`) and send
`K:GPWS_SWITCH_TOGGLE` only when that state changes. On sim builds that implement
the event this suppresses the aural GPWS while any override is active; on builds
that do not, the buttons remain state/lamp only (safe no-op). G/S inhibit is
state/lamp only. This is documented as an MSFS limitation, not a hidden bug.

### 13.5 Sounds and lamps

`WWISE_EVENT_1>pushbutton_in` / `WWISE_EVENT_2>pushbutton_out` were added to 25
push buttons on:

- weather radar panel (WX, WX+T, TFR, MAP, GCS, AUTO, L/R, TEST, GAIN L/R),
- alternate gear/flaps panel (nose/body, wing, lock override, flaps arm),
- ground-proximity panel (G/S inhibit, flap/gear/terr/rwy override),
- brake accumulator.

The radar TILT/GAIN rotary knobs keep their existing `knob` Wwise event, and the
autobrake knob keeps its Asobo `autobrakes` prefix.

Radar mode buttons no longer light all the time from the panel dimmer. Each one
lights only while its mode is selected, and GCS/AUTO/L/R/TEST light from their
own states. This makes the panel state readable at a glance.

The EFB UI has its own click layer (`src/instruments/src/EFB/lib/sound.ts`) and
uses `Coherent.call("PLAY_INSTRUMENT_SOUND", ...)` with events that exist in
`Salty_B747_8i/sound/sound.xml` (`lighting_knob_generic`, `battery_switch_on/off`,
`fuel_pump_push_button_on`, `fuel_valve_switch_on`, `engine_starter_switch`).

### 13.6 Checklist auto-check corrections

The Checklists/QRH EFB app (`src/instruments/src/EFB/apps/Aircraft/Checklists.tsx`)
was checked against the actual Salty simvars. Corrections:

- Autobrake checks now use `AUTO BRAKE SWITCH CB` (enum: RTO = 0, OFF = 1,
  DISARM = 2, 1 = 3 … MAX AUTO = 7). The previous `AUTOBRAKE LEVEL` is not an
  MSFS simvar.
- V-speed checks read the WT L:vars with `Number` units instead of `knots`.
- Standby-power check requires selector position AUTO (`1`).
- `L:B748_IRS_Knob_State:n`, `L:ELECTRICAL_APU_Bleed`, `L:WT_748_PACK_ON:n`,
  `FUELSYSTEM VALVE SWITCH:5–8`, `L:XMLVAR_HYDRAULICS_DEMAND_n`,
  `L:WT_SEAT_BELTS_MODE` were confirmed against the model/checklist library.

Any item that still stays `AUTO` in the air should be reported by the test
pilots with the phase and the expected state; the check is a one-line change.

### 13.7 Script cache busting

MSFS caches package scripts at flight load. To make sure a new bundle is used,
the tracked MFD/CDU HTML files import their bundles with a version query:

```
/Pages/VCockpit/Instruments/b74s/mfd/MFD.js?v=20261128d
/Pages/VCockpit/Instruments/b74s/cdu/CDU.js?v=20261128d
/Pages/VCockpit/Instruments/b74s/polyfills.js?v=20261128d
```

The EFB `template.html` is generated by mach (`simulatorPackage` type `react`),
so it is patched **after** every build by `scripts/patch-efb-template.js` with a
unique query (`?v=<timestamp>`). `build:instruments` runs it automatically:

```json
"build:instruments": "mach build -c src/instruments/mach.config.js && node scripts/patch-efb-template.js"
```

Bump the fixed MFD/CDU suffix when those bundles change. A **sim restart** is
required for XML/model changes, for Coherent to re-read the EFB template, and
for the prebuilt MFD/CDU bundles to be re-fetched. A flight reload alone does
not reliably invalidate the package script cache.

### 13.8 Pilot test procedure

1. Start MSFS completely (not just a flight reload) after installing the build.
2. Load the Salty 747-8i cold & dark or a turnaround state.
3. EFB → **Aircraft → Checklists**: confirm the new Checklists tab appears and
   the normal checklists list the correct phases.
4. Power the aircraft, then on the pedestal weather-radar panel:
   - **Important:** the glareshield **WXR** switch only enables the ND weather
     layer. It does not select a radar mode. Use the pedestal WX/WX+T/TFR
     buttons to turn the radar on.
   - press **WX** → ND shows weather returns, only WX lights;
   - press **WX+T** → same returns with WX+T label/light;
   - press **TFR** → TFR label/light (horizontal approximation);
   - press **TEST** → TEST label, both TEST lamps;
   - press **MAP** → radar/weather hidden, MAP light, ND map still visible;
   - rotate **TILT** up/down and press **GAIN** → return coverage changes;
   - press **GCS** → weak returns thin out, GCS lamp on;
   - press **AUTO** → tilt jumps to -2.5 and AUTO lights;
   - press **L/R** → the ND switches to the other radar source.
5. With hydraulic system 4 pressurised, confirm the **4 HYD BRAKE PRESS** gauge
   reads system pressure; with pumps off it should still read accumulator
   pressure (about 2850 psi) and not drop to zero with the battery off.
6. Open the alternate-gear and GND PROX guards. Confirm each button clicks,
   lights, and toggles its state. Confirm alternate gear/flaps commands move the
   gear/flaps. With a GPWS override active, verify whether aural alerts are
   suppressed on this sim build (see 13.4).
7. Trigger failures from EFB → Failures and confirm the Checklists/QRH page
   lists the matching abnormal procedure.
8. Report: aircraft build, sim version, phase, expected vs actual, and (if
   possible) the `window.__SALTY_WXR_STATE` value from the ND inspector.

### 13.9 Still dummy / next

- Pedestal **PWR / RESET / TEST / SLEW** buttons next to the centre CDU are
  tooltip-only nodes with no animation tracks in the model, so they remain
  decorative. They need model animation tracks and a defined system function.
- TFR and TEST are sensitivity/page approximations, not true radar physics.
- GCS is a threshold shift; MSFS Bing weather has no ground-clutter layer.
- The WXR radar uses the Bing weather layer; a custom radar renderer is needed
  for antenna tilt, gain, vertical profiles and a real test pattern.
- GPWS per-mode inhibits are not exposed by MSFS; the shared inhibit is the best
  available approximation.
- The checklist auto-check names were statically verified, but a full in-sim
  pass by the pilot test group is still recommended.
- **Maintenance:** the `MFD.js` weather-radar patch and the `CDU.js`
  `Promise.prototype.finally` polyfill live in the prebuilt WT bundles. Re-apply
  them (or keep the HTML polyfill import) if those bundles are ever regenerated
  from upstream.

### 13.10 Root cause found during the first cockpit test

The first test showed the ND reading `OFF / -2.50A / CAL` and the radar panel
appearing dead. The cause was the initialization block in
`747_8I_INTERIOR.xml`:

```xml
<ASOBO_GT_Update>
    <ONCE>True</ONCE>          <!-- wrong parameter: ignored -->
```

The MSFS template parameter is **`UPDATE_ONCE`**. With `<ONCE>` the update ran
every second and reset `SALTY_WXR_MODE`, `SALTY_WXR_REQ`, `SALTY_WXR_GAIN`,
`SALTY_WXR_TILT`, the brake accumulator and the GPWS override states right
after the panel set them. It also reset the alternate-flaps direction. The block
is now:

```xml
<UPDATE_ONCE>True</UPDATE_ONCE>
```

The radar mode decals were also made always-visible at 35% brightness, with the
selected mode at 100%, so the buttons keep their labels when unselected. If you
add another once-only initialization block, use `UPDATE_ONCE`, never `ONCE`.

After this fix a model/flight reload is required; changing the XML alone does
not update the already-loaded model behaviour.

### 13.11 Second cockpit-test fix: the INOP tooltip overlay

The radar panel nodes were also listed in the model's `TT_INOP` component:

```xml
<UseTemplate Name="ASOBO_GT_Interaction_Tooltip">
    <NODE_ID>btn_wx_radar_wx_top</NODE_ID>
</UseTemplate>
```

`TT_INOP` is the "inoperative / tooltip-only" layer. Those entries were applied
to the same nodes as the functional `WX_Radar` push buttons and knobs, so the
cockpit showed the tooltip but never delivered the click. All 19 WXR controls
(10 mode buttons, TEST/L-R/AUTO, both GAIN buttons, both TILT/GAIN knobs and the
two duplicate knob nodes) were removed from `TT_INOP`. The only remaining
binding for each node is now the functional push button or knob template.
The left TILT knob also had a second `Emissive_Gauge` binding on the same node;
that duplicate was removed and the knob now mirrors the right-hand knob.

The MFD layer was also hard-gated:

- when the pedestal mode is 0 (OFF) or 3 (MAP), `terrWxState` is forced OFF, so
  precipitation can never sit on the navigation map while the radar is off;
- the glareshield **WXR** switch now selects WX mode automatically if the
  pedestal panel is OFF or in MAP before enabling the layer.

These last two changes are in `MFD.js`, so the MFD bundle cache-buster is now
`?v=20261128d`. A full sim restart is required for that JS change; the XML
changes are loaded by a flight/model reload.
