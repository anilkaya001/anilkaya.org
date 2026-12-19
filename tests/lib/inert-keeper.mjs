export const KEEPER_PATH = "/assets/js/flows-focus-keep.js";

export const dropKeeper = async (route, pathname, off) => {
  if (!off || pathname !== KEEPER_PATH) return false;
  await route.fulfill({ contentType: "text/javascript", body: "" });
  return true;
};
