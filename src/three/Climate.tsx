import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { computeWarmth, rawWarmthAt } from '../solver/hall';
import type { Hall, HallFeature } from '../solver/types';

/** Patio heaters with a flickering warm glow. */
export function Heaters({ hall }: { hall: Hall }) {
  const heaters = hall.features.filter((f) => f.kind === 'heater');
  return (
    <group>
      {heaters.map((h, i) => (
        <Heater key={h.id} f={h} phase={i * 1.7} />
      ))}
    </group>
  );
}

function Heater({ f, phase }: { f: HallFeature; phase: number }) {
  const light = useRef<THREE.PointLight>(null!);
  const glow = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    const k = 1 + 0.08 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 3.7);
    light.current.intensity = 14 * k * (f.strength ?? 1);
    glow.current.scale.setScalar(1 + 0.05 * Math.sin(t * 2));
  });
  return (
    <group position={[f.x, 0, f.z]}>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.35, 0.4, 0.16, 20]} />
        <meshStandardMaterial color="#3a3a44" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.15, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 2.1, 10]} />
        <meshStandardMaterial color="#8a8a96" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 2.05, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.32, 16]} />
        <meshStandardMaterial color="#ff8a2a" emissive="#ff6a00" emissiveIntensity={5} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.35, 0]} rotation-x={Math.PI}>
        <coneGeometry args={[0.65, 0.28, 24, 1, true]} />
        <meshStandardMaterial color="#9a9aa6" metalness={0.9} roughness={0.25} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={glow} position={[0, 1.6, 0]}>
        <sphereGeometry args={[1.6, 20, 20]} />
        <meshBasicMaterial color="#ff7a1a" transparent opacity={0.07} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <pointLight ref={light} position={[0, 2, 0]} distance={11} decay={1.6} color="#ff9a4a" />
    </group>
  );
}

function roundSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(200,230,255,0.6)');
  grd.addColorStop(1, 'rgba(200,230,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

/** Cold air drifting in from doors and windows. */
export function Draught({ hall, visible }: { hall: Hall; visible: boolean }) {
  const sources = useMemo(
    () =>
      hall.features
        .filter((f) => f.kind === 'door' || f.kind === 'entrance' || f.kind === 'window')
        .map((f) => {
          const onX = Math.abs(Math.abs(f.x) - hall.width / 2) < 0.5;
          const n = onX ? new THREE.Vector3(-Math.sign(f.x), 0, 0) : new THREE.Vector3(0, 0, -Math.sign(f.z));
          const along = onX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
          return { f, n, along, strength: f.strength ?? 1 };
        }),
    [hall],
  );
  const PER = 90;
  const count = sources.length * PER;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    return g;
  }, [count]);
  const life = useMemo(() => Float32Array.from({ length: count }, () => Math.random()), [count]);
  const lane = useMemo(() => Float32Array.from({ length: count * 2 }, () => Math.random() - 0.5), [count]);
  const sprite = useMemo(roundSprite, []);
  const mat = useRef<THREE.PointsMaterial>(null!);

  useFrame((_, dt) => {
    const target = visible ? 0.75 : 0;
    mat.current.opacity += (target - mat.current.opacity) * Math.min(1, dt * 3);
    if (mat.current.opacity < 0.01) return;
    const pos = geo.attributes.position.array as Float32Array;
    const col = geo.attributes.color.array as Float32Array;
    const time = performance.now() / 1000;
    for (let s = 0; s < sources.length; s++) {
      const { f, n, along, strength } = sources[s];
      const reach = 7 * strength;
      for (let k = 0; k < PER; k++) {
        const i = s * PER + k;
        life[i] += dt * (0.18 + 0.12 * strength);
        if (life[i] > 1) life[i] -= 1;
        const l = life[i];
        const spread = (f.w ?? 3) * lane[i * 2] * (1 + l * 1.6);
        const d = l * reach;
        const wobble = Math.sin(time * 1.5 + i) * 0.25 * l;
        pos[i * 3] = f.x + n.x * d + along.x * (spread + wobble);
        pos[i * 3 + 1] = 0.4 + (lane[i * 2 + 1] + 0.5) * 2.2 - l * 0.6;
        pos[i * 3 + 2] = f.z + n.z * d + along.z * (spread + wobble);
        const a = Math.sin(Math.PI * l);
        col[i * 3] = 0.55 * a;
        col[i * 3 + 1] = 0.8 * a;
        col[i * 3 + 2] = 1.0 * a;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  });

  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial ref={mat} size={0.32} map={sprite} vertexColors transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
    </points>
  );
}

const STOPS: [number, [number, number, number]][] = [
  [0, [40, 110, 255]],
  [0.35, [130, 80, 240]],
  [0.65, [246, 130, 30]],
  [1, [255, 220, 90]],
];
function ramp(w: number): [number, number, number] {
  for (let i = 1; i < STOPS.length; i++) {
    if (w <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1];
      const [b, cb] = STOPS[i];
      const k = (w - a) / (b - a);
      return [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

/** Floor heatmap of the same thermal field the solver optimises against. */
export function Heatmap({ hall, visible }: { hall: Hall; visible: boolean }) {
  const tex = useMemo(() => {
    const RX = 120, RZ = 100;
    const field = computeWarmth(hall);
    const data = new Uint8Array(RX * RZ * 4);
    for (let j = 0; j < RZ; j++) {
      for (let i = 0; i < RX; i++) {
        const x = -hall.width / 2 + ((i + 0.5) / RX) * hall.width;
        const z = -hall.depth / 2 + ((j + 0.5) / RZ) * hall.depth;
        const w = field.norm(rawWarmthAt(hall, x, z));
        const [r, g, b] = ramp(w);
        const o = ((RZ - 1 - j) * RX + i) * 4;
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
        data[o + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, RX, RZ, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [hall]);
  useEffect(() => () => tex.dispose(), [tex]);
  const mat = useRef<THREE.MeshBasicMaterial>(null!);
  useFrame((_, dt) => {
    const target = visible ? 0.62 : 0;
    mat.current.opacity += (target - mat.current.opacity) * Math.min(1, dt * 4);
    mat.current.visible = mat.current.opacity > 0.01;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} renderOrder={1}>
      <planeGeometry args={[hall.width, hall.depth]} />
      <meshBasicMaterial ref={mat} map={tex} transparent opacity={0} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
