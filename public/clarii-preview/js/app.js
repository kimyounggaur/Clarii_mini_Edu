// 앱용 GLB 확인 화면: 음 고르기, 옥타브 키, 다른 운지, 키를 직접 누르기, 보는 방향, 천천히, 뼈 보기, 속도 재기. 운지는 GLB 안의 표(player.notes)를 그대로 쓴다
import { makeStage, VIEW } from "./stage.js";
import { CHECKS, CODE, FILES, SHOTS, SIZE } from "./facts.js";
const $ = (i) => document.getElementById(i), calm = matchMedia("(prefers-reduced-motion:reduce)").matches, FILE = "glb/clariimini_hands_web.glb"; // 앱용 GLB 원본 (이진)
const KO = ["도", "도♯", "레", "레♯", "미", "파", "파♯", "솔", "솔♯", "라", "라♯", "시"], EN = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"], OCT = { "-1": "DOWN", 0: "", 1: "UP", 2: "OK" }, LEVEL = { DOWN: -1, UP: 1, OK: 2 }, SIGN = { SHARP: "♯", FLAT: "♭", DOWN: "−1", UP: "+1", OK: "OK" }, THUMB = ["DOWN", "UP", "OK"];
const NOTE = ["L1", "L2", "L3", "R1", "R2", "R3", "R4"], WHO = { L1: "왼손 검지", L2: "왼손 중지", L3: "왼손 약지", SHARP: "왼손 새끼", FLAT: "왼손 새끼", R1: "오른손 검지", R2: "오른손 중지", R3: "오른손 약지", R4: "오른손 새끼" }, en = (m) => EN[m % 12] + (Math.floor(m / 12) - 1);
const same = (a, b) => a.size === b.length && b.every((x) => a.has(x)), on = (id, v) => $(id).setAttribute("aria-pressed", String(v)), html = (id, s) => { $(id).innerHTML = s; };
let S = null, P = null, notes = [], L = 0, step = 0, cur = null, keys = new Set(NOTE), run = 0, slow = false, sec = 0;
let wanted = new URLSearchParams(location.search).get("f");
function pickWanted() { const n = wanted && P && P.find(wanted); if (n) choose(n.id); }
window.addEventListener("message", (e) => { if (e.origin !== location.origin || !e.data || typeof e.data.f !== "string") return; wanted = e.data.f; pickWanted(); });

html("oct", [-1, 0, 1, 2].map((v) => `<button type="button" data-l="${v}">${v === 0 ? "누르지 않음" : v === 2 ? "OK<small>+2옥타브</small>" : `${v > 0 ? "+1" : "−1"}<small>${v > 0 ? "한 옥타브 위" : "한 옥타브 아래"}</small>`}</button>`).join(""));
html("keys", (() => { let c = 1, w = "", b = ""; for (let s = 0; s <= 12; s++) { const n = KO[s % 12]; if (n.includes("♯")) b += `<button type="button" class="b" style="grid-column:${c - 1}/span 2" data-s="${s}">${n}</button>`; else { w += `<button type="button" class="w" style="grid-column:${c}/span 2" data-s="${s}">${n}<small></small></button>`; c += 2; } } return b + w; })());
html("pads", [["왼손", "L1", "L2", "L3", "SHARP", "FLAT"], ["오른손", "R1", "R2", "R3", "R4"]].map(([n, ...k]) => `<div class="row"><span>${n}</span>${k.map((q) => `<button type="button" data-k="${q}" class="${SIGN[q] ? "side" : "round"}" aria-label="${WHO[q]}, ${SIGN[q] || NOTE.indexOf(q) + 1 + "번"} 키">${SIGN[q] || NOTE.indexOf(q) + 1}</button>`).join("")}</div>`).join(""));
html("views", Object.entries(VIEW).map(([k, v]) => `<button type="button" data-v="${k}">${v[0]}</button>`).join(""));
html("shots", SHOTS.map(([id, t, s, v]) => `<button type="button" data-id="${id}" data-view="${v}" aria-pressed="false"><img src="./png/${id}.webp" width="600" height="800" loading="lazy" alt="${t}, ${s}"><b>${t}</b><small>${s}</small></button>`).join(""));
html("files", FILES.map(([n, s, d]) => `<tr><th scope="row"><code>${n}</code></th><td data-l="크기">${s}</td><td data-l="내용">${d}</td></tr>`).join("")); html("checks", CHECKS.map(([a, b, c]) => `<tr><th scope="row">${a}</th><td data-l="기준">${b}</td><td data-l="결과" class="new">${c}</td></tr>`).join("")); $("code").textContent = CODE;

const dots = (n) => { const d = (k) => `<i class="${n.keys.includes(k) ? "on" : ""}"></i>`; return `<span class="dots">${NOTE.slice(0, 3).map(d).join("")}<em>${n.keys.includes("SHARP") ? "♯" : n.keys.includes("FLAT") ? "♭" : ""}</em>${NOTE.slice(3).map(d).join("")}</span>`; };
/** 한 음을 내는 모든 운지. 고른 옥타브 키를 쓰는 것이 먼저 온다 */
const ways = (m) => notes.filter((n) => n.midi === m).sort((a, b) => ((LEVEL[b.octave] || 0) === L) - ((LEVEL[a.octave] || 0) === L));
function paint() {
  const press = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", String(f(b)))), oct = THUMB.find((k) => keys.has(k)), down = NOTE.filter((k) => keys.has(k));
  press("#oct button", (b) => (OCT[b.dataset.l] || undefined) === oct); press("#keys button", (b) => Boolean(cur) && cur.midi === 60 + 12 * L + +b.dataset.s); press("#pads button", (b) => keys.has(b.dataset.k)); press("#shots button", (b) => cur?.id === b.dataset.id); document.querySelectorAll("#keys .w small").forEach((e) => { e.textContent = en(60 + 12 * L + +e.parentNode.dataset.s); });
  $("nname").textContent = cur ? cur.solfege : "이름 없는 조합"; html("ninfo", cur ? `${cur.note} · 기기에는 ${cur.device} <code>${cur.id}</code>` : "직접 누른 키");
  const W = cur ? ways(cur.midi) : []; html("ways", W.map((n) => `<button type="button" data-id="${n.id}" aria-pressed="${n === cur}">${dots(n)}${n.octave ? `<b>${SIGN[n.octave]} 키</b>` : n.kind === "Express" ? "<b>Express</b>" : ""}${n.confirmed ? "" : "<u>소리 확인</u>"}</button>`).join("")); $("wn").textContent = cur ? `${W.length}가지` : "";
  let t = down.length === 7 ? "일곱 키를 모두 누릅니다." : down.length ? `${down.map((k) => NOTE.indexOf(k) + 1).join(", ")}번 키를 누릅니다.` : "음표 키를 모두 뗍니다."; if (keys.has("SHARP") || keys.has("FLAT")) t += ` 왼손 새끼로 ${keys.has("SHARP") ? "♯" : "♭"} 키를 누릅니다.`; if (oct) t += ` 왼손 엄지로 ${SIGN[oct]} 키를 누릅니다.`;
  if (!cur) t += " 파일에 이름을 붙인 운지는 아니지만, 손가락 동작을 조합하므로 이 자세도 만들 수 있습니다."; else if (!cur.confirmed) t += " 옛 설명서에만 있는 운지라 악기로 소리를 확인해야 합니다."; else if (cur.kind === "Express") t += " 옥타브 키 없이 내는 Express 운지입니다."; $("hint").textContent = t;
}
/** 고른 운지의 PNG. 옥타브 키를 쓰는 음은 정면과 손별 그림을 기준 옥타브의 것과 함께 쓴다 */
const FOUR = [["both", "정면", "t", "0%"], ["left", "왼손", "q", "30%"], ["right", "오른손", "q", "70%"], ["thumb", "뒤쪽 엄지", "t", "100%"]];
function pngs() {
  const o = THUMB.find((k) => keys.has(k)), rest = [...keys].filter((k) => !THUMB.includes(k)), base = cur && (o ? notes.find((n) => n.kind === "기본" && same(new Set(rest), n.keys)) : /^express-/.test(cur.id) ? null : cur); $("four").hidden = !base;
  $("fnote").textContent = !cur ? "이름을 붙인 운지가 아니어서 PNG가 없습니다." : !base ? "낮은 Express 운지는 GLB에서만 지원하고 PNG는 만들지 않았습니다." : o ? `정면과 손별 그림은 같은 손가락을 쓰는 기준 옥타브의 ${base.solfege}(${base.note}) 그림을 함께 씁니다. 뒤쪽 그림의 테두리는 누른 ${SIGN[o]} 키의 모양이고, 끊긴 선은 엄지에 가린 부분입니다.` : "";
  if (base) html("four", FOUR.map(([d, t, c, x]) => { const oct = o && d === "thumb", id = oct ? cur.id : base.id, dir = oct ? "octave" : d; return `<figure><div class="p ${c}" role="img" aria-label="${(oct ? cur : base).solfege} ${(oct ? cur : base).note}, ${t}에서 본 그림" style="--u:url(${new URL(oct ? `./png/octave/${id}.webp` : `./png/four/${id}.webp`, document.baseURI).href});--x:${oct ? "0" : x}"></div><figcaption>${t}${oct ? `, ${SIGN[o]} 키` : ""}<br><code>png/${dir}/${id}.png</code></figcaption></figure>`; }).join(""));
}
function go(n, jump) { cur = n; keys = new Set(n.keys); S && S.set([...keys], jump); paint(); pngs(); }
function pick(s, l = L) { L = l; step = s; const m = 60 + 12 * l + s, w = ways(m); go(w.find((n) => (LEVEL[n.octave] || 0) === l && n.kind !== "다른 운지") || w[0]); }
/** 운지 하나를 고른다. 건반의 옥타브도 그 음에 맞춘다 */
function choose(id) { const n = P.find(id); L = LEVEL[n.octave] ?? (n.midi >= 60 && n.midi <= 72 ? 0 : Math.floor((n.midi - 60) / 12)); step = n.midi - 60 - 12 * L; go(n); }
function free(list) { keys = new Set(list); cur = notes.find((n) => same(keys, n.keys)) || null; if (cur) return choose(cur.id); S.set([...keys]); paint(); pngs(); }
function halt() { clearTimeout(run); run = 0; on("play", false); $("play").textContent = "차례로 보기"; }
function setSlow(v) { slow = v; P.seconds = sec * (v ? 9 : 1.5); on("slow", v); }

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b || !S) return; const d = b.dataset; if (b.id !== "speed") $("rate").hidden = true;
  if (d.v) return S.show(d.v); if (b.id === "frame") return S.show("thumb");
  if (b.id === "slow") return setSlow(!slow); if (b.id === "bones" || b.id === "ghost") { const v = b.getAttribute("aria-pressed") !== "true"; on(b.id, v); return b.id === "bones" ? S.bones(v) : S.hide(v); }
  const playing = run; halt();
  if (d.l) { L = +d.l; if (cur) pick(step, L); else free([...[...keys].filter((k) => !THUMB.includes(k)), ...(OCT[d.l] ? [OCT[d.l]] : [])]); }
  else if (d.s) pick(+d.s); else if (d.k) { const n = new Set(keys); if (n.has(d.k)) n.delete(d.k); else { if (SIGN[d.k]) { n.delete("SHARP"); n.delete("FLAT"); } n.add(d.k); } free(n); }
  else if (d.id) { choose(d.id); if (d.view) { S.show(d.view); $("stage").scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }); } }
  else if (b.id === "play" && !playing) { const q = [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0]; let i = 0; on("play", true); $("play").textContent = "멈추기"; const next = () => { if (i >= q.length) return halt(); pick(q[i++]); run = setTimeout(next, slow ? 2600 : 850); }; next(); }
  else if (b.id === "speed") { b.disabled = true; const r = $("rate"); r.hidden = false; r.textContent = "3초 동안 재는 중입니다"; const m = await S.measure(); r.textContent = `1초에 ${Math.round(m.fps)}장 (${m.size.join("×")})`; b.disabled = false; S.set([...keys]); }
});
async function bytes() {
  const r = await fetch(FILE); if (!r.ok) throw new Error(`${FILE} ${r.status}`);
  const total = Number(r.headers.get("content-length")) || SIZE, rd = r.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $("wbar").value = Math.min(0.97, got / total); }
  const out = new Uint8Array(got); let o = 0; for (const part of parts) { out.set(part, o); o += part.length; } return out.buffer;
}
(async () => {
  try {
    S = await makeStage($("stage"), { calm, pad: 66, load: bytes }); P = S.player; notes = P.notes; sec = P.seconds; const win = $("win"); S.frame = () => (win.offsetWidth ? [win.offsetLeft, win.offsetTop, win.offsetWidth, win.offsetHeight] : null);
    S.onView = (v) => { document.querySelectorAll("#views button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v))); if (v) { $("stage").dataset.v = v; $("stage").classList.toggle("nowin", v === "thumb" || v === "player" || v === "right"); } };
    setSlow(false); S.show("front", true); go(P.find("low-c4"), true); $("wait").remove(); window.S = S; pickWanted(); document.documentElement.dataset.ready = "1";
  } catch (e) { console.error(e); $("wtext").textContent = "이 기기에서는 3D를 열지 못했습니다. 다른 기기나 최신 브라우저에서 열어 주세요."; $("wbar").remove(); $("stage").classList.add("nowin"); document.documentElement.dataset.ready = "0"; }
})();
