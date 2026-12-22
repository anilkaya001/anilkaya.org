export const BESIDE = ".flows-body > .flows-main { padding-right: calc(min(30rem, 92vw) + max(var(--gutter), var(--safe-r))) !important; }";

export const takeRoom = (page) => page.addStyleTag({ content: BESIDE });
