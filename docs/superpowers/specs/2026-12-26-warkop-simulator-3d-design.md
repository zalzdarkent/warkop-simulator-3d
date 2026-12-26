# Warkop Simulator 3D — Design Specification

Date: 2026-12-26
Status: Ready for final user approval (builder check resolved)

## 1. Intent & Why

Build a **first-person 3D Warkop (Indonesian roadside coffee stall) simulator** that feels genuinely distinct from generic restaurant/cooking games. Instead of a top-down clicker or arcade rush clone, the player stands physically behind a wooden street-side cart under a blue tarpaulin at night, running the entire stall with **full-physical, high-mechanic keyboard + mouse controls**—picking up kettles, pouring hot water by tilting, stirring coffee, lighting gas burners, cooking noodles to exact doneness, washing dirty glasses, handling credit (*kasbon*), buying morning stock, and remembering regulars.

The UI must feel like a **native fullscreen desktop game** (zero web header, navbar, or sidebars) with **minimal text**: nearly all state lives diegetically in the 3D world via silhouette, liquid height, steam, flame color, sound, and icons.

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Distinct cultural & atmospheric identity:** Nighttime roadside Indonesian *warkop*—warm hanging tungsten bulb inside versus cool rainy night asphalt and occasional passing motorcycle headlights outside.
- **Full-physical tactile loop:** Every core action is performed physically by picking up, carrying, tilting/pouring, stirring, placing, scrubbing, rotating stove knobs, opening containers, and handing/collecting items or cash.
- **Minimal text (diegetic-first):** Communicate orders with visual icons, noodle doneness via water color/bubbles/steam/audio, LPG level via flame color/strength and physical tank gauge, and dirty cups via physical stacks in the sink.
- **Smooth on integrated graphics (no discrete GPU):** Maintain crisp stylized 3D visuals at high frame rates on CPU/iGPU laptops via lightweight Blender `.glb` assets, disciplined lighting, zero heavy post-processing, and lightweight deterministic object physics.
- **Full simulator cycle:** Morning preparation & restocking (market/wholesale vs emergency delivery), evening/night service shift with scarce stove/kettle capacity, and end-of-night closing ledger with *kasbon* tracking and persistent customer memory.

### Non-Goals
- Multiplayer or co-op.
- Free-roaming open-world city driving/walking to a physical market in Slice 1 (morning wholesale shopping is handled via an in-world desk/phone ledger UI until later expansion, if ever wanted).
- Photorealistic PBR graphics, dynamic raytracing, or real-time cloth/fluid particle simulation.
- Heavy rigidbody ragdoll chaos (like full WASM physics engines where dropped soup explodes uncontrollably across rooms).

### Anti-Goals (failure modes even if code runs)
- **Web-app look:** Showing a top navbar, side menu, marketing banner, or verbose dashboard cards around the 3D canvas.
- **Text walls:** Requiring the player to read sentences to know an order, stove state, or stock level.
- **Sluggish / frustrating physics:** Objects clipping out of reach, dropping irreversibly under the floor, or double-committing on one click.
- **iGPU slideshow:** Unplayable frame rates on a laptop without a dedicated GPU.
- **Flat primitive-box visuals:** Shipping crude wireframe/box placeholders instead of properly shaped Blender `.glb` assets.

## 3. Constraints

- **Target hardware:** Laptop **without discrete GPU** (integrated graphics only). Hard performance budget: 60 fps target (minimum 30+ fps floor) at 1280×720 / 1080p with DPR capped at `Math.min(window.devicePixelRatio, 1.5)`.
- **Available local tools:** `node`, `npm`, `blender` (`/snap/bin/blender`). `godot` is not installed. GameHub online catalog tools (`find_parts`, `use_part`, `game_media`) are not available in this session.
- **Workspace:** `/home/alif/projects/game/restaurant-game` (currently empty; no `.git` repo yet).

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| --- | --- | --- | --- |
| **1. React + Tailwind + Three.js + Blender `.glb`** | Fullscreen `100vw × 100vh` WebGL canvas with React + Tailwind only for ultra-thin diegetic HUD/overlays; stylized low-poly assets modeled & exported from Blender. | Requires strict poly/light/draw-call discipline for iGPU. Easily wraps into a desktop app (Tauri/Electron) later if desired. Matches user's stack preference and installed tools. | **Selected by user** |
| **2. Godot 4 (Compatibility mode)** | Native desktop executable with GLES3/Compatibility renderer friendly to iGPUs. | Godot is not installed locally; slower iteration for Tailwind-style minimal overlays; less seamless local preview flow. | Rejected |
| **3. React + Tailwind + Three.js procedural only** | Build every mesh in JS code without Blender. | Fast to start, but props, kettle, cart, and character silhouettes look stiffer and less crafted than Blender models. | Rejected (asset quality bar) |

## 5. User Decisions vs. Builder Calls

### Explicitly Decided by User
- Theme: **Warkop** (Indonesian roadside coffee stall).
- Perspective: **Option A — First-person behind the counter**.
- Mechanics depth: **Full fisik** (physical carry, tilt/pour, stir, place, scrub, stove knobs, manual cash/change, stocking, buying ingredients, *kasbon*).
- Presentation: **Minimal text**, **no web header/navbar** (fullscreen desktop-game feel), **asset quality noticeably higher than the brainstorm wireframe**.
- Stack: **React + Tailwind + Three.js** (with Blender `.glb` assets; lightweight for GPU-less laptop).

### Calls Proposed by Builder (confirm or override on review)
- **Lightweight physical simulation instead of heavy WASM rigidbodies:** Held items follow a damped spring attached to the player's hand view-rig, tilt physically during hold actions (pouring/scooping/stirring), and drop/settle onto horizontal surfaces or magnetic sockets (burners, sink basin, counter slots, drying rack, crate slots) using fast AABB/plane swept collision and a world-bounds safety floor clamp so nothing ever vanishes under the map.
- **Controlled visual style:** *Warm Stylized Low-Poly* (faceted/beveled silhouettes with crisp vertex colors or small atlas textures, subtle roughness variation, baked AO in Blender where helpful). Warm tungsten inside (`#ffca6a` / `#d17c2a`) vs cool night blue-slate outside (`#121b2b` / `#20324d`).
- **Stall footprint & dirty-dish return:** Player stays strictly inside the compact **U-shaped interior** (1–2 steps in any direction via `WASD`). Customers slide finished glasses/bowls onto a reachable **dirty return tray** at the counter edge so the player physically carries them to the sink without walking outside around the cart.
- **Serving & dump loop for *Mie Rebus*:** Include a physical **`mangkok` (serving bowl)** asset (pour/transfer noodles from *panci* into *mangkok* before serving) plus an under-counter **`tempat sampah` (trash bucket)** to dump ruined/lodoh noodles or spilled/bad drinks and reset the vessel cleanly.
- **Slice 1 vs. Slice 2 prop boundary:** Slice 1 makes interactive: *Kopi Item* (sachet + sugar + spoon), *Mie Rebus* (pot + noodles + *mangkok*), *Ceret*, 2-burner stove + LPG, *Galon*, sink + sponge, counter rag, *tempat sampah*, 3D cash/change drawer, and 2 regulars (Bang Dimas & Raka). *Buku Kasbon*, *Etalase Gorengan*, eggs/SKM/tea, *Kulkas* (cold bottled drinks/ice), and *Token Listrik* (meter + night blackout risk) remain cleanly gated to Slice 2 (they may appear as static dressed props in Slice 1 so the stall feels complete).
- ***Kasbon* model:** Minimal-text **binary icon stamp** (`✓ Boleh` / `✕ Tolak`) directly on the physical *Buku Kasbon* — no dialogue walls. Repayment triggers on a future visit (extra cash + trust boost, or evasive body language when overdue).
- **In-game language:** **Bahasa Indonesia only** for all diegetic micro-prompts, short 2–4 word reactions, and ledger labels (no unnecessary i18n layer in Slice 1).
- **Pointer-Lock First-Person Control:** Click canvas to capture mouse look; `Esc` cleanly pauses game, releases pointer lock, and clears held inputs (prevents stuck keys/drags per `ga-input-controls`).
- **Vertical Slice delivery order:** Build and verify the core **Coffee + Noodle + Sink + LPG + 2 Regular Customers** physical loop *before* expanding into full menu variety, morning wholesale market, frying/gorengan, and multi-day narrative arcs.
- **Persistence:** `localStorage` with schema version, committed only at day/ledger boundaries and safe atomic reward grants (per `ga-save-progression`).

### Additional User-Confirmed Design Calls (Post Builder Check)
- **Active-shift 3D interactions (1A):** Counting change in the cash drawer, stamping *Buku Kasbon*, and checking the `Tab` order clip all stay **in-world 3D under pointer lock with live simulation time** (stoves and kettles keep boiling while you handle money or credit).
- **Wrong/misset order handling (2A):** Slightly off orders (e.g., lukewarm coffee, slightly off sugar, *lodoh* noodles) are **still accepted with lost tip, lower mood, and persistent memory penalty**; only severely ruined items (cold water, raw noodles, or burnt/charred) are **rejected** and must be dumped and remade.
- **Shift duration & run structure (3A):** **~4–5 real-time minutes per night shift** in an **endless progression loop** (keep growing the warkop until bankruptcy or reputation collapse; emergency loan floor prevents single-night unfair soft-locks while repeated failures end the run).

## 6. Gameplay & Full-Physical Systems

### 6.1 Camera & Input Contract (`ga-input-controls`, `ga-camera-feel`)
- `WASD` — Move within the compact stall interior (fixed-timestep movement with clean collision bounds).
- **Mouse Look** — Pointer lock camera with smooth sensitivity setting; subtle bob only while moving (toggleable for reduced motion).
- **Crosshair** — Minimal 4 px center dot that morphs slightly when hovering an interactable object (plus a 1–3 word diegetic tag like `[LMB] Ambil` / `[Tahan LMB] Tuang`).
- **Core Physical Controls (held-action friendly):**
  - `LMB (Tap)` — Pick up focused item / Place held item onto highlighted surface or socket / Toggle discrete switch (stove knob, light, fridge door, cash drawer).
  - `LMB (Hold)` — Perform primary physical tool action while holding/aiming:
    - **Kettle over cup/pot:** tilts kettle, streams hot water, fills liquid level continuously; releasing stops stream immediately. Overfilling spills visible dark puddle on counter (must wipe with cloth).
    - **Spoon over cup:** circles spoon inside cup, dissolving sugar particles and shifting color/foam.
    - **Scoop/Sachet over cup:** pours coffee powder or sugar granules with discrete measurable bursts / held stream.
    - **Sponge over dirty cup in sink:** scrubs foam off; dirt opacity fades to clean glass.
    - **Rag over spill:** wipes counter spill clean.
  - `RMB (Tap / Hold)` — Secondary action: rotate/inspect held item, **drop/toss gently** onto targeted surface, or open sachet/lid; **scroll wheel** adjusts burner flame level (`Off / Low / Med / High`) when aiming at a stove knob (or adjust pouring tilt speed).
  - `E` — Quick contextual interact (take/serve customer order, flip open *kasbon* book, accept cash, pick up/open delivery box).
  - `Q` — Put held item straight into quick-pocket / swap off-hand OR close overlay.
  - `Tab` — Brief glance at the physical **order clip / note** held up (icons only, zero walls of text).
  - `Esc` — Pause & release pointer lock; clears all held keys and active gestures immediately.
- **Input buffering & ownership:** Every tap/hold checks pointer/key ownership on press, cancels cleanly on blur/pause/focus loss, and never double-fires on synthetic click events.

### 6.2 Compact Spatial Layout (`ga-level-design`)
```
        [ Jalan Malam • Hujan • Motor Lewat • Pelanggan Duduk ]
  ┌────────────────────────────────────────────────────────────────┐
  │ [Etalase Gorengan]   [Konter Saji & Rak Gelas]   [Laci/Kasbon] │
  │                                                                │
  │ [Kulkas & Galon]          ( AREA PEMAIN )       [Kompor 2x &   │
  │                           ( WASD + Look )        Ceret/Wajan]  │
  │                                                                │
  │ [Wastafel & Rak]      [Rak Stok Mie/Sachet]     [Tabung LPG]   │
  └────────────────────────────────────────────────────────────────┘
```
- **Sightlines:** Standing at the counter, the player sees customers arriving and their body language directly ahead, hears the stove sizzling to their right, and sees dirty cups piling up behind-left.
- **No blind deadlocks:** Items dropped anywhere clamp inside the stall bounds and bounce gently back onto floor/reachable space.

### 6.3 Core Physical Objects & Continuous State
1. **Kettle (*Ceret*)** — Water volume (`0–100%`), water temperature (`ambient → 100°C`), boils with rising steam & whistling audio when on a lit burner. Must be refilled physically at the **Galon** dispenser when low.
2. **Stove (2 Burners) & LPG 3kg Cylinder** — Each burner has knob (`0–3`), flame color (blue = healthy gas, flickering yellow/short = low LPG), consumes LPG proportionally to flame level. Empty cylinder must be swapped physically from spare LPG stock behind the counter.
3. **Pot (*Panci Mie*) & Serving Bowl (*Mangkok*)** — Pot holds water level + temperature + noodle pack (and egg/seasoning in Slice 2). Noodle doneness advances continuously while submerged in hot water: `Raw → Al Dente (½ Mateng) → Perfect (Pas) → Overcooked (Lodoh)`. Shown via mesh shape/color swelling, foam bubbles, rising steam intensity, and rapid boiling audio (optional subtle diegetic ring while looking at pot). Finished noodles are poured/transferred physically from *panci* into a clean **`mangkok`** before serving; ruined contents can be dumped into the under-counter **`tempat sampah`**.
4. **Glass (*Gelas Belimbing*) & Dirty Return Tray** — Holds coffee powder, sugar scoops, milk, water volume, temperature, stir dissolution (`0–100%`), and cleanliness (`clean / dirty`). Customers slide finished glasses/bowls onto the **dirty return tray** at the counter edge; player physically carries them to the sink to scrub before reuse.
5. **Hanging Sachets & Containers** — Coffee (*kopi tubruk/item*), condensed milk (*SKM*), tea, sugar jar + spoon, instant noodle packs, raw eggs (crackable over pot/pan). Visible physical count depletes as used!
6. **Etalase Gorengan** — Visible tray of fried snacks (bakwan/tempe) grabbed individually with tongs or hand; restocked from kitchen batch/morning prep.
7. **Counter Rag & Spill State** — Overpouring or boiling over creates a visible glossy spill decal that reduces cleanliness reputation until wiped.
8. **Cash Box & Change (*Laci Uang*)** — Customers leave physical banknotes/coins on the counter; player stays in pointer lock (live simulation time!) to collect cash and pick/hand back exact change denominations from the 3D drawer — or flips open the physical **Buku Kasbon** to stamp credit (`✓ Boleh` / `✕ Tolak`).
9. **Morning Supply Box & Phone (*HP Grosir*)** — Between nights (Morning Prep), player opens the diegetic phone/clipboard to order restocks (cheaper wholesale rates vs expensive mid-night emergency order). Boxes arrive outside/by the side rack; player physically carries/opens boxes to refill shelves, fridge, and LPG spare slot.

### 6.4 Scarce Capacity & Real Dilemmas (`ga-game-design`, `ga-economy-balance`)
- Only **2 burners** (later upgradeable/swappable with electric thermos/toaster) share duty between boiling kettle water and cooking noodles/eggs.
- **Scarcity tension:** Boiling kettle water eats gas and burner space; letting noodles sit 10 seconds too long turns them *lodoh*; running out of clean glasses forces a sprint to the sink while customers watch impatiently.
- **Economy loop:**
  - Revenue = cash collected + settled *kasbon* − spilled/ruined dishes − LPG refills − wholesale ingredients − electricity token.
  - Every upgrade clearly changes next decisions (e.g., *Termos Listrik* frees 1 burner from the kettle but drains electricity token; *Gelas Ekstra* delays sink bottlenecks; *Lampu Terang/Radio* boosts night foot traffic & patience).
  - Recovery rule: even after a terrible night, a small emergency loan/basic stock floor prevents unrecoverable soft-lock.

### 6.5 NPC Behavior & Memory (`ga-npc-behavior`, `ga-narrative`)
- **4 Distinct Regular Archetypes** (expandable later):
  1. **Bang Dimas (Ojol):** Impatient, glances at wrist/phone, taps fingers on counter; tips well for fast, hot coffee.
  2. **Raka (Mahasiswa Skripsian):** Patient, stays long, orders noodle + half-sugar coffee, pays late or asks for *kasbon* nicely.
  3. **Pak Hendra (Ronda Malam):** Quiet, picky about noodle doneness (*setengah mateng* exact), brings gossip/hints about tomorrow's weather/rush.
  4. **Dina & Teman (Tongkrongan):** Group order of 2–3 items at once, wants gorengan & varied drinks.
- **Observable Intent (no invisible magic):** Separate customer state machine (`APPROACHING → WAITING_TO_ORDER → OBSERVING_PREP → REACTING_TO_SERVE → DRINKING/EATING → PAYING_OR_KASBON → LEAVING`). Seats/spots are claimed atomically so two NPCs never clip into one stool.
- **Memory & Consequences:** Each regular persists `{trust, lastOrderQuality, owedKasbon, visitCount}`. If yesterday's coffee was cold, today their patience icon starts tighter; if you granted *kasbon* and they paid back, they tip extra or introduce a friend; if you refused *kasbon* harshly or served *lodoh* noodles, their mood shifts next visit.
- **Order Acceptance & Penalties:** Slightly off orders (wrong sugar ratio, lukewarm coffee, *lodoh* noodles) are accepted with zero tip, lower mood, and a negative regular-memory mark for the next night. Severely ruined dishes (cold water, raw noodles, or burnt/charred) are rejected immediately and must be dumped into *tempat sampah* and remade.
- **Minimal-Text Orders:** Orders display as crisp icon bubbles (e.g., `[Kopi] + [½ Sendok Gula]`, `[Mie] + [Api ½] + [Telur]`). Optional ultra-short 2–4 word Bahasa Indonesia reactions only (e.g. `"Mantap, pas!"` / `"Yah, lodoh..."`).

### 6.6 Day Cycle (`ga-level-design`)
1. **Pagi (Prep & Restock — No Timer Pressure):** Check physical shelves/gas/galon, order supplies via diegetic phone, unbox & restock shelves, collect any returning *kasbon*, buy optional upgrades. Press physical **Tutup/Buka Rolling Door / Saklar Lampu** to open the stall.
2. **Sore → Malam (Active Shift — ~4–5 Real-Time Minutes):** Soft start → dinner/ojol rush → rainy late-night peak → quiet cool-down. Rain increases foot traffic and noodle demand.
3. **Tutup Buku (Ledger Summary):** Concise numeric icon ledger (Income, Expense, Wasted, Kasbon delta, Stars/Reputation), auto-save at committed boundary. Runs endlessly across days until bankruptcy or reputation collapse (game over with instant restart).

## 7. Art Direction, Lighting & Audio

### Visual Hierarchy (`ga-art-direction`, `ga-threejs`)
- **3-Value Rule:** Background night street/tarpaulin stays dark-cool (`#10192b`–`#21324d`); wooden cart & counters sit in mid warm-brown (`#4d311c`–`#7a4e2c`); **interactive tools, glasses, food, cash, and active order cues** carry the sharpest silhouette, lightest value, and warm specular highlights.
- **Lighting Budget (iGPU friendly):**
  - 1 warm key `PointLight` (no real-time shadow map, or optional single baked/low-res soft shadow toggle in Settings).
  - 1 `HemisphereLight` (cool night sky / warm ground bounce).
  - 1 directional subtle rim/fill for silhouette separation (cheap, no shadows).
  - Emissive materials for tungsten bulb, burner flames, passing motorcycle headlights, and phone screen.
  - Lightweight linear/exponential fog tinted cool slate to blend street edges cleanly.
- **Blender Asset Pipeline (`.glb`):**
  - Dedicated Python generator script(s) under `tools/blender/` run headlessly via `blender --background --python ...` so every asset is **versioned, reproducible, beveled, properly pivoted at base contact point, UV/material-clean, and exported as compressed/lightweight `.glb`** into `public/models/`.
  - Target asset list (Slice 1 core):
    - Stall structure: wooden counter/cart frame, hanging blue tarpaulin awning, corrugated metal backdrop, tungsten bulb + cord, shelves, stool benches, street curb.
    - Appliances & utilities: 2-burner stainless stove + turning knobs, aluminum kettle (*ceret*) with spout/handle, boiling pot (*panci*) with handles, 3kg green LPG cylinder, blue *galon* + dispenser stand, sink basin + faucet + dish drying rack.
    - Consumables & tools: *gelas belimbing* (transparent clean + dirty variant), *mangkok* (serving bowl, clean + dirty variant), metal spoon, sugar jar, coffee sachet strip, instant noodle pack, under-counter *tempat sampah* (trash bucket), dirty return tray, raw egg tray, frying plate/etalase glass box + *gorengan* meshes, wiping rag, blue *kasbon* book, cash drawer + banknotes/coins.
    - Characters: stylized low-poly customer base rig with swappable outfits/accessories (green ojol helmet & jacket, hoodie + glasses, cap/sarung for ronda) with simple pose/bob animation.
- **Accessibility (`ga-accessibility`):** Status cues never rely on color alone — noodle doneness, gas level, and patience pair shape/size/motion/audio cues with color. Includes mute toggle, reduced-motion toggle (disables head-bob/sway/rain intensity), and adjustable mouse sensitivity.

### Procedural Web Audio (`ga-audio`)
- Zero external copyright-risk audio dependencies: clean Web Audio API synthesizer unlocked on first user gesture.
- Distinct frequency bands so urgent warnings never drown in ambient bed:
  - Ambient bed (low-pass): soft night crickets / rain hiss / occasional distant vehicle pass.
  - Discrete contact cues: ceramic/glass clink on counter, wooden pick-up thud, stove piezo *klik-tek!* spark, coin chime, book page flip.
  - Continuous state-mapped cues: water pouring pitch rises as glass fills; kettle whistle grows as temp nears 100°C; boiling bubble rate tracks noodle doneness; sponge scrub rhythm; sizzling gas flame hum.
- Voice-capped and edge-triggered so no frame-spam distortion occurs.

## 8. Technical Architecture

```
restaurant-game/
├── tools/
│   └── blender/
│       └── build_assets.py         # Headless Blender script → exports .glb models
├── public/
│   └── models/                     # Exported lightweight stylized .glb files
├── src/
│   ├── main.tsx
│   ├── App.tsx                     # Fullscreen viewport + minimal React/Tailwind HUD overlay
│   ├── game/
│   │   ├── engine.ts               # Fixed-timestep loop, Three.js scene/camera/renderer
│   │   ├── input.ts                # Pointer lock, buffered tap/hold actions, focus cleanup
│   │   ├── physics.ts              # Hand spring-rig, tilt/pour, AABB/socket placement & bounds
│   │   ├── audio.ts                # Web Audio procedural SFX & ambient mixer
│   │   ├── assets.ts               # GLTFLoader cache & fallback safety
│   │   ├── state.ts                # Pure simulation state (stations, items, economy, NPCs, save)
│   │   ├── entities/               # Stall builder, appliances, consumables, NPC state machine
│   │   └── save.ts                 # Versioned localStorage persistence at committed boundaries
│   └── ui/
│       ├── CrosshairPrompt.tsx     # Minimal center dot + tiny contextual action badge
│       ├── OrderBubble.tsx         # Icon-only floating/projected order cues
│       ├── PauseOverlay.tsx        # Compact desktop-style pause (sensitivity, audio, reduced motion)
│       ├── MarketPhone.tsx         # Diegetic morning restock / upgrade phone overlay
│       └── ClosingLedger.tsx       # Compact icon-first end-of-night summary
└── docs/superpowers/specs/
```

- **State boundary:** Simulation runs inside pure TS modules with fixed `1/60 s` ticks (clamped `dt`), decoupled from React renders. React HUD receives throttled snapshots (e.g., 10–15 Hz or on discrete change) so UI never triggers frame spikes.
- **Performance rules (`ga-performance`):**
  - `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))`
  - `antialias: true` (lightweight toggle off in Low graphics setting inside Pause)
  - Shared materials & geometries; instanced rain streaks / repeated props.
  - Proper geometry/material/audio disposal on unmount/restart.

## 9. Phased Vertical Slices

To ensure every step is genuinely playable, fun, and visually polished before adding breadth:

1. **Slice 1 — Core Physical Warkop (First Playable)**
   - Blender `.glb` asset pipeline for stall, counter, bulb, stove, LPG, kettle, pot, glass, spoon, sugar/coffee/noodle packs, sink, galon, *kasbon* book, and 2 customer archetypes.
   - Fullscreen pointer-lock 1st-person controller (`WASD` + look + tap/hold `LMB`/`RMB`/`E` + scroll flame knob).
   - Complete physical loop for **Kopi Item** (sachet + sugar + pour hot water from boiled kettle + stir + serve) & **Mie Rebus** (fill pot + boil + noodle + doneness + pour into *mangkok* + serve) + **Trash dump (*tempat sampah*)** + **Dirty return tray → Sink washing** + **Counter spill wipe** + **3D Cash/change collection** + **Audio cues**.
   - 1 complete ~4–5 min night shift → Closing Ledger (endless day loop with game-over check).
2. **Slice 2 — Full Simulator Economy & Morning Prep**
   - Morning *HP Grosir* wholesale ordering, physical delivery box carry/unbox/restock, spare LPG cylinder swap, *Token Listrik* (meter + night blackout risk), *Kulkas* cold bottled drinks/ice, *Etalase Gorengan* frying & tongs/grab, eggs/SKM/tea, and *Buku Kasbon* binary icon stamp (`✓ Boleh` / `✕ Tolak`).
3. **Slice 3 — Regulars, Memory, Atmosphere & Polish**
   - All 4 regular archetypes with multi-day memory & mood reactivity, rain/weather pacing, passing motorcycle lights, upgrades (*Termos Listrik*, *Gelas Ekstra*, *Radio/Speaker*), save migration checks, reduced-motion & low-spec graphics presets.

## 10. Verification & Acceptance Criteria

- **Visual & feel:** Fullscreen `100vw × 100vh` with zero navbar/header; unmistakable warm-bulb-vs-cool-night warkop mood; Blender `.glb` silhouettes clearly readable at play distance even in grayscale.
- **Controls & physics:** Pick up → carry → pour (hold tilt) → stir → place on socket/counter → drop & recover → wash in sink all work without objects vanishing through floor/walls or stuck keys on `Esc`/blur.
- **Minimal text:** Player can read an order, boil noodles to *Pas*, gauge LPG, and see dirty cup backlog without reading paragraph text.
- **Performance:** Smooth playable frame rate on integrated graphics (low draw-call count, no post-processing, DPR capped, verified with frame-time check).
- **Economy & save:** Closing stock reconciles `opening + bought - used - wasted`; reloading at day boundary does not duplicate cash or *kasbon*.
- **Build & runtime checks:** `npm run build` succeeds cleanly; headless/browser verification confirms zero console errors, zero missing `.glb` loads, and responsive interactive flow.

## 11. Left to the Builder

- Exact polygon counts, vertex color vs mini-atlas UV splits, and material hex tweaks inside Blender.
- Exact spring stiffness/damping constants for the hand carry rig and tilt angles.
- Exact procedural Web Audio filter/envelope parameters for kettle whistle, boiling, and clinks.
- Specific visual icon SVG designs for order bubbles and ledger metrics.
- Exact starting cash, ingredient unit prices, and tip curves (calibrated during Slice 1/2 playtesting so break-even and recovery feel fair).

