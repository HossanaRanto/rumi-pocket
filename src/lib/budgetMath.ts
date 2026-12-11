/** Budget arithmetic shared by pages (pure). */

type Line = { id: string; parentId: string | null; planned: number; actual: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What's still to pay on a budget's lines. Each line counts on its own, so one overspent line
 * doesn't hide what's still due on another. For a line with sub-lines, what's due is the sum of
 * its sub-lines' remaining amounts, less anything paid on the parent line itself.
 */
export function stillToPayOnLines(items: Line[]): number {
  let due = 0;
  for (const p of items.filter((i) => !i.parentId)) {
    const children = items.filter((c) => c.parentId === p.id);
    if (!children.length) {
      due += Math.max(p.planned - p.actual, 0);
      continue;
    }
    const childDue = children.reduce((a, c) => a + Math.max(c.planned - c.actual, 0), 0);
    due += Math.max(childDue - p.actual, 0);
  }
  return round2(due);
}
