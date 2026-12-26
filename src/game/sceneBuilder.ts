import * as THREE from 'three';
import type { AssetBank, ModelKey } from './assets';
import type { WarkopTextures } from './textures';
import type { GameState, ItemKind, WorldItem } from './types';

export interface VesselVisual {
  group: THREE.Group;
  liquid?: THREE.Mesh;
  noodle?: THREE.Mesh;
  dirt?: THREE.Mesh;
  steam?: THREE.Mesh[];
  shadow?: THREE.Mesh;
}

export interface WarkopSceneRefs {
  scene: THREE.Scene;
  interactables: THREE.Object3D[];
  itemVisuals: Map<string, VesselVisual>;
  burnerFlames: [THREE.Mesh, THREE.Mesh];
  burnerKnobs: [THREE.Object3D | null, THREE.Object3D | null];
  drawerTray: THREE.Object3D | null;
  customerMeshes: [THREE.Group, THREE.Group];
  lampBulbGroup: THREE.Group;
  lampLight: THREE.PointLight;
  headlightMesh: THREE.Mesh;
  headlightGlow: THREE.PointLight;
  rainMesh: THREE.InstancedMesh;
  rainOffsets: { x: number; y: number; z: number; speed: number }[];
  spillGroup: THREE.Group;
  streamLine: THREE.Mesh;
  updateDynamic(state: GameState, time: number, dt: number, reducedMotion: boolean, heldItemId: string | null): void;
  dispose(): void;
}

const ITEM_TO_MODEL: Record<ItemKind, ModelKey> = {
  kettle: 'kettle',
  pot: 'pot',
  glass: 'glass_belimbing',
  bowl: 'bowl_mangkok',
  spoon: 'spoon',
  rag: 'rag',
  sponge: 'sponge',
  sugar_jar: 'sugar_jar',
  coffee_sachet: 'sachet_strip',
  noodle_pack: 'noodle_pack',
  lpg_spare: 'lpg_cylinder',
};

function tagSubtree(root: THREE.Object3D, tag: Record<string, unknown>) {
  root.userData = { ...root.userData, ...tag };
  root.traverse((obj) => {
    obj.userData = { ...obj.userData, ...tag };
  });
}

function makeSteamPuffs(): THREE.Mesh[] {
  const puffs: THREE.Mesh[] = [];
  const geo = new THREE.SphereGeometry(0.032, 6, 5);
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf4efe6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set((i - 1) * 0.025, 0.16 + i * 0.04, 0);
    puffs.push(m);
  }
  return puffs;
}

export function buildWarkopScene(
  assets: AssetBank,
  state: GameState,
  textures?: WarkopTextures | null,
): WarkopSceneRefs {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1424);
  scene.fog = new THREE.FogExp2(0x101a2c, 0.052);
  if (textures?.envMap) {
    scene.environment = textures.envMap;
  }

  const interactables: THREE.Object3D[] = [];
  const itemVisuals = new Map<string, VesselVisual>();

  // Helper for ultra-cheap radial grounded contact shadow discs (zero GPU shadow-map overhead!)
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const shadowMat = textures
    ? new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    : new THREE.MeshBasicMaterial({
        color: 0x050302,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });

  function addContactShadow(parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sz = sx): THREE.Mesh {
    const s = new THREE.Mesh(shadowGeo, shadowMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, y + 0.003, z);
    s.scale.set(sx, sz, 1);
    parent.add(s);
    return s;
  }

  function applySurfaceTextures(root: THREE.Object3D) {
    if (!textures) return;
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat || !mat.name) return;

      const nm = mesh.name;
      if (nm.includes('Warkop_Sign')) {
        mesh.material = new THREE.MeshStandardMaterial({
          map: textures.signBoard,
          roughness: 0.65,
          metalness: 0.08,
          emissive: new THREE.Color(0x2a1f10),
          emissiveMap: textures.signBoard,
          emissiveIntensity: 0.55,
        });
        return;
      }

      if (mat.name.startsWith('Teak')) {
        mat.map = textures.wood;
        mat.needsUpdate = true;
      } else if (mat.name.startsWith('Tarp')) {
        mat.map = textures.tarpaulin;
        mat.needsUpdate = true;
      } else if (mat.name === 'Asphalt') {
        mat.map = textures.asphalt;
        mat.roughnessMap = textures.asphaltRough;
        mat.roughness = 0.85;
        mat.needsUpdate = true;
      } else if (mat.name === 'Sidewalk') {
        mat.map = textures.sidewalk;
        mat.needsUpdate = true;
      } else if (mat.name === 'WallZinc') {
        mat.map = textures.zinc;
        mat.needsUpdate = true;
      }

      // Enable gentle shadow receiving on static architectural surfaces
      if (
        nm.includes('Front_Top') ||
        nm.includes('Right_Top') ||
        nm.includes('Left_Top') ||
        nm.includes('Back_Top') ||
        nm.includes('Floor_Sidewalk') ||
        nm.includes('Road_Asphalt') ||
        nm.includes('Back_Wall')
      ) {
        mesh.receiveShadow = true;
      }
      if (
        nm.includes('Post_') ||
        nm.includes('Tarp_Main') ||
        nm.includes('Front_Body') ||
        nm.includes('Et_Frame')
      ) {
        mesh.castShadow = true;
      }
    });
  }

  // --- Rich Warm-vs-Cool Lighting Rig (low-cost 512x512 single key shadow map!) ---
  const hemi = new THREE.HemisphereLight(0x5a82c4, 0x3b2210, 0.72);
  scene.add(hemi);

  const lampLight = new THREE.PointLight(0xffcb70, 11.5, 9.5, 1.55);
  lampLight.position.set(0, 1.66, -0.52);
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(512, 512);
  lampLight.shadow.bias = -0.0025;
  lampLight.shadow.camera.near = 0.15;
  lampLight.shadow.camera.far = 6.5;
  scene.add(lampLight);

  const rim = new THREE.DirectionalLight(0x6f9be0, 0.72);
  rim.position.set(-2.5, 3.8, -5.0);
  scene.add(rim);

  const backFill = new THREE.PointLight(0xe5a44d, 2.0, 5.5, 1.8);
  backFill.position.set(0, 1.55, 0.85);
  scene.add(backFill);

  // Warm sodium streetlamp glows across the street so ruko, zebra cross & scooter come alive
  const streetLampL = new THREE.PointLight(0xffb95c, 12.0, 14.0, 1.3);
  streetLampL.position.set(-2.8, 3.6, -4.8);
  scene.add(streetLampL);

  const streetLampR = new THREE.PointLight(0xffc06a, 10.0, 14.0, 1.35);
  streetLampR.position.set(4.0, 3.7, -7.2);
  scene.add(streetLampR);

  // Subtle swaying bulb group (warm filament visual cue)
  const lampBulbGroup = new THREE.Group();
  lampBulbGroup.position.set(0, 1.72, -0.52);
  const bulbGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffd584,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lampBulbGroup.add(bulbGlow);
  scene.add(lampBulbGroup);

  // --- Stall Architecture & Rich Indonesian Night Street Environment ---
  const stall = assets.clone('stall_structure');
  applySurfaceTextures(stall);
  scene.add(stall);

  const streetEnv = assets.clone('street_env');
  applySurfaceTextures(streetEnv);
  scene.add(streetEnv);

  // Subtle grounded contact shadows under static floor props (customer shadows move with them!)
  addContactShadow(scene, 0.86, 0.0, 0.56, 0.42, 0.42);
  addContactShadow(scene, 0.54, 0.0, 0.72, 0.40, 0.40);
  addContactShadow(scene, -1.12, 0.0, 0.66, 0.54, 0.54);
  addContactShadow(scene, -0.78, 0.0, -0.48, 0.44, 0.44);
  addContactShadow(scene, 1.26, 0.89, 0.08, 0.56, 0.86);
  addContactShadow(scene, 0.58, 0.91, -0.76, 0.46, 0.36);
  addContactShadow(scene, -2.45, 0.0, -1.55, 1.15, 0.65);

  const dressed = assets.clone('dressed_props');
  applySurfaceTextures(dressed);
  scene.add(dressed);

  // Crisp glowing sign face oriented toward player (+Z) above back shelf
  if (textures) {
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.24, 0.27),
      new THREE.MeshBasicMaterial({ map: textures.signBoard }),
    );
    signFace.position.set(0.0, 1.94, 1.135);
    signFace.rotation.y = Math.PI;
    scene.add(signFace);
  }

  // Hanging sachets on overhead bar (clickable to grab a coffee sachet!)
  const sachets = assets.clone('sachet_strip');
  sachets.position.set(-0.55, 1.84, -0.88);
  tagSubtree(sachets, { interactType: 'sachet_source' });
  scene.add(sachets);
  interactables.push(sachets);

  // Stove 2-burner on right wing
  const stove = assets.clone('stove_2burner');
  stove.position.set(1.26, 0.89, 0.08);
  scene.add(stove);

  const knob0 = stove.getObjectByName('Knob_0') ?? null;
  const knob1 = stove.getObjectByName('Knob_1') ?? null;
  if (knob0) {
    tagSubtree(knob0, { interactType: 'burner_knob', burnerIndex: 0 });
    interactables.push(knob0);
  }
  if (knob1) {
    tagSubtree(knob1, { interactType: 'burner_knob', burnerIndex: 1 });
    interactables.push(knob1);
  }

  // Burner clickable hitbox fallback zones + visible flame rings
  const flameGeo = new THREE.RingGeometry(0.032, 0.088, 16);
  const flamePositions: [number, number, number][] = [
    [1.26, 1.045, 0.26],
    [1.26, 1.045, -0.1],
  ];
  const flameMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const fMat = new THREE.MeshBasicMaterial({
      color: 0x3ea8ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fm = new THREE.Mesh(flameGeo, fMat);
    fm.rotation.x = -Math.PI / 2;
    fm.position.set(...flamePositions[i]);
    scene.add(fm);
    flameMeshes.push(fm);

    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.08, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.set(flamePositions[i][0], 1.02, flamePositions[i][2]);
    tagSubtree(hit, { interactType: 'burner_knob', burnerIndex: i });
    scene.add(hit);
    interactables.push(hit);
  }
  const burnerFlames = flameMeshes as [THREE.Mesh, THREE.Mesh];

  // Active LPG cylinder (clickable to swap spare LPG)
  const lpgActive = assets.clone('lpg_cylinder');
  lpgActive.position.set(0.86, 0, 0.56);
  tagSubtree(lpgActive, { interactType: 'lpg_tank' });
  scene.add(lpgActive);
  interactables.push(lpgActive);

  // Spare LPG tank next to it
  const lpgSpare = assets.clone('lpg_cylinder');
  lpgSpare.position.set(0.54, 0, 0.72);
  lpgSpare.scale.setScalar(0.95);
  tagSubtree(lpgSpare, { interactType: 'lpg_tank' });
  scene.add(lpgSpare);
  interactables.push(lpgSpare);

  // Galon water dispenser on left-back
  const galon = assets.clone('galon');
  galon.position.set(-1.12, 0, 0.66);
  tagSubtree(galon, { interactType: 'galon_tap' });
  scene.add(galon);
  interactables.push(galon);

  // Sink unit on left wing
  const sink = assets.clone('sink_unit');
  sink.position.set(-1.26, 0.89, 0.05);
  tagSubtree(sink, { interactType: 'sink_faucet' });
  scene.add(sink);
  interactables.push(sink);

  // Trash bucket under counter front-left
  const trash = assets.clone('trash_bucket');
  trash.position.set(-0.78, 0, -0.48);
  tagSubtree(trash, { interactType: 'trash_bucket' });
  scene.add(trash);
  interactables.push(trash);

  // Cash drawer on front counter center-right (tray opens toward player along +Z)
  const drawer = assets.clone('cash_drawer');
  drawer.position.set(0.58, 0.91, -0.76);
  const drawerTray = drawer.getObjectByName('DrawerTray') ?? null;
  tagSubtree(drawer, { interactType: 'cash_drawer' });
  scene.add(drawer);
  interactables.push(drawer);

  // Static clickable serve zones on counter edge
  const seatXs = [-0.35, 0.45];
  for (let s = 0; s < 2; s++) {
    const servePad = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.36),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    servePad.position.set(seatXs[s], 0.99, -1.04);
    tagSubtree(servePad, { interactType: 'serve_zone', seatIndex: s });
    scene.add(servePad);
    interactables.push(servePad);
  }

  // Clickable noodle pack stack on back shelf
  const noodleSource = assets.clone('noodle_pack');
  noodleSource.position.set(0.32, 0.87, 0.98);
  noodleSource.scale.setScalar(1.15);
  tagSubtree(noodleSource, { interactType: 'noodle_source' });
  scene.add(noodleSource);
  interactables.push(noodleSource);

  // Customers (Blender -Y exports as Three.js +Z, already facing the player!)
  const dimasMesh = assets.clone('customer_dimas');
  dimasMesh.position.set(-4.2, 0, -2.15);
  dimasMesh.visible = false;
  addContactShadow(dimasMesh, 0, 0, 0, 0.64, 0.64);
  scene.add(dimasMesh);
  interactables.push(dimasMesh);

  const rakaMesh = assets.clone('customer_raka');
  rakaMesh.position.set(4.2, 0, -2.15);
  rakaMesh.visible = false;
  addContactShadow(rakaMesh, 0, 0, 0, 0.64, 0.64);
  scene.add(rakaMesh);
  interactables.push(rakaMesh);

  const customerMeshes: [THREE.Group, THREE.Group] = [dimasMesh, rakaMesh];

  // --- World Dynamic Items ---
  function createItemVisual(item: WorldItem): VesselVisual {
    const group = assets.clone(ITEM_TO_MODEL[item.kind]);
    if (item.kind === 'coffee_sachet') {
      group.scale.set(0.42, 0.42, 0.42);
    }
    group.position.set(item.position.x, item.position.y, item.position.z);
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).castShadow = true;
      }
    });
    tagSubtree(group, { interactType: 'item', itemId: item.id, itemKind: item.kind });

    const vis: VesselVisual = { group };
    const shadowSize =
      item.kind === 'kettle' || item.kind === 'pot' ? 0.30 : item.kind === 'bowl' ? 0.24 : 0.14;
    vis.shadow = addContactShadow(group, 0, 0, 0, shadowSize, shadowSize);

    if (item.kind === 'glass') {
      const liq = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.026, 0.088, 10),
        new THREE.MeshStandardMaterial({ color: 0x2c1709, roughness: 0.25 }),
      );
      liq.position.y = 0.026;
      liq.scale.y = 0.001;
      liq.visible = false;
      group.add(liq);
      vis.liquid = liq;

      const dirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.03, 0.06, 10),
        new THREE.MeshStandardMaterial({
          color: 0x4b2f16,
          roughness: 0.9,
          transparent: true,
          opacity: 0,
        }),
      );
      dirt.position.y = 0.05;
      group.add(dirt);
      vis.dirt = dirt;

      const steam = makeSteamPuffs();
      steam.forEach((p) => group.add(p));
      vis.steam = steam;
    } else if (item.kind === 'pot') {
      const liq = new THREE.Mesh(
        new THREE.CylinderGeometry(0.092, 0.088, 0.082, 14),
        new THREE.MeshStandardMaterial({ color: 0x7cb8d8, roughness: 0.2, transparent: true, opacity: 0.72 }),
      );
      liq.position.y = 0.052;
      liq.visible = false;
      group.add(liq);
      vis.liquid = liq;

      const noodle = new THREE.Mesh(
        new THREE.SphereGeometry(0.072, 10, 6),
        new THREE.MeshStandardMaterial({ color: 0xe8bd52, roughness: 0.65 }),
      );
      noodle.scale.set(1.0, 0.36, 1.0);
      noodle.position.y = 0.068;
      noodle.visible = false;
      group.add(noodle);
      vis.noodle = noodle;

      const steam = makeSteamPuffs();
      steam.forEach((p) => {
        p.scale.setScalar(1.35);
        group.add(p);
      });
      vis.steam = steam;
    } else if (item.kind === 'bowl') {
      const noodle = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 10, 6),
        new THREE.MeshStandardMaterial({ color: 0xe8bd52, roughness: 0.55 }),
      );
      noodle.scale.set(1.0, 0.42, 1.0);
      noodle.position.y = 0.058;
      noodle.visible = false;
      group.add(noodle);
      vis.noodle = noodle;

      const dirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.04, 0.03, 10),
        new THREE.MeshStandardMaterial({ color: 0x6b451c, roughness: 0.9, transparent: true, opacity: 0 }),
      );
      dirt.position.y = 0.04;
      group.add(dirt);
      vis.dirt = dirt;

      const steam = makeSteamPuffs();
      steam.forEach((p) => group.add(p));
      vis.steam = steam;
    } else if (item.kind === 'kettle') {
      const steam = makeSteamPuffs();
      steam.forEach((p) => {
        p.position.z = -0.14;
        p.position.y = 0.19;
        group.add(p);
      });
      vis.steam = steam;
    }

    scene.add(group);
    interactables.push(group);
    return vis;
  }

  for (const item of state.items) {
    itemVisuals.set(item.id, createItemVisual(item));
  }

  // Pour stream visual
  const streamLine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.011, 0.28, 6),
    new THREE.MeshBasicMaterial({ color: 0xdcebf7, transparent: true, opacity: 0.78 }),
  );
  streamLine.visible = false;
  scene.add(streamLine);

  // Spill puddle decals group
  const spillGroup = new THREE.Group();
  scene.add(spillGroup);
  const spillGeo = new THREE.CircleGeometry(0.11, 12);
  const spillMat = new THREE.MeshStandardMaterial({
    color: 0x261509,
    roughness: 0.12,
    transparent: true,
    opacity: 0.82,
  });

  // --- Instanced Rain Streaks (single draw call!) ---
  const RAIN_COUNT = 160;
  const rainGeo = new THREE.BoxGeometry(0.007, 0.28, 0.007);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xaec9ef,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  const rainOffsets: { x: number; y: number; z: number; speed: number }[] = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < RAIN_COUNT; i++) {
    const o = {
      x: (Math.random() - 0.5) * 10,
      y: Math.random() * 4.5,
      z: -2.0 - Math.random() * 5.2,
      speed: 5.5 + Math.random() * 3.0,
    };
    rainOffsets.push(o);
    dummy.position.set(o.x, o.y, o.z);
    dummy.rotation.set(0, 0, 0.14);
    dummy.updateMatrix();
    rainMesh.setMatrixAt(i, dummy.matrix);
  }
  rainMesh.instanceMatrix.needsUpdate = true;
  scene.add(rainMesh);

  // Passing vehicle silhouette (headlight + glowing red tail light across street!)
  const headlightMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff0c2 }),
  );
  headlightMesh.position.set(-9, 0.82, -5.0);
  scene.add(headlightMesh);

  const vehicleBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.56, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x1b2434, roughness: 0.45, metalness: 0.4 }),
  );
  vehicleBody.position.set(-0.62, -0.05, 0);
  headlightMesh.add(vehicleBody);

  const tailLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xff3b2f }),
  );
  tailLight.position.set(-1.22, 0.02, 0);
  headlightMesh.add(tailLight);

  const headlightGlow = new THREE.PointLight(0xffe6a8, 0, 10, 1.45);
  headlightGlow.position.set(-9, 0.9, -4.4);
  scene.add(headlightGlow);

  return {
    scene,
    interactables,
    itemVisuals,
    burnerFlames,
    burnerKnobs: [knob0, knob1],
    drawerTray,
    customerMeshes,
    lampBulbGroup,
    lampLight,
    headlightMesh,
    headlightGlow,
    rainMesh,
    rainOffsets,
    spillGroup,
    streamLine,

    updateDynamic(sim: GameState, time: number, dt: number, reducedMotion: boolean, heldItemId: string | null) {
      // Bulb gentle sway
      const sway = reducedMotion ? 0 : Math.sin(time * 1.1) * 0.025;
      lampBulbGroup.position.x = sway;
      lampLight.position.x = sway;
      lampLight.intensity = 9.2 + (reducedMotion ? 0 : Math.sin(time * 17.0) * 0.16);

      // Rain animation
      const rainSpeedScale = reducedMotion ? 0.25 : 1.0;
      for (let i = 0; i < rainOffsets.length; i++) {
        const o = rainOffsets[i];
        o.y -= o.speed * rainSpeedScale * dt;
        o.x -= 0.65 * rainSpeedScale * dt;
        if (o.y < 0) {
          o.y = 4.4;
          o.x = (Math.random() - 0.5) * 10;
        }
        dummy.position.set(o.x, o.y, o.z);
        dummy.rotation.set(0, 0, 0.14);
        dummy.updateMatrix();
        rainMesh.setMatrixAt(i, dummy.matrix);
      }
      rainMesh.instanceMatrix.needsUpdate = true;

      // Occasional passing motorcycle headlight
      const cycle = time % 11.5;
      if (cycle < 3.6 && !reducedMotion) {
        const tx = -7.5 + (cycle / 3.6) * 15.0;
        headlightMesh.visible = true;
        headlightMesh.position.set(tx, 0.85, -4.9);
        headlightGlow.position.set(tx, 0.95, -4.2);
        headlightGlow.intensity = 7.5;
      } else {
        headlightMesh.visible = false;
        headlightGlow.intensity = 0;
      }

      // Burners flame & knob rotation
      for (let b = 0; b < 2; b++) {
        const br = sim.burners[b];
        const fm = burnerFlames[b];
        const fMat = fm.material as THREE.MeshBasicMaterial;
        const knob = this.burnerKnobs[b];
        if (knob) {
          knob.rotation.x = br.knob * 0.72;
        }
        if (br.flameState === 'off' || br.flameState === 'empty') {
          fMat.opacity = 0;
        } else if (br.flameState === 'low_gas') {
          fMat.color.setHex(0xf2a13b);
          fMat.opacity = 0.42 + (Math.sin(time * 24 + b) * 0.25);
          fm.scale.setScalar(0.55 + br.knob * 0.1);
        } else {
          fMat.color.setHex(0x3ba8ff);
          fMat.opacity = 0.55 + br.knob * 0.12 + Math.sin(time * 20 + b) * 0.08;
          fm.scale.setScalar(0.75 + br.knob * 0.14);
        }
      }

      // Drawer open slide (+Z toward player, flush when closed)
      if (drawerTray) {
        const targetZ = sim.cashDrawerOpen ? 0.15 : 0.0;
        drawerTray.position.z += (targetZ - drawerTray.position.z) * Math.min(1, dt * 10);
      }

      // Vessels visuals
      for (const item of sim.items) {
        const vis = itemVisuals.get(item.id);
        if (!vis) continue;

        if (item.id !== heldItemId) {
          const blend = Math.min(1, dt * 12);
          vis.group.position.x += (item.position.x - vis.group.position.x) * blend;
          vis.group.position.y += (item.position.y - vis.group.position.y) * blend;
          vis.group.position.z += (item.position.z - vis.group.position.z) * blend;
          // Always settle released items cleanly upright on surfaces
          vis.group.rotation.x += (0 - vis.group.rotation.x) * blend;
          vis.group.rotation.y += (0 - vis.group.rotation.y) * blend;
          vis.group.rotation.z += (0 - vis.group.rotation.z) * blend;
        }
        if (vis.shadow) {
          vis.shadow.visible = item.id !== heldItemId;
        }

        if (item.glass && vis.liquid && vis.dirt) {
          const fill = Math.max(0.001, item.glass.waterVol / 100);
          vis.liquid.visible = item.glass.waterVol > 2;
          vis.liquid.scale.y = fill;
          vis.liquid.position.y = 0.024 + fill * 0.044;
          const lm = vis.liquid.material as THREE.MeshStandardMaterial;
          if (item.glass.coffeeScoops >= 1) {
            const stirred = item.glass.stirProgress / 100;
            lm.color.setHex(stirred > 0.5 ? 0x261206 : 0x563218);
          } else {
            lm.color.setHex(0xcbe4f5);
          }

          const dm = vis.dirt.material as THREE.MeshStandardMaterial;
          dm.opacity = item.glass.dirty ? (1 - item.glass.cleanProgress / 100) * 0.72 : 0;

          if (vis.steam) {
            const steamAmt = !item.glass.dirty && item.glass.waterTemp > 65 ? (item.glass.waterTemp - 65) / 35 : 0;
            vis.steam.forEach((p, idx) => {
              const sm = p.material as THREE.MeshBasicMaterial;
              const phase = (time * 1.4 + idx * 0.35) % 1;
              p.position.y = 0.13 + phase * 0.16;
              sm.opacity = steamAmt * (1 - phase) * 0.38;
            });
          }
        }

        if (item.pot && vis.liquid && vis.noodle && vis.steam) {
          vis.liquid.visible = item.pot.waterVol > 5;
          vis.liquid.scale.y = Math.max(0.2, item.pot.waterVol / 100);
          vis.noodle.visible = item.pot.hasNoodle;
          const nm = vis.noodle.material as THREE.MeshStandardMaterial;
          if (item.pot.noodleStage === 'raw') nm.color.setHex(0xede0aa);
          else if (item.pot.noodleStage === 'al_dente') nm.color.setHex(0xf2cf66);
          else if (item.pot.noodleStage === 'perfect') nm.color.setHex(0xe8a93c);
          else if (item.pot.noodleStage === 'lodoh') nm.color.setHex(0xc88d42);
          else nm.color.setHex(0x3a2414);

          const steamAmt = item.pot.waterVol > 10 && item.pot.waterTemp > 72 ? (item.pot.waterTemp - 72) / 28 : 0;
          vis.steam.forEach((p, idx) => {
            const sm = p.material as THREE.MeshBasicMaterial;
            const phase = (time * 1.65 + idx * 0.33) % 1;
            p.position.y = 0.14 + phase * 0.24;
            sm.opacity = steamAmt * (1 - phase) * 0.48;
          });
        }

        if (item.bowl && vis.noodle && vis.dirt) {
          vis.noodle.visible = item.bowl.hasNoodle;
          const dm = vis.dirt.material as THREE.MeshStandardMaterial;
          dm.opacity = item.bowl.dirty ? (1 - item.bowl.cleanProgress / 100) * 0.72 : 0;
          if (vis.steam) {
            const steamAmt = item.bowl.hasNoodle && item.bowl.waterTemp > 60 ? 0.55 : 0;
            vis.steam.forEach((p, idx) => {
              const sm = p.material as THREE.MeshBasicMaterial;
              const phase = (time * 1.2 + idx * 0.35) % 1;
              p.position.y = 0.12 + phase * 0.16;
              sm.opacity = steamAmt * (1 - phase) * 0.38;
            });
          }
        }

        if (item.kettle && vis.steam) {
          const steamAmt = item.kettle.waterVol > 5 && item.kettle.waterTemp > 76 ? (item.kettle.waterTemp - 76) / 24 : 0;
          vis.steam.forEach((p, idx) => {
            const sm = p.material as THREE.MeshBasicMaterial;
            const phase = (time * 2.1 + idx * 0.33) % 1;
            p.position.y = 0.17 + phase * 0.2;
            sm.opacity = steamAmt * (1 - phase) * 0.52;
          });
        }
      }

      // Sync spills decals
      while (spillGroup.children.length > sim.spills.length) {
        spillGroup.remove(spillGroup.children[spillGroup.children.length - 1]);
      }
      while (spillGroup.children.length < sim.spills.length) {
        const sp = new THREE.Mesh(spillGeo, spillMat);
        sp.rotation.x = -Math.PI / 2;
        spillGroup.add(sp);
      }
      sim.spills.forEach((s, idx) => {
        const child = spillGroup.children[idx];
        child.position.set(s.x, 0.916, s.z);
        child.scale.setScalar(Math.max(0.25, s.severity));
        child.userData = { interactType: 'spill', spillId: s.id };
      });

      // Smooth walk-in / sit / walk-out animation (no creepy pop-in!)
      const seatX = [-0.35, 0.45];
      const spawnX = [-4.2, 4.2];
      const byId = {
        dimas: customerMeshes[0],
        raka: customerMeshes[1],
      };
      customerMeshes[0].visible = false;
      customerMeshes[1].visible = false;
      for (const active of sim.activeCustomers) {
        const m = byId[active.id];
        if (!m) continue;
        m.visible = true;
        if (m.userData.seatIndex !== active.seatIndex) {
          tagSubtree(m, { interactType: 'customer', seatIndex: active.seatIndex });
        }

        const targetX = seatX[active.seatIndex];
        const edgeX = spawnX[active.seatIndex];
        const sideDir = active.seatIndex === 0 ? 1 : -1;

        if (active.phase === 'approaching') {
          const t = Math.max(0, Math.min(1, 1 - active.phaseTimer / 3.2));
          const ease = 1 - Math.pow(1 - t, 2.2);
          m.position.x = edgeX + (targetX - edgeX) * ease;
          m.position.z = -2.18 + (-1.62 - -2.18) * Math.pow(ease, 1.6);
          m.position.y = reducedMotion ? 0 : Math.abs(Math.sin(time * 9.5 + active.seatIndex)) * 0.085 * (1 - t * 0.5);
          m.rotation.y = sideDir * (Math.PI / 2) * (1 - ease);
        } else if (active.phase === 'leaving') {
          const t = Math.max(0, Math.min(1, 1 - active.phaseTimer / 2.8));
          const ease = Math.pow(t, 1.4);
          m.position.x = targetX + (edgeX - targetX) * ease;
          m.position.z = -1.62 + (-2.28 - -1.62) * Math.min(1, t * 1.4);
          m.position.y = reducedMotion ? 0 : Math.abs(Math.sin(time * 9.0 + active.seatIndex)) * 0.075;
          m.rotation.y = -sideDir * (Math.PI / 2) * Math.min(1, t * 2.2);
        } else {
          m.position.x = targetX;
          m.position.z = -1.62;
          const bob = reducedMotion
            ? 0
            : Math.sin(time * (active.patience < 28 ? 7.5 : 2.1) + active.seatIndex) * 0.012;
          m.position.y = bob;
          m.rotation.y = 0;
        }
      }
    },

    dispose() {
      shadowGeo.dispose();
      shadowMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      spillGeo.dispose();
      spillMat.dispose();
      flameGeo.dispose();
      flameMeshes.forEach((fm) => (fm.material as THREE.Material).dispose());
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((mat) => mat.dispose());
        }
      });
    },
  };
}
