// Turns docs/policies/*.md into what the Privacy and Terms pages show. The files are the one copy of each policy, so
// the page can't drift from the draft Ren approves. Lines that start with ">" are drafting notes and never show.
// Only the few shapes those files use are read: "## " headings, "- " lists, paragraphs, **bold** and [MARKED BLANKS].
export type Inline = { t: "text" | "bold" | "blank"; text: string };
export type Block = { t: "h2"; text: string } | { t: "p"; parts: Inline[] } | { t: "ul"; items: Inline[][] };

/** A marked blank: capitals inside square brackets, such as [CONTACT EMAIL]. Ren fills each one in before the page ships. */
export const BLANK = /\[[A-Z][A-Z' :]+\]/g;

export function inline(s: string): Inline[] {
  return s.split(/(\*\*[^*]+\*\*|\[[A-Z][A-Z' :]+\])/).filter(Boolean).map((x): Inline =>
    x.startsWith("**") ? { t: "bold", text: x.slice(2, -2) } : /^\[[A-Z][A-Z' :]+\]$/.test(x) ? { t: "blank", text: x } : { t: "text", text: x });
}

export function parsePolicy(md: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  let list: Inline[][] | null = null;
  const flush = () => {
    if (para.length) out.push({ t: "p", parts: inline(para.join(" ")) });
    if (list) out.push({ t: "ul", items: list });
    para = []; list = null;
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith(">") || /^# /.test(line)) { flush(); continue; } // a note, or the file's own title
    if (!line) { flush(); continue; }
    if (line.startsWith("## ")) { flush(); out.push({ t: "h2", text: line.slice(3) }); continue; }
    if (line.startsWith("- ")) { if (para.length) flush(); (list ??= []).push(inline(line.slice(2))); continue; }
    if (list) flush();
    para.push(line);
  }
  flush();
  return out;
}

/** Every marked blank still on the page, in order, once each. */
export function blanksIn(blocks: Block[]): string[] {
  const parts = blocks.flatMap((b) => (b.t === "p" ? b.parts : b.t === "ul" ? b.items.flat() : []));
  return [...new Set(parts.filter((p) => p.t === "blank").map((p) => p.text))];
}

/** Plain text of the page, for tests. */
export const textOf = (blocks: Block[]): string =>
  blocks.map((b) => (b.t === "h2" ? b.text : b.t === "p" ? b.parts.map((p) => p.text).join("") : b.items.map((i) => i.map((p) => p.text).join("")).join("\n"))).join("\n");
