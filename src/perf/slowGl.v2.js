// Diagnostics (Nov 22, agent S): which code makes the main thread wait on the GPU process. Only with ?slowgl=1.
// The app trace showed tasks blocked 100-200 ms in CommandBufferProxyImpl::WaitForToken (timers, promise
// continuations, the frame itself), but a light trace has no JS stacks. Here the WebGL calls that can block (uploads,
// shader / program queries, read-backs) are timed; a call over 8 ms records its JS stack.
//   game.slowGl.top(n)  [[ms total, count, max ms, call, stack], ...] by total time
export const order = 5;

const ON =
  typeof location !== 'undefined' && /[?&]slowgl=1\b/.test(location.search);

const CALLS = [
  'texImage2D',
  'texSubImage2D',
  'texImage3D',
  'texSubImage3D',
  'texStorage2D',
  'compressedTexImage2D',
  'compressedTexSubImage2D',
  'generateMipmap',
  'bufferData',
  'bufferSubData',
  'getProgramParameter',
  'getShaderParameter',
  'getProgramInfoLog',
  'getActiveUniform',
  'getUniformLocation',
  'getAttribLocation',
  'linkProgram',
  'readPixels',
  'getError',
  'finish',
  'clientWaitSync',
  'getBufferSubData',
];

// ?abtrace=1: typed-array / ArrayBuffer allocations of 64 KB and more, by JS stack (bytes and count). Their backing
// stores are external memory: the app trace's long full GCs were "external memory pressure".
const AB =
  typeof location !== 'undefined' && /[?&]abtrace=1\b/.test(location.search);

function shortStack(skip) {
  return (new Error().stack || '')
    .split('\n')
    .slice(skip, skip + 6)
    .map((l) =>
      l
        .trim()
        .replace(/^at /, '')
        .replace(/\(?[a-z]+:\/\/[^/]+\//, '')
        .replace(/\?[^:)]*/, ''),
    )
    .join(' < ');
}

function traceAllocations(game) {
  const by = new Map();
  const stats = { bytes: 0, n: 0, t0: performance.now() };
  const note = (bytes) => {
    if (!(bytes >= 65536)) {
      return;
    }
    const k = shortStack(4).split(' < ').slice(0, 3).join(' < ');
    const e = by.get(k) || [0, 0, k];
    e[0] += bytes;
    e[1]++;
    by.set(k, e);
    stats.bytes += bytes;
    stats.n++;
  };
  const AB0 = globalThis.ArrayBuffer;
  const names = [
    'Float32Array',
    'Float64Array',
    'Uint32Array',
    'Int32Array',
    'Uint16Array',
    'Int16Array',
    'Uint8Array',
    'Int8Array',
    'Uint8ClampedArray',
  ];
  for (const name of names) {
    const C = globalThis[name];
    const W = class extends C {
      // arrays made before the swap (and by three.js's own references) still pass instanceof checks
      static [Symbol.hasInstance](x) {
        return x instanceof C;
      }
      constructor(...a) {
        super(...a);
        // a view on an existing buffer allocates nothing
        if (
          !(a[0] instanceof AB0) &&
          !(
            typeof SharedArrayBuffer !== 'undefined' &&
            a[0] instanceof SharedArrayBuffer
          )
        ) {
          note(this.byteLength);
        }
      }
    };
    Object.defineProperty(W, 'name', { value: name });
    globalThis[name] = W;
  }
  const ABW = class extends AB0 {
    static [Symbol.hasInstance](x) {
      return x instanceof AB0;
    }
    constructor(...a) {
      super(...a);
      note(this.byteLength);
    }
  };
  Object.defineProperty(ABW, 'name', { value: 'ArrayBuffer' });
  globalThis.ArrayBuffer = ABW;
  game.abTrace = {
    stats,
    top: (n = 20) =>
      [...by.values()]
        .sort((x, y) => y[0] - x[0])
        .slice(0, n)
        .map((e) => [Math.round(e[0] / 1048576), e[1], e[2]]),
  };
}

export function initV2(game) {
  if (AB) {
    traceAllocations(game);
  }
  if (!ON) {
    return;
  }
  const gl = game.renderer?.getContext?.();
  if (!gl) {
    return;
  }
  const byStack = new Map();
  const stats = { slow: 0, slowMs: 0 };
  for (const name of CALLS) {
    const f = gl[name];
    if (typeof f !== 'function') {
      continue;
    }
    gl[name] = function (...a) {
      const t0 = performance.now();
      const r = f.apply(gl, a);
      const ms = performance.now() - t0;
      if (ms > 8) {
        const stack = (new Error().stack || '')
          .split('\n')
          .slice(2, 9)
          .map((l) =>
            l
              .trim()
              .replace(/^at /, '')
              .replace(/\(?[a-z]+:\/\/[^/]+\//, '')
              .replace(/\?[^:)]*/, ''),
          )
          .join(' < ');
        // uploads: the size class too (which buffers / textures are the slow ones)
        let size = '';
        if (name === 'bufferData' && a[1] && a[1].byteLength !== undefined) {
          size = ' ' + (a[1].byteLength >> 20) + 'MB';
        }
        const key = name + size + ' ' + stack;
        const e = byStack.get(key) || [0, 0, 0, name + size, stack];
        e[0] += ms;
        e[1]++;
        e[2] = Math.max(e[2], ms);
        byStack.set(key, e);
        stats.slow++;
        stats.slowMs += ms;
      }
      return r;
    };
  }
  game.slowGl = {
    stats,
    top: (n = 15) =>
      [...byStack.values()]
        .sort((x, y) => y[0] - x[0])
        .slice(0, n)
        .map((e) => [Math.round(e[0]), e[1], Math.round(e[2]), e[3], e[4]]),
  };
}
