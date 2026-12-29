"use strict";

const WIDTH = 960;
const HEIGHT = 540;
const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");

const levels = [
  {
    name: "First Departure",
    target: 40,
    time: 120,
    trackLimit: 5,
    capacity: 12,
    demand: 2,
    stations: [
      ["oak", "Oak", 160, 150],
      ["central", "Central", 430, 250],
      ["harbor", "Harbor", 740, 150],
      ["park", "Park", 680, 410],
    ],
    initial: [0, 1],
  },
  {
    name: "Rush Hour",
    target: 80,
    time: 150,
    trackLimit: 6,
    capacity: 12,
    demand: 1.5,
    river: 480,
    bridgePair: ["central", "crossing"],
    maintenance: { warningAt: 20, closeAt: 30, reopenAt: 38 },
    stations: [
      ["west", "West", 130, 130],
      ["market", "Market", 270, 370],
      ["central", "Central", 430, 220],
      ["crossing", "Bridge", 530, 280],
      ["east", "East", 730, 130],
      ["south", "South", 760, 420],
    ],
    initial: [0, 1],
  },
];

const queryLevel = Number(new URLSearchParams(location.search).get("level"));
const levelIndex = queryLevel === 2
  ? 1
  : 0;
const level = levels[levelIndex];

const ui = {
  level: document.querySelector("#level"),
  served: document.querySelector("#served"),
  time: document.querySelector("#time"),
  tracks: document.querySelector("#tracks"),
  network: document.querySelector("#network-status"),
  trains: document.querySelector("#train-count"),
  congestion: document.querySelector("#congestion"),
  objective: document.querySelector("#objective"),
  guide: document.querySelector("#guide"),
  status: document.querySelector("#status"),
  result: document.querySelector("#result"),
  start: document.querySelector("#start"),
  pause: document.querySelector("#pause"),
  restart: document.querySelector("#restart"),
  bridge: document.querySelector("#bridge"),
};

const stations = level.stations.map(([id, name, x, y]) => ({
  id,
  name,
  x,
  y,
  capacity: level.capacity,
  waiting: 0,
  overcrowdedFor: 0,
}));

const links = [];
const trains = [];
const state = {
  phase: "ready",
  elapsed: 0,
  served: 0,
  selected: null,
  hover: null,
  bridgeOpen: true,
  bridgeClosedForMaintenance: false,
  maintenanceComplete: false,
  transitionTimer: null,
};

function resizeCanvas() {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = WIDTH * dpr;
  canvas.height = HEIGHT * dpr;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function stationKey(a, b) {
  return [a.id, b.id].sort().join(":");
}

function crossesRiver(a, b) {
  return level.river !== undefined && (a.x < level.river) !== (b.x < level.river);
}

function addLink(a, b) {
  if (!a || !b || a === b) return "Choose two different stations.";
  const key = stationKey(a, b);
  if (links.some((link) => link.key === key)) return "That track already exists.";
  if (links.length >= level.trackLimit) return "Track budget exhausted.";
  if (crossesRiver(a, b) && key !== [...level.bridgePair].sort().join(":")) {
    return "Only the Central-Bridge crossing can span the river.";
  }
  links.push({ a, b, key, crosses: crossesRiver(a, b) });
  trains.push(createTrain(links[links.length - 1]));
  return null;
}

function initialNetworkMessage() {
  if (levelIndex === 0) {
    return "Level 1 ready. Connect Oak to Harbor and Park to complete the starter network.";
  }
  return "Level 2 ready. Build a route across the river and prepare for flood maintenance.";
}

function createTrain(link) {
  return {
    link,
    t: 0,
    direction: 1,
    speed: 0.13,
    capacity: 8,
    passengers: 0,
  };
}

function trainPoint(train) {
  const { a, b } = train.link;
  return {
    x: a.x + (b.x - a.x) * train.t,
    y: a.y + (b.y - a.y) * train.t,
  };
}

function updateTrain(train, delta) {
  train.t += train.direction * train.speed * delta;
  if (train.t >= 1) {
    train.t = 1;
    train.direction = -1;
    return train.link.b;
  }
  if (train.t <= 0) {
    train.t = 0;
    train.direction = 1;
    return train.link.a;
  }
  return null;
}

function visitStation(train, station) {
  const delivered = train.passengers;
  train.passengers = 0;
  const boarded = Math.min(station.waiting, train.capacity);
  station.waiting -= boarded;
  train.passengers = boarded;
  return delivered;
}

function connectedCount() {
  if (!stations.length) return 0;
  const seen = new Set([stations[0].id]);
  let changed = true;
  while (changed) {
    changed = false;
    links.forEach((link) => {
      if (link.crosses && !state.bridgeOpen) return;
      if (seen.has(link.a.id) && !seen.has(link.b.id)) {
        seen.add(link.b.id);
        changed = true;
      }
      if (seen.has(link.b.id) && !seen.has(link.a.id)) {
        seen.add(link.a.id);
        changed = true;
      }
    });
  }
  return seen.size;
}

function networkConnected() {
  return connectedCount() === stations.length;
}

function demand(delta) {
  const ticks = Math.max(
    0,
    Math.floor(state.elapsed / level.demand) -
      Math.floor((state.elapsed - delta) / level.demand)
  );
  for (let tick = 0; tick < ticks; tick += 1) {
    stations.forEach((station, index) => {
      station.waiting = Math.min(
        station.capacity + 6,
        station.waiting + 1 + (index % 2)
      );
    });
  }
}

function updateOvercrowding(delta) {
  stations.forEach((station) => {
    station.overcrowdedFor = station.waiting >= station.capacity
      ? station.overcrowdedFor + delta
      : 0;
  });
}

function finish(won, reason) {
  state.phase = won ? "won" : "lost";
  ui.result.hidden = false;
  const next = won && levelIndex === 0
    ? '<button id="next-level">Continue to Level 2</button>'
    : "";
  const replay = won && levelIndex === 1
    ? '<button id="play-again">Play again</button>'
    : "";
  const retry = !won ? '<button id="retry">Retry</button>' : "";
  ui.result.innerHTML =
    `<strong>${won ? "Network complete!" : "Service interrupted"}</strong><br>` +
    `${reason}<br>Score: ${state.served}<p>${next}${replay}${retry}</p>`;
  if (won && levelIndex === 0) {
    const transitionStatus = document.createElement("p");
    transitionStatus.className = "transition-status";
    transitionStatus.textContent = "Level 2 begins automatically...";
    ui.result.appendChild(transitionStatus);
  }
  document.querySelector("#next-level")?.addEventListener("click", () => {
    if (state.transitionTimer) clearTimeout(state.transitionTimer);
    location.search = "?level=2";
  });
  document.querySelector("#play-again")?.addEventListener("click", () => {
    location.search = "?level=1";
  });
  document.querySelector("#retry")?.addEventListener("click", () => location.reload());

  if (won && levelIndex === 0) {
    state.transitionTimer = window.setTimeout(() => {
      location.search = "?level=2";
    }, 3200);
  }
}

function simulate(delta) {
  state.elapsed += delta;
  demand(delta);

  trains.forEach((train) => {
    if (train.link.crosses && !state.bridgeOpen && (train.t === 0 || train.t === 1)) return;
    const station = updateTrain(train, delta);
    if (station) state.served += visitStation(train, station);
  });

  updateOvercrowding(delta);
  const maintenance = level.maintenance;
  if (maintenance && state.elapsed >= maintenance.warningAt && state.elapsed < maintenance.closeAt) {
    ui.status.textContent =
      `Flood maintenance in ${Math.ceil(maintenance.closeAt - state.elapsed)}s: close the bridge.`;
  }
  if (
    maintenance &&
    state.elapsed >= maintenance.closeAt &&
    state.elapsed < maintenance.reopenAt &&
    state.bridgeOpen
  ) {
    finish(false, "Safety violation: the bridge was open during flood maintenance.");
  } else if (
    maintenance &&
    state.elapsed >= maintenance.reopenAt &&
    !state.bridgeOpen
  ) {
    state.maintenanceComplete = state.bridgeClosedForMaintenance;
    ui.status.textContent = "Maintenance is over. Reopen the bridge to restore the network.";
  } else if (
    state.served >= level.target &&
    networkConnected() &&
    (!maintenance || state.maintenanceComplete)
  ) {
    finish(true, "All stations are connected and the service target is met.");
  } else if (state.elapsed >= level.time) {
    finish(false, "Time ran out.");
  } else if (stations.some((station) => station.overcrowdedFor >= 5)) {
    finish(false, "A station became overcrowded.");
  }
}

function drawStation(station) {
  context.save();
  context.shadowColor = station === state.selected ? "#4de4de" : "#000";
  context.shadowBlur = station === state.selected ? 18 : 8;
  context.beginPath();
  context.arc(station.x, station.y, 25, 0, Math.PI * 2);
  context.fillStyle = station.waiting >= station.capacity
    ? "#ff6b6b"
    : station === state.selected
      ? "#4de4de"
      : "#10212a";
  context.fill();
  context.lineWidth = station === state.hover ? 5 : 3;
  context.strokeStyle = station === state.hover ? "#ffbd59" : "#4de4de";
  context.stroke();
  context.shadowBlur = 0;
  context.fillStyle = "#dff7f5";
  context.font = "700 14px system-ui";
  context.textAlign = "center";
  context.fillText(station.name, station.x, station.y + 47);
  context.font = "12px system-ui";
  context.fillText(`${station.waiting}/${station.capacity}`, station.x, station.y + 5);
  context.restore();
}

function drawTrain(train) {
  const point = trainPoint(train);
  context.save();
  context.translate(point.x, point.y);
  context.rotate(Math.atan2(
    train.link.b.y - train.link.a.y,
    train.link.b.x - train.link.a.x
  ) + (train.direction < 0 ? Math.PI : 0));
  context.fillStyle = "#4de4de";
  context.fillRect(-15, -9, 30, 18);
  context.fillStyle = "#ffbd59";
  context.fillRect(-13, -7, 26, 14);
  context.fillStyle = "#dff7f5";
  context.fillRect(-9, -4, 7, 6);
  context.fillRect(2, -4, 7, 6);
  context.fillStyle = "#071419";
  context.font = "700 9px system-ui";
  context.textAlign = "center";
  context.fillText(`${train.passengers}/${train.capacity}`, 0, 19);
  context.restore();
}

function render() {
  context.fillStyle = "#0b1d24";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = "#4de4de18";
  for (let x = 16; x < WIDTH; x += 32) {
    for (let y = 16; y < HEIGHT; y += 32) context.fillRect(x, y, 2, 2);
  }

  context.strokeStyle = "#4de4de12";
  context.lineWidth = 1;
  for (let x = 0; x <= WIDTH; x += 48) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, HEIGHT);
    context.stroke();
  }
  for (let y = 0; y <= HEIGHT; y += 48) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(WIDTH, y);
    context.stroke();
  }

  if (level.river !== undefined) {
    context.fillStyle = "#1f5361";
    context.fillRect(level.river - 18, 0, 36, HEIGHT);
    context.fillStyle = state.bridgeOpen ? "#ffbd59" : "#ff6b6b";
    context.fillRect(level.river - 24, 258, 48, 44);
  }

  context.strokeStyle = "#4de4de";
  context.lineWidth = 9;
  context.lineCap = "round";
  links.forEach((link) => {
    context.beginPath();
    context.moveTo(link.a.x, link.a.y);
    context.lineTo(link.b.x, link.b.y);
    context.stroke();
  });

  stations.forEach(drawStation);
  trains.forEach(drawTrain);
}

function updateUI() {
  const remaining = Math.max(0, level.time - state.elapsed);
  ui.level.textContent = String(levelIndex + 1);
  ui.served.textContent = `${state.served} / ${level.target}`;
  ui.time.textContent =
    `${String(Math.floor(Math.ceil(remaining) / 60)).padStart(2, "0")}:` +
    `${String(Math.ceil(remaining) % 60).padStart(2, "0")}`;
  ui.tracks.textContent = String(level.trackLimit - links.length);
  ui.network.textContent = `${connectedCount()} / ${stations.length} connected`;
  ui.trains.textContent = String(trains.length);
  ui.congestion.textContent =
    stations.some((station) => station.waiting >= station.capacity - 2)
      ? "Warning"
      : "Clear";
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * WIDTH / rect.width,
    y: (event.clientY - rect.top) * HEIGHT / rect.height,
  };
}

function stationAt(point) {
  return stations.find((station) => (
    Math.hypot(station.x - point.x, station.y - point.y) <= 28
  ));
}

canvas.addEventListener("pointermove", (event) => {
  state.hover = stationAt(canvasPoint(event));
  render();
});

canvas.addEventListener("pointerleave", () => {
  state.hover = null;
  render();
});

canvas.addEventListener("pointerdown", (event) => {
  if (state.phase !== "playing") return;
  const station = stationAt(canvasPoint(event));
  if (!station) {
    state.selected = null;
    ui.status.textContent = "Selection cleared.";
  } else if (!state.selected) {
    state.selected = station;
    ui.status.textContent = `${station.name} selected. Choose a second station.`;
  } else {
    const error = addLink(state.selected, station);
    ui.status.textContent = error || "Track constructed. A train has joined the route.";
    state.selected = null;
  }
  updateUI();
  render();
});

ui.start.addEventListener("click", () => {
  if (state.phase !== "ready") return;
  state.phase = "playing";
  ui.start.hidden = true;
  ui.status.textContent = "Service started. Build tracks before stations fill.";
});

ui.pause.addEventListener("click", () => {
  if (state.phase !== "playing" && state.phase !== "paused") return;
  state.phase = state.phase === "playing" ? "paused" : "playing";
  ui.pause.textContent = state.phase === "paused" ? "Resume" : "Pause";
  ui.status.textContent =
    state.phase === "paused" ? "Simulation paused." : "Service resumed.";
});

ui.restart.addEventListener("click", () => location.reload());

ui.bridge.addEventListener("click", () => {
  if (state.phase !== "playing" && state.phase !== "paused") return;
  state.bridgeOpen = !state.bridgeOpen;
  if (
    level.maintenance &&
    !state.bridgeOpen &&
    state.elapsed >= level.maintenance.closeAt &&
    state.elapsed < level.maintenance.reopenAt
  ) {
    state.bridgeClosedForMaintenance = true;
  }
  if (
    level.maintenance &&
    state.bridgeOpen &&
    state.elapsed >= level.maintenance.reopenAt &&
    state.bridgeClosedForMaintenance
  ) {
    state.maintenanceComplete = true;
  }
  ui.bridge.textContent = `Bridge: ${state.bridgeOpen ? "open" : "closed"}`;
  ui.status.textContent = state.bridgeOpen
    ? "Bridge departures restored."
    : "Bridge closed: no new cross-river departures.";
  render();
});

document.addEventListener("keydown", (event) => {
  if (event.repeat || event.target.matches("button")) return;
  if (event.key.toLowerCase() === "p") ui.pause.click();
  if (event.key.toLowerCase() === "r") location.reload();
  if (event.key === "Escape" && state.phase === "playing") {
    state.selected = null;
    ui.status.textContent = "Selection cleared.";
    render();
  }
});

ui.level.textContent = String(levelIndex + 1);
document.title = `Metro Manager - Level ${levelIndex + 1}`;
ui.objective.textContent =
  `${level.name}: select two stations to build tracks, connect the map, and deliver ${level.target} passengers.`;
ui.bridge.hidden = level.river === undefined;
ui.status.textContent = initialNetworkMessage();

addLink(stations[level.initial[0]], stations[level.initial[1]]);
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

let lastTimestamp = null;
function frame(timestamp) {
  const delta = lastTimestamp === null
    ? 0
    : Math.max(0, Math.min((timestamp - lastTimestamp) / 1000, 0.1));
  lastTimestamp = timestamp;
  if (state.phase === "playing") simulate(delta);
  updateUI();
  render();
  requestAnimationFrame(frame);
}

updateUI();
render();
requestAnimationFrame(frame);
