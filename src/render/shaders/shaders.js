// All samplers use premultiplied alpha, including the chromatic impact pass.
// ES 1.00 is kept as the source dialect so individual effects can also be
// compiled with an existing WebGL1 context. The main backend requests WebGL2.
const vertex = `
attribute vec2 aPosition;
varying vec2 uv;
uniform vec2 uViewport;
uniform vec3 uX;
uniform vec3 uY;
void main() {
  uv = aPosition;
  vec3 p = vec3(aPosition, 1.);
  vec2 world = vec2(dot(p, uX), dot(p, uY));
  gl_Position = vec4((world / uViewport * 2. - 1.) * vec2(1.,-1.), 0., 1.);
}`;
const header = `
precision highp float;
varying vec2 uv;
uniform sampler2D uImage;
uniform float uAlpha;
uniform vec2 uTexel;
uniform vec4 uLight;
uniform vec4 uEffect;
float grain(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .11369, .13787));
  q += dot(q, q.yzx + 19.19);
  return fract((q.x + q.y) * q.z);
}
float stone(vec2 p) {
  vec2 f = fract(p);
  f *= f * (3. - 2. * f);
  vec2 i = floor(p);
  return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
             mix(grain(i+vec2(0.,1.)),grain(i+vec2(1.)),f.x),f.y);
}`;
const sample = 'vec4 col = texture2D(uImage, uv);';
const output = 'gl_FragColor = col * uAlpha;';
// A stable wash, two short fiber directions and tooth at device-pixel scale.
// This pass is an overlay, so light paper flecks need premultiplied coverage.
const paperVignetteShader = `
  vec2 p = gl_FragCoord.xy;
  float tooth = grain(floor(p)) - .5;
  float fiber = grain(floor(p * vec2(.31,.73) + p.yx * vec2(.08,-.04))) - .5;
  float pulp = grain(floor(p * vec2(.55,.22))) - .5;
  float grainMix = .069 * tooth + .044 * fiber + .029 * pulp;
  vec2 d = (uv - vec2(.49,.455)) * vec2(1.16,1.);
  float vignette = smoothstep(.063,.61,dot(d,d));
  vec3 wash = mix(vec3(.093,.108,.114), vec3(.091,.077,.061), uv.y);
  float shade = .021 + vignette * .50;
  float dust = max(0.,grainMix);
  gl_FragColor = vec4(wash * shade + vec3(.70,.68,.61) * dust,
                      shade + abs(grainMix));`;

// The scene supplies the localized light pools. Composite reflected light here
// on each actor, preserving ink and reserving headroom on lit facets.
const lightingCompositeShader = `
  if (uLight.a > .001 && col.a > .001) {
    vec2 d = vec2(uEffect.z, -.68) * uTexel * 3.;
    float nearA = texture2D(uImage, uv + d).a;
    float farA = texture2D(uImage, uv + d * 2.35).a;
    float edge = max(0., col.a - .65 * nearA - .35 * farA);
    vec3 rgb = col.rgb / col.a;
    float lum = dot(uLight.rgb, vec3(.27,.62,.11));
    vec3 bounce = mix(vec3(lum),uLight.rgb,.61);
    float surface = smoothstep(.04,.32,dot(rgb,vec3(.27,.62,.11)));
    float weight = edge * .64 + .16 * surface * (1. - uEffect.w);
    rgb += (1. - rgb) * bounce * min(.85,uLight.a) * weight;
    col.rgb = rgb * col.a;
  }`;

// Canvas and WebGL share the same baked matte. This last, subtle turn into
// shadow is restricted to the portrait, never its separate metal surround.
function portraitRimShader({ radius = .99, feather = .27, shade = .24 } = {}) {
  const bounded = (x,min,max) => Math.min(max,Math.max(min,x)).toFixed(4);
  return `
  if (uEffect.w > .5 && col.a > .001) {
    vec2 q = (uv - .5) * 2.;
    float r = length(q);
    float f = ${bounded(feather,.01,.65)};
    float limit = ${bounded(radius,.7,1.2)};
    float rim = smoothstep(limit - f,limit,r);
    float face = 1. - smoothstep(.42,.82,length(q * vec2(1.24,.70)));
    col.rgb *= 1. - rim * (1. - face) * ${bounded(shade,0,1)};
  }` + lightingCompositeShader;
}
const hit = `
  if (uEffect.x > 0.) {
    float red = texture2D(uImage, uv + vec2(uTexel.x * 3., 0.)).r;
    col.r = mix(col.r,min(red,col.a), uEffect.x * .33);
    col.rgb = mix(col.rgb, vec3(.94,.90,.81) * col.a, uEffect.x * .89);
  }`;
const dissolve = `
  if (uEffect.y > 0.) {
    vec2 p = uv / uTexel;
    float n = stone(p / 32.)*.52 + stone(p / 9.)*.25 + grain(floor(p))*.045;
    float d = n + (1.-uv.y)*.22 - uEffect.y * 1.08;
    vec3 ember = mix(vec3(.86,.69,.39),vec3(.55,.19,.11),smoothstep(0.,.065,d));
    col.rgb = mix(ember * col.a, col.rgb, smoothstep(.014,.093,d));
    col *= smoothstep(-.005,.024,d);
  }`;

function source(gl, src, fragment) {
  if (typeof gl.createVertexArray !== 'function') return src;
  const body = src.replaceAll('attribute ', 'in ').replaceAll('varying ', fragment ? 'in ' : 'out ')
    .replaceAll('texture2D(', 'texture(').replaceAll('gl_FragColor', 'fragColor');
  return '#version 300 es\n' + (fragment ? 'out highp vec4 fragColor;\n' : '') + body;
}

// Force compilation and linking now, on the real rendering context. Delete even
// partially compiled shaders when a device rejects an optional effect.
function safeProgram(gl, body) {
  const shaders = [];
  let program;
  try {
    program = gl.createProgram();
    if (!program) return null;
    for (const [type, src] of [[gl.VERTEX_SHADER,vertex], [gl.FRAGMENT_SHADER,header + '\nvoid main(){\n' + body + '\n}']]) {
      const shader = gl.createShader(type);
      if (!shader) throw Error('shader allocation');
      shaders.push(shader);
      gl.shaderSource(shader,source(gl,src,type === gl.FRAGMENT_SHADER));
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    gl.bindAttribLocation(program,0,'aPosition');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    const uniforms = {};
    for (const key of ['uX','uY','uViewport','uAlpha','uTexel','uLight','uEffect']) {
      uniforms[key] = gl.getUniformLocation(program,key);
    }
    return { program, ...uniforms };
  } catch {
    if (program) gl.deleteProgram(program);
    return null;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}
export function createPaperVignetteFilter(gl) { return safeProgram(gl,paperVignetteShader); }
export function createPortraitRimLightFilter(gl,options) { return safeProgram(gl,sample + portraitRimShader(options) + output); }
export function createHitFlashFilter(gl) { return safeProgram(gl,sample + hit + output); }
export function createBurnDissolveFilter(gl) { return safeProgram(gl,sample + dissolve + output); }
export function createSpriteProgram(gl) { return safeProgram(gl,sample + output); }
// Avoid allocating a full-screen intermediate render target per actor.
export function createActorProgram(gl,options) { return safeProgram(gl,sample + portraitRimShader(options) + hit + dissolve + output); }
