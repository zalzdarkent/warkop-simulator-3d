import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type ModelKey =
  | 'stall_structure'
  | 'street_env'
  | 'stove_2burner'
  | 'lpg_cylinder'
  | 'kettle'
  | 'pot'
  | 'glass_belimbing'
  | 'bowl_mangkok'
  | 'spoon'
  | 'rag'
  | 'sponge'
  | 'trash_bucket'
  | 'galon'
  | 'sink_unit'
  | 'sugar_jar'
  | 'sachet_strip'
  | 'noodle_pack'
  | 'cash_drawer'
  | 'dressed_props'
  | 'customer_dimas'
  | 'customer_raka';

const MODEL_KEYS: ModelKey[] = [
  'stall_structure',
  'street_env',
  'stove_2burner',
  'lpg_cylinder',
  'kettle',
  'pot',
  'glass_belimbing',
  'bowl_mangkok',
  'spoon',
  'rag',
  'sponge',
  'trash_bucket',
  'galon',
  'sink_unit',
  'sugar_jar',
  'sachet_strip',
  'noodle_pack',
  'cash_drawer',
  'dressed_props',
  'customer_dimas',
  'customer_raka',
];

export interface AssetBank {
  clone(key: ModelKey): THREE.Group;
  failedKeys: string[];
  dispose(): void;
}

function makeFallback(key: ModelKey): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const mat = new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.7 });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.09;
  m.name = `fallback_${key}`;
  g.add(m);
  return g;
}

export async function loadWarkopAssets(): Promise<AssetBank> {
  const loader = new GLTFLoader();
  const cache = new Map<ModelKey, THREE.Group>();
  const failedKeys: string[] = [];

  await Promise.all(
    MODEL_KEYS.map(async (key) => {
      try {
        const gltf = await loader.loadAsync(`/models/${key}.glb`);
        const root = gltf.scene;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
          }
        });
        cache.set(key, root);
      } catch {
        failedKeys.push(key);
        cache.set(key, makeFallback(key));
      }
    }),
  );

  return {
    failedKeys,
    clone(key: ModelKey): THREE.Group {
      const src = cache.get(key);
      if (!src) return makeFallback(key);
      return src.clone(true);
    },
    dispose() {
      cache.forEach((root) => {
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.geometry.dispose();
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((mat) => mat.dispose());
          }
        });
      });
      cache.clear();
    },
  };
}

