import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, Group, InstancedMesh,
  LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, Object3D, OctahedronGeometry,
  PerspectiveCamera, Points, PointsMaterial, Quaternion, Raycaster, Scene, ShaderMaterial, SphereGeometry, Spherical, Vector2, Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { AtlasImaCount, AtlasKind, AtlasMode, AtlasRelation } from './contract.ts';
import { globeRadius, sceneKey, zoomIntent } from './layout.ts';
import type { AtlasLayout, ScenePoint, Vec3 } from './layout.ts';

const ink = {
  class: '#74c7f4', division: '#7fccea', subdivision: '#a2dfeb', family: '#86c9ed',
  supergroup: '#7ccadf', group: '#8bdccc', subgroup: '#ade6db', mineral: '#f1c879',
  variety: '#bca8e8', pending: '#a6b3c4', unplaced: '#839cb7',
} satisfies Record<AtlasKind, string>;

const tint = { chemical: '#daba73', structural: '#73cff0', other: '#af9dd7' };
const homeUnit = 13.8;
const viewVector = new Vector3(0, 0.08, 1).normalize();
const mapViewVector = new Vector3(0, 1.38, 1).normalize();

function lineMesh(lines: [Vec3, Vec3][], color: string, opacity: number) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(lines.flat(2), 3));
  const material = new LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  return new LineSegments(geometry, material);
}

function dispose(group: Group) {
  group.traverse(object => {
    if (object instanceof Mesh || object instanceof LineSegments || object instanceof Points) {
      object.geometry.dispose();
      object.material.dispose();
      if (object instanceof InstancedMesh) object.dispose();
    }
  });
  group.clear();
}

function spherePoint(latitude: number, longitude: number): Vec3 {
  const radius = globeRadius + 0.014;
  return [
    radius * Math.cos(latitude) * Math.sin(longitude),
    radius * Math.sin(latitude),
    radius * Math.cos(latitude) * Math.cos(longitude),
  ];
}

function globeGuide() {
  const guide = new Group();
  guide.add(new Mesh(new SphereGeometry(globeRadius, 56, 32), new ShaderMaterial({
    vertexShader: `
      varying vec3 surfaceNormal;
      varying vec3 vertex;
      void main() {
        surfaceNormal = normalize(normalMatrix * normal);
        vertex = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 surfaceNormal;
      varying vec3 vertex;
      void main() {
        vec3 n = normalize(surfaceNormal);
        float light = max(dot(n, normalize(vec3(-0.55, 0.65, 0.75))), 0.0);
        float rim = pow(1.0 - abs(n.z), 2.7);
        float cloud = sin(vertex.x * 0.91 + vertex.y * 1.1) * sin(vertex.y * 1.8 + vertex.z * 1.6);
        vec3 color = vec3(0.021, 0.058, 0.103) + light * vec3(0.022, 0.095, 0.15);
        color += rim * vec3(0.045, 0.15, 0.22) + vec3(0.012, 0.025, 0.037) * cloud;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })));
  const graticule: [Vec3, Vec3][] = [];
  const equator: [Vec3, Vec3][] = [];
  for (let lat = -75; lat <= 75; lat += 15) {
    const collection = lat === 0 ? equator : graticule;
    const latitude = lat * Math.PI / 180;
    for (let lon = 0; lon < 360; lon += 6) {
      collection.push([spherePoint(latitude, lon * Math.PI / 180), spherePoint(latitude, (lon + 6) * Math.PI / 180)]);
    }
  }
  for (let lon = 0; lon < 360; lon += 15) {
    const longitude = lon * Math.PI / 180;
    for (let lat = -90; lat < 90; lat += 6) {
      graticule.push([spherePoint(lat * Math.PI / 180, longitude), spherePoint((lat + 6) * Math.PI / 180, longitude)]);
    }
  }
  guide.add(lineMesh(graticule, '#477c9d', 0.54), lineMesh(equator, '#a8c9dc', 0.55));
  return guide;
}

function universeGuide() {
  const guide = new Group();
  const loops: [Vec3, Vec3][] = [];
  for (const radius of [1.7, 2.9, 4.0, 5.2]) {
    const orbital = (angle: number): Vec3 => [radius * Math.cos(angle), radius * 0.59 * Math.sin(angle), radius * 0.22 * Math.sin(angle)];
    for (let step = 0; step < 100; step++) {
      loops.push([orbital(step * Math.PI / 50), orbital((step + 0.75) * Math.PI / 50)]);
    }
  }
  guide.add(lineMesh(loops, '#567895', 0.36));
  return guide;
}

function starField() {
  const geometry = new BufferGeometry();
  const points: number[] = [];
  for (let index = 0; index < 760; index++) {
    const y = 1 - 2 * (index + 0.5) / 760;
    const theta = index * 2.39996323;
    const orbit = 29 * Math.sqrt(1 - y * y);
    points.push(orbit * Math.cos(theta), 29 * y, orbit * Math.sin(theta));
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  return new Points(geometry, new PointsMaterial({ color: '#8cadd1', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.35 }));
}

interface SceneCallbacks {
  onPick: (id: string) => void;
  onUp: () => void;
  onInspect: () => void;
  onFocus: (id: string | null) => void;
  onFailure: () => void;
}

interface RenderPoint extends ScenePoint {
  world: Vector3;
  label: HTMLButtonElement | null;
  x: number;
  y: number;
  onscreen: boolean;
}

export function createScene(surface: HTMLElement, callbacks: SceneCallbacks) {
  const stage = surface.parentElement!;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    alpha: true, antialias: true, depth: true, stencil: false, powerPreference: 'low-power',
  });
  if (!context) throw new Error('WebGL 2 unavailable');
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  canvas.setAttribute('aria-hidden', 'true');
  surface.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(43, 1, 0.1, 80);
  camera.position.copy(viewVector).multiplyScalar(homeUnit);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.14;
  controls.rotateSpeed = 0.62;
  controls.zoomSpeed = 0.92;
  const light = new DirectionalLight('#eaf7ff', 2.6);
  light.position.set(-3, 7, 8);
  const stars = starField();
  const guide = new Group();
  const graph = new Group();
  const systems = new Group();
  scene.add(guide, graph, systems, stars, light, new AmbientLight('#73a6d8', 1.6));

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const projected = new Vector3();
  const sight = new Vector3();
  const rotation = new Quaternion();
  const unrotated = new Quaternion();
  const homeTarget = new Vector3();
  const ray = new Raycaster();
  const pointer = new Vector2();
  let tiles: InstancedMesh<BoxGeometry, MeshStandardMaterial> | undefined;
  let tilePoints: RenderPoint[] = [];
  let imaCounts: ReadonlyMap<string, AtlasImaCount> | undefined;
  let mapExtent: AtlasLayout['mapExtent'];
  let treeExtent: AtlasLayout['treeExtent'];
  let points: RenderPoint[] = [];
  let selected: string | null = null;
  let mode: AtlasMode | undefined;
  let hasParent = false;
  let hasLayout = false;
  let width = 1;
  let height = 1;
  let homeDistance = homeUnit;
  let zoomBaseline = homeUnit;
  let previousDistance = homeUnit;
  let frame = 0;
  let visible = true;
  let disposed = false;
  let programmatic = false;
  let zoomLocked = false;
  let aim: [number, number] | null = null;
  let aimedId: string | null = null;
  let pointerStart: [number, number, number] | null = null;
  let flight: {
    start: number; direction: Vector3; spin: Quaternion; fromDistance: number; toDistance: number;
    oldTarget: Vector3; target: Vector3; id: string | null;
  } | undefined;

  function invalidate() {
    if (!frame && visible && !disposed) frame = requestAnimationFrame(draw);
  }

  function project() {
    camera.updateMatrixWorld();
    for (const point of points) {
      projected.copy(point.world).project(camera);
      point.x = (projected.x + 1) * 0.5 * width;
      point.y = (1 - projected.y) * 0.5 * height;
      const front = mode !== 'globe' || point.world.dot(sight.subVectors(camera.position, point.world)) > 0;
      point.onscreen = front && projected.z > -1 && projected.z < 1
        && point.x > 10 && point.y > 12 && point.x < width - 10 && point.y < height - 12;
    }
  }

  function placeLabels() {
    const priority = (point: RenderPoint) => sceneKey(point) === selected ? 0 : point.role === 'scope' ? 1
      : point.zoomable || imaCounts?.has(point.node.id) ? 2 : 3;
    const horizontalGap = mode === 'map' ? (width < 560 ? 66 : 95) : 98;
    const verticalGap = treeExtent ? Math.min(27, height * 0.072) : 40;
    const shown: RenderPoint[] = [];
    for (const point of [...points].sort((a, b) => priority(a) - priority(b))) {
      if (!point.label) continue;
      const labelX = treeExtent ? Math.max(8, Math.min(width - 84, point.x)) : Math.max(42, Math.min(width - 42, point.x));
      const labelY = Math.max(10, Math.min(height - 43, point.y));
      const open = point.onscreen && (priority(point) < 2 || shown.length < (treeExtent ? 30 : 12)
        && !shown.some(other => Math.abs(other.x - point.x) < horizontalGap && Math.abs(other.y - point.y) < verticalGap));
      const badge = point.onscreen && !open && Boolean(imaCounts?.has(point.node.id));
      point.label.dataset.visible = String(open);
      point.label.dataset.badgeOnly = String(badge);
      if (open || badge) {
        if (open) shown.push(point);
        point.label.style.setProperty('--ma-x', labelX.toFixed(1) + 'px');
        point.label.style.setProperty('--ma-y', labelY.toFixed(1) + 'px');
      }
    }
  }

  function draw(now: number) {
    frame = 0;
    if (flight) {
      const fraction = Math.min(1, (now - flight.start) / 680);
      const blend = fraction * fraction * (3 - 2 * fraction);
      controls.target.lerpVectors(flight.oldTarget, flight.target, blend);
      rotation.slerpQuaternions(unrotated, flight.spin, blend);
      const distance = flight.fromDistance + (flight.toDistance - flight.fromDistance) * blend;
      camera.position.copy(flight.direction).applyQuaternion(rotation).multiplyScalar(distance).add(controls.target);
      controls.update();
      if (fraction === 1) {
        const id = flight.id;
        flight = undefined;
        zoomLocked = false;
        controls.enabled = true;
        zoomBaseline = camera.position.distanceTo(controls.target);
        callbacks.onFocus(id);
      }
    } else {
      controls.update();
    }
    renderer.render(scene, camera);
    project();
    placeLabels();
    if (flight) invalidate();
  }

  function closest(x: number, y: number, limit: number, forZoom: boolean) {
    let nearest: RenderPoint | undefined;
    let distance = limit ** 2;
    for (const point of points) {
      if (!point.onscreen || forZoom && !(point.zoomable ?? point.role === 'child')) continue;
      const delta = (point.x - x) ** 2 + (point.y - y) ** 2;
      if (delta < distance) { distance = delta; nearest = point; }
    }
    return nearest;
  }

  function cellAt(x: number, y: number) {
    if (!tiles) return undefined;
    camera.updateMatrixWorld();
    ray.setFromCamera(pointer.set(x / width * 2 - 1, 1 - y / height * 2), camera);
    const hit = ray.intersectObject(tiles, false)[0]?.instanceId;
    return hit === undefined ? undefined : tilePoints[hit];
  }

  function colourCells() {
    if (!tiles) return;
    for (const [index, point] of tilePoints.entries()) {
      const count = imaCounts?.get(point.node.id);
      const tone = count?.member ? '#31c4df' : count ? '#2b91a9'
        : imaCounts ? '#253549'
          : point.node.id === selected ? '#746143'
            : point.node.kind === 'unplaced' ? '#37475a' : point.node.childCount ? '#34566c' : '#3c5267';
      tiles.setColorAt(index, new Color(tone));
    }
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
  }

  function drawCells() {
    tilePoints = points.filter(point => point.cell);
    tiles = undefined;
    if (tilePoints.length === 0) return;
    const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({
      roughness: 0.55, metalness: 0.15,
    }), tilePoints.length);
    const model = new Object3D();
    const outlines: [Vec3, Vec3][] = [];
    for (const [index, point] of tilePoints.entries()) {
      const { width, depth, height } = point.cell!;
      const [x, , z] = point.position;
      model.position.set(x, height / 2, z);
      model.scale.set(width, height, depth);
      model.updateMatrix();
      mesh.setMatrixAt(index, model.matrix);
      const top = height + 0.006;
      const corners: Vec3[] = [[x - width / 2, top, z - depth / 2], [x + width / 2, top, z - depth / 2],
        [x + width / 2, top, z + depth / 2], [x - width / 2, top, z + depth / 2]];
      corners.forEach((corner, i) => outlines.push([corner, corners[(i + 1) % 4]!]));
    }
    tiles = mesh;
    colourCells();
    graph.add(mesh, lineMesh(outlines, '#739ab4', 0.44));
  }

  function cameraChanged() {
    invalidate();
    const distance = camera.position.distanceTo(controls.target);
    const before = previousDistance;
    previousDistance = distance;
    if (!hasLayout || flight || programmatic || zoomLocked || Math.abs(distance - before) < 0.002) return;
    project();
    const [x, y] = aim || [width / 2, height / 2];
    const point = closest(x, y, Math.min(width, height) * 0.57, true);
    const target = aimedId || (point ? sceneKey(point) : null);
    const intent = zoomIntent(distance / zoomBaseline, target, hasParent);
    if (intent) {
      if (intent === 'open' && target === selected) {
        if (zoomIntent(before / zoomBaseline, target, false) !== 'open') callbacks.onInspect();
        return;
      }
      zoomLocked = true;
      if (intent === 'up') callbacks.onUp();
      else if (target) callbacks.onPick(target);
    }
  }

  function cursorAt(event: { clientX: number; clientY: number }): [number, number] {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }

  function trackWheel(event: WheelEvent) {
    aim = cursorAt(event);
    project();
    const cell = cellAt(...aim);
    const point = cell?.role === 'child' ? cell : closest(...aim, Math.min(width, height) * 0.24, true);
    aimedId = point ? sceneKey(point) : null;
  }
  const zoomBy = (scale: number) => {
    if (flight) return;
    camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
    controls.update();
    invalidate();
  };
  const labelWheel = (event: WheelEvent) => {
    const label = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.ma-node') : null;
    if (!label) return;
    event.preventDefault();
    trackWheel(event);
    if (label.dataset.scope === 'false' && label.dataset.nodeKey) aimedId = label.dataset.nodeKey;
    const units = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    zoomBy(Math.exp(Math.max(-1000, Math.min(1000, units)) * 0.00185));
  };
  const start = (event: PointerEvent) => {
    aim = null;
    aimedId = null;
    if (!event.isPrimary || event.button !== 0) { pointerStart = null; return; }
    pointerStart = [event.clientX, event.clientY, event.pointerId];
  };
  const cancelPointer = () => { pointerStart = null; };
  const pick = (event: PointerEvent) => {
    if (!pointerStart) return;
    const [x, y, id] = pointerStart;
    pointerStart = null;
    if (event.pointerId !== id || Math.hypot(event.clientX - x, event.clientY - y) > 5 || flight) return;
    const [localX, localY] = cursorAt(event);
    const hit = cellAt(localX, localY) || closest(localX, localY, event.pointerType === 'touch' ? 24 : 16, false);
    if (hit) callbacks.onPick(sceneKey(hit));
  };
  const lost = (event: Event) => { event.preventDefault(); callbacks.onFailure(); };
  controls.addEventListener('change', cameraChanged);
  canvas.addEventListener('wheel', trackWheel, { capture: true, passive: true });
  stage.addEventListener('wheel', labelWheel, { passive: false });
  canvas.addEventListener('pointerdown', start);
  canvas.addEventListener('pointerup', pick);
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('webglcontextlost', lost);

  function resize() {
    const size = surface.getBoundingClientRect();
    width = Math.max(size.width, 1);
    height = Math.max(size.height, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const tangent = Math.tan(camera.fov * Math.PI / 360);
    const next = mapExtent
      ? Math.max(8.8, mapExtent.width / (2 * tangent * camera.aspect * 0.83),
        mapExtent.depth * mapViewVector.y / (2 * tangent * 0.73)) + mapExtent.depth * mapViewVector.z / 2
      : treeExtent ? Math.max(9.2, treeExtent.width / (2 * tangent * camera.aspect * 0.78),
        treeExtent.height / (2 * tangent * 0.84))
      : homeUnit * Math.max(1, Math.min(1.85, 0.9 / camera.aspect));
    const scale = next / homeDistance;
    homeDistance = next;
    zoomBaseline *= scale;
    controls.minDistance = homeDistance * 0.46;
    controls.maxDistance = homeDistance * 1.95;
    programmatic = true;
    camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
    if (flight) {
      flight.fromDistance *= scale;
      flight.toDistance *= scale;
    }
    controls.update();
    programmatic = false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 650 ? 1.4 : 1.65));
    renderer.setSize(width, height, false);
    invalidate();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(surface);
  const intersectionObserver = new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    if (visible) invalidate();
  });
  intersectionObserver.observe(surface);
  resize();

  function focus(animate: boolean, overview = false) {
    const point = selected && !overview ? points.find(candidate => sceneKey(candidate) === selected) : undefined;
    const focusOnCell = point && !(mode === 'map' && point.role === 'scope');
    const target = focusOnCell ? point.world.clone() : homeTarget.clone();
    if (treeExtent && point?.role === 'scope') target.x += 1.1;
    const direction = mode === 'globe' && point ? target.clone().normalize() : mode === 'map' ? mapViewVector : viewVector;
    const distance = homeDistance * (focusOnCell ? point.role === 'scope' ? 0.88 : 0.78 : 1);
    const to = direction.clone().multiplyScalar(distance).add(target);
    if (animate && !reducedMotion.matches && !to.equals(camera.position)) {
      const offset = camera.position.clone().sub(controls.target);
      const fromDistance = offset.length();
      const fromDirection = offset.normalize();
      flight = {
        start: performance.now(), direction: fromDirection, spin: new Quaternion().setFromUnitVectors(fromDirection, direction),
        fromDistance, toDistance: distance, oldTarget: controls.target.clone(), target, id: point?.node.id || null,
      };
      controls.enabled = false;
    } else {
      flight = undefined;
      programmatic = true;
      camera.position.copy(to);
      controls.target.copy(target);
      controls.update();
      programmatic = false;
      controls.enabled = true;
      zoomBaseline = camera.position.distanceTo(target);
      zoomLocked = false;
      callbacks.onFocus(point?.node.id || null);
    }
    invalidate();
  }

  return {
    setLayout(layout: AtlasLayout, nextMode: AtlasMode, id: string | null, parent: boolean, labels: Map<string, HTMLButtonElement>, flightChange: boolean) {
      const first = !hasLayout;
      hasLayout = true;
      hasParent = parent;
      zoomLocked = false;
      aim = null;
      aimedId = null;
      selected = id;
      const switchMode = mode !== nextMode;
      const resized = mapExtent?.width !== layout.mapExtent?.width || mapExtent?.depth !== layout.mapExtent?.depth
        || treeExtent?.width !== layout.treeExtent?.width || treeExtent?.height !== layout.treeExtent?.height;
      mapExtent = layout.mapExtent;
      treeExtent = layout.treeExtent;
      if (switchMode) {
        dispose(guide);
        if (nextMode === 'globe') guide.add(globeGuide());
        if (nextMode === 'universe') guide.add(universeGuide());
        mode = nextMode;
        controls.maxPolarAngle = mode === 'map' ? Math.PI * 0.46 : Math.PI;
      }
      stars.visible = nextMode === 'universe' || nextMode === 'tree' && !treeExtent;
      if (switchMode || resized) resize();
      homeTarget.set(...(layout.home || [0, 0, 0]));
      dispose(graph);
      if (layout.lines.length) graph.add(lineMesh(layout.lines, nextMode === 'tree' ? '#80c0d6' : '#819cc1', treeExtent ? 0.72 : 0.52));
      points = layout.points.map(point => ({
        ...point, world: new Vector3(...point.position), x: 0, y: 0, onscreen: false,
        label: labels.get(sceneKey(point)) || null,
      }));
      drawCells();
      if (points.length) {
        const markers = new InstancedMesh(new OctahedronGeometry(1, 0), new MeshStandardMaterial({ roughness: 0.46, metalness: 0.13 }), points.length);
        const model = new Object3D();
        points.forEach((point, index) => {
          const active = sceneKey(point) === id;
          const scale = active ? 0.19 : point.node.kind === 'mineral' || point.node.kind === 'variety' ? 0.087 : 0.117;
          model.position.copy(point.world);
          model.scale.setScalar(scale);
          model.rotation.set(0.35 + index * 0.22, 0.48, Math.PI / 8);
          model.updateMatrix();
          markers.setMatrixAt(index, model.matrix);
          markers.setColorAt(index, new Color(active ? '#ffda8d' : ink[point.node.kind]));
        });
        graph.add(markers);
      }
      if (first || flightChange) focus(!first);
      else invalidate();
    },
    setImaCoverage(counts: ReadonlyMap<string, AtlasImaCount> | undefined) {
      imaCounts = counts;
      colourCells();
      invalidate();
    },
    setRelations(relations: AtlasRelation[]) {
      dispose(systems);
      const from = points.find(point => sceneKey(point) === selected)?.world;
      if (!from || !relations.length) { invalidate(); return; }
      const normal = mode === 'globe' ? from.clone().normalize() : mode === 'map' ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1);
      const along = new Vector3(0, 1, 0).cross(normal).normalize();
      if (along.lengthSq() < 0.001) along.set(1, 0, 0);
      const across = normal.clone().cross(along).normalize();
      for (const [index, relation] of relations.slice(0, 8).entries()) {
        const angle = Math.PI / 5 + index / Math.min(relations.length, 8) * Math.PI * 2;
        const to = from.clone().addScaledVector(along, Math.cos(angle) * 2.1)
          .addScaledVector(across, Math.sin(angle) * 2.1).addScaledVector(normal, 0.5);
        systems.add(lineMesh([[from.toArray(), to.toArray()]], tint[relation.category], 0.85));
        const geometry = new BufferGeometry().setFromPoints([to]);
        systems.add(new Points(geometry, new PointsMaterial({ color: tint[relation.category], size: 5, sizeAttenuation: false })));
      }
      invalidate();
    },
    reset() {
      focus(true, true);
    },
    unlockZoom() { zoomLocked = false; },
    zoom(direction: 'in' | 'out') {
      aim = null;
      aimedId = null;
      zoomBy(direction === 'in' ? 0.81 : 1.23);
    },
    rotate(horizontal: number, vertical: number) {
      if (flight) return;
      const spherical = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      spherical.theta += horizontal;
      spherical.phi += vertical;
      camera.position.setFromSpherical(spherical.makeSafe()).add(controls.target);
      controls.update();
      invalidate();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      controls.dispose();
      canvas.removeEventListener('wheel', trackWheel, true);
      stage.removeEventListener('wheel', labelWheel);
      canvas.removeEventListener('pointerdown', start);
      canvas.removeEventListener('pointerup', pick);
      canvas.removeEventListener('pointercancel', cancelPointer);
      canvas.removeEventListener('webglcontextlost', lost);
      dispose(guide);
      dispose(graph);
      dispose(systems);
      stars.geometry.dispose();
      stars.material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export type SceneController = ReturnType<typeof createScene>;
