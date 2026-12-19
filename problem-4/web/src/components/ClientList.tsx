import { useState } from "react";
import { api, type Client } from "../api";
import { useResource } from "../hooks/useResource";
import { Feedback } from "./Feedback";
export function ClientList({
  selected,
  onSelect,
  onClearSelection,
  revision,
  onChange,
}: {
  selected: number | null;
  onSelect: (client: Client) => void;
  onClearSelection: () => void;
  revision: number;
  onChange: () => void;
}) {
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [cursor, setCursor] = useState<number>();
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const {
    data,
    loading,
    error: loadError,
  } = useResource<{ items: Client[]; nextCursor: number | null }>(
    "/clients?archived=" +
      archived +
      "&search=" +
      encodeURIComponent(search) +
      (cursor ? "&cursor=" + cursor : ""),
    revision + retry,
  );
  return (
    <section className="panel">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-semibold">Clients</h2>
        <span className="text-sm text-slate-500">20 per page</span>
      </div>
      <div role="group" aria-label="Client view" className="flex gap-2 mb-5">
        <button
          type="button"
          className={archived ? "secondary" : ""}
          aria-pressed={!archived}
          onClick={() => {
            setArchived(false);
            setCursor(undefined);
            onClearSelection();
          }}
        >
          Current
        </button>
        <button
          type="button"
          className={archived ? "" : "secondary"}
          aria-pressed={archived}
          onClick={() => {
            setArchived(true);
            setCursor(undefined);
            onClearSelection();
          }}
        >
          Archived
        </button>
      </div>
      <label>
        Search by name
        <input
          type="search"
          value={search}
          placeholder="Find a client…"
          onChange={(e) => {
            setSearch(e.target.value);
            setCursor(undefined);
          }}
        />
      </label>
      {!archived && (
        <form
          className="flex flex-wrap gap-2 my-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            setSaving(true);
            setError("");
            try {
              await api("/clients", "POST", {
                name: new FormData(form).get("name"),
              });
              form.reset();
              setCursor(undefined);
              onChange();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          <input
            name="name"
            required
            maxLength={200}
            aria-label="New client name"
            placeholder="New client name"
            className="flex-1 w-36"
          />
          <button disabled={saving}>Add client</button>
        </form>
      )}
      <Feedback error={error} />
      <Feedback
        loading={loading}
        error={loadError}
        retry={() => setRetry((n) => n + 1)}
      />
      {!loading && !loadError && data?.items.length === 0 && (
        <p className="py-8 text-slate-500">
          {search
            ? "No matching clients."
            : archived
              ? "No archived clients."
              : "Add your first client to get started."}
        </p>
      )}
      <div className="grid gap-2">
        {data?.items.map((client) => (
          <div key={client.id} className="flex gap-2 items-center">
            <button
              type="button"
              className={
                "client-row " + (selected === client.id ? "selected" : "")
              }
              disabled={archived}
              onClick={() => onSelect(client)}
            >
              <span className="break-words">{client.name}</span>
              <span className="badge">{client.status}</span>
            </button>
            {archived && (
              <button
                type="button"
                className="secondary"
                disabled={restoringId === client.id}
                onClick={async () => {
                  setRestoringId(client.id);
                  setError("");
                  try {
                    await api("/clients/" + client.id, "PATCH", {
                      archived: false,
                    });
                    onChange();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setRestoringId(null);
                  }
                }}
              >
                Restore
              </button>
            )}
          </div>
        ))}
      </div>
      <nav
        aria-label="Client pages"
        className="flex justify-between mt-5 gap-2"
      >
        <button
          className="secondary"
          disabled={!cursor || loading}
          onClick={() => setCursor(undefined)}
        >
          First page
        </button>
        <button
          className="secondary"
          disabled={!data?.nextCursor || loading}
          onClick={() => setCursor(data!.nextCursor!)}
        >
          Next page
        </button>
      </nav>
    </section>
  );
}
