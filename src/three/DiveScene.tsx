import { Line } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clock } from '@/engine/time';
import type { CityId } from '@/engine/types';
import { buildDive, GATES, newPose, SHEETS } from './dive';
import { diveState } from './diveState';
import { LEVEL_OFF } from './diveTiming';
import { damp, unproject } from './view';

const INK = '#0E1317';
const RED = '#D6342C';
const GATE_W = 0.5;
const GATE_H = 0.78;

function labelTexture(text: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const g = canvas.getContext('2d')!;
  g.fillStyle = color;
  g.font = '500 76px "Geist Mono Variable", ui-monospace, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A time gate across the track. The last one, in red, is the deadline. */
function Gate({ at, heading, label, final }: { at: THREE.Vector3; heading: number; label: string; final: boolean }) {
  const color = final ? RED : INK;
  const texture = useMemo(() => labelTexture(label, color), [label, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  const w = GATE_W / 2;
  const corners: [number, number, number][] = [[-w, 0.01, 0], [-w, GATE_H, 0], [w, GATE_H, 0], [w, 0.01, 0], [-w, 0.01, 0]];
  return (
    <group position={[at.x, 0, at.z]} rotation-y={heading}>
      <Line points={corners} color={color} worldUnits lineWidth={final ? 0.03 : 0.012} />
      <mesh position={[0, GATE_H + 0.09, 0]}>
        <planeGeometry args={[0.36, 0.135]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

const SLEEPER_GAP = 0.055;
const GAUGE = 0.045;
/** Twin rails and sleepers on the flown line. Passing sleepers are what make the speed readable. */
function Permanent({ track }: { track: THREE.CatmullRomCurve3 }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { rails, count, length } = useMemo(() => {
    const total = track.getLength();
    const steps = 260;
    const left: THREE.Vector3[] = [];
    const right: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const p = track.getPointAt(i / steps);
      const t = track.getTangentAt(i / steps);
      left.push(new THREE.Vector3(p.x - t.z * GAUGE, 0.104, p.z + t.x * GAUGE));
      right.push(new THREE.Vector3(p.x + t.z * GAUGE, 0.104, p.z - t.x * GAUGE));
    }
    return { rails: [left, right], count: Math.floor(total / SLEEPER_GAP), length: total };
  }, [track]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const f = Math.min(1, (i * SLEEPER_GAP) / length);
      const p = track.getPointAt(f);
      const t = track.getTangentAt(f);
      o.position.set(p.x, 0.096, p.z);
      o.rotation.y = Math.atan2(-t.x, -t.z);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [track, count, length]);
  return (
    <>
      {rails.map((r, i) => <Line key={i} points={r} color={INK} worldUnits lineWidth={0.007} />)}
      <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[GAUGE * 3.4, 0.006, 0.012]} />
        <meshBasicMaterial color="#7D8790" />
      </instancedMesh>
    </>
  );
}

/** A drawing frame hung in the air, square to the line of sight: border, margin and edge marks. */
function Sheet({ at, facing, size }: { at: THREE.Vector3; facing: THREE.Quaternion; size: number }) {
  const geometry = useMemo(() => {
    const v: number[] = [];
    const seg = (a: number, b: number, c: number, d: number): void => {
      v.push(a, 0, b, c, 0, d);
    };
    for (const k of [1, 0.93]) {
      seg(-k, -k, k, -k);
      seg(k, -k, k, k);
      seg(k, k, -k, k);
      seg(-k, k, -k, -k);
    }
    for (let i = -8; i <= 8; i++) {
      const t = i / 9;
      const len = i === 0 ? 0.18 : 0.07;
      seg(t, -1, t, -1 + len);
      seg(t, 1, t, 1 - len);
      seg(-1, t, -1 + len, t);
      seg(1, t, 1 - len, t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry} position={at} quaternion={facing} scale={size}>
      <lineBasicMaterial color={INK} transparent opacity={0.7} />
    </lineSegments>
  );
}

/** Flies the camera while the opening plays, and sets up what it flies through. */
export function DiveScene({ city, deadline }: { city: CityId; deadline: number }) {
  const { camera } = useThree();
  const path = useMemo(() => buildDive(city), [city]);
  const pose = useRef(newPose());
  const look = useRef({ x: 0, y: 0, frames: 0 });

  const gates = useMemo(
    () => GATES.map((f, i) => {
      const t = path.track.getTangentAt(f);
      return {
        key: f, at: path.track.getPointAt(f), heading: Math.atan2(-t.x, -t.z),
        label: clock(deadline - (GATES.length - 1 - i) * 5), final: i === GATES.length - 1,
      };
    }),
    [path, deadline],
  );
  const sheets = useMemo(() => {
    const probe = newPose();
    return SHEETS.map((altitude) => {
      let lo = 0;
      let hi = LEVEL_OFF;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (path.pose(mid, probe).position.y > altitude) lo = mid;
        else hi = mid;
      }
      const { position, target } = path.pose(lo, probe);
      // The frame is drawn in its own XZ plane, so point that plane's normal along the view.
      const facing = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), target.clone().sub(position).normalize());
      return { altitude, at: position.clone(), facing };
    });
  }, [path]);

  // Runs before the scene's own updates, so they see this frame's camera.
  useFrame((_, dt) => {
    const p = diveState.progress;
    const { position, target, roll, fov } = path.pose(p, pose.current);
    const l = look.current;
    l.x = damp(l.x, diveState.px, 3, dt);
    l.y = damp(l.y, diveState.py, 3, dt);
    camera.position.copy(position);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    camera.rotateY(-l.x * 0.09);
    camera.rotateX(-l.y * 0.05);
    camera.rotateZ(roll);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = fov;
      camera.near = Math.min(8, Math.max(0.02, position.y * 0.09));
      camera.far = 100 + position.y * 4;
      camera.updateProjectionMatrix();
    }
    const here = unproject(city, { x: position.x, y: -position.z });
    diveState.altitude = position.y;
    diveState.lat = here.lat;
    diveState.lon = here.lon;
    // The first frames compile shaders; the clock starts once they are through.
    if (++l.frames > 4) diveState.ready = true;
  });

  return (
    <>
      {sheets.map((s) => <Sheet key={s.altitude} at={s.at} facing={s.facing} size={s.altitude * 0.16 + 0.8} />)}
      <Permanent track={path.track} />
      {gates.map(({ key, ...g }) => <Gate key={key} {...g} />)}
    </>
  );
}
