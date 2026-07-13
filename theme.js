/* =========================================================
   THEME — auto-detects the device's light/dark preference,
   and lets the visitor override it with the header toggle.
   The override is remembered; without one, the site keeps
   following the device setting live (e.g. phone auto dark mode
   at night).
   ========================================================= */
(function () {
  const root = document.documentElement;
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const STORAGE_KEY = "cf_theme_override";

  function systemTheme() { return media.matches ? "dark" : "light"; }

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    const icon = document.getElementById("themeIcon");
    if (icon) icon.textContent = theme === "dark" ? "🌙" : "☀️";
  }

  function currentTheme() {
    const override = localStorage.getItem(STORAGE_KEY);
    return override || systemTheme();
  }

  applyTheme(currentTheme());

  // Follow the OS/device setting live, unless the user picked one manually.
  media.addEventListener("change", () => {
    if (!localStorage.getItem(STORAGE_KEY)) applyTheme(systemTheme());
  });

  document.getElementById("themeToggle").addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    localStorage.setItem(STORAGE_KEY, next);
    applyTheme(next);
  });
})();
