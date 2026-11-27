// Southline metro: a station's gate line, built from its plan (stationPlans.js) with the asset kit's turnstile models
// (public/assets/models/metro: turnstile_perey / turnstile_modern (+ _end), gate_accessible_modern, rail_modern; see
// docs/v2/briefs/metro_assets_nov20.md). The line runs across the concourse at x = TURN_X, possibly angled (yaw) and
// split around a column; along it (line-local v) stand the turnstile banks, the accessible gate, the attendant booth and
// a column, with steel rails filling every gap to the side walls. Unpaid side = line-local +x.
// Each lane: the cabinet's `rotor` turns 120 degrees per passage, its `status_light` goes green / red, the arm stop is a
// collider bar (off while the lane turns). Returns { lanes, toLine, toStation } for fare.js (detection, scans, vaults).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CONC, TURN_X, CORR_Y, SHAFT_TOP, stationMats } from './station.js';
import { fromGltf, metroMaterial, hdSet } from './mat.js';

const STEELS = new Map();
function steelFor(m) {
  const key = m.color + '|' + m.roughness;
  if (!STEELS.has(key)) {
    const st = metroMaterial({
      ...hdSet('steel'),
      color: new THREE.Color(m.color).multiplyScalar(1.15),
      metalness: 0.92,
      roughness: Math.max(0.55, (m.roughness ?? 0.35) + 0.4),
      envMapIntensity: 1.3,
    });
    st.userData.shared = true;
    STEELS.set(key, st);
  }
  return STEELS.get(key);
}

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const KIT = new Map();
function kitModel(file) {
  if (!file) return Promise.resolve(null);
  if (!KIT.has(file)) {
    KIT.set(
      file,
      new GLTFLoader()
        .loadAsync(BASE + 'assets/models/metro/' + file)
        .then((g) => {
          // lit by the station rig like everything underground
          g.scene.traverse((o) => {
            if (!o.isMesh) return;
            o.material = fromGltf(o.material);
            o.renderOrder = 12;
          });
          return g.scene;
        })
        .catch((e) => {
          console.warn('[metro] kit model', file, e);
          return null;
        }),
    );
  }
  return KIT.get(file);
}
// the kit's metadata on the root node (cabinet size, arm reach)
function meta(scene) {
  try {
    return JSON.parse(scene.children[0].userData.southline || '{}');
  } catch (e) {
    return {};
  }
}

const GREEN = 0x18ff5a,
  RED = 0xff2a1a,
  IDLE = 0x8a9aa6;
const V_MIN = CONC.z0 - 9 + 0.05,
  V_MAX = CONC.z1 - 9 - 0.05;

export async function buildGateLine(game, group, body, handles, plan) {
  const { RAPIER, world } = game;
  const style = plan.styleData?.turnstile || {};
  const yaw = plan.line.yaw || 0;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  // line-local (u along the walk, v along the line) <-> station frame
  const toStation = (u, v) => ({
    x: TURN_X + u * c + v * s,
    z: 9 - u * s + v * c,
  });
  const toLine = (x, z) => {
    const dx = x - TURN_X,
      dz = z - 9;
    return { u: dx * c - dz * s, v: dx * s + dz * c };
  };
  // the walls cut the line at these v (an angled line is a little longer)
  const vMin = V_MIN / Math.cos(yaw),
    vMax = V_MAX / Math.cos(yaw);
  const line = new THREE.Group();
  line.position.set(TURN_X, CORR_Y, 9);
  line.rotation.y = yaw;
  group.add(line);
  const q = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    yaw,
  );
  const addBox = (u, v, hu, hy, hv, y = CORR_Y + hy) => {
    const p = toStation(u, v);
    const col = world.createCollider(
      RAPIER.ColliderDesc.cuboid(hu, hy, hv)
        .setTranslation(p.x, y, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
      body,
    );
    handles.add(col.handle);
    return col;
  };
  const [main, end, gateM, railM] = await Promise.all([
    kitModel(style.model || 'turnstile_modern.glb'),
    kitModel(style.end),
    kitModel(style.gate),
    kitModel(style.rail),
  ]);
  const lanes = [];
  const used = []; // occupied [v0, v1] stretches (the rails fill the rest)
  // modern cabinets: brushed stainless (the station's 2K brushed-steel PBR set) instead of the kit's flat texture, which
  // read as stretched brick up close; the style's metal colour tints it. Perey keeps its own painted green.
  const steel = style.metal?.color ? steelFor(style.metal) : null;
  const tintMetal = (o) => {
    if (!steel) return;
    const cab = o.getObjectByName('cabinet');
    cab?.traverse((n) => {
      if (n.isMesh) n.material = steel;
    });
  };

  for (const it of plan.line.items) {
    if (it.t === 'bank' && main) {
      const info = meta(main);
      const cab = info.cabinet || [0.7, 1.0, 0.24];
      const perey = info.model === 'perey';
      const pitch = style.lanePitch || (perey ? 0.7 : 0.84);
      // modern: n lane cabinets + an end cabinet; perey: n cabinets, the last lane closed by its own side frame
      const nCab = perey ? it.lanes : it.lanes + 1;
      for (let k = 0; k < nCab; k++) {
        const v = it.v + k * pitch;
        const isEnd = !perey && k === nCab - 1;
        const src = isEnd ? end || main : main;
        const o = src.clone(true);
        o.position.set(0, 0, v);
        line.add(o);
        if (src === main || meta(src).kind === 'turnstile_modern_end')
          tintMetal(o);
        // perey hoops stand where the next cabinet is: hide them except on the bank's last cabinet
        for (const n of style.hideNodes || []) {
          const node = o.getObjectByName(n);
          if (node && (k < nCab - 1 || !perey)) node.visible = false;
        }
        // mixed: the end cabinet is an old green one kept from before the refit, rotor and hoop gone
        if (isEnd && src !== main) {
          for (const n of ['rotor', 'side_frame']) {
            const node = o.getObjectByName(n);
            if (node) node.visible = false;
          }
        }
        const cabCol = addBox(0, v, cab[0] / 2, cab[1] / 2, cab[2] / 2);
        // the lane before this one is bounded by this cabinet on its far side
        if (lanes.length && lanes[lanes.length - 1].bank === it)
          lanes[lanes.length - 1].cabB = cabCol;
        if (isEnd) continue;
        // the lane on this cabinet's +v side
        const rotor = o.getObjectByName('rotor');
        const light = o.getObjectByName('status_light');
        if (light?.isMesh) {
          light.material = light.material.clone();
          light.material.emissive?.set(IDLE);
        }
        const clear = pitch - cab[2];
        const laneV = v + pitch / 2;
        const arm = addBox(
          0,
          laneV,
          0.05,
          0.3,
          clear / 2 - 0.01,
          CORR_Y + (info.hubHeight || 0.8),
        );
        // perey's last lane is closed by its own hoop: a thin stop there
        const hoop =
          perey && k === nCab - 1
            ? addBox(0, v + 0.53, cab[0] / 2 - 0.05, 0.5, 0.025)
            : null;
        lanes.push({
          bank: it,
          cabA: cabCol,
          cabB: hoop,
          u: 0,
          v: laneV,
          ...toStation(0, laneV),
          half: clear / 2,
          rotor,
          rotorQ: rotor ? rotor.quaternion.clone() : null,
          light,
          col: arm,
          ang: 0,
          target: 0,
          open: 0,
          flash: 0,
          redT: 0,
          scanT: 0,
          who: null,
          dir: 0,
        });
      }
      used.push([
        it.v - cab[2] / 2,
        it.v + (nCab - 1) * pitch + (perey ? 0.55 : cab[2] / 2),
      ]);
    } else if (it.t === 'gate' && gateM) {
      const o = gateM.clone(true);
      o.position.set(0, 0, it.v);
      line.add(o);
      // the leaf stays shut (staff / step-free access); its post and leaf block like a rail
      addBox(0, it.v + 0.5, 0.05, 1.2, 0.5);
      used.push([it.v - 0.05, it.v + 1.0]);
    } else if (it.t === 'booth') {
      used.push([it.v0, it.v1]);
      const len = it.v1 - it.v0;
      addBox(0, (it.v0 + it.v1) / 2, 0.95, 1.25, len / 2);
      boothAt(group, toStation(0, (it.v0 + it.v1) / 2), yaw, len);
    } else if (it.t === 'column') {
      used.push([it.v - 0.36, it.v + 0.36]);
      const M = stationMats(plan.styleData);
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, SHAFT_TOP - CORR_Y, 0.7),
        M.wall,
      );
      col.position.set(0, (SHAFT_TOP - CORR_Y) / 2, it.v);
      col.renderOrder = 12;
      const foot = new THREE.Mesh(
        new THREE.BoxGeometry(0.74, 1.0, 0.74),
        M.dado,
      );
      foot.position.set(0, 0.5, it.v);
      line.add(col, foot);
      addBox(0, it.v, 0.37, 1.4, 0.37);
    }
  }
  // rails along every free stretch of the line (tall stops: only an arm can be vaulted)
  used.sort((a, b) => a[0] - b[0]);
  let at = vMin;
  const gaps = [];
  for (const [a, b] of used) {
    if (a > at + 0.05) gaps.push([at, a]);
    at = Math.max(at, b);
  }
  if (vMax > at + 0.05) gaps.push([at, vMax]);
  for (const [a, b] of gaps) {
    addBox(0, (a + b) / 2, 0.06, 1.2, (b - a) / 2);
    if (!railM) continue;
    const n = Math.max(1, Math.round((b - a) / 1.15));
    const len = (b - a) / n;
    for (let k = 0; k < n; k++) {
      const r = railM.clone(true);
      r.rotation.y = Math.PI / 2;
      r.scale.set(len / 1.15, 1, 1);
      r.position.set(0, 0, a + (k + 0.5) * len);
      line.add(r);
    }
  }

  // ---- lane state (called every physics step by fare.js)
  const qa = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0);
  function setLight(L, col) {
    L.light?.material?.emissive?.set(col);
  }
  function step(L, h) {
    const da = L.target - L.ang;
    L.ang += Math.sign(da) * Math.min(Math.abs(da), h * 4.2);
    if (L.rotor && L.rotorQ)
      L.rotor.quaternion.copy(L.rotorQ).multiply(qa.setFromAxisAngle(Y, L.ang));
    if (L.redT > 0) L.redT -= h;
    if (L.flash > 0) {
      L.flash -= h;
      if (L.flash <= 0) setLight(L, IDLE);
    }
  }
  return { lanes, toLine, toStation, setLight, step, GREEN, RED, IDLE };
}

// the attendant booth (library Booth 2) in the gate line
let boothSrc = null;
function boothAt(group, p, yaw, len) {
  const load =
    boothSrc ||
    (boothSrc = new GLTFLoader()
      .loadAsync(BASE + 'assets/metro/lib/booth2.glb')
      .then((g) => g.scene)
      .catch(() => null));
  load.then((src) => {
    if (!src) return;
    const o = src.clone(true);
    const holder = new THREE.Group();
    holder.add(o);
    const bb = new THREE.Box3().setFromObject(o);
    const sz = bb.getSize(new THREE.Vector3());
    const k = Math.min(1.9 / sz.x, 2.45 / sz.y, len / sz.z);
    o.scale.multiplyScalar(k);
    bb.setFromObject(o);
    const cc = bb.getCenter(new THREE.Vector3());
    o.position.set(-cc.x, -bb.min.y, -cc.z);
    o.traverse((m) => {
      if (m.isMesh) {
        m.material =
          m.material.userData?.metroConv ||
          (m.material.userData.metroConv = fromGltf(m.material));
        m.renderOrder = 12;
      }
    });
    holder.position.set(p.x, CORR_Y, p.z);
    holder.rotation.y = yaw;
    holder.name = 'metro-booth';
    group.add(holder);
  });
}
