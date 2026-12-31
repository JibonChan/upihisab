export interface MlkitBounding {
  left?: number | null;
  top?: number | null;
  height?: number | null;
  width?: number | null;
}

export interface MlkitLine {
  text: string;
  bounding?: MlkitBounding;
}

export interface MlkitBlock {
  text: string;
  lines?: MlkitLine[];
}

/**
 * Groups ML Kit OCR lines into visual horizontal rows using vertical bounding-box overlap.
 * Essential for GPay/PhonePe screenshots where merchant names (left) and ₹ amounts (right)
 * are often returned in separate text blocks.
 */
export function reconstructOcrRows(blocks: MlkitBlock[]): string {
  const flatLines: Array<{
    text: string;
    top: number;
    left: number;
    height: number;
    centerY: number;
  }> = [];

  for (const block of blocks) {
    if (Array.isArray(block.lines) && block.lines.length > 0) {
      for (const line of block.lines) {
        const text = line.text?.trim();
        if (!text) continue;
        const top = typeof line.bounding?.top === 'number' ? line.bounding.top : 0;
        const left = typeof line.bounding?.left === 'number' ? line.bounding.left : 0;
        const height =
          typeof line.bounding?.height === 'number' && line.bounding.height > 0
            ? line.bounding.height
            : 24;
        flatLines.push({ text, top, left, height, centerY: top + height / 2 });
      }
    } else if (block.text?.trim()) {
      flatLines.push({ text: block.text.trim(), top: 0, left: 0, height: 24, centerY: 12 });
    }
  }

  if (flatLines.length === 0) return '';

  flatLines.sort((a, b) => a.centerY - b.centerY || a.left - b.left);

  const rows: Array<{ centerY: number; avgHeight: number; items: typeof flatLines }> = [];

  for (const line of flatLines) {
    const existing = rows.find((row) => {
      const tolerance = Math.max(row.avgHeight, line.height) * 0.55;
      return Math.abs(row.centerY - line.centerY) <= tolerance;
    });
    if (existing) {
      existing.items.push(line);
      const count = existing.items.length;
      existing.centerY = existing.items.reduce((s, i) => s + i.centerY, 0) / count;
      existing.avgHeight = existing.items.reduce((s, i) => s + i.height, 0) / count;
    } else {
      rows.push({ centerY: line.centerY, avgHeight: line.height, items: [line] });
    }
  }

  return rows
    .map((row) =>
      row.items
        .sort((a, b) => a.left - b.left)
        .map((i) => i.text)
        .join(' ')
    )
    .join('\n');
}
