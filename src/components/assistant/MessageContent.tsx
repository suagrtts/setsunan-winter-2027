import type { ReactNode } from 'react';

const JAPANESE_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;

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

interface MessageContentProps {
  content: string;
}

export function MessageContent({ content }: MessageContentProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx].trim();

    if (!line) {
      idx += 1;
      continue;
    }

    // Markdown heading (### or ##) -> crisp bold line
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
        <ul key={`ul-${startIdx}`} className="space-y-1.5 pl-4 list-disc marker:text-[var(--text-muted)]">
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
        <ol key={`ol-${startIdx}`} className="space-y-1.5 pl-4 list-decimal marker:text-[var(--text-muted)]">
          {items.map((item, i) => (
            <li key={`oli-${startIdx}-${i}`} className="text-sm leading-relaxed">
              {renderInline(item, `ol-${startIdx}-${i}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph (group contiguous plain lines)
    const paraLines: string[] = [];
    const startIdx = idx;
    while (
      idx < lines.length &&
      lines[idx].trim() !== '' &&
      !/^#{1,3}\s+/.test(lines[idx].trim()) &&
      !/^[-*•]\s+/.test(lines[idx].trim()) &&
      !/^\d+\.\s+/.test(lines[idx].trim())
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
