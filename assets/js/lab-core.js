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
_INK2, _HAIR, _GRID = "#a4a9b4", (0.878, 0.902, 0.953, 0.2), (0.878, 0.902, 0.953, 0.075)
_NAMED = {
    "#da9100": _ICE, "#c9c6ac": _WHITE, "#af983f": _AMBER, "#6f6b57": _GREY, "#8a8a8a": _GREY, "#888888": _GREY,
    "#4f8fba": _TEAL, "#3b6ea5": _TEAL, "#5a7d9a": _TEAL, "#8888aa": _VIOLET, "#8fa3b0": _GREY, "#1f6feb": _TEAL,
    "#2b2b2b": _GREY, "#000000": _WHITE, "#ff0000": _DOWN, "#008000": _UP, "#0000ff": _ICE,
}
_WARM = {**_NAMED, "#da9100": _AMBER, "#af983f": _ICE}

plt.rcParams.update({
    "figure.facecolor": "none", "axes.facecolor": "none", "savefig.facecolor": "none", "savefig.edgecolor": "none",
    "text.color": _WHITE, "axes.labelcolor": _INK2, "axes.titlecolor": _WHITE, "xtick.color": _INK2, "ytick.color": _INK2,
    "axes.edgecolor": _HAIR, "axes.linewidth": 1, "axes.axisbelow": True,
    "axes.grid": True, "axes.grid.axis": "y", "grid.color": _GRID, "grid.linewidth": 1, "grid.linestyle": "-",
    "axes.spines.top": False, "axes.spines.right": False, "axes.spines.left": False,
    "xtick.major.size": 0, "ytick.major.size": 0, "xtick.minor.size": 0, "ytick.minor.size": 0, "xtick.major.pad": 9, "ytick.major.pad": 9,
    "font.family": "sans-serif", "font.sans-serif": ["DejaVu Sans"], "mathtext.fontset": "dejavusans",
    "font.size": 12, "axes.titlesize": 13, "axes.labelsize": 12, "xtick.labelsize": 12, "ytick.labelsize": 12, "legend.fontsize": 12,
    "axes.titlelocation": "left", "axes.titleweight": "normal", "axes.titlepad": 14,
    "axes.unicode_minus": True, "axes.formatter.use_mathtext": False,
    "legend.frameon": False, "legend.handlelength": 1.4, "legend.borderaxespad": 0.2,
    "figure.dpi": 72, "savefig.dpi": 72, "figure.figsize": (7.0, 4.2), "svg.fonttype": "none",
    "lines.linewidth": 2, "lines.markersize": 5, "lines.solid_capstyle": "round", "patch.linewidth": 0,
    "axes.prop_cycle": matplotlib.cycler(color=[_ICE, _WHITE, _AMBER, _VIOLET, _TEAL, _UP, _DOWN, _GREY]),
})

def _room():
    try:
        import js
        sheet = js.Lab.sheet
        return max(260.0, float(sheet.width)), bool(sheet.warm)
    except Exception:
        return 620.0, False

def _lit(color, table):
    r, g, b, a = _mc.to_rgba(color)
    key = _mc.to_hex((r, g, b))
    if key in table:
        return _mc.to_rgba(table[key], a)
    if 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3:
        return (r, g, b, a)
    h, light, s = _hue.rgb_to_hls(r, g, b)
    if s < 0.2:
        return _mc.to_rgba(_GREY, a)
    h *= 360
    tone = _DOWN if h < 18 or h >= 338 else _AMBER if h < 68 else _UP if h < 168 else _TEAL if h < 200 else _ICE if h < 256 else _VIOLET
    return _mc.to_rgba(tone, a)

def _dress(o, table):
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
                getattr(o, "set_" + part)([_lit(c, table) for c in held])
    elif isinstance(o, _Text):
        o.set_color(_lit(o.get_color(), table))
        if o.get_size() < 11:
            o.set_size(11)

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
        ax.xaxis.set_label_coords(1, -0.02)
        ax.xaxis.label.set(ha="right", va="top")
        ax.xaxis.labelpad = 0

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
    table = _WARM if warm else _NAMED
    wide, high = f.get_size_inches()
    for o in f.findobj():
        _dress(o, table)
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
    H = rows * 210 if rows > 1 else max(236.0, min(W * high / wide, 520.0))
    f.set_size_inches(W / 72, H / 72)
    f.tight_layout(pad=0.35, h_pad=2.2, w_pad=2.4)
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

  function bootEl() {
    let b = document.getElementById("labBoot");
    if (!b) {
      b = document.createElement("div"); b.id = "labBoot"; b.className = "boot";
      b.setAttribute("role", "status");
      b.innerHTML = '<span class="boot__spin" aria-hidden="true"></span><span class="boot__txt"></span>';
      document.body.appendChild(b);
    }
    return b;
  }
  const boot = (m) => { const b = bootEl(); b.querySelector(".boot__txt").textContent = m; b.classList.add("show"); };
  const bootDone = () => { const b = document.getElementById("labBoot"); if (b) b.classList.remove("show"); };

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

  async function run(code, els) {
    const out = els.out, figs = els.figs;
    out.textContent = ""; if (figs) figs.innerHTML = "";
    const stream = document.createElement("span"); out.appendChild(stream);
    let buf = "";
    const write = (s) => { buf += s; stream.textContent = buf; out.scrollTop = out.scrollHeight; };
    const fail = (text) => { const er = document.createElement("span"); er.className = "err"; er.textContent = text; out.appendChild(er); return false; };
    const packages = packagesFor(code);
    const t = track();
    let holding = false;
    const hold = () => { if (!holding) { holding = true; running++; } };

    let py, busy = false, failure = "";
    try { py = await getPyodide(packages, t); }
    catch { t.end(); return fail("The Python runtime failed to load. Please retry."); }
    try { busy = await prepare(py, packages, t.say); }
    catch { failure = "The Python packages failed to load. Please retry."; }
    if (busy) hold();
    t.end(); show();
    if (failure) return fail(failure);

    py.setStdout({ batched: write }); py.setStderr({ batched: write });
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
      stream.innerHTML = colorize(buf);
      if (window.FX && window.FX.ignite) window.FX.ignite(stream);
      if (figs && ready.has("matplotlib")) {
        const proxy = await py.runPythonAsync("_grab_figs()");
        const arr = proxy.toJs(); proxy.destroy();
        renderFigs(figs, arr);
      }
      return true;
    } catch (e) {
      stream.innerHTML = colorize(buf);
      if (window.FX && window.FX.ignite) window.FX.ignite(stream);
      return fail((buf ? "\n" : "") + (e && e.message ? e.message : String(e)));
    } finally { py.setStdout(); py.setStderr(); t.end(); if (holding) { running--; show(); } }
  }

  const DRAWN = new Set(["svg", "g", "path", "defs", "use", "text", "tspan", "clipPath", "rect", "image", "circle", "line", "polygon", "polyline"]);
  const TOKENS = { "#f3f5f9": "--label-1", "#8dbbff": "--ice", "#ffb35a": "--warn", "#3ddc9a": "--up", "#ff6f66": "--down", "#b9a3ff": "--violet", "#63d3d6": "--teal", "#9aa1b0": "--label-3", "#a4a9b4": "--label-2" };
  const inked = (text) => text.replace(/#[0-9a-f]{6}\b/gi, (hex) => { const name = TOKENS[hex.toLowerCase()]; return name ? `var(${name}, ${hex.toLowerCase()})` : hex; });
  const HREF = "http://www.w3.org/1999/xlink";
  let drawn = 0;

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
        } else if (name === "clip-path") {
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
    const live = document.importNode(svg, true);
    live.removeAttribute("width"); live.removeAttribute("height"); live.removeAttribute("version");
    live.setAttribute("class", "fig__plot");
    return live;
  }

  function figure(item) {
    const box = document.createElement("figure"); box.className = "fig";
    const picture = (src) => { const img = document.createElement("img"); img.className = "fig__plot"; img.alt = "Model output figure"; img.src = "data:image/png;base64," + src; return img; };
    let made = null;
    if (typeof item === "string" && item[0] === "{") { try { made = JSON.parse(item); } catch { made = null; } }
    if (!made) { box.append(picture(String(item))); return box; }
    const svg = vector(made.svg);
    if (!svg) return null;
    if (made.title || made.keys.length) {
      const cap = document.createElement("figcaption"); cap.className = "fig__cap";
      if (made.title) { const p = document.createElement("p"); p.className = "fig__title"; p.textContent = made.title; cap.append(p); }
      if (made.keys.length) {
        const row = document.createElement("p"); row.className = "fig__keys";
        for (const [name, kind, hex] of made.keys) {
          const key = document.createElement("span"); key.className = "fig__key is-" + kind; key.style.setProperty("--tone", inked(hex)); key.textContent = name; row.append(key);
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

  function renderFigs(figs, arr) {
    const live = figs.classList && figs.classList.contains("stage__figs--live");
    const made = arr.map(figure).filter(Boolean);
    if (live && made.length === 1 && window.FX && window.FX.swap) { window.FX.swap(figs, made[0]); return; }
    figs.replaceChildren(...made);
    if (!live && window.FX && window.FX.reveal) made.forEach((box, k) => window.FX.reveal(box, { stagger: k }));
  }

  function makeCell({ code = "", title = "python", onRun, onResult, prepareCode, figsEl = null } = {}) {
    const cell = document.createElement("div"); cell.className = "cell";
    const bar = document.createElement("div"); bar.className = "cell__bar";
    bar.innerHTML = '<span class="cell__dot"></span><span class="cell__title"></span>' +
      '<button class="cell__reset" type="button">Reset</button><button class="cell__run" type="button">▷ Run</button>';
    bar.querySelector(".cell__title").textContent = title;

    const initial = code.replace(/^\n/, "");
    const wrap = document.createElement("div"); wrap.className = "cell__editwrap";
    const pre = document.createElement("pre"); pre.className = "cell__hl"; pre.setAttribute("aria-hidden", "true");
    const editor = document.createElement("textarea"); editor.className = "cell__editor"; editor.spellcheck = false;
    editor.setAttribute("aria-label", "Python editor: " + title);
    editor.value = initial;
    editor.rows = Math.min(28, Math.max(3, initial.split("\n").length));
    const paint = () => { pre.innerHTML = highlight(editor.value) + "\n"; };
    editor.addEventListener("input", paint);
    editor.addEventListener("scroll", () => { pre.scrollTop = editor.scrollTop; pre.scrollLeft = editor.scrollLeft; });
    paint();
    wrap.append(pre, editor);

    const out = document.createElement("div"); out.className = "cell__out";

    const figs = figsEl || document.createElement("div");
    if (figsEl) { cell.append(bar, wrap, out); }
    else { figs.className = "cell__figs"; cell.append(bar, wrap, out, figs); }

    const runBtn = bar.querySelector(".cell__run");
    const resetBtn = bar.querySelector(".cell__reset");
    async function doRun() {
      if (runBtn.disabled) return;
      const refocus = document.activeElement === runBtn;
      runBtn.disabled = true; const label = runBtn.textContent; runBtn.textContent = "Running…";
      if (window.FX && window.FX.runState) window.FX.runState(runBtn, "busy");
      const submitted = editor.value;
      const executable = typeof prepareCode === "function" ? prepareCode(submitted) : submitted;
      const ok = await run(executable, { out, figs });
      if (window.FX && window.FX.runState) window.FX.runState(runBtn, "done");
      runBtn.textContent = label; runBtn.disabled = false;
      if (refocus && document.activeElement === document.body) runBtn.focus();
      if (ok) {
        if (window.FX && window.FX.landed) window.FX.landed((figs && figs.children && figs.children.length) ? figs : out);
        if (typeof onRun === "function") onRun(runBtn);
      }
      if (typeof onResult === "function") onResult(ok, runBtn, out);
    }
    runBtn.addEventListener("click", doRun);
    resetBtn.addEventListener("click", () => { editor.value = initial; paint(); out.textContent = ""; figs.innerHTML = ""; });
    editor.addEventListener("keydown", (e) => {

      if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); const s = editor.selectionStart, en = editor.selectionEnd; editor.value = editor.value.slice(0, s) + "    " + editor.value.slice(en); editor.selectionStart = editor.selectionEnd = s + 4; paint(); }
      else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); doRun(); }
    });

    return { el: cell, run: doRun, getCode: () => editor.value };
  }

  window.Lab = { run, makeCell, ready: getPyodide, packagesFor, highlight, colorize, renderFigs, setup: SETUP, sheet: { width: 620, warm: false }, version: PYODIDE_VERSION };
})();
