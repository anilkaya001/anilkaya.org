import { createDesk } from "./flows-book-engine.js";

if (typeof window === "undefined") {
  const desk = createDesk((message, buffers) => self.postMessage(message, buffers));
  self.addEventListener("message", (e) => desk.handle(e.data));
} else window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bookDesk: createDesk }));
