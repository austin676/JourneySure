import { Line, PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { MODES } from '@/components/ui/modes';
import { networks } from '@/data';
import { inPolygon } from '@/engine/geo';
import { rng } from '@/engine/rng';
import { vehiclesAt, type LiveVehicle } from '@/engine/schedule';
import { positionAt } from '@/engine/simulate';
import type { CityId, LatLon, Leg, Stop } from '@/engine/types';
import { useStore } from '@/store';
import { DIVE_CLEARANCE, newPose, buildDive, reveal } from './dive';
import { DiveScene } from './DiveScene';
import { diveState } from './diveState';
import { DIVE_ROUTE } from './diveTiming';
import { control, currentTime, damp, frameOf, prefersReducedMotion, project, smoothRing, unproject, type Hud, type RendererProps, type StageModel } from './view';

/** World units are kilometres: x east, z south, y up (heights are exaggerated). */
const at = (city: CityId, p: LatLon, y = 0): THREE.Vector3 => {
  const { x, y: n } = project(city, p);
  return new THREE.Vector3(x, y, -n);
};
const closed = <T,>(ring: T[]): T[] => [...ring, ring[0]];
const ll = ([lat, lon]: [number, number]): LatLon => ({ lat, lon });
const INK = '#14181F';
const RED = '#D63027';
const PAPER_DAY = '#F4F1EA';
const PAPER_NIGHT = '#0E1A2B';
const INK_NIGHT = '#7DD3FC';
const Y_BUS = 0.05;
const Y_RAIL = 0.07;
const Y_METRO = 0.2;
const yOf = (mode: string): number => (mode === 'metro' ? Y_METRO : mode === 'rail' ? Y_RAIL : Y_BUS);

// ---- city blocks ----------------------------------------------------------

const CELL = 0.25;
const TILT: Record<CityId, number> = { mumbai: -0.16, pune: 0.28 };

function segmentDistance(x: number, z: number, a: THREE.Vector3, b: THREE.Vector3): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = dx * dx + dz * dz;
  const t = len ? Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / len)) : 0;
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}

/** Seeded building footprints: dense near stops, clear of water and tracks. */
function buildBlocks(city: CityId): THREE.Matrix4[] {
  const net = networks[city];
  const rand = rng(`${city}:blocks`);
  const stops = Object.values(net.stops).map((s) => at(city, s));
  // Bucket stops and tracks so each cell only checks what is near it.
  const G = 2;
  const key = (x: number, z: number): string => `${Math.floor(x / G)},${Math.floor(z / G)}`;
  const near = new Map<string, THREE.Vector3[]>();
  for (const s of stops) for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
    const id = key(s.x + i * G, s.z + k * G);
    near.set(id, [...(near.get(id) ?? []), s]);
  }
  const clear: { a: THREE.Vector3; b: THREE.Vector3; r: number }[] = [];
  for (const l of net.lines) {
    if (l.mode === 'bus') continue;
    for (let i = 1; i < l.stops.length; i++) clear.push({ a: at(city, net.stops[l.stops[i - 1]]), b: at(city, net.stops[l.stops[i]]), r: 0.17 });
  }
  // The opening flies this stretch at street level, so it needs a wider corridor.
  const flown = DIVE_ROUTE[city].stops.map((s) => at(city, net.stops[s]));
  for (let i = 1; i < flown.length; i++) clear.push({ a: flown[i - 1], b: flown[i], r: DIVE_CLEARANCE });
  for (const r of net.geo.rivers) for (let i = 1; i < r.length; i++) clear.push({ a: at(city, ll(r[i - 1])), b: at(city, ll(r[i])), r: 0.28 });
  for (const r of net.geo.roads) for (let i = 1; i < r.path.length; i++) clear.push({ a: at(city, ll(r.path[i - 1])), b: at(city, ll(r.path[i])), r: 0.15 });

  for (const ring of net.geo.land) {
    const pts = closed(smoothRing(ring, 1)).map((p) => at(city, ll(p)));
    for (let i = 1; i < pts.length; i++) clear.push({ a: pts[i - 1], b: pts[i], r: 0.16 });
  }

  const b = net.bounds;
  const lo = at(city, { lat: b.minLat, lon: b.minLon });
  const hi = at(city, { lat: b.maxLat, lon: b.maxLon });
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), TILT[city]);
  const out: THREE.Matrix4[] = [];
  for (let gx = lo.x; gx < hi.x; gx += CELL) {
    for (let gz = hi.z; gz < lo.z; gz += CELL) {
      const roll = rand();
      const w = 0.12 + rand() * 0.12;
      const d = 0.12 + rand() * 0.12;
      const h = rand();
      const x = gx + (rand() - 0.5) * 0.06;
      const z = gz + (rand() - 0.5) * 0.06;
      const list = near.get(key(x, z));
      if (!list) continue;
      let ds = Infinity;
      for (const s of list) ds = Math.min(ds, Math.hypot(s.x - x, s.z - z));
      const density = Math.exp(-ds / 0.95);
      if (roll > density * 1.5) continue;
      const p = unproject(city, { x, y: -z });
      if (net.geo.land.length && !net.geo.land.some((poly) => inPolygon(p.lat, p.lon, poly))) continue;
      if (clear.some((c) => segmentDistance(x, z, c.a, c.b) < c.r)) continue;
      const height = 0.05 + density * (0.1 + 0.6 * h ** 3.2);
      out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height / 2, z), turn, new THREE.Vector3(w, height, d)));
    }
  }
  return out;
}

/** Tinted warm-gray boxes with inked edges and diagonal hatching on the shaded side: one draw call. */
const blockMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uFade: { value: 1 },
    uRise: { value: 1 },
    uCore: { value: new THREE.Vector2() },
    uBuild: { value: new THREE.Color('#E3DFD7') },
    uInk: { value: new THREE.Color('#14181F') },
  },
  vertexShader: /* glsl */ `
    uniform float uRise; uniform vec2 uCore;
    varying vec2 vUv; varying vec3 vN; varying vec3 vSize; varying float vDist; varying vec3 vPos;
    void main() {
      vUv = uv; vN = normal;
      vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vec4 world = instanceMatrix * vec4(position, 1.0);
      // During the opening, buildings rise from their footprints in a ring spreading from the core.
      float ring = clamp((uRise * 70.0 - distance(instanceMatrix[3].xz, uCore)) / 14.0, 0.0, 1.0);
      world.y *= mix(0.03, 1.0, ring * ring * (3.0 - 2.0 * ring));
      vPos = world.xyz;
      vec4 mv = modelViewMatrix * world;
      vDist = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uFade; uniform vec3 uBuild; uniform vec3 uInk;
    varying vec2 vUv; varying vec3 vN; varying vec3 vSize; varying float vDist; varying vec3 vPos;
    void main() {
      vec2 fw = fwidth(vUv);
      vec2 edge = min(vUv, 1.0 - vUv) / max(fw, vec2(1e-5));
      float ink = 1.0 - smoothstep(0.35, 1.25, min(edge.x, edge.y));
      float far = smoothstep(26.0, 62.0, vDist);
      ink *= mix(0.55, 0.16, far);
      float shade = 0.0;
      if (abs(vN.y) < 0.5) {
        float side = step(0.5, abs(vN.x));
        float k = (vPos.x + vPos.y * 1.6 + vPos.z) * 46.0;
        float w = fwidth(k);
        float hatch = 1.0 - smoothstep(0.0, max(w, 0.18), abs(fract(k) - 0.5) - 0.08);
        shade = side * hatch * 0.18 * (1.0 - smoothstep(0.35, 0.8, w)) + side * 0.055 + 0.025;
      }
      float a = clamp(ink + shade, 0.0, 1.0) * uFade;
      vec3 col = mix(uBuild, uInk, a);
      gl_FragColor = vec4(col, 1.0);
    }`,
});

function Blocks({ city, quiet }: { city: CityId; quiet: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const matrices = useMemo(() => buildBlocks(city), [city]);
  useLayoutEffect(() => {
    const { core } = buildDive(city);
    blockMaterial.uniforms.uCore.value.set(core.x, core.z);
  }, [city]);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);
  useFrame((_, dt) => {
    const u = blockMaterial.uniforms.uFade;
    u.value = damp(u.value, quiet ? 0.42 : 1, 3, dt);
    const p = diveState.progress;
    blockMaterial.uniforms.uRise.value = p < 1 ? reveal.blocks(p) : 2;
  });
  return (
    <instancedMesh key={city} ref={ref} args={[undefined, undefined, matrices.length]} material={blockMaterial} raycast={() => null}>
      <boxGeometry />
    </instancedMesh>
  );
}

// ---- ground ---------------------------------------------------------------

const groundShader = (hatch: boolean, spacing = 0.5, ink = 0.14): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: {
      uBg: { value: new THREE.Color(PAPER_DAY) },
      uInk: { value: new THREE.Color(INK) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vPos; varying float vDist;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vPos = w.xyz;
        vec4 mv = viewMatrix * w;
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBg; uniform vec3 uInk;
      varying vec3 vPos; varying float vDist;
      float rule(float v) { float w = fwidth(v); return (1.0 - smoothstep(0.0, w * 1.2, abs(fract(v - 0.5) - 0.5))) * (1.0 - smoothstep(0.25, 0.6, w)); }
      void main() {
        float a = ${hatch ? `rule(vPos.z / ${spacing.toFixed(3)}) * ${ink.toFixed(3)}` : 'max(rule(vPos.x), rule(vPos.z)) * 0.08'};
        a *= 1.0 - smoothstep(40.0, 95.0, vDist);
        gl_FragColor = vec4(mix(uBg, uInk, a), 1.0);
      }`,
  });
const landMaterial = groundShader(false);
const seaMaterial = groundShader(true);
const riverMaterial = groundShader(true, 0.09, 0.4);
riverMaterial.side = THREE.DoubleSide;

const RIVER_WIDTH = 0.26;
/** A flat strip along the river, plus its two banks. */
function riverShape(centre: THREE.Vector3[]): { strip: THREE.BufferGeometry; banks: [THREE.Vector3[], THREE.Vector3[]] } {
  const left: THREE.Vector3[] = [];
  const right: THREE.Vector3[] = [];
  centre.forEach((p, i) => {
    const a = centre[Math.max(0, i - 1)];
    const b = centre[Math.min(centre.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = (-(b.z - a.z) / len) * (RIVER_WIDTH / 2);
    const nz = ((b.x - a.x) / len) * (RIVER_WIDTH / 2);
    left.push(new THREE.Vector3(p.x + nx, 0.03, p.z + nz));
    right.push(new THREE.Vector3(p.x - nx, 0.03, p.z - nz));
  });
  const xyz: number[] = [];
  const index: number[] = [];
  left.forEach((l, i) => {
    xyz.push(l.x, 0.02, l.z, right[i].x, 0.02, right[i].z);
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  const strip = new THREE.BufferGeometry();
  strip.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  strip.setIndex(index);
  return { strip, banks: [left, right] };
}

function Ground({ city, inkColor }: { city: CityId; inkColor: string }) {
  const { geo } = networks[city];
  const coastal = geo.land.length > 0;
  const shapes = useMemo(
    () => geo.land.map((poly) => new THREE.Shape(smoothRing(poly).map((p) => {
      const { x, y } = project(city, ll(p));
      return new THREE.Vector2(x, y);
    }))),
    [city, geo],
  );
  const curve = (pts: [number, number][], y: number): THREE.Vector3[] =>
    new THREE.CatmullRomCurve3(pts.map((p) => at(city, ll(p), y)), false, 'centripetal').getPoints(pts.length * 5);
  const rivers = useMemo(() => geo.rivers.map((r) => riverShape(curve(r, 0))), [geo]);
  useEffect(() => () => rivers.forEach((r) => r.strip.dispose()), [rivers]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={coastal ? -0.12 : 0} material={coastal ? seaMaterial : landMaterial} raycast={() => null}>
        <planeGeometry args={[260, 260]} />
      </mesh>
      {coastal && (
        <mesh rotation-x={-Math.PI / 2} material={landMaterial} raycast={() => null}>
          <shapeGeometry args={[shapes]} />
        </mesh>
      )}
      {geo.land.map((poly, i) => (
        <Line key={`${city}-l${i}`} points={closed(smoothRing(poly)).map((p) => at(city, ll(p), 0.03))} color={inkColor} lineWidth={1.3} raycast={() => null} />
      ))}
      {rivers.map((r, i) => (
        <group key={`${city}-r${i}`}>
          <mesh geometry={r.strip} material={riverMaterial} raycast={() => null} />
          {r.banks.map((bank, k) => <Line key={k} points={bank} color={inkColor} lineWidth={1} raycast={() => null} />)}
        </group>
      ))}
      {geo.roads.map((r) => (
        <Line key={`${city}-${r.name}`} points={curve(r.path, 0.04)} color={inkColor} lineWidth={1} transparent opacity={0.28} raycast={() => null} />
      ))}
    </group>
  );
}

// ---- transit lines, stops, vehicles ---------------------------------------

/** Flat colour whose tube can be drawn in towards its centre line. */
function slimMaterial(): { material: THREE.MeshBasicMaterial; slim: { value: number } } {
  const slim = { value: 0 };
  const material = new THREE.MeshBasicMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSlim = slim;
    shader.vertexShader = `uniform float uSlim;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed -= normal * uSlim;');
  };
  return { material, slim };
}

function Tracks({ city, quiet, night }: { city: CityId; quiet: boolean; night: boolean }) {
  const net = networks[city];
  const tubes = useMemo(
    () => net.lines.filter((l) => l.mode !== 'bus').map((l) => {
      const path = new THREE.CatmullRomCurve3(l.track.map((s) => at(city, net.stops[s], yOf(l.mode))), false, 'centripetal', 0.2);
      const radius = l.mode === 'rail' ? 0.04 : 0.03;
      return { line: l, radius, geometry: new THREE.TubeGeometry(path, l.track.length * 8, radius, 5), ...slimMaterial() };
    }),
    [city, net],
  );
  useEffect(() => () => tubes.forEach((t) => {
    t.geometry.dispose();
    t.material.dispose();
  }), [tubes]);
  const drawn = useRef(-1);
  useEffect(() => {
    for (const t of tubes) t.material.color.set(quiet ? (night ? '#274160' : '#C2BEB6') : MODES[t.line.mode].color);
  }, [tubes, quiet, night]);
  useFrame(() => {
    const slim = reveal.slim(diveState.progress);
    for (const t of tubes) t.slim.value = slim * t.radius * 0.84;
    const share = reveal.lines(diveState.progress);
    if (share === drawn.current) return;
    drawn.current = share;
    // Whole rings only (5 sides, 2 triangles each), so the cut end stays clean.
    for (const { geometry } of tubes) {
      const rings = geometry.parameters.tubularSegments;
      geometry.setDrawRange(0, share >= 1 ? Infinity : Math.round(rings * share) * 30);
    }
  });
  useEffect(() => {
    drawn.current = -1;
  }, [tubes]);
  return (
    <group key={city}>
      {tubes.map(({ line, geometry, material }) => <mesh key={line.id} geometry={geometry} material={material} raycast={() => null} />)}
      {net.lines.filter((l) => l.mode === 'bus').map((l) => (
        <Line key={l.id} points={l.stops.map((s) => at(city, net.stops[s], Y_BUS))} color={quiet ? (night ? '#274160' : '#CBC7BF') : MODES.bus.color} lineWidth={1} dashed dashSize={0.22} gapSize={0.12} raycast={() => null} />
      ))}
    </group>
  );
}

const scratch = new THREE.Object3D();
const tmp = new THREE.Vector3();

function Stops({ city, hud, onPick }: { city: CityId; hud: Hud; onPick: (id: string) => void }) {
  const net = networks[city];
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = useMemo<Stop[]>(() => Object.values(net.stops), [net]);
  const pos = useMemo(() => list.map((s) => at(city, s, yOf(s.mode) + 0.04)), [city, list]);
  const hover = useRef(-1);
  useFrame(({ camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const grown = Math.max(0.001, reveal.stops(diveState.progress));
    for (let i = 0; i < list.length; i++) {
      // Hold a roughly constant size on screen.
      const s = camera.position.distanceTo(pos[i]) * (list[i].mode === 'bus' ? 0.0011 : 0.0021) * (hover.current === i ? 2.6 : 1) * grown;
      scratch.position.copy(pos[i]);
      scratch.rotation.set(0, 0, 0);
      scratch.scale.set(s, s * 0.5, s);
      scratch.updateMatrix();
      mesh.setMatrixAt(i, scratch.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  useEffect(() => {
    const mesh = ref.current!;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 80);
  }, [city]);
  const move = (e: ThreeEvent<PointerEvent>): void => {
    e.stopPropagation();
    const i = e.instanceId ?? -1;
    hover.current = i;
    if (i >= 0) {
      hud.stop({ name: list[i].name, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
      hud.cursor(list[i]);
    }
  };
  return (
    <instancedMesh
      key={city} ref={ref} args={[undefined, undefined, list.length]}
      onPointerMove={move}
      onPointerOut={() => {
        hover.current = -1;
        hud.stop(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta < 5 && e.instanceId !== undefined) onPick(list[e.instanceId].id);
      }}
    >
      <cylinderGeometry args={[1, 1, 1, 12]} />
      <meshBasicMaterial color={INK} />
    </instancedMesh>
  );
}

const MAX_VEHICLES = 900;
function Vehicles({ city, live, quiet }: { city: CityId; live: boolean; quiet: boolean }) {
  const net = networks[city];
  const ref = useRef<THREE.InstancedMesh>(null);
  const buffer = useRef<LiveVehicle[]>([]);
  const modeOf = useMemo(() => new Map(net.lines.map((l) => [l.id, l.mode])), [net]);
  const tick = useRef(0);
  useFrame(({ camera }) => {
    const mesh = ref.current;
    if (!mesh || tick.current++ % 2) return;
    const list = vehiclesAt(net, currentTime(live), buffer.current);
    const close = 0.45 - 0.2 * reveal.slim(diveState.progress);
    const n = Math.round(Math.min(MAX_VEHICLES, list.length) * reveal.vehicles(diveState.progress));
    for (let i = 0; i < n; i++) {
      const v = list[i];
      const mode = modeOf.get(v.lineId)!;
      const a = project(city, v);
      const b = project(city, { lat: v.toLat, lon: v.toLon });
      scratch.position.set(a.x, yOf(mode) + 0.08, -a.y);
      scratch.rotation.set(0, Math.atan2(b.y - a.y, b.x - a.x), 0);
      const s = Math.max(close, Math.min(1.1, camera.position.distanceTo(scratch.position) * 0.022));
      scratch.scale.set((mode === 'bus' ? 0.12 : 0.26) * s, 0.08 * s, 0.07 * s);
      scratch.updateMatrix();
      mesh.setMatrixAt(i, scratch.matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, MAX_VEHICLES]} frustumCulled={false} raycast={() => null}>
      <boxGeometry />
      <meshBasicMaterial color={quiet ? '#8B949B' : INK} />
    </instancedMesh>
  );
}

// ---- routes, pins, traveller ----------------------------------------------

/** Evenly spaced points, so the line can be drawn on at a steady pace. */
function routePoints(city: CityId, legs: Leg[], lift: number): THREE.Vector3[] {
  const raw: THREE.Vector3[] = [];
  for (const leg of legs) for (const p of leg.path) {
    const v = at(city, p, yOf(leg.mode) + lift);
    if (!raw.length || raw[raw.length - 1].distanceToSquared(v) > 1e-6) raw.push(v);
  }
  if (raw.length < 2) return [];
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < raw.length; i++) path.add(new THREE.LineCurve3(raw[i - 1], raw[i]));
  return path.getSpacedPoints(Math.min(400, Math.max(40, Math.round(path.getLength() * 10))));
}

type FatLine = { geometry: THREE.InstancedBufferGeometry };
function DrawnRoute({ points, width, color, opacity = 1 }: { points: THREE.Vector3[]; width: number; color: string; opacity?: number }) {
  const ref = useRef<FatLine | null>(null);
  const shown = useRef(prefersReducedMotion() ? 1 : 0);
  useFrame((_, dt) => {
    if (!ref.current) return;
    shown.current = damp(shown.current, 1.02, 2.4, Math.min(dt, 0.1));
    ref.current.geometry.instanceCount = Math.max(1, Math.ceil((points.length - 1) * Math.min(1, shown.current)));
  });
  return (
    <Line
      ref={ref as never} points={points} color={color} lineWidth={width} depthTest={false} renderOrder={color === RED ? 12 : 10}
      transparent opacity={opacity} raycast={() => null}
    />
  );
}

function Routes({ model }: { model: StageModel }) {
  const { city, routes, focusLeg } = model;
  const drawn = useMemo(() => routes.map((r) => ({ ...r, points: routePoints(city, r.legs, 0.1) })).filter((r) => r.points.length), [city, routes]);
  const focus = useMemo(() => (focusLeg ? routePoints(city, [focusLeg], 0.1) : []), [city, focusLeg]);
  return (
    <>
      {drawn.map((r) =>
        r.active ? (
          <group key={`${r.id}-on`}>
            <DrawnRoute points={r.points} color="#ffffff" width={8} opacity={0.9} />
            <DrawnRoute points={r.points} color={RED} width={focus.length ? 2.5 : 4} opacity={focus.length ? 0.6 : 1} />
          </group>
        ) : (
          <Line key={`${r.id}-off`} points={r.points} color="#9AA3AA" lineWidth={2} depthTest={false} renderOrder={8} transparent raycast={() => null} />
        ),
      )}
      {focus.length > 1 && <DrawnRoute key={focusLeg!.id} points={focus} color={RED} width={6} />}
    </>
  );
}

function Pin({ city, p }: { city: CityId; p: LatLon }) {
  const ref = useRef<THREE.Group>(null);
  const base = useMemo(() => at(city, p), [city, p]);
  useFrame(({ camera }) => {
    const s = pinHeight(camera.position.distanceTo(base));
    ref.current?.scale.set(s, s, s);
  });
  return (
    <group position={base}>
      <group ref={ref}>
        <mesh position-y={0.5} renderOrder={14} raycast={() => null}>
          <cylinderGeometry args={[0.012, 0.012, 1, 6]} />
          <meshBasicMaterial color={INK} depthTest={false} transparent />
        </mesh>
        <mesh position-y={0.02} renderOrder={14} raycast={() => null}>
          <cylinderGeometry args={[0.07, 0.07, 0.02, 20]} />
          <meshBasicMaterial color={INK} depthTest={false} transparent />
        </mesh>
      </group>
    </group>
  );
}

function Traveller({ city }: { city: CityId }) {
  const ref = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ camera, clock }) => {
    const { journey, t } = useStore.getState();
    const g = ref.current;
    if (!g) return;
    g.visible = !!journey;
    if (!journey) return;
    const pos = positionAt(journey, t);
    g.position.copy(at(city, pos.at, yOf(journey.legs[pos.index].mode) + 0.14));
    const s = camera.position.distanceTo(g.position) * 0.009;
    g.scale.setScalar(s);
    g.quaternion.copy(camera.quaternion);
    const beat = prefersReducedMotion() ? 0.4 : (clock.elapsedTime * 0.5) % 1;
    ring.current?.scale.setScalar(1 + beat * 1.6);
    if (ring.current) (ring.current.material as THREE.MeshBasicMaterial).opacity = 1 - beat;
  });
  return (
    <group ref={ref}>
      <mesh ref={ring} renderOrder={20} raycast={() => null}>
        <ringGeometry args={[1, 1.12, 40]} />
        <meshBasicMaterial color={RED} transparent depthTest={false} />
      </mesh>
      <mesh renderOrder={21} raycast={() => null}>
        <circleGeometry args={[0.95, 32]} />
        <meshBasicMaterial color="#ffffff" transparent depthTest={false} />
      </mesh>
      <mesh renderOrder={22} raycast={() => null}>
        <circleGeometry args={[0.68, 32]} />
        <meshBasicMaterial color={RED} transparent depthTest={false} />
      </mesh>
    </group>
  );
}

// ---- camera ---------------------------------------------------------------

const FOV = 30;
const POSE = {
  hero: { azimuth: -0.5, polar: 0.92 },
  plan: { azimuth: -0.28, polar: 0.74 },
  journey: { azimuth: 0.3, polar: 0.86 },
};

function Rig({ model, hud }: { model: StageModel; hud: Hud }) {
  const { camera, gl, size, pointer } = useThree();
  const frame = useMemo(() => frameOf(model), [model]);
  const still = useMemo(prefersReducedMotion, []);
  const s = useRef({ x: frame.x, z: -frame.y, dist: 60, azimuth: -1.1, polar: 0.6, px: 0, py: 0, time: 0, tick: 0 });
  const flew = useRef(false);
  const landing = useRef(0);

  useEffect(() => {
    const el = gl.domElement;
    let last: { x: number; y: number } | null = null;
    const down = (e: PointerEvent): void => {
      last = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent): void => {
      if (!last) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (e.shiftKey || e.buttons === 2) {
        control.spin -= dx * 0.005;
        return;
      }
      const k = (2 * s.current.dist * Math.tan((FOV * Math.PI) / 360)) / el.clientHeight;
      const a = s.current.azimuth;
      // Drag moves the ground with the pointer, whatever way the camera faces.
      const rx = -dx * k;
      const rz = (-dy * k) / Math.max(0.35, Math.cos(s.current.polar));
      control.panX += rx * Math.cos(a) + rz * Math.sin(a);
      control.panY -= -rx * Math.sin(a) + rz * Math.cos(a);
    };
    const up = (): void => {
      last = null;
    };
    const menu = (e: Event): void => e.preventDefault();
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    el.addEventListener('contextmenu', menu);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('contextmenu', menu);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const c = s.current;
    if (useStore.getState().intro === 'dive') {
      flew.current = true;
      return;
    }
    if (flew.current) {
      // Pick up low over the end of the flight, then climb to the page's own view.
      flew.current = false;
      landing.current = 1;
      const end = buildDive(model.city).pose(1, newPose()).position;
      Object.assign(c, { x: end.x, z: end.z, dist: 5, polar: 1.12, azimuth: POSE[model.view].azimuth - 0.7 });
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = FOV;
        camera.near = 0;
      }
    }
    c.time += dt;
    const pose = POSE[model.view];
    const hero = model.view === 'hero';
    const scroll = hero ? control.scroll : 0;
    const aspect = size.width / size.height;
    const reach = Math.tan((FOV * Math.PI) / 360);
    // Tilting foreshortens the north-south span, so it needs less distance.
    const polarTo = control.flat ? 0.02 : pose.polar - scroll * 0.34;
    const span = Math.max(frame.h * (0.55 + 0.45 * Math.cos(polarTo)), frame.w / aspect);
    const distTo = Math.min(120, ((span / (2 * reach)) * 1.12 * (1 - scroll * 0.42)) / control.zoom);
    const drift = still || control.flat ? 0 : Math.sin(c.time * 0.09) * (hero ? 0.12 : 0.05);
    const azimuthTo = control.flat ? 0 : pose.azimuth + control.spin + drift + scroll * 0.9;
    // After the opening, hold low over the city and climb out gently, so it is seen through the gate.
    landing.current = Math.max(0, landing.current - dt / 3.6);
    const rate = still ? 14 : 2 - 1.75 * landing.current ** 1.5;
    c.px = damp(c.px, still ? 0 : pointer.x, 2.5, dt);
    c.py = damp(c.py, still ? 0 : pointer.y, 2.5, dt);
    c.x = damp(c.x, frame.x + control.panX, rate * 1.15, dt);
    c.z = damp(c.z, -(frame.y + control.panY), rate * 1.15, dt);
    c.dist = damp(c.dist, distTo, rate, dt);
    c.azimuth = damp(c.azimuth, azimuthTo, rate, dt);
    c.polar = damp(c.polar, polarTo, rate, dt);
    const az = c.azimuth + c.px * 0.045;
    const po = Math.min(1.25, Math.max(0.01, c.polar + c.py * 0.03));
    camera.position.set(c.x + c.dist * Math.sin(po) * Math.sin(az), c.dist * Math.cos(po), c.z + c.dist * Math.sin(po) * Math.cos(az));
    // A near plane that scales with distance keeps thin layers from flickering.
    const near = Math.max(0.1, c.dist * 0.12);
    if (Math.abs(camera.near - near) > near * 0.05) {
      camera.near = near;
      camera.far = c.dist * 6 + 80;
      camera.updateProjectionMatrix();
    }
    camera.up.set(0, 1, 0);
    camera.lookAt(c.x, 0, c.z);
    if (c.tick++ % 10 === 0) hud.scale((2 * c.dist * reach) / size.height);
  });
  return null;
}

interface LabelSpec {
  key: string;
  text: string;
  at: LatLon;
  pin: boolean;
}
const pinHeight = (distance: number): number => Math.max(0.35, distance * 0.045);

/** Moves the DOM labels to their projected positions each frame. */
function LabelTracker({ city, labels, nodes }: { city: CityId; labels: LabelSpec[]; nodes: RefObject<Map<string, HTMLSpanElement>> }) {
  const base = useMemo(() => labels.map((l) => at(city, l.at)), [city, labels]);
  useFrame(({ camera, size }) => {
    labels.forEach((l, i) => {
      const el = nodes.current.get(l.key);
      if (!el) return;
      tmp.copy(base[i]);
      if (l.pin) tmp.y = pinHeight(camera.position.distanceTo(tmp));
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * size.width;
      const y = (0.5 - tmp.y * 0.5) * size.height;
      el.style.visibility = tmp.z < 1 ? 'visible' : 'hidden';
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${l.pin ? '-1px, -100%' : '-50%, -50%'})`;
    });
  });
  return null;
}

/** Reports the ground coordinate under the pointer. */
function CursorPlane({ city, hud }: { city: CityId; hud: Hud }) {
  return (
    <mesh
      rotation-x={-Math.PI / 2} position-y={-0.06} visible={false}
      onPointerMove={(e) => {
        tmp.copy(e.point);
        hud.cursor(unproject(city, { x: tmp.x, y: -tmp.z }));
      }}
      onPointerOut={() => hud.cursor(null)}
    >
      <planeGeometry args={[260, 260]} />
      <meshBasicMaterial />
    </mesh>
  );
}

export default function Scene({ model, hud, onPick, onFail }: RendererProps & { onFail: () => void }) {
  const [dpr, setDpr] = useState(Math.min(1.5, window.devicePixelRatio));
  const [awake, setAwake] = useState(!document.hidden);
  useEffect(() => {
    const on = (): void => setAwake(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  // Unmounting also drops the GL context; only a loss while mounted is a failure.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const { city, live } = model;
  const diving = useStore((s) => s.intro === 'dive');
  const night = useStore((s) => s.theme === 'night');
  const deadline = useStore((s) => s.drafts[city].deadline);
  const quiet = !diving && model.routes.length > 0;
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  useEffect(() => {
    const bg = night ? PAPER_NIGHT : PAPER_DAY;
    const ink = night ? INK_NIGHT : INK;
    const build = night ? '#162842' : '#E3DFD7';
    glRef.current?.setClearColor(bg);
    blockMaterial.uniforms.uBuild.value.set(build);
    blockMaterial.uniforms.uInk.value.set(ink);
    for (const mat of [landMaterial, seaMaterial, riverMaterial]) {
      mat.uniforms.uBg.value.set(bg);
      mat.uniforms.uInk.value.set(ink);
    }
  }, [night]);
  const nodes = useRef(new Map<string, HTMLSpanElement>());
  const { origin, dest } = model;
  const labels = useMemo<LabelSpec[]>(
    () => [
      ...networks[city].geo.labels.map((l) => ({ key: l.text, text: l.text, at: ll(l.at), pin: false })),
      ...(origin ? [{ key: '@from', text: origin.name, at: origin, pin: true }] : []),
      ...(dest ? [{ key: '@to', text: dest.name, at: dest, pin: true }] : []),
    ],
    [city, origin, dest],
  );
  return (
    <>
    <Canvas
      dpr={dpr}
      frameloop={awake ? 'always' : 'never'}
      camera={{ fov: FOV, near: 0.1, far: 260, position: [0, 40, 40] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      flat
      onCreated={({ gl }) => {
        glRef.current = gl;
        gl.setClearColor(night ? PAPER_NIGHT : PAPER_DAY);
        gl.domElement.addEventListener('webglcontextlost', () => {
          if (alive.current) onFail();
        });
      }}
      aria-label={`3D model of ${networks[city].name}`}
      className="cursor-crosshair touch-none"
    >
      <PerformanceMonitor
        onIncline={() => setDpr(Math.min(1.75, window.devicePixelRatio))}
        onDecline={() => setDpr(1)}
        flipflops={3}
        onFallback={() => setDpr(1)}
      />
      <Rig model={model} hud={hud} />
      <Ground city={city} inkColor={night ? INK_NIGHT : INK} />
      <Blocks city={city} quiet={quiet} />
      <Tracks city={city} quiet={quiet} night={night} />
      <Vehicles city={city} live={live} quiet={quiet} />
      <Stops city={city} hud={hud} onPick={onPick} />
      {diving ? (
        <DiveScene city={city} deadline={Number.isFinite(deadline) ? deadline : 570} />
      ) : (
        <>
          <Routes model={model} />
          {model.origin && <Pin city={city} p={model.origin} />}
          {model.dest && <Pin city={city} p={model.dest} />}
          {live && <Traveller city={city} />}
        </>
      )}
      <CursorPlane city={city} hud={hud} />
      <LabelTracker city={city} labels={labels} nodes={nodes} />
    </Canvas>
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" style={{ display: diving ? 'none' : undefined }}>
      {labels.map((l) => (
        <span
          key={l.key}
          ref={(el) => {
            if (el) nodes.current.set(l.key, el);
            else nodes.current.delete(l.key);
          }}
          className={l.pin ? 'absolute top-0 left-0 border border-ink bg-white px-2 text-[13px] leading-6 whitespace-nowrap' : 'absolute top-0 left-0 eyebrow whitespace-nowrap'}
          style={{ visibility: 'hidden', ...(l.pin ? {} : { letterSpacing: '0.16em', fontSize: 10 }) }}
        >
          {l.text}
        </span>
      ))}
    </div>
    </>
  );
}
