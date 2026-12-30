// 앱용 GLB(clariimini_hands_web.glb)를 그대로 여는 무대. 손가락은 player.js, 살결은 skin.js가 맡는다 (three.js r170). 자리(mm): x 연주자의 왼쪽, y 취구 쪽, z 키가 난 앞쪽
import * as THREE from "three";
import { OrbitControls } from "../vendor/OrbitControls.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/meshopt_decoder.module.js";
import { ClariiminiPlayer, KEYS } from "./player.js";
import { dressClariimini } from "./skin.js";

const S = 1 / 100, HF = 6 * Math.PI / 180, W = (x, y, z) => new THREE.Vector3(x, y, z).multiplyScalar(S), rad = (d) => d * Math.PI / 180, ease = (v) => v * v * (3 - 2 * v);
// 이름, 방위(0 = 마주 본 쪽, 90 = 연주자의 왼쪽), 높이(+ = 취구 쪽에서), 가운데(mm), 담을 너비와 높이(mm)
export const VIEW = {
  front: ["두 손", 0, 0, [1, 216, 0], 216, 238], left: ["왼손", 23, 10, [15, 264, 4], 128, 124], right: ["오른손", 17, 8, [-15, 152, 4], 128, 130], thumb: ["엄지", 174, 3, [2, 234, -10], 168, 188],
  player: ["연주자", 0, 53, [0, 214, 4], 216, 200], whole: ["전체", 22, 7, [0, 222, 0], 250, 462],
};
const BACK = [176, 6, [6, 284, -10], 84, 84]; // 뒤쪽을 함께 보여 주는 작은 창

/** 살에 비치는 방: 위는 밝고 아래는 어둡다 */
function studio(renderer) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), c = document.createElement("canvas"); c.width = 4; c.height = 256; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 256);
  for (const [p, v] of [[0, "#eef1ee"], [0.25, "#c4cbc6"], [0.45, "#87918b"], [0.6, "#4b554f"], [1, "#5d5f57"]]) g.addColorStop(p, v); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 32), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
  const panel = (w, h, color, k, at) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); p.position.set(...at); p.lookAt(0, 0, 0); s.add(p); };
  panel(7, 6, 0xfff4e8, 4.6, [-6, 7, 6]); panel(3, 7, 0xe9f2ee, 2.0, [9, 3, 2]); panel(9, 3, 0xffffff, 1.8, [1, 8, -6]); panel(5, 9, 0xfff3df, 2.1, [-4.5, -7, 7]); panel(2.2, 9, 0xffffff, 1.5, [5, -6, 7]); panel(16, 6, 0xd9cdb8, 0.75, [0, -10, 3]);
  const e = pm.fromScene(s, 0.02).texture; pm.dispose(); return e;
}
/** 검은 겉면과 금색 테에 비치는 방: 세로로 긴 등 두 개와 위쪽 등 */
function darkRoom(renderer) {
  const s = new THREE.Scene(), ball = new THREE.SphereGeometry(6, 48, 32), p = ball.attributes.position, tone = [];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 6, z = p.getZ(i) / 6, t = y < -0.06 ? 0.14 + 0.14 * (1 + y) : 0.2 + 0.55 * Math.max(0, y + 0.06) ** 0.8 + 0.16 * Math.max(0, z); tone.push(t, t, t * 1.03); }
  ball.setAttribute("color", new THREE.Float32BufferAttribute(tone, 3)); s.add(new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panel = (w, h, rgb, at) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), side: THREE.DoubleSide })); q.position.set(...at); q.lookAt(0, 0, 0); s.add(q); };
  panel(1.3, 4.8, [7, 7, 7], [-3.5, 0.7, 1.9]); panel(0.55, 4.8, [5.6, 5.8, 6.2], [3.6, 0.5, 1.2]); panel(3.8, 1.2, [5.4, 5.4, 5.4], [0, 3.1, 1.5]); panel(1.5, 3.4, [0.02, 0.02, 0.025], [-1.3, 0.2, 4]); panel(0.5, 4.5, [3.4, 3.4, 3.6], [-2.6, 0.4, -3.1]);
  const pm = new THREE.PMREMGenerator(renderer), e = pm.fromScene(s, 0.004).texture; pm.dispose(); return e;
}

/** pad: 아래쪽 단추 줄이 차지하는 높이(px). 그만큼 그림을 위로 올리고 조금 줄여 맨 아래 키가 가리지 않게 한다 */
export async function makeStage(box, { calm, load, pad = 0 }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(12, 1, 0.5, 120), back = new THREE.PerspectiveCamera(12, 1, 0.5, 120), model = new THREE.Group(), t0 = performance.now();
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await load(), ""); dressClariimini(gltf); const took = performance.now() - t0, player = new ClariiminiPlayer(gltf), find = (n) => gltf.scene.getObjectByName(n);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0; renderer.setClearColor(0, 0); renderer.autoClear = false; renderer.info.autoReset = false; box.prepend(renderer.domElement);
  gltf.scene.scale.setScalar(10); model.add(gltf.scene); scene.add(model); scene.environment = studio(renderer); scene.environmentIntensity = 1.0;
  const room = darkRoom(renderer), metal = new Set(); gltf.scene.traverse((o) => { if (o.isMesh && !/^(Skin|SkinEnd|Nail)$/.test(o.material.name)) { o.material.envMap = room; o.material.envMapIntensity = /^(KeyCap|KeyOn)$/.test(o.material.name) ? 0.75 : 0.95; metal.add(o.material); } });
  const light = new THREE.DirectionalLight(0xfff1e2, 2.5), rim = new THREE.DirectionalLight(0xffeadb, 0.5), LC = light.shadow.camera; light.castShadow = true; light.shadow.mapSize.set(2048, 2048); light.shadow.bias = -0.0006; light.shadow.intensity = 0.8; Object.assign(LC, { near: 1, far: 24 }); scene.add(light, light.target, rim, rim.target);
  const inst = ["body", ...KEYS.flatMap((k) => [`key_${k}`, `key_${k}_on`])].map(find);

  // 뼈 보기: 관절을 점으로, 마디를 선으로 살 위에 겹쳐 그린다
  const bones = []; gltf.scene.traverse((o) => { if (o.isBone) bones.push(o); }); const links = bones.filter((b) => b.parent && b.parent.isBone), lineG = new THREE.BufferGeometry(), dotG = new THREE.BufferGeometry(), over = { depthTest: false, depthWrite: false, transparent: true };
  lineG.setAttribute("position", new THREE.BufferAttribute(new Float32Array(links.length * 6), 3)); dotG.setAttribute("position", new THREE.BufferAttribute(new Float32Array(bones.length * 3), 3));
  const disc = document.createElement("canvas"); disc.width = disc.height = 64; { const x = disc.getContext("2d"); x.fillStyle = "#10162b"; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.arc(32, 32, 20, 0, 7); x.fill(); }
  const skeleton = new THREE.Group(); skeleton.visible = false; skeleton.add(new THREE.LineSegments(lineG, new THREE.LineBasicMaterial({ color: 0x10162b, ...over })), new THREE.Points(dotG, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(disc), size: 11, sizeAttenuation: false, ...over }))); skeleton.children.forEach((o) => { o.frustumCulled = false; o.renderOrder = 9; }); scene.add(skeleton);
  const p = new THREE.Vector3(); function drawBones() { model.updateMatrixWorld(true); const L = lineG.attributes.position, D = dotG.attributes.position; links.forEach((b, i) => { p.setFromMatrixPosition(b.parent.matrixWorld); L.setXYZ(i * 2, p.x, p.y, p.z); p.setFromMatrixPosition(b.matrixWorld); L.setXYZ(i * 2 + 1, p.x, p.y, p.z); }); bones.forEach((b, i) => { p.setFromMatrixPosition(b.matrixWorld); D.setXYZ(i, p.x, p.y, p.z); }); L.needsUpdate = D.needsUpdate = true; }

  let need = true, view = "front", first = true, fly = null, turn = 0, turnTo = 0, inset = true, tall = 1, speed = null, stop = false, last = performance.now(), seen = true;
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = !calm; controls.dampingFactor = 0.09; controls.enablePan = false; controls.minDistance = 2.2; controls.maxDistance = 70; controls.addEventListener("change", () => { need = true; }); controls.addEventListener("start", () => { view = ""; fly = null; api.onView(""); });
  /** 연주자 눈에서는 취구가 화면 아래(눈앞)에 오도록 모형을 뒤집어 놓는다 */
  const spin = () => { const t = ease(turn), c = W(0, 214, 0); model.rotation.z = Math.PI * t; model.position.copy(c).sub(c.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), model.rotation.z)); model.updateMatrixWorld(true); need = true; };
  function aim(V, r, f0 = 1) { const [az, el, c0, w, h] = V.length === 6 ? V.slice(1) : V, a = rad(az), e = rad(V === VIEW.player ? -el : el), t = Math.tan(HF), c = W(...c0), d = Math.max(w * S / 2 / (t * r), h * S / 2 / (t * f0)); return { pos: new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(c), tar: c }; }
  const goal = (name) => aim(VIEW[name], camera.aspect, tall), place = (g) => { camera.position.copy(g.pos); controls.target.copy(g.tar); controls.update(); need = true; };
  function show(name, jump) {
    view = name; api.onView(name); turnTo = name === "player" ? 1 : 0; const g = goal(name); if (jump || calm) { fly = null; turn = turnTo; spin(); place(g); return; }
    fly = { t: 0, a: new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), b: new THREE.Spherical().setFromVector3(g.pos.clone().sub(g.tar)), ta: controls.target.clone(), tb: g.tar }; const d = ((fly.b.theta - fly.a.theta + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI; fly.b.theta = fly.a.theta + d;
  }
  const size = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; tall = (h - pad) / h; if (pad) camera.setViewOffset(w, h, 0, pad / 2, w, h); camera.updateProjectionMatrix(); if (first || view) place(goal(view || "front")); first = false; need = true; };
  new ResizeObserver(size).observe(box); renderer.domElement.addEventListener("webglcontextrestored", () => { need = true; }); new IntersectionObserver((e) => { seen = e[0].isIntersecting; need = true; }).observe(box);

  const R3 = new THREE.Vector3(), U3 = new THREE.Vector3(), F3 = new THREE.Vector3();
  function draw(cam, t, dist) {
    cam.updateMatrixWorld(); R3.setFromMatrixColumn(cam.matrixWorld, 0); U3.setFromMatrixColumn(cam.matrixWorld, 1); F3.setFromMatrixColumn(cam.matrixWorld, 2);
    const near = Math.min(4.6, Math.max(0.8, dist * 0.13)); if (Math.abs(LC.right - near) > 0.02) { LC.left = LC.bottom = -near; LC.right = LC.top = near; LC.updateProjectionMatrix(); light.shadow.normalBias = 0.016 * near / 3.4; light.shadow.radius = 11.2 / near + 2; }
    scene.environmentRotation.y = Math.atan2(F3.x, F3.z); for (const m of metal) m.envMapRotation.y = scene.environmentRotation.y;
    light.target.position.copy(t); light.position.copy(t).addScaledVector(R3, -3.4).addScaledVector(U3, 5.2).addScaledVector(F3, 5.4); rim.target.position.copy(t); rim.position.copy(t).addScaledVector(R3, 5).addScaledVector(U3, 2).addScaledVector(F3, -3); renderer.render(scene, cam);
  }
  function render() {
    renderer.info.reset(); if (skeleton.visible) drawBones(); const w = box.clientWidth, h = box.clientHeight; renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.clear(); draw(camera, controls.target, camera.position.distanceTo(controls.target));
    const q = inset && view !== "thumb" && turn === 0 && api.frame && api.frame(); if (!q) return; const [x, y, a, b] = q; back.aspect = a / b; back.updateProjectionMatrix(); const g = aim(BACK, a / b); back.position.copy(g.pos); back.lookAt(g.tar);
    renderer.setScissorTest(true); renderer.setScissor(x, h - y - b, a, b); renderer.setViewport(x, h - y - b, a, b); renderer.clear(); const v = skeleton.visible; skeleton.visible = false; draw(back, g.tar, g.pos.distanceTo(g.tar)); skeleton.visible = v; renderer.setScissorTest(false);
  }
  const api = {
    player, gltf, renderer, scene, camera, controls, took, show, onView: () => {}, onTick: () => {}, /** 작은 창의 자리(CSS px) */ frame: null, get view() { return view; }, lit: () => KEYS.filter((k) => find(`key_${k}_on`).scale.x > 0.5 && find(`key_${k}`).scale.x < 0.5),
    /** keys: 누르는 키 이름의 모음(L1 L2 L3 R1 R2 R3 R4 SHARP FLAT UP OK DOWN) */
    set(keys, jump) { player.keys(keys); if (jump || calm) player.snap(); need = true; },
    hide(v) { inst.forEach((o) => { o.visible = !v; }); need = true; }, bones(v) { skeleton.visible = v; need = true; }, still: () => !fly && !need && turn === turnTo && player.still, halt(v) { stop = v; }, once() { need = true; step(performance.now()); }, info: () => ({ ...renderer.info.render }),
    /** 3초 동안 손가락을 움직이며 쉬지 않고 그려, 1초에 몇 장을 그리는지 잰다 */
    measure: () => new Promise((ok) => { speed = { t0: performance.now(), n: 0, ok, next: 0 }; }),
  };
  function step(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!seen && !speed) return;
    if (speed) { const s = (now - speed.t0) / 1000; if (s > speed.next) { player.play(player.notes[Math.floor(Math.random() * player.notes.length)].id); speed.next += 0.4; } speed.n++; need = true; if (s >= 3) { const d = speed; speed = null; d.ok({ fps: d.n / s, size: renderer.getDrawingBufferSize(new THREE.Vector2()).toArray() }); } }
    api.onTick(dt); if (player.update(dt)) need = true;
    if (turn !== turnTo) { const s = dt / 0.65; turn = Math.abs(turnTo - turn) <= s ? turnTo : turn + Math.sign(turnTo - turn) * s; spin(); }
    if (fly) { fly.t = Math.min(1, fly.t + dt / 0.65); const e = ease(fly.t), a = fly.a, b = fly.b, s = new THREE.Spherical(Math.exp(Math.log(a.radius) + (Math.log(b.radius) - Math.log(a.radius)) * e), a.phi + (b.phi - a.phi) * e, a.theta + (b.theta - a.theta) * e); controls.target.lerpVectors(fly.ta, fly.tb, e); camera.position.setFromSpherical(s).add(controls.target); if (fly.t >= 1) fly = null; need = true; }
    controls.update(); if (!need) return; need = false; render();
  }
  spin(); size(); renderer.setAnimationLoop((t) => { if (!stop) step(t); }); return api;
}
