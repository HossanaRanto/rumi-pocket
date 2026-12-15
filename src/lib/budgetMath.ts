/** Budget arithmetic shared by pages (pure). */

type Line = { id: string; parentId: string | null; planned: number; actual: number };
type Amounts = { planned: number; actual: number };

const round2 = (n: number) => Math.round(n * 100) / 100;
const sumPlanned = (children: Amounts[]) => children.reduce((a, c) => a + c.planned, 0);

/**
 * What a main line plans. Its own amount is the limit and sub-expenses are taken out of it;
 * if they add up to more (or the line has no amount of its own), their sum is the plan.
 */
export function linePlanned(own: number, children: Amounts[]): number {
  return round2(Math.max(own, sumPlanned(children)));
}

/**
 * What's left of a main line's amount that no planned sub-expense has claimed: its own amount, less the
 * planned sub-expenses, less payments on the line itself and whatever sub-expenses spent beyond their plan.
 */
export function unassignedLeft(parent: Amounts, children: Amounts[]): number {
  const overspent = children.reduce((a, c) => a + Math.max(c.actual - c.planned, 0), 0);
  return round2(Math.max(parent.planned - sumPlanned(children) - overspent - parent.actual, 0));
}

/**
 * What's still to pay on a budget's lines. Each main line counts on its own, so one overspent line
 * doesn't hide what's still due on another. `parent.planned` is the line's own amount.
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
    const overspent = children.reduce((a, c) => a + Math.max(c.actual - c.planned, 0), 0);
    const unassigned = Math.max(p.planned - sumPlanned(children) - overspent, 0);
    due += Math.max(childDue + unassigned - p.actual, 0);
  }
  return round2(due);
}
