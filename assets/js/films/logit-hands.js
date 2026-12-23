(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, rng, fixed, pct } = L;
  const HOME = "-51412,-49720,-49059,-37896,-37815,-37404,-35290,-34883,-34767,-33598,-33281,-32721,-32515,-32294,-32289,-30080,-29240,-28813,-27073,-26033,-25869,-25548,-24873,-24520,-23277,-23112,-22643,-21739,-20318,-19990,-19825,-18757,-18573,-17575,-17143,-17140,-17052,-16822,-16748,-16365,-16332,-16082,-16016,-15905,-15603,-15227,-14778,-14687,-14565,-14089,-13391,-12878,-12713,-12435,-11943,-11422,-11363,-10775,-10099,-9163,-8271,-8108,-8035,-7912,-7734,-7313,-7253,-6254,-5251,-4966,-4152,-4077,-3583,-3329,-3029,-2991,-2222,-1972,-1972,-1623,-814,1164,1691,2782,4712,5049,5629,5654,6500,6846,8567,8700,11654,11906,12693,13379,22627,24579,27737,31600";
  const CROWD = "-544,-453,-414,-392,-377,-362,-350,-338,-326,-318,-309,-301,-294,-286,-279,-273,-267,-261,-255,-250,-245,-240,-234,-230,-227,-223,-219,-214,-210,-206,-202,-199,-195,-191,-187,-183,-179,-175,-171,-167,-163,-160,-156,-151,-147,-143,-141,-136,-132,-128,-125,-121,-117,-114,-110,-106,-102,-98,-93,-89,-84,-80,-76,-71,-67,-63,-59,-54,-48,-43,-38,-33,-27,-21,-16,-11,-5,3,10,16,22,29,35,41,49,58,66,73,83,94,104,116,131,145,162,180,200,229,273,356";
  const FIRST = "2231,-25642,-15789,-14235,1228,743,-4581,-20413,-7269,-22376,-7629,-9173,11841,-5215,-57740,-19362,23227,213,-3640,5073,-12258,-20008,-9139,-25368,-19193,-25621,2181,-29043,-35290,-12922,-19117,-9386,25038,9935,3994,-17223,13403,-6102,3105,-116,-1873,-3078,-15875,-6199,-25552,-23107,-7191,-15733,-27661,-16562,-4857,5553,-5383,-26118,9583,-41307,-22711,-10758,-21965,-3450,-15875,-22407,16265,-24352,-10758,-25473,-27434,-20194,-14024,-35827,-28919,-20634,-11687,-17787,-3756,-23566,-21278,-30273,-7191,-16267,-25035,-39293,-7666,-19258,-31045,-13317,-5683,-12172,-19179,-31077,-6836,-24765,-36176,-4509,-6027,-19354,19912,-5816,11503,-29088,-6080,-3320,7148,-6042,-14778,4426,-21797,-6207,-32740,3929,-9708,9203,-24708,-20741,-10056,14768,-43260,2435,-8085,51,-1593,-18341,-25175,-5963,-13394,-16770,-30646,1286,39580,-33702,-24988,14479,8624,-16739,1701,6356,5105,-19961,-15334,-24103,-18298,-22048,-19865,-16001,-14687,-25599,-10122,-19883,19173,-4867,-9556,-9861,-32406,-20029,-19133,-5760,-16501,10126,-13130,-48706,-21110,-17997,-14356,1354,33979,-7850,19515,-5655,-18037,-18470,-32717,-21063,-26869,-19215,18303,-30895,-15295,-3242,-12678,26804,-21987,-29337,-5427,-3692,-8871,-12652,9599,2792,-39441,1830,30806,-16252,-7713,-17308,9180,-1969,-33518,-7401,16049,-34615,-17057,-2137,-33239,-23081,-19302,-12385,-8724,-24098,18257,-7556,-16848,-11323,-22876,-9162,-15378,10682,18218,-13154,-15955,-9770,-9099,-19305,-37215,-12443,-22627,-25057,-12465,4137,4944,10443,1618,18445,-9546,-25321,-2426,-17144,-3329,-34779,-2828,-4140,-12839,-23566,-16454,-14982,33990,1809,-19815,-3072,-32197,-22711,-12633,-9352,13638,-40018,21343,30493,-29404,-7498,-5214,28737,-5251,-11928,-35300,-42463,-22191,6125,7148,-6273,23579,-19031,-36891,-24357,-269,-14373,5324,-32890,-26869,-26058,9167,-33135,-17829,2568,-5046,-21176,-12317,-28471,-17925,-8438,-22711,-8227,450,-14792,-12527,-10537,-28999,-37467,7082,-15238,3155,-4499";
  const ANSWERS = "5a00840990002a0208a0a6008d205511918044950b00551224540501320008091e080229228";

  const softmax = (u) => { const top = Math.max(...u), e = u.map((v) => Math.exp(v - top)), sum = e.reduce((a, v) => a + v, 0); return e.map((v) => v / sum); };

  function heap(wide, high, most) {
    let best = null;
    for (let per = 4; per <= 24; per++) {
      const dx = wide / per, dy = high / Math.ceil(most / per), size = Math.min(dx, dy);
      if (!best || size > best.size) best = { per, size, dx: Math.min(dx, size * 1.2), dy: Math.min(dy, size) };
    }
    return best;
  }
  function seat(q, n, cx, base) {
    const row = Math.floor(n / q.per), c = n - row * q.per, last = q.per - 1, along = Math.min(c, last), up = row + Math.max(0, c - last);
    return [cx + ((row % 2 ? last - along : along) - last / 2) * q.dx, base - (up + 0.5) * q.dy];
  }
  const slide = (box) => { const axis = box.foot - 28, x0 = box.x + 6, x1 = box.x + box.w - 6; return { axis, x0, x1, base: axis - (box.small ? 46 : 58), high: box.small ? 22 : 30 }; };
  const onLine = (x, y, at, axis) => Math.abs(x - at) < 26 && Math.abs(y - axis) < 26;

  const WAYS = Object.freeze(["train", "bus", "car", "plane"]), MANY = 200, POOR = 5, RICH = 70;
  const PULL = Object.freeze([[2.49385, -0.57308, -0.30981], [1.97797, -0.30325, -0.94041], [0, 0, 0], [0.94349, 0.03544, -0.60055]]);
  const worth = (pay) => PULL.map(([a, b, c]) => a + b * pay / 10 + c);
  const winner = (v, luck) => { let best = 0; for (let j = 1; j < 4; j++) if (v[j] + luck[j] > v[best] + luck[best]) best = j; return best; };
  function lean(v, luck) {
    const e = softmax(v.map((x, j) => (x + luck[j]) / 0.03)).map((w) => clamp(2 * w - 0.5, 1e-9, 1)), sum = e.reduce((a, w) => a + w, 0);
    return e.map((w) => (w > 1e-8 ? w / sum : 0));
  }
  function crowd() {
    const r = rng("logit-race-4883"), luck = Array.from({ length: MANY }, () => WAYS.map(() => -Math.log(-Math.log(1 - r.uniform())))), last = WAYS.map(() => new Float64Array(MANY).fill(-1)), first = WAYS.map(() => new Float64Array(MANY).fill(1e3));
    for (let pay = POOR; pay <= RICH; pay += 0.5) { const v = worth(pay); luck.forEach((own, i) => { const j = winner(v, own); last[j][i] = pay; first[j][i] = Math.min(first[j][i], pay); }); }
    const all = Array.from({ length: MANY }, (_, i) => i);
    return { luck, order: WAYS.map((_, j) => [...all].sort((a, b) => (j < 2 ? last[j][b] - last[j][a] : first[j][a] - first[j][b]) || a - b)) };
  }

  const lanes = (box) => { const c = slide(box), wide = box.w / 4; return { ...c, wide, q: heap(wide * 0.84, c.base - box.y - c.high, 118), C: (j) => box.x + (j + 0.5) * wide, X: (pay) => mix(c.x0, c.x1, (pay - POOR) / (RICH - POOR)), P: (x) => mix(POOR, RICH, (x - c.x0) / (c.x1 - c.x0)) }; };
  const dollars = (pay) => fixed(1000 * Math.round(pay), 0);
  const race = {
    id: "race", enter: 1000, hold: 9800, after: 700,
    drive: { pay: [[500, 70], [1900, 70], [7200, 10]] },
    at(s) {
      s.v = worth(s.pay);
      s.share = softmax(s.v);
      s.won = WAYS.map(() => 0);
      for (const own of s.luck) s.won[winner(s.v, own)] += 1;
      s.top = s.share.indexOf(Math.max(...s.share));
    },
    kind: (s) => `By train, at ${dollars(s.pay)} dollars a year`,
    figure: (s) => ({ text: pct(s.share[0]), tone: "ice" }),
    say: (s) => (Math.abs(s.share[0] - s.share[3]) < 0.015 ? "Train and plane win equally often now, and nobody sees the losers." : `The ${WAYS[s.top]} wins ${Math.round(100 * s.share[s.top])} of 100 races, and nobody sees the other three.`),
    note: "A logit fitted to 210 trips of 1987, for one traveller alone. These 200 travellers are imagined.",
    draw(p, s, box) {
      const c = lanes(box), { q, C, base } = c, sum = [0, 0, 0, 0], W = s.luck.map((own) => lean(s.v, own)), at = W.map(() => [0, 0]), size = Math.min(q.size * 0.25, 4.4);
      s.order.forEach((line, j) => { for (const i of line) { const w = W[i][j]; if (w > 0) { const [x, y] = seat(q, sum[j], C(j), base); at[i][0] += w * x; at[i][1] += w * y; sum[j] += w; } } });
      p.as("floor", { from: null });
      for (let j = 0; j < 4; j++) p.hairline(C(j) - c.wide * 0.44, base, C(j) + c.wide * 0.44, base, { k: 0.24 });
      p.as("crowd");
      at.forEach(([x, y], i) => { const most = Math.max(...W[i]), fly = 4 * most * (1 - most) * (most > 0.5 ? 1 : 0) + (most <= 0.5 ? 1 : 0); p.point(x, y - fly * 0.16 * (base - box.y), { r: size, k: 0.46 + 0.44 * fly, tone: "white" }); });
      p.as("formula", { from: null });
      for (let j = 0; j < 4; j++) { const y = base - s.share[j] * MANY / q.per * q.dy, half = q.per * q.dx / 2 + 5; p.beam(C(j) - half, y, C(j) + half, y, { tone: "ice", w: box.small ? 1.1 : 1.5, k: 0.85 }); }
      p.as("line", { from: null }).hairline(c.x0, c.axis, c.x1, c.axis, { k: 0.3 });
      p.me(c.X(s.pay), c.axis);
      for (let j = 0; j < 4; j++) {
        const top = Math.min(base - s.share[j] * MANY / q.per * q.dy, base - Math.ceil(sum[j] / q.per - 1e-6) * q.dy);
        p.label("n" + j, C(j), base + 6, WAYS[j], { align: "c", hot: j === s.top }).label("s" + j, C(j), top - 6, pct(s.share[j]), { align: "c", up: true, tone: "ice" });
      }
      p.label("poor", box.x, box.foot, "5,000 dollars a year").label("rich", box.x + box.w, box.foot, "70,000", { align: "r" });
    },
    touch: {
      key: "pay", min: POOR, max: RICH, step: 1, after: 7300, label: "Income of the household", hint: "Give the travellers another income",
      at: (s, box) => { const c = lanes(box); return [c.X(s.pay), c.axis]; },
      of: (x, y, s, box) => lanes(box).P(x),
      near(x, y, s, box) { const c = lanes(box); return onLine(x, y, c.X(s.pay), c.axis); },
      text: (s) => `${dollars(s.pay)} dollars: ` + WAYS.map((w, j) => `${w} ${pct(s.share[j])}`).join(", "),
    },
  };

  const TOWN = Object.freeze([30, 30, 40]), CAREFUL = Object.freeze([55, 43, 2]), CARS = Object.freeze(["small", "compact", "limousine"]), PRICES = Object.freeze(["12,000", "15,000", "60,000"]);
  function leave(split) {
    const care = TOWN.map((v, j) => v + split * (CAREFUL[j] - v)), calm = TOWN.map((v, j) => 2 * v - care[j]), on = (half, j) => half[0] * half[j] / (100 - half[0]) / 2;
    return { care, calm, near: on(care, 1) + on(calm, 1), careNear: on(care, 1), careFar: on(care, 2) };
  }
  const town = (box) => { const c = slide(box), wide = box.w / 3; return { ...c, wide, q: heap(wide * 0.8, c.base - box.y - c.high, 58), C: (j) => box.x + (j + 0.5) * wide, X: (v) => mix(c.x0, c.x1, v), V: (x) => (x - c.x0) / (c.x1 - c.x0) }; };
  const tastes = {
    id: "tastes", kind: "Of the small car's 30 buyers, to the compact", enter: 1200, hold: 10400, after: 700,
    drive: { gone: [[900, 0], [3300, 1]], split: [[4700, 0], [7900, 1]] },
    at(s) {
      if (s.held) s.gone = 1;
      Object.assign(s, leave(s.split));
      s.n = Math.round(s.near);
    },
    figure: (s) => ({ text: String(s.gone > 0.98 ? s.n : 0), tone: "ice" }),
    say(s) {
      if (s.gone < 0.98) return "Three cars share a town, and now the small one is withdrawn.";
      if (s.n === 13) return `Everybody alike: ${30 - s.n} who wanted the cheapest car now buy the dearest.`;
      return s.n > 15 ? `Two kinds of buyers: ${s.n} take the compact, ${30 - s.n} the limousine.` : `Tastes differ a little, and still ${30 - s.n} of 30 buy the dearest car.`;
    },
    note: "An invented town. Its shares stay 30, 30 and 40 for every 100 buyers, whatever you pull.",
    draw(p, s, box) {
      const c = town(box), { q, C, base } = c, size = Math.min(q.size * 0.25, 5), tint = ease(clamp(s.split / 0.3, 0, 1)), high = base - box.y, dots = [];
      for (let j = 0; j < 3; j++) for (let k = 0; k < TOWN[j]; k++) {
        if (j) { dots.push([...seat(q, k, C(j), base), clamp(s.care[j] / 2 - k, 0, 1), 0]); continue; }
        const g = ease(clamp(1.8 * s.gone - 0.8 * k / 29, 0, 1)), from = seat(q, k, C(0), base), a = ease(clamp(2.5 * (s.near - k) - 0.75, 0, 1)), one = seat(q, 30 + k, C(1), base), two = seat(q, 69 - k, C(2), base), fly = 4 * g * (1 - g), hop = 4 * a * (1 - a) * g;
        dots.push([mix(from[0], mix(two[0], one[0], a), g), mix(from[1], mix(two[1], one[1], a), g) - (0.2 * fly + 0.16 * hop) * high, clamp(clamp(s.careNear - k, 0, 1) + clamp(k + 1 - (30 - s.careFar), 0, 1), 0, 1), Math.max(fly, hop, 0.45 * g)]);
      }
      p.as("floor", { from: null });
      for (let j = 0; j < 3; j++) p.hairline(C(j) - c.wide * 0.43, base, C(j) + c.wide * 0.43, base, { k: 0.24 });
      p.as("ghosts", { from: null });
      for (let k = 0; k < 30; k++) { const [x, y] = seat(q, k, C(0), base); p.point(x, y, { r: size * 0.8, core: 0.2 * s.gone, glow: 0, heat: 0 }); }
      p.as("careful", { from: "crowd" });
      for (const [x, y, care, hot] of dots) p.point(x, y, { r: size, k: (0.44 + 0.4 * hot) * (1 - (1 - care) * tint), tone: "white" });
      p.as("calm", { from: null });
      for (const [x, y, care, hot] of dots) p.point(x, y, { r: size, k: (0.5 + 0.4 * hot) * (1 - care) * tint, tone: "teal" });
      p.as("line", { from: null }).hairline(c.x0, c.axis, c.x1, c.axis, { k: 0.3 });
      p.me(c.X(s.split), c.axis);
      const roof = (n) => base - Math.ceil(n / q.per - 1e-6) * q.dy - 5, there = clamp((s.gone - 0.9) * 10, 0, 1);
      CARS.forEach((name, j) => p.label("c" + j, C(j), base + 6, box.small ? name : `${name}, ${PRICES[j]}`, { align: "c" }));
      p.label("gone", C(0), roof(30), "withdrawn", { align: "c", up: true, quiet: true, k: there });
      p.label("near", C(1), roof(30 + s.near), "+" + s.n, { align: "c", up: true, tone: "ice", k: there }).label("far", C(2), roof(70 - s.near), "+" + (30 - s.n), { align: "c", up: true, tone: "ice", k: there });
      p.label("alike", box.x, box.foot, "everybody alike").label("two", box.x + box.w, box.foot, "two kinds of buyers", { align: "r" });
      p.label("careful", box.x + 6, box.y, "careful", { k: tint }).label("calm", box.x + 6, box.y + 19 * p.z, "at ease", { tone: "teal", k: tint });
    },
    touch: {
      key: "split", min: 0, max: 1, step: 0.05, after: 8000, label: "How much tastes differ", hint: "Let the buyers differ more, or less",
      at: (s, box) => { const c = town(box); return [c.X(s.split), c.axis]; },
      of: (x, y, s, box) => town(box).V(x),
      near(x, y, s, box) { const c = town(box); return onLine(x, y, c.X(s.split), c.axis); },
      text: (s) => `${s.split < 0.01 ? "everybody alike" : `tastes ${pct(s.split)} apart`}: ${s.n} to the compact, ${30 - s.n} to the limousine`,
    },
  };

  const list = (text, per) => text.split(",").map((v) => Number(v) / per), Z = list(HOME, 10000), HUNDREDTHS = list(CROWD, 100), BETS = list(FIRST, 10000), YES = [...ANSWERS].flatMap((h) => [8, 4, 2, 1].map((b) => (parseInt(h, 16) & b ? 1 : 0)));
  const HAPPENED = Object.freeze([73, 107, 111, 137, 174, 175, 230, 286, 311, 420].map((n, i) => n / (i < 6 ? 627 : 626))), SURE = 9, SOFT = 0.25, LOUD = 1.25, chance = (z) => 1 / (1 + Math.exp(-z));
  function shift(c) {
    let a = 0;
    for (let turn = 0; turn < 12; turn++) { let sum = 0, bend = 0; for (const z of Z) { const p = chance(a + c * z); sum += p; bend += p * (1 - p); } a += (29 - sum) / bend; }
    return a;
  }
  const promised = (c, a, g) => { let sum = 0; for (let i = 10 * g; i < 10 * g + 10; i++) sum += chance(a + c * HUNDREDTHS[i]); return sum / 10; };
  const paid = (c, a) => { let sum = 0; for (let i = 0; i < BETS.length; i++) { const t = a + c * BETS[i]; sum += Math.log(1 + Math.exp(YES[i] ? -t : t)); } return sum; };
  const PEACE = paid(0.5, shift(0.5));
  function remains(v) {
    if (v >= 0.995) return "all of it";
    if (v >= 0.01) return pct(v);
    const [unit, name] = [[1e-3, "thousandth"], [1e-6, "millionth"], [1e-9, "billionth"], [1e-12, "trillionth"]].find(([least]) => v >= 0.995 * least), n = Math.round(v / unit);
    return `${n} ${name}${n === 1 ? "" : "s"}`;
  }
  const field = (box) => { const x0 = box.x + (box.small ? 4 : 8), x1 = box.x + box.w - 6, y0 = box.y + box.h, y1 = box.y + 8; return { X: (p) => mix(x0, x1, p), P: (x) => (x - x0) / (x1 - x0), Y: (q) => mix(y0, y1, q), base: y0 }; };
  const trust = {
    id: "trust", kind: "Left of a purse after 300 bets", enter: 1200, hold: 9200, after: 700,
    drive: { loud: [[700, 0.5], [2400, 0.5], [5600, 1]] },
    at(s) {
      s.c = clamp(s.loud, SOFT, LOUD);
      s.a = shift(s.c);
      s.said = HAPPENED.map((_, g) => promised(s.c, s.a, g));
      s.left = Math.exp(PEACE - paid(s.c, s.a));
    },
    figure: (s) => ({ text: remains(s.left), tone: s.left < 0.5 ? "amber" : "" }),
    say(s) {
      if (Math.abs(s.c - 0.5) < 0.06) return "Half as loud as the bold one, it says roughly what happens.";
      return `Of its surest tenth it says ${pct(s.said[SURE])}, and ${pct(HAPPENED[SURE])} happen. ` + (s.c > 0.5 ? "Too sure of itself." : "Too timid.");
    },
    note: "6,266 women in ten equal groups, by the chance they were given. The order never changes.",
    draw(p, s, box) {
      const { X, Y, base } = field(box), small = box.small, sure = [X(s.said[SURE]), Y(HAPPENED[SURE])], loud = s.said[SURE] > HAPPENED[SURE];
      p.as("axis", { from: null }).hairline(X(0), base, X(1), base, { k: 0.24 }).hairline(X(0), Y(0), X(0), Y(1), { k: 0.14 });
      p.as("honest", { from: null }).dash(X(0), Y(0), X(1), Y(1), { on: small ? 5 : 8, off: small ? 5 : 7, k: 0.42, w: 0.7 });
      p.as("women", { from: null });
      for (let i = 0; i < 100; i++) { const x = X(chance(s.a + s.c * HUNDREDTHS[i])); p.beam(x, base, x, base - (small ? 7 : 11) * p.z, { tone: "ice", w: 0.7, k: 0.5 }); }
      p.as("miss", { from: null });
      for (let g = 0; g < 10; g++) { const gap = Math.abs(s.said[g] - HAPPENED[g]); p.beam(X(HAPPENED[g]), Y(HAPPENED[g]), X(s.said[g]), Y(HAPPENED[g]), { tone: "amber", w: small ? 1.1 : 1.6, core: 1.2 * clamp(gap * 25, 0, 1), glow: 0.7 * clamp(gap * 6, 0, 1), heat: 0.3 }); }
      p.as("curve", { from: null }).path(s.said.map((v, g) => [X(v), Y(HAPPENED[g])]), { w: small ? 0.7 : 0.9, k: 0.45 });
      p.as("groups", { from: "careful" });
      for (let g = 0; g < 10; g++) p.point(X(s.said[g]), Y(HAPPENED[g]), { r: small ? 2.4 : 3.6, k: 0.85, tone: "white" });
      p.me(...sure);
      p.label("often", box.x + 10, box.y, "how often it happens").label("none", X(0), box.foot, "0%").label("given", box.x + box.w, box.foot, "the chance it gives, up to 100%", { align: "r" });
      const wide = small ? 48 : 78, x = clamp(sure[0], box.x + wide, box.x + box.w - wide);
      p.label("sure", x, sure[1] + (loud ? 27 : -27) * p.z, "surest tenth", { align: "c", up: !loud, hot: true });
      p.label("area", box.x + box.w, base - (small ? 16 : 24) * p.z, small ? "area 0.71, always" : "area under the ROC curve 0.71, always", { align: "r", up: true, quiet: true });
    },
    touch: {
      key: "loud", min: SOFT, max: LOUD, step: 0.05, after: 5700, label: "How far the log-odds are stretched", hint: "Take the light and speak more softly",
      at: (s, box) => { const c = field(box); return [c.X(s.said[SURE]), c.Y(HAPPENED[SURE])]; },
      of(x, y, s, box) {
        const want = field(box).P(x);
        let lo = SOFT, hi = LOUD;
        for (let turn = 0; turn < 26; turn++) { const mid = (lo + hi) / 2; if (promised(mid, shift(mid), SURE) < want) lo = mid; else hi = mid; }
        return (lo + hi) / 2;
      },
      near(x, y, s, box) { const c = field(box); return Math.abs(x - c.X(s.said[SURE])) < 28 && Math.abs(y - c.Y(HAPPENED[SURE])) < 30; },
      text: (s) => `log-odds times ${fixed(s.c, 2)}: says ${pct(s.said[SURE])}, ${pct(HAPPENED[SURE])} happen, ${remains(s.left)} left`,
    },
  };

  const film = { title: "Logit and probit", poster: "tastes", make: crowd, pictures: [race, tastes, trust], pure: { PULL, WAYS, TOWN, CAREFUL, HAPPENED, Z, HUNDREDTHS, BETS, YES, MANY, worth, winner, softmax, leave, shift, promised, paid, remains, heap, seat } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("logit-hands", film);
})();
