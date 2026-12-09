import React from 'react';

type Seg = { t: 'same' | 'del' | 'add'; s: string };

function tokenize(s: string): string[] {
  return s.split(/(\s+)/).filter((p) => p.length > 0);
}

function diffWords(a: string, b: string): { oldSeg: Seg[]; newSeg: Seg[] } {
  const aw = tokenize(a);
  const bw = tokenize(b);
  const n = aw.length;
  const m = bw.length;
  // LCS DP
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = aw[i] === bw[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const oldSeg: Seg[] = [];
  const newSeg: Seg[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (aw[i] === bw[j]) {
      oldSeg.push({ t: 'same', s: aw[i] });
      newSeg.push({ t: 'same', s: bw[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      oldSeg.push({ t: 'del', s: aw[i] });
      i++;
    } else {
      newSeg.push({ t: 'add', s: bw[j] });
      j++;
    }
  }
  while (i < n) oldSeg.push({ t: 'del', s: aw[i++] });
  while (j < m) newSeg.push({ t: 'add', s: bw[j++] });
  return { oldSeg, newSeg };
}

// Merge adjacent same-type segments (cleaner rendering)
function compact(segs: Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const s of segs) {
    const last = out[out.length - 1];
    if (last && last.t === s.t) last.s += s.s;
    else out.push({ ...s });
  }
  return out;
}

export function AmendedDiff({
  original,
  current,
  className,
}: {
  original: string | null | undefined;
  current: string | null | undefined;
  className?: string;
}) {
  const a = (original ?? '').toString();
  const b = (current ?? '').toString();
  const { oldSeg, newSeg } = diffWords(a, b);
  const oldC = compact(oldSeg);
  const newC = compact(newSeg);

  return (
    <span className={className}>
      <span className="block">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground mr-1">Original:</span>
        <span className="text-muted-foreground line-through decoration-muted-foreground/60">
          {a.trim().length === 0 ? (
            <span className="italic">—</span>
          ) : (
            oldC.map((s, idx) =>
              s.t === 'del' ? (
                <span key={idx} className="font-bold text-destructive no-underline">
                  {s.s}
                </span>
              ) : (
                <span key={idx}>{s.s}</span>
              )
            )
          )}
        </span>
      </span>
      <span className="block mt-0.5">
        <span className="text-[10px] uppercase tracking-wide text-amber-700 dark:text-amber-300 mr-1">Amended:</span>
        <span className="text-foreground">
          {b.trim().length === 0 ? (
            <span className="italic text-muted-foreground">—</span>
          ) : (
            newC.map((s, idx) =>
              s.t === 'add' ? (
                <span
                  key={idx}
                  className="font-bold text-amber-700 dark:text-amber-300 bg-amber-100/60 dark:bg-amber-900/30 rounded px-0.5"
                >
                  {s.s}
                </span>
              ) : (
                <span key={idx}>{s.s}</span>
              )
            )
          )}
        </span>
      </span>
    </span>
  );
}
