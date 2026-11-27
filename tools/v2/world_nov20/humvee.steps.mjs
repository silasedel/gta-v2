// Humvee (humvee1) load check (Nov 21): load the model through the game's car loader and report the error, if any
export default [
  {
    name: 'load',
    eval: `(async () => { const m = await import('/src/vehicles/glb/glbCar.js'); try { const r = await m.loadCarModel('humvee1'); return JSON.stringify({ ok: !!r, loaded: !!game.vehicles?.fleet?.loaded?.('humvee1'), keys: r ? Object.keys(r) : null }); } catch (e) { return 'ERR ' + String(e && e.stack || e).slice(0, 1500); } })()`,
  },
  {
    name: 'raw',
    eval: `(async () => { try { const G = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js'); const D = await import('/node_modules/three/examples/jsm/loaders/DRACOLoader.js'); const l = new G.GLTFLoader(); const d = new D.DRACOLoader(); d.setDecoderPath('/draco/'); l.setDRACOLoader(d); const g = await l.loadAsync('/assets/vehicles/cars/humvee1.glb'); let n = 0; g.scene.traverse((o) => { if (o.isMesh) n++; }); return 'raw ok meshes ' + n; } catch (e) { return 'RAW ERR ' + String(e && e.stack || e).slice(0, 800); } })()`,
  },
];
