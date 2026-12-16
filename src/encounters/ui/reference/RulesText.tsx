/**
 * @file Shows rules text the way the reference stores it: one paragraph per
 * line, **bold** and *italic* runs, "- " bullet lists and "|" tables.
 */
import type { ReactNode } from 'react';

/** Turns **bold** and *italic* / _italic_ runs into elements. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g).map((part, i) => {
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (/^(\*.+\*|_.+_)$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

/** The cells of a "| a | b |" row. */
const cells = (line: string) => line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** A Markdown table: the first row is the header, a "|---|" row is skipped. */
function Table({ lines }: { lines: string[] }) {
  const rows = lines.filter((l) => !/^\|[\s:|-]+\|?$/.test(l)).map(cells);
  const [head, ...body] = rows;
  return (
    <table className="rules-table">
      <thead>
        <tr>{head.map((c, i) => <th key={i}>{inline(c)}</th>)}</tr>
      </thead>
      <tbody>
        {body.map((r, i) => (
          <tr key={i}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rules text as paragraphs, lists and tables. */
export function RulesText({ text }: { text: string }) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; ) {
    // take(): the run of lines from i that pass the test.
    const take = (test: (l: string) => boolean) => {
      const run: string[] = [];
      while (i < lines.length && test(lines[i])) run.push(lines[i++]);
      return run;
    };
    const line = lines[i];
    if (line.startsWith('|')) {
      blocks.push(<Table key={i} lines={take((l) => l.startsWith('|'))} />);
    } else if (/^[-*•]\s/.test(line)) {
      const key = i;
      blocks.push(
        <ul key={key}>
          {take((l) => /^[-*•]\s/.test(l)).map((l, j) => <li key={j}>{inline(l.replace(/^[-*•]\s+/, ''))}</li>)}
        </ul>,
      );
    } else {
      blocks.push(<p key={i}>{inline(line)}</p>);
      i++;
    }
  }
  return <div className="rules-text">{blocks}</div>;
}
