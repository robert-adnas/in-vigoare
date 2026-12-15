// The part of Markdown a story uses, and nothing more: paragraphs, "## " headings, "- " lists,
// *emphasis*, **strong** and [links](https://…). Anything else is an error, so a story never
// renders half-formatted without anyone noticing.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = text => text.replace(/[&<>"]/g, character => ESCAPES[character]);

/** One line of text → safe HTML with the inline marks applied. */
export function inline(text) {
  return escapeHtml(text)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

/** "- [label](url)" → { label, url }, or null when the line is something else. */
export function parseLink(text) {
  const link = text.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
  return link ? { label: link[1], url: link[2] } : null;
}

/**
 * Splits a body into its parts.
 * @returns {{ lead: string[], sections: { heading: string, line: number, paragraphs: string[], items: string[] }[] }}
 *   `lead` holds the paragraphs before the first heading; each section holds its paragraphs and list items, as raw text.
 */
export function parseBody(body, firstLine = 1) {
  const lead = [];
  const sections = [];
  let paragraph = [];

  const flush = () => {
    if (!paragraph.length) return;
    (sections.length ? sections.at(-1).paragraphs : lead).push(paragraph.join(' '));
    paragraph = [];
  };

  body.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    const where = `line ${firstLine + index}`;
    if (line === '') return flush();

    if (line.startsWith('## ')) {
      flush();
      sections.push({ heading: line.slice(3).trim(), line: firstLine + index, paragraphs: [], items: [] });
    } else if (line.startsWith('#')) {
      throw new Error(`${where}: only "## " headings are supported, got "${line}"`);
    } else if (line.startsWith('- ')) {
      flush();
      if (!sections.length) throw new Error(`${where}: a list needs a "## " heading above it`);
      sections.at(-1).items.push(line.slice(2).trim());
    } else if (/^(```|>|!\[|\d+\.\s|<)/.test(line)) {
      throw new Error(`${where}: unsupported Markdown (code, quotes, images, numbered lists and HTML are not part of a story): "${line}"`);
    } else {
      paragraph.push(line);
    }
  });
  flush();

  return { lead, sections };
}

/** Counts words the way a reader would: runs of letters and digits. */
export const countWords = text => (text.match(/[\p{L}\p{N}]+(?:[-'’.,:][\p{L}\p{N}]+)*/gu) ?? []).length;
