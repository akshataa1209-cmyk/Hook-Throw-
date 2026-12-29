(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;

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
    screen: "menu", // menu | playing | paused | chapters
    soundEnabled: true,
    theme: localStorage.getItem("hookThrownTheme") || "dark",
    input: {
      left: false,
      right: false,
      jump: false,
      grab: false
    }
  };

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("hookThrownTheme", theme);
    ui.btnTheme.textContent = `Theme: ${theme === "dark" ? "Dark" : "Light"}`;
    render();
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    ui.btnSound.setAttribute("aria-pressed", String(state.soundEnabled));
    ui.btnSound.innerHTML = `Sound: ${state.soundEnabled ? "On" : "Off"} <kbd>M</kbd>`;
  }

  function startGameplay() {
    state.screen = "playing";
    render();
  }

  function restartLevel() {
    state.screen = "playing";
    render();
  }

  function togglePause() {
    if (state.screen === "playing") {
      state.screen = "paused";
    } else if (state.screen === "paused") {
      state.screen = "playing";
    }
    render();
  }

  function toggleChapters() {
    state.screen = state.screen === "chapters" ? "menu" : "chapters";
    render();
  }

  function render() {
    const isLight = state.theme === "light";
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

    ctx.textAlign = "center";
    ctx.fillStyle = isLight ? "#0d9f74" : "#5ef2c0";
    ctx.font = "700 52px 'Chakra Petch', sans-serif";
    ctx.fillText("HOOK THROWN", WIDTH / 2, HEIGHT / 2 - 24);

    ctx.fillStyle = isLight ? "#141a38" : "#eef3ff";
    ctx.font = "500 20px 'Barlow', sans-serif";
    const statusText =
      state.screen === "playing"
        ? "Gameplay Active — Press Esc to Pause or R to Restart"
        : state.screen === "paused"
          ? "Paused — Press Esc to Resume"
          : state.screen === "chapters"
            ? "Chapters — Select a chapter or press Enter to Start"
            : "Press Start or Enter to enter Chapter 1 directly";
    ctx.fillText(statusText, WIDTH / 2, HEIGHT / 2 + 22);
  }

  function bindTouchButton(el, key) {
    const setActive = (active) => {
      state.input[key] = active;
      el.classList.toggle("is-active", active);
    };

    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      setActive(true);
    });
    el.addEventListener("pointerup", () => setActive(false));
    el.addEventListener("pointercancel", () => setActive(false));
    el.addEventListener("pointerleave", () => setActive(false));
  }

  ui.btnStart.addEventListener("click", startGameplay);
  ui.btnRestart.addEventListener("click", restartLevel);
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

  window.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      startGameplay();
    } else if (e.key === "r" || e.key === "R") {
      restartLevel();
    } else if (e.key === "Escape") {
      togglePause();
    } else if (e.key === "l" || e.key === "L") {
      toggleChapters();
    } else if (e.key === "m" || e.key === "M") {
      toggleSound();
    }
  });

  applyTheme(state.theme);
})();
