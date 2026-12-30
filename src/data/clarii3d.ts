import data from "./clarii3d-fingerings.json";
import type { Accidental, LayerNum } from "./notes";

/**
 * 손 3D 미리보기(public/clarii-preview)의 운지 이름을 앱의 음에 대응시킨다.
 * 3D 쪽 midi는 국제 표기(C4 = 60)이고, 앱의 ResolvedNote.midi와 같은 기준이다.
 * 옥타브 층은 엄지 키로 구분한다. 반음은 ♯ 또는 ♭ 키 운지인지, 교차 운지인지로 고른다.
 */
interface Clarii3dEntry {
  id: string;
  midi: number;
  kind: string;
  keys: string[];
}

const ENTRIES = data as Clarii3dEntry[];

const THUMB_BY_LAYER: Record<LayerNum, string | null> = {
  [-1]: "DOWN",
  0: null,
  1: "UP",
  2: "OK",
};

const OCTAVE_THUMBS = ["DOWN", "UP", "OK"];

/** 앱의 키 이름(K1~K7)을 3D 쪽 이름(L1~R4)으로 바꾼다. */
const APP_TO_3D_KEY: Record<string, string> = {
  K1: "L1", K2: "L2", K3: "L3", K4: "R1", K5: "R2", K6: "R3", K7: "R4",
};

function sameKeySet(a: string[], b: Set<string>): boolean {
  return a.length === b.size && a.every((key) => b.has(key));
}

/**
 * 앱의 음에 맞는 3D 운지 id를 고른다. 맞는 운지가 없으면 null을 돌려준다.
 * crossKeys를 주면 그 교차 운지의 키 조합과 같은 3D 운지를 고른다.
 */
export function find3dFingeringId(
  midi: number,
  layer: LayerNum,
  accidental: Accidental,
  method: "accidental" | "cross",
  crossKeys?: string[],
): string | null {
  const thumb = THUMB_BY_LAYER[layer];
  const wanted = crossKeys
    ? new Set([...crossKeys.map((key) => APP_TO_3D_KEY[key] ?? key), ...(thumb ? [thumb] : [])])
    : null;
  const candidates = ENTRIES.filter((entry) => {
    if (entry.midi !== midi) return false;
    if (thumb) {
      if (!entry.keys.includes(thumb)) return false;
    } else if (entry.keys.some((key) => OCTAVE_THUMBS.includes(key))) {
      return false;
    }
    if (wanted) return sameKeySet(entry.keys, wanted);
    const hasSharp = entry.keys.includes("SHARP");
    const hasFlat = entry.keys.includes("FLAT");
    if (accidental === "sharp" && method === "accidental") return hasSharp && !hasFlat;
    if (accidental === "flat" && method === "accidental") return hasFlat && !hasSharp;
    return !hasSharp && !hasFlat;
  });
  const best = candidates.find((entry) => entry.kind === "기본") ?? candidates[0];
  return best ? best.id : null;
}
