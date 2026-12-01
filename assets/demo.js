// The F13 to F19 keys on the landing, doing what each app does on a Mac.
// Timings come from the apps: fjot's tap or hold, ffocus's 300 ms double press, the 25 minute focus.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = id => document.getElementById(id);
  const readout = $("readout");
  const keys = new Map([...document.querySelectorAll(".key")].map(key => [key.dataset.key, key]));
  const say = html => { readout.innerHTML = html; };
  const ease = "cubic-bezier(0.16, 1, 0.3, 1)";
  const NS = "http://www.w3.org/2000/svg";

  // ---------- fjot (F16): tap opens the notes panel, hold shows the pinned stickies ----------
  const HOLD_MS = 400; // fjot uses the Mac's key repeat delay; this is close to the default
  const notes = [
    { title: "Talk on Thursday", body: "Talk on Thursday\n1. Why F13 to F19 sit idle\n2. One key, one job\n3. Demo: fjot in 30 seconds\n\n☐ send the slides to Anna\n☑ book the room", when: "2 minutes ago" },
    { title: "Groceries", body: "Groceries\n• oat milk\n• rye bread\n☑ lemons\n☐ coffee beans\n☐ honey", when: "40 minutes ago", pinned: true },
    { title: "Order 48213", body: "Order 48213\nReturn the blue jacket by Friday", when: "5 hours ago" },
    { title: "Wi-Fi at the cabin", body: "Wi-Fi at the cabin\nNetwork: Baikal-Guest\nPassword: listvyanka2026", when: "yesterday" },
  ];
  const panel = $("fjot"), query = $("fjot-q"), list = $("fjot-list"), editor = $("fjot-editor"), hint = $("fjot-hint"), stickies = $("stickies");
  let shown = notes, selected = 0, holdTimer = null, peeking = false;

  const preview = note => note.body.split("\n").slice(1).find(line => line.trim()) || "";
  const renderList = () => {
    const q = query.value.trim().toLowerCase();
    shown = q ? notes.filter(n => n.body.toLowerCase().includes(q)) : notes;
    selected = Math.min(selected, Math.max(0, shown.length - 1));
    list.replaceChildren(...shown.map((note, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("role", "option"); b.setAttribute("aria-selected", i === selected);
      b.innerHTML = `<b></b><time>${note.pinned ? '<i class="ph ph-push-pin" aria-hidden="true"></i>' : ""}${note.when}</time><span></span>`;
      b.querySelector("b").textContent = note.title;
      b.querySelector("span").textContent = preview(note);
      b.addEventListener("click", () => { selected = i; renderList(); editor.focus(); });
      li.append(b);
      return li;
    }));
    editor.value = shown[selected]?.body ?? "";
    const creates = q && !shown.length;
    hint.innerHTML = creates ? "<kbd>↩</kbd>New Note" : "<kbd>↩</kbd>Open";
    panel.querySelector(".q i").className = `ph ${creates ? "ph-note-pencil" : "ph-magnifying-glass"}`;
  };
  editor.addEventListener("input", () => {
    const note = shown[selected]; if (!note) return;
    note.body = editor.value; note.title = editor.value.split("\n").find(l => l.trim()) || "New Note"; note.when = "just now";
    const button = list.querySelectorAll("button")[selected];
    if (button) { button.querySelector("b").textContent = note.title; button.querySelector("span").textContent = preview(note); }
    if (note.pinned) renderStickies();
  });
  const newNote = text => { notes.unshift({ title: text || "New Note", body: text || "", when: "just now" }); query.value = ""; selected = 0; renderList(); editor.focus(); };
  query.addEventListener("input", () => { selected = 0; renderList(); });
  query.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); selected = Math.max(0, Math.min(shown.length - 1, selected + (e.key === "ArrowDown" ? 1 : -1))); renderList(); }
    if (e.key === "Enter") { e.preventDefault(); shown.length ? editor.focus() : newNote(query.value.trim()); }
  });
  panel.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); closePanel(); }
    if (e.key.toLowerCase() === "n" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); newNote(""); }
  });

  const renderStickies = () => stickies.replaceChildren(...notes.filter(n => n.pinned).map(n => {
    const d = document.createElement("div"); d.className = "sticky";
    const [title, ...rest] = n.body.split("\n");
    const b = document.createElement("b"); b.textContent = title;
    d.append(b, rest.join("\n"));
    return d;
  }));
  const openPanel = () => {
    renderList(); renderStickies(); panel.hidden = false; stickies.hidden = false; query.value = ""; renderList(); query.focus();
    if (!still.matches) panel.animate([{ opacity: 0, transform: "translateX(-50%) scale(0.97)" }, { opacity: 1, transform: "translateX(-50%) scale(1)" }], { duration: 180, easing: ease });
    say("fjot: the notes window is open. Type to search or write; esc closes it.");
  };
  const closePanel = () => { panel.hidden = true; stickies.hidden = true; keys.get("F16").focus({ preventScroll: true }); say("fjot: closed."); };
  document.addEventListener("pointerdown", e => { if (!panel.hidden && !panel.contains(e.target) && !e.target.closest(".key")) closePanel(); });

  const fjotDown = () => {
    peeking = false;
    holdTimer = setTimeout(() => { peeking = true; renderStickies(); stickies.hidden = false; say("fjot: your pinned stickies, while you hold F16."); }, HOLD_MS);
  };
  const fjotUp = () => {
    clearTimeout(holdTimer);
    if (peeking) { peeking = false; if (panel.hidden) stickies.hidden = true; return; }
    panel.hidden ? openPanel() : closePanel();
  };

  // ---------- ffocus (F17): one press starts or pauses, two presses within 300 ms stop ----------
  const FOCUS = 25 * 60, DOUBLE_MS = 300;
  const hud = $("hud"), focusItem = $("ffocus-item");
  let state = "idle", left = FOCUS, deadline = 0, ticker = null, pending = null, doneTimer = null;
  const clock = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const ringPath = (fraction, r = 7, c = 9) => {
    if (fraction >= 0.999) return `M ${c} ${c - r} A ${r} ${r} 0 1 1 ${c - 0.01} ${c - r}`;
    const a = 2 * Math.PI * fraction, x = c + r * Math.sin(a), y = c - r * Math.cos(a);
    return `M ${c} ${c - r} A ${r} ${r} 0 ${fraction > 0.5 ? 1 : 0} 1 ${x} ${y}`;
  };
  const drawItem = () => {
    const label = focusItem.querySelector(".visually-hidden");
    if (state === "idle") { focusItem.querySelector("svg, i")?.remove(); focusItem.prepend(Object.assign(document.createElement("i"), { className: `ph ${doneTimer ? "ph-check" : "ph-timer"}`, ariaHidden: "true" })); label.textContent = "ffocus, idle"; return; }
    // The menu bar ring: a track at 28%, the arc for the time left, redrawn in 10 second steps.
    const stepped = Math.ceil(left / 10) * 10 / FOCUS, dim = state === "paused";
    focusItem.querySelector("svg, i")?.remove();
    focusItem.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="2.2" opacity="${dim ? 0.15 : 0.28}"/><path d="${ringPath(stepped)}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="${dim ? 0.45 : 1}"/></svg>`);
    label.textContent = `ffocus, ${clock(left)} left${dim ? ", paused" : ""}`;
  };

  // Easing goes on each keyframe; an easing on the whole animation would bend every hold and fade.
  const play = (el, frames, opts) => still.matches ? null : el.animate(frames.map(f => ({ easing: ease, ...f })), { fill: "both", ...opts });
  const show = (html, total) => {
    hud.innerHTML = html; hud.style.opacity = 1;
    clearTimeout(hud._t); hud._t = setTimeout(() => { hud.style.opacity = 0; hud.innerHTML = ""; }, total);
    return hud;
  };
  const ring = (r, width, colour, extra = "") => `<svg viewBox="-110 -110 220 220"><circle r="${r}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" pathLength="1" stroke-dasharray="1" transform="rotate(-90)" ${extra}/></svg>`;

  const startEffect = () => {
    show(`<div class="veil"></div><div class="mark">${ring(92, 7, "currentColor")}<span class="time">25:00</span></div>`, 2200);
    const veil = hud.querySelector(".veil"), mark = hud.querySelector(".mark"), circle = hud.querySelector("circle");
    play(veil, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.64 }, { opacity: 0 }], { duration: 2150 });
    play(circle, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 650, delay: 150 });
    play(mark, [{ opacity: 0, transform: "scale(0.94)" }, { opacity: 1, transform: "scale(1)", offset: 0.2 }, { opacity: 1, offset: 0.77 }, { opacity: 0 }], { duration: 2200 });
  };
  const doneEffect = () => {
    show(`<div class="veil"></div><div class="mark">${ring(92, 7, "var(--hud-done)")}<svg viewBox="-110 -110 220 220" style="position:absolute"><path d="M -34 2 L -10 26 L 38 -26" fill="none" stroke="var(--hud-done)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1"/></svg></div>`, 5600);
    const veil = hud.querySelector(".veil"), mark = hud.querySelector(".mark"), [circle, tick] = hud.querySelectorAll("circle, path");
    play(veil, [{ opacity: 0 }, { opacity: 1, offset: 0.29 }, { opacity: 1, offset: 0.68 }, { opacity: 0 }], { duration: 5600 });
    play(mark, [{ opacity: 0, transform: "scale(0.9)" }, { opacity: 1, transform: "scale(1)", offset: 0.12 }, { transform: "scale(1.04)", offset: 0.3 }, { opacity: 1, transform: "scale(1)", offset: 0.6 }, { opacity: 0 }], { duration: 4600, delay: 1000 });
    play(circle, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 700, delay: 1000 });
    play(tick, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 450, delay: 1600 });
    chime();
  };
  const cardEffect = icon => {
    show(`<div class="card"><i class="ph ${icon}" aria-hidden="true"></i></div>`, 1050);
    play(hud.querySelector(".card"), [{ opacity: 0, transform: "scale(0.8)" }, { opacity: 1, transform: "scale(1.06)", offset: 0.25 }, { transform: "scale(0.98)", offset: 0.4 }, { opacity: 1, transform: "scale(1)", offset: 0.75 }, { opacity: 0, transform: "scale(0.96)" }], { duration: 1000 });
  };
  const stopEffect = () => {
    show(`<div class="card big"><div class="mark">${ring(60, 7, "currentColor", 'style="stroke-dashoffset:0.3"')}</div><span>Stopped</span></div>`, 1250);
    play(hud.querySelector("circle"), [{ strokeDashoffset: 0.3 }, { strokeDashoffset: 1 }], { duration: 900, delay: 100 });
    play(hud.querySelector(".card"), [{ opacity: 0, transform: "scale(0.9)" }, { opacity: 1, transform: "scale(1)", offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 1200 });
  };
  // A soft two-note chime in place of the Mac's "Glass" sound. The audio context is made on the F17 press,
  // inside the user's input, because sound started later from a timer falls under the autoplay rules.
  let audio = null;
  const unlockAudio = () => { try { audio ??= new AudioContext(); audio.resume(); } catch {} };
  const chime = () => {
    try {
      const ctx = audio; if (!ctx) return;
      const now = ctx.currentTime;
      [1318.5, 1975.5].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0, now + i * 0.12); g.gain.linearRampToValueAtTime(0.12, now + i * 0.12 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 1.6);
        o.start(now + i * 0.12); o.stop(now + i * 0.12 + 1.7);
      });
    } catch {}
  };

  const tick = () => {
    left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
    drawItem();
    if (state === "running") say(`ffocus: <strong>${clock(left)}</strong> of focus left. Press F17 to pause, twice to stop.`);
    if (left === 0) finish();
  };
  const finish = () => {
    clearInterval(ticker); state = "idle"; left = FOCUS;
    doneTimer = setTimeout(() => { doneTimer = null; drawItem(); }, 3000);
    drawItem(); doneEffect(); say("ffocus: time is up. The screen softens and a chime plays.");
  };
  const single = () => {
    if (state === "idle") {
      state = "running"; left = FOCUS; deadline = Date.now() + left * 1000; ticker = setInterval(tick, 1000); tick(); startEffect();
    } else if (state === "running") {
      clearInterval(ticker); state = "paused"; drawItem(); cardEffect("ph-pause"); say(`ffocus paused at <strong>${clock(left)}</strong>. Press F17 to go on, twice to stop.`);
    } else {
      state = "running"; deadline = Date.now() + left * 1000; ticker = setInterval(tick, 1000); tick(); cardEffect("ph-play");
    }
  };
  const stop = () => {
    if (state === "idle") return;
    clearInterval(ticker); state = "idle"; left = FOCUS; drawItem(); stopEffect(); say("ffocus: stopped.");
  };
  const ffocusPress = () => {
    unlockAudio();
    if (pending) { clearTimeout(pending); pending = null; stop(); return; }
    pending = setTimeout(() => { pending = null; single(); }, DOUBLE_MS);
  };

  // ---------- fstay (F18): the pug in the menu bar wakes up, and so does the Mac ----------
  const pug = $("fstay-item"), pugIcon = pug.querySelector(".pug");
  let awake = false;
  const fstayPress = () => {
    awake = !awake;
    pugIcon.classList.toggle("awake", awake);
    pug.querySelector(".visually-hidden").textContent = `fstay, ${awake ? "on" : "off"}`;
    say(awake ? "fstay: the pug in the menu bar is awake, and so is your Mac." : "fstay: the pug is asleep. Your Mac may sleep again.");
  };

  // ---------- fsaver (F19): the screen saver starts ----------
  // A floating clock over slow light, the way classic screen savers keep a screen from burning in.
  // It wakes on a click, a key or a real move of the mouse, not on a hand resting on it.
  const night = $("night"), nightTime = $("night-time"), nightDate = $("night-date");
  let nightSince = 0, moved = 0, last = null, clockTimer = null;
  const showClock = () => {
    const now = new Date();
    nightTime.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    nightDate.textContent = now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  };
  const wake = () => {
    if (!night.classList.contains("on") || Date.now() - nightSince < 600) return;
    night.classList.remove("on"); clearInterval(clockTimer);
    keys.get("F19").focus({ preventScroll: true }); say("fsaver started the screen saver. Welcome back.");
  };
  const fsaverPress = () => {
    nightSince = Date.now(); moved = 0; last = null;
    showClock(); clockTimer = setInterval(showClock, 1000);
    night.classList.add("on"); night.focus();
  };
  night.addEventListener("pointermove", e => {
    if (last) moved += Math.hypot(e.clientX - last.x, e.clientY - last.y);
    last = { x: e.clientX, y: e.clientY };
    if (moved > 80) wake();
  });
  ["pointerdown", "keydown", "touchstart"].forEach(type => night.addEventListener(type, wake, { passive: true }));

  // ---------- fbeat (F13): lo-fi starts; the same key stops it ----------
  // The sound is a recording of fbeat itself; the app writes new music every time.
  const beat = $("fbeat-item"), beatIcon = beat.querySelector(".beat"), beatAudio = $("fbeat-demo");
  const showBeat = on => {
    beatIcon.classList.toggle("playing", on);
    beat.querySelector(".visually-hidden").textContent = `fbeat, ${on ? "playing" : "stopped"}`;
  };
  beatAudio.addEventListener("playing", () => { showBeat(true); say("fbeat: lo-fi is playing. This is a recording of the app; on the Mac it never repeats. Press F13 again to stop."); });
  beatAudio.addEventListener("pause", () => { showBeat(false); say("fbeat: stopped."); });
  const fbeatPress = () => {
    if (beatAudio.paused) beatAudio.play().catch(() => { showBeat(false); say("fbeat: the browser blocked the sound. Press F13 again."); });
    else beatAudio.pause();
  };

  // ---------- The keys ----------
  const downs = { F13: fbeatPress, F16: fjotDown, F17: ffocusPress, F18: fstayPress, F19: fsaverPress };
  const ups = { F16: fjotUp };
  const down = name => {
    keys.get(name).classList.add("down");
    (downs[name] || (() => say(`${name} is free. The next app will take it.`)))();
  };
  const up = name => { keys.get(name)?.classList.remove("down"); ups[name]?.(); };

  keys.forEach((key, name) => {
    key.addEventListener("pointerdown", e => { if (e.button !== 0) return; e.preventDefault(); key.setPointerCapture(e.pointerId); down(name); });
    key.addEventListener("pointerup", () => up(name));
    key.addEventListener("pointercancel", () => up(name));
    // Enter or Space on a focused key is a tap.
    key.addEventListener("click", e => { if (e.detail === 0) { down(name); up(name); } });
  });

  // The real F13 to F19 keys, where the keyboard has them and the browser sees them.
  document.addEventListener("keydown", e => {
    if (night.classList.contains("on") || !keys.has(e.key)) return;
    e.preventDefault();
    if (!e.repeat) down(e.key);
  });
  document.addEventListener("keyup", e => { if (keys.has(e.key)) up(e.key); });

  // ---------- The apps switcher: without script every panel shows; with it, the tabs pick one ----------
  const tablist = document.querySelector("[role=tablist]");
  const tabs = [...tablist.querySelectorAll("[role=tab]")];
  const select = tab => tabs.forEach(t => {
    const on = t === tab;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  });
  tablist.hidden = false;
  select(tabs[0]);
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length];
      select(next); next.focus();
    });
  });

  // The bar gets its rule once the banner has scrolled away; the window light rests off screen.
  const bar = $("bar"), light = $("light");
  new IntersectionObserver(([e]) => bar.classList.toggle("is-stuck", !e.isIntersecting)).observe(document.querySelector(".banner"));
  new IntersectionObserver(([e]) => light.classList.toggle("is-paused", !e.isIntersecting)).observe(light);
})();
