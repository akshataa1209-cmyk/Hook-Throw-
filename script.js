(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;

  // Core physics & gameplay constants
  const FIXED_DT = 1 / 60;
  const GRAVITY = 1500;
  const JUMP_SPEED = 610;
  const GRAPPLE_REACH = 360;
  const PLAYER_WIDTH = 26;
  const PLAYER_HEIGHT = 34;
  const GROUND_ACCEL = 2400;
  const AIR_ACCEL = 1300;
  const MAX_RUN_SPEED = 320;
  const MAX_FALL_SPEED = 1000;
  const GROUND_FRICTION = 1800;
  const AIR_DRAG = 0.992;
  const COYOTE_TIME = 0.1;
  const JUMP_BUFFER_TIME = 0.13;
  const INVULN_TIME = 1.2;

  const STATES = {
    MENU: "MENU",
    PLAY: "PLAY",
    RESULT: "RESULT"
  };

  const LEVELS = [
    {
      id: 1,
      title: "Wake Up, Pip",
      par: 15,
      tip: "Hold Mouse / K / Shift near the ring, swing & release",
      spawn: { x: 110, y: 500 },
      platforms: [
        { x: 40, y: 560, w: 340, h: 32 },
        { x: 250, y: 440, w: 120, h: 22 },
        { x: 860, y: 560, w: 380, h: 32 }
      ],
      rings: [
        { x: 620, y: 260, r: 16 }
      ],
      sparks: [
        { x: 210, y: 520 },
        { x: 310, y: 400 },
        { x: 540, y: 360 },
        { x: 700, y: 360 },
        { x: 960, y: 520 }
      ],
      checkpoints: [
        { x: 900, y: 500 }
      ],
      exit: { x: 1160, y: 492, w: 46, h: 68 }
    }
  ];

  const ui = {
    btnStart: document.getElementById("btnStart"),
    btnRestart: document.getElementById("btnRestart"),
    btnPause: document.getElementById("btnPause"),
    btnChapters: document.getElementById("btnChapters"),
    btnSound: document.getElementById("btnSound"),
    btnTheme: document.getElementById("btnTheme"),
    touchLeft: document.getElementById("touchLeft"),
    touchRight: document.getElementById("touchRight"),
    touchJump: document.getElementById("touchJump"),
    touchGrab: document.getElementById("touchGrab")
  };

  const state = {
    mode: STATES.MENU,
    paused: false,
    showChapters: false,
    soundEnabled: true,
    theme: localStorage.getItem("hookThrownTheme") || "dark",
    currentLevelIndex: 0,
    time: 0,
    falls: 0,
    respawn: { x: 110, y: 500 },
    sparks: [],
    checkpoints: [],
    input: {
      left: false,
      right: false,
      jump: false,
      grab: false,
      mouseX: WIDTH / 2,
      mouseY: HEIGHT / 2,
      hasMouseAim: false
    },
    player: {
      x: 110,
      y: 500,
      vx: 0,
      vy: 0,
      w: PLAYER_WIDTH,
      h: PLAYER_HEIGHT,
      onGround: false,
      facing: 1,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      invulnTimer: 0,
      scaleX: 1,
      scaleY: 1,
      grappleRing: null,
      ropeLength: 0
    }
  };

  function currentLevel() {
    return LEVELS[state.currentLevelIndex];
  }

  function resetPlayerToCheckpoint(grantInvuln = false) {
    const p = state.player;
    p.x = state.respawn.x;
    p.y = state.respawn.y;
    p.vx = 0;
    p.vy = 0;
    p.onGround = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.invulnTimer = grantInvuln ? INVULN_TIME : 0;
    p.scaleX = 1;
    p.scaleY = 1;
    p.grappleRing = null;
    p.ropeLength = 0;
  }

  function loadLevel(index) {
    state.currentLevelIndex = index;
    const lvl = currentLevel();
    state.mode = STATES.PLAY;
    state.paused = false;
    state.showChapters = false;
    state.time = 0;
    state.falls = 0;
    state.respawn = { x: lvl.spawn.x, y: lvl.spawn.y };
    state.sparks = lvl.sparks.map((s) => ({ x: s.x, y: s.y, collected: false }));
    state.checkpoints = lvl.checkpoints.map((c) => ({ x: c.x, y: c.y, active: false }));
    resetPlayerToCheckpoint();
  }

  function startPlay() {
    loadLevel(state.currentLevelIndex);
  }

  function finishLevel() {
    state.mode = STATES.RESULT;
    state.player.grappleRing = null;
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("hookThrownTheme", theme);
    ui.btnTheme.textContent = `Theme: ${theme === "dark" ? "Dark" : "Light"}`;
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    ui.btnSound.setAttribute("aria-pressed", String(state.soundEnabled));
    ui.btnSound.innerHTML = `Sound: ${state.soundEnabled ? "On" : "Off"} <kbd>M</kbd>`;
  }

  function togglePause() {
    if (state.mode === STATES.PLAY) {
      state.paused = !state.paused;
    }
  }

  function toggleChapters() {
    state.showChapters = !state.showChapters;
  }

  function findBestTargetRing(p) {
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const headY = p.y;

    let aimX = p.facing;
    let aimY = 0;
    if (state.input.hasMouseAim) {
      const mdx = state.input.mouseX - cx;
      const mdy = state.input.mouseY - cy;
      const mLen = Math.hypot(mdx, mdy);
      if (mLen > 1) {
        aimX = mdx / mLen;
        aimY = mdy / mLen;
      }
    }

    let best = null;
    let bestScore = Infinity;
    for (const ring of currentLevel().rings) {
      const dx = ring.x - cx;
      const dy = ring.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 30 || dist > GRAPPLE_REACH) continue;
      if (ring.y > headY + 40) continue;

      const aimAlignment = (dx / dist) * aimX + (dy / dist) * aimY;
      const score = dist - 260 * aimAlignment;
      if (score < bestScore) {
        bestScore = score;
        best = ring;
      }
    }
    return best;
  }

  function stepPhysics(dt) {
    if (state.mode !== STATES.PLAY || state.paused) return;

    const lvl = currentLevel();
    state.time += dt;
    const p = state.player;
    if (p.invulnTimer > 0) {
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    }
    const moveDir = (state.input.right ? 1 : 0) - (state.input.left ? 1 : 0);
    if (moveDir !== 0) p.facing = moveDir;

    // Grapple attach / release
    const centerX = p.x + p.w / 2;
    const centerY = p.y + p.h / 2;
    if (state.input.grab) {
      if (!p.grappleRing) {
        const ring = findBestTargetRing(p);
        if (ring) {
          p.grappleRing = ring;
          p.ropeLength = Math.max(70, Math.min(GRAPPLE_REACH, Math.hypot(ring.x - centerX, ring.y - centerY)));
        }
      }
    } else {
      p.grappleRing = null;
    }

    // Horizontal movement
    if (moveDir !== 0) {
      const accel = p.onGround ? GROUND_ACCEL : AIR_ACCEL;
      p.vx += moveDir * accel * dt;
      if (!p.grappleRing) {
        p.vx = Math.max(-MAX_RUN_SPEED, Math.min(MAX_RUN_SPEED, p.vx));
      }
    } else if (p.onGround) {
      const drop = GROUND_FRICTION * dt;
      if (Math.abs(p.vx) <= drop) p.vx = 0;
      else p.vx -= Math.sign(p.vx) * drop;
    }

    // Coyote time & jump buffer
    if (p.onGround) {
      p.coyoteTimer = COYOTE_TIME;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (p.jumpBufferTimer > 0) {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = -JUMP_SPEED;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.scaleX = 0.78;
      p.scaleY = 1.28;
    }

    // Gravity & fall speed cap
    p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * dt);
    if (!p.onGround) {
      p.vx *= AIR_DRAG;
    }

    // Integrate position
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Screen boundaries
    if (p.x < 0) {
      p.x = 0;
      if (p.vx < 0) p.vx = 0;
    } else if (p.x + p.w > WIDTH) {
      p.x = WIDTH - p.w;
      if (p.vx > 0) p.vx = 0;
    }

    // Grapple pendulum constraint
    if (p.grappleRing) {
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      const dx = cx - p.grappleRing.x;
      const dy = cy - p.grappleRing.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > p.ropeLength) {
        const nx = dx / dist;
        const ny = dy / dist;
        p.x = p.grappleRing.x + nx * p.ropeLength - p.w / 2;
        p.y = p.grappleRing.y + ny * p.ropeLength - p.h / 2;

        const radialVel = p.vx * nx + p.vy * ny;
        if (radialVel > 0) {
          p.vx -= radialVel * nx;
          p.vy -= radialVel * ny;
        }
      }
    }

    // Platform collisions
    const wasOnGround = p.onGround;
    p.onGround = false;
    for (const plat of lvl.platforms) {
      const overlapX = p.x < plat.x + plat.w && p.x + p.w > plat.x;
      const overlapY = p.y < plat.y + plat.h && p.y + p.h > plat.y;
      if (overlapX && overlapY) {
        const prevBottom = p.y + p.h - p.vy * dt;
        if (p.vy >= 0 && prevBottom <= plat.y + 10) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
          if (!wasOnGround) {
            p.scaleX = 1.28;
            p.scaleY = 0.76;
          }
        }
      }
    }

    // Smoothly recover squash-and-stretch
    p.scaleX += (1 - p.scaleX) * Math.min(1, 14 * dt);
    p.scaleY += (1 - p.scaleY) * Math.min(1, 14 * dt);

    // Collect sparks
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;
    for (const spark of state.sparks) {
      if (!spark.collected && Math.hypot(spark.x - px, spark.y - py) < 26) {
        spark.collected = true;
      }
    }

    // Checkpoint flags
    for (const cp of state.checkpoints) {
      if (!cp.active && Math.abs(px - cp.x) < 28 && Math.abs(py - (cp.y + 30)) < 44) {
        cp.active = true;
        state.respawn = { x: cp.x - p.w / 2, y: cp.y };
      }
    }

    // Fall respawn (keeps collected sparks, grants 1.2s invulnerability)
    if (p.y > HEIGHT + 80) {
      state.falls += 1;
      resetPlayerToCheckpoint(true);
    }

    // Exit check
    const ex = lvl.exit;
    if (
      p.x < ex.x + ex.w &&
      p.x + p.w > ex.x &&
      p.y < ex.y + ex.h &&
      p.y + p.h > ex.y
    ) {
      finishLevel();
    }
  }

  function renderBackground(isLight) {
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    if (isLight) {
      sky.addColorStop(0, "#dbe5ff");
      sky.addColorStop(1, "#b9c8f5");
    } else {
      sky.addColorStop(0, "#0b0e23");
      sky.addColorStop(1, "#161d47");
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.fillStyle = isLight ? "rgba(20, 26, 56, 0.2)" : "rgba(238, 243, 255, 0.35)";
    for (let i = 0; i < 48; i += 1) {
      const x = (i * 197) % WIDTH;
      const y = (i * 113) % (HEIGHT * 0.78);
      const r = (i % 3) + 1;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPip(p) {
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0) {
      return;
    }
    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h);
    ctx.scale(p.scaleX, p.scaleY);

    const halfW = p.w / 2;
    const isMoving = p.onGround && Math.abs(p.vx) > 15;
    const walkPhase = isMoving ? Math.sin(state.time * 16) : 0;
    const legLiftL = p.onGround ? Math.max(0, walkPhase) * 3 : 3;
    const legLiftR = p.onGround ? Math.max(0, -walkPhase) * 3 : 1;

    // Animated legs
    ctx.fillStyle = "#cfd9f2";
    ctx.fillRect(-8, -6 - legLiftL, 5, 6);
    ctx.fillRect(3, -6 - legLiftR, 5, 6);

    // Golden antenna
    ctx.strokeStyle = "#ffd147";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -p.h + 2);
    ctx.lineTo(p.facing * -2, -p.h - 7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.facing * -2, -p.h - 8, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd147";
    ctx.fill();

    // White robot body (preserving 26x34 hitbox)
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(-halfW, -p.h + 2, p.w, p.h - 7, 6);
    ctx.fill();

    // Dark visor
    const visorX = p.facing > 0 ? -halfW + 6 : -halfW + 3;
    ctx.fillStyle = "#11172b";
    ctx.beginPath();
    ctx.roundRect(visorX, -p.h + 6, p.w - 9, 10, 3);
    ctx.fill();

    // Blinking mint eyes
    const blinkCycle = state.time % 3.2;
    const isBlinking = blinkCycle > 3.06;
    ctx.fillStyle = "#5ef2c0";
    if (isBlinking) {
      ctx.fillRect(visorX + 3, -p.h + 11, 4, 1.5);
      ctx.fillRect(visorX + 10, -p.h + 11, 4, 1.5);
    } else {
      ctx.fillRect(visorX + 3, -p.h + 9, 4, 4);
      ctx.fillRect(visorX + 10, -p.h + 9, 4, 4);
    }

    // Chest light
    ctx.beginPath();
    ctx.arc(p.facing * 2, -p.h + 21, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = "#5ef2c0";
    ctx.fill();

    ctx.restore();
  }

  function renderGameplay(isLight) {
    const lvl = currentLevel();

    // Platforms
    for (const plat of lvl.platforms) {
      ctx.fillStyle = isLight ? "#364374" : "#222b5c";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.fillStyle = "#5ef2c0";
      ctx.fillRect(plat.x, plat.y, plat.w, 4);
    }

    // Grapple rings with glow + aim assistance
    const p = state.player;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const targetRing = p.grappleRing || findBestTargetRing(p);

    for (const ring of lvl.rings) {
      const isTarget = ring === targetRing;
      ctx.save();
      ctx.shadowColor = "#5ef2c0";
      ctx.shadowBlur = isTarget ? 18 : 8;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.lineWidth = isTarget ? 4.5 : 3.5;
      ctx.strokeStyle = isTarget ? "#5ef2c0" : "rgba(94, 242, 192, 0.5)";
      ctx.stroke();
      ctx.restore();
    }

    // Dashed targeting line & rotating marker on best target ring
    if (targetRing && !p.grappleRing) {
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(targetRing.x, targetRing.y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(94, 242, 192, 0.65)";
      ctx.stroke();
      ctx.restore();

      // Rotating marker
      ctx.save();
      ctx.translate(targetRing.x, targetRing.y);
      ctx.rotate(state.time * 2.6);
      ctx.strokeStyle = "#ffd147";
      ctx.lineWidth = 2.5;
      const mr = targetRing.r + 7;
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(0, 0, mr, a - 0.25, a + 0.25);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Grapple line
    if (p.grappleRing) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p.grappleRing.x, p.grappleRing.y);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#5ef2c0";
      ctx.stroke();
    }

    // Gold sparks
    for (const spark of state.sparks) {
      if (spark.collected) continue;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#ffd147";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#fff3b0";
      ctx.stroke();
    }

    // Checkpoint flags
    for (const cp of state.checkpoints) {
      ctx.fillStyle = "#a6b4dc";
      ctx.fillRect(cp.x - 2, cp.y, 4, 60);
      ctx.fillStyle = cp.active ? "#5ef2c0" : "#ff6b6b";
      ctx.beginPath();
      ctx.moveTo(cp.x + 2, cp.y + 4);
      ctx.lineTo(cp.x + 28, cp.y + 14);
      ctx.lineTo(cp.x + 2, cp.y + 24);
      ctx.closePath();
      ctx.fill();
    }

    // Always-open green exit
    const ex = lvl.exit;
    ctx.save();
    ctx.shadowColor = "#2ee59d";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#2ee59d";
    ctx.beginPath();
    ctx.roundRect(ex.x, ex.y, ex.w, ex.h, 8);
    ctx.fill();
    ctx.fillStyle = "#0b0e23";
    ctx.font = "700 12px 'Chakra Petch', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(lvl.exitLabel || "EXIT", ex.x + ex.w / 2, ex.y + ex.h / 2 + 4);
    ctx.restore();

    // Pip (appears ONLY in gameplay) with squash-and-stretch
    drawPip(p);

    // Contextual swing instruction
    let instruction = lvl.tip || "";
    if (p.grappleRing) {
      instruction = "Swing with A/D or Arrows — Release to launch!";
    } else if (targetRing) {
      instruction = "Hold Mouse / K / Shift to grab ring";
    }
    if (instruction) {
      ctx.textAlign = "center";
      ctx.fillStyle = isLight ? "rgba(20, 26, 56, 0.78)" : "rgba(238, 243, 255, 0.78)";
      ctx.font = "500 16px 'Barlow', sans-serif";
      ctx.fillText(instruction, WIDTH / 2, 74);
    }

    // HUD: Chapter, Sparks, Falls, Elapsed Time (with warning colors), Par Time
    const collectedCount = state.sparks.filter((s) => s.collected).length;
    const timerColor =
      state.time > lvl.par
        ? "#ff6b6b"
        : state.time >= lvl.par * 0.8
          ? "#ffd147"
          : isLight
            ? "#141a38"
            : "#eef3ff";

    ctx.textAlign = "left";
    ctx.font = "600 18px 'Chakra Petch', sans-serif";
    ctx.fillStyle = isLight ? "#141a38" : "#eef3ff";
    const prefix = `Ch ${lvl.id}: ${lvl.title}   |   Sparks: ${collectedCount}/${state.sparks.length}   |   Falls: ${state.falls}   |   `;
    ctx.fillText(prefix, 24, 34);

    const prefixWidth = ctx.measureText(prefix).width;
    ctx.fillStyle = timerColor;
    const timeText = `Time: ${state.time.toFixed(1)}s`;
    ctx.fillText(timeText, 24 + prefixWidth, 34);

    const timeWidth = ctx.measureText(timeText).width;
    ctx.fillStyle = isLight ? "#141a38" : "#eef3ff";
    ctx.fillText(`   |   Par: ${lvl.par}s`, 24 + prefixWidth + timeWidth, 34);

    if (state.paused) {
      ctx.fillStyle = "rgba(11, 14, 35, 0.65)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = "center";
      ctx.fillStyle = "#5ef2c0";
      ctx.font = "700 44px 'Chakra Petch', sans-serif";
      ctx.fillText("PAUSED", WIDTH / 2, HEIGHT / 2);
    }
  }

  function render() {
    const isLight = state.theme === "light";
    renderBackground(isLight);

    if (state.mode === STATES.PLAY) {
      renderGameplay(isLight);
      return;
    }

    ctx.textAlign = "center";
    ctx.fillStyle = isLight ? "#0d9f74" : "#5ef2c0";
    ctx.font = "700 52px 'Chakra Petch', sans-serif";

    if (state.mode === STATES.MENU) {
      ctx.fillText("HOOK THROWN", WIDTH / 2, HEIGHT / 2 - 20);
      ctx.fillStyle = isLight ? "#141a38" : "#eef3ff";
      ctx.font = "500 20px 'Barlow', sans-serif";
      ctx.fillText("Press Start or Enter to enter Chapter 1: Wake Up, Pip", WIDTH / 2, HEIGHT / 2 + 24);
    } else if (state.mode === STATES.RESULT) {
      const lvl = currentLevel();
      const collectedCount = state.sparks.filter((s) => s.collected).length;
      ctx.fillText("CHAPTER COMPLETE", WIDTH / 2, HEIGHT / 2 - 36);
      ctx.fillStyle = isLight ? "#141a38" : "#eef3ff";
      ctx.font = "500 22px 'Barlow', sans-serif";
      ctx.fillText(
        `Time: ${state.time.toFixed(2)}s (Par ${lvl.par}s)  |  Falls: ${state.falls}  |  Sparks: ${collectedCount}/${state.sparks.length}`,
        WIDTH / 2,
        HEIGHT / 2 + 12
      );
      ctx.fillText("Press R or Restart to play again", WIDTH / 2, HEIGHT / 2 + 52);
    }
  }

  // Fixed 60Hz physics loop
  let lastTime = performance.now();
  let accumulator = 0;

  function loop(now) {
    const frameDt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += frameDt;

    while (accumulator >= FIXED_DT) {
      stepPhysics(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    render();
    requestAnimationFrame(loop);
  }

  function bindTouchButton(el, key) {
    const setActive = (active) => {
      state.input[key] = active;
      el.classList.toggle("is-active", active);
    };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      setActive(true);
      if (key === "jump") state.player.jumpBufferTimer = JUMP_BUFFER_TIME;
    });
    el.addEventListener("pointerup", () => setActive(false));
    el.addEventListener("pointercancel", () => setActive(false));
    el.addEventListener("pointerleave", () => setActive(false));
  }

  ui.btnStart.addEventListener("click", startPlay);
  ui.btnRestart.addEventListener("click", startPlay);
  ui.btnPause.addEventListener("click", togglePause);
  ui.btnChapters.addEventListener("click", toggleChapters);
  ui.btnSound.addEventListener("click", toggleSound);
  ui.btnTheme.addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
  });

  bindTouchButton(ui.touchLeft, "left");
  bindTouchButton(ui.touchRight, "right");
  bindTouchButton(ui.touchJump, "jump");
  bindTouchButton(ui.touchGrab, "grab");

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    state.input.mouseX = ((e.clientX - rect.left) / rect.width) * WIDTH;
    state.input.mouseY = ((e.clientY - rect.top) / rect.height) * HEIGHT;
    state.input.hasMouseAim = true;
  });

  canvas.addEventListener("mousedown", () => {
    state.input.grab = true;
  });
  window.addEventListener("mouseup", () => {
    state.input.grab = false;
  });

  window.addEventListener("keydown", (e) => {
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
    }
    if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") state.input.left = true;
    if (e.key === "d" || e.key === "D" || e.key === "ArrowRight") state.input.right = true;
    if (e.key === "w" || e.key === "W" || e.key === "ArrowUp" || e.key === " ") {
      if (!state.input.jump) {
        state.player.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
      state.input.jump = true;
    }
    if (e.key === "k" || e.key === "K" || e.key === "Shift") state.input.grab = true;

    if (e.key === "Enter") startPlay();
    else if (e.key === "r" || e.key === "R") startPlay();
    else if (e.key === "Escape") togglePause();
    else if (e.key === "l" || e.key === "L") toggleChapters();
    else if (e.key === "m" || e.key === "M") toggleSound();
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") state.input.left = false;
    if (e.key === "d" || e.key === "D" || e.key === "ArrowRight") state.input.right = false;
    if (e.key === "w" || e.key === "W" || e.key === "ArrowUp" || e.key === " ") state.input.jump = false;
    if (e.key === "k" || e.key === "K" || e.key === "Shift") state.input.grab = false;
  });

  applyTheme(state.theme);
  requestAnimationFrame(loop);
})();
