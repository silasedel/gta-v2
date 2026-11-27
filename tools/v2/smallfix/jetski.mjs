#!/usr/bin/env node
// Small fixes Nov 21, item 4: buy a jet ski at a rental stand. Opens the stand's menu (shot), buys a ski, rides it a
// little, checks the owned-vehicle record, the save slice, put-away / stream-back when far, and a save -> load round trip.
//   node tools/v2/smallfix/jetski.mjs --tag before|after [--q jetskibuy=0] [--site sobe]
import fs from 'node:fs';
import { withBrowser, startGame } from '../browser.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const TAG = arg('tag', 'probe');
const SITE = arg('site', 'sobe');
const Q = arg('q', '');
const OUT = 'docs/v2/shots/smallfix_nov21';
fs.mkdirSync(OUT, { recursive: true });
const rep = { tag: TAG, site: SITE, steps: {} };

await withBrowser({ width: 1280, height: 720, maxSeconds: 1200 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (Q ? '&' + Q : ''));
  await startGame(b);
  await b.eval(
    '(() => { game.timeExternal = true; game.timeOfDay = 11; return 1; })()',
  );
  const tele = (x, z) =>
    b.eval(
      `(async () => { const P = game.player; const c = game.city;
      const y = Math.max(c.groundHeightAt(${x}, ${z}), c.seaLevel) + 1.2;
      game.teleport(${x}, y, ${z}, P.heading);
      for (let i = 0; i < 120; i++) { if (!c.collidersReadyAt || c.collidersReadyAt(${x}, ${z})) break;
        await new Promise((r) => setTimeout(r, 250)); } return 1; })()`,
      120000,
    );
  const geo = JSON.parse(
    await b.eval(
      `JSON.stringify(game.jetskiRentals.locate('${SITE}'))`,
      60000,
    ),
  );
  rep.geo = geo;
  await tele(geo.stand.x, geo.stand.z);
  await b.sleep(8000);
  // money for the purchase
  await b.eval(
    `(() => { try { game.wallet.earn(20000, { category: 'test', memo: 'test funds', method: 'cash' }); } catch (e) { game.player.money = (game.player.money || 0) + 20000; } return 1; })()`,
  );
  // stand at the counter, face the attendant, press E
  const S = JSON.parse(
    await b.eval(`(() => { const S = game.jetskiRentals.sites.find((s) => s.def.id === '${SITE}');
      return JSON.stringify({ talk: S.talkPos, att: S.attPos, skis: S.skis.filter((k) => k.b).length }); })()`),
  );
  rep.steps.skisAtStand = S.skis;
  await b.eval(`(() => { const P = game.player; const t = ${JSON.stringify(S.talk)}; const y = ${S.att.y} - 0.1;
    P.body.setTranslation({ x: t.x, y: y + 0.9, z: t.z }, true); P.position.set(t.x, y + 0.9, t.z); return 1; })()`);
  await b.sleep(1500);
  await b.eval(`(() => { const a = ${JSON.stringify(S.att)}; const t = ${JSON.stringify(S.talk)};
    game.cameraOverride = (dt, cam) => { const dx = t.x - a.x, dz = t.z - a.z, l = Math.hypot(dx, dz) || 1;
      cam.position.set(t.x + dx / l * 3.2 + dz / l * 1.6, a.y + 1.4, t.z + dz / l * 3.2 - dx / l * 1.6);
      cam.lookAt(a.x, a.y + 0.6, a.z); return true; }; return 1; })()`);
  await b.key('KeyE', true, 'e');
  await b.sleep(120);
  await b.key('KeyE', false, 'e');
  await b.sleep(1500);
  rep.steps.menu = await b.eval(
    `(() => { const el = [...document.querySelectorAll('div,section')].find((d) => /Jet ski rentals|Watersports/.test(d.textContent || '') && d.offsetParent && d.querySelector('button, .opt, .row')); return el ? el.innerText.slice(0, 600) : null; })()`,
  );
  await b.screenshot(`${OUT}/jetski_menu_${TAG}.jpg`, { format: 'jpeg' });
  if (TAG === 'before') {
    rep.steps.hasBuy = /Buy one/.test(rep.steps.menu || '');
    return;
  }
  await b.key('Escape', true, 'Escape');
  await b.key('Escape', false, 'Escape');
  await b.eval(
    '(() => { try { game.ui?.panel?.hide?.(); } catch (e) {} return 1; })()',
  );
  const cash0 = await b.eval('game.wallet?.cash ?? game.player.money');
  const bought = await b.eval(
    `(() => { const r = game.jetskiRentals.buy('${SITE}'); return JSON.stringify(r ? { id: r.id, kind: r.kind, how: r.how, value: r.value, name: r.name, modelKey: r.modelKey } : null); })()`,
  );
  rep.steps.record = JSON.parse(bought);
  rep.steps.cashSpent = cash0 - (await b.eval('game.wallet?.cash ?? game.player.money'));
  rep.steps.bank = await b.eval(
    'JSON.stringify(game.wallet?.ledger?.slice?.(-2) ?? null)',
  );
  await b.sleep(1000);
  // ride it away from the stand
  const id = rep.steps.record?.id;
  await b.eval(
    `(() => { const v = game.garage.liveOf('${id}'); game.enterVehicle(v); return 1; })()`,
  );
  await b.sleep(1500);
  await b.eval(`(() => { game.cameraOverride = (dt, cam) => { const v = game.player.state.vehicle; if (!v) return false;
    const t = v.body.translation(); const h = v.heading || 0; cam.position.set(t.x - Math.sin(h) * 6 + 2, t.y + 2.4, t.z - Math.cos(h) * 6);
    cam.lookAt(t.x, t.y + 0.6, t.z); return true; }; return 1; })()`);
  await b.key('KeyW', true);
  await b.sleep(4000);
  await b.screenshot(`${OUT}/jetski_owned_ride_${TAG}.jpg`, {
    format: 'jpeg',
  });
  await b.key('KeyW', false);
  await b.sleep(2500);
  await b.eval('(() => { game.exitVehicle(); return 1; })()');
  await b.sleep(2500);
  rep.steps.afterRide = JSON.parse(
    await b.eval(
      `(() => { const r = game.garage.get('${id}'); const v = game.garage.liveOf('${id}'); return JSON.stringify({ loc: r.location, live: !!v, stillRentalSite: v?.rentalSite ?? null, standSkis: game.jetskiRentals.sites.find((s) => s.def.id === '${SITE}').skis.filter((k) => k.b).length }); })()`,
    ),
  );
  // save: the property slice holds the record
  await b.eval('game.save.save().then(() => 1)', 60000);
  rep.steps.saveSlice = await b.eval(
    `(() => { const s = game.save; const p = JSON.stringify(s.lastBody || null); return s.lastError || 'saved ' + (s.lastSavedAt || ''); })()`,
  );
  rep.steps.inRegistry = await b.eval(
    `game.garage.records.filter((r) => r.kind === 'jetski').length`,
  );
  // far away: put away; back: streams in again where it was left
  const loc = rep.steps.afterRide.loc.pos;
  await tele(loc[0] + 420, loc[2]);
  await b.sleep(4000);
  rep.steps.farLive = await b.eval(`!!game.garage.liveOf('${id}')`);
  await b.eval(
    '(() => { game.cameraOverride = null; return 1; })()',
  );
  console.log('before load', JSON.stringify(rep.steps), JSON.stringify(b.errors.slice(0, 8)));
  // reload the save in place: the record survives and the ski comes back near the player
  await b.eval(
    `(async () => { await game.save.load(game.save.slot); return 1; })()`,
    120000,
  );
  await b.sleep(3000);
  rep.steps.afterLoad = await b.eval(
    `JSON.stringify(game.garage.records.filter((r) => r.kind === 'jetski').map((r) => ({ id: r.id, how: r.how, loc: r.location.kind, pos: r.location.pos })))`,
  );
  await tele(loc[0] - 14, loc[2] - 14);
  await b.sleep(5000);
  rep.steps.backLive = await b.eval(
    `(() => { const r = game.garage.records.find((q) => q.kind === 'jetski'); const v = r && game.garage.liveOf(r.id); if (!v) return null; const t = v.body.translation(); return JSON.stringify({ x: +t.x.toFixed(1), z: +t.z.toFixed(1), skinned: !!v.visual }); })()`,
  );
  await b.eval(`(() => { const r = game.garage.records.find((q) => q.kind === 'jetski'); const v = game.garage.liveOf(r.id); const t = v.body.translation();
    game.cameraOverride = (dt, cam) => { cam.position.set(t.x + 5, t.y + 3, t.z + 5); cam.lookAt(t.x, t.y + 0.4, t.z); return true; }; return 1; })()`);
  await b.sleep(1500);
  await b.screenshot(`${OUT}/jetski_owned_back_${TAG}.jpg`, {
    format: 'jpeg',
  });
  rep.errors = [...new Set(b.errors)].slice(0, 20);
});
fs.writeFileSync(`${OUT}/jetski_${TAG}.json`, JSON.stringify(rep, null, 1));
console.log(JSON.stringify(rep, null, 1));
