export type InlineToken =
  | { type: "text"; value: string }
  | { type: "inline-code"; value: string }
  | { type: "inline-math"; value: string };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; value: string }
  | { type: "list-item"; value: string }
  | { type: "code-block"; value: string }
  | { type: "display-math"; value: string }
  | { type: "paragraph"; value: string }
  | { type: "spacer" };

/**
 * Tokenizes a single Markdown line into plain text, `inline code`, and $inline math$ segments.
 */
export function tokenizeInlineContent(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let textBuffer = "";
  let i = 0;

  const flushText = () => {
    if (textBuffer) {
      tokens.push({ type: "text", value: textBuffer });
      textBuffer = "";
    }
  };

  while (i < line.length) {
    const ch = line[i];

    if (ch === "`") {
      const endTick = line.indexOf("`", i + 1);
      if (endTick !== -1) {
        flushText();
        tokens.push({ type: "inline-code", value: line.slice(i + 1, endTick) });
        i = endTick + 1;
        continue;
      }
    }

    if (
      ch === "$" &&
      line[i + 1] !== "$" &&
      (i === 0 || line[i - 1] !== "\\")
    ) {
      let j = i + 1;
      let closingIndex = -1;
      while (j < line.length) {
        if (line[j] === "`") {
          break;
        }
        if (line[j] === "$" && line[j - 1] !== "\\") {
          closingIndex = j;
          break;
        }
        j += 1;
      }

      if (closingIndex !== -1) {
        const inner = line.slice(i + 1, closingIndex);
        const validEdges =
          inner.length > 0 && !/^\s|\s$/.test(inner);
        const nextChar = line[closingIndex + 1] ?? "";
        if (validEdges && !/\d/.test(nextChar)) {
          flushText();
          tokens.push({ type: "inline-math", value: inner });
          i = closingIndex + 1;
          continue;
        }
      }
    }

    textBuffer += ch;
    i += 1;
  }

  flushText();
  return tokens;
}

/**
 * Splits a Markdown cell into structured blocks including fenced code and $$...$$ display math.
 */
export function parseMarkdownBlocks(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (line.startsWith("```")) {
      const codeLines: string[] = [];
      idx += 1;
      while (idx < lines.length && !lines[idx].startsWith("```")) {
        codeLines.push(lines[idx]);
        idx += 1;
      }
      blocks.push({ type: "code-block", value: codeLines.join("\n") });
      idx += 1;
      continue;
    }

    if (trimmed === "$$") {
      const mathLines: string[] = [];
      idx += 1;
      while (idx < lines.length && lines[idx].trim() !== "$$") {
        mathLines.push(lines[idx]);
        idx += 1;
      }
      blocks.push({ type: "display-math", value: mathLines.join("\n").trim() });
      idx += 1;
      continue;
    }

    const displayOpen = line.indexOf("$$");
    if (displayOpen !== -1) {
      const displayClose = line.indexOf("$$", displayOpen + 2);
      if (displayClose !== -1) {
        const before = line.slice(0, displayOpen).trim();
        const expr = line.slice(displayOpen + 2, displayClose).trim();
        const after = line.slice(displayClose + 2).trim();
        if (before) blocks.push({ type: "paragraph", value: before });
        if (expr) blocks.push({ type: "display-math", value: expr });
        if (after) blocks.push({ type: "paragraph", value: after });
        idx += 1;
        continue;
      }
    }

    if (line.startsWith("### ")) {
      blocks.push({ type: "heading", level: 3, value: line.slice(4) });
    } else if (line.startsWith("## ")) {
      blocks.push({ type: "heading", level: 2, value: line.slice(3) });
    } else if (line.startsWith("# ")) {
      blocks.push({ type: "heading", level: 1, value: line.slice(2) });
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      blocks.push({ type: "list-item", value: line.slice(2) });
    } else if (trimmed === "") {
      blocks.push({ type: "spacer" });
    } else {
      blocks.push({ type: "paragraph", value: line });
    }

    idx += 1;
  }

  return blocks;
}
