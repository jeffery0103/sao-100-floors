import * as THREE from 'three';
import { launchLinkStartLogin } from '../../shared/link-start-login.js';
import { createAincradCinemaPipeline } from '../floor-001/aincrad-lighting.js';
import { createFloor73Audio } from './audio-synth.js?v=10';
import { createDialogueEngine, loadLlmConfig, saveLlmConfig } from './dialogue-engine.js?v=10';
import { buildFloor73World } from './world-builder.js?v=10';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.55));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x262e42);
scene.fog = new THREE.FogExp2(0x283044, 0.014);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.15, 160);
const pipeline = createAincradCinemaPipeline(renderer, camera);
if (pipeline) pipeline.setMood('dusk');

// Lighting (Golden-Dusk Whisper Market Town)
const hemi = new THREE.HemisphereLight(0xa8c6e8, 0x463a2e, 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd9a3, 2.1);
sun.position.set(18, 28, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 2;
sun.shadow.camera.far = 90;
sun.shadow.camera.left = -30;
sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30;
sun.shadow.camera.bottom = -30;
sun.shadow.bias = -0.0005;
scene.add(sun);

const world = buildFloor73World(scene);
const audio = createFloor73Audio();

// HUD & Panel Elements
const hudIds = ['hud-tl', 'hud-tr', 'hud-obj', 'hud-toolbar', 'hud-controls'];
const promptEl = document.getElementById('hud-prompt');
const toastEl = document.getElementById('hud-toast');
const objTextEl = document.getElementById('obj-text');
const flagKaitoEl = document.getElementById('flag-kaito');
const flagMimicEl = document.getElementById('flag-mimic');
const llmBadgeEl = document.getElementById('hud-llm-badge');
const minimapCtx = document.getElementById('minimap').getContext('2d');

const dialogPanel = document.getElementById('dialog-panel');
const dlgName = document.getElementById('dlg-name');
const dlgRole = document.getElementById('dlg-role');
const chatLog = document.getElementById('chat-log');
const quickChips = document.getElementById('quick-chips');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const guessBar = document.getElementById('guess-bar');
const waveformWrap = document.querySelector('.waveform-wrap');

const llmModal = document.getElementById('llm-modal');
const llmProvider = document.getElementById('llm-provider');
const llmEndpoint = document.getElementById('llm-endpoint');
const llmModel = document.getElementById('llm-model');
const llmApikey = document.getElementById('llm-apikey');
const clearBanner = document.getElementById('clear-banner');

let activeNpcId = null;
let started = false;
let firstPerson = false;
let toastTimer = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3400);
}

const dialogue = createDialogueEngine({
  onKaitoSolved() {
    flagKaitoEl.textContent = '◆ 二十問箱：已解開（黃銅音叉）';
    flagKaitoEl.classList.add('done');
    audio.playChime();
    showToast('解開海斗的二十問遺物箱！獲得線索：黃銅音叉');
  },
  onCorridorCleared() {
    flagMimicEl.textContent = '◆ 真偽審判：已識破擬態偶';
    flagMimicEl.classList.add('done');
    objTextEl.textContent = '真偽迴廊青銅大門已開啟！可繼續探索書市或重洗偽裝者再挑戰一次。';
    world.openBronzeGate();
    audio.playGateUnlock();
    clearBanner.hidden = false;
  }
});

function syncLlmBadge() {
  const cfg = loadLlmConfig();
  if (cfg.provider !== 'offline' && cfg.apiKey) {
    llmBadgeEl.textContent = `LIVE: ${cfg.provider.toUpperCase()}`;
    llmBadgeEl.classList.add('live');
  } else {
    llmBadgeEl.textContent = 'OFFLINE ENGINE';
    llmBadgeEl.classList.remove('live');
  }
}

function appendRichText(parent, text) {
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      parent.appendChild(document.createTextNode(text.slice(last, match.index)));
    }
    const token = match[0];
    if (token.startsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2);
      parent.appendChild(strong);
    } else {
      const code = document.createElement('code');
      code.textContent = token.slice(1, -1);
      parent.appendChild(code);
    }
    last = regex.lastIndex;
  }
  if (last < text.length) {
    parent.appendChild(document.createTextNode(text.slice(last)));
  }
}

function appendChat(role, text) {
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  appendRichText(div, text);
  chatLog.appendChild(div);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function openDialogue(charId) {
  const char = dialogue.getCharacter(charId);
  if (!char) return;
  activeNpcId = charId;
  dialogPanel.hidden = false;
  waveformWrap.classList.remove('stutter');
  dlgName.textContent = char.name;
  dlgRole.textContent = char.role;

  chatLog.innerHTML = '';
  const hist = dialogue.getHistory(charId);
  if (hist.length === 0) {
    appendChat('npc', char.greeting);
  } else {
    hist.forEach((m) => appendChat(m.role, m.text));
  }

  quickChips.innerHTML = '';
  (char.chips || []).forEach((label) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = label;
    btn.addEventListener('click', () => sendQuestion(label));
    quickChips.appendChild(btn);
  });

  // Render Guess / Accuse action bar for Gatekeepers or Kaito
  guessBar.innerHTML = '';
  if (charId.startsWith('gatekeeper-')) {
    guessBar.hidden = false;
    const tip = document.createElement('span');
    tip.textContent = '確認對話邏輯矛盾與發條聲紋後，可執行指認：';
    const accuseBtn = document.createElement('button');
    accuseBtn.type = 'button';
    accuseBtn.className = 'sao-btn danger';
    accuseBtn.textContent = '⚡ 指認這具為擬態偽裝者！';
    accuseBtn.addEventListener('click', () => {
      const res = dialogue.accuseGatekeeper(charId);
      appendChat('sys', res.message);
      if (!res.correct) audio.playStutter();
    });
    guessBar.append(tip, accuseBtn);
  } else if (charId === 'kaito' && !dialogue.getFlags().kaitoSolved) {
    guessBar.hidden = false;
    const guessInput = document.createElement('input');
    guessInput.type = 'text';
    guessInput.placeholder = '輸入箱內物品猜測...';
    guessInput.style.cssText = 'flex:1;min-width:140px;padding:6px 10px;background:rgba(0,0,0,0.4);border:1px solid rgba(255,255,255,0.22);color:#ebe7df;font-size:12.5px;';
    const guessBtn = document.createElement('button');
    guessBtn.type = 'button';
    guessBtn.className = 'sao-btn primary';
    guessBtn.textContent = '提交猜測';
    const submitGuess = () => {
      const val = guessInput.value.trim();
      if (!val) return;
      const res = dialogue.guessKaitoBox(val);
      appendChat('sys', res.message);
      guessInput.value = '';
      if (res.correct) guessBar.hidden = true;
    };
    guessBtn.addEventListener('click', submitGuess);
    guessInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitGuess();
      }
    });
    guessBar.append(guessInput, guessBtn);
  } else {
    guessBar.hidden = true;
  }

  audio.playChime();
  chatInput.focus();
}

async function sendQuestion(text) {
  if (!activeNpcId || !text.trim()) return;
  const clean = text.trim();
  chatInput.value = '';
  appendChat('user', clean);

  const res = await dialogue.ask(activeNpcId, clean);
  appendChat('npc', res.reply);
  if (res.stutter) {
    waveformWrap.classList.add('stutter');
    audio.playStutter();
  } else {
    waveformWrap.classList.remove('stutter');
  }
}

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  sendQuestion(chatInput.value);
});

document.getElementById('dlg-close').addEventListener('click', () => {
  dialogPanel.hidden = true;
  activeNpcId = null;
});

// LLM Modal Controls
function refreshModalFields() {
  const p = llmProvider.value;
  document.getElementById('row-endpoint').hidden = p !== 'openai';
  document.getElementById('row-model').hidden = p === 'offline';
  document.getElementById('row-apikey').hidden = p === 'offline';
  if (p === 'gemini' && !llmModel.value) llmModel.value = 'gemini-2.5-flash';
  if (p === 'openai' && !llmModel.value) llmModel.value = 'gpt-4o-mini';
}

document.getElementById('btn-llm').addEventListener('click', () => {
  const cfg = loadLlmConfig();
  llmProvider.value = cfg.provider;
  llmEndpoint.value = cfg.endpoint;
  llmModel.value = cfg.model;
  llmApikey.value = cfg.apiKey;
  refreshModalFields();
  llmModal.hidden = false;
});
llmProvider.addEventListener('change', refreshModalFields);
document.getElementById('llm-close').addEventListener('click', () => { llmModal.hidden = true; });
document.getElementById('llm-save').addEventListener('click', () => {
  saveLlmConfig({
    provider: llmProvider.value,
    endpoint: llmEndpoint.value.trim(),
    model: llmModel.value.trim(),
    apiKey: llmApikey.value.trim()
  });
  syncLlmBadge();
  llmModal.hidden = true;
  showToast('已更新 LLM 對話引擎設定');
});
document.getElementById('llm-clear').addEventListener('click', () => {
  saveLlmConfig({ provider: 'offline', apiKey: '' });
  syncLlmBadge();
  llmModal.hidden = true;
  showToast('已切回免 Key 離線推理引擎');
});

// Toolbar Buttons
document.getElementById('btn-audio').addEventListener('click', (e) => {
  const muted = audio.setMuted(!audio.isMuted());
  e.currentTarget.textContent = muted ? '♪ 聲景：關' : '♪ 聲景：開';
});
document.getElementById('btn-cam').addEventListener('click', (e) => {
  firstPerson = !firstPerson;
  world.playerMesh.visible = !firstPerson;
  e.currentTarget.textContent = firstPerson ? '視角：第一人稱' : '視角：第三人稱';
});
document.getElementById('btn-reset-trial').addEventListener('click', () => {
  dialogue.resetTrial();
  world.resetBronzeGate();
  flagMimicEl.textContent = '◇ 真偽審判：未識破';
  flagMimicEl.classList.remove('done');
  clearBanner.hidden = true;
  showToast('已重新洗牌三具守門偶中的擬態偽裝者！');
});
document.getElementById('clear-close').addEventListener('click', () => { clearBanner.hidden = true; });

// Input & Camera Controls
const keys = new Set();
let yaw = 0;
let pitch = 0.28;
let camDist = 6.2;
let dragging = false;
let lastX = 0;
let lastY = 0;
let nearestNpc = null;
let nearestProp = null;
let seatedBench = null;
let velY = 0;
let grounded = true;

function standUp() {
  if (!seatedBench) return;
  world.playerMesh.position.x = seatedBench.x + Math.sin(seatedBench.seatYaw) * 1.35;
  world.playerMesh.position.z = seatedBench.z + Math.cos(seatedBench.seatYaw) * 1.35;
  world.playerMesh.position.y = world.getGroundHeight(world.playerMesh.position.x, world.playerMesh.position.z);
  seatedBench = null;
  grounded = true;
  velY = 0;
  audio.playStep();
}

function interactWithProp(prop) {
  if (prop.type === 'seat') {
    if (seatedBench?.benchId === prop.benchId) {
      standUp();
      return;
    }
    seatedBench = prop;
    velY = 0;
    grounded = true;
    world.playerMesh.position.set(prop.seatPos.x, prop.seatPos.y, prop.seatPos.z);
    world.playerMesh.rotation.y = prop.seatYaw;
    audio.playChime();
    showToast(`坐在「${prop.label}」上休息中（按 Space / E / WASD 起身）`);
  } else if (prop.type === 'brazier') {
    world.flareBrazier(prop.brazierIdx);
    audio.playFlame();
    showToast('撥旺了哥德式黃銅火盆，暖橘火光驅散周圍濃霧。');
  } else if (prop.type === 'inspect') {
    audio.playChime();
    showToast(`【${prop.title}】${prop.text.replace(/`/g, '')}`);
  }
}

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (e.key === 'Escape') {
      dialogPanel.hidden = true;
      llmModal.hidden = true;
      activeNpcId = null;
      document.activeElement.blur();
    }
    return;
  }
  keys.add(e.code);
  if (e.code === 'Space' && started && dialogPanel.hidden && llmModal.hidden) {
    e.preventDefault();
    if (seatedBench) {
      standUp();
    } else if (grounded) {
      velY = 7.6;
      grounded = false;
      audio.playJump();
    }
  }
  if (e.code === 'KeyE' && started && dialogPanel.hidden && llmModal.hidden) {
    if (seatedBench) {
      standUp();
    } else if (nearestNpc) {
      openDialogue(nearestNpc.id);
    } else if (nearestProp) {
      interactWithProp(nearestProp);
    }
  }
  if (e.code === 'Escape') {
    dialogPanel.hidden = true;
    llmModal.hidden = true;
    activeNpcId = null;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
});
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('pointermove', (e) => {
  if (!dragging || !started) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  yaw -= dx * 0.005;
  pitch = Math.max(-0.25, Math.min(1.15, pitch + dy * 0.004));
});
canvas.addEventListener('wheel', (e) => {
  camDist = Math.max(2.6, Math.min(12.5, camDist + e.deltaY * 0.005));
}, { passive: true });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function resolveCollisions(pos, skipBenchId = null) {
  const playerRadius = 0.45;
  // Arena bounds (-29..29)
  pos.x = Math.max(-29, Math.min(29, pos.x));
  pos.z = Math.max(-29, Math.min(29, pos.z));
  for (const c of world.colliders) {
    if (c.active === false) continue;
    if (skipBenchId && c.id === skipBenchId) continue;
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const minDist = c.r + playerRadius;
    if (dist < minDist) {
      pos.x = c.x + (dx / dist) * minDist;
      pos.z = c.z + (dz / dist) * minDist;
    }
  }
  // Soft personal-space collision against walking anime townsfolk
  for (const wk of (world.walkers || [])) {
    const dx = pos.x - wk.x;
    const dz = pos.z - wk.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const minDist = 0.48 + playerRadius;
    if (dist < minDist) {
      pos.x = wk.x + (dx / dist) * minDist;
      pos.z = wk.z + (dz / dist) * minDist;
    }
  }
}

function drawMinimap() {
  const w = 180;
  const scale = w / 64;
  minimapCtx.fillStyle = '#12161e';
  minimapCtx.fillRect(0, 0, w, w);

  // Cobblestone avenues (N-S & E-W)
  minimapCtx.fillStyle = 'rgba(130, 120, 108, 0.28)';
  minimapCtx.fillRect(w / 2 - 4.6 * scale, w / 2 - 24 * scale, 9.2 * scale, 50 * scale);
  minimapCtx.fillRect(w / 2 - 24 * scale, w / 2 - 4.1 * scale, 48 * scale, 8.2 * scale);

  // Town building footprints
  minimapCtx.fillStyle = 'rgba(84, 96, 118, 0.55)';
  [[-19, 10, 7, 7], [-19, -2, 7, 7], [19, 10, 7, 7], [19, -2, 7, 7], [19.5, -14.5, 6, 6]].forEach(([bx, bz, bw, bd]) => {
    minimapCtx.fillRect(w / 2 + (bx - bw / 2) * scale, w / 2 + (bz - bd / 2) * scale, bw * scale, bd * scale);
  });

  minimapCtx.strokeStyle = 'rgba(229, 184, 105, 0.35)';
  minimapCtx.beginPath();
  minimapCtx.arc(w / 2, w / 2, 14.5 * scale, 0, Math.PI * 2);
  minimapCtx.stroke();

  // Walking townsfolk (pale white moving dots)
  minimapCtx.fillStyle = 'rgba(235, 231, 223, 0.85)';
  (world.walkers || []).forEach((wk) => {
    minimapCtx.beginPath();
    minimapCtx.arc(w / 2 + wk.x * scale, w / 2 + wk.z * scale, 2.2, 0, Math.PI * 2);
    minimapCtx.fill();
  });

  // Core NPCs & Gatekeepers
  world.interactables.forEach((npc) => {
    const mx = w / 2 + npc.x * scale;
    const my = w / 2 + npc.z * scale;
    minimapCtx.fillStyle = npc.id.startsWith('gatekeeper') ? '#f59e0b' : '#38bdf8';
    minimapCtx.beginPath();
    minimapCtx.arc(mx, my, 3.2, 0, Math.PI * 2);
    minimapCtx.fill();
  });

  // Player
  const px = w / 2 + world.playerMesh.position.x * scale;
  const py = w / 2 + world.playerMesh.position.z * scale;
  minimapCtx.fillStyle = '#10b981';
  minimapCtx.beginPath();
  minimapCtx.arc(px, py, 4, 0, Math.PI * 2);
  minimapCtx.fill();
}

let lastMs = performance.now();
let elapsed = 0;
let stepAccum = 0;
let walkPhase = 0;

function animate(nowMs) {
  requestAnimationFrame(animate);
  const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
  lastMs = nowMs;
  elapsed += dt;

  world.update(dt, elapsed);

  let currentSpeed = 0;
  let turnBank = 0;

  if (started && dialogPanel.hidden && llmModal.hidden) {
    let moveX = 0;
    let moveZ = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;

    const moving = moveX !== 0 || moveZ !== 0;
    if (moving && seatedBench) {
      standUp();
    }
    if (moving && !seatedBench) {
      const len = Math.hypot(moveX, moveZ);
      moveX /= len;
      moveZ /= len;
      const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8.2 : 4.8;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      const wx = moveX * cosY + moveZ * sinY;
      const wz = -moveX * sinY + moveZ * cosY;

      const prevX = world.playerMesh.position.x;
      const prevZ = world.playerMesh.position.z;
      world.playerMesh.position.x += wx * speed * dt;
      world.playerMesh.position.z += wz * speed * dt;
      resolveCollisions(world.playerMesh.position);
      const moved = Math.hypot(world.playerMesh.position.x - prevX, world.playerMesh.position.z - prevZ);
      currentSpeed = dt > 0 ? moved / dt : 0;
      walkPhase += moved * 2.1;
      turnBank = moveX;

      const targetYaw = Math.atan2(wx, wz);
      let diff = targetYaw - world.playerMesh.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      world.playerMesh.rotation.y += diff * Math.min(1, dt * 12);

      if (grounded) {
        stepAccum += moved;
        if (stepAccum > 2.4) {
          stepAccum = 0;
          audio.playStep();
        }
      }
    }
  }

  // Gravity & Steppable Ground Heights (central dais tiers + sidewalk curbs)
  if (!seatedBench) {
    const groundY = world.getGroundHeight(world.playerMesh.position.x, world.playerMesh.position.z);
    if (!grounded || world.playerMesh.position.y > groundY + 0.01) {
      velY -= 21.0 * dt;
      world.playerMesh.position.y += velY * dt;
      if (world.playerMesh.position.y <= groundY) {
        world.playerMesh.position.y = groundY;
        if (velY < -3.0) audio.playLand();
        velY = 0;
        grounded = true;
      }
    } else {
      world.playerMesh.position.y = groundY;
      grounded = true;
    }
  }

  world.updatePlayerPose({
    speed: currentSpeed,
    time: elapsed,
    walkPhase,
    turnBank,
    seated: Boolean(seatedBench),
    airborne: !grounded
  });

  // Camera positioning (1P vs 3P)
  const px = world.playerMesh.position.x;
  const py = world.playerMesh.position.y;
  const pz = world.playerMesh.position.z;
  if (firstPerson) {
    const eyeY = py + (seatedBench ? 1.15 : 1.62);
    camera.position.set(px, eyeY, pz);
    camera.lookAt(
      px - Math.sin(yaw) * 4,
      eyeY - Math.sin(pitch) * 3,
      pz - Math.cos(yaw) * 4
    );
  } else {
    const cx = px + Math.sin(yaw) * Math.cos(pitch) * camDist;
    const cy = py + 1.6 + Math.sin(pitch) * camDist;
    const cz = pz + Math.cos(yaw) * Math.cos(pitch) * camDist;
    camera.position.set(cx, Math.max(0.8, cy), cz);
    camera.lookAt(px, py + (seatedBench ? 1.05 : 1.45), pz);
  }

  // Proximity detection (NPCs + interactive world props)
  nearestNpc = null;
  nearestProp = null;
  let bestNpcDist = Infinity;
  for (const npc of world.interactables) {
    const d = Math.hypot(px - npc.x, pz - npc.z);
    if (d < npc.radius && d < bestNpcDist) {
      bestNpcDist = d;
      nearestNpc = npc;
    }
  }
  let bestPropDist = Infinity;
  for (const prop of (world.props || [])) {
    const d = Math.hypot(px - prop.x, pz - prop.z);
    if (d < prop.radius && d < bestPropDist) {
      bestPropDist = d;
      nearestProp = prop;
    }
  }

  if (started && dialogPanel.hidden && llmModal.hidden) {
    if (seatedBench) {
      promptEl.textContent = `[E / Space / WASD] 起身（${seatedBench.label}）`;
      promptEl.hidden = false;
    } else if (nearestNpc && bestNpcDist <= bestPropDist) {
      nearestProp = null;
      promptEl.textContent = `[E] 對話 / 審問：${nearestNpc.name}（${nearestNpc.role}）`;
      promptEl.hidden = false;
    } else if (nearestProp) {
      nearestNpc = null;
      promptEl.textContent = `[E] ${nearestProp.prompt}`;
      promptEl.hidden = false;
    } else {
      promptEl.hidden = true;
    }
  } else {
    promptEl.hidden = true;
  }

  drawMinimap();

  if (pipeline) {
    pipeline.render(scene, camera);
  } else {
    renderer.render(scene, camera);
  }
}

syncLlmBadge();
requestAnimationFrame(animate);

// Ensure Web Audio unlocks on the very first user gesture even if LINK START completed earlier
function unlockAudioOnce() {
  if (!audio.isMuted()) audio.resume();
}
window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
window.addEventListener('keydown', unlockAudioOnce, { once: true });

// Shared Full-Dive Link Start Sequence
launchLinkStartLogin({
  floorNumber: 73,
  floorTitle: '回聲書塔',
  floorSubtitle: 'SPIRE OF ECHOES // WHISPER MARKET',
  allowCustomId: true,
  onComplete({ playerId } = {}) {
    started = true;
    document.getElementById('hud-player-id').textContent = playerId || 'KIRITO';
    hudIds.forEach((id) => { document.getElementById(id).hidden = false; });
    audio.resume();
    showToast('歡迎來到第 73 層《回聲書塔》— 依對話找出擬態發條人偶吧！');
  }
});
