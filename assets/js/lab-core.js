(() => {
  "use strict";

  const PYODIDE_VERSION = "0.26.4";
  const CDN = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

  const SETUP = {
    numpy: "import numpy as np",
    pandas: "import pandas as pd",
    matplotlib: `
import matplotlib
matplotlib.use("AGG")
import matplotlib.pyplot as plt
import base64 as _b64, io as _io, json as _json, warnings as _warnings, colorsys as _hue
from matplotlib import colors as _mc, patheffects as _pe, ticker as _tk
from matplotlib.collections import Collection as _Collection, PathCollection as _Points
from matplotlib.lines import Line2D as _Line
from matplotlib.patches import Patch as _Patch, Rectangle as _Bar
from matplotlib.text import Text as _Text

_WHITE, _ICE, _AMBER, _UP, _DOWN, _VIOLET, _TEAL, _GREY = "#f3f5f9", "#8dbbff", "#ffb35a", "#3ddc9a", "#ff6f66", "#b9a3ff", "#63d3d6", "#9aa1b0"
_INK2, _HAIR = "#a4a9b4", (0.878, 0.902, 0.953, 0.24)
_GOLD, _CREAM, _BRASS, _OLIVE = "#da9100", "#c9c6ac", "#af983f", "#6f6b57"
_OWN = (_WHITE, _ICE, _AMBER, _GREY, _VIOLET, _TEAL, _UP, _DOWN)
_QUIET = {**{c: c for c in _OWN}, _OLIVE: _GREY, "#8a8a8a": _GREY, "#888888": _GREY, "#8fa3b0": _GREY, "#2b2b2b": _GREY, "#000000": _WHITE, "#8888aa": _WHITE}

plt.rcParams.update({
    "figure.facecolor": "none", "axes.facecolor": "none", "savefig.facecolor": "none", "savefig.edgecolor": "none",
    "text.color": _WHITE, "axes.labelcolor": _INK2, "axes.titlecolor": _WHITE, "xtick.color": _INK2, "ytick.color": _INK2,
    "axes.edgecolor": _HAIR, "axes.linewidth": 1, "axes.axisbelow": True,
    "axes.grid": True, "axes.grid.axis": "y", "grid.color": "#e0e6f3", "grid.alpha": 0.085, "grid.linewidth": 1, "grid.linestyle": "-",
    "axes.spines.top": False, "axes.spines.right": False, "axes.spines.left": False,
    "xtick.major.size": 0, "ytick.major.size": 0, "xtick.minor.size": 0, "ytick.minor.size": 0, "xtick.major.pad": 9, "ytick.major.pad": 9,
    "font.family": "sans-serif", "font.sans-serif": ["DejaVu Sans"], "mathtext.fontset": "dejavusans",
    "font.size": 12, "axes.titlesize": 13, "axes.labelsize": 12, "xtick.labelsize": 12, "ytick.labelsize": 12, "legend.fontsize": 12,
    "axes.titlelocation": "left", "axes.titleweight": "normal", "axes.titlepad": 14,
    "axes.unicode_minus": True, "axes.formatter.use_mathtext": False,
    "legend.frameon": False, "legend.handlelength": 1.4, "legend.borderaxespad": 0.2,
    "figure.dpi": 72, "savefig.dpi": 72, "figure.figsize": (7.0, 4.2), "svg.fonttype": "none",
    "lines.linewidth": 2, "lines.markersize": 5, "lines.solid_capstyle": "round", "patch.linewidth": 0,
    "axes.prop_cycle": matplotlib.cycler(color=[_WHITE, _ICE, _AMBER, _GREY, _VIOLET, _TEAL, _UP, _DOWN]),
})

def _room():
    try:
        import js
        sheet = js.Lab.sheet
        return max(260.0, float(sheet.width)), bool(sheet.warm)
    except Exception:
        return 620.0, False

def _tall():
    try:
        import js
        return min(720.0, max(236.0, float(js.Lab.sheet.tall)))
    except Exception:
        return 520.0

def _hex(color):
    return _mc.to_hex(_mc.to_rgba(color)[:3])

def _glow(color):
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in _mc.to_rgba(color)[:3]]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]

def _family(color):
    h, light, s = _hue.rgb_to_hls(*_mc.to_rgba(color)[:3])
    h *= 360
    if s < 0.2:
        return "grey"
    return "red" if h < 18 or h >= 338 else "gold" if h < 68 else "green" if h < 190 else "blue" if h < 256 else "violet"

def _span(line):
    return line.get_transform() != line.axes.transData if line.axes is not None else False

def _table(f, warm):
    used, cloud, few, curves, flat = [], set(), False, set(), set()
    def see(color, rgba=None):
        c = _hex(color)
        if c not in used:
            used.append(c)
        return c
    for ax in f.axes:
        for l in ax.lines:
            c = see(l.get_color())
            (flat if _span(l) else curves).add((c, l.get_linestyle() == "-", l.get_linewidth()))
        for o in ax.collections:
            for c in list(o.get_facecolor())[:12] + list(o.get_edgecolor())[:12]:
                c = see(c)
                if isinstance(o, _Points) and len(o.get_offsets()) > 3:
                    cloud.add(c)
            few = few or (isinstance(o, _Points) and len(o.get_offsets()) <= 3)
        for box in ax.containers:
            bars = [r for r in getattr(box, "patches", []) if isinstance(r, _Bar)]
            for r in bars:
                c = see(r.get_facecolor())
                if len(bars) > 11 and r.get_alpha() is not None:
                    cloud.add(c)
        for r in ax.patches:
            see(r.get_facecolor())
    t = dict(_QUIET)
    t.update({_GOLD: _ICE, _CREAM: _WHITE, _BRASS: _AMBER})
    if warm:
        t.update({_GOLD: _ICE if few else _AMBER, _BRASS: _ICE})
    elif _GOLD in cloud:
        drawn = any(c == _CREAM and solid for c, solid, w in curves) or any(c == _CREAM and solid and w >= 1.5 for c, solid, w in flat)
        t.update({_GOLD: _WHITE, _CREAM: _WHITE if _CREAM in cloud else _ICE if drawn else _GREY})
        if not drawn and not any(c == _OLIVE for c, solid, w in flat) and any(c == _OLIVE and solid and w >= 1.2 for c, solid, w in curves):
            t[_OLIVE] = _ICE
    bright = [c for c in used if c not in t and _family(c) != "grey"]
    lead = not any(c in used for c in (_GOLD, _CREAM, _BRASS, *_OWN))
    taken = {t[c] for c in used if c in t}
    want = {"red": (_AMBER, _DOWN, _VIOLET), "gold": (_AMBER, _VIOLET, _ICE), "green": (_TEAL, _ICE, _VIOLET), "blue": (_ICE, _TEAL, _VIOLET), "violet": (_VIOLET, _ICE, _TEAL)}
    for i, c in enumerate(bright):
        if len(bright) > 5:
            break
        order = ((_ICE,) if lead and i == 0 else ()) + want[_family(c)]
        t[c] = next((tone for tone in order if tone not in taken), order[0])
        taken.add(t[c])
    return t, few

def _lit(color, table):
    r, g, b, a = _mc.to_rgba(color)
    key = _mc.to_hex((r, g, b))
    if key in table:
        return _mc.to_rgba(table[key], a)
    if _glow(color) >= 0.2:
        return (r, g, b, a)
    return _mc.to_rgba({"red": _AMBER, "gold": _AMBER, "green": _TEAL, "blue": _ICE, "violet": _VIOLET, "grey": _GREY}[_family(color)], a)

def _dress(o, table, dot=None):
    if isinstance(o, _Line):
        o.set_color(_lit(o.get_color(), table))
        for part in ("facecolor", "edgecolor"):
            held = getattr(o, "_marker" + part, "auto")
            if not isinstance(held, str) or held not in ("auto", "none"):
                getattr(o, "set_marker" + part)(_lit(held, table))
    elif isinstance(o, _Patch):
        if o.get_fill():
            o.set_facecolor(_lit(o.get_facecolor(), table))
        o.set_edgecolor(_lit(o.get_edgecolor(), table))
    elif isinstance(o, _Collection) and o.get_array() is None:
        for part in ("facecolor", "edgecolor"):
            held = getattr(o, "get_" + part)()
            if len(held):
                own = [_mc.to_rgba(dot, c[3]) if dot is not None else _lit(c, table) for c in held]
                if isinstance(o, _Points):
                    own = [(r, g, b, max(a, 0.78)) for r, g, b, a in own]
                    o.set_alpha(None)
                getattr(o, "set_" + part)(own)
    elif isinstance(o, _Text):
        o.set_color(_lit(o.get_color(), table))
        if o.get_size() < 11:
            o.set_size(11)

def _crown(ax):
    xl, yl = ax.get_xlim(), ax.get_ylim()
    ax.set_xlim(xl)
    ax.set_ylim(yl)
    for box in list(ax.containers):
        bars = [r for r in getattr(box, "patches", []) if isinstance(r, _Bar)]
        if not bars:
            continue
        side = getattr(box, "orientation", "vertical") == "horizontal"
        ends = [ax.transData.transform([(r.get_x(), r.get_y()), (r.get_x() + r.get_width(), r.get_y() + r.get_height())]) for r in bars]
        thick = min(abs(e[1][1 if side else 0] - e[0][1 if side else 0]) for e in ends)
        near = [(r.get_y(), r.get_height()) if side else (r.get_x(), r.get_width()) for r in bars]
        many = len(bars) > 11 and all(abs(q[0] - p[0] - p[1]) < 0.06 * abs(p[1]) for p, q in zip(near, near[1:]))
        if thick < 5 and not many:
            for r in bars:
                r.set_alpha(None)
                r.set_facecolor(_mc.to_rgba(r.get_facecolor(), 0.92))
            continue
        path = []
        for r in bars:
            tone, held = _mc.to_rgba(r.get_facecolor()), r.get_alpha()
            x, y, w, h = r.get_x(), r.get_y(), r.get_width(), r.get_height()
            top = [(x + w, y), (x + w, y + h)] if side else [(x, y + h), (x + w, y + h)]
            r.set_alpha(None)
            r.set_facecolor(_mc.to_rgba(tone, 0.22 if many else 0.13))
            r.set_linewidth(0)
            if many:
                path += top
                continue
            slim = thick < 26
            edge = _Line([p[0] for p in top], [p[1] for p in top], color=tone[:3], linewidth=1.8 if slim else 2.4, solid_capstyle="butt", zorder=r.get_zorder() + 0.4)
            ax.add_line(edge)
            edge.set_path_effects([_pe.Stroke(linewidth=7, alpha=0.12), _pe.Normal()] if slim else [_pe.Stroke(linewidth=15, alpha=0.05), _pe.Stroke(linewidth=8, alpha=0.12), _pe.Normal()])
        if path:
            edge = _Line([p[0] for p in path], [p[1] for p in path], color=_mc.to_rgba(bars[0].get_facecolor())[:3], linewidth=1.3, solid_joinstyle="miter", zorder=bars[0].get_zorder() + 0.4)
            ax.add_line(edge)
            edge.set_path_effects([_pe.Stroke(linewidth=5, alpha=0.12), _pe.Normal()])
    ax.set_xlim(xl)
    ax.set_ylim(yl)

def _beam(line):
    n, w = len(line.get_xdata()), line.get_linewidth()
    if line.get_linestyle() != "-" or n < 3 or n > 2400 or w < 1.2 or line.get_marker() not in ("None", "none", None, "", " "):
        return
    k = min(1.0, (w - 0.6) / 1.4)
    line.set_path_effects([_pe.Stroke(linewidth=w * 7, alpha=0.045 * k), _pe.Stroke(linewidth=w * 3.2, alpha=0.13 * k), _pe.Normal()])

def _key(h):
    if isinstance(h, _Line):
        kind = "dot" if h.get_linestyle() in ("None", "none", "", " ") else "line" if h.get_linestyle() == "-" else "dash"
        return kind, _mc.to_hex(h.get_color())
    if isinstance(h, _Points):
        face = h.get_facecolor()
        return "dot", _mc.to_hex(face[0]) if len(face) else _GREY
    if isinstance(h, _Collection):
        edge = h.get_edgecolor()
        return "line", _mc.to_hex(edge[0]) if len(edge) else _GREY
    face = h.get_facecolor()
    return "bar", _mc.to_hex(face if h.get_fill() and _mc.to_rgba(face)[3] > 0 else h.get_edgecolor())

def _keys(ax):
    box = ax.get_legend()
    if box is None:
        return []
    out = [[t.get_text(), *_key(h)] for h, t in zip(box.legendHandles, box.get_texts()) if t.get_text()]
    box.remove()
    return out

def _axis(ax, wide):
    for axis, n in ((ax.xaxis, max(3, min(8, int(wide / 78)))), (ax.yaxis, 5)):
        loc = axis.get_major_locator()
        if isinstance(loc, _tk.MaxNLocator):
            loc.set_params(nbins=n)
    if not ax.axison:
        return
    up = ax.get_ylabel()
    if up:
        ax.set_ylabel("")
        ax.annotate(up, (0, 1), (0, 9), xycoords="axes fraction", textcoords="offset points", ha="left", va="bottom", color=_INK2, fontsize=12, annotation_clip=False)
        if ax.get_title(loc="left") or ax.get_title():
            ax.set_title(ax.get_title(loc="left") or ax.get_title(), loc="left", pad=30)
    if ax.get_xlabel():
        ax.xaxis.label.set(ha="right", x=1)
        ax.xaxis.labelpad = 7

def _stack(f, axs):
    grids = {a.get_subplotspec().get_gridspec() for a in axs if a.get_subplotspec() is not None}
    if len(grids) != 1:
        return 1
    rows, cols = next(iter(grids)).get_geometry()
    if cols < 2 or len(axs) != rows * cols:
        return rows
    tall = f.add_gridspec(rows * cols, 1)
    for a in axs:
        a.set_subplotspec(tall[a.get_subplotspec().num1])
    return rows * cols

def _vector(f, W, warm):
    table, few = _table(f, warm)
    wide, high = f.get_size_inches()
    for o in f.findobj():
        one = warm and few and isinstance(o, _Points) and len(o.get_offsets()) <= 3
        _dress(o, table, _AMBER if one else None)
    axs = [a for a in f.axes if a.get_visible()]
    title, keys, rows = "", [], 1
    top = getattr(f, "_suptitle", None)
    if top is not None and top.get_text():
        title = top.get_text()
        top.set_text("")
    if len(axs) == 1:
        title = title or axs[0].get_title() or axs[0].get_title(loc="left")
        for loc in ("center", "left", "right"):
            axs[0].set_title("", loc=loc)
        keys = _keys(axs[0])
    elif W < 540:
        rows = _stack(f, axs)
    said = {"title": title, "keys": keys, "x": " / ".join(dict.fromkeys(a.get_xlabel() for a in axs if a.get_xlabel())), "y": " / ".join(dict.fromkeys(a.get_ylabel() for a in axs if a.get_ylabel()))}
    for a in axs:
        for line in a.lines:
            _beam(line)
        for loc in ("center", "right"):
            if a.get_title(loc=loc):
                a.set_title(a.get_title(loc=loc), loc="left")
                a.set_title("", loc=loc)
        _axis(a, W if rows > 1 or len(axs) == 1 else W / max(1, len(axs)))
    H = rows * 210 if rows > 1 else max(236.0, min(W * high / wide, _tall()))
    f.set_size_inches(W / 72, H / 72)
    f.tight_layout(pad=0.35, h_pad=2.2, w_pad=2.4)
    for a in axs:
        _crown(a)
    b = _io.BytesIO()
    f.savefig(b, format="svg", metadata={"Date": None, "Creator": None, "Format": None, "Type": None})
    return _json.dumps({"svg": b.getvalue().decode(), "w": W, "h": H, **said})

def _grab_figs():
    W, warm = _room()
    out = []
    for n in plt.get_fignums():
        f = plt.figure(n)
        with _warnings.catch_warnings():
            _warnings.simplefilter("ignore")
            try:
                out.append(_vector(f, W, warm))
            except Exception:
                b = _io.BytesIO()
                f.savefig(b, format="png", dpi=160, bbox_inches="tight", pad_inches=0.1)
                out.append(_b64.b64encode(b.getvalue()).decode("ascii"))
    plt.close("all")
    return out
`,
  };
  const PACKAGES = ["numpy", "pandas", "scipy", "statsmodels", "patsy", "matplotlib"];
  const LABELS = { numpy: "NumPy", pandas: "pandas", scipy: "SciPy", statsmodels: "statsmodels", patsy: "patsy", matplotlib: "Matplotlib" };
  const MODULES = { numpy: "numpy", pandas: "pandas", scipy: "scipy", statsmodels: "statsmodels", patsy: "patsy", matplotlib: "matplotlib", mpl_toolkits: "matplotlib", pylab: "matplotlib" };
  const GLOBALS = { np: "numpy", pd: "pandas", plt: "matplotlib", matplotlib: "matplotlib" };

  function withDeps(want) {
    if (want.has("statsmodels")) { want.add("scipy"); want.add("pandas"); }
    return PACKAGES.filter((name) => want.has(name));
  }

  function packagesFor(code) {
    const want = new Set(["numpy"]);
    for (const m of code.replace(/#[^\n]*/g, "").matchAll(/(?:^|[;:])[ \t]*(?:import[ \t]+([^\n;]+)|from[ \t]+([A-Za-z_]\w*)[\w.]*[ \t]+import\b)/gm)) {
      for (const name of m[1] ? m[1].split(",").map((part) => part.trim().split(/[\s.]/)[0]) : [m[2]]) if (MODULES[name]) want.add(MODULES[name]);
    }
    for (const m of code.matchAll(/(?:^|[^\w.])(np|pd|plt|matplotlib)\./gm)) want.add(GLOBALS[m[1]]);
    return withDeps(want);
  }
  const label = (names) => names.map((name) => LABELS[name]).join(" · ");

  let pyodide = null, booting = null;
  const ready = new Set(), settingUp = new Map();

  const escHtml = (s) => s.replace(/[&<>]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m]));

  const KW = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(" "));
  const BUILTIN = new Set("print range len int float str list dict set tuple bool sum abs min max round sorted enumerate zip map filter open super self np pd sm smf plt scipy stats".split(" "));

  function highlight(src) {
    let out = "", i = 0; const n = src.length;
    while (i < n) {
      const c = src[i];
      if (c === "#") { let j = i; while (j < n && src[j] !== "\n") j++; out += '<span class="tk-c">' + escHtml(src.slice(i, j)) + "</span>"; i = j; continue; }
      if (c === '"' || c === "'") {
        const triple = src.substr(i, 3) === c + c + c;
        const q = triple ? c + c + c : c;
        let j = i + q.length;
        while (j < n) { if (src[j] === "\\") { j += 2; continue; } if (src.substr(j, q.length) === q) { j += q.length; break; } j++; }
        out += '<span class="tk-s">' + escHtml(src.slice(i, j)) + "</span>"; i = j; continue;
      }
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] || ""))) {
        let j = i + 1; while (j < n && /[0-9_.]/.test(src[j])) j++;
        if (/[eE]/.test(src[j] || "")) { j++; if (/[+\-]/.test(src[j] || "")) j++; while (j < n && /[0-9]/.test(src[j])) j++; }
        out += '<span class="tk-n">' + escHtml(src.slice(i, j)) + "</span>"; i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let j = i; while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
        const w = src.slice(i, j);
        const after = src[j] === "(" ? "fn" : "";
        if (KW.has(w)) out += '<span class="tk-k">' + w + "</span>";
        else if (BUILTIN.has(w)) out += '<span class="tk-b">' + w + "</span>";
        else if (after === "fn") out += '<span class="tk-f">' + w + "</span>";
        else out += escHtml(w);
        i = j; continue;
      }
      out += escHtml(c); i++;
    }
    return out;
  }

  function sig(v) { return parseFloat(v) < 0.05 ? "sig" : "insig"; }
  function colorize(text) {
    return escHtml(text).split("\n").map((line) => {

      const m = line.match(/^(\s*\S.*?\s+)(-?\d+\.\d+)(\s+)(-?\d+\.\d+)(\s+)(-?\d+\.\d+)(\s+)(\d+\.\d+)(\s+)(-?\d+\.\d+)(\s+)(-?\d+\.\d+)(\s*)$/);
      if (m) {
        const cls = sig(m[8]);
        const row = m[1] + m[2] + m[3] + m[4] + m[5] + m[6] + m[7] +
          '<span class="' + cls + '">' + m[8] + "</span>" + m[9] + m[10] + m[11] + m[12] + m[13];

        return cls === "sig" ? '<span class="sigrow">' + row + "</span>" : row;
      }
      return line
        .replace(/(Prob[^:]*:\s*)([0-9.]+(?:[eE][+-]?\d+)?)/g, (_, a, b) => a + '<span class="' + sig(b) + '">' + b + "</span>")
        .replace(/\b(p(?:[-\s]?value)?\s*[=:]\s*)([0-9.]+(?:[eE][+-]?\d+)?)/gi, (_, a, b) => a + '<span class="' + sig(b) + '">' + b + "</span>");
    }).join("\n");
  }

  let seat = null, clock = 0;
  function bootEl() {
    let b = document.getElementById("labBoot");
    if (!b) {
      b = document.createElement("div"); b.id = "labBoot"; b.className = "boot";
      b.setAttribute("role", "status");
      b.innerHTML = '<span class="boot__txt"></span>';
    }
    const host = seat && seat.isConnected ? seat : document.body;
    if (b.parentNode !== host) host.appendChild(b);
    return b;
  }
  const boot = (m) => {
    const b = bootEl();
    if (!b.classList.contains("show")) {
      const from = Date.now(), tell = () => { b.dataset.s = Math.round((Date.now() - from) / 1000) + " s"; };
      clearInterval(clock); tell(); clock = setInterval(tell, 1000);
    }
    b.querySelector(".boot__txt").textContent = m; b.classList.add("show");
  };
  const bootDone = () => { clearInterval(clock); const b = document.getElementById("labBoot"); if (b) b.classList.remove("show"); };

  const loads = new Map();
  let running = 0;
  function show() {
    const last = Array.from(loads.values()).pop();
    if (last) boot(last);
    else if (running) boot("Running…");
    else bootDone();
  }
  function track() {
    const token = {};
    return {
      say(text) { loads.delete(token); loads.set(token, text); show(); },
      end() { loads.delete(token); },
    };
  }

  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("load " + src)); document.head.appendChild(s); });
  }

  async function getPyodide(packages = ["numpy"], t) {
    if (pyodide) return pyodide;
    const own = !t;
    if (own) t = track();
    t.say("Loading Python · " + label(packages) + "…");
    try {
      if (!booting) {
        booting = (async () => {
          try {
            if (!window.loadPyodide) await loadScript(CDN + "pyodide.js");
            pyodide = await window.loadPyodide({ indexURL: CDN, packages });
            return pyodide;
          } catch (e) { boot("Could not load the Python runtime — check your connection."); setTimeout(show, 4000); booting = null; throw e; }
        })();
      }
      return await booting;
    } finally {
      if (own) { t.end(); if (pyodide) show(); }
    }
  }

  function setUp(py, name) {
    if (!settingUp.has(name)) {
      settingUp.set(name, py.runPythonAsync(SETUP[name]).then(() => { ready.add(name); }, (e) => { settingUp.delete(name); throw e; }));
    }
    return settingUp.get(name);
  }

  async function prepare(py, packages, say) {
    const missing = packages.filter((name) => !(name in py.loadedPackages));
    if (missing.length) { say("Loading " + label(missing) + "…"); await py.loadPackage(missing); }
    const setup = packages.filter((name) => SETUP[name] && !ready.has(name));
    if (setup.length) say("Warming up " + label(setup) + "…");
    for (const name of setup) await setUp(py, name);
    return missing.length > 0 || setup.length > 0;
  }

  const unset = (name, py) => !(name in py.loadedPackages) || (SETUP[name] && !ready.has(name));

  function imported(py, code) {
    try {
      const finder = py.pyimport("pyodide.code");
      try {
        const found = finder.find_imports(code);
        try { return Array.from(found.toJs()); } finally { found.destroy(); }
      } finally { finder.destroy(); }
    } catch { return []; }
  }

  function neededBy(error, code, py) {
    const text = String((error && error.message) || error);
    const m = text.match(/No module named '([A-Za-z_]\w*)|Missing optional dependency '([A-Za-z_]\w*)'|\b(matplotlib) is required for plotting|NameError: name '(np|pd|plt|matplotlib)' is not defined/);
    const first = m && (MODULES[m[1] || m[2] || m[3]] || GLOBALS[m[4]]);
    if (!first || !unset(first, py)) return [];
    const want = new Set([first]);
    for (const name of imported(py, code)) if (MODULES[name]) want.add(MODULES[name]);
    return withDeps(want).filter((name) => unset(name, py));
  }

  function estimates(text) {
    const rows = [];
    let level = 0;
    for (const line of String(text).split("\n")) {
      const head = line.match(/\bcoef\s+std err\b.*\[0\.(\d+)\s+0\.(\d+)\]/);
      if (head) { level = Math.round((Number("0." + head[2]) - Number("0." + head[1])) * 1000) / 10; continue; }
      if (!level) continue;
      if (/^={5,}/.test(line)) { level = 0; continue; }
      const m = line.match(/^\s*(\S.*?)\s+(-?\d[\d.]*(?:e[-+]?\d+)?)\s+(\d[\d.]*(?:e[-+]?\d+)?)\s+(-?\d[\d.]*(?:e[-+]?\d+)?)\s+(\d[\d.]*)\s+(-?\d[\d.]*(?:e[-+]?\d+)?)\s+(-?\d[\d.]*(?:e[-+]?\d+)?)\s*$/i);
      if (!m) continue;
      const [coef, se, t, p, lo, hi] = m.slice(2).map(Number);
      if ([coef, se, t, p, lo, hi].every(Number.isFinite) && lo <= hi) rows.push({ name: m[1], said: m[2], coef, se, t, p, lo, hi, lows: m[6], highs: m[7], level });
    }
    return rows;
  }

  const minus = (text) => text.replace(/-/g, "\u2212");
  function estimateBox(rows) {
    const lo = Math.min(0, ...rows.map((row) => row.lo)), hi = Math.max(0, ...rows.map((row) => row.hi)), pad = (hi - lo || 1) * 0.04;
    const at = (v) => (100 * (v - lo + pad) / (hi - lo + 2 * pad)).toFixed(2) + "%";
    const box = document.createElement("div"); box.className = "est";
    const list = document.createElement("ul");
    for (const row of rows) {
      const item = document.createElement("li"), open = row.lo <= 0 && row.hi >= 0;
      if (open) item.className = "is-open";
      const name = document.createElement("span"), track = document.createElement("i"), beam = document.createElement("b"), dot = document.createElement("u"), value = document.createElement("span"), reach = document.createElement("small");
      name.className = "est__name"; name.textContent = row.name;
      track.setAttribute("aria-hidden", "true"); track.style.setProperty("--zero", at(0));
      beam.style.left = at(row.lo); beam.style.width = `calc(${at(row.hi)} - ${at(row.lo)})`; dot.style.left = at(row.coef);
      track.append(beam, dot);
      value.className = "est__value"; value.textContent = minus(row.said);
      reach.textContent = `${minus(row.lows)} to ${minus(row.highs)}`;
      value.append(reach);
      item.append(name, track, value);
      list.append(item);
    }
    const note = document.createElement("p"); note.className = "est__note";
    note.textContent = `Each line is a ${rows[0].level}% interval. The upright line is zero.`;
    box.append(list, note);
    return box;
  }

  const breath = () => new Promise((done) => {
    const late = setTimeout(done, 80);
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(late); done(); }));
  });

  const REASONS = [
    [/^NameError: name '(\w+)'/, (m) => `Python does not know ${m[1]}. Set it on an earlier line, spelled the same.`],
    [/^(?:Indentation|Tab)Error/, () => "The spaces at the start of this line do not fit its block."],
    [/^SyntaxError/, () => "Python cannot read this line. Look for a missing bracket, quote or comma."],
    [/^ModuleNotFoundError: No module named '([\w.]+)'/, (m) => `This page has no package named ${m[1]}.`],
    [/^ZeroDivisionError/, () => "Something on this line is divided by zero."],
    [/^AttributeError: '?([\w.]+)'? object has no attribute '(\w+)'/, (m) => `A ${m[1]} has no ${m[2]}. Check the word after the dot.`],
    [/^AttributeError: module '([\w.]+)' has no attribute '(\w+)'/, (m) => `${m[1]} has no ${m[2]}. Check the word after the dot.`],
    [/^ValueError: .*(?:broadcast|shapes|aligned|mismatch|same length|must match)/i, () => "The arrays on this line have lengths that do not match."],
    [/^(?:numpy\.linalg\.)?LinAlgError/, () => "This matrix has no inverse. Two columns may say the same thing."],
    [/^IndexError/, () => "This line asks for a position that does not exist."],
    [/^KeyError: '?([^']*)'?/, (m) => `There is no column or key named ${m[1]}.`],
    [/^TypeError/, () => "Two things on this line do not fit together."],
    [/^AssertionError/, () => "The check says the value is not right yet."],
  ];
  function explain(message, code, own = Infinity) {
    const text = String(message || "").replace(/\s+$/, ""), rows = text.split("\n");
    const last = (rows.filter((row) => /^[A-Za-z_][\w.]*(?:Error|Exception|Warning|Interrupt|Exit)\b/.test(row)).pop() || rows[rows.length - 1] || "").trim();
    const kind = (last.match(/^[\w.]+/) || ["Error"])[0].split(".").pop();
    let line = 0;
    for (const m of text.matchAll(/File "<exec>", line (\d+)/g)) line = Number(m[1]);
    const mine = line > 0 && line <= own;
    const source = String(code).split("\n"), open = source.slice(0, Number.isFinite(own) ? own : undefined).findIndex((row) => /(?:^|=|\breturn)\s*\.\.\.\s*(?:#.*)?$/.test(row)) + 1;
    if (open) return { kind, last, line: open, say: "This line still holds three dots. Put your own calculation there.", text };
    const reason = REASONS.find(([re]) => re.test(last));
    return { kind, last, line: mine ? line : 0, say: reason ? reason[1](last.match(reason[0])) : last.replace(/^[\w.]+:\s*/, ""), text };
  }

  function errorBox(found, code) {
    const box = document.createElement("div"); box.className = "err";
    const put = (tag, cls, text, host = box) => { const n = document.createElement(tag); n.className = cls; n.textContent = text; host.appendChild(n); return n; };
    put("p", "err__what", found.kind + (found.line ? ` on line ${found.line}` : ""));
    if (found.line) put("code", "err__line", String(code).split("\n")[found.line - 1].trim());
    put("p", "err__say", found.say);
    if (found.text && found.text !== found.say) {
      const more = document.createElement("details"); more.className = "err__all";
      put("summary", "", "The full message", more); put("pre", "", found.text, more); box.appendChild(more);
    }
    return box;
  }

  function told(stream, text) {
    stream.innerHTML = colorize(text.replace(/\n+$/, ""));
    stream.classList.toggle("is-table", /={20,}/.test(text));
    const found = estimates(text);
    if (found.length) stream.before(estimateBox(found));
    snug(stream);
  }
  function tell(out, text) {
    const stream = document.createElement("span"); stream.className = "cell__stream";
    out.replaceChildren(stream);
    told(stream, text);
  }
  function snug(stream) {
    if (!stream || !stream.classList.contains("is-table")) return;
    stream.style.removeProperty("font-size");
    const need = stream.scrollWidth, have = stream.clientWidth, full = parseFloat(getComputedStyle(stream).fontSize) || 13;
    if (have && need > have) stream.style.fontSize = Math.max(11, Math.floor(10 * full * have / need) / 10 - 0.1).toFixed(1) + "px";
  }

  let way = null;
  function hush() { if (way) way(); }
  function lead(targets) {
    hush();
    const there = targets.filter((node) => node && node.isConnected && node.childElementCount && node.getClientRects().length), main = there.filter((node) => node.classList.contains("is-seated")), shown = main.length ? main : there, seen = (node) => { const r = node.getBoundingClientRect(); return r.top < innerHeight - 140 && r.bottom > 80; };
    if (!shown.length || shown.some(seen)) return;
    const go = document.createElement("button"), watch = new IntersectionObserver((list) => { if (list.some((entry) => entry.isIntersecting)) hush(); });
    go.type = "button"; go.className = "btn cell__way"; go.textContent = "See the result";
    way = () => { watch.disconnect(); go.remove(); way = null; };
    go.addEventListener("click", () => { shown[0].scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); hush(); });
    document.body.append(go); shown.forEach((node) => watch.observe(node));
  }

  async function run(asked, els) {
    const out = els.out, figs = els.figs, held = els.keep || els.stands, ask = typeof asked === "function" ? asked : () => asked;
    let code = ask();
    const stream = document.createElement("span"); stream.className = "cell__stream";
    if (!held) { out.textContent = ""; if (figs) figs.innerHTML = ""; out.appendChild(stream); }
    els.bad = 0;
    let buf = "";
    const write = (s) => { buf += s; stream.textContent = buf; };
    const settle = () => { if (!stream.isConnected || held) { out.textContent = ""; out.appendChild(stream); } };
    const bare = () => { if (figs && els.stands && !els.keep) { delete figs.dataset.first; figs.replaceChildren(); } };
    const fail = (found) => { settle(); els.bad = found.line || 0; out.appendChild(errorBox(found, code)); return false; };
    const absent = (say) => { if (els.lost) { els.lost(); return false; } return fail({ kind: "Python did not start", say, text: "" }); };
    const packages = packagesFor(code);
    const t = track();
    let holding = false;
    const hold = () => { if (!holding) { holding = true; running++; } };

    let py, busy = false, failure = "";
    try { py = await getPyodide(packages, t); }
    catch { t.end(); return absent("The Python runtime failed to load. Please retry."); }
    try { busy = await prepare(py, packages, t.say); }
    catch { failure = "The Python packages failed to load. Please retry."; }
    if (busy) hold();
    t.end(); show();
    if (failure) return absent(failure);
    code = ask();

    const text = (s) => write(s.endsWith("\n") ? s : s + "\n");
    py.setStdout({ batched: text }); py.setStderr({ batched: text });
    const print = () => {
      if (/\bend\s*=|\.write\(/.test(code) && typeof py.runPython === "function") { try { py.runPython("import sys; sys.stdout.flush(); sys.stderr.flush()"); } catch {} }
      settle(); told(stream, buf);
    };
    try {
      try { await py.runPythonAsync(code); }
      catch (e) {
        const names = neededBy(e, code, py);
        if (!names.length) throw e;
        hold(); await prepare(py, names, t.say); t.end(); show();
        if (ready.has("matplotlib")) await py.runPythonAsync('__import__("matplotlib.pyplot").pyplot.close("all")');
        buf = ""; stream.textContent = "";
        await py.runPythonAsync(code);
      }
      print();
      if (figs && ready.has("matplotlib")) {
        const wide = figs.clientWidth || (figs.parentElement && figs.parentElement.clientWidth) || 620;
        window.Lab.sheet = { width: Math.round(Math.min(wide, innerWidth < 2000 ? 1100 : 1440)), tall: innerHeight < 520 ? innerHeight - 150 : innerWidth < 2000 ? 520 : innerHeight - 420, ...els.sheet, warm: /\borange\b/i.test(els.said || "") };
        const proxy = await py.runPythonAsync("_grab_figs()");
        const arr = proxy.toJs(); proxy.destroy();
        renderFigs(figs, arr);
      } else bare();
      return true;
    } catch (e) {
      print(); bare();
      return fail(explain(e && e.message ? e.message : String(e), code, els.own));
    } finally { py.setStdout(); py.setStderr(); t.end(); if (holding) { running--; show(); } }
  }

  const DRAWN = new Set(["svg", "g", "path", "defs", "use", "text", "tspan", "clipPath", "rect", "image", "circle", "line", "polygon", "polyline", "marker"]);
  const TOKENS = { "#f3f5f9": "--label-1", "#8dbbff": "--ice", "#ffb35a": "--warn", "#3ddc9a": "--up", "#ff6f66": "--down", "#b9a3ff": "--s-purple", "#63d3d6": "--s-teal", "#9aa1b0": "--label-3", "#a4a9b4": "--label-2" };
  const inked = (text) => text.replace(/#[0-9a-f]{6}\b/gi, (hex) => { const name = TOKENS[hex.toLowerCase()]; return name ? `var(${name}, ${hex.toLowerCase()})` : hex; });
  const HREF = "http://www.w3.org/1999/xlink";
  let drawn = 0;

  const signs = (text) => String(text || "").replace(/ {2,}/g, "\u2003").replace(/ ?-> ?/g, " \u2192 ").replace(/<=/g, "\u2264").replace(/>=/g, "\u2265").replace(/!=/g, "\u2260").replace(/\+\/-/g, "\u00b1").replace(/(^|[\s=(,[])-(?=\d)/g, "$1\u2212");

  function vector(text) {
    const doc = new DOMParser().parseFromString(text, "image/svg+xml"), svg = doc.documentElement;
    if (!svg || svg.nodeName !== "svg" || doc.querySelector("parsererror")) return null;
    const mark = "f" + (++drawn) + "-", used = new Set();
    const nodes = [svg, ...svg.querySelectorAll("*")];
    for (const node of nodes) {
      if (!DRAWN.has(node.localName)) { node.remove(); continue; }
      for (const { name, value } of [...node.attributes]) {
        if (/^on/i.test(name)) node.removeAttribute(name);
        else if (name === "xlink:href" || name === "href") {
          if (value[0] === "#") { used.add(value.slice(1)); node.setAttributeNS(HREF, "xlink:href", "#" + mark + value.slice(1)); }
          else if (!/^data:image\/(?:png|jpeg);base64,/i.test(value)) node.removeAttribute(name);
        } else if (name === "clip-path" || /^marker-(?:start|mid|end)$/.test(name)) {
          const m = /^url\(#([\w-]+)\)$/.exec(value);
          if (m) { used.add(m[1]); node.setAttribute(name, `url(#${mark}${m[1]})`); } else node.removeAttribute(name);
        } else if (name === "style") {
          if (/url\(|expression|import/i.test(value)) { node.removeAttribute(name); continue; }
          const size = /font:[^;]*?([\d.]+)px[^;]*/.exec(value);
          node.setAttribute(name, inked(size ? value.replace(/font:[^;]*/, `font-size: ${size[1]}px`) : value));
        }
      }
    }
    for (const node of [svg, ...svg.querySelectorAll("[id]")]) {
      const id = node.getAttribute("id");
      if (id && used.has(id)) node.setAttribute("id", mark + id); else node.removeAttribute("id");
    }
    for (const node of svg.querySelectorAll("text, tspan")) if (!node.childElementCount) { const said = signs(node.textContent); if (said !== node.textContent) node.textContent = said; }
    const live = document.importNode(svg, true);
    for (const name of ["width", "height", "version", "style", "font-family"]) live.removeAttribute(name);
    live.setAttribute("class", "plot__svg");
    return live;
  }

  function figure(item) {
    const box = document.createElement("figure"); box.className = "plot";
    const picture = (src) => { const img = document.createElement("img"); img.className = "plot__svg"; img.alt = "Model output figure"; img.src = "data:image/png;base64," + src; return img; };
    let made = null;
    if (typeof item === "string" && item[0] === "{") { try { made = JSON.parse(item); } catch { made = null; } }
    if (!made) { box.append(picture(String(item))); return box; }
    const svg = vector(made.svg);
    if (!svg) return null;
    for (const key of ["title", "x", "y"]) if (made[key]) made[key] = signs(made[key]);
    made.keys = made.keys.map(([name, ...rest]) => [signs(name), ...rest]);
    if (made.title || made.keys.length) {
      const cap = document.createElement("figcaption"); cap.className = "plot__cap";
      if (made.title) { const p = document.createElement("p"); p.className = "plot__title"; p.textContent = made.title; cap.append(p); }
      if (made.keys.length) {
        const row = document.createElement("p"); row.className = "plot__keys";
        for (const [name, kind, hex] of made.keys) {
          const key = document.createElement("span"); key.className = "plot__key is-" + kind; key.style.setProperty("--tone", inked(hex)); key.textContent = name; row.append(key);
        }
        cap.append(row);
      }
      box.append(cap);
    }
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", ["Model output figure", made.title, made.x && "across: " + made.x, made.y && "up: " + made.y, made.keys.length && "shown: " + made.keys.map((key) => key[0]).join(", ")].filter(Boolean).join(". "));
    box.append(svg);
    return box;
  }

  function renderFigs(figs, arr, { still = false } = {}) {
    const live = figs.classList && figs.classList.contains("stage__figs--live");
    const made = arr.map(figure).filter(Boolean);
    if (still) { figs.replaceChildren(...made); return; }
    if (figs.dataset) delete figs.dataset.first;
    if (live && made.length === 1 && window.FX && window.FX.swap) { window.FX.swap(figs, made[0]); return; }
    figs.replaceChildren(...made);
    if (!live && window.FX && window.FX.reveal) made.forEach((box, k) => window.FX.reveal(box, { stagger: k }));
  }

  const stored = new Map();
  function fetched(url) {
    if (!stored.has(url)) {
      const got = fetch(url, { signal: AbortSignal.timeout?.(20000) }).then((answer) => { if (!answer.ok) throw new Error(`first-result-${answer.status}`); return answer.text(); });
      stored.set(url, got); got.catch(() => stored.delete(url));
    }
    return stored.get(url);
  }
  const room = (sheet) => ({ width: sheet[0], tall: sheet[2] });
  function sheetFor(sheets, wide, above) {
    const have = Math.max(1, innerHeight < 520 ? Math.min(wide, (innerHeight - 150) * 1.5) : wide), flat = (sheet) => sheet[1] / sheet[0], ends = (sheet) => (above === null ? 0 : above + wide * flat(sheet));
    const cost = (sheet) => Math.abs(Math.log(sheet[0] / have)) - flat(sheet) / 2 + (ends(sheet) > innerHeight - 140 ? 0.2 : 0) + (ends(sheet) > innerHeight - 84 ? ends(sheet) : 0);
    return sheets.reduce((best, sheet) => (cost(sheet) < cost(best) ? sheet : best));
  }
  function stand(figs, first, from) {
    const draw = (svg, more = {}) => JSON.stringify({ title: first.title || "", keys: first.keys || [], x: first.x || "", y: first.y || "", ...more, svg });
    const seat = (sheet) => renderFigs(figs, [draw(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet[0]} ${sheet[1]}"></svg>`)], { still: true });
    figs.classList.add("is-seated"); seat(first.sheets[0]);
    const fills = innerWidth >= 1000 && figs.classList.contains("stage__figs--live"), above = fills ? figs.querySelector(".plot__svg").getBoundingClientRect().top + scrollY : null;
    const sheet = sheetFor(first.sheets, figs.clientWidth || (figs.parentElement && figs.parentElement.clientWidth) || 620, above), at = from + first.file + "-" + sheet[0], mine = () => figs.isConnected && figs.dataset.first === at;
    figs.dataset.first = at; seat(sheet);
    const rest = fetched(at + ".svg");
    const shown = rest.then((svg) => { if (mine()) renderFigs(figs, [draw(svg)], { still: true }); return true; }, () => { if (mine() && figs.firstElementChild) figs.firstElementChild.classList.add("is-missing"); return false; });
    return { sheet: room(sheet), shown, rest, at, draw };
  }
  const near = (list, value) => list.reduce((best, one, i) => (Math.abs(one - value) < Math.abs(list[best] - value) ? i : best), 0);
  async function pictures(standing, first) {
    const [rest, text] = await Promise.all([standing.rest, fetched(standing.at + ".json")]), all = JSON.parse(text), lines = rest.split("\n");
    const svg = (k) => (k < 0 ? rest : all.pics[k].map((op) => (typeof op === "string" ? op : lines.slice(op[0], op[1]).join("\n"))).join("\n"));
    return (params, j, value) => {
      const mine = all.at.flatMap(([on], k) => (on === j ? [k] : [])), spots = [params[j].value, ...mine.map((k) => all.at[k][1])], i = near(spots, value), k = i ? mine[i - 1] : -1;
      return { k, value: spots[i], out: k < 0 ? first.out : all.out[k], picture: () => standing.draw(svg(k), k >= 0 && all.said[k] ? { title: "", keys: [], x: "", y: "", ...all.said[k] } : {}) };
    };
  }

  let unseated = [];
  const later = (go) => { unseated.push(go); };
  const seated = () => { const list = unseated; unseated = []; list.forEach((go) => go()); };

  function lined(src) {
    let open = "";
    return highlight(src).split("\n").map((part) => {
      const from = open, last = part.lastIndexOf("<span"), end = part.lastIndexOf("</span>");
      if (last > end) open = part.slice(last, part.indexOf(">", last) + 1); else if (end >= 0) open = "";
      return `<span class="ln">${from}${part}${open ? "</span>" : ""}</span>`;
    }).join("");
  }

  function edit(editor, paint) {
    const type = (text) => { if (!document.execCommand || !document.execCommand("insertText", false, text)) { editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, "end"); paint(); } };
    let free = false;
    editor.addEventListener("blur", () => { free = false; });
    return (e) => {
      if (e.key === "Escape") { free = true; return; }
      const from = editor.selectionStart, to = editor.selectionEnd, text = editor.value, head = text.lastIndexOf("\n", from - 1) + 1;
      if (e.key === "Tab" && !free) {
        const span = text.slice(head, to), rows = span.split("\n");
        if (e.shiftKey || rows.length > 1) {
          if (e.shiftKey && !rows.some((row) => /^ {1,4}/.test(row))) return;
          e.preventDefault();
          const moved = rows.map((row) => (e.shiftKey ? row.replace(/^ {1,4}/, "") : row ? "    " + row : row)).join("\n");
          editor.setSelectionRange(head, to); type(moved);
          if (rows.length > 1) editor.setSelectionRange(head, head + moved.length); else editor.setSelectionRange(Math.max(head, from - span.length + moved.length), Math.max(head, to - span.length + moved.length));
        } else { e.preventDefault(); type("    "); }
      } else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.isComposing) {
        const row = text.slice(head, from), pad = (row.match(/^ */) || [""])[0] + (/:\s*(?:#.*)?$/.test(row) ? "    " : "");
        if (pad) { e.preventDefault(); type("\n" + pad); }
      } else if (e.key.length === 1 || e.key === "Tab") free = false;
    };
  }

  function makeCell({ code = "", title = "python", onRun, onResult, prepareCode, said = "", figsEl = null, outEl = null, first = null, from = "", waits = false, onLook = null } = {}) {
    const cell = document.createElement("div"); cell.className = "cell";
    const bar = document.createElement("div"); bar.className = "cell__bar";
    bar.innerHTML = '<span class="cell__title"></span><span class="cell__hint" aria-hidden="true"></span><button class="cell__reset" type="button">Reset</button><button class="cell__run btn" type="button">Run</button>';
    bar.querySelector(".cell__title").textContent = title;
    bar.querySelector(".cell__hint").textContent = (/Mac|iP(?:hone|ad)/.test(navigator.platform || "") ? "\u2318" : "Ctrl") + " Enter";

    const initial = code.replace(/^\n/, "").replace(/\n+$/, "");
    const wrap = document.createElement("div"); wrap.className = "cell__editwrap";
    const pre = document.createElement("pre"); pre.className = "cell__hl"; pre.setAttribute("aria-hidden", "true");
    const editor = document.createElement("textarea"); editor.className = "cell__editor"; editor.spellcheck = false;
    editor.setAttribute("aria-label", "Python editor: " + title);
    editor.setAttribute("aria-description", "Escape, then Tab, leaves the editor.");
    editor.setAttribute("autocapitalize", "none"); editor.setAttribute("autocorrect", "off"); editor.autocomplete = "off";
    editor.value = initial;
    editor.rows = 1;
    const paint = () => { pre.innerHTML = lined(editor.value); };
    editor.addEventListener("input", paint);
    paint();
    wrap.append(pre, editor);

    const line = document.createElement("div"); line.className = "cell__light"; line.innerHTML = '<i aria-hidden="true"></i>';
    const out = outEl || document.createElement("div"); out.classList.add("cell__out");
    const figs = figsEl || document.createElement("div");
    const spokenEl = document.createElement("p"); spokenEl.className = "visually-hidden"; spokenEl.setAttribute("role", "status");
    cell.append(bar, wrap, line, spokenEl); if (!outEl) cell.append(out);
    if (!figsEl) { figs.className = "cell__figs"; cell.append(figs); }

    let sheet = null, stands = false, known = !waits;
    const says = (text) => { const note = document.createElement("p"); note.className = "cell__first"; note.textContent = text; return note; };
    const before = () => {
      if (!first) return;
      const stream = document.createElement("span");
      stream.className = "cell__stream"; stands = known = true;
      out.replaceChildren(says("The result, worked out before you came. Run makes it yours."), stream);
      if (first.out) told(stream, first.out);
      if (first.text) { stream.style.cssText = "display:block;min-height:" + first.rows + "lh"; fetched(from + first.text + ".txt").then((text) => { if (stream.isConnected) { stream.style.cssText = ""; told(stream, text); } }).catch(() => { stream.style.cssText = ""; if (!first.sheets && stream.isConnected) out.replaceChildren(); }); }
      if (first.sheets) sheet = stand(figs, first, from).sheet;
      snug(stream);
    };
    const look = () => { if (!first || stands) return; before(); if (onLook) onLook(); lead([figs, out]); };
    const lost = () => { look(); out.querySelectorAll(".cell__first").forEach((note) => note.remove()); out.prepend(says("Python did not load. This result was worked out before you came.")); };
    if (first && !waits) later(before);

    const runBtn = bar.querySelector(".cell__run");
    const resetBtn = bar.querySelector(".cell__reset");
    async function doRun() {
      if (runBtn.disabled) return;
      const refocus = document.activeElement === runBtn;
      hush();
      runBtn.disabled = true; runBtn.textContent = "Running…"; runBtn.setAttribute("aria-busy", "true");
      cell.classList.add("is-running"); cell.classList.remove("is-ran");
      const place = line.getBoundingClientRect(); seat = place.top > 0 && place.bottom < innerHeight - 96 ? line : null;
      spokenEl.textContent = "";
      const submitted = editor.value;
      const executable = typeof prepareCode === "function" ? prepareCode(submitted) : submitted;
      if (submitted === initial) look();
      await breath();
      const els = { out, figs, said, own: submitted.split("\n").length, sheet, stands, ...(first ? { lost } : {}) };
      const ok = await run(executable, els);
      cell.classList.remove("is-running"); cell.classList.add("is-ran");
      runBtn.textContent = "Run"; runBtn.disabled = false; runBtn.removeAttribute("aria-busy");
      if (els.bad && pre.children[els.bad - 1]) pre.children[els.bad - 1].classList.add("is-bad");
      if (refocus && document.activeElement === document.body) runBtn.focus();
      lead([figs, out]);
      if (ok && !out.textContent.trim() && !(figs.children && figs.children.length)) out.append(says("It ran, and printed nothing. Put print( ) around what you want to see."));
      spokenEl.textContent = ok ? "The code ran." : "The code stopped. " + ((out.querySelector(".err__what") || {}).textContent || "");
      if (ok) {
        known = true;
        if (window.FX && window.FX.landed) window.FX.landed((figs && figs.children && figs.children.length) ? figs : out);
        if (typeof onRun === "function") onRun(runBtn);
      }
      if (typeof onResult === "function") onResult(ok, runBtn, out);
    }
    runBtn.addEventListener("click", doRun);
    resetBtn.addEventListener("click", () => { editor.value = initial; paint(); out.textContent = ""; figs.innerHTML = ""; cell.classList.remove("is-ran"); if (known) before(); });
    const typed = edit(editor, paint);
    editor.addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); doRun(); } else typed(e); });

    return { el: cell, run: doRun, look, getCode: () => editor.value };
  }

  window.Lab = { run, makeCell, breath, hush, snug, explain, estimates, seat: (host) => { seat = host; }, ready: getPyodide, packagesFor, highlight, colorize, listing: lined, renderFigs, tell, stand, pictures, later, seated, setup: SETUP, sheet: { width: 620, warm: false }, version: PYODIDE_VERSION };
})();
