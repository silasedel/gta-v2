// World prompts (user, Nov 21): every "press a key to do X" prompt sits on the thing itself, not in a corner box.
// A small white circle with the key in bold black, the action word to its right in white with a soft shadow; several
// actions on one thing stack as rows. Only one prompt shows at a time (highest priority, then the nearest anchor), it
// fades in / out over 0.15 s, clamps to the screen edge while its anchor is off screen, and hides when a wall stands
// between the camera and the anchor.
//
//   game.prompts.set(owner, {
//     at,              // Vector3 | [x, y, z] | { x, y, z } | Object3D | () => one of those | 'player'
//     rows: [{ key: 'E', label: 'Open', hold: 0..1 | true, hot: bool }],
//     priority: 0,     // higher wins; legacy text prompts without an anchor are -1
//     occlude: true,   // false: never hidden by walls (anchors inside a collider, player-anchored prompts)
//     offset: [dx, dy] // screen pixels added after projection
//     frame: true,     // expires unless set again within 0.25 s (per-frame callers)
//   })
//   game.prompts.set(owner, null)  -> clears that owner's prompt
//   game.prompts.parse(text)       -> { rows, note } from legacy text ('Press <b>E</b> to open · [R] Take one out')
//
// Keys: a letter, a code ('KeyE', 'Mouse0', 'Space'), or a word ('Esc', 'Space', 'LMB', 'Sprint'). Rebound keys and
// the active device come from game.bindings: with a controller in use the circle shows the pad button instead.
import * as THREE from 'three';
import { codeLabel } from './input/bindings.js';

const FADE_S = 0.15;
const EDGE = 16; // px kept clear at the screen edge
const OCCLUDE_EVERY = 0.12; // s between line-of-sight rays
const OCCLUDE_SLACK = 0.55; // m: hits this close to the anchor do not count (the thing's own collider)
const FRAME_TTL = 0.25;

const WORDS = {
  esc: 'Escape',
  escape: 'Escape',
  space: 'Space',
  spacebar: 'Space',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  shift: 'ShiftLeft',
  sprint: 'ShiftLeft',
  ctrl: 'ControlLeft',
  control: 'ControlLeft',
  alt: 'AltLeft',
  backspace: 'Backspace',
  lmb: 'Mouse0',
  click: 'Mouse0',
  'left click': 'Mouse0',
  rmb: 'Mouse2',
  'right click': 'Mouse2',
  mmb: 'Mouse1',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
};
const CODE_RE =
  /^(Key[A-Z]|Digit\d|Mouse\d|Space|Escape|Enter|Tab|Backspace|ShiftLeft|ShiftRight|ControlLeft|AltLeft|Arrow(Up|Down|Left|Right))$/;

// key text or code -> canonical KeyboardEvent code (null when it is not a key)
export function keyCode(tok) {
  const t = String(tok ?? '')
    .replace(/<[^>]+>/g, '')
    .trim();
  if (!t) return null;
  if (CODE_RE.test(t)) return t;
  const l = t.toLowerCase();
  if (/^[a-z]$/.test(l)) return 'Key' + l.toUpperCase();
  if (/^\d$/.test(l)) return 'Digit' + l;
  return WORDS[l] || null;
}

const PAD_FACE = { A: '#1f9d55', B: '#d93b30', X: '#2f6fe0', Y: '#c98f00' };
const MOUSE_SVG = (b) =>
  '<svg viewBox="0 0 20 28" class="wp-mouse"><rect x="2" y="1.5" width="16" height="25" rx="8" fill="none" ' +
  'stroke="currentColor" stroke-width="2.2"/><path d="M10 1.5v9.5M2 11h16" stroke="currentColor" stroke-width="1.8" ' +
  'fill="none"/>' +
  (b === 0
    ? '<path d="M9.2 2.6C5.3 3 2.9 6 2.9 9.6V11h6.3z" fill="currentColor"/>'
    : b === 2
      ? '<path d="M10.8 2.6c3.9.4 6.3 3.4 6.3 7V11h-6.3z" fill="currentColor"/>'
      : '<rect x="8.6" y="4.4" width="2.8" height="5.4" rx="1.4" fill="currentColor"/>') +
  '</svg>';

const CSS = `
.wp-layer{position:fixed;left:0;top:0;z-index:51;pointer-events:none;opacity:0;
  transition:opacity ${FADE_S}s linear;will-change:transform,opacity}
.wp-layer.on{opacity:1}
body.st-cutscene .wp-layer.on,body.pm-intro .wp-layer.on{opacity:0}
.wp-row{display:flex;align-items:center;height:30px;white-space:nowrap}
.wp-key{position:relative;flex:none;display:flex;align-items:center;justify-content:center;
  width:24px;height:24px;margin:3px;border-radius:12px;background:#fff;color:#0b0b0c;
  font:800 13px/1 Inter,"Helvetica Neue",Arial,sans-serif;letter-spacing:0;
  box-shadow:0 1px 3px rgba(0,0,0,.45),0 0 0 .5px rgba(0,0,0,.25)}
.wp-key.wide{width:auto;min-width:24px;padding:0 8px;box-sizing:border-box;font-size:11px;letter-spacing:.04em}
.wp-key .wp-mouse{width:12px;height:17px}
.wp-key.hot{animation:wp-flash .32s steps(1) infinite}
@keyframes wp-flash{0%{background:#ff3b30;color:#fff;box-shadow:0 0 0 3px rgba(255,59,48,.4),0 1px 3px rgba(0,0,0,.45)}
  50%{background:#fff;color:#0b0b0c}}
.wp-key.done{background:#7be07b;color:#0b0b0c}
.wp-ring{position:absolute;left:-6px;top:-6px;width:36px;height:36px;transform:rotate(-90deg);overflow:visible}
.wp-ring circle{fill:none;stroke-width:2.4}
.wp-ring .t{stroke:rgba(255,255,255,.32)}
.wp-ring .p{stroke:#fff;stroke-linecap:round;transition:stroke-dashoffset .05s linear}
.wp-label{margin-left:6px;color:#fff;font:600 15px/1 Inter,"Helvetica Neue",Arial,sans-serif;letter-spacing:.01em;
  text-shadow:0 1px 2px rgba(0,0,0,.85),0 0 6px rgba(0,0,0,.55),0 0 1px rgba(0,0,0,.9)}
.wp-slot{flex:none;display:flex;justify-content:center;min-width:36px}
.wp-row.hold{height:36px}
`;
const RING_R = 16;
const RING_C = 2 * Math.PI * RING_R;

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------- legacy text -> rows
function decode(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&middot;/g, '·')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}
/**
 * Splits a legacy help line into key rows and the plain text around them.
 * 'Car is flooding! Press <b>F</b> to get out' -> rows [{ key: 'F', label: 'Get out' }], note 'Car is flooding!'
 */
export function parsePrompt(text) {
  if (!text) return { rows: [], note: '' };
  let s = String(text);
  // live key glyphs from game.bindings (<span class="ps-key">E</span>, the mouse icon) back to plain key names
  s = s.replace(
    /<span class="ps-key[^"]*"[^>]*title="([^"]+)"[^>]*>[\s\S]*?<\/svg><\/span>/g,
    '$1',
  );
  s = s.replace(/<span class="ps-key[^"]*"[^>]*>([^<]{1,12})<\/span>/g, '$1');
  // a key in markup becomes [K]; markup around anything else is dropped
  s = s.replace(/<(b|kbd)>([^<]{1,14})<\/\1>/gi, (m, t, k) =>
    keyCode(k) ? `[${k.trim()}]` : k,
  );
  s = decode(s.replace(/<[^>]+>/g, ''));
  const segs = [];
  for (const part of s.split(/\s*[·|•]\s*/)) {
    // 'E  Ask about the ring $2400    G  Smash case' (the interiors' two-space style)
    for (const p of part.split(
      /\s{3,}(?=(?:[A-Z]|Esc|Space|Tab|LMB|RMB)\s{2}\S)/,
    ))
      segs.push(p);
  }
  const rows = [];
  const notes = [];
  for (let seg of segs) {
    seg = seg.trim();
    if (!seg) continue;
    const lead = seg.match(
      /^([A-Z]|Esc|Space|SPACE|Tab|Enter|LMB|RMB)\s{2,}(.+)$/,
    );
    if (lead) seg = `[${lead[1]}] ${lead[2]}`;
    let km = seg.match(/\[([^\]]{1,12})\]/);
    if (!km) {
      // 'Press G to choke out the guard', 'Mash G to break free'
      const bare = seg.match(
        /\b([Pp]ress|[Hh]old|[Tt]ap|[Mm]ash)\s+([A-Z]|Space|SPACE|Esc|Tab|Enter)\b/,
      );
      if (bare) {
        const i = bare.index + bare[0].length - bare[2].length;
        seg = seg.slice(0, i) + `[${bare[2]}]` + seg.slice(i + bare[2].length);
        km = seg.match(/\[([^\]]{1,12})\]/);
      }
    }
    if (!km || !keyCode(km[1])) {
      notes.push(seg.replace(/\[([^\]]+)\]/g, '$1'));
      continue;
    }
    let before = seg.slice(0, km.index);
    let after = seg.slice(km.index + km[0].length);
    let hold = false;
    const verb = before.match(/(press|hold|tap|mash|use)\s*$/i);
    if (verb) {
      hold = /hold/i.test(verb[1]);
      before = before.slice(0, verb.index);
    }
    before = before.trim();
    after = after
      .replace(/^\s*(or|\/)\s*\[[^\]]+\]/i, '')
      .replace(/^\s*\/\s*move\s+/i, ' ')
      .replace(/^\s*[:\-–—]?\s*/, '')
      .replace(/^(to|for)\s+/i, '')
      .replace(/\[([^\]]+)\]/g, '$1')
      .replace(/[.!]+$/, '')
      .trim();
    let label = after;
    if (before) {
      if (/[!.?:—–-]$/.test(before) || !label)
        notes.push(before.replace(/[\s:—–-]+$/, ''));
      else label = `${before} ${label}`;
    }
    rows.push({
      key: km[1],
      label: cap(label || 'Use'),
      hold: hold || undefined,
    });
  }
  return { rows, note: cap(notes.join(' · ')) };
}

// ---------------------------------------------------------------- component
export function createWorldPrompts(game) {
  if (!document.getElementById('wp-css')) {
    const st = document.createElement('style');
    st.id = 'wp-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const layer = document.createElement('div');
  layer.className = 'wp-layer';
  document.body.appendChild(layer);

  const entries = new Map(); // owner -> { spec, t (last set), seq }
  let seq = 0;
  let clock = 0;
  let shown = null; // entry currently drawn
  let sig = '';
  let size = { w: 0, h: 0 };
  let occT = 0;
  let occluded = false;
  let occFor = null;
  let why = 'none'; // tests: why nothing shows
  const unanchored = new Set(); // legacy prompts drawn at the player (audit: __prompts.unanchored)
  const _v = new THREE.Vector3();
  const _p = new THREE.Vector3();

  function set(owner, spec) {
    if (!spec || !spec.rows?.length) {
      entries.delete(owner);
      return;
    }
    const e = entries.get(owner);
    if (e) {
      e.spec = spec;
      e.t = clock;
    } else entries.set(owner, { owner, spec, t: clock, seq: ++seq });
  }

  // anchor -> world point (false when it cannot be resolved)
  function resolve(at, out) {
    let a = at;
    for (let i = 0; i < 3 && typeof a === 'function'; i++) a = a();
    if (a === 'player' || a == null) {
      const P = game.player?.position;
      if (!P) return false;
      return out.set(P.x, P.y + 0.35, P.z);
    }
    if (a.isObject3D) return a.getWorldPosition(out);
    if (Array.isArray(a)) return out.set(a[0], a[1], a[2]);
    if (Number.isFinite(a.x) && Number.isFinite(a.z)) {
      let y = a.y;
      if (!Number.isFinite(y))
        y = (game.city?.groundHeightAt?.(a.x, a.z) ?? 0) + 1;
      return out.set(a.x, y, a.z);
    }
    return false;
  }

  function hiddenByUi() {
    const ui = game.ui || {};
    if (
      ui.paused ||
      ui.phoneOpen ||
      ui.dead ||
      ui.arrested ||
      ui.weaponWheel ||
      ui.photo
    )
      return true;
    if (game.story?.cutscenes?.active) return true;
    // a mission loading under the black, a title card or a cutscene's own gate (QA Nov 22: a door's "F Enter" sat on
    // the black before the opening and over its title card)
    const body = document.body.classList;
    if (body.contains('st-cutscene') || body.contains('pm-intro')) return true;
    return false;
  }

  // the key circle for one row: the bound key or pad button for the device in use
  function keyHtml(row) {
    const code = keyCode(row.key) || row.key;
    const B = game.bindings;
    let bound = { code, pad: null };
    try {
      bound = B?.promptKey?.(code) || bound;
    } catch (e) {
      /* */
    }
    if (B?.device === 'pad' && bound.pad) {
      const face = PAD_FACE[bound.pad];
      if (face) return { html: bound.pad, cls: '', style: `color:${face}` };
      return { html: esc(bound.pad), cls: 'wide', style: '' };
    }
    const c = bound.code || code;
    if (/^Mouse[012]$/.test(c))
      return { html: MOUSE_SVG(+c.slice(5)), cls: '', style: '' };
    const l = keyCode(c) ? codeLabel(c) : String(row.key);
    return { html: esc(l), cls: l.length > 1 ? 'wide' : '', style: '' };
  }

  function draw(e) {
    const rows = e.spec.rows;
    const dev = game.bindings?.device || 'kbm';
    const s =
      dev +
      '|' +
      rows
        .map(
          (r) =>
            `${r.key}:${r.label}:${r.hold != null && r.hold !== false ? 1 : 0}`,
        )
        .join('|');
    if (s !== sig) {
      sig = s;
      layer.innerHTML = rows
        .map((r) => {
          const k = keyHtml(r);
          const isHold = r.hold != null && r.hold !== false;
          const ring = isHold
            ? `<svg class="wp-ring" viewBox="0 0 36 36"><circle class="t" cx="18" cy="18" r="${RING_R}"/>` +
              `<circle class="p" cx="18" cy="18" r="${RING_R}" stroke-dasharray="${RING_C.toFixed(2)}" ` +
              `stroke-dashoffset="${RING_C.toFixed(2)}"/></svg>`
            : '';
          return (
            `<div class="wp-row${isHold ? ' hold' : ''}">` +
            `<span class="wp-slot"><span class="wp-key ${k.cls}" style="${k.style}">` +
            `${k.html}${ring}</span></span>` +
            `<span class="wp-label">${esc(r.label)}</span></div>`
          );
        })
        .join('');
      size = { w: layer.offsetWidth, h: layer.offsetHeight };
    }
    // live parts: hold progress and the red timing cue
    const keys = layer.children;
    rows.forEach((r, i) => {
      const row = keys[i];
      if (!row) return;
      const key = row.firstChild.firstChild;
      key.classList.toggle('hot', !!r.hot);
      key.classList.toggle('done', !!r.done);
      if (r.hold != null && r.hold !== false) {
        const p =
          typeof r.hold === 'number' ? Math.max(0, Math.min(1, r.hold)) : 0;
        const c = key.querySelector('.wp-ring .p');
        if (c)
          c.setAttribute('stroke-dashoffset', (RING_C * (1 - p)).toFixed(2));
      }
    });
  }

  function occludedNow(e, wp) {
    if (e.spec.occlude === false || e.spec.at === 'player') return false;
    const W = game.world;
    const R = game.RAPIER;
    const cam = game.camera;
    if (!W || !R || !cam) return false;
    if (occFor !== e) {
      occFor = e;
      occT = 0;
    }
    occT -= 1 / 60;
    if (occT > 0) return occluded;
    occT = OCCLUDE_EVERY;
    const o = cam.position;
    _p.copy(wp).sub(o);
    const d = _p.length();
    if (d < 0.8) {
      occluded = false;
      return false;
    }
    _p.divideScalar(d);
    try {
      const QF = R.QueryFilterFlags;
      const hit = W.castRay(
        new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: _p.x, y: _p.y, z: _p.z }),
        d,
        true,
        QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS,
        undefined,
        undefined,
        undefined,
        game.playerColliderFilter || undefined,
      );
      const toi = hit ? (hit.timeOfImpact ?? hit.toi) : Infinity;
      occluded = toi < d - OCCLUDE_SLACK;
    } catch (err) {
      occluded = false;
    }
    return occluded;
  }

  function pick() {
    const P = game.player?.position;
    let best = null;
    let bk = -Infinity;
    for (const e of [...entries.values()]) {
      if (e.spec.frame && clock - e.t > FRAME_TTL) {
        entries.delete(e.owner);
        continue;
      }
      if (!resolve(e.spec.at, _v)) continue;
      const d = P ? _v.distanceTo(P) : 0;
      const k = (e.spec.priority || 0) * 1e6 - d * 10 + e.seq * 1e-6;
      if (k > bk) {
        bk = k;
        best = e;
      }
    }
    return best;
  }

  function update(dt) {
    clock += Math.min(0.1, dt || 0);
    const e = hiddenByUi() ? null : pick();
    why = !e ? (hiddenByUi() ? 'ui' : 'none') : 'on';
    if (!e || !game.camera) {
      layer.classList.remove('on');
      shown = null;
      return;
    }
    resolve(e.spec.at, _v);
    if (shown !== e) {
      shown = e;
      occT = 0;
    }
    if (occludedNow(e, _v)) {
      why = 'occluded';
      layer.classList.remove('on');
      return;
    }
    draw(e);
    if (e.spec.at === 'player' && e.spec.fallback)
      unanchored.add(e.spec.fallback);
    // project, mirror points behind the camera, clamp to the screen edge
    const cam = game.camera;
    cam.updateMatrixWorld?.();
    _p.copy(_v).project(cam);
    let nx = _p.x;
    let ny = _p.y;
    if (_p.z > 1) {
      nx = -nx;
      ny = -ny;
      const m = Math.max(Math.abs(nx), Math.abs(ny), 1e-3);
      nx /= m;
      ny /= m;
    }
    const W = innerWidth;
    const H = innerHeight;
    const off = e.spec.offset || [0, 0];
    // the key circle's center sits on the anchor (first row centered vertically on it for one row)
    let left = ((nx + 1) / 2) * W + off[0] - 18; // the slot's center on the anchor
    let top = ((1 - ny) / 2) * H + off[1] - size.h / 2;
    left = Math.max(EDGE, Math.min(W - size.w - EDGE, left));
    top = Math.max(EDGE, Math.min(H - size.h - EDGE, top));
    layer.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    layer.classList.add('on');
  }

  const api = {
    set,
    clear: (owner) => set(owner, null),
    update,
    parse: parsePrompt,
    get active() {
      return shown && layer.classList.contains('on') ? shown.owner : null;
    },
    get rows() {
      return shown ? shown.spec.rows : null;
    },
    get unanchored() {
      return [...unanchored];
    },
    owners: () => [...entries.keys()],
    get why() {
      return why;
    },
  };
  if (typeof window !== 'undefined') window.__prompts = api;
  return api;
}
