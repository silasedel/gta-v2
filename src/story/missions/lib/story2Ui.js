// Overlays for the story after the intro (story2.* missions): a dialogue answer while talking face to face (plan
// section 6d) and the counter of Ironpine Guns (a short weapon list with prices), both drawn as the talk wheel.
// Keyboard (1-5, arrows, Enter), mouse and pad. Choices that are actions (ram or tail, fence or van) are not asked
// here: the missions read what the player does.
//
//   const key = await choose(ctx, { title, options: [{ key: 'lean', label, hint }] })
//   const items = await gunCounter(ctx, { stock, discount })     -> the ids bought (may be empty)
//
// While a card is open, ctx.story.choiceOpen = { options, pick(key) } so the dev auto-play can answer it.

// Drawn as the dialogue wheel of talking to people (src/npc/talk.js .npcWheel): the person and the line in the
// middle, the answers around it, low on the screen under the two faces (Nov 22: no center-screen menu card).
const CSS = `
.s2-card{position:fixed;left:50%;top:66%;width:0;height:0;z-index:66;opacity:0;transition:opacity .2s;
  pointer-events:none;font:600 14px/1.25 var(--ps-sans,system-ui,sans-serif);color:#f4f1ea}
.s2-card.on{opacity:1}
.s2-hub{position:absolute;left:0;top:0;transform:translate(-50%,-50%);padding:10px 16px;border-radius:16px;
  background:rgba(250,248,242,.94);color:#1d1d1f;text-align:center;max-width:300px;width:max-content}
.s2-hub b{display:block;font-weight:700;font-size:14px}
.s2-hub small{display:block;margin-top:2px;font-weight:500;font-size:12px;opacity:.7}
.s2-opt{position:absolute;transform:translate(-50%,-50%);padding:8px 13px;border-radius:16px;cursor:pointer;
  pointer-events:auto;background:rgba(18,20,24,.82);border:1px solid rgba(255,255,255,.18);white-space:nowrap;
  transition:background .12s,transform .12s}
.s2-opt.cur,.s2-opt:hover{background:rgba(40,36,30,.92);border-color:#ffcf6e;transform:translate(-50%,-50%) scale(1.04)}
.s2-opt i{font-style:normal;color:#ffcf6e;margin-right:7px}
.s2-opt small{display:block;margin-top:2px;font-weight:500;font-size:12px;color:rgba(255,255,255,.65);
  white-space:normal;max-width:240px}
.s2-opt em{font-style:normal;font-weight:700;color:#9fe0a8;margin-left:8px}
.s2-opt.off{opacity:.45}
.s2-foot{position:absolute;left:0;top:58px;transform:translateX(-50%);display:flex;gap:16px;white-space:nowrap;
  font-size:12px;color:rgba(255,255,255,.75);text-shadow:0 1px 3px #000}
`;

function ensureStyle() {
  if (document.getElementById('s2-ui-css')) return;
  const st = document.createElement('style');
  st.id = 's2-ui-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

// The game knows a card is open (the card takes the number keys, the arrows and Enter)
function holdPlayer(game, on) {
  if (game.ui) game.ui.storyCard = on;
}

// One list card. rows: [{ key, label, hint, off }]. onPick(row) returns true to close the card.
function listCard(ctx, { kicker, title, rows, foot, onPick, onCancel }) {
  ensureStyle();
  const game = ctx.game;
  const el = document.createElement('div');
  el.className = 's2-card';
  let cur = Math.max(
    0,
    rows.findIndex((r) => !r.off),
  );
  function render() {
    // the answers on an ellipse round the hub, the first one at the top, as on the talk wheel
    const R = rows.length > 4 ? 200 : 170;
    const opts = rows
      .map((r, i) => {
        const a = -Math.PI / 2 + (i / rows.length) * Math.PI * 2;
        const x = Math.cos(a) * R * 1.35;
        const y = Math.sin(a) * R * 0.62;
        const cls = `s2-opt${i === cur ? ' cur' : ''}${r.off ? ' off' : ''}`;
        const hint = r.hint && i === cur ? `<small>${esc(r.hint)}</small>` : '';
        const price = r.price ? `<em>${esc(r.price)}</em>` : '';
        return `<div class="${cls}" data-i="${i}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">
          <i>${i + 1}</i>${esc(r.label)}${price}${hint}</div>`;
      })
      .join('');
    el.innerHTML = `<div class="s2-hub"><b>${esc(title)}</b>${kicker ? `<small>${esc(kicker)}</small>` : ''}</div>${opts}${
      foot ? `<div class="s2-foot">${foot}</div>` : ''
    }`;
  }
  render();
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  holdPlayer(game, true);

  return new Promise((resolve) => {
    let done = false;
    function close(value) {
      if (done) return;
      done = true;
      removeEventListener('keydown', onKey, true);
      clearInterval(padT);
      el.classList.remove('on');
      setTimeout(() => el.remove(), 300);
      holdPlayer(game, false);
      if (ctx.story.choiceOpen === api) ctx.story.choiceOpen = null;
      resolve(value);
    }
    function pick(i) {
      const r = rows[i];
      if (!r || r.off) return;
      const res = onPick(r, i, render);
      if (res !== false) close(res === true ? r.key : res);
    }
    function onKey(e) {
      const n = Number(e.key);
      if (n >= 1 && n <= rows.length) pick(n - 1);
      else if (e.code === 'ArrowDown') cur = (cur + 1) % rows.length;
      else if (e.code === 'ArrowUp')
        cur = (cur + rows.length - 1) % rows.length;
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') pick(cur);
      else if (e.code === 'Escape' && onCancel) close(onCancel());
      else return;
      e.preventDefault();
      e.stopPropagation();
      render();
    }
    addEventListener('keydown', onKey, true);
    el.addEventListener('click', (e) => {
      const o = e.target.closest('.s2-opt');
      if (o) pick(Number(o.dataset.i));
    });
    // controller: d-pad moves, A picks (polled: the game reads the pad the same way)
    let padPrev = {};
    const padT = setInterval(() => {
      const pad = navigator.getGamepads?.()?.[0];
      if (!pad) return;
      const b = (i) => !!pad.buttons[i]?.pressed;
      const now = { a: b(0), up: b(12), down: b(13) };
      if (now.down && !padPrev.down) cur = (cur + 1) % rows.length;
      if (now.up && !padPrev.up) cur = (cur + rows.length - 1) % rows.length;
      if (now.a && !padPrev.a) pick(cur);
      if (now.up !== padPrev.up || now.down !== padPrev.down) render();
      padPrev = now;
    }, 60);
    const api = {
      rows,
      pick: (key) => pick(rows.findIndex((r) => r.key === key)),
      close,
    };
    ctx.story.choiceOpen = api;
    ctx.track(api, () => close(null));
  });
}

// A decision: resolves with the key of the option taken
export function choose(ctx, { kicker = '', title, options }) {
  ctx.game.emit?.('story:choice', {
    mission: ctx.mission?.id,
    title,
    options: options.map((o) => o.key),
  });
  return listCard(ctx, {
    kicker,
    title,
    rows: options,
    onPick: () => true,
  }).then((key) => {
    if (key) ctx.game.emit?.('story:chose', { mission: ctx.mission?.id, key });
    return key;
  });
}

// The Ironpine counter: pick what to buy (each pays from the wallet), then Done. stock rows:
// { key: weapon id, label, hint, price, ammo }. discount 0..1 comes off every price.
export function gunCounter(ctx, { title, stock, discount = 0 }) {
  const game = ctx.game;
  const bought = [];
  const price = (r) => Math.round(r.price * (1 - discount));
  const rows = stock.map((r) => ({
    ...r,
    price: `$${price(r).toLocaleString('en-US')}`,
  }));
  rows.push({ key: 'done', label: 'Done', hint: 'Leave the counter' });
  const cash = () =>
    `Cash $${Math.floor(game.wallet?.cash ?? 0).toLocaleString('en-US')}`;
  return listCard(ctx, {
    kicker: 'Ironpine Guns & Range',
    title,
    rows,
    foot: `<span>${cash()}</span><span>${discount ? `${Math.round(discount * 100)}% off` : 'Sticker price'}</span>`,
    onPick(r, i, render) {
      if (r.key === 'done') return bought;
      const cost = price(stock[i]);
      const paid = game.wallet?.pay?.(cost, {
        category: 'weapons',
        memo: stock[i].label,
        to: 'Ironpine Guns',
      });
      if (paid && paid.ok === false) {
        game.hud?.notify?.('Not enough cash.', 2000);
        return false;
      }
      try {
        game.weapons?.give?.(r.key, stock[i].ammo ?? 60);
      } catch (e) {
        console.warn('[story2] give weapon', e);
      }
      bought.push(r.key);
      rows[i] = { ...rows[i], off: true, hint: 'Bought' };
      game.audio?.play?.('register');
      game.emit?.('purchase', {
        item: r.key,
        price: cost,
        store: 'Ironpine Guns',
      });
      render();
      return false;
    },
    onCancel: () => bought,
  });
}
