import React from 'react';

// Deterministic crisp SVG QR pattern generated from the redemption code
export const QrCodeBadge: React.FC<{ code: string; size?: number }> = ({ code, size = 84 }) => {
  const cells = 11;
  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) =>
    (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);

  const rects: React.ReactElement[] = [];
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      let filled = false;
      if (isFinder(r, c)) {
        const lr = r >= cells - 3 ? r - (cells - 3) : r;
        const lc = c >= cells - 3 ? c - (cells - 3) : c;
        filled = lr === 0 || lr === 2 || lc === 0 || lc === 2 || (lr === 1 && lc === 1);
      } else {
        const bit = ((hash >>> ((r * 7 + c * 13) % 24)) ^ (r * 31 + c * 17)) & 1;
        filled = bit === 1;
      }
      if (filled) {
        rects.push(<rect key={`${r}-${c}`} x={c + 1} y={r + 1} width="1" height="1" rx="0.18" fill="currentColor" />);
      }
    }
  }

  return (
    <div data-no-translate="true" className="inline-flex flex-col items-center p-2 rounded-2xl bg-white text-slate-950 border border-slate-200 shadow-sm shrink-0">
      <svg width={size} height={size} viewBox={`0 0 ${cells + 2} ${cells + 2}`} aria-label={`QR ${code}`}>
        {rects}
      </svg>
      <span className="mt-1 font-mono text-[10px] font-extrabold tracking-wider text-slate-800">{code}</span>
    </div>
  );
};
