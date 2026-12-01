// Theme: Auto follows the device; Light and Dark override it. Auto is the default.
// One button cycles the three choices, the way Docusaurus does. The first press always
// shows a visible change: from Auto it goes to the theme opposite the device's.
// Loaded in <head> without defer, so a saved choice applies before the first paint.
(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const names = { auto: "Auto", light: "Light", dark: "Dark" };

  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch {}
  if (saved === "light" || saved === "dark") root.dataset.theme = saved;

  const choice = () => root.dataset.theme || "auto";
  const deviceTheme = () => (system.matches ? "dark" : "light");
  const otherTheme = theme => (theme === "dark" ? "light" : "dark");

  const nextChoice = () => {
    const now = choice();
    if (now === "auto") return otherTheme(deviceTheme());
    if (now === otherTheme(deviceTheme())) return deviceTheme();
    return "auto";
  };

  const show = button => {
    button.dataset.choice = choice();
    const label = `Theme: ${names[choice()]}. Switch to ${names[nextChoice()]}`;
    button.setAttribute("aria-label", label);
    button.title = label;
  };

  const apply = value => {
    if (value === "auto") {
      delete root.dataset.theme;
      try { localStorage.removeItem("theme"); } catch {}
    } else {
      root.dataset.theme = value;
      try { localStorage.setItem("theme", value); } catch {}
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    const buttons = document.querySelectorAll("[data-theme-toggle]");
    const refresh = () => buttons.forEach(show);

    buttons.forEach(button => button.addEventListener("click", () => {
      const value = nextChoice();
      // Crossfade the whole page between themes where the browser supports view transitions.
      if (document.startViewTransition && !still.matches) {
        // A quick second press skips the running crossfade; that skip is expected, not an error.
        document.startViewTransition(() => { apply(value); refresh(); }).ready.catch(() => {});
      } else {
        apply(value);
        refresh();
      }
    }));

    system.addEventListener("change", refresh);
    refresh();
  });
})();
