import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { Guest, Hall } from '../solver/types';
import { AGE_COLOR, SIDE_COLOR, type SeatInfo } from '../lib/seating';
import type { ColorMode } from '../store';

interface Props {
  hall: Hall;
  guests: Guest[];
  seats: Map<string, SeatInfo>;
  colorMode: ColorMode;
  highlight: string[];
  selected?: string;
  onSelect?: (id: string) => void;
  tableLabel: (id: string) => string;
}

const tmp = new THREE.Object3D();
const c = new THREE.Color();
const white = new THREE.Color('#ffffff');
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function baseColor(g: Guest, mode: ColorMode): string {
  if (mode === 'side') return SIDE_COLOR[g.side];
  if (mode === 'age') return AGE_COLOR[g.age];
  if (g.wheelchair) return '#38bdf8';
  if (g.age === 'elder' || g.age === 'infant') return '#ff9f1c';
  if (g.vip) return '#e879f9';
  return '#6b6478';
}

/** Where a guest waits before they're seated: the courtyard outside the entrance. */
function crowdSpot(i: number, hall: Hall) {
  const cols = 34;
  const row = Math.floor(i / cols), col = i % cols;
  const jx = Math.sin(i * 12.9898) * 0.25, jz = Math.cos(i * 78.233) * 0.25;
  return { x: -16 + col * (32 / (cols - 1)) + jx, z: hall.depth / 2 + 2.2 + row * 0.85 + jz };
}

export function Guests({ hall, guests, seats, colorMode, highlight, selected, onSelect, tableLabel }: Props) {
  const N = guests.length;
  const CAP = Math.max(N, 1) + 16; // room for late RSVPs without re-creating meshes
  const body = useRef<THREE.InstancedMesh>(null!);
  const head = useRef<THREE.InstancedMesh>(null!);
  const wheels = useRef<THREE.InstancedMesh>(null!);
  const [hover, setHover] = useState<number | null>(null);

  const anim = useRef({
    from: new Float32Array(CAP * 3),
    to: new Float32Array(CAP * 3),
    cur: new Float32Array(CAP * 3),
    start: new Float32Array(CAP),
    dur: new Float32Array(CAP).fill(1),
    seated: new Uint8Array(CAP),
    init: new Uint8Array(CAP),
    until: 0,
  });

  // keep buffers large enough
  if (anim.current.cur.length < CAP * 3) {
    const grow = (a: Float32Array, n: number) => {
      const b = new Float32Array(n);
      b.set(a);
      return b;
    };
    const a = anim.current;
    a.from = grow(a.from, CAP * 3);
    a.to = grow(a.to, CAP * 3);
    a.cur = grow(a.cur, CAP * 3);
    a.start = grow(a.start, CAP);
    const d = new Float32Array(CAP).fill(1);
    d.set(a.dur);
    a.dur = d;
    const s = new Uint8Array(CAP);
    s.set(a.seated);
    a.seated = s;
    const ii = new Uint8Array(CAP);
    ii.set(a.init);
    a.init = ii;
  }

  const wheelchairIdx = useMemo(() => guests.map((g, i) => (g.wheelchair ? i : -1)).filter((i) => i >= 0), [guests]);
  const scaleOf = useMemo(() => guests.map((g) => (g.age === 'infant' ? 0.5 : g.age === 'child' ? 0.72 : g.age === 'elder' ? 0.95 : 1)), [guests]);

  // targets -> start animations
  useEffect(() => {
    const a = anim.current;
    const now = performance.now() / 1000;
    const anySeatedBefore = a.seated.some((v) => v === 1);
    // stagger guests table by table when the hall fills up for the first time
    const order = guests
      .map((g, i) => ({ i, s: seats.get(g.id) }))
      .sort((x, y) => (x.s?.tableId ?? '').localeCompare(y.s?.tableId ?? '', undefined, { numeric: true }));
    const rank = new Map(order.map((o, k) => [o.i, k]));
    let maxEnd = 0;
    guests.forEach((g, i) => {
      const s = seats.get(g.id);
      const target = s ? { x: s.x, z: s.z } : crowdSpot(i, hall);
      const ty = 0;
      const tx = target.x, tz = target.z;
      if (!a.init[i]) {
        // first appearance: start in the courtyard
        const cs = crowdSpot(i, hall);
        a.cur[i * 3] = cs.x;
        a.cur[i * 3 + 1] = 0;
        a.cur[i * 3 + 2] = cs.z;
        a.init[i] = 1;
      }
      const dx = tx - a.to[i * 3], dz = tz - a.to[i * 3 + 2];
      const changed = Math.abs(dx) + Math.abs(dz) > 0.01 || a.seated[i] !== (s ? 1 : 0);
      if (!changed && a.to[i * 3] !== 0) return;
      a.from.set([a.cur[i * 3], a.cur[i * 3 + 1], a.cur[i * 3 + 2]], i * 3);
      a.to.set([tx, ty, tz], i * 3);
      const dist = Math.hypot(tx - a.cur[i * 3], tz - a.cur[i * 3 + 2]);
      const delay = !anySeatedBefore && s ? (rank.get(i) ?? 0) * 0.0065 : 0.15 + Math.random() * 0.25;
      a.start[i] = now + delay;
      a.dur[i] = Math.min(3.2, 0.9 + dist * 0.045);
      a.seated[i] = s ? 1 : 0;
      maxEnd = Math.max(maxEnd, a.start[i] + a.dur[i]);
    });
    a.until = Math.max(a.until, maxEnd + 0.1);
  }, [seats, guests, hall]);

  // colours
  const hiSet = useMemo(() => new Set(highlight), [highlight]);
  useLayoutEffect(() => {
    guests.forEach((g, i) => {
      c.set(baseColor(g, colorMode));
      body.current.setColorAt(i, c);
      c.set(g.age === 'elder' ? '#e8d7c8' : '#f1c9a5');
      head.current.setColorAt(i, c);
    });
    if (body.current.instanceColor) body.current.instanceColor.needsUpdate = true;
    if (head.current.instanceColor) head.current.instanceColor.needsUpdate = true;
  }, [guests, colorMode]);

  const lastPulse = useRef(false);
  useFrame(({ clock }) => {
    const a = anim.current;
    const now = performance.now() / 1000;
    const moving = now < a.until;
    const pulse = hiSet.size > 0 || selected !== undefined;
    if (moving || !a.init[0] || body.current.count !== N) {
      body.current.count = N;
      head.current.count = N;
      for (let i = 0; i < N; i++) {
        const t = Math.min(1, Math.max(0, (now - a.start[i]) / a.dur[i]));
        const e = ease(t);
        const x = a.from[i * 3] + (a.to[i * 3] - a.from[i * 3]) * e;
        const z = a.from[i * 3 + 2] + (a.to[i * 3 + 2] - a.from[i * 3 + 2]) * e;
        const travel = Math.hypot(a.to[i * 3] - a.from[i * 3], a.to[i * 3 + 2] - a.from[i * 3 + 2]);
        const hop = travel > 0.5 ? Math.abs(Math.sin(e * Math.PI * Math.max(2, Math.round(travel / 2.5)))) * 0.18 : 0;
        a.cur[i * 3] = x;
        a.cur[i * 3 + 2] = z;
        a.cur[i * 3 + 1] = hop;
        const seatedNow = a.seated[i] && t >= 1;
        const sc = scaleOf[i];
        const by = (seatedNow ? 0.78 : 0.95) * sc + hop;
        tmp.position.set(x, by, z);
        tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(sc);
        tmp.updateMatrix();
        body.current.setMatrixAt(i, tmp.matrix);
        tmp.position.set(x, by + 0.5 * sc, z);
        tmp.updateMatrix();
        head.current.setMatrixAt(i, tmp.matrix);
      }
      body.current.instanceMatrix.needsUpdate = true;
      head.current.instanceMatrix.needsUpdate = true;
      // wheelchair wheels follow their rider
      wheelchairIdx.forEach((i, k) => {
        const x = a.cur[i * 3], z = a.cur[i * 3 + 2];
        const yaw = Math.atan2(x, z);
        for (const side of [-1, 1]) {
          tmp.position.set(x + Math.cos(yaw) * 0.28 * side, 0.3, z - Math.sin(yaw) * 0.28 * side);
          tmp.rotation.set(0, yaw + Math.PI / 2, 0);
          tmp.scale.setScalar(1);
          tmp.updateMatrix();
          wheels.current.setMatrixAt(k * 2 + (side > 0 ? 1 : 0), tmp.matrix);
        }
      });
      wheels.current.count = wheelchairIdx.length * 2;
      wheels.current.instanceMatrix.needsUpdate = true;
    }
    if (pulse || lastPulse.current) {
      const k = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 5);
      for (let i = 0; i < N; i++) {
        const id = guests[i].id;
        const on = id === selected || hiSet.has(id);
        if (!on && !lastPulse.current) continue;
        c.set(baseColor(guests[i], colorMode));
        if (on) c.lerp(white, 0.35 + 0.55 * k);
        body.current.setColorAt(i, c);
      }
      if (body.current.instanceColor) body.current.instanceColor.needsUpdate = true;
      lastPulse.current = pulse;
    }
  });

  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId !== undefined && onSelect) onSelect(guests[e.instanceId].id);
  };
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId !== undefined) {
      setHover(e.instanceId);
      document.body.style.cursor = 'pointer';
    }
  };
  const out = () => {
    setHover(null);
    document.body.style.cursor = '';
  };

  const sel = selected ? guests.findIndex((g) => g.id === selected) : -1;
  const hg = hover !== null ? guests[hover] : undefined;
  const hs = hg ? seats.get(hg.id) : undefined;

  return (
    <group>
      <instancedMesh ref={body} args={[undefined, undefined, CAP]} onClick={pick} onPointerMove={over} onPointerOut={out} frustumCulled={false}>
        <capsuleGeometry args={[0.2, 0.42, 4, 10]} />
        <meshStandardMaterial roughness={0.55} metalness={0.05} />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, CAP]} onClick={pick} onPointerMove={over} onPointerOut={out} frustumCulled={false}>
        <sphereGeometry args={[0.15, 14, 14]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={wheels} args={[undefined, undefined, Math.max(2, CAP)]} frustumCulled={false}>
        <torusGeometry args={[0.28, 0.035, 8, 20]} />
        <meshStandardMaterial color="#7dd3fc" emissive="#0ea5e9" emissiveIntensity={0.6} metalness={0.6} roughness={0.3} />
      </instancedMesh>

      {sel >= 0 && <SeatPin anim={anim} index={sel} />}

      {hg && (
        <Html position={[anim.current.cur[hover! * 3], 2.1, anim.current.cur[hover! * 3 + 2]]} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
          <div className="glass rounded-xl px-3 py-2 text-xs whitespace-nowrap">
            <div className="font-semibold text-[13px]">{hg.name}</div>
            <div className="text-white/60">{hg.relation ?? hg.familyName}</div>
            {hs && <div className="text-marigold mt-0.5">{tableLabel(hs.tableId)} · seat {hs.seat + 1}</div>}
          </div>
        </Html>
      )}
    </group>
  );
}

function SeatPin({ anim, index }: { anim: React.RefObject<{ cur: Float32Array }>; index: number }) {
  const ref = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    const a = anim.current!;
    ref.current.position.set(a.cur[index * 3], 2.15 + Math.sin(clock.elapsedTime * 3) * 0.15, a.cur[index * 3 + 2]);
    ref.current.rotation.y = clock.elapsedTime * 1.5;
  });
  return (
    <group ref={ref}>
      <mesh rotation-x={Math.PI}>
        <coneGeometry args={[0.22, 0.5, 16]} />
        <meshStandardMaterial color="#ffc24a" emissive="#ff9f1c" emissiveIntensity={2.5} toneMapped={false} />
      </mesh>
      <pointLight intensity={4} distance={4} color="#ffc24a" />
    </group>
  );
}
