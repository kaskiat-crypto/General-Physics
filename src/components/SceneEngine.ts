/**
 * Visor 3D universal basado en Three.js.
 * Construye la escena a partir de un `Runtime` (JSON ya validado) y la actualiza en función del tiempo t.
 * Incluye: OrbitControls, ejes X/Y/Z etiquetados con graduación, cuadrícula, cuerpos, trayectorias,
 * vectores con flecha y código de color, muelles, curvas, superficies y tubos de revolución.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { computeExtent, resolveVectorScales, KIND_NAME, type Runtime } from "../lib/scene";
import type { BodySpec, StaticSpec, Vec3 } from "../lib/types";
import { niceStep } from "../lib/physics";
import { fmt } from "../lib/format";
import type { Vars } from "../lib/expr";

export interface LegendItem {
  label: string;
  color: string;
  kind: string;
  scaleText: string;
}
export interface LoadInfo {
  legend: LegendItem[];
  gridStep: number;
  unit: string;
  extent: number;
}

type Updater = (t: number) => void;

const KIND_UNIT: Record<string, string> = {
  vel: "m/s",
  acc: "m/s²",
  acc_t: "m/s²",
  acc_n: "m/s²",
  force: "N",
  field: "N/C",
  bfield: "T",
  torque: "N·m",
  angmom: "kg·m²/s",
  momentum: "kg·m/s",
  omega: "rad/s",
};

const HEIGHT_STOPS = ["#1e3a8a", "#0891b2", "#facc15", "#ef4444"].map((c) => new THREE.Color(c));
function heightColor(f: number, out: THREE.Color) {
  const x = Math.min(Math.max(f, 0), 1) * (HEIGHT_STOPS.length - 1);
  const i = Math.min(Math.floor(x), HEIGHT_STOPS.length - 2);
  out.copy(HEIGHT_STOPS[i]).lerp(HEIGHT_STOPS[i + 1], x - i);
}

const UP = new THREE.Vector3(0, 1, 0);

class Arrow {
  group = new THREE.Group();
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  thick: number;
  constructor(color: string, thick: number) {
    this.thick = thick;
    const mat = new THREE.MeshBasicMaterial({ color });
    const sg = new THREE.CylinderGeometry(1, 1, 1, 12);
    sg.translate(0, 0.5, 0);
    const hg = new THREE.ConeGeometry(1, 1, 18);
    hg.translate(0, 0.5, 0);
    this.shaft = new THREE.Mesh(sg, mat);
    this.head = new THREE.Mesh(hg, mat);
    this.group.add(this.shaft, this.head);
  }
  set(origin: Vec3, dir: THREE.Vector3, len: number) {
    this.group.position.set(origin[0], origin[1], origin[2]);
    this.group.quaternion.setFromUnitVectors(UP, dir);
    const headLen = Math.min(len * 0.38, this.thick * 7);
    const shaftLen = Math.max(len - headLen, 1e-9);
    this.shaft.scale.set(this.thick, shaftLen, this.thick);
    this.head.position.set(0, shaftLen, 0);
    this.head.scale.set(this.thick * 2.6, headLen, this.thick * 2.6);
  }
}

export class SceneEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private root = new THREE.Group();
  private raf = 0;
  private ro: ResizeObserver;
  private dyn: Updater[] = [];
  private extent = 5;
  private texCache = new Map<string, THREE.CanvasTexture>();
  private initialCam = { pos: new THREE.Vector3(8, 6, 10), target: new THREE.Vector3() };
  private dir1 = new THREE.DirectionalLight(0xffffff, 1.6);

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene.background = new THREE.Color("#0b1220");
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.touchAction = "none";
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.1));
    this.scene.add(this.dir1);
    this.scene.add(this.root);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  private resize() {
    const w = Math.max(this.container.clientWidth, 10);
    const h = Math.max(this.container.clientHeight, 10);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  resetCamera() {
    this.camera.position.copy(this.initialCam.pos);
    this.controls.target.copy(this.initialCam.target);
    this.controls.update();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.clear();
    this.texCache.forEach((t) => t.dispose());
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Vacía la escena (estado en blanco). */
  empty() {
    this.clear();
  }

  private clear() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose();
    });
    this.scene.remove(this.root);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.dyn = [];
  }

  /** Sprite de texto (siempre visible, mira a la cámara). */
  private label(text: string, color = "#e2e8f0", bg: string | null = "rgba(15,23,42,0.78)", height = this.extent * 0.05): THREE.Sprite {
    const key = `${text}|${color}|${bg}`;
    let tex = this.texCache.get(key);
    if (!tex) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 128;
      const g = c.getContext("2d")!;
      let fs = 64;
      g.font = `600 ${fs}px Inter, system-ui, sans-serif`;
      const w = g.measureText(text).width;
      if (w > 440) {
        fs = Math.floor((fs * 440) / w);
        g.font = `600 ${fs}px Inter, system-ui, sans-serif`;
      }
      const tw = g.measureText(text).width + 36;
      if (bg) {
        g.fillStyle = bg;
        const x = 256 - tw / 2,
          y = 24,
          h = 80,
          r = 18;
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + tw, y, x + tw, y + h, r);
        g.arcTo(x + tw, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + tw, y, r);
        g.closePath();
        g.fill();
      }
      g.fillStyle = color;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, 256, 66);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.texCache.set(key, tex);
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(height * 4, height, 1);
    sp.renderOrder = 20;
    return sp;
  }

  load(rt: Runtime, resetCam: boolean): LoadInfo {
    this.clear();
    const spec = rt.spec;
    const E = computeExtent(rt);
    this.extent = E;
    const step = niceStep(E * 1.15, 6);
    const half = Math.max(Math.ceil((E * 1.15) / step), 2) * step;
    this.camera.near = E * 0.01;
    this.camera.far = E * 300;
    this.camera.updateProjectionMatrix();
    this.controls.maxDistance = E * 60;
    this.controls.minDistance = E * 0.05;
    this.dir1.position.set(E * 0.6, E * 1.2, E * 0.9);

    this.buildAxes(half, step, spec.axisLabels);
    spec.staticObjects.forEach((o) => this.buildStatic(o, rt));
    spec.bodies.forEach((b) => this.buildBody(b, rt));
    const legend = this.buildVectors(rt);

    const cam = spec.camera;
    this.initialCam = cam
      ? { pos: new THREE.Vector3(...cam.pos), target: new THREE.Vector3(...cam.target) }
      : { pos: new THREE.Vector3(half * 1.25, half * 0.95, half * 1.6), target: new THREE.Vector3(0, E * 0.15, 0) };
    if (resetCam) this.resetCamera();
    this.setTime(0);
    return { legend, gridStep: step, unit: spec.lengthUnit, extent: E };
  }

  setTime(t: number) {
    for (const u of this.dyn) u(t);
  }

  /* --------------------------- ejes y cuadrícula --------------------------- */
  private buildAxes(half: number, step: number, names: [string, string, string]) {
    const E = this.extent;
    const grid = new THREE.GridHelper(2 * half, (2 * half) / step, 0x64748b, 0x273449);
    this.root.add(grid);
    const defs: { dir: Vec3; color: string }[] = [
      { dir: [1, 0, 0], color: "#f87171" },
      { dir: [0, 1, 0], color: "#4ade80" },
      { dir: [0, 0, 1], color: "#60a5fa" },
    ];
    defs.forEach((d, i) => {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-d.dir[0] * half, -d.dir[1] * half * 0, -d.dir[2] * half),
        new THREE.Vector3(d.dir[0] * half, d.dir[1] * half, d.dir[2] * half),
      ]);
      this.root.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: d.color })));
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(E * 0.014, E * 0.05, 16),
        new THREE.MeshBasicMaterial({ color: d.color }),
      );
      cone.position.set(d.dir[0] * half, d.dir[1] * half, d.dir[2] * half);
      cone.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...d.dir));
      this.root.add(cone);
      const lab = this.label(names[i], d.color, "rgba(15,23,42,0.85)", E * 0.06);
      lab.position.set(d.dir[0] * (half + E * 0.1), d.dir[1] * (half + E * 0.1), d.dir[2] * (half + E * 0.1));
      this.root.add(lab);
      // graduación
      const n = Math.round(half / step);
      for (let k = 1; k <= n; k++) {
        for (const sgn of i === 1 ? [1] : [1, -1]) {
          const v = k * step * sgn;
          const tl = this.label(fmt(v, 3), "#94a3b8", null, E * 0.03);
          const off = E * 0.035;
          tl.position.set(
            d.dir[0] * v + (i === 1 ? off : 0),
            d.dir[1] * v - (i === 1 ? 0 : off),
            d.dir[2] * v + (i === 1 ? off : 0),
          );
          this.root.add(tl);
        }
      }
    });
  }

  /* ----------------------------- cuerpos ----------------------------- */
  private buildBody(b: BodySpec, rt: Runtime) {
    const E = this.extent;
    const r = b.radius > 0 ? b.radius : E * 0.025;
    const sz: Vec3 = b.size[0] > 0 || b.size[1] > 0 || b.size[2] > 0 ? b.size : [2 * r, 2 * r, 2 * r];
    let geo: THREE.BufferGeometry;
    let edges = false;
    switch (b.shape) {
      case "box":
        geo = new THREE.BoxGeometry(sz[0], sz[1], sz[2]);
        edges = true;
        break;
      case "cylinder": {
        geo = new THREE.CylinderGeometry(r, r, b.size[1] > 0 ? b.size[1] : r * 0.9, 40);
        geo.rotateX(Math.PI / 2);
        break;
      }
      case "ring":
        geo = new THREE.TorusGeometry(r, b.size[1] > 0 ? b.size[1] : r * 0.12, 16, 56);
        break;
      case "cone":
        geo = new THREE.ConeGeometry(r, 2 * r, 28);
        break;
      case "disk":
        geo = new THREE.CylinderGeometry(r, r, b.size[1] > 0 ? b.size[1] : r * 0.08, 56);
        break;
      default:
        geo = new THREE.SphereGeometry(r, 32, 22);
    }
    const mat = new THREE.MeshStandardMaterial({
      color: b.color,
      roughness: 0.45,
      metalness: 0.15,
      transparent: b.opacity < 1,
      opacity: b.opacity,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const group = new THREE.Group();
    group.add(mesh);
    if (edges) {
      group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: "#0f172a" })));
    } else {
      group.add(
        new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#0f172a", wireframe: true, transparent: true, opacity: 0.3 })),
      );
    }
    this.root.add(group);

    const kin = rt.kin[b.id];
    let lab: THREE.Sprite | null = null;
    if (b.showLabel && rt.spec.bodies.length <= 14) {
      lab = this.label(b.label, "#f1f5f9", "rgba(30,41,59,0.85)", E * 0.04);
      this.root.add(lab);
    }
    const lift = Math.max(sz[1] / 2, r) + E * 0.045;

    // trayectoria (muestras precalculadas)
    let trailUpdate: ((t: number, p: Vec3) => void) | null = null;
    if (b.trail && (b.posExpr || b.velExpr)) {
      const N = 320;
      const tMax = rt.spec.tMax;
      const full = new Float32Array((N + 1) * 3);
      for (let i = 0; i <= N; i++) {
        const p = kin.pos((tMax * i) / N);
        full.set(p, i * 3);
      }
      const ghostGeo = new THREE.BufferGeometry();
      ghostGeo.setAttribute("position", new THREE.BufferAttribute(full, 3));
      this.root.add(new THREE.Line(ghostGeo, new THREE.LineBasicMaterial({ color: b.color, transparent: true, opacity: 0.28 })));
      const live = new Float32Array((N + 2) * 3);
      const liveGeo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(live, 3);
      liveGeo.setAttribute("position", attr);
      const line = new THREE.Line(liveGeo, new THREE.LineBasicMaterial({ color: b.color }));
      line.frustumCulled = false;
      this.root.add(line);
      trailUpdate = (t, p) => {
        const k = Math.min(Math.floor((t / tMax) * N), N);
        live.set(full.subarray(0, (k + 1) * 3), 0);
        live.set(p, (k + 1) * 3);
        attr.needsUpdate = true;
        liveGeo.setDrawRange(0, k + 2);
      };
    }

    this.dyn.push((t) => {
      const p = kin.pos(t);
      group.position.set(p[0], p[1], p[2]);
      const q = kin.rot(t);
      group.rotation.set(q[0], q[1], q[2]);
      if (lab) lab.position.set(p[0], p[1] + lift, p[2]);
      if (trailUpdate) trailUpdate(t, p);
    });
  }

  /* ----------------------------- vectores ----------------------------- */
  private buildVectors(rt: Runtime): LegendItem[] {
    const spec = rt.spec;
    const E = this.extent;
    const scales = resolveVectorScales(rt, E);
    const thick = E * 0.0055;
    const legend: LegendItem[] = [];
    const seen = new Set<string>();
    const many = spec.vectors.length > 12;
    spec.vectors.forEach((v, i) => {
      const arrow = new Arrow(v.color, thick);
      this.root.add(arrow.group);
      let lab: THREE.Sprite | null = null;
      if (!many || i % 7 === 0) {
        lab = this.label(v.label, v.color, "rgba(15,23,42,0.8)", E * 0.04);
        this.root.add(lab);
      }
      const sc = scales[i];
      const key = `${v.label}|${v.color}`;
      if (!seen.has(key)) {
        seen.add(key);
        const u = KIND_UNIT[v.kind] ?? "";
        legend.push({
          label: v.label,
          color: v.color,
          kind: KIND_NAME[v.kind],
          scaleText: `1 ${spec.lengthUnit} de flecha = ${fmt(1 / sc, 3)} ${u}`.trim(),
        });
      }
      const d = new THREE.Vector3();
      this.dyn.push((t) => {
        const { origin, value } = rt.vecValue(v, t);
        const mag = Math.hypot(value[0], value[1], value[2]);
        const len = Math.min(mag * sc, E * 3);
        if (len < E * 1e-4) {
          arrow.group.visible = false;
          if (lab) lab.visible = false;
          return;
        }
        arrow.group.visible = true;
        d.set(value[0] / mag, value[1] / mag, value[2] / mag);
        arrow.set(origin, d, len);
        if (lab) {
          lab.visible = true;
          lab.position.set(origin[0] + d.x * (len + E * 0.035), origin[1] + d.y * (len + E * 0.035), origin[2] + d.z * (len + E * 0.035));
        }
      });
    });
    return legend;
  }

  /* ------------------------- objetos estáticos ------------------------- */
  private place<T extends THREE.Object3D>(o: T, s: StaticSpec): T {
    o.position.set(s.pos[0], s.pos[1], s.pos[2]);
    o.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
    this.root.add(o);
    return o;
  }

  private wire(geo: THREE.BufferGeometry, g: THREE.Group, opacity = 0.18) {
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#e2e8f0", wireframe: true, transparent: true, opacity })));
  }

  private buildStatic(s: StaticSpec, rt: Runtime) {
    const E = this.extent;
    const mat = () =>
      new THREE.MeshStandardMaterial({
        color: s.color,
        roughness: 0.6,
        metalness: 0.1,
        transparent: s.opacity < 1,
        opacity: s.opacity,
        side: THREE.DoubleSide,
      });
    const g = new THREE.Group();
    switch (s.type) {
      case "plane": {
        const w = s.size[0] || 1;
        const d = s.size[1] === 0 ? s.size[2] : s.size[2] === 1 ? s.size[1] : s.size[2];
        const geo = new THREE.PlaneGeometry(w, d || 1);
        geo.rotateX(-Math.PI / 2);
        g.add(new THREE.Mesh(geo, mat()));
        this.place(g, s);
        break;
      }
      case "box": {
        const geo = new THREE.BoxGeometry(s.size[0], s.size[1], s.size[2]);
        g.add(new THREE.Mesh(geo, mat()));
        g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: "#0f172a" })));
        this.place(g, s);
        break;
      }
      case "sphere": {
        const geo = new THREE.SphereGeometry(s.radius ?? s.size[0] / 2, 32, 22);
        g.add(new THREE.Mesh(geo, mat()));
        this.place(g, s);
        break;
      }
      case "cylinder": {
        const geo = new THREE.CylinderGeometry(s.size[0] / 2, s.size[0] / 2, s.size[1], 48, 1, s.opacity < 0.6);
        g.add(new THREE.Mesh(geo, mat()));
        this.wire(geo, g);
        this.place(g, s);
        break;
      }
      case "ring": {
        const R = s.size[0] / 2;
        const geo = new THREE.TorusGeometry(R, Math.max(R * 0.03, E * 0.004), 12, 80);
        geo.rotateX(Math.PI / 2);
        g.add(new THREE.Mesh(geo, mat()));
        this.place(g, s);
        break;
      }
      case "axis": {
        const geo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(s.size[0], s.size[1], s.size[2]),
        ]);
        g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: s.color })));
        this.place(g, s);
        break;
      }
      case "incline": {
        const [L, H, W] = s.size;
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(L, 0);
        shape.lineTo(L, H);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false });
        geo.translate(0, 0, -W / 2);
        g.add(new THREE.Mesh(geo, mat()));
        g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: "#cbd5e1" })));
        this.place(g, s);
        break;
      }
      case "label": {
        const sp = this.label(s.text ?? "", s.color === "#64748b" ? "#e2e8f0" : s.color, "rgba(15,23,42,0.75)", E * 0.045);
        sp.position.set(...s.pos);
        this.root.add(sp);
        break;
      }
      case "polyline": {
        const pts = (s.points ?? []).map((p) => new THREE.Vector3(...p));
        if (pts.length < 2) break;
        this.root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: s.color })));
        break;
      }
      case "link":
        this.buildLink(s, rt);
        break;
      case "curve":
        this.buildCurve(s, rt);
        break;
      case "surface":
        this.buildSurface(s, rt);
        break;
      case "lathe": {
        const pts = (s.profile ?? []).map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-4), x));
        if (pts.length < 2) break;
        const geo = new THREE.LatheGeometry(pts, 56);
        geo.rotateZ(-Math.PI / 2);
        g.add(new THREE.Mesh(geo, mat()));
        this.wire(geo, g, 0.1);
        this.place(g, s);
        break;
      }
    }
  }

  private buildLink(s: StaticSpec, rt: Runtime) {
    const E = this.extent;
    const A = (t: number): Vec3 => (s.fromBody ? rt.kin[s.fromBody].pos(t) : (s.from ?? s.pos));
    const B = (t: number): Vec3 => (s.toBody ? rt.kin[s.toBody].pos(t) : (s.to ?? [s.pos[0] + s.size[0], s.pos[1] + s.size[1], s.pos[2] + s.size[2]]));
    const spring = s.style === "spring";
    const coils = s.coils ?? 10;
    const N = spring ? coils * 18 + 12 : 2;
    const arr = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(arr, 3);
    geo.setAttribute("position", attr);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: s.color }));
    line.frustumCulled = false;
    this.root.add(line);
    const rad = (s.radius ?? 0) > 0 ? (s.radius as number) : E * 0.035;
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      ax = new THREE.Vector3(),
      p1 = new THREE.Vector3(),
      p2 = new THREE.Vector3();
    this.dyn.push((t) => {
      a.set(...A(t));
      b.set(...B(t));
      if (!spring) {
        arr.set([a.x, a.y, a.z, b.x, b.y, b.z]);
      } else {
        ax.copy(b).sub(a);
        const len = ax.length() || 1e-9;
        ax.divideScalar(len);
        p1.crossVectors(ax, Math.abs(ax.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
        p2.crossVectors(ax, p1).normalize();
        for (let i = 0; i < N; i++) {
          const f = i / (N - 1);
          const end = 0.07;
          const w = f < end ? 0 : f > 1 - end ? 0 : 1;
          const ph = ((f - end) / (1 - 2 * end)) * coils * 2 * Math.PI;
          const c = Math.cos(ph) * rad * w,
            sn = Math.sin(ph) * rad * w;
          arr[i * 3] = a.x + ax.x * len * f + p1.x * c + p2.x * sn;
          arr[i * 3 + 1] = a.y + ax.y * len * f + p1.y * c + p2.y * sn;
          arr[i * 3 + 2] = a.z + ax.z * len * f + p1.z * c + p2.z * sn;
        }
      }
      attr.needsUpdate = true;
    });
  }

  private buildCurve(s: StaticSpec, rt: Runtime) {
    if (!s.curve || !s.uRange) return;
    const fx = rt.compile(s.curve.x),
      fy = rt.compile(s.curve.y),
      fz = rt.compile(s.curve.z);
    const N = 320;
    const arr = new Float32Array((N + 1) * 3);
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(arr, 3);
    geo.setAttribute("position", attr);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: s.color, transparent: s.opacity < 1, opacity: s.opacity }));
    line.frustumCulled = false;
    this.root.add(line);
    const dynamic = /\bt\b/.test(s.curve.x + s.curve.y + s.curve.z);
    const v: Vars = { t: 0, u: 0, x: 0, y: 0, z: 0 };
    const fill = (t: number) => {
      v.t = t;
      for (let i = 0; i <= N; i++) {
        v.u = s.uRange![0] + ((s.uRange![1] - s.uRange![0]) * i) / N;
        arr[i * 3] = fx(v);
        arr[i * 3 + 1] = fy(v);
        arr[i * 3 + 2] = fz(v);
      }
      attr.needsUpdate = true;
    };
    fill(0);
    if (dynamic) this.dyn.push(fill);
  }

  private buildSurface(s: StaticSpec, rt: Runtime) {
    if (!s.expr || !s.range) return;
    const f = rt.compile(s.expr);
    const n = Math.round(s.n ?? 60);
    const [x0, x1, z0, z1] = s.range;
    const nv = (n + 1) * (n + 1);
    const pos = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    const idx: number[] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const a = i * (n + 1) + j,
          b = a + 1,
          c = a + n + 1,
          d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const geo = new THREE.BufferGeometry();
    const pa = new THREE.BufferAttribute(pos, 3);
    const ca = new THREE.BufferAttribute(col, 3);
    geo.setAttribute("position", pa);
    geo.setAttribute("color", ca);
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: s.opacity < 1, opacity: Math.min(s.opacity, 0.92), roughness: 0.7 }),
    );
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.wire(geo, this.root as unknown as THREE.Group, 0.12);
    const v: Vars = { t: 0, x: 0, y: 0, z: 0, u: 0 };
    const tmp = new THREE.Color();
    const fill = (t: number) => {
      v.t = t;
      let mn = Infinity,
        mx = -Infinity;
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n; j++) {
          const x = x0 + ((x1 - x0) * i) / n,
            z = z0 + ((z1 - z0) * j) / n;
          v.x = x;
          v.z = z;
          v.y = z;
          const h = f(v);
          const k = (i * (n + 1) + j) * 3;
          pos[k] = x;
          pos[k + 1] = h;
          pos[k + 2] = z;
          mn = Math.min(mn, h);
          mx = Math.max(mx, h);
        }
      const span = mx - mn || 1;
      for (let k = 0; k < nv; k++) {
        heightColor((pos[k * 3 + 1] - mn) / span, tmp);
        col[k * 3] = tmp.r;
        col[k * 3 + 1] = tmp.g;
        col[k * 3 + 2] = tmp.b;
      }
      pa.needsUpdate = true;
      ca.needsUpdate = true;
      geo.computeVertexNormals();
    };
    fill(0);
    if (/\bt\b/.test(s.expr)) this.dyn.push(fill);
  }
}
