(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;

  function renderSetupScreen() {
    // Deep indigo night sky backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#0b0e23");
    sky.addColorStop(1, "#161d47");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle background stars
    ctx.fillStyle = "rgba(238, 243, 255, 0.35)";
    for (let i = 0; i < 48; i += 1) {
      const x = (i * 197) % WIDTH;
      const y = (i * 113) % (HEIGHT * 0.75);
      const r = (i % 3) + 1;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mint title accent
    ctx.textAlign = "center";
    ctx.fillStyle = "#5ef2c0";
    ctx.font = "700 48px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("HOOK THROWN", WIDTH / 2, HEIGHT / 2 - 12);

    ctx.fillStyle = "rgba(238, 243, 255, 0.72)";
    ctx.font = "500 18px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Canvas initialized (1280 × 720) — Ready for gameplay", WIDTH / 2, HEIGHT / 2 + 28);
  }

  renderSetupScreen();
})();
