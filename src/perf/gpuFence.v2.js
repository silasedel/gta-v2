// Overnight 60 fps (Nov 22, agent S): a GPU back-pressure signal for work done between frames.
// Chrome trace of a downtown drive in the Mac app: the long frames with little JS work were timer tasks (the background
// texture upload of render/precompile.v2.js) blocked 60-190 ms in CommandBufferProxyImpl::WaitForToken. A big texture
// goes to the GPU process through the shared transfer buffer in chunks, and each chunk waits until the GPU process has
// worked through everything queued before it: the whole last frame plus its SwapBuffers, which waits for the GPU
// (IOSurfaceImageBacking::WaitForCommandsToBeScheduled). The upload then holds the main thread for one or two frames.
// A WebGL2 fence goes into the command stream after a rendered frame. game.gpuFence.ready() is true once the GPU has
// caught up to within one frame (the status is read from Chrome's cache: never a round trip), so background uploads run only
// when the queue is empty and their chunks pass straight through.
//   game.gpuFence.ready()  true when the GPU is at most one frame behind (true when fences are unavailable)
//   game.gpuFence.idle(ms) a promise: resolves when ready(), or after ms (default 500)
//   game.gpuFence.stats    { frames, signaled }
// ?gpufence=0 = old (ready() is always true).
export const order = 935; // before render/precompile.v2.js (940), which reads game.gpuFence at init

const OFF =
  typeof location !== 'undefined' && /[?&]gpufence=0\b/.test(location.search);

export function initV2(game) {
  const stats = { frames: 0, signaled: 0 };
  const api = { ready: () => true, stats };
  // await game.gpuFence.idle(maxMs): resolves once ready() (polled every 8 ms between frames), or after maxMs
  api.idle = (maxMs = 500) =>
    new Promise((resolve) => {
      const t0 = performance.now();
      const check = () => {
        if (api.ready() || performance.now() - t0 > maxMs) {
          resolve();
        } else {
          setTimeout(check, 8);
        }
      };
      check();
    });
  game.gpuFence = api;
  const gl = game.renderer?.getContext?.();
  const post = game.post;
  if (OFF || !gl || !gl.fenceSync || !post?.render) {
    return;
  }
  // One fence at a time: Chrome updates a fence's status only after a GPU round trip and a return to the event loop, so
  // a fence replaced every frame never reads as signaled. A fence lives until it signals; it then means "caught up" if at
  // most one frame was rendered after it (otherwise it is dropped and the next frame places a fresh one).
  let fence = null;
  let fenceFrame = 0;
  const render0 = post.render;
  post.render = function (...a) {
    const r = render0.apply(this, a);
    stats.frames++;
    if (!fence) {
      try {
        fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        fenceFrame = stats.frames;
      } catch (e) {
        fence = null;
      }
    }
    return r;
  };
  api.ready = () => {
    if (!fence) {
      // dropped after a signal and no frame since: the GPU is still idle
      return fenceFrame === stats.frames;
    }
    let done = true;
    try {
      done = gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
    } catch (e) {
      done = true;
    }
    if (!done) {
      return false;
    }
    try {
      gl.deleteSync(fence);
    } catch (e) {
      /* lost context */
    }
    fence = null;
    stats.signaled++;
    // signaled: the GPU is at most the frames rendered since this fence behind (usually one)
    return stats.frames - fenceFrame <= 1;
  };
}
