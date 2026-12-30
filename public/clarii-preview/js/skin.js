// 클라리 미니 양손 GLB에 확인 화면과 같은 살결과 그늘을 입힌다 (three.js r162 이상, WebGL2). 안 써도 GLB는 그대로 보인다
//
//   dressClariimini(gltf);          // GLB를 불러온 뒤 한 번
//
// 살 속으로 번지는 빛은 붉을수록 멀리 간다. 그래서 색마다 다른 만큼 흐린 노멀로 밝기를 구하고, 번들거림만 또렷한 노멀을 쓴다.
// 악기의 검은 겉면은 색보다 비친 빛으로 보이므로, 정점 색에 담긴 그늘만큼 비친 빛도 줄인다.
import { ShaderChunk, Vector3 } from "three";

const WRAP = { value: new Vector3(0.36, 0.17, 0.11) };
// 그림자의 가장자리를 부드럽게: 점마다 돌려 가며 원 안의 16곳을 본다. light.shadow.radius가 번지는 너비(그림자 그림의 칸 수)이다.
// 새로 나온 three.js(r182 이후)는 스스로 이렇게 하므로, 찾는 줄이 없으면 그대로 둔다
const SOFT = ShaderChunk.shadowmap_pars_fragment.replace(/#if defined\( SHADOWMAP_TYPE_PCF \)\s+vec2 texelSize[\s\S]*?#elif defined\( SHADOWMAP_TYPE_VSM \)/, `#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT )
      vec2 wide = max( shadowRadius, 1.0 ) / shadowMapSize; float turn = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), sum = 0.0;
      for ( int i = 0; i < 16; i ++ ) { float r = sqrt( ( float( i ) + 0.5 ) / 16.0 ), t = float( i ) * 2.399963 + turn; sum += texture2DCompare( shadowMap, shadowCoord.xy + wide * r * vec2( cos( t ), sin( t ) ), shadowCoord.z ); }
      shadow = sum / 16.0;
    #elif defined( SHADOWMAP_TYPE_VSM )`);

export function dressClariimini(gltf) {
  const done = new Set(), arm = { value: 0 };
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false; o.receiveShadow = true;
    const m = o.material, hand = /^(Skin|SkinEnd|Nail)$/.test(m.name); o.castShadow = !/^(Nail|SkinEnd)$/.test(m.name); // 손톱과 팔 끝의 그림자는 얼룩처럼 보인다
    if (o.isSkinnedMesh) arm.value = o.skeleton.bones.findIndex((b) => /^forearm/.test(b.name));
    if (done.has(m)) return; done.add(m);
    for (const k of ["map", "normalMap", "roughnessMap"]) if (m[k]) m[k].anisotropy = 8;
    if (hand) { m.normalScale.set(Math.sign(m.normalScale.x), Math.sign(m.normalScale.y)); skin(m, m.name === "Nail" ? 1 : 0, arm); } else body(m);
  });
}

function body(m) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <shadowmap_pars_fragment>", SOFT).replace("#include <aomap_fragment>", `#include <aomap_fragment>
      #if defined( USE_COLOR_ALPHA ) || defined( USE_COLOR )
        float open = clamp((vColor.g - 0.055) / 0.945, 0.0, 1.0); reflectedLight.indirectSpecular *= mix(0.08, 1.0, open); reflectedLight.directSpecular *= smoothstep(0.0, 0.5, open); reflectedLight.directDiffuse *= mix(0.3, 1.0, smoothstep(0.02, 0.35, open));
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= mix(0.05, 1.0, smoothstep(0.15, 0.8, open)); clearcoatSpecularDirect *= smoothstep(0.0, 0.5, open);
        #endif
      #endif`);
  };
  m.customProgramCacheKey = () => "clariimini-body"; m.needsUpdate = true;
}

function skin(m, nail, arm) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWrap = WRAP; sh.uniforms.uArm = arm; const K = nail.toFixed(1);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n uniform float uArm; varying float vArm;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vArm = 0.0;\n #ifdef USE_SKINNING\n vArm = dot(vec4(equal(skinIndex, vec4(uArm))), skinWeight);\n #endif");
    const direct = ShaderChunk.lights_physical_pars_fragment.replace(/reflectedLight\.directDiffuse \+= irradiance \* (BRDF_Lambert\( material\.diffuseColor \)|diffuseBRDF \* \( 1\.0 - F \));\s*\}/, `
      vec3 nl = vec3(dot(gNr, directLight.direction), dot(gNg, directLight.direction), dot(gNb, directLight.direction)), wr = uWrap * (1.0 - 0.7 * ${K}), dw = clamp((nl + wr) / (1.0 + wr), 0.0, 1.0);
      reflectedLight.directDiffuse += dw * dw * (vec3(1.0) + 0.35 * wr) * directLight.color * $1;
    }`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n uniform vec3 uWrap; varying float vArm; vec3 gNr, gNg, gNb;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        gNr = gNg = gNb = normal;
        #ifdef USE_NORMALMAP_TANGENTSPACE
        { vec2 sz = vec2(textureSize(normalMap, 0)), dx = dFdx(vNormalMapUv) * sz, dy = dFdy(vNormalMapUv) * sz; float lod = 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-6)), up = log2(max(sz.x, 1024.0) / 4096.0); vec3 q;
          q = textureLod(normalMap, vNormalMapUv, max(lod, 3.3 + up)).xyz * 2.0 - 1.0; q.xy *= normalScale; gNr = normalize(tbn * q);
          q = textureLod(normalMap, vNormalMapUv, max(lod, 2.4 + up)).xyz * 2.0 - 1.0; q.xy *= normalScale; gNg = normalize(tbn * q);
          q = textureLod(normalMap, vNormalMapUv, max(lod, 1.6 + up)).xyz * 2.0 - 1.0; q.xy *= normalScale; gNb = normalize(tbn * q);
          q = textureLod(normalMap, vNormalMapUv, max(lod + 0.35, 0.9 + up)).xyz * 2.0 - 1.0; q.xy *= normalScale * 0.8; normal = normalize(tbn * q); }
        #endif
        vec3 eye = normalize(vViewPosition); normal = normalize(mix(normal, nonPerturbedNormal, 0.45 * (1.0 - smoothstep(0.02, 0.30, dot(nonPerturbedNormal, eye))))); normal = normalize(normal + eye * max(0.0, 0.1 - dot(normal, eye)));`)
      .replace("#include <lights_fragment_maps>", ShaderChunk.lights_fragment_maps.replace(/(iblIrradiance|irradiance) \+= getIBLIrradiance\( geometryNormal \);/, "$1 += vec3(getIBLIrradiance(gNr).r, getIBLIrradiance(gNg).g, getIBLIrradiance(gNb).b);"))
      .replace("#include <shadowmap_pars_fragment>", SOFT)
      .replace("#include <lights_physical_pars_fragment>", direct)
      // 그림자의 가장자리는 붉게 번진다. 빛을 비껴 받는 살은 이미 어두우므로 그림자를 거두어, 손등과 손목 사이에 얼룩이 생기지 않게 한다. 손가락이 멀리 아래팔에 드리운 그림자도 고르게 편다
      .replace("#include <lights_fragment_begin>", ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/g, "directLight.color *= ( directLight.visible && receiveShadow ) ? pow( vec3( mix( 1.0, mix( $1, 0.80, smoothstep( 0.05, 0.95, vArm ) ), smoothstep( 0.0, 0.42, dot( gNr, directLight.direction ) ) ) ), vec3( 0.55, 0.95, 1.15 ) ) : vec3( 1.0 );"))
      // 정점 색에 담긴 그늘만큼 번들거림도 줄인다
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        #if defined( USE_COLOR_ALPHA ) || defined( USE_COLOR )
          float gloss = clamp((vColor.g - 0.36) / 0.60, 0.0, 1.0); gloss *= gloss; reflectedLight.indirectSpecular *= gloss; reflectedLight.directSpecular *= mix(1.0, gloss, 0.5);
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= gloss; clearcoatSpecularDirect *= mix(1.0, gloss, 0.5);
          #endif
        #endif`);
  };
  m.customProgramCacheKey = () => `clariimini-skin-${nail}`; m.needsUpdate = true;
}
