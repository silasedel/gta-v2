// Cash stash (user, Nov 21): money Nico keeps at home instead of on him. Cash on hand can be lost (the hospital bill
// and the police take only what he carries, src/systems/money.js onDeath / onArrest); cash in the stash is safe. Today
// the stash is the floor safe under the boards in Nico's bedroom (src/world/props/floorSafe.js); any later safe can
// share it, like GTA's one safehouse stash.
//
// API (game.stash, made on first use by getStash):
//   cash                    dollars in the stash
//   deposit(dollars | 'all') -> { ok, amount, reason }   from cash on hand into the stash
//   withdraw(dollars | 'all') -> { ok, amount, reason }  from the stash into cash on hand
//   locked()                -> reason string while the stash cannot change ('dev'), else null
//   toSave() / fromSave(d)  the 'stash' save slice (registered by src/story/freeRoam.js)
// Dev mode never touches the stash: it is read-only while dev mode is on (dev mode puts the cash on hand back when
// it goes off, so a deposit made in dev mode would duplicate money), and saves are refused in dev mode anyway.
// Events: 'stash' { action: 'deposit' | 'withdraw', amount, stash, cash }.

const MAX_STASH = 10_000_000; // dollars: a sanity cap, far above anything the game pays

export function getStash(game) {
  if (game.stash) return game.stash;
  let cents = 0;
  let hotCents = 0; // of which crime money (it stays hot: the police still seize it once it is back on him)
  const wallet = () => game.wallet || game.systems?.wallet || null;
  const onHand = () => {
    const w = wallet();
    return Number(w ? w.cash : game.player?.money) || 0;
  };
  const toCents = (d) => Math.round(Number(d) * 100);

  function locked() {
    if (game.dev?.on) return 'dev';
    return null;
  }
  // move dollars (+ into the stash, - out of it) through the wallet's internal transfer; returns { amount, hot }
  // with amount > 0 for what went in or came out
  function move(dollars, hot = 0) {
    const w = wallet();
    if (w?.moveCash) {
      const r = w.moveCash(-dollars, 'Floor safe', { hot });
      return { amount: Math.abs(r.amount), hot: r.hot };
    }
    // no core systems (a test page): plain player money
    const P = game.player;
    P.money = Math.max(0, (Number(P.money) || 0) - dollars);
    return { amount: Math.abs(dollars), hot: 0 };
  }
  function amountOf(v, max) {
    if (v === 'all') return max;
    const n = Math.floor(Number(v) * 100) / 100;
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
  }
  function report(action, amount) {
    game.emit?.('stash', {
      action,
      amount,
      stash: cents / 100,
      cash: onHand(),
    });
  }

  const S = {
    get cash() {
      return cents / 100;
    },
    locked,
    deposit(v) {
      if (locked()) return { ok: false, amount: 0, reason: locked() };
      const room = MAX_STASH - cents / 100;
      const want = amountOf(v, Math.min(onHand(), room));
      if (!(want > 0))
        return {
          ok: false,
          amount: 0,
          reason: onHand() > 0 ? 'bad_amount' : 'no_cash',
        };
      const r = move(want);
      cents += toCents(r.amount);
      hotCents += toCents(r.hot);
      report('deposit', r.amount);
      return { ok: r.amount > 0, amount: r.amount };
    },
    withdraw(v) {
      if (locked()) return { ok: false, amount: 0, reason: locked() };
      const want = amountOf(v, cents / 100);
      if (!(want > 0))
        return {
          ok: false,
          amount: 0,
          reason: cents > 0 ? 'bad_amount' : 'empty',
        };
      // the crime money comes out in proportion
      const hot =
        cents > 0 ? Math.round((hotCents * toCents(want)) / cents) / 100 : 0;
      const r = move(-want, hot);
      cents -= toCents(r.amount);
      hotCents = Math.max(0, hotCents - toCents(r.hot));
      report('withdraw', r.amount);
      return { ok: r.amount > 0, amount: r.amount };
    },
    toSave() {
      return { v: 1, cents, hotCents };
    },
    fromSave(d) {
      const c = Math.round(Number(d?.cents));
      cents = Number.isFinite(c) && c > 0 ? Math.min(c, MAX_STASH * 100) : 0;
      const h = Math.round(Number(d?.hotCents));
      hotCents = Number.isFinite(h) && h > 0 ? Math.min(h, cents) : 0;
    },
  };
  game.stash = S;
  return S;
}
