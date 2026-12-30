// 클라리 미니 양손 GLB의 손가락을 운지로 움직이는 도우미 (three.js)
//
//   const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("clariimini_hands_web.glb");
//   const player = new ClariiminiPlayer(gltf);
//   player.play("low-g4");                 // 운지 이름(fingerings.json의 id. 앱의 운지 이름과 같다)
//   player.play("G4");                     // 음이름("F♯4", "F#4" 둘 다 된다). 그 음의 기본 운지를 고른다
//   player.keys(["L1", "L2", "SHARP"]);    // 누르는 키를 직접 고른다
//   player.octave("UP");                   // 옥타브 키만 바꾼다: "UP"(+1) "OK"(+2) "DOWN"(−1) null(누르지 않음)
//   player.update(dt);                     // 화면을 그릴 때마다 부른다. dt는 초. 움직였으면 참을 돌려준다
//   player.pressed;                        // 지금 누르고 있는 키의 이름들
//
// 손의 기준은 '도'(일곱 키를 모두 누르고 엄지는 쉼 자리에 둔 자세)이다. 운지는 '도'에서 손가락을 떼는 동작과
// 반음 키, 옥타브 키를 누르는 동작을 겹친 것이라, 표에 없는 조합도 만들 수 있다.
import { Quaternion } from "three";

const ease = (u) => u * u * (3 - 2 * u), clamp = (x) => Math.min(1, Math.max(0, x));
const NOTE_KEYS = ["L1", "L2", "L3", "R1", "R2", "R3", "R4"], RANK = ["기본", "옥타브 키", "Express", "다른 운지"];
export const KEYS = [...NOTE_KEYS, "SHARP", "FLAT", "UP", "DOWN", "OK"];

export class ClariiminiPlayer {
  constructor(gltf) {
    const data = gltf.scene.userData.clariimini, find = (name) => gltf.scene.getObjectByName(name), quat = (a) => new Quaternion(...a), each = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, quat(v)]));
    this.scene = gltf.scene;
    this.notes = data.notes; // 운지 102개: id, note, device(기기에 나오는 이름), solfege, midi, freq, code, octave, keys, kind, confirmed
    this.seconds = data.rig.seconds; // 손가락 하나가 다 움직이는 시간
    this.overlap = data.rig.overlap; // 같은 손가락이 키를 바꿀 때, 앞의 동작이 이만큼 남으면 다음 동작을 시작한다
    this.fingers = Object.values(data.rig.fingers).map((f) => ({ name: `${f.hand}_${f.finger}`, acts: Object.keys(f.actions), joints: Object.entries(f.joints).map(([name, q]) => ({ node: find(name), rest: quat(q.rest), via: each(q.via), end: each(q.end) })) }));
    this.acts = {}; // 키 이름 -> at(지금 동작의 정도 0~1), to(갈 자리), lift(떼는 동작인가), touch(살이 닿아 있는 몫)
    Object.values(data.rig.fingers).forEach((f, i) => { for (const [k, a] of Object.entries(f.actions)) this.acts[k] = { at: 0, to: 0, lift: a.kind === "lift", touch: a.touch, finger: this.fingers[i] }; });
    this.nodes = Object.fromEntries(KEYS.map((k) => [k, [find(`key_${k}`), find(`key_${k}_on`)]]).filter(([, n]) => n[0] && n[1]));
    this.meshes = []; gltf.scene.traverse((o) => { if (o.morphTargetDictionary) this.meshes.push(o); });
    this.pose();
  }

  // 운지 이름, 음이름, MIDI 번호로 운지를 찾는다. 음이름과 번호는 기본 운지를 먼저 고른다
  find(key) {
    const s = String(key).replace("#", "♯"), n = this.notes.find((q) => q.id === key) ?? this.notes.filter((q) => q.note === s || q.midi === key).sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind))[0];
    if (!n) throw new Error(`운지표에 없는 이름입니다: ${key}`);
    return n;
  }
  play(key) { const n = this.find(key); this.keys(n.keys); return n; }

  keys(list) {
    const on = new Set(list); for (const k of on) if (!KEYS.includes(k)) throw new Error(`없는 키입니다: ${k}`);
    for (const f of this.fingers) if (f.acts.filter((k) => !this.acts[k].lift && on.has(k)).length > 1) throw new Error("한 손가락으로 두 키를 누를 수 없습니다");
    for (const [k, a] of Object.entries(this.acts)) a.to = a.lift ? +!on.has(k) : +on.has(k);
  }
  octave(key) { for (const k of ["UP", "DOWN", "OK"]) if (this.acts[k]) this.acts[k].to = +(k === key); }
  // 움직이지 않고 바로 그 자세가 된다
  snap() { for (const a of Object.values(this.acts)) a.at = a.to; this.pose(); }
  // 동작의 정도를 직접 정한다(0 '도'의 자리 ~ 1 끝). 천천히 살펴볼 때 쓴다
  set(key, x) { const a = this.acts[key]; for (const k of a.finger.acts) this.acts[k].at = this.acts[k].to = 0; a.at = clamp(x); a.to = x > 0.5 ? 1 : 0; this.pose(); }

  update(dt) {
    let moved = false; const d = dt / this.seconds, all = Object.values(this.acts);
    for (const a of all) if (a.to < a.at) { a.at = Math.max(a.to, a.at - d); moved = true; }
    for (const a of all) {
      if (a.to <= a.at || a.finger.acts.some((k) => this.acts[k] !== a && this.acts[k].at > this.overlap)) continue; // 같은 손가락이 먼저 누르던 키에서 떨어질 때까지 기다린다
      a.at = Math.min(a.to, a.at + d); moved = true;
    }
    if (moved) this.pose();
    return moved;
  }
  get still() { return Object.values(this.acts).every((a) => a.at === a.to); }
  // 떼는 동작은 눌린 살이 다 펴진 때부터, 누르는 동작은 살이 닿은 때부터 키의 색이 바뀐다
  on(key) { const a = this.acts[key], u = ease(a.at); return a.lift ? u < a.touch : u >= 1 - a.touch; }
  get pressed() { return KEYS.filter((k) => this.acts[k] && this.on(k)); }

  // 동작의 정도를 뼈, 차이 모양, 키의 색에 넣는다
  pose() {
    const m = {};
    for (const f of this.fingers) {
      // 곧장 가면 겉면이나 옆 키를 스치므로 살짝 들린 자세(via)를 거쳐 굽은 길로 간다
      const w = f.acts.map((k) => ease(this.acts[k].at)), rest = Math.max(0, 1 - w.reduce((s, u) => s + 2 * u - u * u, 0));
      for (const { node, rest: r, via, end } of f.joints) {
        let x = 0, y = 0, z = 0, s = 0; const add = (q, k) => { x += q.x * k; y += q.y * k; z += q.z * k; s += q.w * k; }; add(r, rest);
        f.acts.forEach((k, i) => { const u = w[i]; if (u) { add(via[k], 2 * u * (1 - u)); add(end[k], u * u); } });
        node.quaternion.set(x, y, z, s).normalize();
      }
      f.acts.forEach((k, i) => { const u = w[i], a = this.acts[k]; m[`shade_${k}`] = u; if (a.lift) { m[`${k}_release`] = clamp(u / a.touch); m[`${k}_lift`] = u; } else { m[`${k}_bend`] = u; m[`${k}_press`] = clamp((u - (1 - a.touch)) / a.touch); } });
    }
    for (const o of this.meshes) for (const [name, i] of Object.entries(o.morphTargetDictionary)) if (name in m) o.morphTargetInfluences[i] = m[name];
    for (const [k, [off, on]] of Object.entries(this.nodes)) { const p = this.on(k); off.scale.setScalar(p ? 0 : 1); on.scale.setScalar(p ? 1 : 0); }
  }
}
