// 共用物件。renderer、scene、共用 uniform 和跨模組會改寫的狀態；其他在 index.html 建立的物件由它掛到 ctx 上（getter）。
import * as THREE from "three";
import { createAincradMoodUniforms } from "../cinema-chunks.js";

// 不用對數深度（每個材質寫 gl_FragDepth 會讓 early-Z 失效）。也不用反向深度：共用天空的星星寫在 z = w × 0.99999
// 畫布不要 MSAA。場景全畫在 render target 上，畫布只收最後一張全螢幕四邊形，沒有邊可以抗鋸齒
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const moodUniforms = createAincradMoodUniforms();
const tdSharedTime = { value: 0.0 };
const tdSharedIsDay = { value: 1.0 };
// ?tdFreeze=1 回歸基準模式。uTime 固定 100.0、模擬 dt = 0（NPC、遊隼、冰晶、風線、閃爍都停在 uTime = 100 的狀態）、
// 每幀 dt 固定 1/60、天空鎖定時刻、雲海品質自動降級關閉；配合 __td.f10Reset() 讓同一機位每次拍到完全一樣的畫面。
const TD_FREEZE = new URLSearchParams(location.search).get("tdFreeze") === "1";
const TD_FREEZE_T = 100.0;

// 近面維持 0.25。技術規格寫 0.5，但大廳牆的碰撞半徑只有 0.3 m，0.5 會貼牆看穿
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.25, 25000);
camera.position.set(1250, 980, 1550);

const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postGeo = new THREE.PlaneGeometry(2, 2);

// 會被不同模組改寫的狀態（原本是 index.html 裡的 let）
export const state = { isDayMode: true, duskT: 0.0, tdEmberFrame: 0 };
// 之後由 index.html 掛上 camera、compositeMat 等物件
export const ctx = {};


export { TD_FREEZE, TD_FREEZE_T, camera, moodUniforms, postCam, postGeo, renderer, scene, tdSharedIsDay, tdSharedTime };
