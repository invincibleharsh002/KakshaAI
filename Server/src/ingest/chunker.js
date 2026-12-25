/**
 * Markdown chunker for NCERT Class X Mathematics chapters.
 * Splits by headings into ~200-400 word chunks with small overlap while keeping
 * LaTeX blocks ($...$ and $$...$$) strictly intact.
 */

const LATEX_TOKEN_REGEX = /(\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\])+\$)/g;

/**
 * Counts words while treating each LaTeX formula block as a compact set of words
 * without breaking it apart.
 */
export function countWords(text) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

/**
 * Estimates token count conservatively for English + LaTeX math text.
 */
export function estimateTokenCount(text) {
  const words = countWords(text);
  const chars = String(text || "").length;
  return Math.max(words, Math.ceil(chars / 4));
}

/**
 * Splits a text segment into atomic units where every LaTeX block ($...$ or $$...$$)
 * is a single indivisible unit, and plain text is split into whitespace-separated tokens.
 */
function tokenizePreservingLatex(text) {
  const units = [];
  const raw = String(text || "");
  let lastIndex = 0;
  LATEX_TOKEN_REGEX.lastIndex = 0;

  let match;
  while ((match = LATEX_TOKEN_REGEX.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      const plain = raw.slice(lastIndex, match.index);
      const words = plain.split(/\s+/).filter(Boolean);
      for (const w of words) {
        units.push({ text: w, words: 1, isLatex: false });
      }
    }
    const latex = match[0];
    units.push({
      text: latex,
      words: Math.max(1, countWords(latex)),
      isLatex: true,
    });
    lastIndex = match.index + latex.length;
  }

  if (lastIndex < raw.length) {
    const tail = raw.slice(lastIndex);
    const words = tail.split(/\s+/).filter(Boolean);
    for (const w of words) {
      units.push({ text: w, words: 1, isLatex: false });
    }
  }

  return units;
}

/**
 * Splits a section body into paragraphs while keeping multi-line $$...$$ blocks intact.
 */
function splitParagraphsPreservingLatex(body) {
  const normalized = String(body || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Temporarily mask display LaTeX blocks so blank lines inside $$...$$ are never split.
  const placeholders = [];
  const masked = normalized.replace(/\$\$[\s\S]+?\$\$/g, (block) => {
    const idx = placeholders.length;
    placeholders.push(block);
    return `__LATEX_BLOCK_${idx}__`;
  });

  return masked
    .split(/\n{2,}/)
    .map((para) =>
      para
        .replace(/__LATEX_BLOCK_(\d+)__/g, (_, idx) => placeholders[Number(idx)])
        .trim(),
    )
    .filter(Boolean);
}

/**
 * Extracts trailing overlap units (~overlapWords) without ever splitting a LaTeX block.
 */
function takeTrailingOverlap(text, overlapWords) {
  if (overlapWords <= 0) return "";
  const units = tokenizePreservingLatex(text);
  if (units.length === 0) return "";

  const collected = [];
  let accWords = 0;
  for (let i = units.length - 1; i >= 0; i -= 1) {
    const unit = units[i];
    if (accWords > 0 && accWords + unit.words > overlapWords) {
      break;
    }
    collected.unshift(unit.text);
    accWords += unit.words;
    if (accWords >= overlapWords) break;
  }
  return collected.join(" ").trim();
}

/**
 * Splits a single oversized paragraph into <= maxWords pieces without breaking LaTeX blocks.
 */
function splitOversizedParagraph(paragraph, maxWords, overlapWords) {
  const units = tokenizePreservingLatex(paragraph);
  const pieces = [];
  let start = 0;

  while (start < units.length) {
    let end = start;
    let words = 0;
    while (end < units.length) {
      const nextWords = units[end].words;
      if (words > 0 && words + nextWords > maxWords) {
        break;
      }
      words += nextWords;
      end += 1;
    }

    const pieceText = units
      .slice(start, end)
      .map((u) => u.text)
      .join(" ")
      .trim();
    if (pieceText) pieces.push(pieceText);

    if (end >= units.length) break;

    // Step back by overlapWords (at least advancing start by 1 unit to guarantee termination).
    let overlapCount = 0;
    let nextStart = end;
    while (nextStart > start + 1 && overlapCount < overlapWords) {
      nextStart -= 1;
      overlapCount += units[nextStart].words;
    }
    start = nextStart > start ? nextStart : end;
  }

  return pieces;
}

/**
 * Parses markdown into heading-scoped sections.
 */
export function parseMarkdownSections(markdown, fallbackHeading = "Introduction") {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const sections = [];
  let chapterTitle = "";
  let currentHeading = fallbackHeading;
  let buffer = [];

  const flush = () => {
    const body = buffer.join("\n").trim();
    if (body) {
      sections.push({
        heading: currentHeading || fallbackHeading,
        body,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const title = headingMatch[2].trim();
      if (level === 1 && !chapterTitle) {
        chapterTitle = title;
      }
      flush();
      currentHeading = title;
    } else {
      buffer.push(line);
    }
  }
  flush();

  return { chapterTitle, sections };
}

/**
 * Splits a cleaned markdown chapter into chunks of ~200-400 words with small overlap,
 * preserving all $...$ and $$...$$ LaTeX blocks intact.
 */
export function chunkMarkdownDocument(
  markdown,
  {
    minWords = 200,
    targetWords = 300,
    maxWords = 400,
    overlapWords = 40,
    fallbackHeading = "Overview",
  } = {},
) {
  const { chapterTitle, sections } = parseMarkdownSections(markdown, fallbackHeading);
  const chunks = [];

  for (const section of sections) {
    const paragraphs = splitParagraphsPreservingLatex(section.body);
    if (paragraphs.length === 0) continue;

    let currentParts = [];
    let currentWords = 0;

    const flushCurrent = (withOverlapForNext = false) => {
      if (currentParts.length === 0) return "";
      const text = currentParts.join("\n\n").trim();
      if (text) {
        const wordCount = countWords(text);
        chunks.push({
          heading: section.heading,
          text,
          wordCount,
          tokenCount: estimateTokenCount(text),
        });
      }
      const overlap = withOverlapForNext ? takeTrailingOverlap(text, overlapWords) : "";
      currentParts = [];
      currentWords = 0;
      return overlap;
    };

    for (const para of paragraphs) {
      const paraWords = countWords(para);

      if (paraWords > maxWords) {
        if (currentWords > 0) {
          flushCurrent(false);
        }
        const splitPieces = splitOversizedParagraph(para, maxWords, overlapWords);
        for (const piece of splitPieces) {
          const wordCount = countWords(piece);
          chunks.push({
            heading: section.heading,
            text: piece,
            wordCount,
            tokenCount: estimateTokenCount(piece),
          });
        }
        continue;
      }

      if (currentWords > 0 && currentWords + paraWords > maxWords) {
        const overlap = flushCurrent(true);
        if (overlap) {
          currentParts.push(overlap);
          currentWords = countWords(overlap);
        }
      }

      currentParts.push(para);
      currentWords += paraWords;

      if (currentWords >= targetWords && currentWords >= minWords) {
        const overlap = flushCurrent(true);
        if (overlap) {
          currentParts.push(overlap);
          currentWords = countWords(overlap);
        }
      }
    }

    // Flush remaining text in this section. If it's only the leftover overlap, skip duplicating.
    if (currentParts.length > 0) {
      const remainingText = currentParts.join("\n\n").trim();
      const prevChunk = chunks[chunks.length - 1];
      const isOnlyOverlapOfPrev =
        prevChunk &&
        prevChunk.heading === section.heading &&
        prevChunk.text.endsWith(remainingText);

      if (!isOnlyOverlapOfPrev) {
        // If trailing fragment is very short and fits into previous chunk of same heading, merge it.
        const remainingWords = countWords(remainingText);
        if (
          prevChunk &&
          prevChunk.heading === section.heading &&
          remainingWords < Math.floor(minWords / 2) &&
          prevChunk.wordCount + remainingWords <= maxWords + 40
        ) {
          const merged = `${prevChunk.text}\n\n${remainingText}`.trim();
          prevChunk.text = merged;
          prevChunk.wordCount = countWords(merged);
          prevChunk.tokenCount = estimateTokenCount(merged);
        } else {
          flushCurrent(false);
        }
      }
    }
  }

  return {
    chapterTitle,
    chunks,
  };
}
