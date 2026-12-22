export function sitemapWith(xml, topics, site) {
  const at = (topic) => `${site}/lab/${topic.slug}/`, has = (topic) => xml.includes(`<loc>${at(topic)}</loc>`);
  let out = xml, before = null;
  for (const topic of topics) {
    if (!has(topic)) {
      const anchor = before ? at(before) : `${site}/lab/`, from = out.indexOf(`<loc>${anchor}</loc>`), end = from < 0 ? -1 : out.indexOf("</url>", from);
      if (end < 0) throw new Error(`sitemap.xml has no entry ${anchor} to stand after`);
      out = `${out.slice(0, end + 6)}\n  <url><loc>${at(topic)}</loc></url>${out.slice(end + 6)}`;
    }
    before = topic;
  }
  return out;
}

export async function siteLists(topics, read) {
  const { LISTS, filmed } = await import("../build-site-lists.mjs");
  return Object.entries(LISTS).map(([file, made]) => [file, made(read(file), topics, filmed)]);
}
