(() => {
  "use strict";
  const store = window.IEWTStorage;
  const write = (state) => store.setGamify(state);
  const day = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  let remotePointFloor = 0;

  function emit(name, detail) {
    if (typeof CustomEvent === "function") document.dispatchEvent(new CustomEvent(name, { detail }));
    else document.dispatchEvent(new Event(name));
  }

  function derivedPoints() {
    const manifest = window.COURSE_STAGE_POINTS;
    if (!manifest || typeof manifest !== "object") return null;
    let total = 0;
    const progress = store.progress();
    for (const [model, value] of Object.entries(progress)) {
      if (!Object.hasOwn(manifest, model) || !Array.isArray(value && value.done)) continue;
      const weights = manifest[model];
      for (const index of new Set(value.done)) {
        if (Number.isInteger(index) && index >= 0 && index < weights.length) total += weights[index];
      }
    }
    return total;
  }

  function read() {
    const state = store.gamify();
    const points = derivedPoints();
    const reconciled = points == null ? state.points : Math.max(points, remotePointFloor);
    if (state.points !== reconciled) {
      state.points = reconciled;
      return write(state);
    }
    return state;
  }

  const Gamify = {
    get() { return read(); },
    award(points) {
      const delta = Number(points);
      if (!Number.isSafeInteger(delta) || delta <= 0) return read();
      const s = store.gamify();
      const prevStreak = s.streak || 0;
      const exact = derivedPoints();
      s.points = exact == null ? Math.min(Number.MAX_SAFE_INTEGER, (s.points || 0) + delta) : Math.max(exact, remotePointFloor);
      const today = day(new Date());
      if (s.last !== today) {
        const y = new Date(); y.setDate(y.getDate() - 1);
        s.streak = (s.last === day(y)) ? Math.min(100000, (s.streak || 0) + 1) : 1;
        s.last = today;
      }
      write(s); this.paint();
      if ((s.streak || 0) > prevStreak && window.FX && window.FX.streakUp) {
        document.querySelectorAll("[data-gamify] .gstreak").forEach((el) => window.FX.streakUp(el));
      }
      if (window.Auth && typeof window.Auth.pushStats === "function") void window.Auth.pushStats(s);
      return s;
    },

    touch() {
      const s = read();
      const today = day(new Date());
      if (s.last === today) { this.paint(); return s; }
      const previous = s.streak || 0;
      const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
      s.streak = s.last === day(yesterday) ? Math.min(100000, previous + 1) : 1;
      s.last = today;
      write(s);
      this.paint();
      if (s.streak > previous && window.FX && window.FX.streakUp) {
        document.querySelectorAll("[data-gamify] .gstreak").forEach((el) => window.FX.streakUp(el));
      }
      if (window.Auth && typeof window.Auth.pushStats === "function") void window.Auth.pushStats(s);
      return s;
    },

    merge(s, options = {}) {
      const c = read();
      const remote = s && typeof s === "object" ? s : {};
      const remoteLast = store.normalizeDay(remote.last);
      const localLast = store.normalizeDay(c.last);
      const remotePoints = Number.isSafeInteger(remote.points) && remote.points >= 0 ? remote.points : 0;
      if (options.progressComplete === true) remotePointFloor = 0;
      else if (options.progressComplete === false) remotePointFloor = Math.max(remotePointFloor, remotePoints);
      const exact = derivedPoints();
      const latest = !localLast || (remoteLast && remoteLast > localLast) ? "remote" :
        !remoteLast || localLast > remoteLast ? "local" : "same";
      const streak = latest === "remote" ? remote.streak : latest === "local" ? c.streak : Math.max(c.streak || 0, remote.streak || 0);
      write({
        points: exact == null ? Math.max(c.points || 0, remotePoints) : Math.max(exact, remotePointFloor),
        streak: Number(streak) || 0,
        last: latest === "remote" ? remoteLast : localLast || remoteLast,
      });
      this.paint();
    },

    reset(options = {}) {
      remotePointFloor = 0;
      if (options.storageAlreadyCleared !== true) {
        write({ points: 0, streak: 0, last: null });
      }
      this.paint();
      const state = read();
      emit("iewt:gamify-reset", { state });
      return state;
    },
    paint() {
      const s = read();
      const part = (name, count, one, many) => {
        const span = document.createElement("span"), figure = document.createElement("b");
        span.className = name; span.dataset.n = String(count); figure.textContent = String(count);
        span.append(figure, " " + (count === 1 ? one : many));
        return span;
      };
      document.querySelectorAll("[data-gamify]").forEach((el) => {
        el.replaceChildren(part("gpts", s.points || 0, "point", "points"), part("gstreak", s.streak || 0, "day in a row", "days in a row"));
      });
      if (window.FX && window.FX.setStreakState) {
        document.querySelectorAll("[data-gamify] .gstreak").forEach((el) => window.FX.setStreakState(el, (s.streak || 0) > 0 ? "lit" : "none"));
      }
    },
  };
  window.Gamify = Gamify;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => Gamify.paint(), { once: true });
  }

  Gamify.paint();

  document.addEventListener("iewt:owner-changed", () => {
    remotePointFloor = 0;
    Gamify.paint();
  });
})();
