import { HORIZON_SESSIONS } from "./flows-horizon.js";

export const NAMED_SCREENS = Object.freeze([
  { id: "cheap", name: "Cheap to its year", q: `iv percentile under 10, no report in ${HORIZON_SESSIONS}`, sort: "ivp:1",
    why: "Implied volatility was higher on nine days in ten of its year." },
  { id: "rich", name: "Rich after a calm month", q: "top 10% iv less realised, realised vs typical under 1", sort: "vrp:-1",
    why: "Options price more than the last month delivered, and that month was calm." },
  { id: "short", name: "Short gamma, moving", q: "dealers short gamma, moved more than 1.5 typical days", sort: "mv:-1",
    why: "By convention, dealers short gamma hedge in the direction of the move." },
  { id: "calls", name: "Calls against the sector", q: "call tilt over 25%, tilt vs sector over 25 pts", sort: "secDiv:-1",
    why: "The name's premium leans to calls far more than its sector's does." },
  { id: "event", name: "Report near, volatility low", q: "report within 5 sessions, iv percentile under 50", sort: "ed:1",
    why: "A report is near while implied volatility sits below its usual level." },
  { id: "insiders", name: "Insiders buying", q: "insiders buying", sort: "ins3m:-1",
    why: "Insiders bought more shares than they sold over three months." },
  { id: "quiet", name: "Quiet, volatility rising", q: "moved less than 1 typical day, realised vs typical under 1, 1-week iv change over 2 pts", sort: "dIv1w:-1",
    why: "Options ask for more while the share price has stayed calm." },
].map(Object.freeze));
