import * as THREE from 'three';
import { loadWarkopAssets, type AssetBank } from './assets';
import { createAudioEngine } from './audio';
import { createInputController } from './input';
import { collectCustomerPayment, serveActiveCustomer, stepNpcs } from './npc';
import {
  clampPlayerPosition,
  computePourTransfer,
  createStallSockets,
  resolveDropPlacement,
  stepHandSpring,
  type SocketDef,
} from './physics';
import { hasExistingSave, loadSave, saveProgress } from './save';
import { buildWarkopScene, type WarkopSceneRefs } from './sceneBuilder';
import { createWarkopTextures } from './textures';
import {
  assignVesselToBurner,
  commitDayLedger,
  createInitialState,
  evaluateCoffeeOrder,
  evaluateNoodleOrder,
  formatShiftClock,
  stepSimulation,
  swapSpareLpg,
} from './state';
import {
  AMBIENT_TEMP,
  COFFEE_PRICE,
  NOODLE_PRICE,
  type GameState,
  type HudSnapshot,
  type ItemKind,
  type ProjectedBubble,
  type SettingsState,
  type ShiftPhase,
  type WorldItem,
} from './types';

export interface WarkopEngine {
  startNewOrContinue(continueSave: boolean): void;
  resume(): void;
  pause(): void;
  restartNight(): void;
  nextNight(): void;
  toggleMute(): void;
  updateSettings(partial: Partial<SettingsState>): void;
  selectChangeAmount(amount: number): void;
  payCustomer(seatIndex: 0 | 1): void;
  dispose(): void;
}

const ITEM_LABELS: Record<ItemKind, string> = {
  kettle: 'Ceret Air',
  pot: 'Panci Mie',
  glass: 'Gelas',
  bowl: 'Mangkok',
  spoon: 'Sendok',
  rag: 'Kain Lap',
  sponge: 'Spons',
  sugar_jar: 'Toples Gula',
  coffee_sachet: 'Sachet Kopi',
  noodle_pack: 'Bungkus Mie',
  lpg_spare: 'Gas LPG',
};

export function createWarkopEngine(
  container: HTMLElement,
  onSnapshot: (snap: HudSnapshot) => void,
): WarkopEngine {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const textures = createWarkopTextures(renderer);

  const camera = new THREE.PerspectiveCamera(
    64,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.08,
    40,
  );
  camera.position.set(0, 1.58, 0.14);
  let yaw = 0;
  let pitch = -0.14;

  const settings: SettingsState = {
    muted: false,
    reducedMotion:
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    graphicsLow: false,
    sensitivity: 1.0,
  };

  let state: GameState = createInitialState(loadSave());
  let sockets: SocketDef[] = createStallSockets();
  const audio = createAudioEngine();
  const input = createInputController(renderer.domElement);
  input.attach();

  let assets: AssetBank | null = null;
  let sceneRefs: WarkopSceneRefs | null = null;
  let heldItemId: string | null = null;
  const homeByItem = new Map<string, { pos: { x: number; y: number; z: number }; socketId: string | null }>();
  let handPos = { x: 0.28, y: -0.24, z: -0.52 };
  let handVel = { x: 0, y: 0, z: 0 };
  let activePrompt: string | null = null;
  let activeHoldProg: number | null = null;
  let orderClipOpen = false;
  let activeNotice: string | null = null;
  let noticeTimer = 0;
  let rafId = 0;
  let lastTime = performance.now();
  let accumulator = 0;
  let simTime = 0;
  let hudAccum = 0;
  let disposed = false;

  const raycaster = new THREE.Raycaster();
  const centerNdc = new THREE.Vector2(0, 0);
  const tmpVec = new THREE.Vector3();

  function setNotice(msg: string) {
    activeNotice = msg;
    noticeTimer = 2.4;
  }

  function releaseLock() {
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  function requestLock() {
    try {
      renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore environments blocking pointer lock
    }
  }

  function syncBurnerSocketFromItem(itemId: string, nextSocket: string | null) {
    if (nextSocket === 'burner_0') assignVesselToBurner(state, 0, itemId);
    else if (nextSocket === 'burner_1') assignVesselToBurner(state, 1, itemId);
    else {
      if (state.burners[0].vesselId === itemId) assignVesselToBurner(state, 0, null);
      if (state.burners[1].vesselId === itemId) assignVesselToBurner(state, 1, null);
    }
  }

  function pickUpItem(item: WorldItem) {
    if (heldItemId !== null) return;
    if (item.socketId) {
      const sock = sockets.find((s) => s.id === item.socketId);
      if (sock && sock.occupiedBy === item.id) sock.occupiedBy = null;
      syncBurnerSocketFromItem(item.id, null);
      item.socketId = null;
    }
    heldItemId = item.id;
    audio.playCue(item.kind === 'glass' || item.kind === 'bowl' ? 'clink_glass' : 'pickup');
  }

  function dropHeldItem(targetWorldPos: THREE.Vector3 | null, preferHome = false) {
    if (!heldItemId) return;
    const item = state.items.find((i) => i.id === heldItemId);
    if (!item) {
      heldItemId = null;
      return;
    }

    let placement;
    const home = homeByItem.get(item.id);
    if (preferHome && home) {
      const homeSock = home.socketId ? sockets.find((s) => s.id === home.socketId) : null;
      if (homeSock && homeSock.occupiedBy === null) {
        placement = { position: { ...homeSock.position }, socketId: homeSock.id };
      } else {
        placement = resolveDropPlacement(home.pos, item.kind, sockets);
      }
    } else if (targetWorldPos) {
      placement = resolveDropPlacement(
        { x: targetWorldPos.x, y: targetWorldPos.y, z: targetWorldPos.z },
        item.kind,
        sockets,
      );
    } else if (home) {
      placement = resolveDropPlacement(home.pos, item.kind, sockets);
    } else {
      placement = resolveDropPlacement({ x: 0, y: 0.91, z: -0.78 }, item.kind, sockets);
    }

    item.position = placement.position;
    item.socketId = placement.socketId;
    if (placement.socketId) {
      const sock = sockets.find((s) => s.id === placement.socketId);
      if (sock) sock.occupiedBy = item.id;
      syncBurnerSocketFromItem(item.id, placement.socketId);
    }
    const vis = sceneRefs?.itemVisuals.get(item.id);
    if (vis) {
      vis.group.position.set(item.position.x, item.position.y, item.position.z);
      vis.group.rotation.set(0, 0, 0);
    }
    handVel = { x: 0, y: 0, z: 0 };
    audio.playCue(item.kind === 'glass' || item.kind === 'bowl' ? 'clink_glass' : 'place_wood');
    heldItemId = null;
  }

  function addSpill(x: number, z: number) {
    if (state.spills.length >= 6) return;
    state.spills.push({
      id: `spill_${state.nextEntitySeq++}`,
      x: Math.max(-0.6, Math.min(0.6, x)),
      z: Math.max(-0.98, Math.min(-0.66, z)),
      severity: 1.0,
    });
    audio.playCue('spill');
  }

  function rebuildSceneForState() {
    if (!assets) return;
    if (sceneRefs) sceneRefs.dispose();
    sceneRefs = buildWarkopScene(assets, state, textures);
    heldItemId = null;
    sockets = createStallSockets();
    homeByItem.clear();
    for (const it of state.items) {
      homeByItem.set(it.id, { pos: { ...it.position }, socketId: it.socketId });
    }
  }

  input.onEscape = () => {
    if (state.phase === 'playing') {
      state.phase = 'paused';
      input.setActive(false);
      releaseLock();
      emitSnapshot();
    } else if (state.phase === 'paused') {
      engine.resume();
    }
  };

  function getDropTargetPoint(hitPoint: THREE.Vector3 | null): THREE.Vector3 {
    if (hitPoint) {
      return hitPoint.clone();
    }
    // Intersect crosshair ray with counter-height plane (y = 0.91) so dropping onto open counter lands cleanly
    raycaster.setFromCamera(centerNdc, camera);
    const counterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.91);
    const planeHit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(counterPlane, planeHit)) {
      const dist = planeHit.distanceTo(camera.position);
      if (dist > 0.25 && dist < 2.2) {
        return planeHit;
      }
    }
    return tmpVec
      .set(camera.position.x, 0.91, camera.position.z)
      .add(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(0.85))
      .clone();
  }

  function getAimHit(): { obj: THREE.Object3D; point: THREE.Vector3 } | null {
    if (!sceneRefs) return null;
    raycaster.setFromCamera(centerNdc, camera);
    raycaster.far = 2.7;
    const targets = [...sceneRefs.interactables, ...sceneRefs.spillGroup.children];
    const hits = raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      if (hit.object.userData?.interactType) {
        if (heldItemId && hit.object.userData.itemId === heldItemId) continue;
        return { obj: hit.object, point: hit.point };
      }
    }
    return null;
  }

  function handleFixedTick(dt: number) {
    simTime += dt;
    if (noticeTimer > 0) {
      noticeTimer -= dt;
      if (noticeTimer <= 0) activeNotice = null;
    }

    const inp = input.consumeFrame();
    orderClipOpen = state.phase === 'playing' && inp.orderClipHeld;

    // Update look & subtle movement on playing
    if (state.phase === 'playing') {
      const lookScale = 0.0022 * settings.sensitivity;
      yaw -= inp.lookDX * lookScale;
      pitch = Math.max(-0.85, Math.min(0.62, pitch - inp.lookDY * lookScale));

      const speed = 1.95;
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const move = new THREE.Vector3()
        .addScaledVector(forward, -inp.moveZ)
        .addScaledVector(right, inp.moveX);
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(speed * dt);
        const clamped = clampPlayerPosition({ x: camera.position.x + move.x, z: camera.position.z + move.z });
        camera.position.x = clamped.x;
        camera.position.z = clamped.z;
        const bob = settings.reducedMotion ? 0 : Math.sin(simTime * 11) * 0.018;
        camera.position.y = 1.58 + bob;
      } else {
        camera.position.y += (1.58 - camera.position.y) * Math.min(1, dt * 10);
      }

      camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      // Simulation & NPCs
      stepSimulation(state, dt);
      const events = stepNpcs(state, dt);
      for (const ev of events) {
        if (ev.type === 'arrived') {
          audio.playCue('bell_arrive');
        } else if (ev.type === 'returned_vessel') {
          setNotice('Gelas kotor di nampan');
        }
      }

      // Check shift end auto-save (stepSimulation may transition phase -> 'ledger' | 'gameover')
      const afterPhase = state.phase as ShiftPhase;
      if (afterPhase === 'ledger' || afterPhase === 'gameover') {
        const committed = commitDayLedger(state, state.dayId);
        saveProgress(committed);
        input.setActive(false);
        releaseLock();
      }
    } else if (state.phase === 'title') {
      // Gentle atmospheric idle pan on live 3D warkop title screen
      camera.position.set(Math.sin(simTime * 0.18) * 0.18, 1.56, 0.24);
      camera.lookAt(0, 1.24, -1.25);
    }

    // --- Physical Interaction & Prompt ---
    activePrompt = null;
    activeHoldProg = null;
    let pouringFlow = 0;
    let scrubbing = 0;
    let handTarget = { x: 0.28, y: -0.24, z: -0.5 };
    let targetTiltX = 0;
    let targetTiltZ = 0;

    if (sceneRefs) sceneRefs.streamLine.visible = false;

    if (state.phase === 'playing' && sceneRefs) {
      const heldItem = heldItemId ? state.items.find((i) => i.id === heldItemId) ?? null : null;
      const aim = getAimHit();
      const ud = aim?.obj.userData ?? {};

      // Q returns straight to home spot; RMB drops onto targeted socket/counter (or home if open air)
      if (inp.quickSwapBuffered && heldItem) {
        dropHeldItem(null, true);
      } else if (inp.rmbTapBuffered && heldItem) {
        const dropPt = aim?.point ? aim.point.clone() : getDropTargetPoint(null);
        dropHeldItem(dropPt, false);
      }

      if (aim) {
        if (ud.interactType === 'burner_knob') {
          const bIdx = ud.burnerIndex as 0 | 1;
          const br = state.burners[bIdx];
          if ((heldItem?.kind === 'kettle' || heldItem?.kind === 'pot') && br.vesselId === null) {
            activePrompt = `[LMB / RMB] Taruh ${ITEM_LABELS[heldItem.kind]} di Tungku ${bIdx + 1}`;
            if (inp.lmbTapBuffered) {
              dropHeldItem(aim.point);
            }
          } else {
            activePrompt = `[LMB / Scroll] Api ${br.knob}/3`;
            if (inp.lmbTapBuffered && !heldItem) {
              br.knob = ((br.knob + 1) % 4) as 0 | 1 | 2 | 3;
              audio.playCue('stove_click');
            } else if (inp.wheelDelta !== 0) {
              br.knob = Math.max(0, Math.min(3, br.knob + inp.wheelDelta)) as 0 | 1 | 2 | 3;
              audio.playCue('stove_click');
            }
          }
        } else if (ud.interactType === 'lpg_tank') {
          activePrompt = `[E] Tukar Gas (${Math.round(state.lpg)}%)`;
          if (inp.interactBuffered && swapSpareLpg(state)) {
            audio.playCue('swap_lpg');
            setNotice('Gas LPG ditukar!');
          }
        } else if (ud.interactType === 'cash_drawer') {
          activePrompt = state.cashDrawerOpen ? '[E] Tutup Laci' : '[E] Buka Laci Uang';
          if (inp.interactBuffered || (inp.lmbTapBuffered && !heldItem)) {
            state.cashDrawerOpen = !state.cashDrawerOpen;
            audio.playCue('place_wood');
          }
        } else if (ud.interactType === 'sachet_source') {
          activePrompt = '[LMB] Ambil Sachet Kopi';
          if (inp.lmbTapBuffered && !heldItem) {
            const s = state.items.find((i) => i.kind === 'coffee_sachet');
            if (s) pickUpItem(s);
          }
        } else if (ud.interactType === 'noodle_source') {
          activePrompt = '[LMB] Ambil Bungkus Mie';
          if (inp.lmbTapBuffered && !heldItem) {
            const n = state.items.find((i) => i.kind === 'noodle_pack');
            if (n) pickUpItem(n);
          }
        } else if (ud.interactType === 'galon_tap') {
          if (heldItem?.kettle || heldItem?.pot) {
            activePrompt = '[Tahan LMB] Isi Air Galon';
            if (inp.lmbHeld) {
              const targetV = heldItem.kettle ?? heldItem.pot!;
              targetV.waterVol = Math.min(100, targetV.waterVol + 34 * dt);
              targetV.waterTemp = Math.max(AMBIENT_TEMP, targetV.waterTemp - 4 * dt);
              state.galonWater = Math.max(0, state.galonWater - 5 * dt);
              pouringFlow = 0.8;
              activeHoldProg = targetV.waterVol / 100;
            }
          } else {
            activePrompt = 'Galon Air (bawa ceret/panci)';
          }
        } else if (ud.interactType === 'trash_bucket') {
          if (heldItem?.glass || heldItem?.bowl || heldItem?.pot) {
            activePrompt = '[E] Buang Isi';
            if (inp.interactBuffered) {
              if (heldItem.glass) {
                heldItem.glass.waterVol = 0;
                heldItem.glass.coffeeScoops = 0;
                heldItem.glass.sugarScoops = 0;
                heldItem.glass.stirProgress = 0;
              }
              if (heldItem.bowl) {
                heldItem.bowl.hasNoodle = false;
                heldItem.bowl.waterVol = 0;
              }
              if (heldItem.pot) {
                heldItem.pot.hasNoodle = false;
                heldItem.pot.noodleProgress = 0;
                heldItem.pot.noodleStage = 'raw';
                heldItem.pot.waterVol = 0;
              }
              state.wastedCount += 1;
              audio.playCue('spill');
              setNotice('Isi dibuang');
            }
          }
        } else if (ud.interactType === 'spill' && heldItem?.kind === 'rag') {
          activePrompt = '[Tahan LMB] Lap Tumpahan';
          if (inp.lmbHeld) {
            const sp = state.spills.find((x) => x.id === ud.spillId);
            if (sp) {
              sp.severity -= 0.9 * dt;
              scrubbing = 0.7;
              handTarget = { x: 0.2 + Math.sin(simTime * 16) * 0.1, y: -0.22, z: -0.5 };
              activeHoldProg = 1 - Math.max(0, sp.severity);
              if (sp.severity <= 0) {
                state.spills = state.spills.filter((x) => x.id !== sp.id);
                setNotice('Konter bersih');
              }
            }
          }
        } else if (ud.interactType === 'serve_zone' || ud.interactType === 'customer') {
          const seat = ud.seatIndex as 0 | 1;
          const cust = state.activeCustomers.find((c) => c.seatIndex === seat && c.phase !== 'leaving');
          if (cust) {
            if (cust.phase === 'paying') {
              activePrompt = `[E] Terima Bayar (Kembali Rp ${cust.expectedChange.toLocaleString('id-ID')})`;
              if (inp.interactBuffered) {
                state.cashDrawerOpen = true;
                setNotice('Pilih kembalian di laci');
              }
            } else if (heldItem?.glass) {
              activePrompt = `[E] Sajikan Kopi → ${cust.name}`;
              if (inp.interactBuffered) {
                const idx = cust.order.items.findIndex(
                  (it, i) => it.kind === 'kopi_item' && !cust.fulfilledItemIndices.includes(i),
                );
                if (idx >= 0) {
                  const target = cust.order.items[idx];
                  if (target.kind === 'kopi_item') {
                    const ev = evaluateCoffeeOrder(heldItem.glass, target);
                    serveActiveCustomer(state, seat, ev, COFFEE_PRICE, heldItem.id, idx);
                    heldItemId = null;
                    audio.playCue(ev.accepted ? 'serve_ok' : 'serve_bad');
                    setNotice(ev.reaction);
                  }
                }
              }
            } else if (heldItem?.bowl) {
              activePrompt = `[E] Sajikan Mie → ${cust.name}`;
              if (inp.interactBuffered) {
                const idx = cust.order.items.findIndex(
                  (it, i) => it.kind === 'mie_rebus' && !cust.fulfilledItemIndices.includes(i),
                );
                if (idx >= 0) {
                  const target = cust.order.items[idx];
                  if (target.kind === 'mie_rebus') {
                    const ev = evaluateNoodleOrder(heldItem.bowl, target);
                    serveActiveCustomer(state, seat, ev, NOODLE_PRICE, heldItem.id, idx);
                    heldItemId = null;
                    audio.playCue(ev.accepted ? 'serve_ok' : 'serve_bad');
                    setNotice(ev.reaction);
                  }
                }
              }
            } else if (cust.phase === 'waiting_order') {
              activePrompt = `[E] Catat Pesanan ${cust.name}`;
              if (inp.interactBuffered) {
                cust.orderTaken = true;
                cust.phase = 'observing_prep';
                cust.patience = Math.min(cust.maxPatience, cust.patience + 10);
                audio.playCue('pickup');
                setNotice(`Pesanan ${cust.name} dicatat`);
              }
            }
          }
        } else if (ud.interactType === 'item') {
          const targetItem = state.items.find((i) => i.id === ud.itemId);
          if (targetItem) {
            if (!heldItem) {
              const extra = targetItem.pot?.hasNoodle
                ? ` (${targetItem.pot.noodleStage})`
                : targetItem.glass?.dirty
                  ? ' (Kotor)'
                  : '';
              activePrompt = `[LMB] Ambil ${ITEM_LABELS[targetItem.kind]}${extra}`;
              if (inp.lmbTapBuffered) pickUpItem(targetItem);
            } else if (heldItem.kettle && targetItem.glass) {
              activePrompt = `[Tahan LMB] Tuang Air (${Math.round(targetItem.glass.waterVol)}%)`;
              if (inp.lmbHeld) {
                targetTiltZ = 0.95;
                const tr = computePourTransfer(1, heldItem.kettle.waterVol, targetItem.glass.waterVol, dt, 34);
                heldItem.kettle.waterVol = tr.sourceVolume;
                targetItem.glass.waterVol = tr.targetVolume;
                targetItem.glass.waterTemp = heldItem.kettle.waterTemp;
                if (tr.overflow > 0.25) addSpill(targetItem.position.x, targetItem.position.z);
                pouringFlow = tr.poured > 0 ? 1 : 0;
                activeHoldProg = targetItem.glass.waterVol / 100;
                sceneRefs.streamLine.visible = tr.poured > 0;
                sceneRefs.streamLine.position.set(targetItem.position.x, targetItem.position.y + 0.16, targetItem.position.z);
              }
            } else if (heldItem.kettle && targetItem.pot) {
              activePrompt = `[Tahan LMB] Isi Panci (${Math.round(targetItem.pot.waterVol)}%)`;
              if (inp.lmbHeld) {
                targetTiltZ = 0.95;
                const tr = computePourTransfer(1, heldItem.kettle.waterVol, targetItem.pot.waterVol, dt, 38);
                heldItem.kettle.waterVol = tr.sourceVolume;
                targetItem.pot.waterVol = tr.targetVolume;
                targetItem.pot.waterTemp = Math.max(targetItem.pot.waterTemp, heldItem.kettle.waterTemp * 0.85);
                pouringFlow = tr.poured > 0 ? 1 : 0;
                activeHoldProg = targetItem.pot.waterVol / 100;
              }
            } else if (heldItem.kind === 'coffee_sachet' && targetItem.glass) {
              activePrompt = `[LMB] Tuang Kopi (${targetItem.glass.coffeeScoops})`;
              if (inp.lmbTapBuffered) {
                targetItem.glass.coffeeScoops += 1;
                audio.playCue('scoop');
              }
            } else if (heldItem.kind === 'sugar_jar' && targetItem.glass) {
              activePrompt = `[LMB] Tambah Gula (${targetItem.glass.sugarScoops})`;
              if (inp.lmbTapBuffered) {
                targetItem.glass.sugarScoops = Math.min(3, targetItem.glass.sugarScoops + 1);
                audio.playCue('scoop');
              }
            } else if (heldItem.kind === 'spoon' && targetItem.glass) {
              activePrompt = `[Tahan LMB] Aduk (${Math.round(targetItem.glass.stirProgress)}%)`;
              if (inp.lmbHeld) {
                targetItem.glass.stirProgress = Math.min(100, targetItem.glass.stirProgress + 62 * dt);
                handTarget = {
                  x: 0.14 + Math.cos(simTime * 15) * 0.06,
                  y: -0.22,
                  z: -0.46 + Math.sin(simTime * 15) * 0.06,
                };
                activeHoldProg = targetItem.glass.stirProgress / 100;
              }
            } else if (heldItem.kind === 'noodle_pack' && targetItem.pot) {
              activePrompt = targetItem.pot.hasNoodle ? 'Sudah ada mie' : '[LMB] Masukkan Mie';
              if (inp.lmbTapBuffered && !targetItem.pot.hasNoodle) {
                targetItem.pot.hasNoodle = true;
                targetItem.pot.noodleProgress = 0;
                targetItem.pot.noodleStage = 'raw';
                audio.playCue('scoop');
                setNotice('Mie masuk panci!');
              }
            } else if (heldItem.pot && targetItem.bowl) {
              activePrompt = heldItem.pot.hasNoodle
                ? `[Tahan LMB] Tuang Mie → Mangkok`
                : 'Panci kosong';
              if (inp.lmbHeld && heldItem.pot.hasNoodle && !targetItem.bowl.dirty) {
                targetTiltX = -0.85;
                targetItem.bowl.hasNoodle = true;
                targetItem.bowl.noodleStage = heldItem.pot.noodleStage;
                targetItem.bowl.waterVol = Math.min(85, heldItem.pot.waterVol);
                targetItem.bowl.waterTemp = heldItem.pot.waterTemp;
                heldItem.pot.hasNoodle = false;
                heldItem.pot.noodleProgress = 0;
                heldItem.pot.noodleStage = 'raw';
                audio.playCue('scoop');
                setNotice(`Mie dituang (${targetItem.bowl.noodleStage})`);
              }
            } else if (heldItem.kind === 'sponge' && (targetItem.glass?.dirty || targetItem.bowl?.dirty)) {
              const vessel = targetItem.glass ?? targetItem.bowl!;
              activePrompt = `[Tahan LMB] Gosok Sabun (${Math.round(vessel.cleanProgress)}%)`;
              if (inp.lmbHeld) {
                vessel.cleanProgress = Math.min(100, vessel.cleanProgress + 68 * dt);
                scrubbing = 1;
                handTarget = { x: 0.2 + Math.sin(simTime * 18) * 0.08, y: -0.22, z: -0.48 };
                activeHoldProg = vessel.cleanProgress / 100;
                if (vessel.cleanProgress >= 100) {
                  vessel.dirty = false;
                  vessel.cleanProgress = 0;
                  audio.playCue('clink_glass');
                  setNotice('Bersih mengkilap!');
                }
              }
            }
          }
        }
      } else if (heldItem) {
        activePrompt = `[RMB] Taruh • [Q] Balikin ${ITEM_LABELS[heldItem.kind]}`;
      }

      // Refresh heldItem AFTER any drop/serve/swap this tick so dropped items are never overwritten back into hand!
      const activeHeld = heldItemId ? state.items.find((i) => i.id === heldItemId) ?? null : null;
      const sp = stepHandSpring(handPos, handTarget, handVel, dt, 180, 22);
      handPos = sp.pos;
      handVel = sp.vel;
      if (activeHeld) {
        const vis = sceneRefs.itemVisuals.get(activeHeld.id);
        if (vis) {
          const worldHand = new THREE.Vector3(handPos.x, handPos.y, handPos.z).applyQuaternion(camera.quaternion).add(camera.position);
          vis.group.position.copy(worldHand);
          vis.group.rotation.set(
            camera.rotation.x + targetTiltX,
            camera.rotation.y,
            targetTiltZ,
          );
          activeHeld.position = { x: worldHand.x, y: worldHand.y, z: worldHand.z };
        }
      }
    }

    // Audio continuous beds
    const kettle = state.items.find((i) => i.kettle)?.kettle;
    const pot = state.items.find((i) => i.pot)?.pot;
    const flameAvg = (state.burners[0].knob + state.burners[1].knob) / 6;
    audio.updateContinuous({
      kettleTemp01: kettle ? (kettle.waterTemp - 24) / 76 : 0,
      boilingIntensity01: pot && pot.waterVol > 5 && pot.waterTemp > 75 ? (pot.waterTemp - 75) / 25 : 0,
      pouringFlow01: pouringFlow,
      scrubbing01: scrubbing,
      flameLevel01: state.lpg > 0 ? flameAvg : 0,
      rainIntensity01: state.phase === 'playing' || state.phase === 'title' ? 0.65 : 0.2,
    });

    sceneRefs?.updateDynamic(state, simTime, dt, settings.reducedMotion, heldItemId);
  }

  function projectBubbles(): ProjectedBubble[] {
    if (!sceneRefs || state.phase !== 'playing') return [];
    const w = container.clientWidth;
    const h = container.clientHeight;
    return state.activeCustomers
      .filter((c) => c.phase !== 'leaving')
      .map((c) => {
        const mesh = c.id === 'dimas' ? sceneRefs!.customerMeshes[0] : sceneRefs!.customerMeshes[1];
        const anchor = new THREE.Vector3(mesh.position.x, mesh.position.y + 1.48, mesh.position.z);
        anchor.project(camera);
        const visible = anchor.z > -1 && anchor.z < 1 && anchor.x > -1.05 && anchor.x < 1.05;
        return {
          seatIndex: c.seatIndex,
          instanceId: c.instanceId,
          name: c.name,
          x: (anchor.x * 0.5 + 0.5) * w,
          y: (-anchor.y * 0.5 + 0.5) * h,
          visible,
          patience01: Math.max(0, Math.min(1, c.patience / c.maxPatience)),
          phase: c.phase,
          items: c.order.items,
          fulfilledIndices: c.fulfilledItemIndices,
          reaction: c.reaction,
          owedAmount: c.owedAmount,
          paidCash: c.paidCash,
          expectedChange: c.expectedChange,
        };
      });
  }

  function emitSnapshot() {
    const heldItem = heldItemId ? state.items.find((i) => i.id === heldItemId) ?? null : null;
    onSnapshot({
      phase: state.phase,
      day: state.day,
      clockText: formatShiftClock(state.shiftElapsed, state.shiftDuration),
      shiftProgress01: state.shiftElapsed / state.shiftDuration,
      cash: state.cash,
      lpg: Math.round(state.lpg),
      reputation: Number(state.reputation.toFixed(1)),
      heldLabel: heldItem ? ITEM_LABELS[heldItem.kind] : null,
      heldKind: heldItem?.kind ?? null,
      promptText: activePrompt,
      holdProgress01: activeHoldProg,
      orderClipOpen,
      drawerOpen: state.cashDrawerOpen,
      selectedChange: state.selectedChange,
      muted: settings.muted,
      pointerLocked: document.pointerLockElement === renderer.domElement,
      bubbles: projectBubbles(),
      ledger: state.ledger,
      hasSave: hasExistingSave(),
      drawCalls: renderer.info.render.calls,
      activeNotice,
      activeOrders: state.activeCustomers
        .filter((c) => c.phase !== 'leaving')
        .map((c) => ({
          instanceId: c.instanceId,
          name: c.name,
          phase: c.phase,
          orderTaken: c.orderTaken,
          patience01: Math.max(0, Math.min(1, c.patience / c.maxPatience)),
          items: c.order.items,
          fulfilledIndices: c.fulfilledItemIndices,
          paidCash: c.paidCash,
          expectedChange: c.expectedChange,
        })),
    });
  }

  function loop(now: number) {
    if (disposed) return;
    rafId = requestAnimationFrame(loop);

    const frameDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += frameDt;
    const FIXED = 1 / 60;
    while (accumulator >= FIXED) {
      handleFixedTick(FIXED);
      accumulator -= FIXED;
    }

    if (sceneRefs) {
      renderer.render(sceneRefs.scene, camera);
    }

    hudAccum += frameDt;
    if (hudAccum >= 0.08) {
      hudAccum = 0;
      emitSnapshot();
    }
  }

  function onResize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.graphicsLow ? 1.0 : 1.5));
  }
  window.addEventListener('resize', onResize);

  // Re-acquire pointer lock cleanly after screenshot / Alt-Tab / window switch
  const onCanvasRelock = () => {
    if (state.phase === 'playing' && document.pointerLockElement !== renderer.domElement) {
      audio.unlock();
      requestLock();
    }
  };
  renderer.domElement.addEventListener('mousedown', onCanvasRelock);

  // Keyboard cash-change shortcuts while 3D drawer is open (stays in pointer lock!)
  const onDrawerKey = (e: KeyboardEvent) => {
    if (state.phase !== 'playing' || !state.cashDrawerOpen) return;
    if (e.code === 'Digit1') engine.selectChangeAmount(1000);
    else if (e.code === 'Digit2') engine.selectChangeAmount(2000);
    else if (e.code === 'Digit3') engine.selectChangeAmount(5000);
    else if (e.code === 'Digit4') engine.selectChangeAmount(10000);
    else if (e.code === 'Digit5') engine.selectChangeAmount(20000);
    else if (e.code === 'Digit0' || e.code === 'Backspace') {
      state.selectedChange = 0;
      emitSnapshot();
    } else if (e.code === 'Enter') {
      const paying = state.activeCustomers.find((c) => c.phase === 'paying');
      if (paying) engine.payCustomer(paying.seatIndex);
    }
  };
  window.addEventListener('keydown', onDrawerKey);

  // Load Blender .glb assets asynchronously and start live title scene
  void loadWarkopAssets().then((bank) => {
    if (disposed) {
      bank.dispose();
      return;
    }
    assets = bank;
    rebuildSceneForState();
    emitSnapshot();
    (window as unknown as Record<string, unknown>).__warkopDebug = () => ({
      phase: state.phase,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      failedModels: bank.failedKeys,
      lpg: state.lpg,
      cash: state.cash,
      activeCustomers: state.activeCustomers.length,
    });
  });

  emitSnapshot();
  rafId = requestAnimationFrame(loop);

  const engine: WarkopEngine = {
    startNewOrContinue(continueSave: boolean) {
      audio.unlock();
      const save = continueSave ? loadSave() : undefined;
      state = createInitialState(save);
      state.phase = 'playing';
      camera.position.set(0, 1.58, 0.14);
      yaw = 0;
      pitch = -0.14;
      rebuildSceneForState();
      input.setActive(true);
      requestLock();
      emitSnapshot();
    },

    resume() {
      audio.unlock();
      state.phase = 'playing';
      input.setActive(true);
      requestLock();
      emitSnapshot();
    },

    pause() {
      if (state.phase === 'playing') {
        state.phase = 'paused';
        input.setActive(false);
        releaseLock();
        emitSnapshot();
      }
    },

    restartNight() {
      audio.unlock();
      const currentDaySave = {
        ...loadSave(),
        day: state.day,
        cash: state.openingCash,
      };
      state = createInitialState(currentDaySave);
      state.phase = 'playing';
      camera.position.set(0, 1.58, 0.14);
      yaw = 0;
      pitch = -0.14;
      rebuildSceneForState();
      input.setActive(true);
      requestLock();
      emitSnapshot();
    },

    nextNight() {
      audio.unlock();
      const nextSave = loadSave();
      state = createInitialState(nextSave);
      state.phase = 'playing';
      camera.position.set(0, 1.58, 0.14);
      yaw = 0;
      pitch = -0.14;
      rebuildSceneForState();
      input.setActive(true);
      requestLock();
      emitSnapshot();
    },

    toggleMute() {
      settings.muted = !settings.muted;
      audio.setMuted(settings.muted);
      emitSnapshot();
    },

    updateSettings(partial: Partial<SettingsState>) {
      Object.assign(settings, partial);
      audio.setMuted(settings.muted);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.graphicsLow ? 1.0 : 1.5));
      renderer.shadowMap.enabled = !settings.graphicsLow;
      if (sceneRefs) {
        sceneRefs.lampLight.castShadow = !settings.graphicsLow;
      }
      emitSnapshot();
    },

    selectChangeAmount(amount: number) {
      state.selectedChange = Math.max(0, state.selectedChange + amount);
      audio.playCue('cash_chime');
      emitSnapshot();
    },

    payCustomer(seatIndex: 0 | 1) {
      const res = collectCustomerPayment(state, seatIndex, state.selectedChange);
      if (res.ok) {
        audio.playCue('cash_chime');
        setNotice(res.reaction);
      } else if (res.reaction) {
        audio.playCue('serve_bad');
        setNotice(res.reaction);
      }
      emitSnapshot();
    },

    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onDrawerKey);
      renderer.domElement.removeEventListener('mousedown', onCanvasRelock);
      input.detach();
      audio.dispose();
      sceneRefs?.dispose();
      textures.dispose();
      assets?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };

  return engine;
}
