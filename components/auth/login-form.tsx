"use client";
import { useState } from "react";
import { LogIn } from "lucide-react";
import { apiClient, setAccessToken, setRefreshToken } from "@/lib/api/client";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await apiClient('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      setAccessToken(res.data.accessToken);
      setRefreshToken(res.data.refreshToken);
      // Force a reload so useAuthProfile re-runs and picks up the token
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return <main id="main-content" className="container page-section" style={{ maxWidth: 440 }}>
    <div className="card card-pad">
      <h1 style={{ fontSize: 24 }}>Sign in to Company Portal</h1>
      <p className="subtle">Use your Build The Proof company account.</p>
      <form className="form-grid" onSubmit={handleSubmit} style={{ marginTop: 18 }}>
        <div className="field field-full">
          <label htmlFor="email">Email</label>
          <input id="email" data-testid="login-email" className="input" type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div className="field field-full">
          <label htmlFor="password">Password</label>
          <input id="password" data-testid="login-password" className="input" type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        {error && <p className="badge badge-danger field-full">{error}</p>}
        <div className="field-full actions">
          <button className="btn" type="submit" data-testid="login-submit" disabled={busy}><LogIn size={16}/> {busy ? "Signing in…" : "Sign in"}</button>
        </div>
      </form>
    </div>
  </main>;
}
