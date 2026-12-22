import { createRequire } from "node:module";
import path from "node:path";
import { parentPort, workerData } from "node:worker_threads";

const { home, setup, interrupt } = workerData;
const require = createRequire(import.meta.url);
const { loadPyodide } = require(path.join(home, "pyodide.js"));
globalThis.Lab = { sheet: { width: 620, warm: false } };
const clock = () => { if (!process.threadCpuUsage) return performance.now(); const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
const quiet = { messageCallback() {}, errorCallback() {} };
const py = await loadPyodide({ indexURL: home.endsWith("/") ? home : `${home}/`, packages: ["numpy"] });
await py.loadPackage(["scipy", "pandas", "statsmodels", "matplotlib"], quiet);
const hush = () => { py.setStdout({ batched() {} }); py.setStderr({ batched() {} }); };
py.setStdin({ error: true });
hush();
py.setInterruptBuffer(new Uint8Array(interrupt));
for (const name of ["numpy", "pandas", "matplotlib"]) await py.runPythonAsync(setup[name]);
await py.runPythonAsync(`
import pickle as _pickle, random as _random, warnings as _w
import matplotlib as _m
import scipy.stats, scipy.optimize, scipy.linalg, statsmodels.api, statsmodels.formula.api, statsmodels.tsa.api
_m.rcParams["svg.hashsalt"] = "lab"
_rc = {k: v for k, v in _m.rcParams.items() if k != "backend"}
_slips, _page_vector = [], _vector
def _vector(f, W, warm):
    try:
        return _page_vector(f, W, warm)
    except Exception as e:
        _slips.append(type(e).__name__ + ": " + str(e).strip().split("\\n")[0])
        raise
def _slip():
    said = "; ".join(dict.fromkeys(_slips))
    _slips.clear()
    return said
def _hold():
    held = [_pickle.dumps(plt.figure(n)) for n in plt.get_fignums()]
    plt.close("all")
    return held
def _again(held):
    plt.close("all")
    for one in held:
        _pickle.loads(one)
def _fresh(seed=0):
    plt.close("all")
    with _w.catch_warnings():
        _w.simplefilter("ignore")
        _m.rcParams.update(_rc)
    _w.resetwarnings()
    np.random.seed(seed)
    _random.seed(seed)
    np.set_printoptions(edgeitems=3, infstr="inf", linewidth=75, nanstr="nan", precision=8, suppress=False, threshold=1000, formatter=None)
    pd.reset_option("all", silent=True)
`);
const versions = py.runPython(`
import sys, scipy, statsmodels
", ".join(["Python " + sys.version.split()[0], "numpy " + np.__version__, "scipy " + scipy.__version__, "pandas " + pd.__version__, "statsmodels " + statsmodels.__version__, "matplotlib " + _m.__version__])
`);
parentPort.postMessage({ ready: true, versions: `Pyodide ${py.version}, ${versions}` });

const spaces = new Map();
parentPort.on("message", async (job) => {
  let out = "";
  const write = (s) => { out += s.endsWith("\n") ? s : `${s}\n`; };
  const done = (result) => parentPort.postMessage({ id: job.id, out: out.replace(/\n+$/, ""), ...result });
  try {
    if (job.drop) { spaces.get(job.space)?.destroy(); spaces.delete(job.space); return done({ ok: true }); }
    let space = spaces.get(job.space);
    if (!space) {
      await py.runPythonAsync(`_fresh(${Number(job.seed) || 0})`);
      space = py.toPy({ __name__: "__main__" });
      for (const [name, value] of [["np", "np"], ["pd", "pd"], ["plt", "plt"], ["matplotlib", "matplotlib"]]) if (job.has.includes(name)) space.set(name, py.globals.get(value));
      spaces.set(job.space, space);
    }
    const sheets = job.sheets || [[job.width || 620]], lay = ([width, tall]) => { globalThis.Lab.sheet = { width, warm: !!job.warm, ...(tall ? { tall } : {}) }; };
    lay(sheets[0]);
    py.setStdout({ batched: write }); py.setStderr({ batched: write });
    const from = clock();
    try { await py.runPythonAsync(job.code, { globals: space }); }
    catch (error) { return done({ ok: false, ms: clock() - from, error: String(error?.message || error), figs: [] }); }
    finally { hush(); }
    const ms = clock() - from;
    let figs = [], slip = "", answer;
    const grab = async () => { const got = await py.runPythonAsync("_grab_figs()"); const list = got.toJs(); got.destroy(); return list; };
    if (job.draw && !job.sheets) { figs = await grab(); slip = py.runPython("_slip()"); }
    if (job.sheets) {
      await py.runPythonAsync("_held = _hold()");
      for (const sheet of sheets) { lay(sheet); await py.runPythonAsync("_again(_held)"); figs.push(await grab()); }
      slip = py.runPython("_slip()");
    }
    if (job.ask) { const value = space.get(job.ask); answer = value?.toJs ? value.toJs() : value; answer = answer === undefined ? undefined : Number(answer); }
    return done({ ok: true, ms, figs, slip, answer });
  } catch (error) { return done({ ok: false, ms: 0, error: String(error?.message || error), figs: [] }); }
});
