// Light or dark theme. The device decides until the visitor picks one with the toggle.
// Loaded in <head> without defer, so the saved theme applies before the first paint.
(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");

  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch {}
  if (saved === "light" || saved === "dark") root.dataset.theme = saved;

  const systemTheme = () => (system.matches ? "dark" : "light");
  const current = () => root.dataset.theme || systemTheme();

  const show = button => {
    const theme = current();
    button.dataset.current = theme;
    button.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
  };

  document.addEventListener("DOMContentLoaded", () => {
    const buttons = document.querySelectorAll("[data-theme-toggle]");
    buttons.forEach(button => {
      show(button);
      button.addEventListener("click", () => {
        const next = current() === "dark" ? "light" : "dark";
        // Picking what the device already shows goes back to following the device.
        if (next === systemTheme()) {
          delete root.dataset.theme;
          try { localStorage.removeItem("theme"); } catch {}
        } else {
          root.dataset.theme = next;
          try { localStorage.setItem("theme", next); } catch {}
        }
        buttons.forEach(show);
      });
    });
    system.addEventListener("change", () => buttons.forEach(show));
  });
})();
