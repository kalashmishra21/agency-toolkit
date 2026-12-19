import { useState } from "react";
import { api, type Client, type Task } from "../api";
import { useResource } from "../hooks/useResource";
import { Feedback } from "./Feedback";
import { TaskCard } from "./TaskCard";
export function ClientDetail({
  client,
  onChange,
  onArchive,
}: {
  client: Client;
  onChange: (client: Client) => void;
  onArchive: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const todayUtc = new Date().toISOString().slice(0, 10);
  const {
    data: tasks,
    loading,
    error: loadError,
  } = useResource<Task[]>("/clients/" + client.id + "/tasks", revision);
  async function updateTask(id: number, data: unknown) {
    setSaving(true);
    setError("");
    try {
      await api("/tasks/" + id, "PATCH", data);
      setRevision((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="panel">
      <h2 className="text-xl font-semibold break-words">{client.name}</h2>
      <Feedback error={error} />
      <form
        key={client.name + client.status}
        className="grid sm:grid-cols-2 gap-3 mt-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setSaving(true);
          setError("");
          try {
            onChange(
              await api<Client>("/clients/" + client.id, "PATCH", {
                name: data.get("name"),
                status: data.get("status"),
              }),
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setSaving(false);
          }
        }}
      >
        <label>
          Client name
          <input
            name="name"
            defaultValue={client.name}
            required
            maxLength={200}
          />
        </label>
        <label>
          Status
          <select name="status" defaultValue={client.status}>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
          </select>
        </label>
        <button disabled={saving}>Save changes</button>
        <button
          type="button"
          className="secondary"
          disabled={saving}
          onClick={async () => {
            if (
              !window.confirm(
                "Archive " +
                  client.name +
                  "? It will be hidden from the client list.",
              )
            )
              return;
            setSaving(true);
            setError("");
            try {
              await api("/clients/" + client.id, "PATCH", { archived: true });
              onArchive();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          Archive client
        </button>
      </form>
      <div className="border-t border-slate-200 my-6" />
      <h3 className="text-lg font-semibold">Tasks</h3>
      <Feedback
        loading={loading}
        error={loadError}
        retry={() => setRevision((n) => n + 1)}
      />
      {!loading && !loadError && !tasks?.length && (
        <p className="py-5 text-slate-500">
          No tasks yet. Add the first task below.
        </p>
      )}
      <div className="grid gap-3 mt-4">
        {tasks?.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            tasks={tasks}
            saving={saving}
            onSave={updateTask}
          />
        ))}
      </div>
      <form
        className="grid gap-3 mt-6"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          const dueDate = String(data.get("dueDate"));
          if (dueDate < new Date().toISOString().slice(0, 10)) {
            setError("Due date must be today or later (UTC)");
            return;
          }
          setSaving(true);
          setError("");
          try {
            await api("/clients/" + client.id + "/tasks", "POST", {
              title: data.get("title"),
              dueDate,
            });
            form.reset();
            setRevision((n) => n + 1);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setSaving(false);
          }
        }}
      >
        <label>
          Task title
          <input
            name="title"
            required
            maxLength={300}
            placeholder="What needs to be done?"
          />
        </label>
        <label>
          Due date (UTC)
          <input name="dueDate" type="date" min={todayUtc} required />
        </label>
        <button disabled={saving}>Add task</button>
      </form>
    </section>
  );
}
