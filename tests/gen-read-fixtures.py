import hashlib
import json
import pathlib
import subprocess

import numpy
import statsmodels
import statsmodels.api as sm

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
PLACES = [[9.35, 3.1], [9.35, 8.0], [3.0, 7.5], [0.4, 0.9], [5.2, 5.4], [7.0, 1.0]]
DUMP = """
const vm = require("vm"), fs = require("fs"), c = vm.createContext({});
vm.runInContext(fs.readFileSync("assets/js/read-figure.js", "utf8"), c);
console.log(JSON.stringify(c.__ReadFigureTest.sample(40, 7)));
"""


def measure(x, y, at):
    xs = numpy.append(x, at[0])
    ys = numpy.append(y, at[1])
    every = sm.OLS(ys, sm.add_constant(xs)).fit()
    rest = sm.OLS(numpy.asarray(y), sm.add_constant(numpy.asarray(x))).fit()
    told = every.get_influence()
    return {
        "at": at,
        "with": float(every.params[1]),
        "without": float(rest.params[1]),
        "leverage": float(told.hat_matrix_diag[-1]),
        "mean": float(told.hat_matrix_diag.mean()),
        "student": float(told.resid_studentized_external[-1]),
        "cook": float(told.cooks_distance[0][-1]),
        "change": float(every.params[1] - rest.params[1]),
    }


def main():
    data = json.loads(subprocess.run(["node", "-e", DUMP], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    out = {
        "provenance": {
            "generator": "tests/gen-read-fixtures.py",
            "sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "numpy": numpy.__version__,
            "statsmodels": statsmodels.__version__,
            "nature": "Forty simulated observations drawn by assets/js/read-figure.js; the measures are statsmodels'.",
        },
        "x": data["x"],
        "y": data["y"],
        "cases": [measure(data["x"], data["y"], at) for at in PLACES],
    }
    (HERE / "fixtures-read.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
