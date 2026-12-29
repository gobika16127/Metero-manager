"use strict";

const canvas = document.getElementById("gameCanvas");
const context = canvas.getContext("2d");

const game = {
  width: 1280,
  height: 720,
  lastTime: 0,
};

function resizeCanvas() {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();

  canvas.width = Math.round(rect.width * pixelRatio);
  canvas.height = Math.round(rect.height * pixelRatio);

  context.setTransform(
    canvas.width / game.width,
    0,
    0,
    canvas.height / game.height,
    0,
    0
  );
}

function update(deltaTime) {
  // Game state updates are added in later phases.
  void deltaTime;
}

function render() {
  context.clearRect(0, 0, game.width, game.height);
  context.fillStyle = "#050816";
  context.fillRect(0, 0, game.width, game.height);
}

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
