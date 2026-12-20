import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Stars, Text } from '@react-three/drei';
import type { Hall } from '../solver/types';

const GOLD = '#d9a441';
const MARIGOLD = '#ff9f1c';

/** Instanced garland / fairy-light bulbs. */
function Bulbs({ points, color, size = 0.07, intensity = 3, twinkle = false }: { points: THREE.Vector3[]; color: string; size?: number; intensity?: number; twinkle?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const phases = useMemo(() => points.map(() => Math.random() * Math.PI * 2), [points]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    points.forEach((p, i) => ref.current.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    ref.current.instanceMatrix.needsUpdate = true;
  }, [points]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, toneMapped: false }), [color, intensity]);
  useFrame(({ clock }) => {
    if (!twinkle) return;
    mat.emissiveIntensity = intensity * (0.85 + 0.15 * Math.sin(clock.elapsedTime * 2.1 + phases[0]));
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, points.length]} material={mat} frustumCulled={false}>
      <sphereGeometry args={[size, 8, 8]} />
    </instancedMesh>
  );
}

function catenary(a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t);
    pts.push(p);
  }
  return pts;
}

export function Venue({ hall }: { hall: Hall }) {
  const W = hall.width, D = hall.depth;
  const entrance = hall.features.find((f) => f.kind === 'entrance');
  const stage = hall.features.find((f) => f.kind === 'stage');
  const windows = hall.features.filter((f) => f.kind === 'window');
  const doors = hall.features.filter((f) => f.kind === 'door');

  const fairy = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let z = -12; z <= 18; z += 3.75) pts.push(...catenary(new THREE.Vector3(-W / 2, 6.6, z), new THREE.Vector3(W / 2, 6.6, z), 1.4, 56));
    // diagonal swags towards the mandap
    pts.push(...catenary(new THREE.Vector3(-W / 2, 6.8, -D / 2), new THREE.Vector3(0, 7.4, 4), 1.2, 40));
    pts.push(...catenary(new THREE.Vector3(W / 2, 6.8, -D / 2), new THREE.Vector3(0, 7.4, 4), 1.2, 40));
    return pts;
  }, [W, D]);

  const garlands = useMemo(() => {
    if (!stage) return [] as THREE.Vector3[];
    const pts: THREE.Vector3[] = [];
    const sx = stage.x, sz = stage.z;
    // vertical marigold strands hanging from the mandap canopy
    for (let i = 0; i <= 14; i++) {
      const x = sx - 3.6 + (i * 7.2) / 14;
      const len = 1.1 + 0.5 * Math.sin(i * 1.3);
      for (let k = 0; k < 9; k++) pts.push(new THREE.Vector3(x, 4.15 - (k * len) / 9, sz + 2.05));
    }
    // swag on the entrance arch
    if (entrance) pts.push(...catenary(new THREE.Vector3(entrance.x - 2.7, 4.2, entrance.z - 0.2), new THREE.Vector3(entrance.x + 2.7, 4.2, entrance.z - 0.2), 0.9, 30));
    return pts;
  }, [stage, entrance]);

  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a1838', transparent: true, opacity: 0.55, roughness: 0.9 }), []);
  const trimMat = useMemo(() => new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.6, metalness: 0.8, roughness: 0.3 }), []);
  const H = 3.2;
  const gap = entrance?.w ?? 5;

  return (
    <group>
      <Stars radius={140} depth={40} count={2500} factor={4} saturation={0} fade speed={0.6} />

      {/* ground outside + hall floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color="#0a0610" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color="#1d1226" roughness={0.75} metalness={0.15} />
      </mesh>
      {/* courtyard path outside the entrance */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, D / 2 + 6]}>
        <planeGeometry args={[36, 12]} />
        <meshStandardMaterial color="#160d1c" roughness={1} />
      </mesh>
      {/* red carpet aisle */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 3]}>
        <planeGeometry args={[2.2, D - 6]} />
        <meshStandardMaterial color="#6b1430" roughness={0.9} />
      </mesh>
      {/* dance floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.015, -11]}>
        <planeGeometry args={[12, 5]} />
        <meshStandardMaterial color="#2e1f45" metalness={0.7} roughness={0.2} emissive="#3b1d5e" emissiveIntensity={0.35} />
      </mesh>

      {/* walls (west, east, back, front split around the entrance) */}
      <mesh material={wallMat} position={[-W / 2, H / 2, 0]}><boxGeometry args={[0.3, H, D]} /></mesh>
      <mesh material={wallMat} position={[W / 2, H / 2, 0]}><boxGeometry args={[0.3, H, D]} /></mesh>
      <mesh material={wallMat} position={[0, H / 2, -D / 2]}><boxGeometry args={[W, H, 0.3]} /></mesh>
      <mesh material={wallMat} position={[-(W / 2 + gap / 2) / 2, H / 2, D / 2]}><boxGeometry args={[W / 2 - gap / 2, H, 0.3]} /></mesh>
      <mesh material={wallMat} position={[(W / 2 + gap / 2) / 2, H / 2, D / 2]}><boxGeometry args={[W / 2 - gap / 2, H, 0.3]} /></mesh>
      {/* gold trims */}
      <mesh material={trimMat} position={[-W / 2, H, 0]}><boxGeometry args={[0.36, 0.08, D]} /></mesh>
      <mesh material={trimMat} position={[W / 2, H, 0]}><boxGeometry args={[0.36, 0.08, D]} /></mesh>
      <mesh material={trimMat} position={[0, H, -D / 2]}><boxGeometry args={[W, 0.08, 0.36]} /></mesh>
      <mesh material={trimMat} position={[-(W / 2 + gap / 2) / 2, H, D / 2]}><boxGeometry args={[W / 2 - gap / 2, 0.08, 0.36]} /></mesh>
      <mesh material={trimMat} position={[(W / 2 + gap / 2) / 2, H, D / 2]}><boxGeometry args={[W / 2 - gap / 2, 0.08, 0.36]} /></mesh>

      {/* draughty windows: cold blue glass */}
      {windows.map((w) => (
        <group key={w.id} position={[w.x + 0.2, 1.7, w.z]}>
          <mesh rotation-y={Math.PI / 2}>
            <planeGeometry args={[w.w ?? 4, 1.8]} />
            <meshStandardMaterial color="#7cc4ff" emissive="#3d8bff" emissiveIntensity={1.4} transparent opacity={0.55} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0.02, 0, 0]} rotation-y={Math.PI / 2}>
            <planeGeometry args={[0.06, 1.8]} />
            <meshStandardMaterial color="#1d1226" />
          </mesh>
        </group>
      ))}
      {/* catering door: a lit doorway in the east wall */}
      {doors.map((d) => (
        <group key={d.id} position={[d.x - 0.18, 0, d.z]}>
          <mesh position={[0, 1.2, 0]}>
            <boxGeometry args={[0.08, 2.4, d.w ?? 3]} />
            <meshStandardMaterial color="#9fd3ff" emissive="#4aa3ff" emissiveIntensity={0.7} transparent opacity={0.35} toneMapped={false} />
          </mesh>
          <mesh material={trimMat} position={[0, 2.45, 0]}><boxGeometry args={[0.2, 0.1, (d.w ?? 3) + 0.3]} /></mesh>
        </group>
      ))}
      {/* entrance arch */}
      {entrance && (
        <group position={[entrance.x, 0, entrance.z]}>
          <mesh material={trimMat} position={[-2.7, 2.1, 0]}><cylinderGeometry args={[0.22, 0.28, 4.2, 16]} /></mesh>
          <mesh material={trimMat} position={[2.7, 2.1, 0]}><cylinderGeometry args={[0.22, 0.28, 4.2, 16]} /></mesh>
          <mesh material={trimMat} position={[0, 4.2, 0]} rotation-z={Math.PI / 2}>
            <torusGeometry args={[2.7, 0.14, 12, 48, Math.PI]} />
          </mesh>
          <Text position={[0, 5.6, 0.1]} fontSize={0.75} color="#ffd27a" anchorX="center">
            Swagatam
          </Text>
          <pointLight position={[0, 3.5, 1]} intensity={8} distance={10} color="#ffb347" />
        </group>
      )}

      {/* stage + mandap */}
      {stage && (
        <group position={[stage.x, 0, stage.z]}>
          <mesh position={[0, 0.3, 0]}>
            <boxGeometry args={[stage.w ?? 16, 0.6, stage.d ?? 6]} />
            <meshStandardMaterial color="#3a1430" roughness={0.6} />
          </mesh>
          <mesh material={trimMat} position={[0, 0.6, (stage.d ?? 6) / 2]}><boxGeometry args={[stage.w ?? 16, 0.06, 0.08]} /></mesh>
          {/* pillars */}
          {[[-3.6, -1.6], [3.6, -1.6], [-3.6, 2], [3.6, 2]].map(([x, z], i) => (
            <mesh key={i} material={trimMat} position={[x, 2.4, z]}>
              <cylinderGeometry args={[0.16, 0.2, 3.6, 16]} />
            </mesh>
          ))}
          {/* canopy */}
          <mesh position={[0, 4.3, 0.2]}>
            <boxGeometry args={[7.8, 0.25, 4.2]} />
            <meshStandardMaterial color="#8a1538" emissive="#5a0d25" emissiveIntensity={0.6} />
          </mesh>
          <mesh position={[0, 4.75, 0.2]}>
            <coneGeometry args={[2.6, 1, 4]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} emissive={GOLD} emissiveIntensity={0.25} />
          </mesh>
          {/* backdrop */}
          <mesh position={[0, 3.3, -2.85]}>
            <planeGeometry args={[(stage.w ?? 16) - 1, 5.4]} />
            <meshStandardMaterial color="#5c0f2a" emissive="#7a1236" emissiveIntensity={0.55} />
          </mesh>
          <Text position={[0, 5.2, -2.8]} fontSize={0.95} color="#ffd27a" anchorX="center" outlineWidth={0.01} outlineColor="#5a0d25">
            Priya &amp; Arjun
          </Text>
          <Text position={[0, 4.45, -2.8]} fontSize={0.32} color="#f9c6d6" anchorX="center" letterSpacing={0.2}>
            20 · XII · 2026
          </Text>
          {/* sacred fire + couple seats */}
          <mesh position={[0, 0.85, 0.4]}>
            <cylinderGeometry args={[0.45, 0.6, 0.5, 4]} />
            <meshStandardMaterial color="#7a3b12" />
          </mesh>
          <Flame position={[0, 1.25, 0.4]} />
          {[-1.6, 1.6].map((x) => (
            <mesh key={x} position={[x, 0.95, -1.2]}>
              <boxGeometry args={[1.3, 0.7, 0.8]} />
              <meshStandardMaterial color="#c9a45c" metalness={0.6} roughness={0.35} />
            </mesh>
          ))}
          <pointLight position={[0, 7, 5]} intensity={60} distance={22} color="#ffd9a0" />
          <pointLight position={[0, 2.5, 1]} intensity={12} distance={10} color="#ff7a2f" />
        </group>
      )}

      <Bulbs points={fairy} color="#ffe2a8" size={0.055} intensity={4} twinkle />
      <Bulbs points={garlands} color={MARIGOLD} size={0.085} intensity={1.6} />
    </group>
  );
}

function Flame(props: { position: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null!);
  const light = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const s = 1 + 0.12 * Math.sin(t * 13) + 0.08 * Math.sin(t * 7.3);
    ref.current.scale.set(1, s, 1);
    light.current.intensity = 6 + 2 * Math.sin(t * 11);
  });
  return (
    <group position={props.position}>
      <mesh ref={ref}>
        <coneGeometry args={[0.22, 0.6, 12]} />
        <meshStandardMaterial color="#ffb347" emissive="#ff7a1a" emissiveIntensity={4} toneMapped={false} />
      </mesh>
      <pointLight ref={light} intensity={6} distance={6} color="#ff8a3d" />
    </group>
  );
}
