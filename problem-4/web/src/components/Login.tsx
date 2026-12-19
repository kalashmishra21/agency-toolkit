import { useState } from "react";
import { api } from "../api";
import { Feedback } from "./Feedback";
export function Login({ onLogin }: { onLogin: () => void }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <main className="max-w-md mx-auto px-6 py-20">
      <p className="eyebrow">AGENCY TOOLKIT</p>
      <h1 className="text-3xl font-semibold mt-3">Welcome back</h1>
      <p className="text-slate-500 mt-2 mb-8">
        Sign in to your agency workspace.
      </p>
      <form
        className="panel grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setSaving(true);
          setError("");
          try {
            await api("/auth/login", "POST", {
              email: data.get("email"),
              password: data.get("password"),
            });
            onLogin();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setSaving(false);
          }
        }}
      >
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <Feedback error={error} />
        <button disabled={saving}>{saving ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
