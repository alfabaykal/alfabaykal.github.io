// Theme: Auto follows the device, Light and Dark override it. Auto is the default.
// Loaded in <head> without defer, so a saved choice applies before the first paint.
(() => {
  const root = document.documentElement;

  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch {}
  if (saved === "light" || saved === "dark") root.dataset.theme = saved;

  const choice = () => root.dataset.theme || "auto";

  const show = () => {
    document.querySelectorAll("[data-theme-choice]").forEach(button => {
      const checked = button.dataset.themeChoice === choice();
      button.setAttribute("aria-checked", String(checked));
      button.tabIndex = checked ? 0 : -1;
    });
  };

  const pick = value => {
    if (value === "auto") {
      delete root.dataset.theme;
      try { localStorage.removeItem("theme"); } catch {}
    } else {
      root.dataset.theme = value;
      try { localStorage.setItem("theme", value); } catch {}
    }
    show();
  };

  document.addEventListener("DOMContentLoaded", () => {
    const buttons = [...document.querySelectorAll("[data-theme-choice]")];
    buttons.forEach(button => button.addEventListener("click", () => pick(button.dataset.themeChoice)));

    // Arrow keys move between the three options, as in any radio group.
    document.querySelectorAll(".theme-switch").forEach(group => {
      group.addEventListener("keydown", event => {
        const options = [...group.querySelectorAll("[data-theme-choice]")];
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const index = options.findIndex(option => option.dataset.themeChoice === choice());
        const next = options[(index + step + options.length) % options.length];
        pick(next.dataset.themeChoice);
        next.focus();
      });
    });

    show();
  });
})();
