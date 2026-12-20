import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useApp, type CameraRequest } from '../store';
import { seatMap, tableOccupancy } from '../lib/seating';
import { Venue } from './Venue';
import { Draught, Heaters, Heatmap } from './Climate';
import { Tables } from './Tables';
import { Guests } from './Guests';
import type { Hall } from '../solver/types';

export type HallVariant = 'landing' | 'planner' | 'guest';

const OVERVIEW: Record<HallVariant, [number, number, number, number, number, number]> = {
  landing: [26, 22, 34, 0, 0, -2],
  planner: [0, 34, 34, 0, 0, 1],
  guest: [0, 30, 36, 0, 0, 0],
};

function CameraRig({ hall, variant, request, seats, autoRotate }: { hall: Hall; variant: HallVariant; request: CameraRequest; seats: ReturnType<typeof seatMap>; autoRotate: boolean }) {
  const ref = useRef<CameraControls>(null!);
  const first = useRef(true);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const smooth = !first.current;
    first.current = false;
    if (request.kind === 'overview') {
      c.setLookAt(...OVERVIEW[variant], smooth);
    } else if (request.kind === 'table') {
      const t = hall.tables.find((x) => x.id === request.id);
      if (t) {
        const side = t.x >= 0 ? 1 : -1;
        c.setLookAt(t.x + 5 * side, 10, t.z + 11, t.x, 0.6, t.z, smooth);
      }
    } else if (request.kind === 'seat') {
      const s = seats.get(request.guestId);
      if (!s) return;
      if (request.pov) {
        // eye height from the guest's chair, looking at the mandap
        const stage = hall.features.find((f) => f.kind === 'stage');
        const tx = stage?.x ?? 0, tz = (stage?.z ?? -16) + 1;
        const dir = new THREE.Vector3(tx - s.x, 0, tz - s.z).normalize();
        c.setLookAt(s.x + dir.x * 0.4, 1.5, s.z + dir.z * 0.4, s.x + dir.x * 8, 1.9, s.z + dir.z * 8, smooth);
      } else {
        const out = new THREE.Vector3(Math.cos(s.angle), 0, Math.sin(s.angle));
        c.setLookAt(s.x + out.x * 7.5, 6.5, s.z + out.z * 7.5 + 2.5, s.x, 0.9, s.z, smooth);
      }
    }
  }, [request, hall, variant, seats]);

  useFrame((_, dt) => {
    if (autoRotate && ref.current && !ref.current.active) ref.current.azimuthAngle += dt * 0.06;
  });

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={0.5}
      maxDistance={90}
      maxPolarAngle={Math.PI / 2.05}
      smoothTime={0.6}
      draggingSmoothTime={0.15}
      dollySpeed={0.6}
    />
  );
}

export function Hall3D({ variant, interactive = true }: { variant: HallVariant; interactive?: boolean }) {
  const problem = useApp((s) => s.problem);
  const realPlan = useApp((s) => s.plan);
  const previewPlan = useApp((s) => s.previewPlan);
  const plan = variant === 'planner' ? realPlan : realPlan ?? previewPlan;
  const colorMode = useApp((s) => s.colorMode);
  const highlight = useApp((s) => s.highlight);
  const selectedTable = useApp((s) => s.selectedTable);
  const selectedGuest = useApp((s) => s.selectedGuest);
  const showHeatmap = useApp((s) => s.showHeatmap);
  const showDraught = useApp((s) => s.showDraught);
  const autoRotateSetting = useApp((s) => s.autoRotate);
  const camera = useApp((s) => s.camera);
  const selectTable = useApp((s) => s.selectTable);
  const selectGuest = useApp((s) => s.selectGuest);

  const seats = useMemo(() => seatMap(problem, plan), [problem, plan]);
  const occupancy = useMemo(() => tableOccupancy(problem, plan), [problem, plan]);
  const wheelchairGuests = useMemo(() => new Set(problem.guests.filter((g) => g.wheelchair).map((g) => g.id)), [problem.guests]);
  const labels = useMemo(() => new Map(problem.hall.tables.map((t) => [t.id, t.label])), [problem.hall]);
  const request = variant === 'landing' ? ({ kind: 'overview', nonce: 0 } as CameraRequest) : camera;

  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ fov: 42, near: 0.1, far: 400, position: OVERVIEW[variant].slice(0, 3) as [number, number, number] }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onPointerMissed={() => interactive && variant === 'planner' && selectTable(undefined, false)}
    >
      <color attach="background" args={['#0b0711']} />
      <fog attach="fog" args={['#0b0711', 60, 150]} />
      <ambientLight intensity={0.35} color="#b9a3ff" />
      <hemisphereLight args={['#6f5aa8', '#1a0f12', 0.55]} />
      <directionalLight position={[-20, 30, 15]} intensity={0.55} color="#9db7ff" />
      <Suspense fallback={null}>
        <Venue hall={problem.hall} />
        <Heaters hall={problem.hall} />
        <Draught hall={problem.hall} visible={showDraught || variant === 'landing'} />
        <Heatmap hall={problem.hall} visible={showHeatmap} />
        <Tables
          hall={problem.hall}
          seats={seats}
          wheelchairGuests={wheelchairGuests}
          selected={selectedTable}
          occupancy={occupancy}
          showLabels={variant !== 'landing'}
          onSelect={interactive ? (id) => selectTable(id) : undefined}
        />
        <Guests
          hall={problem.hall}
          guests={problem.guests}
          seats={seats}
          colorMode={colorMode}
          highlight={highlight}
          selected={selectedGuest}
          onSelect={interactive ? (id) => selectGuest(id) : undefined}
          tableLabel={(id) => labels.get(id) ?? id}
        />
      </Suspense>
      <CameraRig hall={problem.hall} variant={variant} request={request} seats={seats} autoRotate={variant === 'landing' || autoRotateSetting} />
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={0.85} luminanceSmoothing={0.2} intensity={1.15} radius={0.7} />
        <Vignette eskil={false} offset={0.2} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  );
}
