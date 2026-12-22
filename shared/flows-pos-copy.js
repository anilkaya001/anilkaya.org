export const WHY = Object.freeze({
  failed: "The feed did not answer tonight.",
  plan: "The site's data plan does not include this.",
  unread: "Not read yet; names are read in rotation.",
  rows: "Too many of the feed's rows could not be read, so it is withheld.",
  window: "Outside the session calendar.",
});

export const wordCount = (s) => String(s).trim().split(/\s+/).filter(Boolean).length;
