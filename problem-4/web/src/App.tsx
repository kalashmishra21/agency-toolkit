import { useEffect, useState } from "react";
import { api, ApiError, type Client } from "./api";
import { Login } from "./components/Login";
import { ClientList } from "./components/ClientList";
import { ClientDetail } from "./components/ClientDetail";
import { Feedback } from "./components/Feedback";
type User = { email: string; agency: string };
export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Client | null>(null);
  const [revision, setRevision] = useState(0);
  async function loadUser() {
    setLoading(true);
    setError("");
    try {
      setUser(await api<User>("/auth/me"));
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401))
        setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void loadUser();
  }, []);
  if (loading || error)
    return (
      <main className="max-w-xl mx-auto p-8">
        <Feedback
          loading={loading}
          error={error}
          retry={() => void loadUser()}
        />
      </main>
    );
  if (!user) return <Login onLogin={() => void loadUser()} />;
  return (
    <main className="max-w-6xl mx-auto p-4 sm:p-8">
      <header className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <p className="eyebrow">{user.agency}</p>
          <h1 className="text-3xl font-semibold mt-2">Clients & tasks</h1>
          <p className="text-slate-500 mt-2">
            A clear view of your client work.
          </p>
        </div>
        <button
          className="secondary"
          onClick={async () => {
            try {
              await api("/auth/logout", "POST");
              setUser(null);
              setSelected(null);
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Sign out
        </button>
      </header>
      <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 items-start">
        <ClientList
          selected={selected?.id ?? null}
          onSelect={setSelected}
          onClearSelection={() => setSelected(null)}
          revision={revision}
          onChange={() => setRevision((n) => n + 1)}
        />
        {selected ? (
          <ClientDetail
            key={selected.id}
            client={selected}
            onChange={(client) => {
              setSelected(client);
              setRevision((n) => n + 1);
            }}
            onArchive={() => {
              setSelected(null);
              setRevision((n) => n + 1);
            }}
          />
        ) : (
          <section className="panel min-h-64 flex items-center justify-center text-slate-500">
            Select a client to view their tasks.
          </section>
        )}
      </div>
    </main>
  );
}
