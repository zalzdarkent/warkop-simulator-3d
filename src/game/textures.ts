import * as THREE from 'three';

export interface WarkopTextures {
  wood: THREE.CanvasTexture;
  tarpaulin: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  asphaltRough: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  zinc: THREE.CanvasTexture;
  signBoard: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  envMap: THREE.Texture;
  dispose(): void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function repeatTex(canvas: HTMLCanvasElement, rx: number, ry: number, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildWoodTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#5c3418';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle plank bands & warm wood grain lines
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.14) * 10 + Math.sin(y * 0.037) * 8;
    const tone = Math.floor(82 + wave + (Math.random() - 0.5) * 14);
    ctx.fillStyle = `rgb(${tone + 18}, ${Math.floor(tone * 0.56)}, ${Math.floor(tone * 0.25)})`;
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.fillStyle = 'rgba(22, 10, 4, 0.35)';
  for (let p = 64; p < 256; p += 64) {
    ctx.fillRect(0, p, 256, 2);
  }
  // Fine longitudinal grain streaks
  ctx.strokeStyle = 'rgba(30, 14, 5, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 8, 85, x - 8, 170, x + 2, 256);
    ctx.stroke();
  }
  return repeatTex(c, 2, 2);
}

function buildTarpaulinTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#193d72';
  ctx.fillRect(0, 0, 256, 256);

  // Woven plastic grid
  for (let i = 0; i < 256; i += 8) {
    ctx.fillStyle = i % 16 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(i, 0, 2, 256);
    ctx.fillRect(0, i, 256, 2);
  }
  // Soft crease shading
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, 'rgba(0,0,0,0.22)');
  grad.addColorStop(0.5, 'rgba(130,175,230,0.10)');
  grad.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return repeatTex(c, 2, 2);
}

function buildAsphaltTextures(): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(256, 256);
  const [rc, rctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#141a24';
  ctx.fillRect(0, 0, 256, 256);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 18 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 12})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Rain puddle gloss patches on roughness map
  for (let p = 0; p < 5; p++) {
    const px = 40 + Math.random() * 176;
    const py = 40 + Math.random() * 176;
    const r = 24 + Math.random() * 36;
    const g = rctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, 'rgba(30, 30, 30, 0.9)');
    g.addColorStop(1, 'rgba(210, 210, 210, 0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.arc(px, py, r, 0, Math.PI * 2);
    rctx.fill();
  }
  return { map: repeatTex(c, 4, 3), rough: repeatTex(rc, 4, 3, false) };
}

function buildSidewalkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2d3036';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const n = Math.floor((Math.random() - 0.5) * 14);
      ctx.fillStyle = `rgb(${48 + n}, ${50 + n}, ${54 + n})`;
      ctx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  return repeatTex(c, 4, 3);
}

function buildZincTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const ridge = Math.sin((x / 256) * Math.PI * 2 * 10);
    const v = Math.floor(54 + ridge * 18);
    ctx.fillStyle = `rgb(${v - 4}, ${v + 4}, ${v + 12})`;
    ctx.fillRect(x, 0, 1, 256);
  }
  // Subtle grime near bottom
  const g = ctx.createLinearGradient(0, 120, 0, 256);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(18,12,8,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return repeatTex(c, 2, 1);
}

function buildSignBoardTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d9a44a';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.fillStyle = '#f2e8d2';
  ctx.font = 'bold 50px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WARKOP MALAM', 256, 52);

  ctx.fillStyle = '#e0aa4b';
  ctx.font = '600 22px ui-monospace, monospace';
  ctx.fillText('KOPI • MIE • GORENGAN', 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(6, 4, 2, 0.56)');
  g.addColorStop(0.55, 'rgba(6, 4, 2, 0.24)');
  g.addColorStop(1, 'rgba(6, 4, 2, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function buildWarmNightEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  // Ultra-cheap procedural warm-bulb + cool-night sky environment cube for metal/glass reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x162238);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.8, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd584 }),
  );
  bulb.position.set(0, 4.5, 0);
  envScene.add(bulb);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshBasicMaterial({ color: 0x3f2410, side: THREE.DoubleSide }),
  );
  ground.rotation.x = Math.PI / 2;
  ground.position.y = -3;
  envScene.add(ground);

  const streetGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3),
    new THREE.MeshBasicMaterial({ color: 0x4b6fa8, side: THREE.DoubleSide }),
  );
  streetGlow.position.set(0, 0.5, -7);
  envScene.add(streetGlow);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  envScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });
  return rt.texture;
}

export function createWarkopTextures(renderer: THREE.WebGLRenderer): WarkopTextures {
  const wood = buildWoodTexture();
  const tarpaulin = buildTarpaulinTexture();
  const asphaltPair = buildAsphaltTextures();
  const sidewalk = buildSidewalkTexture();
  const zinc = buildZincTexture();
  const signBoard = buildSignBoardTexture();
  const contactShadow = buildContactShadowTexture();
  const envMap = buildWarmNightEnvMap(renderer);

  return {
    wood,
    tarpaulin,
    asphalt: asphaltPair.map,
    asphaltRough: asphaltPair.rough,
    sidewalk,
    zinc,
    signBoard,
    contactShadow,
    envMap,
    dispose() {
      wood.dispose();
      tarpaulin.dispose();
      asphaltPair.map.dispose();
      asphaltPair.rough.dispose();
      sidewalk.dispose();
      zinc.dispose();
      signBoard.dispose();
      contactShadow.dispose();
      envMap.dispose();
    },
  };
}

