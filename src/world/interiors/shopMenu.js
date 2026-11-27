// GTA-style store menu for the V2 interiors (gun counter, clothing and shoe counters): a banner with the store name, a
// category list, then an item list with prices, a description box with stat bars, and a turning 3D preview of the
// selected item on the right. Keyboard / controller only (the mouse stays captured by the game): up / down (W / S,
// arrows), Enter / E / Space buys or opens, Backspace goes back and closes.
//
//   openShopMenu(game, {
//     title, tag, accent,                       banner text, small line under it, banner color
//     categories: [{ id, name, items: [item] }] item = { id, name, price, owned, equipped, desc, stats: [[label, 0..1]],
//                                                        note, disabled, action: 'Buy' | 'Equip' | ..., preview() }
//     onBuy(item, cat) -> { ok, msg }            called on Enter; the menu redraws afterwards (items may change)
//     onClose()
//   }) -> { close, redraw }
//
// item.preview() returns a THREE.Object3D (or a promise of one), centered on the origin; it is framed automatically.
// The player is held still while the menu is open (P.script lock) and game.ui.shopOpen blocks weapons.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const CSS = `
.sl-shop{position:fixed;left:4.2vw;top:9vh;width:min(430px,34vw);z-index:58;font-family:var(--ps-sans,system-ui);
  color:#f4f1ea;user-select:none;pointer-events:none;filter:drop-shadow(0 10px 28px rgba(0,0,0,.45))}
.sl-shop .ban{height:96px;display:flex;flex-direction:column;justify-content:center;padding:0 22px;position:relative;
  overflow:hidden;background:var(--acc,#b8322a)}
.sl-shop .ban:before{content:'';position:absolute;inset:0;background:
  repeating-linear-gradient(135deg,rgba(255,255,255,.07) 0 10px,transparent 10px 22px),
  linear-gradient(180deg,rgba(255,255,255,.12),rgba(0,0,0,.25))}
.sl-shop .ban b{position:relative;font:900 italic 38px/1 var(--ps-cond,system-ui);letter-spacing:.02em;
  text-transform:uppercase;text-shadow:0 3px 0 rgba(0,0,0,.35)}
.sl-shop .ban small{position:relative;margin-top:6px;font:700 12px/1 var(--ps-sans);letter-spacing:.22em;
  text-transform:uppercase;opacity:.86}
.sl-shop .sub{display:flex;justify-content:space-between;padding:9px 14px;background:#07080c;
  font:700 13px/1 var(--ps-sans);letter-spacing:.12em;text-transform:uppercase;color:#cfd3dc}
.sl-shop .sub em{font-style:normal;color:#8ff0a4}
.sl-shop .rows{background:rgba(8,10,14,.82);max-height:46vh;overflow:hidden}
.sl-shop .row{display:flex;align-items:center;gap:10px;height:38px;padding:0 14px;font:700 15px/1 var(--ps-sans);
  border-bottom:1px solid rgba(255,255,255,.05);white-space:nowrap}
.sl-shop .row span{flex:1;overflow:hidden;text-overflow:ellipsis}
.sl-shop .row i{font-style:normal;color:#9fe8a8}
.sl-shop .row i.own{color:#c9ced8}
.sl-shop .row i.eq{color:#ffd25a}
.sl-shop .row.dis{opacity:.42}
.sl-shop .row.sel{background:#f4f1ea;color:#0b0c10}
.sl-shop .row.sel i{color:#0b0c10}
.sl-shop .row .chev{opacity:.5;font-style:normal}
.sl-shop .desc{background:rgba(8,10,14,.9);border-top:3px solid var(--acc,#b8322a);padding:12px 14px 14px;
  font:600 13px/1.38 system-ui,-apple-system,sans-serif;color:#dfe2e8;min-height:40px}
.sl-shop .desc .note{margin-top:6px;color:#ffb36b;font-weight:700}
.sl-shop .stats{margin-top:10px;display:grid;grid-template-columns:96px 1fr;gap:6px 10px;align-items:center;
  font:700 11px/1 var(--ps-sans);letter-spacing:.12em;text-transform:uppercase;color:#aab0bc}
.sl-shop .bar{height:9px;background:rgba(255,255,255,.12);position:relative}
.sl-shop .bar b{position:absolute;left:0;top:0;bottom:0;background:#f4f1ea}
.sl-shop .bar s{position:absolute;top:0;bottom:0;background:#8ff0a4;text-decoration:none}
.sl-shop .keys{margin-top:10px;display:flex;gap:16px;font:700 12px/1 var(--ps-sans);letter-spacing:.08em;
  color:#e8e6df;text-transform:uppercase}
.sl-shop .keys kbd{display:inline-block;min-width:16px;padding:3px 6px;margin-right:6px;border-radius:4px;
  background:#f4f1ea;color:#0b0c10;font:800 11px/1 var(--ps-sans);text-align:center}
.sl-shop .toast{margin-top:10px;padding:9px 14px;background:rgba(8,10,14,.9);font:700 14px/1.2 var(--ps-sans);
  opacity:0;transition:opacity .2s}
.sl-shop .toast.on{opacity:1}
.sl-shop-prev{position:fixed;right:5vw;top:14vh;width:min(46vw,640px);height:min(60vh,520px);z-index:57;
  pointer-events:none}
.sl-shop-cash{position:fixed;right:3.2vw;top:4.5vh;z-index:58;font:900 34px/1 var(--ps-cond,system-ui);
  color:#8ff0a4;text-shadow:0 2px 0 #0b2a12,0 0 14px rgba(0,0,0,.6);pointer-events:none}
`;

let cssDone = false;
function ensureCss() {
  if (cssDone) return;
  cssDone = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
}

const fmt = (v) => '$' + Math.round(v).toLocaleString('en-US');
const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

// small studio renderer for the turning preview (own context while the menu is open, released on close)
function createPreview(host) {
  const canvas = document.createElement('canvas');
  canvas.className = 'sl-shop-prev';
  host.appendChild(canvas);
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    });
  } catch (e) {
    canvas.remove();
    return null;
  }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  pm.dispose();
  const key = new THREE.DirectionalLight(0xfff2e0, 2.4);
  key.position.set(2, 3, 2.5);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.6);
  rim.position.set(-3, 1.5, -2);
  scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0x303038, 0.6));
  const cam = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
  const turn = new THREE.Group();
  scene.add(turn);
  let current = null,
    token = 0,
    raf = 0,
    last = performance.now();
  function resize() {
    const w = canvas.clientWidth || 600,
      h = canvas.clientHeight || 480;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  // frame any object: center it and back the camera off until its bounding sphere fits
  function frame(obj) {
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()),
      r = box.getSize(new THREE.Vector3()).length() / 2 || 0.3;
    obj.position.sub(c);
    const d = (r / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2))) * 1.08;
    cam.position.set(0, r * 0.35, d);
    cam.lookAt(0, 0, 0);
    cam.near = d / 50;
    cam.far = d * 6;
    cam.updateProjectionMatrix();
  }
  async function show(make) {
    const my = ++token;
    if (current) {
      turn.remove(current);
      current = null;
    }
    if (!make) return;
    let obj = null;
    try {
      obj = await make();
    } catch (e) {
      console.warn('[shopMenu] preview', e);
    }
    if (!obj || my !== token) return;
    const holder = new THREE.Group();
    holder.add(obj);
    frame(holder);
    current = holder;
    turn.rotation.y = -0.6;
    turn.add(holder);
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now(),
      dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    turn.rotation.y += dt * 0.55;
    renderer.render(scene, cam);
  }
  resize();
  addEventListener('resize', resize);
  loop();
  return {
    show,
    dispose() {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      token++;
      try {
        renderer.dispose();
        renderer.forceContextLoss();
      } catch (e) {
        /* */
      }
      canvas.remove();
    },
  };
}

export function openShopMenu(game, o) {
  ensureCss();
  const P = game.player;
  const host = document.createElement('div');
  host.className = 'sl-shop-host';
  const el = document.createElement('div');
  el.className = 'sl-shop';
  el.style.setProperty('--acc', o.accent || '#b8322a');
  const cash = document.createElement('div');
  cash.className = 'sl-shop-cash';
  host.append(el, cash);
  document.body.appendChild(host);
  const prev = createPreview(host);
  const ui = (game.ui ||= {});
  ui.shopOpen = true;
  const hold = {
    lock: true,
    fixed() {},
    anim: { speed: 0, grounded: true },
    shop: true,
  };
  if (!P.script) P.script = hold;
  try {
    game.hud?.help?.(null);
  } catch (e) {
    /* */
  }
  let level = o.categories.length > 1 ? 0 : 1, // 0 = categories, 1 = items
    ci = 0,
    ii = 0,
    toastT = 0,
    shownPreview = null,
    closed = false;
  const cats = () => o.categories.filter((c) => c.items.length);
  function curItems() {
    return cats()[ci]?.items || [];
  }
  function tag(item) {
    if (item.equipped)
      return `<i class="eq">${esc(item.equippedLabel || 'Wearing')}</i>`;
    if (item.owned)
      return `<i class="own">${esc(item.ownedLabel || 'Owned')}</i>`;
    return `<i>${item.price ? fmt(item.price) : 'Free'}</i>`;
  }
  function statBars(item) {
    if (!item.stats?.length) return '';
    return `<div class="stats">${item.stats
      .map(([label, v, cmp]) => {
        const w = Math.round(Math.max(0, Math.min(1, v)) * 100),
          up = cmp != null && cmp > v ? Math.round(Math.min(1, cmp) * 100) : 0;
        return `<span>${esc(label)}</span><div class="bar"><b style="width:${w}%"></b>${up ? `<s style="left:${w}%;width:${up - w}%"></s>` : ''}</div>`;
      })
      .join('')}</div>`;
  }
  function draw() {
    if (closed) return;
    const C = cats();
    ci = Math.min(ci, Math.max(0, C.length - 1));
    const list = level === 0 ? C : curItems();
    const sel = level === 0 ? ci : ii;
    const count = list.length;
    const VIS = 11;
    const top = Math.max(0, Math.min(sel - Math.floor(VIS / 2), count - VIS));
    const rows = list
      .slice(top, top + VIS)
      .map((it, k) => {
        const i = top + k;
        const cls = `row${i === sel ? ' sel' : ''}${it.disabled ? ' dis' : ''}`;
        if (level === 0)
          return `<div class="${cls}"><span>${esc(it.name)}</span><i class="chev">›</i></div>`;
        return `<div class="${cls}"><span>${esc(it.name)}</span>${tag(it)}</div>`;
      })
      .join('');
    const item = level === 1 ? curItems()[ii] : null;
    const head = level === 0 ? o.tag || 'Categories' : C[ci]?.name || '';
    const desc = item
      ? `${esc(item.desc || '')}${item.note ? `<div class="note">${esc(item.note)}</div>` : ''}${statBars(item)}`
      : esc(o.blurb || 'Pick a section.');
    const action = item
      ? item.action || (item.owned ? 'Equip' : 'Buy')
      : 'Open';
    el.innerHTML = `<div class="ban"><b>${esc(o.title)}</b><small>${esc(o.subtitle || '')}</small></div>
      <div class="sub"><span>${esc(head)}</span><em>${count ? sel + 1 : 0} / ${count}</em></div>
      <div class="rows">${rows}</div>
      <div class="desc">${desc}
        <div class="keys"><span><kbd>Enter</kbd>${esc(action)}</span><span><kbd>↑↓</kbd>Select</span><span><kbd>⌫</kbd>${level === 1 && C.length > 1 ? 'Back' : 'Leave'}</span></div>
      </div><div class="toast"></div>`;
    cash.textContent = fmt(P.money || 0);
    const want = item?.preview || (level === 0 ? C[ci]?.preview : null) || null;
    if (prev && want !== shownPreview) {
      shownPreview = want;
      prev.show(want);
    }
  }
  function toast(msg) {
    const t = el.querySelector('.toast');
    if (!t || !msg) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2200);
  }
  function sfx(name) {
    try {
      game.uiContext?.sfx?.(name);
    } catch (e) {
      /* */
    }
  }
  function move(d) {
    const n = level === 0 ? cats().length : curItems().length;
    if (!n) return;
    if (level === 0) ci = (ci + d + n) % n;
    else ii = (ii + d + n) % n;
    sfx('move');
    draw();
  }
  function accept() {
    if (level === 0) {
      level = 1;
      ii = 0;
      sfx('accept');
      draw();
      return;
    }
    const item = curItems()[ii];
    if (!item || item.disabled) {
      if (item?.note) toast(item.note);
      return;
    }
    let r = null;
    try {
      r = o.onBuy?.(item, cats()[ci]) || null;
    } catch (e) {
      console.error('[shopMenu] buy', e);
    }
    shownPreview = null;
    draw();
    if (r?.msg) toast(r.msg);
    sfx(r?.ok ? 'accept' : 'back');
  }
  function back() {
    if (level === 1 && cats().length > 1) {
      level = 0;
      sfx('back');
      draw();
      return;
    }
    close();
  }
  function onKey(e) {
    if (closed || ui.paused) return;
    const k = e.code;
    let used = true;
    if (k === 'ArrowUp' || k === 'KeyW') move(-1);
    else if (k === 'ArrowDown' || k === 'KeyS') move(1);
    else if (
      (k === 'Enter' || k === 'NumpadEnter' || k === 'KeyE' || k === 'Space') &&
      !e.repeat
    )
      accept();
    else if (
      (k === 'Backspace' || k === 'KeyQ' || k === 'ArrowLeft') &&
      !e.repeat
    )
      back();
    else if (k === 'ArrowRight' && level === 0 && !e.repeat) accept();
    else used = false;
    if (used) e.preventDefault();
  }
  addEventListener('keydown', onKey, true);
  function close() {
    if (closed) return;
    closed = true;
    removeEventListener('keydown', onKey, true);
    prev?.dispose();
    host.remove();
    ui.shopOpen = false;
    if (P.script === hold) P.script = null;
    try {
      o.onClose?.();
    } catch (e) {
      console.error(e);
    }
  }
  draw();
  return {
    close,
    redraw: draw,
    toast,
    get open() {
      return !closed;
    },
    state: () => ({ level, ci, ii }),
  };
}
