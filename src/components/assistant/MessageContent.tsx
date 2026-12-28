import type { ReactNode } from 'react';

const JAPANESE_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;

/**
 * Defensive safeguard: even if raw or truncated JSON like `{"reply":"...`
 * reaches MessageContent directly, unwrap the `"reply"` string cleanly so
 * students never see raw JSON braces or escape sequences.
 */
export function unwrapPossiblyMalformedJsonReply(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!unfenced.startsWith('{') || !/"reply"\s*:/.test(unfenced)) {
    return raw;
  }

  try {
    const parsed = JSON.parse(unfenced) as { reply?: unknown };
    if (typeof parsed.reply === 'string' && parsed.reply.trim()) {
      return parsed.reply;
    }
  } catch {
    // Fall through to character-by-character JSON string extractor
  }

  const keyMatch = /"reply"\s*:\s*"/.exec(unfenced);
  if (!keyMatch) return raw;

  let i = keyMatch.index + keyMatch[0].length;
  let out = '';
  while (i < unfenced.length) {
    const ch = unfenced[i];
    if (ch === '"') break;
    if (ch === '\\') {
      if (i + 1 >= unfenced.length) break;
      const next = unfenced[i + 1];
      if (next === 'n') {
        out += '\n';
        i += 2;
      } else if (next === 'r') {
        i += 2;
      } else if (next === 't') {
        out += '\t';
        i += 2;
      } else if (next === '"' || next === '\\' || next === '/') {
        out += next;
        i += 2;
      } else if (next === 'u' && i + 5 < unfenced.length) {
        const hex = unfenced.slice(i + 2, i + 6);
        const code = Number.parseInt(hex, 16);
        if (!Number.isNaN(code)) {
          out += String.fromCharCode(code);
          i += 6;
        } else {
          i += 2;
        }
      } else {
        out += next;
        i += 2;
      }
      continue;
    }
    out += ch;
    i += 1;
  }

  return out.trim() || raw;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index);
      tokens.push(
        <span
          key={`${keyPrefix}-t-${partIdx++}`}
          className={JAPANESE_CHAR_RE.test(plain) ? 'font-jp' : undefined}
        >
          {plain}
        </span>
      );
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      const inner = token.slice(2, -2);
      tokens.push(
        <strong
          key={`${keyPrefix}-b-${partIdx++}`}
          className={`font-semibold text-[var(--text-primary)] ${
            JAPANESE_CHAR_RE.test(inner) ? 'font-jp' : ''
          }`}
        >
          {inner}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const inner = token.slice(1, -1);
      tokens.push(
        <code
          key={`${keyPrefix}-c-${partIdx++}`}
          className="font-mono-data text-[12px] px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
        >
          {inner}
        </code>
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    const rest = text.slice(lastIndex);
    tokens.push(
      <span
        key={`${keyPrefix}-r-${partIdx++}`}
        className={JAPANESE_CHAR_RE.test(rest) ? 'font-jp' : undefined}
      >
        {rest}
      </span>
    );
  }

  return tokens;
}

function parseTableCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableDividerLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = parseTableCells(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function isTableRowLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes('|') && parseTableCells(trimmed).length >= 2;
}

interface MessageContentProps {
  content: string;
}

export function MessageContent({ content }: MessageContentProps) {
  const safeContent = unwrapPossiblyMalformedJsonReply(content);
  const lines = safeContent.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx].trim();

    if (!line) {
      idx += 1;
      continue;
    }

    // Markdown table: header row + separator row (| --- | --- |) + body rows
    if (
      idx + 1 < lines.length &&
      isTableRowLine(line) &&
      isTableDividerLine(lines[idx + 1])
    ) {
      const startIdx = idx;
      const headers = parseTableCells(line);
      idx += 2;
      const rows: string[][] = [];
      while (idx < lines.length && isTableRowLine(lines[idx])) {
        rows.push(parseTableCells(lines[idx]));
        idx += 1;
      }

      blocks.push(
        <div
          key={`tbl-${startIdx}`}
          className="overflow-x-auto -mx-1 px-1 py-0.5"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-default)]">
                {headers.map((h, hIdx) => (
                  <th
                    key={`th-${startIdx}-${hIdx}`}
                    className="py-2 pr-3 font-semibold text-[var(--text-primary)] whitespace-nowrap"
                  >
                    {renderInline(h, `th-${startIdx}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((row, rIdx) => (
                <tr key={`tr-${startIdx}-${rIdx}`}>
                  {headers.map((_, cIdx) => {
                    const cell = row[cIdx] ?? '';
                    const looksNumeric = /^[¥₱$+\-\d.,:/%~ ]+$/.test(cell);
                    return (
                      <td
                        key={`td-${startIdx}-${rIdx}-${cIdx}`}
                        className={`py-2 pr-3 text-[var(--text-secondary)] align-top ${
                          looksNumeric ? 'font-mono-data tabular-nums whitespace-nowrap' : ''
                        }`}
                      >
                        {renderInline(cell, `td-${startIdx}-${rIdx}-${cIdx}`)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Markdown heading (# / ## / ###)
    if (/^#{1,3}\s+/.test(line)) {
      const headingText = line.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <p
          key={`h-${idx}`}
          className="text-sm font-semibold text-[var(--text-primary)] pt-1 first:pt-0"
        >
          {renderInline(headingText, `h-${idx}`)}
        </p>
      );
      idx += 1;
      continue;
    }

    // Unordered bullet list
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      const startIdx = idx;
      while (idx < lines.length && /^[-*•]\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^[-*•]\s+/, ''));
        idx += 1;
      }
      blocks.push(
        <ul
          key={`ul-${startIdx}`}
          className="space-y-1.5 pl-4 list-disc marker:text-[var(--text-muted)]"
        >
          {items.map((item, i) => (
            <li key={`li-${startIdx}-${i}`} className="text-sm leading-relaxed">
              {renderInline(item, `ul-${startIdx}-${i}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered numbered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      const startIdx = idx;
      while (idx < lines.length && /^\d+\.\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^\d+\.\s+/, ''));
        idx += 1;
      }
      blocks.push(
        <ol
          key={`ol-${startIdx}`}
          className="space-y-1.5 pl-4 list-decimal marker:text-[var(--text-muted)]"
        >
          {items.map((item, i) => (
            <li key={`oli-${startIdx}-${i}`} className="text-sm leading-relaxed">
              {renderInline(item, `ol-${startIdx}-${i}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph
    const paraLines: string[] = [];
    const startIdx = idx;
    while (
      idx < lines.length &&
      lines[idx].trim() !== '' &&
      !/^#{1,3}\s+/.test(lines[idx].trim()) &&
      !/^[-*•]\s+/.test(lines[idx].trim()) &&
      !/^\d+\.\s+/.test(lines[idx].trim()) &&
      !(idx + 1 < lines.length && isTableRowLine(lines[idx]) && isTableDividerLine(lines[idx + 1]))
    ) {
      paraLines.push(lines[idx].trim());
      idx += 1;
    }

    blocks.push(
      <p key={`p-${startIdx}`} className="text-sm leading-relaxed break-words">
        {renderInline(paraLines.join(' '), `p-${startIdx}`)}
      </p>
    );
  }

  return <div className="space-y-2">{blocks}</div>;
}
