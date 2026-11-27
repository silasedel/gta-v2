// The look of the intro prison (polish pass): painted / brushed / stained materials drawn once per set, rounded
// furniture, window light you can see (a cold shaft with dust, the bars' light patch on the floor), soft contact shadows
// and the dark band where walls meet the floor. Used by prison.js (cell, corridor, dayroom) and prisonOffice.js.
import * as THREE from 'three';

// ---------------------------------------------------------------- tiny seeded random (stable art per build)
export function rand(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// ---------------------------------------------------------------- painted textures
// Old institutional paint on steel: the base color mottled, scuffs and scratches through to primer, chips showing bare
// metal, rust and grime creeping up from the bottom of each tile. size px = meters m.
export function paintedSteel(S, hex, o = {}) {
  const base = new THREE.Color(hex);
  const css = (c, a = 1) =>
    `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${a})`;
  const R = rand(o.seed ?? 7);
  const wear = o.wear ?? 0.6;
  return S.painted(
    512,
    (g, N) => {
      g.fillStyle = css(base);
      g.fillRect(0, 0, N, N);
      // roller / brush mottling
      for (let i = 0; i < 260; i++) {
        const k = (R() - 0.5) * 0.16;
        g.fillStyle = k > 0 ? `rgba(255,255,255,${k})` : `rgba(0,0,0,${-k})`;
        g.beginPath();
        g.ellipse(
          R() * N,
          R() * N,
          8 + R() * 50,
          6 + R() * 30,
          R() * 3,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
      // scratches through to the light primer
      g.lineCap = 'round';
      for (let i = 0; i < 70 * wear; i++) {
        const x = R() * N;
        const y = R() * N;
        const a = (R() - 0.5) * 1.2 + (R() < 0.5 ? 0 : Math.PI / 2);
        const L = 6 + R() * 40;
        g.strokeStyle = `rgba(214,210,198,${0.25 + R() * 0.35})`;
        g.lineWidth = 0.6 + R() * 1.2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
        g.stroke();
      }
      // chips: bare dark metal with a lighter rim
      for (let i = 0; i < 26 * wear; i++) {
        const x = R() * N;
        const y = R() * N;
        const r = 1.5 + R() * 5;
        g.fillStyle = 'rgba(210,206,196,0.6)';
        g.beginPath();
        g.arc(x, y, r + 1.2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(58,56,54,0.95)';
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      // grime and rust from the bottom of the tile (doors and frames are kicked and mopped)
      const gr = g.createLinearGradient(0, N, 0, N * 0.55);
      gr.addColorStop(0, `rgba(60,42,28,${0.45 * wear})`);
      gr.addColorStop(1, 'rgba(60,42,28,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, N, N);
      for (let i = 0; i < 24 * wear; i++) {
        const x = R() * N;
        const h = 10 + R() * 70;
        const rg = g.createLinearGradient(0, N - h, 0, N);
        rg.addColorStop(0, 'rgba(120,64,30,0)');
        rg.addColorStop(1, `rgba(120,64,30,${0.25 + R() * 0.3})`);
        g.fillStyle = rg;
        g.fillRect(x, N - h, 1 + R() * 3, h);
      }
    },
    {
      meters: o.meters ?? 1,
      metal: o.metal ?? 0.25,
      roughness: 1,
      ambient: o.ambient ?? 0x030303,
      rough: (g, N) => {
        const c = Math.round((o.r ?? 0.55) * 255);
        g.fillStyle = `rgb(${c},${c},${c})`;
        g.fillRect(0, 0, N, N);
        const R2 = rand((o.seed ?? 7) + 3);
        for (let i = 0; i < 200; i++) {
          const c = 120 + R2() * 110;
          g.fillStyle = `rgba(${c},${c},${c},0.25)`;
          g.fillRect(R2() * N, R2() * N, 2 + R2() * 30, 1 + R2() * 6);
        }
      },
    },
  );
}

// Brushed stainless (the cell's toilet-sink, door handles): fine streaks along one axis, a few water spots
export function brushedSteel(S, o = {}) {
  const R = rand(o.seed ?? 11);
  return S.painted(
    256,
    (g, N) => {
      g.fillStyle = 'rgb(168,172,176)';
      g.fillRect(0, 0, N, N);
      for (let i = 0; i < 900; i++) {
        const y = R() * N;
        const c = 130 + R() * 90;
        g.fillStyle = `rgba(${c},${c + 2},${c + 5},0.35)`;
        g.fillRect(R() * N - 40, y, 40 + R() * 160, 0.6 + R() * 0.8);
      }
      for (let i = 0; i < 40; i++) {
        g.strokeStyle = 'rgba(240,240,236,0.25)';
        g.lineWidth = 0.8;
        g.beginPath();
        g.arc(R() * N, R() * N, 2 + R() * 6, 0, Math.PI * 2);
        g.stroke();
      }
    },
    {
      meters: o.meters ?? 0.5,
      metal: 0.85,
      roughness: 1,
      ambient: 0x050505,
      rough: (g, N) => {
        g.fillStyle = 'rgb(84,84,84)';
        g.fillRect(0, 0, N, N);
        for (let i = 0; i < 500; i++) {
          const c = 60 + R() * 70;
          g.fillStyle = `rgba(${c},${c},${c},0.4)`;
          g.fillRect(R() * N - 40, R() * N, 60 + R() * 140, 1);
        }
      },
    },
  );
}

// A thin prison mattress: blue-grey vinyl, quilting seams, sweat and coffee stains, scuffed corners
export function stainedVinyl(S, o = {}) {
  const R = rand(o.seed ?? 21);
  return S.painted(
    512,
    (g, N) => {
      g.fillStyle = 'rgb(84,98,112)';
      g.fillRect(0, 0, N, N);
      for (let i = 0; i < 3000; i++) {
        const c = R() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
        g.fillStyle = c;
        g.fillRect(R() * N, R() * N, 2, 2);
      }
      g.strokeStyle = 'rgba(30,38,48,0.5)';
      g.lineWidth = 2;
      for (let y = 64; y < N; y += 128) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(N, y);
        g.stroke();
      }
      // a big faded body-shaped sweat stain down the middle, yellowed
      {
        const gr = g.createRadialGradient(
          N * 0.5,
          N * 0.45,
          N * 0.05,
          N * 0.5,
          N * 0.5,
          N * 0.48,
        );
        gr.addColorStop(0, 'rgba(132,112,60,0.26)');
        gr.addColorStop(0.7, 'rgba(120,100,56,0.18)');
        gr.addColorStop(1, 'rgba(120,100,56,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(N * 0.5, N * 0.5, N * 0.26, N * 0.46, 0.08, 0, Math.PI * 2);
        g.fill();
      }
      // irregular water and coffee stains: clusters of soft blobs with a faint darker rim, never a clean circle
      g.filter = 'blur(3px)';
      for (let i = 0; i < 10; i++) {
        const cx = R() * N;
        const cy = R() * N;
        const size = 16 + R() * 46;
        for (let k = 0; k < 5; k++) {
          const x = cx + (R() - 0.5) * size * 1.4;
          const y = cy + (R() - 0.5) * size * 1.4;
          const r = size * (0.35 + R() * 0.5);
          const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r);
          gr.addColorStop(0, 'rgba(118,96,52,0.16)');
          gr.addColorStop(0.8, 'rgba(100,80,44,0.14)');
          gr.addColorStop(0.93, 'rgba(78,60,34,0.2)');
          gr.addColorStop(1, 'rgba(78,60,34,0)');
          g.fillStyle = gr;
          g.beginPath();
          g.ellipse(x, y, r, r * (0.55 + R() * 0.5), R() * 3, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.filter = 'none';
    },
    {
      meters: o.meters ?? 1.2,
      roughness: 1,
      ambient: 0x010101,
      // worn vinyl: glossy where it is clean, dull in the stains and along the seams
      rough: (g, N) => {
        g.fillStyle = 'rgb(105,105,105)';
        g.fillRect(0, 0, N, N);
        const R2 = rand((o.seed ?? 21) + 5);
        for (let i = 0; i < 40; i++) {
          const c = 150 + R2() * 90;
          g.fillStyle = `rgba(${c},${c},${c},0.35)`;
          g.beginPath();
          g.ellipse(
            R2() * N,
            R2() * N,
            10 + R2() * 60,
            8 + R2() * 40,
            R2() * 3,
            0,
            Math.PI * 2,
          );
          g.fill();
        }
      },
    },
  );
}

// Grey wool blanket / cloth: fibers and pilling
export function wool(S, rgb = [78, 82, 86], o = {}) {
  const R = rand(o.seed ?? 31);
  return S.painted(
    256,
    (g, N) => {
      g.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      g.fillRect(0, 0, N, N);
      for (let i = 0; i < 5000; i++) {
        const k = (R() - 0.5) * 50;
        g.fillStyle = `rgba(${rgb[0] + k},${rgb[1] + k},${rgb[2] + k},0.5)`;
        g.fillRect(R() * N, R() * N, 1 + R() * 3, 1);
      }
      if (o.stripe) {
        g.fillStyle = o.stripe;
        g.fillRect(0, N * 0.08, N, N * 0.05);
      }
    },
    { meters: o.meters ?? 0.4, roughness: 1, ambient: 0x020202 },
  );
}

// Real grit on a procedural surface: a scanned concrete photo multiplied over the material's own albedo at its own
// scale (pores, pits, trowel marks and stains the painted pattern lacks). `scale` = scan repeats per material tile,
// `amount` = contrast of the grit (the scan's luminance spread is small). Returns the material.
export function gritty(S, mat, o = {}) {
  const scan = S.texture(
    'models/story/tex/' + (o.scan || 'concrete') + '_a.webp',
  );
  const mean = o.mean ?? 0.165; // the concrete scan's mean luminance (linear)
  const u = {
    uGrit: { value: scan },
    uGritK: { value: new THREE.Vector3(o.scale ?? 0.6, o.amount ?? 6, mean) },
  };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uGrit; uniform vec3 uGritK;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec3 grit = texture2D( uGrit, vMapUv * uGritK.x ).rgb;
  float g = dot( grit, vec3( 0.299, 0.587, 0.114 ) );
  diffuseColor.rgb *= clamp( 1.0 + ( g - uGritK.z ) * uGritK.y, 0.45, 1.35 );
}`,
      );
  };
  mat.customProgramCacheKey = () => 'setGrit';
  return mat;
}

// ---------------------------------------------------------------- light you can see
// A cold daylight shaft through a window opening: a soft prism of light from the window rectangle to its patch on the
// floor, a floor patch with the bars' shadows, and slow dust motes in the beam.
//   win: { x0, x1, y0, y1, z } (the window in the set frame, opening faces -z), dir: [dx, dy, dz] into the room (dy < 0)
export function windowShaft(S, game, win, dir, o = {}) {
  const color = o.color ?? 0xa9c2ea;
  const bars = o.bars ?? 5;
  const t = (y) => y / -dir[1];
  const onFloor = (x, y) => [x + dir[0] * t(y), 0.006, win.z + dir[2] * t(y)];
  const A = [win.x0, win.y0];
  const B = [win.x1, win.y0];
  const C = [win.x1, win.y1];
  const D = [win.x0, win.y1];
  const top = [A, B, C, D].map(([x, y]) => [x, y, win.z]);
  const bot = [A, B, C, D].map(([x, y]) => onFloor(x, y));

  // the patch on the floor: bright rectangle with bar shadows, soft edges
  const patchTex = S.canvasTex(256, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const pad = 22;
    g.filter = 'blur(6px)';
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.fillRect(pad, pad, W - pad * 2, H - pad * 2);
    g.fillStyle = 'rgba(0,0,0,1)';
    g.globalCompositeOperation = 'destination-out';
    for (let i = 1; i <= bars; i++) {
      const x = pad + ((W - pad * 2) * i) / (bars + 1);
      g.fillRect(x - 5, 0, 10, H);
    }
    g.fillRect(0, H / 2 - 4, W, 8);
    g.globalCompositeOperation = 'source-over';
    g.filter = 'none';
  });
  const patch = new THREE.BufferGeometry();
  const P = [bot[0], bot[1], bot[2], bot[3]];
  patch.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
  patch.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2),
  );
  patch.setIndex([0, 1, 2, 0, 2, 3]);
  const patchMat = S.additive(patchTex, color, o.patch ?? 0.55);
  patchMat.polygonOffset = true;
  patchMat.polygonOffsetFactor = -2;
  patchMat.polygonOffsetUnits = -4;
  S.add(new THREE.Mesh(patch, patchMat));

  // the beam: four sides of the prism, fading toward the floor
  // fading toward the floor and soft at both side edges (a hard edge of the prism read as a pane of light)
  const fade = S.canvasTex(64, 128, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    const side = g.createLinearGradient(0, 0, W, 0);
    side.addColorStop(0, 'rgba(0,0,0,1)');
    side.addColorStop(0.3, 'rgba(0,0,0,0)');
    side.addColorStop(0.7, 'rgba(0,0,0,0)');
    side.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = side;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  });
  const beamMat = S.additive(fade, color, o.beam ?? 0.09);
  const pos = [];
  const uv = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pos.push(...top[i], ...top[j], ...bot[j], ...top[i], ...bot[j], ...bot[i]);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const beam = new THREE.BufferGeometry();
  beam.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  beam.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const beamMesh = new THREE.Mesh(beam, beamMat);
  beamMesh.renderOrder = 3;
  S.add(beamMesh);

  // dust in the beam: points that drift and twinkle (one draw, one tiny update)
  const N = o.dust ?? 220;
  const dpos = new Float32Array(N * 3);
  const seeds = new Float32Array(N);
  const R = rand(5);
  for (let i = 0; i < N; i++) {
    const u = R();
    const v = R();
    const s = R();
    const y = win.y0 + (win.y1 - win.y0) * v - s * (win.y0 - 0.2);
    const x =
      win.x0 + (win.x1 - win.x0) * u + dir[0] * t(win.y0 - y + 0.001) * 0.9;
    dpos[i * 3] = x;
    dpos[i * 3 + 1] = Math.max(0.15, y);
    dpos[i * 3 + 2] = win.z + dir[2] * t(Math.max(0.01, win.y0 - y + 0.2));
    seeds[i] = R() * 100;
  }
  const dust = new THREE.BufferGeometry();
  dust.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dot = S.canvasTex(32, 32, (g, W) => {
    const gr = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, W);
  });
  const dustMat = new THREE.PointsMaterial({
    map: dot,
    color,
    size: o.dustSize ?? 0.012,
    transparent: true,
    opacity: o.dustOpacity ?? 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(dust, dustMat);
  points.frustumCulled = false;
  S.add(points);
  // dust that floats: each mote does a slow random walk (damped Brownian kicks), rides its own slow rise and fall,
  // turns a little around the beam's axis, and is pulled gently back toward its home in the light so the beam never
  // empties. Speeds are a few cm/s: visible in a close shot, calm in a wide one.
  const home = dpos.slice();
  const vel = new Float32Array(N * 3);
  const axis = {
    x: (win.x0 + win.x1) / 2 + dir[0] * 0.6,
    z: win.z + dir[2] * 0.6,
  };
  const DRIFT = o.drift ?? 0.02; // rms speed of the random walk (m/s)
  const DAMP = 0.9; // 1/s: how fast a mote forgets its last push
  const PULL = 0.07; // 1/s^2: spring back toward its home
  const SWIRL = 0.06; // rad/s around the beam axis
  const kick = DRIFT * Math.sqrt(2 * DAMP) * Math.sqrt(12);
  let time = 0;
  S.animate((dtIn) => {
    const dt = Math.min(0.05, dtIn);
    time += dt;
    const damp = Math.exp(-DAMP * dt);
    const sq = Math.sqrt(dt);
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      const s = seeds[i];
      const dx = dpos[k] - axis.x;
      const dz = dpos[k + 2] - axis.z;
      let vx = vel[k] * damp + (Math.random() - 0.5) * kick * sq;
      let vy = vel[k + 1] * damp + (Math.random() - 0.5) * kick * sq * 0.7;
      let vz = vel[k + 2] * damp + (Math.random() - 0.5) * kick * sq;
      // warm air: a slow rise and fall, out of step from mote to mote
      vy += Math.sin(time * 0.21 + s) * 0.012 * dt;
      vx += -dz * SWIRL * dt;
      vz += dx * SWIRL * dt;
      vx += (home[k] - dpos[k]) * PULL * dt;
      vy += (home[k + 1] - dpos[k + 1]) * PULL * dt;
      vz += (home[k + 2] - dpos[k + 2]) * PULL * dt;
      vel[k] = vx;
      vel[k + 1] = vy;
      vel[k + 2] = vz;
      dpos[k] += vx * dt;
      dpos[k + 1] = Math.max(0.05, dpos[k + 1] + vy * dt);
      dpos[k + 2] += vz * dt;
    }
    dust.attributes.position.needsUpdate = true;
  });
  return { patch: bot };
}

// Light stripes thrown by a window with blinds onto a surface: a quad with soft parallel bands (additive)
export function blindStripes(S, corners, o = {}) {
  const tex = S.canvasTex(128, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.filter = 'blur(2px)';
    const n = o.bands ?? 16;
    for (let i = 0; i < n; i++) {
      const y = ((i + 0.5) * H) / n;
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(6, y - H / n / 4, W - 12, H / n / 2.2);
    }
    g.filter = 'none';
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.15, 'rgba(0,0,0,0)');
    gr.addColorStop(0.85, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(corners.flat(), 3),
  );
  geo.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2),
  );
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mat = S.additive(tex, o.color ?? 0xffe2b8, o.opacity ?? 0.35);
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  mat.polygonOffsetUnits = -4;
  S.add(new THREE.Mesh(geo, mat));
}

// The dark band where a wall meets the floor (ambient occlusion you would get for free in a baked room): a strip on the
// floor along the wall from (xa, za) to (xb, zb), darkest at the wall, `w` m wide, toward the room side `side` (+1 / -1
// along the strip's normal).
const aoTex = new WeakMap();
export function floorAO(S, xa, za, xb, zb, side = 1, w = 0.45, k = 0.6) {
  const tex =
    aoTex.get(S) ||
    S.canvasTex(4, 64, (g, W, H) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(0.35, 'rgba(0,0,0,0.45)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    });
  aoTex.set(S, tex);
  const dx = xb - xa;
  const dz = zb - za;
  const L = Math.hypot(dx, dz) || 1;
  const nx = (-dz / L) * side;
  const nz = (dx / L) * side;
  const y = 0.003;
  const P = [
    [xa, y, za],
    [xb, y, zb],
    [xb + nx * w, y, zb + nz * w],
    [xa + nx * w, y, za + nz * w],
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
  geo.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2),
  );
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    alphaMap: tex,
    transparent: true,
    opacity: k,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 1;
  S.add(m);
  return m;
}

// A light that flickers like a dying fluorescent tube (and its glowing diffuser material with it)
export function flicker(S, light, glowMat, o = {}) {
  const R = rand(o.seed ?? 3);
  const on = light.intensity;
  const glowBase = glowMat ? glowMat.color.clone() : null;
  let t = 0;
  let next = 1 + R() * 3;
  let burst = 0;
  S.animate((dt) => {
    t += dt;
    if (t > next) {
      burst = 0.15 + R() * 0.5;
      next = t + 2 + R() * 6;
    }
    let k = 1;
    if (burst > 0) {
      burst -= dt;
      k = R() < 0.5 ? 0.15 : 0.9;
    }
    light.intensity = on * k;
    if (glowMat) glowMat.color.copy(glowBase).multiplyScalar(k);
  });
}

// ---------------------------------------------------------------- painted concrete block (Nov 20 cell polish)
// Concrete masonry units (0.4 x 0.2 m) under many coats of institutional paint: struck mortar joints recessed 6 mm
// (a real normal map drawn from a height field), pitted block faces, paint chipped through to gray concrete at the
// block edges, scuffs and a few rust and water stains. One tile is 1.2 x 1.2 m (3 blocks x 6 courses). Grime at the
// base, darker corners and the ceiling line come from roomGrime (they depend on where the wall is, not on the tile).
//   paint: [r, g, b] 0..255, wear 0..1 (chips and scuffs)
export function paintedBlock(S, o = {}) {
  const N = 1024;
  const M = 1.2; // meters per tile
  const px = N / M;
  const R = rand(o.seed ?? 41);
  const paint = o.paint ?? [182, 178, 166];
  const wear = o.wear ?? 0.7;
  const joint = 0.011 * px; // joint width in px
  // the height field: 1 on the block faces, a rounded groove in the joints, pits, chips a hair lower
  const H = new Float32Array(N * N);
  const course = 0.2 * px;
  const unit = 0.4 * px;
  for (let y = 0; y < N; y++) {
    const row = Math.floor(y / course);
    const off = row % 2 ? unit / 2 : 0;
    const ty = y - row * course;
    const ey = Math.min(ty, course - ty);
    for (let x = 0; x < N; x++) {
      const tx = (((x + off) % unit) + unit) % unit;
      const ex = Math.min(tx, unit - tx);
      const e = Math.min(ex, ey); // px from the nearest joint center line
      // concave tooled joint: 0 at the joint center, rising to the face over the joint width and a small arris
      const d = e / (joint * 0.5);
      let h =
        d >= 1.6
          ? 1
          : d <= 1
            ? 0.25 + 0.25 * d * d
            : 0.5 + 0.5 * Math.sin(((d - 1) / 0.6) * Math.PI * 0.5);
      H[y * N + x] = h;
    }
  }
  // pits and air holes on the faces (kept apart too: they shade far less than the joints)
  const PIT = new Float32Array(N * N);
  for (let i = 0; i < 1400; i++) {
    const x = R() * N;
    const y = R() * N;
    const r = 0.6 + R() * R() * 2.4;
    for (let yy = Math.floor(y - r); yy <= y + r; yy++) {
      for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
        const q = Math.hypot(xx - x, yy - y) / r;
        if (q >= 1) continue;
        const ix = ((yy + N) % N) * N + ((xx + N) % N);
        H[ix] -= 0.3 * (1 - q * q);
        PIT[ix] += 0.3 * (1 - q * q);
      }
    }
  }
  // paint chips: irregular blobs, mostly along the block edges where a cart or a bunk hit them
  const chips = [];
  for (let i = 0; i < 90 * wear; i++) {
    const nearEdge = R() < 0.7;
    let x = R() * N;
    let y = R() * N;
    if (nearEdge) {
      const row = Math.round(y / course);
      y = row * course + (R() - 0.5) * joint * 3;
    }
    chips.push({ x, y, r: 2 + R() * R() * 14, a: R() * 3, k: 0.5 + R() * 0.5 });
  }
  const chipMask = document.createElement('canvas');
  chipMask.width = chipMask.height = N;
  const cg = chipMask.getContext('2d');
  cg.fillStyle = '#000';
  for (const c of chips) {
    cg.beginPath();
    const n = 9;
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = c.r * (0.6 + 0.5 * R());
      const x = c.x + Math.cos(a + c.a) * rr * 1.5;
      const y = c.y + Math.sin(a + c.a) * rr * 0.8;
      if (k === 0) cg.moveTo(x, y);
      else cg.lineTo(x, y);
    }
    cg.fill();
  }
  const chipData = cg.getImageData(0, 0, N, N).data;
  for (let i = 0; i < N * N; i++) if (chipData[i * 4 + 3] > 128) H[i] -= 0.12;

  const mat = S.painted(
    N,
    (g) => {
      const [r0, g0, b0] = paint;
      g.fillStyle = `rgb(${r0},${g0},${b0})`;
      g.fillRect(0, 0, N, N);
      // block-to-block variation under the paint (each unit takes the paint a little differently)
      for (let row = 0; row < N / course; row++) {
        const off = row % 2 ? unit / 2 : 0;
        for (let x = -unit; x < N + unit; x += unit) {
          const k = (R() - 0.5) * 0.12;
          g.fillStyle =
            k > 0 ? `rgba(255,252,240,${k})` : `rgba(52,44,34,${-k})`;
          g.fillRect(x - off, row * course, unit, course);
        }
      }
      // roller texture and old patch-up coats (slightly different white)
      for (let i = 0; i < 160; i++) {
        const k = (R() - 0.5) * 0.08;
        g.fillStyle = k > 0 ? `rgba(255,252,240,${k})` : `rgba(30,28,24,${-k})`;
        g.beginPath();
        g.ellipse(
          R() * N,
          R() * N,
          20 + R() * 120,
          10 + R() * 60,
          R() * 3,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
      // shade from the height field: joints and pits hold dirt and read darker
      const img = g.getImageData(0, 0, N, N);
      const d = img.data;
      for (let i = 0; i < N * N; i++) {
        const h = H[i] + PIT[i];
        const dark = (h < 0.9 ? (0.9 - h) * 0.5 : 0) + PIT[i] * 0.18;
        const f = 1 - Math.min(0.45, dark);
        d[i * 4] *= f * 0.98;
        d[i * 4 + 1] *= f * 0.97;
        d[i * 4 + 2] *= f * 0.95;
      }
      g.putImageData(img, 0, 0);
      // the chips: gray concrete with a light paint rim
      for (const c of chips) {
        g.save();
        g.translate(c.x, c.y);
        g.rotate(c.a);
        g.fillStyle = 'rgba(236,232,222,0.5)';
        g.beginPath();
        g.ellipse(0, 0, c.r * 1.6, c.r * 0.95, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.globalAlpha = 0.9;
      g.drawImage(chipMask, 0, 0);
      g.globalAlpha = 1;
      // re-tint the chip mask from black to concrete gray
      const img2 = g.getImageData(0, 0, N, N);
      const d2 = img2.data;
      for (let i = 0; i < N * N; i++) {
        if (chipData[i * 4 + 3] <= 128) continue;
        const v = 104 + ((i * 2654435761) >>> 27);
        d2[i * 4] = v;
        d2[i * 4 + 1] = v - 2;
        d2[i * 4 + 2] = v - 6;
      }
      g.putImageData(img2, 0, 0);
      // scuffs (shoes, mop handles) and a few rust / water runs from the window and the bunk bolts
      g.lineCap = 'round';
      for (let i = 0; i < 40 * wear; i++) {
        g.strokeStyle = `rgba(48,44,40,${0.08 + R() * 0.14})`;
        g.lineWidth = 1 + R() * 3;
        const x = R() * N;
        const y = R() * N;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (R() - 0.5) * 60, y + (R() - 0.5) * 12);
        g.stroke();
      }
      g.filter = 'blur(2px)';
      for (let i = 0; i < 7 * wear; i++) {
        const x = R() * N;
        const y = R() * N * 0.6;
        const len = 80 + R() * 300;
        const gr = g.createLinearGradient(0, y, 0, y + len);
        const rust = R() < 0.4;
        gr.addColorStop(
          0,
          rust ? 'rgba(120,70,36,0.28)' : 'rgba(90,84,70,0.2)',
        );
        gr.addColorStop(1, 'rgba(90,84,70,0)');
        g.fillStyle = gr;
        g.fillRect(x, y, 3 + R() * 8, len);
      }
      g.filter = 'none';
    },
    {
      meters: M,
      roughness: 1,
      ambient: o.ambient ?? 0x020202,
      rough: (g) => {
        // eggshell paint (0.62), chalky in the joints and on the chips
        const img = g.createImageData(N, N);
        const d = img.data;
        for (let i = 0; i < N * N; i++) {
          let r =
            0.62 +
            (H[i] < 0.9 ? 0.25 : 0) +
            (chipData[i * 4 + 3] > 128 ? 0.3 : 0);
          r = Math.min(1, r) * 255;
          d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = r;
          d[i * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
      },
    },
  );
  // the normal map from the height field (depth in meters: 6 mm joints)
  const depth = 0.006;
  const nTex = S.canvasTex(N, N, (g) => {
    const img = g.createImageData(N, N);
    const d = img.data;
    const k = depth * px; // height units -> px
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const hl = H[y * N + ((x - 1 + N) % N)];
        const hr = H[y * N + ((x + 1) % N)];
        const hu = H[((y - 1 + N) % N) * N + x];
        const hd = H[((y + 1) % N) * N + x];
        // canvas y runs down, the UV v runs up: flip the y slope
        const nx = -(hr - hl) * k * 0.5;
        const ny = (hd - hu) * k * 0.5;
        const l = Math.hypot(nx, ny, 1);
        const i = (y * N + x) * 4;
        d[i] = (nx / l) * 127 + 128;
        d[i + 1] = (ny / l) * 127 + 128;
        d[i + 2] = (1 / l) * 127 + 128;
        d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
  nTex.colorSpace = THREE.NoColorSpace;
  nTex.wrapS = nTex.wrapT = THREE.RepeatWrapping;
  nTex.anisotropy = 8;
  mat.normalMap = nTex;
  mat.normalScale.setScalar(o.bump ?? 1);
  return mat;
}

// Where a room's surfaces darken with use (set frame): a grime band up from the floor with drip streaks, soft shadow
// in the vertical corners, along the ceiling line and on the floor and ceiling near the walls (the ambient occlusion
// a baked room would have). room: { x0, x1, z0, z1, h } (the room's inner box), k: overall strength.
// Works on top of gritty (both patch the same shader; cache keys combine).
export function roomGrime(S, mat, room, o = {}) {
  const scan = S.texture('models/story/tex/concrete_a.webp');
  const u = {
    uRoomA: { value: new THREE.Vector4(room.x0, room.z0, room.x1, room.z1) },
    uRoomB: {
      value: new THREE.Vector4(
        room.h,
        o.k ?? 1,
        o.band ?? 0.42,
        o.corner ?? 0.32,
      ),
    },
    uRoomO: {
      value: new THREE.Vector3(room.ox ?? 0, room.oy ?? 0, room.oz ?? 0),
    },
    uRoomScan: { value: scan },
  };
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.call(mat) || '';
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRoomP;\nvarying vec3 vRoomN;\nuniform vec3 uRoomO;',
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vRoomP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz - uRoomO;
vRoomN = normalize( mat3( modelMatrix ) * objectNormal );`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRoomP;
varying vec3 vRoomN;
uniform vec4 uRoomA;
uniform vec4 uRoomB;
uniform sampler2D uRoomScan;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec3 p = vRoomP;
  vec3 n = normalize( vRoomN );
  float dx = min( abs( p.x - uRoomA.x ), abs( p.x - uRoomA.z ) );
  float dz = min( abs( p.z - uRoomA.y ), abs( p.z - uRoomA.w ) );
  bool isFlat = abs( n.y ) > 0.5;
  // distance to the nearest edge of this surface inside the room
  float edge = isFlat ? min( dx, dz ) : ( abs( n.x ) > 0.5 ? dz : dx );
  float along = abs( n.x ) > 0.5 ? p.z : p.x;
  float H = uRoomB.x;
  float ao = 1.0;
  if ( isFlat ) {
    ao *= mix( 0.62, 1.0, smoothstep( 0.0, uRoomB.w * 1.4, edge ) );
  } else {
    ao *= mix( 0.58, 1.0, smoothstep( 0.0, uRoomB.w, edge ) );
    ao *= mix( 0.6, 1.0, smoothstep( 0.0, 0.34, H - p.y ) );
    ao *= mix( 0.66, 1.0, smoothstep( 0.0, 0.22, p.y ) );
    // grime: a band up from the floor, ragged with streaks that run down from it
    float streak = texture2D( uRoomScan, vec2( along * 0.45, p.y * 0.08 ) ).r;
    float ragged = texture2D( uRoomScan, vec2( along * 0.9, 0.37 ) ).g;
    float band = 1.0 - smoothstep( uRoomB.z * ( 0.6 + 0.7 * ragged ), uRoomB.z * ( 1.1 + 0.9 * ragged ), p.y );
    float drip = smoothstep( 0.55, 0.85, streak ) * ( 1.0 - smoothstep( 0.4, 1.6, p.y ) );
    float g = clamp( band * 0.75 + drip * 0.35, 0.0, 1.0 ) * uRoomB.y;
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.56, 0.5, 0.42 ), g );
  }
  diffuseColor.rgb *= mix( 1.0, ao, uRoomB.y );
}`,
      );
  };
  mat.customProgramCacheKey = () => prevKey + '+roomGrime';
  return mat;
}

// Polished stainless (the cell's wall mirror): brushed streaks, smudges and a few scratches on a near-mirror finish
export function polishedSteel(S, o = {}) {
  const R = rand(o.seed ?? 17);
  const mat = S.painted(
    256,
    (g, N) => {
      g.fillStyle = 'rgb(196,200,204)';
      g.fillRect(0, 0, N, N);
      for (let i = 0; i < 400; i++) {
        const c = 170 + R() * 60;
        g.fillStyle = `rgba(${c},${c + 2},${c + 4},0.3)`;
        g.fillRect(R() * N - 40, R() * N, 40 + R() * 160, 0.6);
      }
    },
    {
      meters: o.meters ?? 0.4,
      metal: 1,
      roughness: 1,
      ambient: 0x020202,
      rough: (g, N) => {
        g.fillStyle = 'rgb(84,84,84)';
        g.fillRect(0, 0, N, N);
        // smudges (fingers, water) and scratches: duller
        g.filter = 'blur(4px)';
        for (let i = 0; i < 26; i++) {
          const c = 80 + R() * 90;
          g.fillStyle = `rgba(${c},${c},${c},0.5)`;
          g.beginPath();
          g.ellipse(
            R() * N,
            R() * N,
            6 + R() * 26,
            4 + R() * 14,
            R() * 3,
            0,
            Math.PI * 2,
          );
          g.fill();
        }
        g.filter = 'none';
        g.strokeStyle = 'rgba(150,150,150,0.6)';
        for (let i = 0; i < 30; i++) {
          const x = R() * N;
          const y = R() * N;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (R() - 0.5) * 50, y + (R() - 0.5) * 50);
          g.stroke();
        }
      },
    },
  );
  mat.metalness = 0.75;
  mat.envMapIntensity = 1.4;
  return mat;
}
