import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import { computeWarmth } from '../solver/hall';
import type { Hall } from '../solver/types';
import { seatXZ, TABLE_RADIUS, type SeatInfo } from '../lib/seating';

interface Props {
  hall: Hall;
  seats: Map<string, SeatInfo>;
  wheelchairGuests: Set<string>;
  selected?: string;
  occupancy: Record<string, number>;
  showLabels: boolean;
  onSelect?: (id: string) => void;
}

const tmp = new THREE.Object3D();
const color = new THREE.Color();

export function Tables({ hall, seats, wheelchairGuests, selected, occupancy, showLabels, onSelect }: Props) {
  const tables = hall.tables;
  const totalSeats = tables.reduce((s, t) => s + t.seats, 0);
  const cloth = useRef<THREE.InstancedMesh>(null!);
  const top = useRef<THREE.InstancedMesh>(null!);
  const glow = useRef<THREE.InstancedMesh>(null!);
  const seatMesh = useRef<THREE.InstancedMesh>(null!);
  const backMesh = useRef<THREE.InstancedMesh>(null!);
  const warmth = useMemo(() => computeWarmth(hall).byTable, [hall]);

  // seats taken by wheelchair users have their chair removed
  const removed = useMemo(() => {
    const s = new Set<string>();
    for (const [gid, info] of seats) if (wheelchairGuests.has(gid)) s.add(`${info.tableId}:${info.seat}`);
    return s;
  }, [seats, wheelchairGuests]);

  useLayoutEffect(() => {
    tables.forEach((t, i) => {
      tmp.position.set(t.x, 0.38, t.z);
      tmp.rotation.set(0, 0, 0);
      tmp.scale.set(1, 1, 1);
      tmp.updateMatrix();
      cloth.current.setMatrixAt(i, tmp.matrix);
      tmp.position.set(t.x, 0.77, t.z);
      tmp.updateMatrix();
      top.current.setMatrixAt(i, tmp.matrix);
      tmp.position.set(t.x, 1.02, t.z);
      tmp.updateMatrix();
      glow.current.setMatrixAt(i, tmp.matrix);
      const w = warmth[t.id];
      color.setRGB(0.25 + 0.75 * w, 0.35 + 0.35 * w, 1 - 0.8 * w);
      glow.current.setColorAt(i, color);
    });
    cloth.current.instanceMatrix.needsUpdate = true;
    top.current.instanceMatrix.needsUpdate = true;
    glow.current.instanceMatrix.needsUpdate = true;
    if (glow.current.instanceColor) glow.current.instanceColor.needsUpdate = true;
  }, [tables, warmth]);

  useLayoutEffect(() => {
    let k = 0;
    for (const t of tables) {
      for (let s = 0; s < t.seats; s++) {
        const p = seatXZ(t, s);
        const gone = removed.has(`${t.id}:${s}`);
        const yaw = -p.angle + Math.PI / 2;
        tmp.rotation.set(0, yaw, 0);
        tmp.scale.setScalar(gone ? 0 : 1);
        tmp.position.set(p.x, 0.45, p.z);
        tmp.updateMatrix();
        seatMesh.current.setMatrixAt(k, tmp.matrix);
        const bx = t.x + Math.cos(p.angle) * 2.25, bz = t.z + Math.sin(p.angle) * 2.25;
        tmp.position.set(bx, 0.78, bz);
        tmp.updateMatrix();
        backMesh.current.setMatrixAt(k, tmp.matrix);
        k++;
      }
    }
    seatMesh.current.instanceMatrix.needsUpdate = true;
    backMesh.current.instanceMatrix.needsUpdate = true;
  }, [tables, removed]);

  // tables in use get a slightly brighter cloth
  useLayoutEffect(() => {
    tables.forEach((t, i) => {
      const used = (occupancy[t.id] ?? 0) > 0;
      color.set(t.id === selected ? '#fff4d6' : used ? '#f4ede4' : '#b9b1a8');
      cloth.current.setColorAt(i, color);
    });
    if (cloth.current.instanceColor) cloth.current.instanceColor.needsUpdate = true;
  }, [tables, occupancy, selected]);

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId !== undefined && onSelect) onSelect(tables[e.instanceId].id);
  };
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (onSelect) document.body.style.cursor = 'pointer';
  };
  const out = () => (document.body.style.cursor = '');

  const sel = tables.find((t) => t.id === selected);

  return (
    <group>
      <instancedMesh ref={cloth} args={[undefined, undefined, tables.length]} onClick={click} onPointerOver={over} onPointerOut={out}>
        <cylinderGeometry args={[TABLE_RADIUS + 0.06, TABLE_RADIUS + 0.22, 0.76, 32]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={top} args={[undefined, undefined, tables.length]}>
        <cylinderGeometry args={[TABLE_RADIUS + 0.06, TABLE_RADIUS + 0.06, 0.02, 32]} />
        <meshStandardMaterial color="#fffaf2" roughness={0.6} />
      </instancedMesh>
      {/* centrepiece candle: colour = how warm this table is */}
      <instancedMesh ref={glow} args={[undefined, undefined, tables.length]}>
        <sphereGeometry args={[0.16, 14, 14]} />
        <meshStandardMaterial emissive="#ffffff" emissiveIntensity={1.6} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={seatMesh} args={[undefined, undefined, totalSeats]}>
        <boxGeometry args={[0.46, 0.07, 0.46]} />
        <meshStandardMaterial color="#d8b25a" metalness={0.7} roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={backMesh} args={[undefined, undefined, totalSeats]}>
        <boxGeometry args={[0.46, 0.6, 0.06]} />
        <meshStandardMaterial color="#c9a14d" metalness={0.7} roughness={0.35} />
      </instancedMesh>

      {/* accessible tables: blue step-free ring */}
      {tables.filter((t) => t.accessible).map((t) => (
        <mesh key={t.id} position={[t.x, 0.02, t.z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[2.55, 2.75, 48]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} toneMapped={false} />
        </mesh>
      ))}

      {sel && <SelectionRing x={sel.x} z={sel.z} />}

      {showLabels &&
        tables.map((t) => (
          <Billboard key={t.id} position={[t.x, 1.75, t.z]}>
            <Text fontSize={0.42} color={t.id === selected ? '#ffd27a' : t.accessible ? '#7dd3fc' : '#f3e6ff'} outlineWidth={0.03} outlineColor="#140b1c" anchorX="center" anchorY="middle">
              {t.id.slice(1)}
            </Text>
          </Billboard>
        ))}
    </group>
  );
}

function SelectionRing({ x, z }: { x: number; z: number }) {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => {
    const s = 1 + 0.04 * Math.sin(clock.elapsedTime * 3);
    ref.current.scale.set(s, s, 1);
  });
  return (
    <mesh ref={ref} position={[x, 0.04, z]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[2.7, 3.0, 64]} />
      <meshBasicMaterial color="#ffc24a" toneMapped={false} transparent opacity={0.95} />
    </mesh>
  );
}
