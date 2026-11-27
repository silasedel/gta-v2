// Hotwire (user, Nov 20): after breaking into a locked car that isn't yours, the engine has to be wired before it runs.
// Hold H for about 2 s: a small "HOTWIRE" bar fills while H is held and drains back if it is let go early; when it is full
// the car is wired. Keyboard only, so it works on a trackpad. Skill: every successful hotwire shortens the hold a little
// (down to about 1.2 s). While wiring, H is taken by the hotwire (no horn, no honk reactions).
// No per-frame cost when idle: the loop runs only while a hotwire is active. ?hotwire=0 = engine starts at once.
//   const hw = createHotwire(game); hw.start(vehicle, onDone) -> true if a hotwire started; hw.cancel(); hw.active
const CSS = `
.sl-hw{position:fixed;left:50%;bottom:16%;transform:translateX(-50%) translateY(12px);width:min(360px,72vw);padding:12px 16px 14px;
 border-radius:14px;background:linear-gradient(180deg,rgba(14,16,20,.86),rgba(8,9,12,.92));
 box-shadow:0 12px 40px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.06);color:#f2efe8;
 font:600 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.06em;opacity:0;
 transition:opacity .18s,transform .18s;z-index:60;pointer-events:none}
.sl-hw.on{opacity:1;transform:translateX(-50%) translateY(0)}
.sl-hw .hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:9px;text-transform:uppercase;font-size:12px;color:#cfc8ba}
.sl-hw .hd b{color:var(--sl-accent,#b98cff);font-weight:800;letter-spacing:.16em}
.sl-hw .track{position:relative;height:12px;border-radius:6px;overflow:hidden;background:#1b1e24;
 box-shadow:inset 0 2px 5px rgba(0,0,0,.6),inset 0 0 0 1px rgba(255,255,255,.06)}
.sl-hw .fill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:6px;
 background:linear-gradient(90deg,#7d4dff,#b98cff 70%,#efe2ff);box-shadow:0 0 14px rgba(185,140,255,.55)}
.sl-hw .ft{display:flex;justify-content:space-between;margin-top:9px;font-size:12px;color:#a9a397;font-weight:600;letter-spacing:.04em}
.sl-hw kbd{display:inline-block;min-width:18px;padding:1px 6px;margin-right:6px;border-radius:5px;background:#f2efe8;color:#111;
 font:800 12px system-ui;text-align:center}
.sl-hw.ok .hd b{color:#7dff9a}
.sl-hw.ok .fill{background:linear-gradient(90deg,#3ccf6e,#7dff9a)}
`;
const SKILL_KEY = 'southline.hotwireSkill';
const HOLD_S = 2; // the user's 2 seconds
const HOLD_MIN_S = 1.2; // fastest, after practice
const SKILL_STEP_S = 0.1; // each successful hotwire shaves this much off
const DRAIN = 1.5; // let go early: the bar drains this many times faster than it fills
const OFF =
  typeof location !== 'undefined' && /[?&]hotwire=0\b/.test(location.search);

export function createHotwire(game) {
  let el = null;
  let st = null;
  let raf = 0;
  let last = 0;
  const skill = () => {
    try {
      return Math.max(0, +(localStorage.getItem(SKILL_KEY) || 0));
    } catch (e) {
      return 0;
    }
  };
  const addSkill = () => {
    try {
      localStorage.setItem(SKILL_KEY, String(skill() + 1));
    } catch (e) {
      /* private mode */
    }
  };
  function mount() {
    if (el) return el;
    if (!document.getElementById('sl-hw-css')) {
      const s = document.createElement('style');
      s.id = 'sl-hw-css';
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    el = document.createElement('div');
    el.className = 'sl-hw';
    el.innerHTML = `<div class="hd"><b>Hotwire</b><span class="pct">0%</span></div>
      <div class="track"><div class="fill"></div></div>
      <div class="ft"><span><kbd>H</kbd>hold to hotwire</span><span class="hint"></span></div>`;
    document.body.appendChild(el);
    return el;
  }
  function sfx(name, vol = 0.5) {
    try {
      game.audio?.play?.(name, {
        position: st?.v?.mesh?.position?.clone?.(),
        volume: vol,
      });
    } catch (e) {
      /* optional */
    }
  }
  // world prompt (user, Nov 21): "H Hotwire" on the steering column with a progress ring around the key; the old
  // bottom panel only shows when the world-prompt layer is missing (tools without the HUD)
  function columnPoint(v) {
    try {
      const t = v.body.translation();
      const r = v.body.rotation();
      const W = v.spec?.W || 1.9;
      const L = v.spec?.L || 4.6;
      // driver side (+X local), a little ahead of the seat, at dash height
      const lx = W / 2 - 0.55;
      const ly = 0.45;
      const lz = L * 0.12;
      // rotate (lx, ly, lz) by the body quaternion: v + 2w(q x v) + 2 q x (q x v)
      const cx = r.y * lz - r.z * ly;
      const cy = r.z * lx - r.x * lz;
      const cz = r.x * ly - r.y * lx;
      const dx = r.y * cz - r.z * cy;
      const dy = r.z * cx - r.x * cz;
      const dz = r.x * cy - r.y * cx;
      return {
        x: t.x + lx + 2 * (r.w * cx + dx),
        y: t.y + ly + 2 * (r.w * cy + dy),
        z: t.z + lz + 2 * (r.w * cz + dz),
      };
    } catch (e) {
      return v.position || 'player';
    }
  }
  function worldPrompt(k, done) {
    const v = st?.v;
    game.prompts.set('hotwire', {
      at: () => (v ? columnPoint(v) : 'player'),
      rows: [{ key: 'H', label: done ? 'Wired' : 'Hotwire', hold: k, done }],
      priority: 5,
      occlude: false,
    });
  }
  function draw() {
    const k = Math.min(1, st.k);
    if (game.prompts) {
      worldPrompt(k, false);
      return;
    }
    el.querySelector('.fill').style.width = k * 100 + '%';
    el.querySelector('.pct').textContent = Math.round(k * 100) + '%';
  }
  function finish(ok) {
    const s = st;
    st = null;
    game.hotwiring = false;
    cancelAnimationFrame(raf);
    raf = 0;
    removeEventListener('keydown', onDown, true);
    removeEventListener('keyup', onUp, true);
    removeEventListener('blur', onBlur);
    if (game.prompts) {
      if (ok) {
        game.prompts.set('hotwire', {
          at: columnPoint(s.v),
          rows: [{ key: 'H', label: 'Wired', hold: 1, done: true }],
          priority: 5,
          occlude: false,
        });
      }
      setTimeout(() => !st && game.prompts.set('hotwire', null), ok ? 420 : 0);
    } else if (el) {
      if (ok) el.classList.add('ok');
      setTimeout(() => el && el.classList.remove('on', 'ok'), ok ? 420 : 0);
    }
    if (ok) addSkill();
    s?.done?.(ok);
  }
  // H belongs to the hotwire while it runs: stop it here (window, capture) so the horn and honk reactions never see it
  function onDown(e) {
    if (!st || e.code !== 'KeyH') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!st.held) {
      st.held = true;
      sfx('spark', 0.35);
    }
  }
  function onUp(e) {
    if (st && e.code === 'KeyH') st.held = false;
  }
  function onBlur() {
    if (st) st.held = false;
  }
  function loop(t) {
    if (!st) return;
    const dt = Math.min(0.25, (t - (last || t)) / 1000); // real time, so a low frame rate does not stretch the 2 s
    last = t;
    const P = game.player?.state;
    if (!P?.inVehicle || P.vehicle !== st.v || st.v.disabled) {
      finish(false);
      return;
    }
    if (!game.ui?.paused) {
      if (st.held) {
        const k0 = st.k;
        st.k += dt / st.hold;
        // a quarter of the way in, the starter turns over but the engine does not catch yet (vehicles:crank_fail)
        if (k0 < 0.25 && st.k >= 0.25) sfx('crank_fail', 0.6);
        st.spark -= dt;
        if (st.spark <= 0) {
          st.spark = 0.35 + Math.random() * 0.25;
          sfx('spark', 0.25);
        }
      } else st.k = Math.max(0, st.k - (dt / st.hold) * DRAIN);
      draw();
      if (st.k >= 1) {
        finish(true);
        return;
      }
    }
    raf = requestAnimationFrame(loop);
  }
  const api = {
    get active() {
      return !!st;
    },
    start(v, done) {
      if (OFF || st || typeof document === 'undefined') return false;
      mount();
      el.classList.remove('ok');
      const hold = Math.max(HOLD_MIN_S, HOLD_S - skill() * SKILL_STEP_S);
      st = { v, done, k: 0, held: false, hold, spark: 0 };
      game.hotwiring = true;
      draw();
      el.querySelector('.hint').textContent =
        hold < HOLD_S - 0.01 ? `${hold.toFixed(1)} s` : '2 s';
      if (!game.prompts) el.classList.add('on');
      addEventListener('keydown', onDown, true);
      addEventListener('keyup', onUp, true);
      addEventListener('blur', onBlur);
      last = 0;
      raf = requestAnimationFrame(loop);
      return true;
    },
    cancel() {
      if (st) finish(false);
    },
  };
  return api;
}
