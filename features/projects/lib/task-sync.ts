/**
 * Plan how to turn a project's stored tasks into the list submitted from the
 * edit form. Pure, so the tricky rules are unit-tested rather than buried in
 * a database transaction:
 *
 * - Submitted tasks whose id matches a stored task are UPDATED (order, title, done).
 * - Submitted ids that don't belong to this project are treated as NEW tasks,
 *   so a client can never touch another project's tasks by sending its id.
 * - Stored tasks missing from the submission are DELETED.
 * - `completedAt` is set when a task becomes done, kept while it stays done,
 *   and cleared when it's un-done.
 */

export interface StoredTask {
  id: string;
  done: boolean;
  completedAt: Date | null;
}

export interface SubmittedTask {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskWrite {
  title: string;
  done: boolean;
  position: number;
  completedAt: Date | null;
}

export interface TaskSyncPlan {
  update: (TaskWrite & { id: string })[];
  create: TaskWrite[];
  deleteIds: string[];
}

export function completedAtFor(done: boolean, previous: StoredTask | undefined, now: Date): Date | null {
  if (!done) return null;
  return previous?.done && previous.completedAt ? previous.completedAt : now;
}

export function planTaskSync(stored: StoredTask[], submitted: SubmittedTask[], now: Date): TaskSyncPlan {
  const byId = new Map(stored.map((t) => [t.id, t]));
  const kept = new Set<string>();
  const plan: TaskSyncPlan = { update: [], create: [], deleteIds: [] };

  submitted.forEach((task, position) => {
    const previous = byId.get(task.id);
    const write = { title: task.title, done: task.done, position, completedAt: completedAtFor(task.done, previous, now) };
    if (previous && !kept.has(task.id)) {
      kept.add(task.id);
      plan.update.push({ id: task.id, ...write });
    } else {
      plan.create.push(write);
    }
  });

  plan.deleteIds = stored.filter((t) => !kept.has(t.id)).map((t) => t.id);
  return plan;
}
