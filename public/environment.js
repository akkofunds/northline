// Sky dome, sun, fog and the ground plane. Fog colour equals the sky's horizon
// colour, so the world fades into the sky instead of ending at a wall.
import * as THREE from './assets/three.module.js';

export const TIMES = {
  golden: { label: 'Late afternoon', sun: [-.62, .3, -.72], sunColor: '#ffd6a0', sunI: 2.5, hemiSky: '#c9d3df', hemiGround: '#5d5341', hemiI: 1.1, top: '#4f7aa3', horizon: '#dcc4a6', cloud: '#fff1df', exposure: 1.0 },
  day: { sun: [-.38, .82, -.42], sunColor: '#fff6e8', sunI: 2.7, hemiSky: '#d0e1f2', hemiGround: '#5a5947', hemiI: 1.25, top: '#3f78b6', horizon: '#c6d6df', cloud: '#ffffff', exposure: 1.0 },
  dusk: { sun: [.55, .07, -.83], sunColor: '#ff9a62', sunI: 1.5, hemiSky: '#8a8fb4', hemiGround: '#3a3240', hemiI: .95, top: '#27375f', horizon: '#d99a7e', cloud: '#f3b79a', exposure: 1.05 },
};

function grassTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6f7a46'; g.fillRect(0, 0, 256, 256);
  let seed = 11; const r = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 260; i++) { g.fillStyle = `hsla(${62 + r() * 30}, ${25 + r() * 20}%, ${30 + r() * 18}%, .35)`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 6 + r() * 26, 4 + r() * 16, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 9000; i++) { const l = 22 + r() * 30; g.fillStyle = `hsla(${55 + r() * 40}, 30%, ${l}%, .5)`; g.fillRect(r() * 256, r() * 256, 1, 1 + r() * 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const SKY_VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }`;
const SKY_FRAG = `
uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 cloud; uniform float clouds;
varying vec3 vDir;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0);
  vec3 col = mix(horizon, top, pow(y, .45));
  float s = max(dot(d, sunDir), 0.0);
  col += sunColor * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * .22);
  if (clouds > 0.5 && d.y > 0.02) {
    vec2 p = d.xz / (d.y + .08) * 1.6;
    float c = n(p) * .55 + n(p * 2.3 + 7.1) * .3 + n(p * 5.1 - 3.7) * .15;
    c = smoothstep(.52, .78, c) * smoothstep(.02, .2, d.y);
    vec3 cc = mix(cloud, horizon, .35) + sunColor * pow(s, 6.0) * .25;
    col = mix(col, cc, c * .8);
  }
  if (d.y < 0.0) col = horizon;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    scene.fog = new THREE.Fog('#d0c2ad', 300, 900);
    scene.background = null;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() }, cloud: { value: new THREE.Color() }, clouds: { value: 1 } },
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.sky.scale.setScalar(1000);
    scene.add(this.sky);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.5); scene.add(this.sun); scene.add(this.sun.target);
    this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .02;
    Object.assign(this.sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 });
    this.grass = grassTexture(); this.tile = 28; this.size = 3000;
    // A grid, not one huge quad: big triangles lose depth precision near the
    // camera and the grass could show through the asphalt.
    const g = new THREE.PlaneGeometry(1, 1, 60, 60); g.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: this.grass, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 6 }));
    this.ground.scale.set(this.size, 1, this.size); this.grass.repeat.set(this.size / this.tile, this.size / this.tile);
    this.ground.frustumCulled = false; this.ground.renderOrder = -5;
    scene.add(this.ground);
    this.sunDir = new THREE.Vector3();
    this.setTime('golden');
  }
  setTime(name) {
    const t = TIMES[name] || TIMES.golden; this.time = name;
    this.sunDir.set(...t.sun).normalize();
    const u = this.sky.material.uniforms;
    u.top.value.set(t.top); u.horizon.value.set(t.horizon); u.sunDir.value.copy(this.sunDir); u.sunColor.value.set(t.sunColor); u.cloud.value.set(t.cloud);
    this.scene.fog.color.set(t.horizon);
    this.hemi.color.set(t.hemiSky); this.hemi.groundColor.set(t.hemiGround); this.hemi.intensity = t.hemiI;
    this.sun.color.set(t.sunColor); this.sun.intensity = t.sunI;
    this.renderer.toneMappingExposure = t.exposure;
  }
  configure({ fogFar, shadows, clouds = true }) {
    this.scene.fog.far = fogFar; this.scene.fog.near = Math.min(220, fogFar * .28);
    this.sky.scale.setScalar(fogFar + 300);
    this.sun.castShadow = !!shadows;
    this.sky.material.uniforms.clouds.value = clouds ? 1 : 0;
  }
  // camera: render-space camera; origin: world position of render (0,0,0); focus: render-space player position.
  update(camera, origin, focus) {
    this.sky.position.copy(camera.position);
    const gx = camera.position.x, gz = camera.position.z;
    this.ground.position.set(gx, -.05, gz);
    const R = this.size / this.tile, fr = v => v - Math.floor(v);
    this.grass.offset.set(fr((origin.x + gx) / this.tile - R / 2), fr(-(origin.z + gz) / this.tile - R / 2));
    this.sun.position.set(focus.x + this.sunDir.x * 120, this.sunDir.y * 120, focus.z + this.sunDir.z * 120);
    this.sun.target.position.set(focus.x, 0, focus.z);
  }
}
