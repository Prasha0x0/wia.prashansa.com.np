// Asks for a graphics card in a worker. Without a card the answer can take a second, and the page must not wait for it.
export type Probe = 'yes' | 'no' | 'unknown';
const scope = self as unknown as { onmessage: (() => void) | null; postMessage(answer: Probe): void };

scope.onmessage = () => {
  let answer: Probe = 'unknown';
  let refused = false;
  try {
    const canvas = new OffscreenCanvas(1, 1);
    // Only a real refusal sends this event. A browser without WebGL in workers sends nothing.
    canvas.addEventListener('webglcontextcreationerror', () => { refused = true; });
    const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
    if (gl) {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const card = String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
      answer = /swiftshader|llvmpipe|softpipe|basic render|software rasterizer/i.test(card) ? 'no' : 'yes';
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } else if (refused) answer = 'no';
  } catch { /* unknown */ }
  scope.postMessage(answer);
};
