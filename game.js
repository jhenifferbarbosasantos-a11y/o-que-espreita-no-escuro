
const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");

const menu = document.getElementById("menu");
const game = document.getElementById("game");
const startButton = document.getElementById("startButton");
const message = document.getElementById("message");
const interaction = document.getElementById("interaction");
const pauseMessage = document.getElementById("pauseMessage");

const batteryBar = document.getElementById("batteryBar");
const sanityBar = document.getElementById("sanityBar");

const WIDTH = 640;
const HEIGHT = 400;
const FOV = Math.PI / 3;
const MAX_DEPTH = 16;

canvas.width = WIDTH;
canvas.height = HEIGHT;

// # = parede, . = chão, D = porta, N = bilhete
const map = [
  "################",
  "#..............#",
  "#..##..........#",
  "#..#...........#",
  "#..#....##.....#",
  "#.......#......#",
  "#.......#..N...#",
  "#..D....#......#",
  "#..............#",
  "#......##......#",
  "#..............#",
  "#...N..........#",
  "#..............#",
  "#..........D...#",
  "#..............#",
  "################"
];

const player = {
  x: 2.5,
  y: 2.5,
  angle: 0,
  speed: 0.045
};

let battery = 100;
let sanity = 100;
let flashlight = true;
let paused = false;
let running = false;
let lastTime = 0;
let messageTimer = 0;
let monsterTimer = 0;
let monsterVisible = false;
let monsterX = 10.5;
let monsterY = 10.5;
let collectedNotes = new Set();

const keys = {};

function showMessage(text, duration = 2500) {
  message.textContent = text;
  messageTimer = duration;
}

function resize() {
  canvas.style.width = window.innerWidth + "px";
  canvas.style.height = window.innerHeight + "px";
}

window.addEventListener("resize", resize);
resize();

function wallAt(x, y) {
  const mx = Math.floor(x);
  const my = Math.floor(y);

  if (my < 0 || my >= map.length || mx < 0 || mx >= map[0].length) {
    return true;
  }

  return map[my][mx] === "#" || map[my][mx] === "D";
}

function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function castRay(angle) {
  let depth = 0;
  const step = 0.025;

  while (depth < MAX_DEPTH) {
    const x = player.x + Math.cos(angle) * depth;
    const y = player.y + Math.sin(angle) * depth;

    if (wallAt(x, y)) break;
    depth += step;
  }

  return Math.min(depth, MAX_DEPTH);
}

function drawWorld() {
  const ceiling = ctx.createLinearGradient(0, 0, 0, HEIGHT / 2);
  ceiling.addColorStop(0, "#020202");
  ceiling.addColorStop(1, "#242424");

  ctx.fillStyle = ceiling;
  ctx.fillRect(0, 0, WIDTH, HEIGHT / 2);

  const floor = ctx.createLinearGradient(0, HEIGHT / 2, 0, HEIGHT);
  floor.addColorStop(0, "#242424");
  floor.addColorStop(1, "#030303");

  ctx.fillStyle = floor;
  ctx.fillRect(0, HEIGHT / 2, WIDTH, HEIGHT / 2);

  for (let x = 0; x < WIDTH; x++) {
    const rayAngle =
      player.angle - FOV / 2 + (x / WIDTH) * FOV;

    const rawDepth = castRay(rayAngle);
    const correctedDepth =
      rawDepth * Math.cos(rayAngle - player.angle);

    const wallHeight = Math.min(
      HEIGHT,
      HEIGHT / (correctedDepth + 0.0001)
    );

    const shade = Math.max(
      8,
      180 - correctedDepth * 19
    );

    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;

    ctx.fillRect(
      x,
      HEIGHT / 2 - wallHeight / 2,
      1,
      wallHeight
    );
  }
}

function drawFlashlight() {
  const gradient = ctx.createRadialGradient(
    WIDTH / 2,
    HEIGHT / 2,
    15,
    WIDTH / 2,
    HEIGHT / 2,
    flashlight ? 190 : 40
  );

  gradient.addColorStop(0, "rgba(255,255,220,0.16)");
  gradient.addColorStop(0.4, "rgba(255,255,220,0.05)");
  gradient.addColorStop(1, "rgba(0,0,0,0.92)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawMonster() {
  if (!monsterVisible) return;

  const dx = monsterX - player.x;
  const dy = monsterY - player.y;
  const targetAngle = Math.atan2(dy, dx);

  let difference = targetAngle - player.angle;

  while (difference > Math.PI) difference -= Math.PI * 2;
  while (difference < -Math.PI) difference += Math.PI * 2;

  if (Math.abs(difference) > FOV / 2) return;

  const depth = Math.hypot(dx, dy);
  const screenX =
    (0.5 + difference / FOV) * WIDTH;

  const size = Math.min(HEIGHT, HEIGHT / depth * 0.75);

  const visibleHeight = size * 1.5;
  const x = screenX - size * 0.25;
  const y = HEIGHT / 2 - visibleHeight / 2;

  ctx.fillStyle = "rgba(0,0,0,0.96)";
  ctx.beginPath();
  ctx.ellipse(
    screenX,
    y + size * 0.35,
    size * 0.24,
    size * 0.3,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.fillRect(
    x + size * 0.08,
    y + size * 0.55,
    size * 0.34,
    size * 0.8
  );

  ctx.strokeStyle = "#090909";
  ctx.lineWidth = Math.max(2, size * 0.08);

  ctx.beginPath();
  ctx.moveTo(screenX - size * 0.1, y + size);
  ctx.lineTo(screenX - size * 0.5, y + size * 1.45);
  ctx.moveTo(screenX + size * 0.1, y + size);
  ctx.lineTo(screenX + size * 0.5, y + size * 1.4);
  ctx.stroke();
}

function drawNoise() {
  const count = sanity < 50 ? 80 : 25;

  for (let i = 0; i < count; i++) {
    const x = Math.random() * WIDTH;
    const y = Math.random() * HEIGHT;

    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`;
    ctx.fillRect(x, y, 1, 1);
  }
}

function render() {
  drawWorld();
  drawMonster();
  drawFlashlight();
  drawNoise();
}

function movePlayer() {
  let move = 0;
  let strafe = 0;

  if (keys["w"] || keys["ArrowUp"]) move += 1;
  if (keys["s"] || keys["ArrowDown"]) move -= 1;
  if (keys["a"]) strafe -= 1;
  if (keys["d"]) strafe += 1;

  const runningFast = keys["Shift"];
  const speed = player.speed * (runningFast ? 1.7 : 1);

  const dx =
    (Math.cos(player.angle) * move -
    Math.sin(player.angle) * strafe) * speed;

  const dy =
    (Math.sin(player.angle) * move +
    Math.cos(player.angle) * strafe) * speed;

  if (!wallAt(player.x + dx, player.y)) {
    player.x += dx;
  }

  if (!wallAt(player.x, player.y + dy)) {
    player.y += dy;
  }

  if (move !== 0 || strafe !== 0) {
    if (runningFast) {
      sanity = Math.max(0, sanity - 0.006);
    }
  }
}

function interact() {
  const targetX = player.x + Math.cos(player.angle) * 1.2;
  const targetY = player.y + Math.sin(player.angle) * 1.2;

  const mx = Math.floor(targetX);
  const my = Math.floor(targetY);

  if (map[my]?.[mx] === "D") {
    map[my] =
      map[my].substring(0, mx) +
      "." +
      map[my].substring(mx + 1);

    showMessage("A porta se abriu lentamente...");
    return;
  }

  let foundNote = false;

  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y].length; x++) {
      if (
        map[y][x] === "N" &&
        distance(targetX, targetY, x + 0.5, y + 0.5) < 0.8 &&
        !collectedNotes.has(`${x},${y}`)
      ) {
        collectedNotes.add(`${x},${y}`);
        foundNote = true;

        const notes = [
          "Bilhete: Não responda quando ouvir seu nome.",
          "Bilhete: Ele não aparece quando você olha diretamente.",
          "Bilhete: A casa conhece seus passos."
        ];

        showMessage(notes[collectedNotes.size - 1] || "A letra parece familiar...");
      }
    }
  }

  if (!foundNote) {
    showMessage("Não há nada para fazer aqui.");
  }
}

function updateMonster(delta) {
  monsterTimer += delta;

  if (monsterTimer > 9000) {
    monsterTimer = 0;
    monsterVisible = Math.random() > 0.35;

    if (monsterVisible) {
      const angle = Math.random() * Math.PI * 2;
      monsterX = player.x + Math.cos(angle) * 5;
      monsterY = player.y + Math.sin(angle) * 5;

      showMessage("Você sente que alguém está observando.");
      sanity = Math.max(0, sanity - 5);
    }
  }

  if (monsterVisible) {
    // A criatura desaparece depois de um breve período.
    if (Math.random() < 0.015) {
      monsterVisible = false;
    }
  }
}

function updateHUD() {
  batteryBar.style.width = battery + "%";
  sanityBar.style.width = sanity + "%";
}

function update(delta) {
  if (paused) return;

  movePlayer();

  if (flashlight && battery > 0) {
    battery -= delta * 0.0008;
  }

  if (battery <= 0) {
    battery = 0;
    flashlight = false;
  }

  if (!flashlight) {
    sanity = Math.max(0, sanity - delta * 0.001);
  } else {
    sanity = Math.min(100, sanity + delta * 0.00015);
  }

  updateMonster(delta);
  updateHUD();

  if (messageTimer > 0) {
    messageTimer -= delta;
    if (messageTimer <= 0) message.textContent = "";
  }

  if (sanity <= 0) {
    showMessage("A escuridão tomou conta da sua percepção...");
    sanity = 20;
  }
}

function loop(time) {
  if (!running) return;

  const delta = Math.min(time - lastTime, 50);
  lastTime = time;

  update(delta);
  render();

  requestAnimationFrame(loop);
}

startButton.addEventListener("click", () => {
  menu.style.display = "none";
  game.style.display = "block";
  running = true;
  lastTime = performance.now();

  showMessage("A casa parece exatamente como você se lembra.");
  canvas.requestPointerLock?.();

  requestAnimationFrame(loop);
});

document.addEventListener("keydown", (event) => {
  keys[event.key] = true;

  if (event.key.toLowerCase() === "f" && running) {
    flashlight = !flashlight && battery > 0;
  }

  if (event.key.toLowerCase() === "e" && running) {
    interact();
  }

  if (event.key === "Escape" && running) {
    paused = !paused;
    pauseMessage.style.display = paused ? "flex" : "none";
  }
});

document.addEventListener("keyup", (event) => {
  keys[event.key] = false;
});

document.addEventListener("mousemove", (event) => {
  if (
    document.pointerLockElement === canvas &&
    !paused
  ) {
    player.angle += event.movementX * 0.0025;
  }
});

canvas.addEventListener("click", () => {
  if (running && !paused) {
    canvas.requestPointerLock?.();
  }
});
