/**
 * Two-way mapping between database enum values (`IN_PROGRESS`) and the
 * labels the UI uses (`"In progress"`). Keeping the DB values stable and
 * label-free means we can reword the UI without a migration.
 *
 * `satisfies Record<Db, Ui>` at the call site makes TypeScript check that
 * every enum value has exactly one label.
 */
export function enumMap<Db extends string, Ui extends string>(pairs: Record<Db, Ui>) {
  const reverse = new Map<string, Db>();
  for (const [db, ui] of Object.entries(pairs) as [Db, Ui][]) {
    if (reverse.has(ui)) throw new Error(`enumMap: duplicate label "${ui}"`);
    reverse.set(ui, db);
  }
  return {
    toUi: (value: Db): Ui => pairs[value],
    toDb: (label: Ui): Db => {
      const db = reverse.get(label);
      if (db === undefined) throw new Error(`enumMap: unknown label "${label}"`);
      return db;
    },
  };
}
