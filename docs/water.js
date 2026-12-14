// Finite radial waves displace the sampled image using the surface slope.
// The static photo stays visible whenever WebGL or motion is unavailable.
const vertexShader = `
  attribute vec2 position;
  varying vec2 uv;
  void main() {
    uv = position * .5 + .5;
    gl_Position = vec4(position, 0., 1.);
  }
`;

const fragmentShader = `
  precision mediump float;
  varying vec2 uv;
  uniform sampler2D photo;
  uniform vec2 origin;
  uniform vec2 crop;
  uniform float aspect;
  uniform float seconds;

  void main() {
    vec2 delta = (uv - origin) * vec2(aspect, 1.);
    float distanceFromDrop = length(delta);
    float waveFront = distanceFromDrop - seconds * .59;
    float envelope = exp(-abs(waveFront) * 9.) * exp(-seconds * 1.15)
                     * smoothstep(.02, .19, seconds);
    float ripple = cos(waveFront * 52.) * envelope;
    vec2 direction = delta / max(.012, distanceFromDrop);
    vec2 samplePoint = (uv - .5 + direction * ripple * .039) * crop + .5;
    vec3 scene = texture2D(photo, samplePoint).rgb;
    float light = sin(waveFront * 52. + .3) * envelope * .12;
    gl_FragColor = vec4(scene + vec3(light, light * .97, light * .65), 1.);
  }
`;

function compile(gl, kind, source) {
  const shader = gl.createShader(kind);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
  return shader;
}

function createRenderer(canvas, photo) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return null;

  const vertex = compile(gl, gl.VERTEX_SHADER, vertexShader);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentShader);
  if (!vertex || !fragment) return null;

  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
  const time = gl.getUniformLocation(program, 'seconds');
  const origin = gl.getUniformLocation(program, 'origin');
  const aspect = gl.getUniformLocation(program, 'aspect');
  const crop = gl.getUniformLocation(program, 'crop');

  return (seconds, x, y, width, height) => {
    gl.viewport(0, 0, width, height);
    const ratio = width / height;
    const imageRatio = photo.naturalWidth / photo.naturalHeight;
    gl.uniform1f(time, seconds);
    gl.uniform2f(origin, x, y);
    gl.uniform1f(aspect, ratio);
    gl.uniform2f(crop, Math.min(1, ratio / imageRatio), Math.min(1, imageRatio / ratio));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

export async function setupWater(scene) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const photo = scene.querySelector('img');
  const canvas = scene.querySelector('canvas');
  const replay = scene.querySelector('button');
  let render;
  let frame;
  let usable = true;

  function stop() {
    cancelAnimationFrame(frame);
    canvas.hidden = true;
  }

  function animate(x = .73, y = .44) {
    if (!usable || reduced.matches) return;
    stop();
    canvas.width = Math.min(Math.round(photo.clientWidth * 1.5), 440);
    canvas.height = Math.round(canvas.width * photo.clientHeight / photo.clientWidth);
    if (!canvas.width || !canvas.height) return;
    render ||= createRenderer(canvas, photo);
    if (!render) {
      usable = false;
      replay.hidden = true;
      return;
    }
    const start = performance.now();
    canvas.hidden = false;

    function draw(now) {
      const seconds = (now - start) / 1000;
      if (seconds > 2.4) {
        stop();
        return;
      }
      render(seconds, x, y, canvas.width, canvas.height);
      frame = requestAnimationFrame(draw);
    }
    draw(start);
  }

  try {
    await photo.decode();
  } catch {
    return;
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stop();
    usable = false;
    replay.hidden = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    render = undefined;
    usable = true;
    replay.hidden = reduced.matches;
  });
  replay.addEventListener('click', () => animate());
  scene.addEventListener('pointerup', event => {
    if (event.target.closest('button')) return;
    const box = photo.getBoundingClientRect();
    animate((event.clientX - box.left) / box.width, 1 - (event.clientY - box.top) / box.height);
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) stop();
    replay.hidden = reduced.matches || !usable;
  });
  replay.hidden = reduced.matches;

  if (!reduced.matches) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      animate();
    }, { threshold: .55 });
    observer.observe(scene);
  }
}
