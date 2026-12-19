export const KEEPER_PATH = "/assets/js/flows-focus-keep.js";

export const INERT_SOURCE = "void 0;";

export const dropKeeper = async (route, pathname, off) => {
  if (!off || pathname !== KEEPER_PATH) return false;
  await route.fulfill({ contentType: "text/javascript", body: INERT_SOURCE });
  return true;
};
