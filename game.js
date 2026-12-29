"use strict";

const canvas = document.getElementById("gameCanvas");
const context = canvas.getContext("2d");

const game = {
  width: 1280,
  height: 720,
  lastTime: 0,
  time: 0,
  levelDuration: 180,
};

const palette = {
  background: "#07101f",
  panel: "#0d1a2d",
  grid: "rgba(90, 218, 241, 0.13)",
  gridStrong: "rgba(90, 218, 241, 0.23)",
  road: "#172536",
  roadEdge: "#26394d",
  lane: "rgba(126, 159, 181, 0.28)",
  building: "#182c43",
  buildingLight: "#244261",
  buildingDark: "#101e31",
  cyan: "#5de2f2",
  cyanSoft: "rgba(93, 226, 242, 0.18)",
  amber: "#f6bd60",
  amberSoft: "rgba(246, 189, 96, 0.16)",
  text: "#d8edf5",
  muted: "#7593a7",
};

const cityBlocks = [
  { x: 46, y: 96, w: 270, h: 140, type: "residential" },
  { x: 346, y: 96, w: 236, h: 140, type: "commercial" },
  { x: 632, y: 96, w: 242, h: 140, type: "civic" },
  { x: 924, y: 96, w: 310, h: 140, type: "residential" },
  { x: 46, y: 286, w: 270, h: 168, type: "commercial" },
  { x: 346, y: 286, w: 236, h: 168, type: "residential" },
  { x: 632, y: 286, w: 242, h: 168, type: "civic" },
  { x: 924, y: 286, w: 310, h: 168, type: "commercial" },
  { x: 46, y: 504, w: 270, h: 158, type: "civic" },
  { x: 346, y: 504, w: 236, h: 158, type: "residential" },
  { x: 632, y: 504, w: 242, h: 158, type: "commercial" },
  { x: 924, y: 504, w: 310, h: 158, type: "residential" },
];

const metroZones = [
  { x: 346, y: 286, w: 236, h: 168, label: "CENTRAL CORE", accent: palette.cyan },
  { x: 632, y: 504, w: 242, h: 158, label: "EAST TERMINAL", accent: palette.amber },
];

const levelNumber = new URLSearchParams(window.location.search).get("level") === "2" ? 2 : 1;

const starterStations = [
  { id: "north-west", name: "NORTH GATE", x: 329, y: 261, active: true },
  { id: "central", name: "CENTRAL", x: 615, y: 261, active: true },
  { id: "east", name: "EAST PARK", x: 907, y: 261, active: false },
  { id: "city-center", name: "CITY CENTER", x: 615, y: 479, active: true },
];

const advancedStations = [
  { id: "north-west", name: "NORTH GATE", x: 329, y: 261, active: true },
  { id: "central", name: "CENTRAL", x: 615, y: 261, active: true },
  { id: "east", name: "EAST PARK", x: 907, y: 261, active: false },
  { id: "west", name: "WEST HUB", x: 329, y: 479, active: false },
  { id: "city-center", name: "CITY CENTER", x: 615, y: 479, active: true },
  { id: "terminal", name: "EAST TERMINAL", x: 907, y: 479, active: false },
  { id: "harbor", name: "HARBOR", x: 907, y: 621, active: false },
];

const stations = levelNumber === 2 ? advancedStations : starterStations;

const starterTracks = [
  { from: "north-west", to: "central" },
  { from: "central", to: "city-center" },
];

const advancedTracks = [
  { from: "north-west", to: "central" },
  { from: "central", to: "city-center" },
  { from: "city-center", to: "west" },
];

const tracks = levelNumber === 2 ? advancedTracks : starterTracks;

const starterTrackPairs = new Set([
  "central:north-west",
  "central:east",
  "central:city-center",
]);

const advancedTrackPairs = new Set([
  "central:north-west",
  "central:east",
  "central:city-center",
  "city-center:west",
  "city-center:terminal",
  "east:terminal",
  "terminal:harbor",
  "west:north-west",
]);

const validTrackPairs = levelNumber === 2 ? advancedTrackPairs : starterTrackPairs;

const stationInteraction = {
  hoverId: null,
  selectedId: null,
  invalidPlacementId: null,
  invalidUntil: 0,
  message: levelNumber === 2
    ? "Level 2: Expand the network and manage higher passenger demand."
    : "Starter objective: place EAST PARK, connect it to CENTRAL, then transport 5 passengers.",
  messageUntil: 0,
};

const starterLevel = {
  name: "STARTER LINE",
  number: 1,
  stationGoal: 1,
  trackGoal: 1,
  passengerGoal: 5,
  targetScore: 80,
  congestionLimit: 12,
  timeLimit: 180,
  initialMessage: "Starter objective: place EAST PARK, connect it to CENTRAL, then transport 5 passengers.",
};

const advancedLevel = {
  name: "EXPANDED NETWORK",
  number: 2,
  stationGoal: 2,
  trackGoal: 2,
  passengerGoal: 16,
  targetScore: 240,
  congestionLimit: 14,
  timeLimit: 240,
  stationCapacity: levelNumber === 2 ? 8 : 6,
  trainCapacity: levelNumber === 2 ? 8 : 6,
  initialMessage: "Level 2: Expand the network, balance 8-passenger station queues, and transport 16 passengers.",
};

const activeLevel = levelNumber === 2 ? advancedLevel : starterLevel;

const levelState = {
  status: "menu",
  reason: "",
  endedAt: null,
};

const tutorial = {
  step: 0,
  dismissed: levelNumber === 2,
  steps: [
    {
      title: "1. PLACE A STATION",
      instruction: "Click the amber EAST PARK marker to activate it. Station placement costs 25 resources.",
      condition: () => stations.find((station) => station.id === "east").active,
    },
    {
      title: "2. BUILD A TRACK",
      instruction: "Select CENTRAL, then EAST PARK to connect the two stations. Tracks cost 20 resources.",
      condition: () => tracks.some((track) => trackKey(track.from, track.to) === "central:east"),
    },
    {
      title: "3. TRANSPORT PASSENGERS",
      instruction: "Wait for passengers to queue, then let the train stop to board and deliver them.",
      condition: () => passengerSystem.transported > 0,
    },
    {
      title: "4. MANAGE CONGESTION",
      instruction: "Keep station queues below 8. BUSY and CROWDED warnings mean the network needs more capacity.",
      condition: () => passengerSystem.congestionPeak >= 8,
    },
  ],
};

const environmentalSwitches = {
  rain: false,
  rushHour: false,
  maintenance: false,
};

const environmentalRules = {
  rain: {
    label: "RAIN",
    activationCost: 5,
    upkeepCost: 1,
    upkeepInterval: 15,
  },
  rushHour: {
    label: "RUSH HOUR",
    activationCost: 8,
    upkeepCost: 2,
    upkeepInterval: 12,
  },
  maintenance: {
    label: "MAINTENANCE",
    activationCost: 6,
    upkeepCost: 1,
    upkeepInterval: 15,
  },
};

const resourceCapStatus = {
  strict: true,
  lastCapWarningAt: -10,
};

const constructionResources = {
  budget: 120,
  hardCap: 120,
  stationCost: 25,
  trackCost: 20,
  spent: 0,
  lastSwitchUpkeepAt: 0,
};

const performance = {
  passengerPoints: 0,
  efficiencyPoints: 0,
  congestionPenalty: 0,
  score: 0,
  grade: "C",
  lastCongestionPenaltyAt: 0,
};

const passengerSystem = {
  nextPassengerId: 1,
  nextSpawnAt: 1,
  transported: 0,
  congestionPeak: 0,
  waiting: stations.reduce((queues, station) => {
    queues[station.id] = [];
    return queues;
  }, {}),
  trains: [
    {
      id: "line-1",
      stationId: "north-west",
      passengers: [],
      capacity: levelNumber === 2 ? 8 : 6,
      route: [],
      routeIndex: 0,
      progress: 0,
      travelFrom: null,
      travelTo: null,
      state: "stopped",
      stopUntil: 1.5,
      nextDepartureAt: 1.5,
      direction: 1,
      lastStopAt: 0,
    },
  ],
};

const visualEffects = {
  particles: [],
  audioContext: null,
  soundEnabled: true,
  lastSoundAt: 0,
};

const congestionLevels = [
  { name: "NORMAL", threshold: 0, color: palette.cyan },
  { name: "BUSY", threshold: 4, color: palette.amber },
  { name: "CROWDED", threshold: 8, color: "#ff8f70" },
  { name: "CONGESTED", threshold: 12, color: "#ff5268" },
  { name: "CRITICAL", threshold: 14, color: "#ff294e" },
];

function congestionLevel(stationId) {
  const queueLength = passengerSystem.waiting[stationId].length;
  let level = congestionLevels[0];
  congestionLevels.forEach((candidate) => {
    if (queueLength >= candidate.threshold) level = candidate;
  });
  return level;
}

function updateCongestion() {
  let peak = 0;
  stations.forEach((station) => {
    const queueLength = passengerSystem.waiting[station.id].length;
    peak = Math.max(peak, queueLength);
  });
  passengerSystem.congestionPeak = peak;
}

function stationById(id) {
  return stations.find((station) => station.id === id);
}

function playUiSound(frequency = 440, duration = 0.08, volume = 0.025) {
  if (!visualEffects.soundEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!visualEffects.audioContext) visualEffects.audioContext = new AudioContext();
    const oscillator = visualEffects.audioContext.createOscillator();
    const gain = visualEffects.audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, visualEffects.audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      visualEffects.audioContext.currentTime + duration
    );
    oscillator.connect(gain);
    gain.connect(visualEffects.audioContext.destination);
    oscillator.start();
    oscillator.stop(visualEffects.audioContext.currentTime + duration);
  } catch (error) {
    visualEffects.soundEnabled = false;
  }
}

function emitParticles(x, y, color, count = 8) {
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count + Math.random() * 0.35;
    const speed = 18 + Math.random() * 34;
    visualEffects.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.7,
      color,
    });
  }
  if (visualEffects.particles.length > 160) {
    visualEffects.particles.splice(0, visualEffects.particles.length - 160);
  }
}

function updateVisualEffects(deltaTime) {
  visualEffects.particles = visualEffects.particles.filter((particle) => {
    particle.x += particle.vx * deltaTime;
    particle.y += particle.vy * deltaTime;
    particle.vy += 18 * deltaTime;
    particle.life -= deltaTime;
    return particle.life > 0;
  });
}

function drawVisualEffects() {
  visualEffects.particles.forEach((particle) => {
    context.save();
    context.globalAlpha = Math.max(0, particle.life / 0.7);
    context.fillStyle = particle.color;
    context.beginPath();
    context.arc(particle.x, particle.y, 2.2, 0, Math.PI * 2);
    context.fill();
    context.restore();
  });
}

function trackKey(fromId, toId) {
  return [fromId, toId].sort().join(":");
}

function hasTrack(fromId, toId) {
  return tracks.some((track) => trackKey(track.from, track.to) === trackKey(fromId, toId));
}

function isValidTrack(fromId, toId) {
  const from = stationById(fromId);
  const to = stationById(toId);
  return Boolean(
    from &&
    to &&
    from.active &&
    to.active &&
    fromId !== toId &&
    validTrackPairs.has(trackKey(fromId, toId)) &&
    !hasTrack(fromId, toId)
  );
}

function remainingResources() {
  return constructionResources.budget - constructionResources.spent;
}

function pointInMetroZone(point) {
  return metroZones.some((zone) => (
    point.x >= zone.x &&
    point.x <= zone.x + zone.w &&
    point.y >= zone.y &&
    point.y <= zone.y + zone.h
  ));
}

function stationCollides(point, radius = 38) {
  return stations.some((station) => (
    station.active &&
    Math.hypot(point.x - station.x, point.y - station.y) < radius * 2
  ));
}

function trackSegmentIntersectsStation(fromId, toId) {
  const from = stationById(fromId);
  const to = stationById(toId);
  if (!from || !to) return true;

  return stations.some((station) => {
    if (station.id === fromId || station.id === toId) return false;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared === 0) return true;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((station.x - from.x) * dx + (station.y - from.y) * dy) / lengthSquared
      )
    );
    const nearestX = from.x + t * dx;
    const nearestY = from.y + t * dy;
    return Math.hypot(station.x - nearestX, station.y - nearestY) < 28;
  });
}

function trainAt(point) {
  return passengerSystem.trains.some((train) => {
    let x;
    let y;
    if (train.travelFrom && train.travelTo) {
      const from = stationById(train.travelFrom);
      const to = stationById(train.travelTo);
      x = from.x + (to.x - from.x) * train.progress;
      y = from.y + (to.y - from.y) * train.progress;
    } else {
      const station = stationById(train.stationId);
      x = station.x;
      y = station.y;
    }
    return Math.hypot(point.x - x, point.y - y) <= 34;
  });
}

function spendResources(amount, reason) {
  if (amount < 0 || amount > remainingResources()) return false;
  const nextSpent = constructionResources.spent + amount;
  if (nextSpent > constructionResources.hardCap) {
    if (game.time - resourceCapStatus.lastCapWarningAt > 2) {
      stationInteraction.message = "STRICT RESOURCE CAP: expansion unavailable.";
      stationInteraction.messageUntil = game.time + 3;
      resourceCapStatus.lastCapWarningAt = game.time;
    }
    return false;
  }
  constructionResources.spent = Math.min(
    constructionResources.hardCap,
    constructionResources.spent + amount
  );
  if (reason) stationInteraction.message = reason;
  return true;
}

function updateEnvironmentalResourceCosts() {
  if (levelNumber !== 2) return;
  if (game.time - constructionResources.lastSwitchUpkeepAt < 12) return;

  const activeSwitches = Object.keys(environmentalSwitches).filter(
    (key) => environmentalSwitches[key]
  );
  const upkeep = activeSwitches.reduce((total, key) => (
    total + environmentalRules[key].upkeepCost
  ), 0);

  if (upkeep > 0) {
    if (upkeep <= remainingResources()) {
      spendResources(upkeep);
    } else {
      Object.keys(environmentalSwitches).forEach((key) => {
        environmentalSwitches[key] = false;
      });
      stationInteraction.message = "Resource cap reached; environmental switches disabled.";
      stationInteraction.messageUntil = game.time + 3;
    }
  }
  resourceCapStatus.strict = remainingResources() <= constructionResources.hardCap;
  constructionResources.lastSwitchUpkeepAt = game.time;
}

function findTrackRoute(fromId, toId) {
  if (fromId === toId) return [fromId];

  const graph = new Map();
  stations.forEach((station) => graph.set(station.id, []));
  tracks.forEach((track) => {
    graph.get(track.from)?.push(track.to);
    graph.get(track.to)?.push(track.from);
  });

  const queue = [{ id: fromId, path: [fromId] }];
  const visited = new Set([fromId]);
  while (queue.length > 0) {
    const current = queue.shift();
    for (const neighborId of graph.get(current.id) || []) {
      if (visited.has(neighborId)) continue;
      const path = [...current.path, neighborId];
      if (neighborId === toId) return path;
      visited.add(neighborId);
      queue.push({ id: neighborId, path });
    }
  }
  return null;
}

function activeStations() {
  return stations.filter((station) => station.active);
}

function spawnPassenger() {
  const availableStations = activeStations();
  if (availableStations.length < 2) return;

  const origin = availableStations[Math.floor(Math.random() * availableStations.length)];
  if (levelNumber === 2) {
    const demandPressure = environmentalSwitches.rushHour ? 1.5 : 1;
    const stationCapacity = advancedLevel.stationCapacity;
    const queue = passengerSystem.waiting[origin.id];
    const stationLoad = queue.length + demandPressure;
    if (stationLoad >= stationCapacity) {
      passengerSystem.waiting[origin.id] = queue.slice(-stationCapacity + 1);
    }
  }
  const destinations = availableStations.filter((station) => station.id !== origin.id);
  const destination = destinations[Math.floor(Math.random() * destinations.length)];
  passengerSystem.waiting[origin.id].push({
    id: passengerSystem.nextPassengerId,
    originId: origin.id,
    destinationId: destination.id,
  });
  passengerSystem.nextPassengerId += 1;
}

function starterObjectiveProgress() {
  const placedStationCount = stations.filter((station) => station.active).length - 3;
  const starterTrackCount = tracks.filter((track) => (
    track.from === "east" || track.to === "east"
  )).length;
  return {
    placedStationCount: Math.min(starterLevel.stationGoal, placedStationCount),
    starterTrackCount: Math.min(starterLevel.trackGoal, starterTrackCount),
    transported: Math.min(starterLevel.passengerGoal, passengerSystem.transported),
  };
}

function levelObjectiveProgress() {
  const placedStationCount = stations.filter((station) => station.active).length -
    (levelNumber === 2 ? 3 : 3);
  return {
    placedStationCount: Math.min(activeLevel.stationGoal, Math.max(0, placedStationCount)),
    expansionTrackCount: Math.min(
      activeLevel.trackGoal,
      levelNumber === 2 ? tracks.length - advancedTracks.length : tracks.length
    ),
    transported: Math.min(activeLevel.passengerGoal, passengerSystem.transported),
    congestionControlled: levelNumber === 2
      ? Math.min(1, passengerSystem.transported >= 8 && passengerSystem.congestionPeak < 14 ? 1 : 0)
      : 1,
  };
}

function updateTutorial() {
  if (tutorial.dismissed) return;
  while (
    tutorial.step < tutorial.steps.length &&
    tutorial.steps[tutorial.step].condition()
  ) {
    tutorial.step += 1;
  }
}

function completeLevelIfNeeded() {
  if (levelState.status !== "playing") return;

  const objectives = levelObjectiveProgress();
  const targetReached =
    objectives.placedStationCount >= activeLevel.stationGoal &&
    objectives.expansionTrackCount >= activeLevel.trackGoal &&
    objectives.transported >= activeLevel.passengerGoal &&
    objectives.congestionControlled >= 1 &&
    performance.score >= activeLevel.targetScore;

  if (targetReached) {
    levelState.status = "won";
    levelState.reason = levelNumber === 2
      ? "Advanced network objectives completed."
      : "Starter objectives completed.";
    levelState.endedAt = game.time;
    stationInteraction.message = "LEVEL COMPLETE - Starter line operational.";
  } else if (passengerSystem.congestionPeak >= activeLevel.congestionLimit) {
    levelState.status = "lost";
    levelState.reason = `Congestion reached ${activeLevel.congestionLimit}.`;
    levelState.endedAt = game.time;
    stationInteraction.message = "LEVEL FAILED - Station congestion limit exceeded.";
  } else if (game.time >= activeLevel.timeLimit) {
    levelState.status = "lost";
    levelState.reason = "The mission timer expired.";
    levelState.endedAt = game.time;
    stationInteraction.message = "LEVEL FAILED - Time limit expired.";
  }
}

function startLevel(level) {
  const targetUrl = level === 2 ? "?level=2" : "?level=1";
  window.location.search = targetUrl;
}

function restartCurrentLevel() {
  window.location.reload();
}

function boardPassengers(train) {
  const queue = passengerSystem.waiting[train.stationId];
  const boardedIds = new Set();
  const stationCapacity = levelNumber === 2 ? advancedLevel.stationCapacity : 6;
  for (const passenger of queue) {
    if (train.passengers.length >= train.capacity) break;
    if (queue.length > stationCapacity && train.passengers.length >= train.capacity - 2) break;
    if (findTrackRoute(train.stationId, passenger.destinationId)) {
      train.passengers.push(passenger);
      boardedIds.add(passenger.id);
    }
  }
  passengerSystem.waiting[train.stationId] = queue.filter(
    (passenger) => !boardedIds.has(passenger.id)
  );
  if (boardedIds.size > 0) {
    const station = stationById(train.stationId);
    emitParticles(station.x, station.y, palette.amber, boardedIds.size * 2);
    playUiSound(380, 0.07, 0.014);
  }
}

function prepareTrainDeparture(train) {
  if (train.passengers.length === 0) {
    train.state = "stopped";
    train.stopUntil = game.time + 1;
    train.nextDepartureAt = train.stopUntil;
    return;
  }

  const passenger = train.passengers[0];
  const route = findTrackRoute(train.stationId, passenger.destinationId);
  if (!route || route.length < 2) {
    train.passengers = train.passengers.filter((item) => item.id !== passenger.id);
    passengerSystem.waiting[train.stationId].push(passenger);
    train.state = "stopped";
    train.stopUntil = game.time + 1;
    train.nextDepartureAt = train.stopUntil;
    return;
  }

  train.route = route;
  train.routeIndex = 0;
  train.travelFrom = route[0];
  train.travelTo = route[1];
  train.progress = 0;
  train.state = "departing";
  train.stopUntil = game.time;
  train.nextDepartureAt = game.time;
}

function offboardPassengers(train) {
  const remaining = [];
  train.passengers.forEach((passenger) => {
    if (passenger.destinationId === train.stationId) {
      passengerSystem.transported += 1;
      performance.passengerPoints += 10;
      emitParticles(
        stationById(train.stationId).x,
        stationById(train.stationId).y,
        palette.cyan,
        10
      );
      playUiSound(620, 0.09, 0.018);
    } else {
      remaining.push(passenger);
    }
  });
  train.passengers = remaining;
}

function calculatePerformance() {
  const congestedStations = stations.filter(
    (station) => passengerSystem.waiting[station.id].length >= congestionLevels[2].threshold
  ).length;

  if (game.time - performance.lastCongestionPenaltyAt >= 5) {
    if (congestedStations > 0) {
      performance.congestionPenalty += congestedStations * 2;
      performance.lastCongestionPenaltyAt = game.time;
    }
  }

  performance.score = Math.max(
    0,
    performance.passengerPoints +
    performance.efficiencyPoints -
    performance.congestionPenalty
  );

  if (performance.score >= 300) performance.grade = "A";
  else if (performance.score >= 180) performance.grade = "B";
  else if (performance.score >= 80) performance.grade = "C";
  else performance.grade = "D";
}

function updatePassengerSystem(deltaTime) {
  if (game.time >= passengerSystem.nextSpawnAt) {
    spawnPassenger();
    const demandInterval = environmentalSwitches.rushHour ? 1.1 : 2.8;
    passengerSystem.nextSpawnAt = game.time + demandInterval + Math.random() * 1.2;
  }

  passengerSystem.trains.forEach((train) => {
    if (train.travelFrom && train.travelTo) {
      const from = stationById(train.travelFrom);
      const to = stationById(train.travelTo);
      if (train.state === "stopped" && game.time < train.stopUntil) return;
      train.state = "moving";
      train.direction = to.x >= from.x ? 1 : -1;
      const baseSpeed = levelNumber === 2 ? 0.19 : 0.16;
      const weatherSpeed = environmentalSwitches.rain ? baseSpeed * 0.72 : baseSpeed;
      const maintenanceSpeed = environmentalSwitches.maintenance ? baseSpeed * 0.55 : weatherSpeed;
      const capacityPenalty = train.passengers.length >= train.capacity
        ? 0.88
        : 1;
      train.progress += deltaTime * maintenanceSpeed * capacityPenalty;
      if (train.progress >= 1) {
        train.stationId = train.travelTo;
        train.routeIndex += 1;
        train.travelFrom = null;
        train.travelTo = null;
        train.progress = 0;
        train.state = "stopped";
        train.stopUntil = game.time + 1.25;
        train.nextDepartureAt = train.stopUntil;
        train.lastStopAt = game.time;
        offboardPassengers(train);

        if (train.routeIndex + 1 < train.route.length) {
          train.travelFrom = train.route[train.routeIndex];
          train.travelTo = train.route[train.routeIndex + 1];
          train.progress = 0;
          train.state = "stopped";
          train.stopUntil = game.time + 1.25;
          train.nextDepartureAt = train.stopUntil;
        } else {
          train.route = [];
          train.routeIndex = 0;
          train.nextDepartureAt = game.time + 1.25;
        }
        boardPassengers(train);
      }
      void from;
      void to;
      return;
    }

    if (train.state === "stopped") {
      if (game.time < train.stopUntil) return;
      if (train.passengers.length === 0) boardPassengers(train);
      prepareTrainDeparture(train);
      return;
    }

    if (game.time >= train.nextDepartureAt) {
      if (train.passengers.length === 0) boardPassengers(train);
      prepareTrainDeparture(train);
    }
  });

  updateCongestion();
  calculatePerformance();
  updateEnvironmentalResourceCosts();
}

function resizeCanvas() {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();

  const targetWidth = Math.round(rect.width * pixelRatio);
  const targetHeight = Math.round(rect.height * pixelRatio);
  if (canvas.width === targetWidth && canvas.height === targetHeight) return;
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  context.setTransform(
    canvas.width / game.width,
    0,
    0,
    canvas.height / game.height,
    0,
    0
  );
}

function roundedRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function pseudoRandom(seed) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function drawBackground() {
  const gradient = context.createLinearGradient(0, 0, 0, game.height);
  gradient.addColorStop(0, "#081525");
  gradient.addColorStop(0.55, "#07101f");
  gradient.addColorStop(1, "#050915");
  context.fillStyle = gradient;
  context.fillRect(0, 0, game.width, game.height);

  context.fillStyle = "rgba(78, 165, 200, 0.05)";
  context.beginPath();
  context.arc(1080, 100, 290, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "rgba(93, 226, 242, 0.035)";
  context.beginPath();
  context.arc(245, 610, 330, 0, Math.PI * 2);
  context.fill();

  if (levelNumber === 2 && environmentalSwitches.rain) {
    context.strokeStyle = "rgba(113, 183, 255, 0.18)";
    context.lineWidth = 1;
    for (let index = 0; index < 42; index += 1) {
      const x = (index * 47 + game.time * 120) % game.width;
      const y = (index * 83 + game.time * 210) % game.height;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 8, y + 18);
      context.stroke();
    }
  }
}

function drawRoadNetwork() {
  const roads = [
    { x: 0, y: 250, w: 1280, h: 22 },
    { x: 0, y: 468, w: 1280, h: 22 },
    { x: 318, y: 62, w: 22, h: 616 },
    { x: 604, y: 62, w: 22, h: 616 },
    { x: 896, y: 62, w: 22, h: 616 },
  ];

  roads.forEach((road) => {
    context.fillStyle = palette.roadEdge;
    context.fillRect(road.x - 3, road.y - 3, road.w + 6, road.h + 6);
    context.fillStyle = palette.road;
    context.fillRect(road.x, road.y, road.w, road.h);

    context.fillStyle = palette.lane;
    if (road.w > road.h) {
      context.fillRect(road.x + 8, road.y + road.h / 2 - 1, road.w - 16, 2);
    } else {
      context.fillRect(road.x + road.w / 2 - 1, road.y + 8, 2, road.h - 16);
    }
  });

  context.fillStyle = palette.road;
  context.fillRect(0, 62, 1280, 18);
  context.fillRect(0, 660, 1280, 18);
}

function drawBuilding(block, index) {
  const columns = block.w > 260 ? 4 : 3;
  const rows = block.h > 150 ? 2 : 1;
  const gap = 11;
  const padding = 18;
  const cellW = (block.w - padding * 2 - gap * (columns - 1)) / columns;
  const cellH = (block.h - padding * 2 - gap * (rows - 1)) / rows;

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const seed = index * 31 + row * 7 + column * 13;
      const buildingHeight = 18 + pseudoRandom(seed) * 30;
      const x = block.x + padding + column * (cellW + gap);
      const y = block.y + padding + row * (cellH + gap);
      const width = cellW;
      const height = Math.max(32, cellH - 7);

      context.fillStyle = "rgba(0, 0, 0, 0.25)";
      roundedRect(x + 4, y + 5, width, height, 5);
      context.fill();

      const buildingGradient = context.createLinearGradient(x, y, x, y + height);
      buildingGradient.addColorStop(0, palette.buildingLight);
      buildingGradient.addColorStop(1, palette.building);
      context.fillStyle = buildingGradient;
      roundedRect(x, y, width, height, 5);
      context.fill();

      context.fillStyle = block.type === "civic"
        ? "rgba(246, 189, 96, 0.14)"
        : "rgba(93, 226, 242, 0.10)";
      roundedRect(x + 5, y + 5, width - 10, 7, 3);
      context.fill();

      const windowRows = Math.max(2, Math.floor((height - 18) / 13));
      const windowColumns = Math.max(3, Math.floor((width - 14) / 18));
      for (let wy = 0; wy < windowRows; wy += 1) {
        for (let wx = 0; wx < windowColumns; wx += 1) {
          const lit = pseudoRandom(seed + wy * 11 + wx * 17) > 0.55;
          context.fillStyle = lit
            ? "rgba(255, 221, 150, 0.68)"
            : "rgba(84, 133, 160, 0.22)";
          context.fillRect(
            x + 9 + wx * ((width - 18) / windowColumns),
            y + 19 + wy * 12,
            4,
            5
          );
        }
      }

      context.fillStyle = "rgba(93, 226, 242, 0.22)";
      context.fillRect(x + width - 13, y + 10, 4, buildingHeight);
    }
  }
}

function drawConstructionGrid() {
  context.save();
  context.beginPath();
  context.rect(34, 84, 1212, 588);
  context.clip();

  context.strokeStyle = palette.grid;
  context.lineWidth = 1;
  for (let x = 34; x <= 1246; x += 30) {
    context.beginPath();
    context.moveTo(x, 84);
    context.lineTo(x, 672);
    context.stroke();
  }
  for (let y = 84; y <= 672; y += 30) {
    context.beginPath();
    context.moveTo(34, y);
    context.lineTo(1246, y);
    context.stroke();
  }
  context.restore();

  context.strokeStyle = palette.gridStrong;
  context.lineWidth = 1;
  context.strokeRect(34.5, 84.5, 1211, 587);
}

function drawMetroZones(time) {
  metroZones.forEach((zone, index) => {
    const pulse = 0.55 + Math.sin(time * 2.2 + index) * 0.12;
    context.fillStyle = index === 0 ? "rgba(93, 226, 242, 0.08)" : "rgba(246, 189, 96, 0.07)";
    roundedRect(zone.x + 8, zone.y + 8, zone.w - 16, zone.h - 16, 12);
    context.fill();

    context.strokeStyle = zone.accent;
    context.globalAlpha = pulse;
    context.lineWidth = 2;
    context.setLineDash([8, 7]);
    roundedRect(zone.x + 8, zone.y + 8, zone.w - 16, zone.h - 16, 12);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;

    context.fillStyle = zone.accent;
    context.font = "700 11px system-ui";
    context.fillText(zone.label, zone.x + 18, zone.y + 28);

    context.font = "600 10px system-ui";
    context.fillStyle = palette.muted;
    context.fillText("METRO CONSTRUCTION ZONE", zone.x + 18, zone.y + 44);

    const markerX = zone.x + zone.w - 34;
    const markerY = zone.y + 32;
    context.fillStyle = zone.accent;
    context.beginPath();
    context.arc(markerX, markerY, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = palette.background;
    context.beginPath();
    context.arc(markerX, markerY, 3, 0, Math.PI * 2);
    context.fill();
  });
}

function drawTracks(time) {
  tracks.forEach((track) => {
    const from = stationById(track.from);
    const to = stationById(track.to);
    if (!from || !to) return;

    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";

    context.strokeStyle = "rgba(93, 226, 242, 0.22)";
    context.lineWidth = 12;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();

    context.strokeStyle = palette.buildingDark;
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();

    context.strokeStyle = palette.cyan;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();

    const segmentLength = Math.hypot(to.x - from.x, to.y - from.y);
    const offset = (time * 34) % 24;
    const steps = Math.max(1, Math.floor(segmentLength / 24));
    context.fillStyle = "rgba(216, 237, 245, 0.7)";
    for (let step = 0; step <= steps; step += 1) {
      const progress = (step * 24 + offset) / segmentLength;
      if (progress > 1) continue;
      const x = from.x + (to.x - from.x) * progress;
      const y = from.y + (to.y - from.y) * progress;
      context.beginPath();
      context.arc(x, y, 1.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  });
}

function drawStation(station, time) {
  const size = 28;
  const hover = stationInteraction.hoverId === station.id;
  const selected = stationInteraction.selectedId === station.id;
  const accent = station.active ? palette.cyan : palette.amber;
  const pulse = 0.65 + Math.sin(time * 3 + station.x * 0.02) * 0.18;
  const congestion = congestionLevel(station.id);
  const queueLength = passengerSystem.waiting[station.id].length;

  context.save();
  if (stationInteraction.invalidPlacementId === station.id) {
    context.strokeStyle = "#ff294e";
    context.lineWidth = 4;
    context.beginPath();
    context.arc(station.x, station.y, size + 16, 0, Math.PI * 2);
    context.stroke();
  }
  if (selected) {
    context.strokeStyle = palette.text;
    context.lineWidth = 2;
    context.setLineDash([3, 3]);
    context.beginPath();
    context.arc(station.x, station.y, size + 12, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
  }
  context.globalAlpha = station.active ? pulse : 0.72;
  context.strokeStyle = accent;
  context.lineWidth = hover ? 3 : 2;
  context.setLineDash(station.active ? [] : [5, 4]);
  context.beginPath();
  context.arc(station.x, station.y, size + (hover ? 6 : 2), 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);
  context.globalAlpha = 1;

  context.fillStyle = "rgba(3, 8, 18, 0.92)";
  context.strokeStyle = accent;
  context.lineWidth = 2;
  roundedRect(station.x - 22, station.y - 14, 44, 28, 7);
  context.fill();
  context.stroke();

  context.fillStyle = accent;
  context.beginPath();
  context.moveTo(station.x - 13, station.y - 7);
  context.lineTo(station.x - 13, station.y + 7);
  context.lineTo(station.x - 7, station.y + 7);
  context.lineTo(station.x - 7, station.y - 1);
  context.lineTo(station.x - 2, station.y - 7);
  context.lineTo(station.x + 2, station.y - 7);
  context.lineTo(station.x + 7, station.y - 1);
  context.lineTo(station.x + 7, station.y + 7);
  context.lineTo(station.x + 13, station.y + 7);
  context.lineTo(station.x + 13, station.y - 7);
  context.closePath();
  context.fill();

  context.fillStyle = station.active ? palette.cyan : palette.amber;
  context.beginPath();
  context.arc(station.x + 18, station.y - 19, 5, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = palette.background;
  context.beginPath();
  context.arc(station.x + 18, station.y - 19, 2, 0, Math.PI * 2);
  context.fill();

  if (queueLength >= congestionLevels[1].threshold) {
    const warningPulse = 1 + Math.sin(time * 5) * 0.16;
    context.strokeStyle = congestion.color;
    context.lineWidth = congestion.name === "CONGESTED" ? 4 : 3;
    context.globalAlpha = congestion.name === "CONGESTED" ? 0.95 : 0.72;
    context.beginPath();
    context.arc(
      station.x,
      station.y,
      (size + 14) * warningPulse,
      0,
      Math.PI * 2
    );
    context.stroke();
    context.globalAlpha = 1;

    context.fillStyle = congestion.color;
    context.beginPath();
    context.moveTo(station.x - 25, station.y - 39);
    context.lineTo(station.x - 17, station.y - 53);
    context.lineTo(station.x - 9, station.y - 39);
    context.closePath();
    context.fill();
    context.fillStyle = palette.background;
    context.font = "700 8px system-ui";
    context.textAlign = "center";
    context.fillText(String(queueLength), station.x - 17, station.y - 42);
  }

  context.textAlign = "center";
  context.fillStyle = palette.text;
  context.font = "700 10px system-ui";
  context.fillText(station.name, station.x, station.y + 45);

  context.fillStyle = station.active ? palette.cyan : palette.amber;
  context.font = "600 9px system-ui";
  context.fillText(station.active ? "ACTIVE" : "PLACE STATION", station.x, station.y + 58);
  if (queueLength >= congestionLevels[1].threshold) {
    context.fillStyle = congestion.color;
    context.font = "700 9px system-ui";
    context.fillText(congestion.name, station.x, station.y + 70);
  }
  context.textAlign = "left";
  context.restore();
}

function drawStations(time) {
  stations.forEach((station) => drawStation(station, time));
}

function drawPassengerQueues() {
  stations.forEach((station) => {
    const queue = passengerSystem.waiting[station.id];
    if (queue.length === 0) return;

    const visibleCount = Math.min(queue.length, 8);
    context.save();
    context.fillStyle = "rgba(5, 9, 21, 0.88)";
    roundedRect(station.x + 31, station.y - 27, 88, 34, 8);
    context.fill();

    context.fillStyle = palette.text;
    context.font = "700 9px system-ui";
    context.fillText(`WAIT ${queue.length}`, station.x + 41, station.y - 15);

    for (let index = 0; index < visibleCount; index += 1) {
      const passenger = queue[index];
      const destination = stationById(passenger.destinationId);
      context.fillStyle = destination && destination.active ? palette.amber : palette.muted;
      context.beginPath();
      const drift = Math.sin(game.time * 4 + index) * 1.2;
      context.arc(station.x + 43 + index * 8, station.y - 5 + drift, 2.8, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  });
}

function drawTrains(time) {
  passengerSystem.trains.forEach((train) => {
    let x;
    let y;
    if (train.travelFrom && train.travelTo) {
      const from = stationById(train.travelFrom);
      const to = stationById(train.travelTo);
      x = from.x + (to.x - from.x) * train.progress;
      y = from.y + (to.y - from.y) * train.progress;
    } else {
      const station = stationById(train.stationId);
      x = station.x;
      y = station.y;
    }

    context.save();
    context.translate(x, y);
    const bob = train.state === "moving" ? Math.sin(time * 12) * 1.2 : 0;
    context.translate(0, bob);
    if (train.state === "moving") {
      context.shadowColor = palette.cyan;
      context.shadowBlur = 14;
    }
    context.fillStyle = "rgba(5, 9, 21, 0.92)";
    context.strokeStyle = palette.cyan;
    context.lineWidth = 2;
    roundedRect(-23, -12, 46, 24, 7);
    context.fill();
    context.stroke();

    context.shadowBlur = 0;
    context.fillStyle = palette.cyan;
    context.beginPath();
    context.moveTo(-14, -5);
    context.lineTo(-8, -5);
    context.lineTo(-8, 5);
    context.lineTo(-14, 5);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(8, -5);
    context.lineTo(14, -5);
    context.lineTo(14, 5);
    context.lineTo(8, 5);
    context.closePath();
    context.fill();

    context.strokeStyle = palette.text;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-5, 0);
    context.lineTo(5, 0);
    context.stroke();

    if (train.state === "stopped") {
      context.fillStyle = palette.amber;
      context.fillRect(-3, -10, 6, 20);
      context.fillStyle = palette.background;
      context.fillRect(-1, -8, 2, 16);
    }

    context.fillStyle = palette.amber;
    context.beginPath();
    context.arc(17, -16, 7 + Math.sin(time * 4) * 1.2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = palette.background;
    context.font = "700 8px system-ui";
    context.textAlign = "center";
    context.fillText(String(train.passengers.length), 17, -13);

    context.fillStyle = train.state === "stopped" ? palette.amber : palette.cyan;
    context.font = "700 9px system-ui";
    context.fillText(
      train.state === "stopped" ? "STATION STOP" : "EN ROUTE",
      0,
      -29
    );

    if (train.state === "stopped") {
      context.fillStyle = palette.cyan;
      context.font = "700 8px system-ui";
      context.fillText("INTERACT", 0, 31);
    }
    context.restore();
  });
}

function drawPassengerStatus() {
  const waitingCount = stations.reduce(
    (total, station) => total + passengerSystem.waiting[station.id].length,
    0
  );
  const aboardCount = passengerSystem.trains.reduce(
    (total, train) => total + train.passengers.length,
    0
  );

  context.fillStyle = "rgba(5, 9, 21, 0.82)";
  roundedRect(34, 620, 292, levelNumber === 2 ? 54 : 42, 8);
  context.fill();
  context.fillStyle = palette.text;
  context.font = "700 10px system-ui";
  context.fillText(`WAITING ${waitingCount}  /  ABOARD ${aboardCount}`, 48, 638);
  context.fillStyle = palette.muted;
  context.font = "600 10px system-ui";
  context.fillText(`TRANSPORTED ${passengerSystem.transported}`, 48, 653);

  const peakLevel = congestionLevel(
    stations.reduce((highest, station) => (
      passengerSystem.waiting[station.id].length >
      passengerSystem.waiting[highest.id].length ? station : highest
    ), stations[0]).id
  );
  context.fillStyle = peakLevel.color;
  context.font = "700 10px system-ui";
  context.fillText(`PEAK ${passengerSystem.congestionPeak} / ${peakLevel.name}`, 194, 653);

  if (levelNumber === 2) {
    context.fillStyle = palette.muted;
    context.font = "600 9px system-ui";
    context.fillText(`STATION CAP ${advancedLevel.stationCapacity} / TRAIN ${advancedLevel.trainCapacity}`, 48, 662);
  }
}

function drawResourceStatus() {
  const remaining = remainingResources();
  const resourceColor = remaining < constructionResources.trackCost
    ? "#ff5268"
    : palette.amber;

  context.fillStyle = "rgba(5, 9, 21, 0.88)";
  roundedRect(1006, 70, 240, 74, 8);
  context.fill();

  context.fillStyle = palette.muted;
  context.font = "600 10px system-ui";
  context.fillText("RESOURCE CAP", 1020, 89);

  context.fillStyle = resourceColor;
  context.font = "700 18px system-ui";
  context.fillText(String(remaining), 1020, 112);

  context.fillStyle = palette.muted;
  context.font = "600 10px system-ui";
  context.fillText(`/ ${constructionResources.hardCap}  REMAINING`, 1060, 112);

  context.fillStyle = remaining === 0 ? "#ff5268" : palette.muted;
  context.font = "700 9px system-ui";
  context.fillText(
    remaining === 0 ? "STRICT CAP REACHED" : `SPENT ${constructionResources.spent}`,
    1020,
    127
  );

  context.fillStyle = "rgba(93, 226, 242, 0.16)";
  roundedRect(1020, 136, 210, 4, 2);
  context.fill();
  context.fillStyle = resourceColor;
  roundedRect(1020, 136, 210 * Math.max(0, remaining / constructionResources.hardCap), 4, 2);
  context.fill();

  if (remaining < constructionResources.trackCost) {
    context.fillStyle = "rgba(255, 82, 104, 0.16)";
    roundedRect(1006, 70, 240, 74, 8);
    context.fill();
  }
}

function drawPerformanceStatus() {
  const scoreColor = performance.grade === "A"
    ? palette.cyan
    : performance.grade === "D"
      ? "#ff5268"
      : palette.amber;

  context.fillStyle = "rgba(5, 9, 21, 0.88)";
  roundedRect(338, 620, 322, 42, 8);
  context.fill();

  context.fillStyle = palette.muted;
  context.font = "600 10px system-ui";
  context.fillText("PERFORMANCE", 352, 638);
  context.fillStyle = scoreColor;
  context.font = "700 18px system-ui";
  context.fillText(String(performance.score), 352, 656);

  context.fillStyle = palette.muted;
  context.font = "600 10px system-ui";
  context.fillText(`GRADE ${performance.grade}`, 428, 656);
  context.fillText(`+PAX ${performance.passengerPoints}`, 500, 656);
  context.fillText(`-CONGESTION ${performance.congestionPenalty}`, 570, 656);
}

function formatGameTime(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function levelProgress() {
  const progressFromTime = Math.min(1, game.time / activeLevel.timeLimit);
  const transportGoal = activeLevel.passengerGoal;
  const progressFromPassengers = Math.min(1, passengerSystem.transported / transportGoal);
  const progressFromNetwork = Math.min(1, levelObjectiveProgress().expansionTrackCount / activeLevel.trackGoal);
  return Math.max(0, Math.min(1,
    progressFromTime * 0.35 +
    progressFromPassengers * 0.45 +
    progressFromNetwork * 0.20
  ));
}

function drawHudOverview() {
  const waitingCount = stations.reduce(
    (total, station) => total + passengerSystem.waiting[station.id].length,
    0
  );
  const aboardCount = passengerSystem.trains.reduce(
    (total, train) => total + train.passengers.length,
    0
  );
  const progress = levelProgress();
  const remainingTime = Math.max(0, activeLevel.timeLimit - game.time);

  context.fillStyle = "rgba(5, 9, 21, 0.90)";
  roundedRect(34, 112, 302, 110, 8);
  context.fill();

  context.fillStyle = palette.muted;
  context.font = "600 10px system-ui";
  context.fillText("MISSION HUD", 48, 132);

  context.fillStyle = palette.text;
  context.font = "700 15px system-ui";
  context.fillText(formatGameTime(game.time), 48, 154);
  context.fillStyle = palette.cyan;
  context.fillText(String(performance.score), 134, 154);
  context.fillStyle = palette.muted;
  context.font = "600 9px system-ui";
  context.fillText("TIME", 48, 168);
  context.fillText("SCORE", 134, 168);

  context.fillStyle = palette.text;
  context.font = "700 10px system-ui";
  context.fillText(`PAX ${waitingCount} WAIT / ${aboardCount} BOARD`, 48, 187);
  context.fillStyle = peakCongestionColor();
  context.fillText(`CONGESTION ${passengerSystem.congestionPeak}`, 184, 187);

  context.fillStyle = "rgba(93, 226, 242, 0.16)";
  roundedRect(48, 194, 274, 4, 2);
  context.fill();
  context.fillStyle = palette.cyan;
  roundedRect(48, 194, 274 * progress, 4, 2);
  context.fill();

  context.fillStyle = palette.muted;
  context.font = "600 9px system-ui";
  context.fillText(`LEVEL ${activeLevel.number} ${Math.round(progress * 100)}%  /  ${formatGameTime(remainingTime)} REMAINING`, 48, 214);
}

function drawStarterObjectives() {
  const objectives = levelObjectiveProgress();
  const stationDone = objectives.placedStationCount >= activeLevel.stationGoal;
  const trackDone = objectives.expansionTrackCount >= activeLevel.trackGoal;
  const passengerDone = objectives.transported >= activeLevel.passengerGoal;
  const congestionDone = objectives.congestionControlled >= 1;

  context.fillStyle = "rgba(5, 9, 21, 0.90)";
  roundedRect(34, 232, 302, levelNumber === 2 ? 128 : 112, 8);
  context.fill();

  context.fillStyle = palette.cyan;
  context.font = "700 11px system-ui";
  context.fillText(`LEVEL ${activeLevel.number}  /  ${activeLevel.name}`, 48, 252);
  context.fillStyle = palette.muted;
  context.font = "600 9px system-ui";
  context.fillText(levelNumber === 2 ? "ADVANCED OBJECTIVES" : "STARTER OBJECTIVES", 48, 266);

  const objectiveRows = [
    {
      label: levelNumber === 2 ? "Place extra stations" : "Place EAST PARK",
      done: stationDone,
      value: `${objectives.placedStationCount}/${activeLevel.stationGoal}`,
    },
    {
      label: levelNumber === 2 ? "Build expanded tracks" : "Connect EAST PARK",
      done: trackDone,
      value: `${objectives.expansionTrackCount}/${activeLevel.trackGoal}`,
    },
    {
      label: "Transport passengers",
      done: passengerDone,
      value: `${objectives.transported}/${activeLevel.passengerGoal}`,
    },
  ];

  if (levelNumber === 2) {
    objectiveRows.push({
      label: "Control congestion",
      done: congestionDone,
      value: passengerSystem.congestionPeak < activeLevel.congestionLimit ? "SAFE" : "PRESSURE",
    });
  }

  objectiveRows.forEach((objective, index) => {
    const y = 286 + index * 16;
    context.fillStyle = objective.done ? palette.cyan : palette.amber;
    context.beginPath();
    context.arc(53, y - 3, 4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = objective.done ? palette.cyan : palette.text;
    context.font = "600 10px system-ui";
    context.fillText(objective.label, 66, y);
    context.textAlign = "right";
    context.fillStyle = palette.muted;
    context.fillText(objective.value, 322, y);
    context.textAlign = "left";
  });
}

function drawTutorial() {
  if (tutorial.dismissed || tutorial.step >= tutorial.steps.length) return;
  const current = tutorial.steps[tutorial.step];
  const panelX = 944;
  const panelY = 232;

  context.fillStyle = "rgba(5, 9, 21, 0.94)";
  roundedRect(panelX, panelY, 302, 112, 8);
  context.fill();
  context.strokeStyle = palette.cyan;
  context.lineWidth = 1;
  roundedRect(panelX + 0.5, panelY + 0.5, 301, 111, 8);
  context.stroke();

  context.fillStyle = palette.cyan;
  context.font = "700 11px system-ui";
  context.fillText("TUTORIAL", panelX + 14, panelY + 20);
  context.fillStyle = palette.text;
  context.font = "700 10px system-ui";
  context.fillText(current.title, panelX + 14, panelY + 40);

  context.fillStyle = palette.muted;
  context.font = "600 10px system-ui";
  const words = current.instruction.split(" ");
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width > 272) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((text, index) => {
    context.fillText(text, panelX + 14, panelY + 58 + index * 14);
  });

  context.fillStyle = palette.muted;
  context.font = "600 9px system-ui";
  context.fillText(`STEP ${tutorial.step + 1} / ${tutorial.steps.length}`, panelX + 14, panelY + 104);
  context.textAlign = "right";
  context.fillStyle = palette.cyan;
  context.fillText("Click to dismiss", panelX + 288, panelY + 104);
  context.textAlign = "left";
}

function drawLevelEnd() {
  if (levelState.status === "playing") return;

  const won = levelState.status === "won";
  const accent = won ? palette.cyan : "#ff5268";
  context.fillStyle = "rgba(5, 9, 21, 0.86)";
  context.fillRect(0, 62, game.width, game.height - 104);

  context.fillStyle = "rgba(5, 9, 21, 0.96)";
  roundedRect(420, 236, 440, 190, 16);
  context.fill();
  context.strokeStyle = accent;
  context.lineWidth = 3;
  roundedRect(421.5, 237.5, 437, 187, 16);
  context.stroke();

  context.textAlign = "center";
  context.fillStyle = accent;
  context.font = "700 28px system-ui";
  context.fillText(won ? "LEVEL COMPLETE" : "LEVEL FAILED", 640, 286);
  context.fillStyle = palette.text;
  context.font = "700 14px system-ui";
  context.fillText(levelState.reason, 640, 318);

  context.fillStyle = palette.muted;
  context.font = "600 11px system-ui";
  context.fillText(`Passengers transported: ${passengerSystem.transported}`, 640, 348);
  context.fillText(`Final score: ${performance.score}`, 640, 368);
  context.fillText(`Peak congestion: ${passengerSystem.congestionPeak}`, 640, 388);
  context.fillText(
    won && levelNumber === 1
      ? "Click to enter Level 2"
      : won
        ? "Level 2 complete - Click to replay"
        : "Click to restart",
    640,
    414
  );
  context.textAlign = "left";
}

function drawEnvironmentalSwitches() {
  if (levelNumber !== 2) return;

  const panelX = 944;
  const panelY = 232;
  const switches = [
    { key: "rain", label: "RAIN", color: "#71b7ff" },
    { key: "rushHour", label: "RUSH HOUR", color: palette.amber },
    { key: "maintenance", label: "MAINTENANCE", color: "#ff5268" },
  ];

  context.fillStyle = "rgba(5, 9, 21, 0.94)";
  roundedRect(panelX, panelY, 302, 112, 8);
  context.fill();
  context.fillStyle = palette.cyan;
  context.font = "700 11px system-ui";
  context.fillText("ENVIRONMENTAL SWITCHES", panelX + 14, panelY + 20);

  switches.forEach((item, index) => {
    const y = panelY + 43 + index * 22;
    const enabled = environmentalSwitches[item.key];
    context.fillStyle = enabled ? item.color : "rgba(117, 147, 167, 0.35)";
    context.beginPath();
    context.arc(panelX + 20, y - 3, 5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = enabled ? palette.text : palette.muted;
    context.font = "600 10px system-ui";
    context.fillText(item.label, panelX + 34, y);
    context.textAlign = "right";
    context.fillText(enabled ? "ON" : "OFF", panelX + 288, y);
    context.textAlign = "left";
  });

  context.fillStyle = palette.muted;
  context.font = "600 9px system-ui";
  context.fillText(
    `SWITCH COSTS: RAIN 5 / RUSH 8 / MAINT 6`,
    panelX + 14,
    panelY + 104
  );

  context.fillStyle = palette.muted;
  context.font = "600 9px system-ui";
  context.fillText(
    `FLOW CHALLENGE: queues capped at ${advancedLevel.stationCapacity}`,
    panelX + 14,
    panelY + 112
  );

  if (environmentalSwitches.rushHour) {
    context.fillStyle = palette.amber;
    context.font = "700 9px system-ui";
    context.fillText("HIGH DEMAND ACTIVE", panelX + 186, panelY + 104);
  }
}

function drawMainMenu() {
  if (levelState.status !== "menu") return;

  context.fillStyle = "rgba(5, 9, 21, 0.94)";
  context.fillRect(0, 0, game.width, game.height);

  context.fillStyle = palette.cyan;
  context.fillRect(498, 136, 284, 4);
  context.textAlign = "center";
  context.fillStyle = palette.text;
  context.font = "700 34px system-ui";
  context.fillText("METRO MANAGER", 640, 188);
  context.fillStyle = palette.muted;
  context.font = "600 12px system-ui";
  context.fillText("BUILD. CONNECT. TRANSPORT.", 640, 214);

  const menuItems = [
    { label: "START LEVEL 1", detail: "Starter Line", y: 268, level: 1, color: palette.cyan },
    { label: "START LEVEL 2", detail: "Expanded Network", y: 346, level: 2, color: palette.amber },
  ];

  menuItems.forEach((item) => {
    context.fillStyle = "rgba(13, 26, 45, 0.96)";
    context.strokeStyle = item.color;
    context.lineWidth = 2;
    roundedRect(430, item.y, 420, 58, 10);
    context.fill();
    context.stroke();
    context.fillStyle = item.color;
    context.font = "700 15px system-ui";
    context.fillText(item.label, 640, item.y + 24);
    context.fillStyle = palette.muted;
    context.font = "600 10px system-ui";
    context.fillText(item.detail, 640, item.y + 43);
  });

  context.fillStyle = palette.muted;
  context.font = "600 11px system-ui";
  context.fillText("Select a stage to begin", 640, 438);
  context.textAlign = "left";
}

function peakCongestionColor() {
  const peak = passengerSystem.congestionPeak;
  if (peak >= congestionLevels[3].threshold) return "#ff5268";
  if (peak >= congestionLevels[2].threshold) return "#ff8f70";
  if (peak >= congestionLevels[1].threshold) return palette.amber;
  return palette.cyan;
}

function drawTrackStatus() {
  context.fillStyle = "rgba(5, 9, 21, 0.82)";
  roundedRect(34, 70, 470, 30, 8);
  context.fill();

  context.fillStyle = palette.cyan;
  context.fillRect(46, 80, 5, 10);
  context.fillStyle = palette.text;
  context.font = "600 11px system-ui";
  context.fillText(
    stationInteraction.message,
    62,
    89
  );
}

function drawHeader() {
  context.fillStyle = "rgba(5, 9, 21, 0.88)";
  context.fillRect(0, 0, game.width, 62);

  context.fillStyle = palette.cyan;
  context.fillRect(34, 19, 5, 24);

  context.fillStyle = palette.text;
  context.font = "700 19px system-ui";
  context.fillText("METRO MANAGER", 54, 37);

  context.fillStyle = palette.muted;
  context.font = "600 11px system-ui";
  context.fillText(
    levelState.status === "menu"
      ? "PHASE 19  /  VISUAL & AUDIO"
      : levelNumber === 2
        ? "PHASE 19  /  VISUAL & AUDIO"
        : "PHASE 13  /  LEVEL 1 CONDITIONS",
    214,
    36
  );

  context.fillStyle = palette.muted;
  context.font = "600 11px system-ui";
  context.fillText("GRID 30m", 1092, 36);
  if (levelNumber === 2) {
    context.fillStyle = palette.amber;
    context.font = "700 11px system-ui";
    context.fillText("LEVEL 2", 1014, 36);
  }
  context.fillStyle = palette.cyan;
  context.beginPath();
  context.arc(1172, 32, 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = palette.text;
  context.fillText("LIVE", 1184, 36);
}

function drawFooter() {
  context.fillStyle = "rgba(5, 9, 21, 0.92)";
  context.fillRect(0, 678, game.width, 42);

  context.fillStyle = palette.muted;
  context.font = "600 10px system-ui";
  context.fillText("CITY GRID", 34, 703);

  context.fillStyle = palette.cyan;
  context.fillRect(102, 698, 18, 3);
  context.fillStyle = palette.muted;
  context.fillText("CONSTRUCTION ZONE", 132, 703);

  context.fillStyle = "#ff294e";
  context.fillRect(250, 698, 18, 3);
  context.fillStyle = palette.muted;
  context.fillText("INVALID COLLISION", 278, 703);

  context.fillStyle = palette.amber;
  context.fillRect(270, 698, 18, 3);
  context.fillStyle = palette.muted;
  context.fillText("PRIORITY ZONE", 300, 703);

  context.fillStyle = palette.cyan;
  context.beginPath();
  context.arc(434, 701, 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = palette.muted;
  context.fillText("ACTIVE STATION", 445, 703);

  context.fillStyle = palette.amber;
  context.beginPath();
  context.arc(550, 701, 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = palette.muted;
  context.fillText("INACTIVE / PLACE", 561, 703);

  context.fillStyle = palette.cyan;
  context.fillRect(674, 698, 18, 3);
  context.fillStyle = palette.muted;
  context.fillText("METRO TRACK", 704, 703);

  context.fillStyle = palette.amber;
  context.beginPath();
  context.arc(800, 701, 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = palette.muted;
  context.fillText("PASSENGER", 811, 703);

  context.fillStyle = palette.amber;
  context.fillRect(892, 698, 18, 3);
  context.fillStyle = palette.muted;
  context.fillText("STATION STOP", 920, 703);

  context.fillStyle = "#ff5268";
  context.beginPath();
  context.arc(1014, 701, 5, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = palette.muted;
  context.fillText("CONGESTION", 1026, 703);

  context.fillStyle = palette.amber;
  context.fillRect(1124, 698, 18, 3);
  context.fillStyle = palette.muted;
  context.fillText("BUDGET", 1152, 703);

  context.fillStyle = palette.cyan;
  context.beginPath();
  context.arc(1204, 701, 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = palette.muted;
  context.fillText("SCORE", 1215, 703);

  context.textAlign = "right";
  context.fillStyle = palette.muted;
  context.fillText("Advanced congestion / Passenger flow / Train capacity", 1246, 703);
  context.textAlign = "left";
}

function update(deltaTime) {
  game.time += deltaTime;
  if (levelState.status === "menu") {
    updateVisualEffects(deltaTime);
    return;
  }
  updateVisualEffects(deltaTime);
  updatePassengerSystem(deltaTime);
  updateTutorial();
  completeLevelIfNeeded();
  if (
    stationInteraction.invalidPlacementId &&
    game.time >= stationInteraction.invalidUntil
  ) {
    stationInteraction.invalidPlacementId = null;
  }
}

function render() {
  context.clearRect(0, 0, game.width, game.height);
  drawBackground();
  drawConstructionGrid();
  drawRoadNetwork();
  cityBlocks.forEach(drawBuilding);
  drawMetroZones(game.time);
  drawTracks(game.time);
  drawStations(game.time);
  drawPassengerQueues();
  drawTrains(game.time);
  drawVisualEffects();
  drawPassengerStatus();
  drawTrackStatus();
  drawResourceStatus();
  drawPerformanceStatus();
  drawHudOverview();
  drawStarterObjectives();
  drawTutorial();
  drawEnvironmentalSwitches();
  drawLevelEnd();
  drawMainMenu();
  drawHeader();
  drawFooter();
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (game.width / rect.width),
    y: (event.clientY - rect.top) * (game.height / rect.height),
  };
}

function stationAt(point) {
  return stations.find((station) => (
    Math.hypot(point.x - station.x, point.y - station.y) <= 38
  ));
}

function isConstructionPlacementValid(station) {
  const point = { x: station.x, y: station.y };
  if (trainAt(point)) return false;
  if (stationCollides(point, 38)) return false;
  return pointInMetroZone(point);
}

canvas.addEventListener("pointermove", (event) => {
  const point = canvasPoint(event);
  const station = stationAt(point);
  stationInteraction.hoverId = station ? station.id : null;
  const menuTarget =
    levelState.status === "menu" &&
    point.x >= 430 &&
    point.x <= 850 &&
    ((point.y >= 268 && point.y <= 326) || (point.y >= 346 && point.y <= 404));
  canvas.style.cursor = menuTarget || station || trainAt(point) ? "pointer" : "default";
});

canvas.addEventListener("pointerleave", () => {
  stationInteraction.hoverId = null;
  canvas.style.cursor = "default";
});

canvas.addEventListener("pointerdown", (event) => {
  const point = canvasPoint(event);
  playUiSound(520, 0.045, 0.012);
  if (levelState.status === "menu") {
    if (point.x >= 430 && point.x <= 850 && point.y >= 268 && point.y <= 326) {
      levelState.status = "playing";
      startLevel(1);
    } else if (point.x >= 430 && point.x <= 850 && point.y >= 346 && point.y <= 404) {
      levelState.status = "playing";
      startLevel(2);
    }
    return;
  }
  if (levelState.status !== "playing") {
    if (levelState.status === "won" && levelNumber === 1) {
      startLevel(2);
    } else {
      restartCurrentLevel();
    }
    return;
  }

  if (levelNumber === 2 && point.x >= 944 && point.x <= 1246 && point.y >= 232 && point.y <= 344) {
    const switchIndex = Math.floor((point.y - 232 - 43 + 11) / 22);
    const keys = ["rain", "rushHour", "maintenance"];
    if (keys[switchIndex] !== undefined) {
      const key = keys[switchIndex];
      const rule = environmentalRules[key];
      if (!environmentalSwitches[key]) {
        if (!spendResources(rule.activationCost, `${rule.label} enabled (-${rule.activationCost} resources).`)) {
          stationInteraction.message = `Resource cap reached; ${rule.label} cannot be enabled.`;
          stationInteraction.messageUntil = game.time + 3;
          return;
        }
      }
      environmentalSwitches[key] = !environmentalSwitches[key];
      stationInteraction.message = `${rule.label} switch ${
        environmentalSwitches[key] ? "enabled" : "disabled"
      }.`;
      stationInteraction.messageUntil = game.time + 2;
      return;
    }
  }
  if (
    !tutorial.dismissed &&
    point.x >= 944 &&
    point.x <= 1246 &&
    point.y >= 232 &&
    point.y <= 344
  ) {
    tutorial.dismissed = true;
    return;
  }

  const station = stationAt(point);
  if (!station) {
    if (trainAt(point)) {
      stationInteraction.message = "Train selected. Wait for a station stop to interact.";
      stationInteraction.messageUntil = game.time + 2;
    }
    stationInteraction.selectedId = null;
    if (!trainAt(point)) {
      stationInteraction.message = "Selection cleared.";
      stationInteraction.messageUntil = game.time + 2;
    }
    return;
  }

  if (!station.active) {
    if (!isConstructionPlacementValid(station)) {
      stationInteraction.invalidPlacementId = station.id;
      stationInteraction.invalidUntil = game.time + 2;
      stationInteraction.message = "Invalid placement: avoid trains, occupied cells, and construction boundaries.";
      stationInteraction.messageUntil = game.time + 3;
      return;
    }
    if (remainingResources() < constructionResources.stationCost) {
      stationInteraction.message = "Insufficient resources to place a station.";
      stationInteraction.messageUntil = game.time + 3;
      return;
    }
    if (!spendResources(constructionResources.stationCost)) return;
    station.active = true;
    stationInteraction.selectedId = null;
    stationInteraction.message = `${station.name} placed (-${constructionResources.stationCost} resources).`;
    stationInteraction.messageUntil = game.time + 3;
    return;
  }

  if (!stationInteraction.selectedId) {
    stationInteraction.selectedId = station.id;
    stationInteraction.message = `${station.name} selected. Choose an adjacent active station.`;
    stationInteraction.messageUntil = game.time + 4;
    return;
  }

  if (stationInteraction.selectedId === station.id) {
    stationInteraction.message = "Choose a different station to create a connection.";
    stationInteraction.messageUntil = game.time + 3;
    return;
  }

  const fromId = stationInteraction.selectedId;
  const toId = station.id;
  if (hasTrack(fromId, toId)) {
    stationInteraction.message = "Track already exists between these stations.";
  } else if (!isValidTrack(fromId, toId)) {
    stationInteraction.message = "Invalid connection. Use two adjacent active stations.";
  } else if (trackSegmentIntersectsStation(fromId, toId)) {
    stationInteraction.message = "Invalid track placement: route crosses a station.";
  } else if (remainingResources() < constructionResources.trackCost) {
    stationInteraction.message = "Insufficient resources to build this track.";
  } else {
    if (!spendResources(constructionResources.trackCost)) return;
    tracks.push({ from: fromId, to: toId });
    performance.efficiencyPoints += 15;
    stationInteraction.message = `Track built (-${constructionResources.trackCost} resources): ${stationById(fromId).name} - ${station.name}.`;
  }
  stationInteraction.messageUntil = game.time + 3;
  stationInteraction.selectedId = null;
});

function gameLoop(timestamp) {
  const deltaTime = game.lastTime
    ? Math.min((timestamp - game.lastTime) / 1000, 0.1)
    : 0;

  game.lastTime = timestamp;
  update(deltaTime);
  render();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
requestAnimationFrame(gameLoop);
