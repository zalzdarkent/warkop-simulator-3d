# Warkop Simulator 3D — Slice 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete, playable **Slice 1** of *Warkop Simulator 3D*: a fullscreen, minimal-text, first-person 3D Indonesian roadside coffee stall simulator with lightweight stylized Blender `.glb` assets, full-physical hand-carry/tilt/pour/stir/cook/wash/cash mechanics, 2 regular NPC customers with memory, procedural Web Audio, and a 4–5 minute night shift ending in a closing ledger — tuned for smooth performance on a laptop without a dedicated GPU.

**Architecture:** Pure TypeScript fixed-timestep (`1/60 s`) simulation and physics live under `src/game/`, completely decoupled from React renders. A headless Blender Python pipeline (`tools/blender/build_assets.py`) generates beveled, warm-stylized low-poly `.glb` assets into `public/models/`. React + Tailwind serves strictly as a thin, fullscreen, non-AI-slop diegetic HUD and pause/ledger overlay receiving throttled state snapshots (~12 Hz + discrete events).

**Tech Stack:** `pnpm`, Vite, React 18/19, TypeScript, Tailwind CSS v4, Three.js (`three` + `@types/three`), Vitest (unit tests for pure simulation/physics/input/save), Blender Python API (`/snap/bin/blender`, headless `.glb` export), Web Audio API (procedural SFX).

**Spec:** [2026-12-26-warkop-simulator-3d-design.md](file:///home/alif/projects/game/restaurant-game/docs/superpowers/specs/2026-12-26-warkop-simulator-3d-design.md)

## Global Constraints

- **Package manager:** Must use **`pnpm`** for all installs, scripts, and builds.
- **No web chrome:** Root app is fullscreen `100vw × 100vh` (`overflow-hidden`), zero header, navbar, sidebar, or marketing layout.
- **Design aesthetic (`frontend-ui-engineering`):** Authentic *warkop* palette tokens only (enamel off-white, aged teak, carbon chalkboard, tungsten amber, faded tarpaulin slate-blue). No purple/indigo defaults, no heavy neon glow/gradients, no uniform `rounded-2xl` card clutter. All interactive elements keyboard accessible with visible focus rings and non-color-only cues.
- **Minimal text & language:** **Bahasa Indonesia only** for all micro-prompts (`[LMB] Ambil`, `[Tahan LMB] Tuang`), 2–4 word reactions, and ledger labels. Icon-first orders.
- **iGPU performance budget:** DPR capped at `Math.min(window.devicePixelRatio, 1.5)`, zero heavy post-processing (no bloom/SSAO/DOF), no real-time shadow maps by default (1 warm `PointLight` + 1 `HemisphereLight` + 1 cheap rim `DirectionalLight`), shared materials & instanced rain streaks.
- **Asset bar:** Stylized beveled Blender `.glb` assets exported from `tools/blender/build_assets.py` (never crude wireframe boxes).
- **Slice 1 scope:** Interactive = *Kopi Item* (sachet + sugar + spoon + hot water), *Mie Rebus* (pot + noodle pack + *mangkok*), *Ceret*, 2-burner stove + LPG, *Galon*, sink + sponge, dirty return tray, counter rag, *tempat sampah*, 3D cash/change drawer, and 2 regulars (Bang Dimas & Raka). *Buku Kasbon*, *Etalase Gorengan*, eggs/SKM/tea, *Kulkas*, and *Token Listrik* appear as static dressed props only (mechanics deferred to Slice 2).
- **3D live interactions:** Cash/change drawer and `Tab` order clip stay **in-world 3D under pointer lock with live simulation time** (no pause mid-shift unless `Esc`).

## Review Focus

1. **Stuck keys or active hold actions on `Esc`, `blur`, or pointer-lock loss:** `input.ts` must immediately clear held movement keys, active hold-to-pour/stir/scrub flags, and accumulated mouse deltas.
2. **Double-commit / unintended clicks when interacting with UI overlays:** `input.ts` must gate canvas interactions when paused/ledger is open and consume buffered taps exactly once per tick.
3. **Dropped objects escaping reachable bounds:** `physics.ts` must clamp every released item inside the compact stall's walkable/reachable AABB and floor height (`y >= FLOOR_Y`), snapping unreachable throws back to a safe floor/counter point.
4. **Deadlock when all glasses/bowls are dirty or LPG runs empty:** Sink washing requires zero consumables (always recoverable); Slice 1 exposes a spare LPG swap canister behind the counter so running out of gas never soft-locks a shift.
5. **Duplicate rewards on reload at committed day boundary:** `save.ts` uses an idempotent `dayId` transaction key so reloading before/after ledger commit never double-credits cash or mutates customer memory twice.

---

### File Structure

```
restaurant-game/
├── package.json
├── index.html
├── vite.config.ts
├── tsconfig.json
├── tools/blender/
│   └── build_assets.py              # Headless Blender script → public/models/*.glb
├── public/models/                   # Generated stylized low-poly .glb assets
├── src/
│   ├── main.tsx
│   ├── index.css                    # Tailwind v4 + authentic Warkop design tokens
│   ├── App.tsx                      # Fullscreen canvas host + thin HUD overlays
│   └── game/
│       ├── types.ts                 # Shared domain types, IDs, constants, snapshots
│       ├── save.ts                  # Versioned localStorage save with idempotent dayId
│       ├── state.ts                 # Pure sim: burners, LPG, kettle, pot, vessels, orders, cash, NPCs, shift clock
│       ├── physics.ts               # Hand spring rig, tilt/pour geometry, surface/socket snapping, AABB bounds
│       ├── input.ts                 # Pointer lock, buffered taps/holds, blur/pause cleanup
│       ├── audio.ts                 # Procedural Web Audio mixer (ambient + discrete + continuous cues)
│       ├── assets.ts                # GLTFLoader cache with fallback geometry guard
│       ├── npc.ts                   # Atomic seat claims + state machine for Bang Dimas & Raka
│       ├── sceneBuilder.ts          # Three.js stall assembly, lighting rig, instanced rain, steam/flame FX
│       └── engine.ts                # Fixed 60Hz loop bridging input, physics, state, audio, Three.js, React
└── src/ui/
    ├── CrosshairPrompt.tsx          # 4px dot + tiny contextual Indonesian action tag
    ├── OrderBubble.tsx              # Icon-only order cue projected over customer
    ├── StartOverlay.tsx             # Minimal fullscreen title + Mulai / Lanjut button (over live 3D scene)
    ├── PauseOverlay.tsx             # Compact pause menu (Sensitivitas, Suara, Minim Gerak, Grafis Rendah)
    └── ClosingLedger.tsx            # Icon-first Tutup Buku numeric summary + Hari Berikutnya / Ulangi
```

---

### Task 1: Project Scaffold (`pnpm`, Vite, React, Tailwind v4, Three.js, Vitest) & Warkop Design Tokens

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/index.css`, `src/App.tsx`

**Interfaces:**
- Produces: runnable `pnpm dev`, `pnpm build`, `pnpm test` scripts and CSS theme tokens (`--color-chalkboard`, `--color-teak`, `--color-teak-dark`, `--color-enamel`, `--color-amber-lamp`, `--color-tarp`, `--color-asphalt`, `--color-ok`, `--color-warn`, `--color-bad`).

- [ ] **Step 1: Initialize Vite + React + TS project structure with `pnpm`**

Run in `/home/alif/projects/game/restaurant-game`:
```bash
pnpm init && pnpm add react react-dom three && pnpm add -D vite @vitejs/plugin-react typescript @types/react @types/react-dom @types/three tailwindcss @tailwindcss/vite vitest
```
Expected: `package.json`, `pnpm-lock.yaml`, and `node_modules/` created cleanly with zero errors.

- [ ] **Step 2: Configure `package.json` scripts, `tsconfig.json`, `vite.config.ts`, `index.html`**
  - Scripts: `"dev": "vite"`, `"build": "tsc --noEmit && vite build"`, `"preview": "vite preview"`, `"test": "vitest run"`, `"assets:build": "blender --background --python tools/blender/build_assets.py"`.
  - `index.html`: `<html lang="id">`, title `Warkop Simulator 3D`, body with `overflow-hidden bg-[#0e1522] text-[#f2eadb] select-none`.
  - `vite.config.ts`: `@vitejs/plugin-react` + `@tailwindcss/vite` + Vitest config (`environment: 'node'`).

- [ ] **Step 3: Write `src/index.css` with authentic Warkop Tailwind v4 `@theme` tokens**
  - Define `@theme` colors matching the stall's physical materials (zero purple/indigo, subtle crisp `1px` borders, `tabular-nums` utility for money/clock, clean system/inter font stack with monospace keycap style).
  - Add `@media (prefers-reduced-motion: reduce)` respectful helper rules.

- [ ] **Step 4: Write minimal fullscreen `src/main.tsx` and placeholder `src/App.tsx`**
  - Fullscreen `h-screen w-screen overflow-hidden relative`, zero navbar/header.

- [ ] **Step 5: Verify scaffold builds and test runner executes**
Run: `pnpm build && pnpm test --passWithNoTests`
Expected: TypeScript + Vite build succeeds (`dist/` emitted); Vitest exits 0.

---

### Task 2: Headless Blender Asset Pipeline (`tools/blender/build_assets.py`)

**Files:**
- Create: `tools/blender/build_assets.py`
- Output: `public/models/*.glb` (manifest list below)

**Interfaces:**
- Produces `.glb` files grounded with pivot at base center (`z = 0` in Blender → `y = 0` in Three.js after standard Y-up glTF export), beveled low-poly silhouettes, named meshes & material slots matching `src/game/assets.ts`:
  - `stall_structure.glb` — U-shaped wooden cart/counter, hanging blue tarpaulin awning, corrugated backdrop wall, shelf racks, tungsten bulb + cord, dirty return tray, customer plastic stools, street curb/asphalt edge.
  - `stove_2burner.glb` — Stainless 2-burner stove with separate named knob meshes (`Knob_0`, `Knob_1`) and burner grate anchors.
  - `lpg_cylinder.glb` — Iconic 3kg green *gas melon* cylinder with collar ring and brass valve.
  - `kettle.glb` — Aluminum *ceret* with curved spout, hinged lid, and arched handle.
  - `pot.glb` — Boiling aluminum *panci* with dual side handles.
  - `glass_belimbing.glb` — Ribbed Indonesian *gelas belimbing* (clean exterior rim + inner cavity).
  - `bowl_mangkok.glb` — Classic ceramic noodle *mangkok* (flared rim, base ring).
  - `spoon.glb`, `rag.glb`, `sponge.glb`, `trash_bucket.glb`.
  - `galon.glb` — Blue 19L water *galon* on wooden stand with tap nozzle.
  - `sink_unit.glb` — Stainless basin, curved faucet, drying rack beside it.
  - `sugar_jar.glb`, `sachet_strip.glb`, `noodle_pack.glb`.
  - `cash_drawer.glb` — Wooden/metal drawer tray with bill compartments (separate `DrawerTray` mesh for slide animation).
  - `dressed_props.glb` — Static Slice 1 dressing (glass *etalase gorengan* with fried snacks, blue *buku kasbon*, compact *kulkas*, *token listrik* wall meter box).
  - `customer_dimas.glb` — Stylized low-poly green *ojol* helmet + jacket bust/seated silhouette.
  - `customer_raka.glb` — Stylized low-poly student hoodie + glasses seated silhouette.

- [ ] **Step 1: Implement `tools/blender/build_assets.py`**
  - Clean scene between exports, apply bevel modifiers selectively for light-catching edges, use flat/smooth-by-angle stylized shading, principled BSDF materials with calibrated roughness (matte wood `0.78`, semi-gloss steel `0.34`, ceramic `0.25`, enamel paint `0.42`, glass alpha `0.32`), verify vertex/triangle counts stay compact (< 18k triangles total across entire stall!).
  - Export each file with `bpy.ops.export_scene.gltf(..., export_format='GLB', export_apply=True, export_yup=True)`.

- [ ] **Step 2: Run headless Blender export**
Run: `pnpm assets:build && ls -lh public/models/`
Expected: All 16 `.glb` files exist under `public/models/` and total folder size is compact (< 3 MB).

- [ ] **Step 3: Print asset sanity summary (mesh/triangle counts per `.glb`)**
Run a quick check in the same Blender script output logging `EXPORTED <name>: <tris> tris` for every `.glb`.
Expected: Total triangles across all exported `.glb` files ≤ 20,000 tris for effortless iGPU 60fps.

---

### Task 3: Domain Types, Save Persistence & Pure Simulation State

**Files:**
- Create: `src/game/types.ts`
- Create: `src/game/save.ts`
- Create: `src/game/state.ts`
- Test: `tests/save.test.ts`
- Test: `tests/state.test.ts`

**Interfaces:**
- Produces `GameState`, `ShiftPhase` (`'title' | 'playing' | 'paused' | 'ledger' | 'gameover'`), `VesselState`, `BurnerState`, `NoodleStage` (`'raw' | 'al_dente' | 'perfect' | 'lodoh' | 'burnt'`), `OrderSpec`, `CustomerRecord`, `HudSnapshot`, `SaveData` (`schemaVersion: 1`).
- Produces `createInitialState(save?: SaveData): GameState`, `stepSimulation(state: GameState, dt: number): void`, `evaluateCoffeeOrder(glass: GlassContents, target: CoffeeOrder): OrderEval`, `evaluateNoodleOrder(bowl: BowlContents, target: NoodleOrder): OrderEval`, `commitDayLedger(state: GameState, dayId: string): SaveData`.
- Produces `loadSave(storage?: Storage): SaveData`, `saveProgress(data: SaveData, storage?: Storage): boolean` (catches storage errors safely, never destroys current run).

- [ ] **Step 1: Write failing tests in `tests/save.test.ts` and `tests/state.test.ts`**
  - `test_save_roundtrip_and_idempotent_day_commit`: committing the same `dayId` twice keeps `cash`, `day`, and customer `visitCount` identical (Review Focus #5).
  - `test_save_corrupt_or_future_version_falls_back_safely`: invalid JSON or `schemaVersion: 99` returns clean default without throwing.
  - `test_burner_consumes_lpg_and_sputters_when_empty`: active burner drains `lpg` proportionally to flame `1..3`; when `lpg === 0`, effective heat drops to `0` and flame state reports `'empty'` (Review Focus #4).
  - `test_kettle_heats_only_on_lit_burner_with_water`: water temp rises toward `100°C` on lit burner, cools gently off burner, never exceeds `100°C`.
  - `test_noodle_doneness_progression`: raw → `al_dente` → `perfect` → `lodoh` → `burnt` monotonically inside hot water (`>= 85°C`); stops advancing once dumped into bowl or removed from heat.
  - `test_coffee_and_noodle_acceptance_rules`: exact spec 2A rule — slight miss (wrong sugar, lukewarm 55–74°C, `lodoh`) returns `accepted: true, tip: 0, trustDelta < 0`; severe failure (cold `< 55°C`, `raw`, `burnt`, unstirred `< 30%`) returns `accepted: false`.
  - `test_shift_clock_duration_and_ledger_reconciliation`: 1 shift runs `270s` (4.5 min real time), reconciling `closingCash = openingCash + revenue - expenses`.

- [ ] **Step 2: Run tests to verify failure**
Run: `pnpm test`
Expected: FAIL (modules not created yet).

- [ ] **Step 3: Implement `src/game/types.ts`, `src/game/save.ts`, `src/game/state.ts`**
  - Copy exact constants from spec: `SHIFT_DURATION_SEC = 270`, `STARTING_CASH = 85000`, `STARTING_LPG = 100`, `SPARE_LPG_COST = 22000`, `COFFEE_PRICE = 6000`, `NOODLE_PRICE = 12000`, `TIP_PERFECT = 3000`.
  - Keep functions deterministic and pure (no `THREE` or DOM imports!).

- [ ] **Step 4: Run tests to verify pass**
Run: `pnpm test`
Expected: PASS.

---

### Task 4: NPC State Machine, Atomic Seat Claims & Regular Memory

**Files:**
- Create: `src/game/npc.ts`
- Test: `tests/npc.test.ts`

**Interfaces:**
- Consumes: `CustomerRecord`, `OrderSpec`, `OrderEval`, `GameState` from `src/game/types.ts`.
- Produces: `spawnNextCustomer(state: GameState, seatIndex?: number): boolean`, `stepNpcs(state: GameState, dt: number): NpcEvent[]`, `serveActiveCustomer(state: GameState, seatIndex: number, evalResult: OrderEval, price: number): ServeOutcome`, `collectCustomerPayment(state: GameState, seatIndex: number, tenderedChange: number): PaymentOutcome`.

- [ ] **Step 1: Write failing tests in `tests/npc.test.ts`**
  - `test_atomic_seat_claim_prevents_double_occupancy`: spawning 3 customers into 2 stools leaves seat claims distinct and rejects the 3rd without overwriting.
  - `test_dimas_and_raka_patience_and_memory`: Bang Dimas decays patience faster than Raka; negative `lastOrderQuality` from prior night reduces starting patience next visit.
  - `test_rejected_order_keeps_customer_waiting_for_remake`: `accepted: false` keeps customer at stool with shorter grace patience instead of leaving silently.
  - `test_empty_vessel_returns_to_counter_tray`: after finishing drink/meal, NPC leaves dirty glass/bowl assigned to `dirty_return_tray` socket (spec builder call).
  - `test_short_indonesian_reaction_copy`: reactions stay ≤ 4 words (e.g. `"Mantap, pas!"`, `"Yah, lodoh..."`, `"Masih dingin!"`).

- [ ] **Step 2: Run tests to verify failure**
Run: `pnpm test tests/npc.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/game/npc.ts`**
  - State machine: `APPROACHING → WAITING_ORDER → OBSERVING_PREP → REACTING → CONSUMING → PAYING → LEAVING`.
  - Release claimed seat cleanly on `LEAVING` timeout or completion.

- [ ] **Step 4: Run tests to verify pass**
Run: `pnpm test tests/npc.test.ts`
Expected: PASS.

---

### Task 5: Lightweight Physics, Hand Spring-Rig, Surface Snapping & Bounds

**Files:**
- Create: `src/game/physics.ts`
- Test: `tests/physics.test.ts`

**Interfaces:**
- Produces:
  - Stall bounds constants (`STALL_BOUNDS`, `FLOOR_Y`, `COUNTER_Y`, `STOVE_Y`, `SINK_Y`).
  - `SocketDef` (`id`, `position`, `acceptedKinds`, `occupiedBy`).
  - `resolveDropPlacement(targetPos, kind, sockets, bounds): { position, socketId: string | null }` (snaps if within socket radius & accepted kind, else clamps strictly onto reachable horizontal surface inside `STALL_BOUNDS`).
  - `clampPlayerPosition(pos, bounds): { x, z }`.
  - `stepHandSpring(current, target, velocity, dt, stiffness, damping): { pos, vel }`.
  - `computePourTransfer(tilt01, sourceVolume, targetVolume, dt, rate): { poured, sourceVolume, targetVolume, overflow }`.

- [ ] **Step 1: Write failing tests in `tests/physics.test.ts`**
  - `test_dropped_item_clamped_inside_stall_and_above_floor`: releasing outside stall walls or at `y = -5` snaps cleanly inside `STALL_BOUNDS` with `y >= FLOOR_Y` (Review Focus #3).
  - `test_socket_snap_respects_accepted_kind_and_occupancy`: `kettle` snaps to unoccupied burner socket; `sugar_jar` does not snap to burner; occupied socket rejects second item.
  - `test_pour_transfer_detects_overflow_accurately`: pouring into a `98%` glass spills excess (`overflow > 0`) without inflating `targetVolume > 100`.
  - `test_hand_spring_converges_without_exploding_at_low_fps`: `dt = 0.05` (20fps spike) stays bounded and converges smoothly.

- [ ] **Step 2: Run tests to verify failure**
Run: `pnpm test tests/physics.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/game/physics.ts`**
  - Fixed substep clamp for spring stability; zero external physics WASM dependencies.

- [ ] **Step 4: Run tests to verify pass**
Run: `pnpm test tests/physics.test.ts`
Expected: PASS.

---

### Task 6: Input Controller (Pointer Lock, Buffered Tap/Hold, Focus Cleanup)

**Files:**
- Create: `src/game/input.ts`
- Test: `tests/input.test.ts`

**Interfaces:**
- Produces `InputSnapshot` (`moveX`, `moveZ`, `lookDX`, `lookDY`, `lmbHeld`, `rmbHeld`, `lmbTapBuffered`, `rmbTapBuffered`, `interactBuffered`, `quickSwapBuffered`, `orderClipHeld`, `wheelDelta`, `pointerLocked`).
- Produces `createInputController(target: HTMLElement | null)` with `attach()`, `detach()`, `setActive(active: boolean)`, `clearAll()`, `consumeFrame(): InputSnapshot`, and test-friendly state transitions (`handleKeyDown`, `handleKeyUp`, `handlePointerDown`, `handlePointerUp`, `handleBlur`, `handlePointerLockChange`).

- [ ] **Step 1: Write failing tests in `tests/input.test.ts`**
  - `test_blur_and_pointerlock_exit_clear_all_held_inputs`: holding `W`, `LMB`, and `Tab` then triggering `blur` or `pointerlockchange(false)` clears every held flag and buffered tap (Review Focus #1).
  - `test_inactive_overlay_blocks_canvas_commits_and_consumes_tap_once`: while `setActive(false)` (Pause/Ledger), taps never buffer; when active, one tap fires exactly once on `consumeFrame()` (Review Focus #2).
  - `test_pause_escape_does_not_get_stuck_in_repeat`: held `E` during close cannot re-trigger interact.

- [ ] **Step 2: Run tests to verify failure**
Run: `pnpm test tests/input.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/game/input.ts`**
  - Supports `WASD` + arrow fallback, `LMB` tap/hold, `RMB` tap/hold, `E` interact, `Q` quick swap/put away, `Tab` hold order clip, `Wheel` flame knob/tilt speed, `Esc` pause trigger.

- [ ] **Step 4: Run tests to verify pass**
Run: `pnpm test tests/input.test.ts`
Expected: PASS.

---

### Task 7: Procedural Web Audio Synthesizer (`src/game/audio.ts`)

**Files:**
- Create: `src/game/audio.ts`

**Interfaces:**
- Produces `createAudioEngine()` with `unlock()`, `setMuted(muted: boolean)`, `setMasterVolume(v: number)`, `updateContinuous(cues: ContinuousAudioCues)`, `playCue(name: DiscreteCueName)`, `dispose()`.
- Discrete cues: `'pickup'`, `'place_wood'`, `'clink_glass'`, `'stove_click'`, `'cash_chime'`, `'spill'`, `'serve_ok'`, `'serve_bad'`, `'bell_arrive'`, `'swap_lpg'`.
- Continuous cues: `kettleTemp01`, `boilingIntensity01`, `pouringFlow01`, `scrubbing01`, `flameLevel01`, `rainIntensity01`.

- [ ] **Step 1: Implement `src/game/audio.ts`**
  - Lazy `AudioContext` creation/resume on first trusted gesture (`unlock()`).
  - Filtered noise beds for rain, steam/kettle whistle (pitch rises above `80°C`), boiling bubbles, and pouring water (pitch tracks cup fill).
  - Separate mid-high frequency band for urgent alerts (`kettle_whistle`, `stove_click`, `bell_arrive`) so they stay legible over rain bed.
  - Gain ramping on every change to prevent clicks; strict voice cap + edge-trigger throttling.

- [ ] **Step 2: Verify TypeScript compilation**
Run: `pnpm exec tsc --noEmit`
Expected: Zero errors.

---

### Task 8: Three.js Asset Loader, Scene Builder & Main Game Engine

**Files:**
- Create: `src/game/assets.ts`
- Create: `src/game/sceneBuilder.ts`
- Create: `src/game/engine.ts`

**Interfaces:**
- Consumes: `public/models/*.glb`, `state.ts`, `npc.ts`, `physics.ts`, `input.ts`, `audio.ts`, `save.ts`.
- Produces: `createWarkopEngine(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void): WarkopEngine` with `start()`, `resume()`, `pause()`, `restartNight()`, `nextNight()`, `updateSettings(s: Settings)`, `getDebugMetrics()`, `dispose()`.

- [ ] **Step 1: Implement `src/game/assets.ts`**
  - Loads and caches every `.glb` via `GLTFLoader`, clones cleanly for repeated vessels (`glass_belimbing`, `bowl_mangkok`), computes bounding heights for surface contact, and provides a safe colored placeholder fallback if any optional mesh fails to load (never crashes into blank screen).

- [ ] **Step 2: Implement `src/game/sceneBuilder.ts`**
  - **iGPU lighting rig:** Warm tungsten `PointLight` hanging under tarpaulin (`#ffd07a`, no shadow map) + cool night `HemisphereLight` (`#5273a8` sky / `#3d2817` ground bounce) + gentle rim `DirectionalLight` (no shadows) + slate-blue exponential fog.
  - **Atmosphere:** Instanced rain streaks outside awning (1 draw call!), subtle passing motorcycle headlight sweep across street, swaying bulb filament emissive glow, additive steam puffs above hot kettle/pot/coffee, burner flame meshes changing color (`blue` healthy → `amber flicker` low LPG → `off`), visible counter spill decal mesh, dirty stain overlay on cups/bowls.
  - **Interactive sockets & world raycast mapping:** Registers every counter slot, burner grate, sink basin, drying rack, dirty return tray, galon tap, *tempat sampah*, spare LPG slot, 3D cash drawer bills/coins, and customer serve zone with userData tags.

- [ ] **Step 3: Implement `src/game/engine.ts`**
  - Fixed `1/60 s` accumulator (`dt` clamped to `0.05 s`).
  - Hand view-rig with spring follow, walking bob (disabled when `reducedMotion: true`), pouring tilt, stirring circle, sponge scrub oscillation, rag wipe arc.
  - Raycasts crosshair (`<= 2.6 m` reach) to produce concise Indonesian prompt (`[LMB] Ambil Ceret`, `[Tahan LMB] Tuang`, `[Scroll] Api 2`, `[E] Sajikan`, `[E] Tukar LPG`, `[E] Ambil Uang`, etc.).
  - Projects seated customer world coordinates into 2D screen positions for `OrderBubble` icon cues.
  - Caps DPR at `Math.min(window.devicePixelRatio, graphicsLow ? 1.0 : 1.5)` and toggles antialias smoothly on restart/settings.
  - Disposes geometries, materials, textures, audio nodes, and event listeners cleanly on unmount.

- [ ] **Step 4: Verify TypeScript compilation**
Run: `pnpm exec tsc --noEmit`
Expected: Zero errors.

---

### Task 9: Minimal, Non-AI-Slop Fullscreen React + Tailwind UI Overlay

**Files:**
- Create: `src/ui/CrosshairPrompt.tsx`
- Create: `src/ui/OrderBubble.tsx`
- Create: `src/ui/StartOverlay.tsx`
- Create: `src/ui/PauseOverlay.tsx`
- Create: `src/ui/ClosingLedger.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `HudSnapshot` and engine action callbacks from `App.tsx`.
- Every UI component stays focused (< 150 lines), keyboard accessible (`<button>`, visible `focus-visible` ring, `aria-label`), uses `src/index.css` semantic Warkop tokens (no purple/indigo, no glassmorphism slop, no web header/navbar).

- [ ] **Step 1: Build `CrosshairPrompt.tsx` and `OrderBubble.tsx`**
  - `CrosshairPrompt`: crisp 4px center dot that opens into a delicate ring over interactables + 1 concise micro-badge (`[Tahan LMB] Tuang`) + subtle curved hold-progress arc when pouring/stirring/scrubbing.
  - `OrderBubble`: crisp custom inline SVG icons (coffee glass, ½ sugar spoon, noodle bowl, steam, patience ring with shape change when urgent so color isn't the sole cue!) + optional 2–4 word Bahasa Indonesia reaction chip.

- [ ] **Step 2: Build `StartOverlay.tsx`**
  - Renders directly over the **live, softly animated 3D rainy Warkop scene** (no opaque modal slab or web navbar!). Clean typographic title (`WARKOP`), crisp amber-bordered `Mulai` / `Lanjut` button, subtle single-line keycap strip at bottom.

- [ ] **Step 3: Build `PauseOverlay.tsx` and `ClosingLedger.tsx`**
  - `PauseOverlay`: compact chalkboard-toned card with `Lanjut`, `Ulangi Malam`, toggles for `Suara`, `Minim Gerak`, `Grafis Rendah`, and `Sensitivitas Mouse` slider.
  - `ClosingLedger`: numeric icon ledger (`tabular-nums`) for `Kas`, `Pemasukan`, `Gas/Bahan`, `Terbuang`, `Reputasi`, `Hari ke-N`, plus `Malam Berikutnya` (or `Ulangi` on Game Over).

- [ ] **Step 4: Wire `src/App.tsx` fullscreen canvas + thin corner micro-HUD**
  - Only top-left `21:14` shift clock + `Rp ...` cash counter + tiny mute icon (no heavy top bar!). Bottom corner shows held-item icon only when holding something. Zero scrollbars.

- [ ] **Step 5: Run full unit tests and production build**
Run: `pnpm test && pnpm build`
Expected: All tests PASS and `dist/` builds cleanly with zero TypeScript or bundler errors.

---

### Task 10: Visual, Interactive & Performance Verification

- [ ] **Step 1: Verify Blender `.glb` assets load with zero missing resources**
Run `pnpm preview` in background (or Playwright/headless check / browser subagent) and check console logs + network requests for every `.glb` in `public/models/`.
Expected: Zero 404s, zero WebGL shader errors, zero uncaught exceptions.

- [ ] **Step 2: Inspect live rendered frames (Start screen, Behind-counter view, Stove close-up, Pause/Ledger)**
Check visual hierarchy (`ga-art-direction`): warm bulb clearly separates active tools/vessels from dark cool night background; assets look beveled and unmistakably *warkop* (not flat boxes); zero web navbar/header; minimal Indonesian text.

- [ ] **Step 3: Exercise key runtime flows & verify `drawCalls` / frame budget**
Verify `renderer.info.render.calls` stays lean (target `< 80` draw calls) and confirm `pnpm build` + `pnpm test` pass cleanly after any polish tweaks.

---

## Self-Review Check

- **Spec coverage:** Fullscreen `100vw × 100vh` (`Task 1, 9`), Blender `.glb` pipeline (`Task 2`), lightweight physics/hand-rig/bounds (`Task 5`), full-physical Coffee/Noodle/Sink/Spill/Trash/Cash/LPG loop (`Task 3, 5, 8`), 2 Regulars w/ memory & dirty return tray (`Task 4`), 3D live cash drawer & 4.5-min endless shift (`Task 3, 8`), Bahasa Indonesia minimal text (`Task 3, 4, 9`), procedural Web Audio (`Task 7`), `pnpm` + `frontend-ui-engineering` non-AI-slop tokens (`Task 1, 9`), verification (`Task 10`). **Zero gaps.**
- **Review Focus coverage:** #1 (`tests/input.test.ts`), #2 (`tests/input.test.ts`), #3 (`tests/physics.test.ts`), #4 (`tests/state.test.ts`), #5 (`tests/save.test.ts`). **All 5 pinned by explicit tests.**
- **Type consistency:** `GameState`, `HudSnapshot`, `OrderSpec`, `OrderEval`, `SaveData`, `VesselState`, `ShiftPhase` consistent across Tasks 3–9.
- **Proportion:** Concise task list with exact interfaces, file paths, constants, and test assertions—no bloated code transcripts.

