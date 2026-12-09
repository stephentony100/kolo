"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { Water } from "three/addons/objects/Water.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { gsap } from "gsap";
import { THEME_EVENT, type Theme } from "@/lib/theme";

/**
 * The landing hero's live sky: dawn over the Lagos lagoon, with the Lekki–Ikoyi Link Bridge and the Lagos Island
 * skyline reflected in the water. Light = sunrise through harmattan haze (a soft, dim sun). Dark = blue hour, with
 * the city and the bridge's cable lights coming on. A theme switch plays the sunset or sunrise (GSAP, ~5s).
 *
 * Ported from docs/superpowers/specs/2026-12-06-kolo-revamp/sky-3d.html. Client-only: load it with
 * `dynamic(..., { ssr: false })`. The parent decides whether the device should run it at all (see `liveSkyAllowed`)
 * and keeps the still image underneath; this component calls `onReady` after its first frame and `onFail` if WebGL
 * can't start or the context is lost, so the parent can fall back to the still.
 */
export default function SkyScene({
  mode,
  force = false,
  onReady,
  onFail,
  className = "",
}: {
  mode: Theme;
  /** Skip the software-renderer check (used to capture the stills from a headless browser). */
  force?: boolean;
  onReady?: () => void;
  onFail?: () => void;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const goRef = useRef<((m: Theme) => void) | null>(null);
  const modeRef = useRef(mode);
  const cb = useRef({ onReady, onFail });
  useEffect(() => {
    cb.current = { onReady, onFail };
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const sky = createSky(el, modeRef.current, force, {
      ready: () => cb.current.onReady?.(),
      fail: () => cb.current.onFail?.(),
    });
    if (!sky) {
      cb.current.onFail?.();
      return;
    }
    goRef.current = sky.go;
    const onTheme = (e: Event) => {
      const next = (e as CustomEvent<Theme>).detail;
      if (next === "light" || next === "dark") sky.go(next);
    };
    window.addEventListener(THEME_EVENT, onTheme);
    return () => {
      window.removeEventListener(THEME_EVENT, onTheme);
      goRef.current = null;
      sky.dispose();
    };
  }, [force]);

  useEffect(() => {
    modeRef.current = mode;
    goRef.current?.(mode);
  }, [mode]);

  return <div ref={host} aria-hidden className={className} />;
}

type Sky = { go: (m: Theme) => void; dispose: () => void };

function createSky(stage: HTMLDivElement, initial: Theme, force: boolean, cb: { ready: () => void; fail: () => void }): Sky | null {
  const phone = stage.clientWidth < 768;
  let renderer: THREE.WebGLRenderer;
  try {
    // A software renderer (SwiftShader, llvmpipe, Basic Render Driver) can't hold a frame rate; the still is better.
    renderer = new THREE.WebGLRenderer({ antialias: !phone, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !force });
  } catch {
    return null;
  }
  if (!force && softwareRenderer(renderer)) {
    renderer.dispose();
    renderer.forceContextLoss();
    return null;
  }
  const W = () => Math.max(1, stage.clientWidth);
  const H = () => Math.max(1, stage.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 1.75));
  renderer.setSize(W(), H());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.domElement.style.display = "block";
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 300, 3800);
  const fog = scene.fog;
  const camera = new THREE.PerspectiveCamera(40, W() / H(), 1, 14000);
  camera.position.set(0, 9, 140);
  const look = new THREE.Vector3(0, 9 + Math.tan(THREE.MathUtils.degToRad(10.5)) * 1000, -860);
  camera.lookAt(look);

  // shared state, driven by GSAP
  const S = { el: -4, night: 0, lights: 0, exposure: 0.75 };
  const U = { uNight: { value: 0 }, uLights: { value: 0 }, uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3() } };
  const rnd = (() => {
    let s = 11;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  })();

  // ---------------------------------------------------------------- sky (art-directed atmosphere)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: U,
    vertexShader: `varying vec3 vDir; void main(){ vec4 wp = modelMatrix*vec4(position,1.); vDir = wp.xyz - cameraPosition; gl_Position = projectionMatrix*viewMatrix*wp; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 uSunDir; uniform float uNight; uniform float uTime; varying vec3 vDir;
      float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
      float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<6;i++){ v+=a*noise(p); p=p*2.03+vec2(17.1,3.7); a*=.5; } return v; }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y, hp = max(h, 0.);
        float sd = dot(d, uSunDir);
        float azc = dot(normalize(d.xz+1e-5), normalize(uSunDir.xz+1e-5))*.5+.5;
        float sunUp = smoothstep(-0.03, 0.05, uSunDir.y);
        float N = uNight;

        // vertical gradient: horizon -> mid -> zenith
        vec3 zen = mix(vec3(.035,.08,.26), vec3(.004,.008,.035), N);
        vec3 mid = mix(vec3(.16,.22,.48), vec3(.018,.032,.11), N);
        vec3 hor = mix(vec3(.50,.36,.36), vec3(.06,.065,.17), N);
        vec3 col = mix(hor, mid, smoothstep(0., .16, hp));
        col = mix(col, zen, smoothstep(.12, .8, hp));

        // warm band hugging the horizon on the sun's side (afterglow at blue hour)
        float band = exp(-hp*mix(7.,24.,N)) * pow(azc, mix(2.5,5.,N));
        col += mix(vec3(1.,.5,.2)*.95, vec3(.9,.3,.09)*.8, N) * band;
        // magenta transition above the ember at blue hour
        col += vec3(.26,.09,.22) * exp(-hp*11.) * pow(azc,2.) * N * .4;
        // belt of Venus opposite the sun at dawn
        col += vec3(.42,.22,.34) * exp(-hp*9.) * pow(1.-azc,2.5) * (1.-N) * .35;

        // harmattan sun: dust dims it to a soft peach disk you could look at, with a wide, low glow
        float s = max(sd, 0.);
        col += vec3(1.,.62,.4) * (pow(s,24.)*.09 + pow(s,160.)*.08 + pow(s,2500.)*.06) * sunUp;
        float disk = smoothstep(.99955, .99972, sd);
        float limb = smoothstep(.99955, 1., sd);
        col += mix(vec3(1.,.45,.28), vec3(1.,.6,.42), limb) * disk * .6 * sunUp;

        // clouds on a virtual plane, lit from below toward the sun
        vec2 cuv = d.xz/(hp+.055);
        float c = fbm(cuv*.55 + vec2(uTime*.004, uTime*.001));
        float c2 = fbm(cuv*1.7 - vec2(uTime*.006, 0.));
        c = smoothstep(.5, .82, c*.75 + c2*.35) * smoothstep(0., .03, hp) * (1.-smoothstep(.12, .42, hp)) * mix(1., .55, N);
        vec3 lit = mix(vec3(1.,.62,.42)*.85, vec3(.7,.24,.12)*.38, N);
        vec3 dark = mix(vec3(.22,.18,.32), vec3(.01,.012,.04), N);
        vec3 cc = mix(dark, lit, clamp(pow(azc,2.2)*.9 + (1.-N)*.15 - c2*.25, 0., 1.));
        col = mix(col, cc, c*.92);

        // stars
        vec3 sp = d*260.; vec3 cell = floor(sp); vec3 f = fract(sp)-.5;
        float r = fract(sin(dot(cell, vec3(12.9898,78.233,37.719)))*43758.5453);
        float star = step(.993, r) * smoothstep(.13, 0., length(f)) * smoothstep(.03, .25, hp);
        float tw = .55 + .45*sin(uTime*(1.5+r*3.) + r*800.);
        col += vec3(.85,.9,1.) * star * tw * N * (1.-c) * (1.6 + 4.*step(.9988, r));

        if (h < 0.) col = hor * .5;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(6000, 64, 32), skyMat));

  // ---------------------------------------------------------------- lagoon (planar reflection + procedural ripples)
  const water = new Water(new THREE.PlaneGeometry(30000, 30000), {
    textureWidth: phone ? 512 : 1024,
    textureHeight: phone ? 512 : 1024,
    waterNormals: rippleNormals(rnd),
    sunDirection: new THREE.Vector3(),
    sunColor: 0xffd29a,
    waterColor: 0x1b2150,
    distortionScale: 1.5,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  const wu = water.material.uniforms;
  wu.size.value = 7;
  wu.uRefl = { value: 0.95 };
  // Let the reflection strength fade at night (uRefl). three r170 and r187 phrase this line differently.
  const reflTerm = "vec3( 0.04 ) + reflectionSample * uRefl + reflectionSample * specularLight";
  water.material.fragmentShader =
    "uniform float uRefl;\n" +
    water.material.fragmentShader
      .replace("( vec3( 0.1 ) + reflectionSample * 0.9 + reflectionSample * specularLight )", `( ${reflTerm} )`)
      .replace("reflectionSample + specularLight, reflectance", `${reflTerm}, reflectance`);
  scene.add(water);

  // ---------------------------------------------------------------- Lagos Island skyline + windows
  const bMat = new THREE.MeshBasicMaterial({ color: 0x3a3466, fog: true });
  type Box = { cx: number; w: number; h: number; z: number; d: number };
  const boxes: Box[] = [];
  const wins: { x: number; y: number; z: number; seed: number; warm: boolean }[] = [];
  const antennas: THREE.Vector3[] = [];
  for (let x = -2600; x < 2600; ) {
    const w = 20 + rnd() * 40;
    const cx = x + w / 2;
    x += w + rnd() * 4;
    boxes.push({ cx, w, h: 8 + rnd() * (Math.abs(cx) < 300 ? 6 : 30), z: -1750 - rnd() * 200, d: 20 });
  }
  for (let x = -2200; x < 2200; ) {
    const w = 14 + rnd() * 30;
    const cx = x + w / 2;
    x += w + rnd() * 8;
    const nearSun = Math.abs(cx) < 230;
    if (nearSun && rnd() < 0.8) continue;
    const tower = (cx < -380 && cx > -1150) || (cx > 420 && cx < 1250);
    const h = nearSun ? 5 + rnd() * 9 : tower && rnd() < 0.45 ? 38 + rnd() * 70 : 9 + rnd() * 26;
    const z = -1150 - rnd() * 260;
    const d = 18 + rnd() * 10;
    boxes.push({ cx, w, h, z, d });
    if (h > 40 && rnd() < 0.6) {
      const h2 = 8 + rnd() * h * 0.35;
      boxes.push({ cx: cx + (rnd() - 0.5) * w * 0.2, w: w * (0.45 + rnd() * 0.25), h: h + h2, z, d: d * 0.7 });
      if (rnd() < 0.6) antennas.push(new THREE.Vector3(cx, h + h2 + 9, z));
    }
    for (let yy = 5; yy < h - 3; yy += 5.2)
      for (let xx = -w / 2 + 3; xx < w / 2 - 2; xx += 4.2)
        if (rnd() < (tower ? 0.42 : 0.3)) wins.push({ x: cx + xx, y: yy, z: z + d / 2 + 0.3, seed: rnd() * 0.9, warm: rnd() < 0.78 });
  }
  const m4 = new THREE.Matrix4();
  const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, boxes.length);
  boxes.forEach((b, i) => {
    m4.compose(new THREE.Vector3(b.cx, b.h / 2, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d));
    bMesh.setMatrixAt(i, m4);
  });
  scene.add(bMesh);
  const antMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1.1, 8, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2), fog: true }),
    antennas.length,
  );
  antennas.forEach((a, i) => {
    m4.makeTranslation(a.x, a.y, a.z);
    antMesh.setMatrixAt(i, m4);
  });
  scene.add(antMesh);
  const mastGeo = new THREE.BufferGeometry();
  mastGeo.setAttribute("position", new THREE.Float32BufferAttribute(antennas.flatMap((a) => [a.x, a.y - 9, a.z, a.x, a.y, a.z]), 3));
  scene.add(new THREE.LineSegments(mastGeo, new THREE.LineBasicMaterial({ color: 0x1a1a33, fog: true })));

  const winMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uLights: U.uLights, uTime: U.uTime },
    vertexShader: `attribute float aSeed; attribute vec3 aCol; varying float vSeed; varying vec3 vCol;
      #include <fog_pars_vertex>
      void main(){ vSeed=aSeed; vCol=aCol; vec4 mvPosition = viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uLights; uniform float uTime; varying float vSeed; varying vec3 vCol;
      #include <fog_pars_fragment>
      void main(){ float on = smoothstep(vSeed, vSeed+.05, uLights); float fl = .82+.18*sin(uTime*(.6+vSeed*2.)+vSeed*97.);
        gl_FragColor = vec4(vCol*fl*2.6, on);
      #include <fog_fragment>
      }`,
  });
  const wGeo = new THREE.PlaneGeometry(2.2, 3);
  const wMesh = new THREE.InstancedMesh(wGeo, winMat, wins.length);
  const aSeed = new Float32Array(wins.length);
  const aCol = new Float32Array(wins.length * 3);
  wins.forEach((w, i) => {
    m4.makeTranslation(w.x, w.y, w.z);
    wMesh.setMatrixAt(i, m4);
    aSeed[i] = w.seed;
    aCol.set(w.warm ? [1, 0.72, 0.38] : [0.75, 0.86, 1], i * 3);
  });
  wGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(aSeed, 1));
  wGeo.setAttribute("aCol", new THREE.InstancedBufferAttribute(aCol, 3));
  scene.add(wMesh);

  // ---------------------------------------------------------------- Lekki–Ikoyi Link Bridge
  const bridge = new THREE.Group();
  const bz = -640;
  const bridgeMat = new THREE.MeshBasicMaterial({ color: 0x141838, fog: true });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2600, 3.2, 10), bridgeMat);
  deck.position.set(200, 11, bz);
  bridge.add(deck);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2600, 0.8, 10.4), bridgeMat);
  rail.position.set(200, 13.2, bz);
  bridge.add(rail);
  const pierGeo = new THREE.BoxGeometry(3.4, 11, 3.4);
  for (let x = -1080; x < 1500; x += 75) {
    const p = new THREE.Mesh(pierGeo, bridgeMat);
    p.position.set(x, 4.5, bz);
    bridge.add(p);
  }
  const pylon = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.6, 128, 4), bridgeMat);
  pylon.position.set(150, 64, bz);
  bridge.add(pylon);
  const cablePts: number[] = [];
  for (let i = 0; i < 9; i++) {
    const ty = 122 - i * 4.2;
    cablePts.push(150, ty, bz, 150 - 30 - i * 26, 12.6, bz, 150, ty, bz, 150 + 30 + i * 26, 12.6, bz);
  }
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute("position", new THREE.Float32BufferAttribute(cablePts, 3));
  const cableMat = new THREE.LineBasicMaterial({ color: 0x1a1f45, fog: true, transparent: true, opacity: 0.85 });
  bridge.add(new THREE.LineSegments(cGeo, cableMat));
  scene.add(bridge);

  const dLights: number[] = [];
  for (let x = -1080; x < 1500; x += 16) dLights.push(x, 14.6, bz + 5.4);
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute("position", new THREE.Float32BufferAttribute(dLights, 3));
  const dMat = new THREE.PointsMaterial({
    size: 7,
    map: dotTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0,
    fog: true,
    blending: THREE.AdditiveBlending,
  });
  dMat.color.setRGB(3.2, 2.1, 1.1);
  scene.add(new THREE.Points(dGeo, dMat));
  const avi = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.35, 0.25), fog: false }));
  avi.position.set(150, 129, bz);
  scene.add(avi);

  // ---------------------------------------------------------------- post: bloom, ACES, grain + vignette
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  // phones get a half-resolution bloom
  const bloomRes = () => new THREE.Vector2(W() * (phone ? 0.5 : 1), H() * (phone ? 0.5 : 1));
  const bloom = new UnrealBloomPass(bloomRes(), 0.38, 0.5, 1.1);
  composer.addPass(bloom);
  const outputPass = new OutputPass();
  composer.addPass(outputPass);
  const grain = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmt: { value: 0.045 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uAmt; varying vec2 vUv;
      void main(){ vec4 c=texture2D(tDiffuse,vUv); float n=fract(sin(dot(vUv*vec2(1311.,977.)+fract(uTime)*91., vec2(12.9898,78.233)))*43758.5453);
        c.rgb += (n-.5)*uAmt; float v = smoothstep(1.15,.35,length(vUv-.5)); c.rgb *= mix(.78,1.,v); gl_FragColor=c; }`,
  });
  composer.addPass(grain);

  // ---------------------------------------------------------------- state -> scene
  const C = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  const L = (a: [number, number, number], b: [number, number, number]) =>
    new THREE.Color().setRGB(a[0] + (b[0] - a[0]) * S.night, a[1] + (b[1] - a[1]) * S.night, a[2] + (b[2] - a[2]) * S.night);
  const cableDay = new THREE.Color().setRGB(0.05, 0.05, 0.11);
  const cableLit = new THREE.Color().setRGB(1.5, 1.05, 0.7);
  function apply() {
    const e = THREE.MathUtils.degToRad(S.el);
    U.uSunDir.value.set(0, Math.sin(e), -Math.cos(e)).normalize();
    U.uNight.value = S.night;
    U.uLights.value = S.lights;
    wu.sunDirection.value.copy(U.uSunDir.value);
    // the harmattan sun's glitter path on the water is muted too
    wu.sunColor.value.copy(C(0xc49a74, 0x000000, Math.min(1, S.night * 1.3)));
    wu.waterColor.value.copy(C(0x2a2a62, 0x050820, S.night));
    wu.uRefl.value = 0.95 - S.night * 0.4;
    fog.color.copy(L([0.42, 0.31, 0.33], [0.05, 0.055, 0.15]));
    bMat.color.copy(L([0.085, 0.07, 0.14], [0.006, 0.007, 0.02]));
    bridgeMat.color.copy(L([0.025, 0.025, 0.06], [0.002, 0.002, 0.008]));
    dMat.opacity = Math.min(1, S.lights * 1.2);
    // the Link Bridge's cable lights come on with the city
    cableMat.color.copy(cableDay).lerp(cableLit, S.lights * 0.8);
    renderer.toneMappingExposure = S.exposure;
  }

  // ---------------------------------------------------------------- choreography
  const LIGHT = { el: 5.5, night: 0, lights: 0, exposure: 0.8 };
  const DARK = { el: -5.5, night: 1, lights: 1, exposure: 1.25 };
  let mode: Theme = initial;
  let tl: gsap.core.Timeline | undefined;
  function toLight() {
    tl?.kill();
    tl = gsap
      .timeline({ onUpdate: apply })
      .to(S, { lights: 0, duration: 1.4, ease: "power1.in" }, 0)
      .to(S, { night: 0, duration: 4.5, ease: "power2.inOut" }, 0)
      .to(S, { el: LIGHT.el, duration: 6, ease: "power2.out" }, 0.6)
      .to(S, { exposure: LIGHT.exposure, duration: 6, ease: "power2.out" }, 0);
  }
  function toDark() {
    tl?.kill();
    tl = gsap
      .timeline({ onUpdate: apply })
      .to(S, { el: DARK.el, duration: 5, ease: "power1.inOut" }, 0)
      .to(S, { night: 1, duration: 5, ease: "power1.inOut" }, 0.3)
      .to(S, { exposure: DARK.exposure, duration: 5 }, 0)
      .to(S, { lights: 1, duration: 4.5, ease: "power1.inOut" }, 2.4);
  }
  // Start at rest in the current mode so the fade from the still is seamless; only theme switches animate.
  Object.assign(S, initial === "dark" ? DARK : LIGHT);
  apply();
  function go(next: Theme) {
    if (next === mode) return;
    mode = next;
    if (next === "light") toLight();
    else toDark();
  }

  // ---------------------------------------------------------------- loop (paused off-screen and in hidden tabs)
  let raf = 0;
  let last = performance.now();
  let t = 0;
  let onScreen = true;
  let first = true;
  // Shaders compile in the background (KHR_parallel_shader_compile where available) before the first frame, so
  // the scene doesn't freeze the page while it starts.
  let compiled = false;
  let disposed = false;
  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt;
    U.uTime.value = t;
    wu.time.value += dt * 0.35;
    // a person standing on the jetty: the faintest breathing of the camera
    camera.position.y = 9 + Math.sin(t * 0.45) * 0.35;
    camera.lookAt(look.x + Math.sin(t * 0.21) * 6, look.y, look.z);
    avi.visible = t % 1.6 < 0.9;
    antMesh.visible = (t + 0.7) % 2.1 < 1.1;
    grain.uniforms.uTime.value = t;
    composer.render();
    if (first) {
      first = false;
      cb.ready();
    }
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    const run = compiled && !disposed && onScreen && !document.hidden;
    if (run && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }
  const io = new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    sync();
  });
  io.observe(stage);
  document.addEventListener("visibilitychange", sync);
  const ro = new ResizeObserver(() => {
    camera.aspect = W() / H();
    camera.updateProjectionMatrix();
    renderer.setSize(W(), H());
    composer.setSize(W(), H());
    const r = bloomRes();
    bloom.setSize(r.x, r.y);
  });
  ro.observe(stage);
  const onLost = (e: Event) => {
    e.preventDefault();
    cb.fail();
  };
  renderer.domElement.addEventListener("webglcontextlost", onLost);
  renderer
    .compileAsync(scene, camera)
    .catch(() => {})
    .then(() => {
      compiled = true;
      sync();
    });

  return {
    go,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      tl?.kill();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", sync);
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      gsap.killTweensOf(S);
      // Scene resources: geometries, materials, textures (including ShaderMaterial uniforms) and instance buffers.
      const textures = new Set<THREE.Texture>();
      const collect = (v: unknown) => {
        if (v instanceof THREE.Texture) textures.add(v);
        else if (v && typeof v === "object" && "value" in v && (v as { value: unknown }).value instanceof THREE.Texture)
          textures.add((v as { value: THREE.Texture }).value);
      };
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mat) => {
          Object.values(mat as unknown as Record<string, unknown>).forEach(collect);
          if (mat instanceof THREE.ShaderMaterial) Object.values(mat.uniforms).forEach(collect);
          mat.dispose();
        });
      });
      // The Water's mirror render target isn't exposed, but its texture points back to it.
      const mirror = wu.mirrorSampler.value as THREE.Texture | undefined;
      mirror?.renderTarget?.dispose();
      textures.forEach((t) => (t.renderTarget ? t.renderTarget.dispose() : t.dispose()));
      // EffectComposer.dispose() only frees its own targets and copy pass, not the passes added to it.
      renderPass.dispose();
      bloom.dispose();
      // three r187's UnrealBloomPass.dispose() misses its luminosity high-pass material.
      bloom.materialHighPassFilter.dispose();
      outputPass.dispose();
      grain.dispose();
      composer.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/** Some browsers hand out a CPU-emulated WebGL context without flagging a performance caveat. */
function softwareRenderer(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

/** Tileable ripple normals: a sum of integer-frequency sines, so the heightfield wraps exactly. */
function rippleNormals(rnd: () => number, size = 256): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const waves = Array.from({ length: 22 }, () => ({
    fx: Math.round((rnd() - 0.5) * 8),
    fy: Math.round((rnd() - 0.5) * 40) || 3,
    a: 0.3 + rnd(),
    p: rnd() * 6.28,
  }));
  // Evaluate the heightfield once per texel (the frequencies are integers, so it wraps), then take differences.
  const hgt = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let h = 0;
      for (const w of waves) h += (w.a * Math.sin((6.2832 * (w.fx * x + w.fy * y)) / size + w.p)) / Math.hypot(w.fx, w.fy);
      hgt[y * size + x] = h;
    }
  const at = (x: number, y: number) => hgt[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const nx = -(at(x + 1, y) - at(x - 1, y)) * 6;
      const ny = -(at(x, y + 1) - at(x, y - 1)) * 6;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (nx * inv * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * inv * 0.5 + 0.5) * 255;
      img.data[i + 2] = (inv * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function dotTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,.8)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
