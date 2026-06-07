/**
 * broadcast.js — Danzad Malditos
 * Módulo de transmisión: solo escucha, solo muestra.
 * No modifica datos. No calcula resultados.
 */

import { initializeApp }    from "https://www.gstatic.com/firebasejs/12.14.0/firebase-app.js";
import { getDatabase, ref, onValue } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-database.js";

/* ══════════════════════════════════════════
   FIREBASE — CONFIG & INIT
══════════════════════════════════════════ */

const firebaseConfig = {
  apiKey:            "AIzaSyCxd2sdNJZaQ0Rq_mF6Sn1wLQra4Eabp1U",
  authDomain:        "danzad-maldit0s.firebaseapp.com",
  databaseURL:       "https://danzad-maldit0s-default-rtdb.firebaseio.com",
  projectId:         "danzad-maldit0s",
  storageBucket:     "danzad-maldit0s.firebasestorage.app",
  messagingSenderId: "774607843671",
  appId:             "1:774607843671:web:ec64876ba81b6b50acce12"
};

const app = initializeApp(firebaseConfig);
const db  = getDatabase(app);

/* ══════════════════════════════════════════
   RUTAS FIREBASE — CONSTANTES
══════════════════════════════════════════ */

const PATHS = {
  PARTICIPANTS:          "participants",
  SYSTEM:                "system",
  VOTING_ACTIVE:         "system/votingActive",
  CURRENT_ROUND:         "system/currentRound",
  RESULTS_READY:         "system/resultsReady",
  VOTING_DURATION:       "system/votingDuration",
  TIME_REMAINING:        "system/timeRemaining",
  VOTES:                 "votes",
  RESULTS:               "results",
  CONSOLIDATED_PAIRS:    "results/consolidatedPairs",
  ELIMINATED_PARTS:      "results/eliminatedParticipants",
  ELIMINATED_PAIRS:      "results/eliminatedPairs",
  WINNER:                "results/winner",
};

/* ══════════════════════════════════════════
   ESTADO GLOBAL DE LA APP
══════════════════════════════════════════ */

const appState = {
  currentScreen: null,          // 'waiting' | 'voting' | 'consolidation' | 'pairs' | 'winner'
  participants:  {},            // { id: { name, image, number } }
  system:        {
    votingActive:    false,
    resultsReady:    false,
    currentRound:    1,
    votingDuration:  60,
    timeRemaining:   0,
  },
  consolidatedPairs:      [],   // array de pares consolidados
  eliminatedParticipants: [],   // IDs ya procesados (no re-mostrar)
  eliminatedPairs:        [],   // índices ya procesados
  listenersAttached:      false,
  pairRevealInProgress:   false,
  eliminationInProgress:  false,
};

/* ══════════════════════════════════════════
   UTILIDADES
══════════════════════════════════════════ */

function $(id) { return document.getElementById(id); }

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Cambia pantalla con fade de transición */
async function switchState(newState) {
  if (appState.currentScreen === newState) return;

  const overlay = $("transition-overlay");

  // Fade out
  overlay.classList.add("active");
  await sleep(350);

  // Ocultar todos los estados
  document.querySelectorAll(".state").forEach(el => el.classList.remove("active"));

  // Mostrar nuevo estado
  const target = document.getElementById(`state-${newState}`);
  if (target) target.classList.add("active");

  appState.currentScreen = newState;

  // Fade in
  overlay.classList.remove("active");
}

/** Convierte object de Firebase a array, ordenado por key */
function toArray(obj) {
  if (!obj || typeof obj !== "object") return [];
  return Object.entries(obj).map(([id, val]) => ({ id, ...val }));
}

/** Resuelve imagen (fallback a placeholder) */
function resolveImage(url) {
  if (!url || url.trim() === "") return "https://placehold.co/300x400/111/444?text=?";
  return url;
}

/* ══════════════════════════════════════════
   PARTÍCULAS DE FONDO
══════════════════════════════════════════ */

function initParticles() {
  const canvas = $("particles-canvas");
  const ctx = canvas.getContext("2d");
  let particles = [];
  let W, H;

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener("resize", resize);

  for (let i = 0; i < 55; i++) {
    particles.push({
      x:  Math.random() * window.innerWidth,
      y:  Math.random() * window.innerHeight,
      r:  Math.random() * 1.5 + 0.3,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(Math.random() * 0.4 + 0.1),
      a:  Math.random(),
      maxA: Math.random() * 0.5 + 0.1,
    });
  }

  function loop() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.a += 0.005;
      const alpha = Math.sin(p.a) * p.maxA;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(201,168,76,${Math.max(0, alpha)})`;
      ctx.fill();
      if (p.y < -5) { p.y = H + 5; p.x = Math.random() * W; }
      if (p.x < -5) p.x = W + 5;
      if (p.x > W + 5) p.x = -5;
    });
    requestAnimationFrame(loop);
  }
  loop();
}

/* ══════════════════════════════════════════
   CONFETTI (estado WINNER)
══════════════════════════════════════════ */

function initConfetti() {
  const canvas = $("confetti-canvas");
  const ctx = canvas.getContext("2d");
  let pieces = [];
  let W, H;

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener("resize", resize);

  const COLORS = ["#c9a84c", "#e8c96a", "#fff5cc", "#fff", "#8a6c28", "#f0ece4"];

  function spawn() {
    for (let i = 0; i < 8; i++) {
      pieces.push({
        x:    Math.random() * W,
        y:    -10,
        w:    Math.random() * 10 + 5,
        h:    Math.random() * 5 + 2,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        angle: Math.random() * Math.PI * 2,
        spin:  (Math.random() - 0.5) * 0.15,
        vx:   (Math.random() - 0.5) * 3,
        vy:   Math.random() * 3 + 1.5,
        life:  1,
      });
    }
  }

  let spawnInterval = null;

  function startConfetti() {
    if (spawnInterval) return;
    spawnInterval = setInterval(spawn, 120);
    loop();
  }

  function stopConfetti() {
    if (spawnInterval) { clearInterval(spawnInterval); spawnInterval = null; }
  }

  function loop() {
    if (appState.currentScreen !== "winner") { stopConfetti(); ctx.clearRect(0,0,W,H); return; }
    ctx.clearRect(0, 0, W, H);
    pieces = pieces.filter(p => p.y < H + 20);
    pieces.forEach(p => {
      p.x     += p.vx;
      p.y     += p.vy;
      p.angle += p.spin;
      p.vy    += 0.04;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    requestAnimationFrame(loop);
  }

  // Exponer para usarlo cuando se active el estado winner
  window.__startConfetti = startConfetti;
}

/* ══════════════════════════════════════════
   ESTADO 1: WAITING — renderizado
══════════════════════════════════════════ */

function renderWaitingParticipants() {
  const grid = $("waiting-participants-grid");
  if (!grid) return;
  grid.innerHTML = "";
  const parts = Object.values(appState.participants);
  if (parts.length === 0) {
    grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;font-family:var(--font-mono);font-size:.8rem;color:var(--c-text-dim);letter-spacing:.2em;">Cargando participantes…</p>`;
    return;
  }
  parts.forEach((p, i) => {
    const card = document.createElement("div");
    card.className = "waiting-card";
    card.style.animationDelay = `${(i * 0.3) % 3}s`;
    card.innerHTML = `
      <img src="${resolveImage(p.image)}" alt="${p.name || ''}" loading="lazy" />
      <div class="waiting-card-overlay"></div>
      <div class="waiting-card-number">${p.number != null ? String(p.number).padStart(2,"0") : ""}</div>
      <div class="waiting-card-name">${p.name || ""}</div>
    `;
    grid.appendChild(card);
  });
}

function showWaiting() {
  renderWaitingParticipants();
  switchState("waiting");
}

/* ══════════════════════════════════════════
   ESTADO 2: VOTING — renderizado
══════════════════════════════════════════ */

function renderVotingStrip() {
  const strip = $("voting-participants-strip");
  if (!strip) return;
  strip.innerHTML = "";
  Object.values(appState.participants).forEach(p => {
    const div = document.createElement("div");
    div.className = "voting-mini";
    div.innerHTML = `<img src="${resolveImage(p.image)}" alt="${p.name || ''}" loading="lazy" />`;
    strip.appendChild(div);
  });
}

function updateVotingTimer(remaining, duration) {
  const numEl   = $("timer-number");
  const ringEl  = $("timer-ring-fill");
  if (!numEl || !ringEl) return;

  const total = duration || appState.system.votingDuration || 60;
  const secs  = Math.max(0, Math.round(remaining));
  numEl.textContent = secs;

  const circumference = 339.29;
  const progress = total > 0 ? secs / total : 0;
  ringEl.style.strokeDashoffset = circumference * (1 - progress);

  ringEl.classList.remove("urgent", "critical");
  if (progress < 0.15)       ringEl.classList.add("critical");
  else if (progress < 0.30)  ringEl.classList.add("urgent");
}

function showVoting() {
  const badge = $("voting-round-badge");
  if (badge) badge.textContent = `RONDA ${appState.system.currentRound || 1}`;
  renderVotingStrip();
  updateVotingTimer(appState.system.timeRemaining, appState.system.votingDuration);
  switchState("voting");
}

/* ══════════════════════════════════════════
   ESTADO 3: CONSOLIDATION — animación
══════════════════════════════════════════ */

async function showConsolidation() {
  await switchState("consolidation");

  // Barra de progreso animada
  const bar = $("cons-bar");
  const title = $("cons-title");
  if (bar) {
    bar.style.width = "0%";
    await sleep(200);
    bar.style.transition = "width 2.5s ease";
    bar.style.width = "100%";
  }
  if (title) title.textContent = "Consolidando resultados";
  await sleep(2800);

  // Iniciar revelación de parejas si hay datos
  if (appState.consolidatedPairs.length > 0) {
    await revealPairsSequence(appState.consolidatedPairs);
  }
  // Al terminar → ir a PAIRS
  showPairs();
}

/* Secuencia cinematográfica: muestra cada pareja una por una */
async function revealPairsSequence(pairs) {
  if (appState.pairRevealInProgress) return;
  appState.pairRevealInProgress = true;

  const overlay = $("pair-reveal");
  const numEl   = $("pair-reveal-number");
  const imgA    = $("pair-img-a");
  const imgB    = $("pair-img-b");
  const nameA   = $("pair-name-a");
  const nameB   = $("pair-name-b");

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    const partA = appState.participants[pair.participantA] || {};
    const partB = appState.participants[pair.participantB] || {};

    // Rellenar datos
    if (numEl)  numEl.textContent  = `PAREJA ${i + 1}`;
    if (imgA)   { imgA.src = resolveImage(partA.image); imgA.alt = partA.name || ""; }
    if (imgB)   { imgB.src = resolveImage(partB.image); imgB.alt = partB.name || ""; }
    if (nameA)  nameA.textContent  = partA.name || "";
    if (nameB)  nameB.textContent  = partB.name || "";

    // Entrada
    overlay.classList.add("visible");
    await sleep(3000);

    // Salida
    overlay.style.transition = "opacity 0.6s ease";
    overlay.style.opacity = "0";
    await sleep(650);
    overlay.classList.remove("visible");
    overlay.style.opacity = "";
    overlay.style.transition = "";
    await sleep(400);
  }

  appState.pairRevealInProgress = false;
}

/* ══════════════════════════════════════════
   ESTADO 4: PAIRS — renderizado
══════════════════════════════════════════ */

function renderPairsGrid(pairs) {
  const grid = $("pairs-grid");
  if (!grid) return;
  grid.innerHTML = "";

  if (!pairs || pairs.length === 0) {
    grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;font-family:var(--font-mono);font-size:.8rem;color:var(--c-text-dim);letter-spacing:.2em;">Sin parejas todavía</p>`;
    return;
  }

  pairs.forEach((pair, i) => {
    const partA = appState.participants[pair.participantA] || {};
    const partB = appState.participants[pair.participantB] || {};
    const eliminated = pair.eliminated ? "eliminated" : "";

    const card = document.createElement("div");
    card.className = `pair-card ${eliminated}`;
    card.style.animationDelay = `${i * 0.08}s`;
    card.dataset.pairIndex = i;
    card.innerHTML = `
      <div class="pair-card-number">P${i + 1}</div>
      <div class="pair-card-photos">
        <div class="pair-card-photo"><img src="${resolveImage(partA.image)}" alt="${partA.name || ''}" loading="lazy" /></div>
        <div class="pair-card-photo"><img src="${resolveImage(partB.image)}" alt="${partB.name || ''}" loading="lazy" /></div>
      </div>
      <div class="pair-card-divider"></div>
      <div class="pair-card-names">
        <span class="pair-card-name">${partA.name || ""}</span>
        <span class="pair-card-sep">✦</span>
        <span class="pair-card-name">${partB.name || ""}</span>
      </div>
    `;
    grid.appendChild(card);
  });
}

function showPairs() {
  renderPairsGrid(appState.consolidatedPairs);
  switchState("pairs");
}

/* ── Eliminación de participante ── */

async function showEliminatedParticipant(participantId) {
  if (appState.eliminationInProgress) return;
  if (appState.eliminatedParticipants.includes(participantId)) return;
  appState.eliminationInProgress = true;
  appState.eliminatedParticipants.push(participantId);

  const part = appState.participants[participantId] || {};
  const overlay = $("elim-participant-overlay");
  const img  = $("elim-participant-img");
  const name = $("elim-participant-name");

  if (img)  img.src = resolveImage(part.image);
  if (name) name.textContent = part.name || "";

  overlay.classList.add("visible");
  await sleep(4000);
  overlay.classList.remove("visible");
  await sleep(400);
  appState.eliminationInProgress = false;
}

/* ── Eliminación de pareja ── */

async function showEliminatedPair(pairIndex) {
  if (appState.eliminationInProgress) return;
  if (appState.eliminatedPairs.includes(pairIndex)) return;
  appState.eliminationInProgress = true;
  appState.eliminatedPairs.push(pairIndex);

  const pair  = appState.consolidatedPairs[pairIndex];
  if (!pair) { appState.eliminationInProgress = false; return; }

  const partA = appState.participants[pair.participantA] || {};
  const partB = appState.participants[pair.participantB] || {};

  const overlay = $("elim-pair-overlay");
  const imgA    = $("elim-pair-img-a");
  const imgB    = $("elim-pair-img-b");
  const name    = $("elim-pair-name");

  if (imgA)  imgA.src = resolveImage(partA.image);
  if (imgB)  imgB.src = resolveImage(partB.image);
  if (name)  name.textContent = `${partA.name || ""} & ${partB.name || ""}`;

  // Marcar visualmente como eliminada en el grid
  const card = document.querySelector(`[data-pair-index="${pairIndex}"]`);
  if (card) card.classList.add("eliminated");

  overlay.classList.add("visible");
  await sleep(4000);
  overlay.classList.remove("visible");
  await sleep(400);
  appState.eliminationInProgress = false;
}

/* ══════════════════════════════════════════
   ESTADO 5: WINNER
══════════════════════════════════════════ */

function showWinner(winnerData) {
  if (!winnerData) return;

  // winnerData puede tener participantA / participantB, o ser un array
  let partA = {}, partB = {};
  if (winnerData.participantA) {
    partA = appState.participants[winnerData.participantA] || {};
  }
  if (winnerData.participantB) {
    partB = appState.participants[winnerData.participantB] || {};
  }
  // Soporte para array simple [idA, idB]
  if (Array.isArray(winnerData)) {
    partA = appState.participants[winnerData[0]] || {};
    partB = appState.participants[winnerData[1]] || {};
  }

  const imgA  = $("winner-img-a");
  const imgB  = $("winner-img-b");
  const nameA = $("winner-name-a");
  const nameB = $("winner-name-b");

  if (imgA)  imgA.src = resolveImage(partA.image);
  if (imgB)  imgB.src = resolveImage(partB.image);
  if (nameA) nameA.textContent = partA.name || "";
  if (nameB) nameB.textContent = partB.name || "";

  switchState("winner");
  if (window.__startConfetti) window.__startConfetti();
}

/* ══════════════════════════════════════════
   LISTENERS FIREBASE — sin duplicados
══════════════════════════════════════════ */

/** Escucha participantes */
function listenParticipants() {
  onValue(ref(db, PATHS.PARTICIPANTS), snapshot => {
    const data = snapshot.val();
    appState.participants = data || {};
    // Actualizar vistas que muestran participantes sin cambiar estado
    if (appState.currentScreen === "waiting") renderWaitingParticipants();
    if (appState.currentScreen === "voting")  renderVotingStrip();
    if (appState.currentScreen === "pairs")   renderPairsGrid(appState.consolidatedPairs);
  });
}

/** Escucha sistema (votingActive, resultsReady, etc.) */
function listenSystem() {
  onValue(ref(db, PATHS.SYSTEM), snapshot => {
    const data = snapshot.val() || {};
    const prev = { ...appState.system };

    appState.system.votingActive  = !!data.votingActive;
    appState.system.resultsReady  = !!data.resultsReady;
    appState.system.currentRound  = data.currentRound  || 1;
    appState.system.votingDuration= data.votingDuration || 60;
    appState.system.timeRemaining = data.timeRemaining  || 0;

    // Lógica de cambio de estado
    evaluateState(prev);
  });
}

/** Evalúa qué estado debe mostrarse basado en flags del sistema */
function evaluateState(prev) {
  const { votingActive, resultsReady } = appState.system;

  if (resultsReady && appState.currentScreen !== "winner") {
    // resultsReady → consolidation (si no estamos mostrando winner ni consolidation)
    if (appState.currentScreen !== "consolidation" && appState.currentScreen !== "pairs") {
      showConsolidation();
    }
    return;
  }

  if (votingActive) {
    if (appState.currentScreen !== "voting") showVoting();
    else {
      // Actualizar timer y ronda sin cambiar estado
      const badge = $("voting-round-badge");
      if (badge) badge.textContent = `RONDA ${appState.system.currentRound}`;
      updateVotingTimer(appState.system.timeRemaining, appState.system.votingDuration);
    }
    return;
  }

  // votingActive=false && resultsReady=false → waiting
  if (!votingActive && !resultsReady) {
    if (appState.currentScreen !== "waiting") showWaiting();
  }
}

/** Escucha tiempo restante en tiempo real (path dedicado) */
function listenTimeRemaining() {
  onValue(ref(db, PATHS.TIME_REMAINING), snapshot => {
    const val = snapshot.val();
    if (val !== null) {
      appState.system.timeRemaining = val;
      if (appState.currentScreen === "voting") {
        updateVotingTimer(val, appState.system.votingDuration);
      }
    }
  });
}

/** Escucha resultados consolidados */
function listenResults() {
  onValue(ref(db, PATHS.CONSOLIDATED_PAIRS), snapshot => {
    const data = snapshot.val();
    if (!data) { appState.consolidatedPairs = []; return; }

    // Puede llegar como objeto o array
    if (Array.isArray(data)) {
      appState.consolidatedPairs = data;
    } else {
      appState.consolidatedPairs = Object.values(data);
    }

    // Si ya estamos en pairs, re-renderizar
    if (appState.currentScreen === "pairs") {
      renderPairsGrid(appState.consolidatedPairs);
    }
  });
}

/** Escucha eliminaciones de participantes */
function listenEliminations() {
  // Participantes eliminados
  onValue(ref(db, PATHS.ELIMINATED_PARTS), snapshot => {
    const data = snapshot.val();
    if (!data) return;
    const ids = Array.isArray(data) ? data : Object.values(data);
    ids.forEach(id => {
      if (!appState.eliminatedParticipants.includes(id)) {
        if (appState.currentScreen === "pairs") {
          showEliminatedParticipant(id);
        } else {
          // Registrar para no re-mostrar
          appState.eliminatedParticipants.push(id);
        }
      }
    });
  });

  // Parejas eliminadas
  onValue(ref(db, PATHS.ELIMINATED_PAIRS), snapshot => {
    const data = snapshot.val();
    if (!data) return;
    const indices = Array.isArray(data) ? data : Object.values(data);
    indices.forEach(idx => {
      const pairIndex = typeof idx === "object" ? idx.index : idx;
      if (!appState.eliminatedPairs.includes(pairIndex)) {
        if (appState.currentScreen === "pairs") {
          showEliminatedPair(pairIndex);
        } else {
          appState.eliminatedPairs.push(pairIndex);
        }
      }
    });
  });
}

/** Escucha ganador */
function listenWinner() {
  onValue(ref(db, PATHS.WINNER), snapshot => {
    const data = snapshot.val();
    if (!data) return;
    if (appState.currentScreen !== "winner") {
      showWinner(data);
    }
  });
}

/* ══════════════════════════════════════════
   INICIALIZACIÓN
══════════════════════════════════════════ */

function init() {
  if (appState.listenersAttached) return;
  appState.listenersAttached = true;

  // Partículas y confetti
  initParticles();
  initConfetti();

  // Mostrar waiting por defecto mientras carga
  const waitingEl = document.getElementById("state-waiting");
  if (waitingEl) waitingEl.classList.add("active");
  appState.currentScreen = "waiting";

  // Adjuntar todos los listeners (una sola vez)
  listenParticipants();
  listenSystem();
  listenTimeRemaining();
  listenResults();
  listenEliminations();
  listenWinner();
}

// Arrancar cuando el DOM esté listo
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
