/* =========================================================
   PRELOADER — the flame dims and desaturates at 0%, and
   brightens/glows/grows as the bar fills to 100%.
   ========================================================= */
(function () {
  const bar = document.getElementById("preloaderBarFill");
  const flame = document.getElementById("preloaderFlame");
  const percentLabel = document.getElementById("preloaderPercent");
  const preloader = document.getElementById("preloader");

  let progress = 0;
  const duration = 1400; // ms, minimum feel-good loading time
  const start = performance.now();

  function frame(now) {
    const elapsed = now - start;
    const realWorldDone = document.readyState === "complete";
    const targetByTime = Math.min(100, (elapsed / duration) * 100);
    progress = realWorldDone ? Math.max(progress + 2, targetByTime) : Math.min(targetByTime, 92);
    progress = Math.min(progress, 100);

    bar.style.width = progress + "%";
    percentLabel.textContent = Math.round(progress);

    const glow = progress / 100;
    flame.style.filter =
      `grayscale(${1 - glow}) brightness(${0.5 + glow * 0.9}) drop-shadow(0 0 ${glow * 22}px rgba(255,140,0,${glow}))`;
    flame.style.transform = `scale(${0.85 + glow * 0.25})`;

    if (progress < 100) {
      requestAnimationFrame(frame);
    } else {
      setTimeout(() => preloader.classList.add("done"), 250);
    }
  }
  requestAnimationFrame(frame);
})();
