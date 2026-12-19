import { type Task } from "../api";
export function TaskCard({
  task,
  tasks,
  saving,
  onSave,
}: {
  task: Task;
  tasks: Task[];
  saving: boolean;
  onSave: (id: number, data: unknown) => Promise<void>;
}) {
  return (
    <article className="border border-slate-200 rounded-lg p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-medium break-words">{task.title}</h4>
          <p className="text-sm text-slate-500">
            Due {task.dueDate.slice(0, 10)}
          </p>
        </div>
        <label>
          <span className="sr-only">Status for {task.title}</span>
          <select
            value={task.status}
            disabled={saving}
            onChange={(e) => void onSave(task.id, { status: e.target.value })}
          >
            <option value="todo">To do</option>
            <option value="in_progress">In progress</option>
            <option value="done">Done</option>
          </select>
        </label>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm text-slate-600">
          Dependencies ({task.dependencies.length})
        </summary>
        <form
          key={JSON.stringify(task.dependencies)}
          className="grid gap-2 mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void onSave(task.id, {
              dependencyIds: new FormData(e.currentTarget)
                .getAll("dependency")
                .map(Number),
            });
          }}
        >
          <p className="text-sm text-slate-500">
            These tasks must be done first.
          </p>
          {tasks
            .filter((t) => t.id !== task.id)
            .map((t) => (
              <label key={t.id} className="checkbox-label">
                <input
                  type="checkbox"
                  name="dependency"
                  value={t.id}
                  defaultChecked={task.dependencies.some(
                    (d) => d.prerequisiteId === t.id,
                  )}
                />
                {t.title}
              </label>
            ))}
          {tasks.length === 1 && <p className="text-sm">No other tasks yet.</p>}
          <button className="secondary justify-self-start" disabled={saving}>
            Save dependencies
          </button>
        </form>
      </details>
    </article>
  );
}
