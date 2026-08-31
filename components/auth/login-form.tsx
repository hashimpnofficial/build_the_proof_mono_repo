"use client";
import { useState } from "react";
import { LogIn, Eye, EyeOff } from "lucide-react";
import { apiClient, setAccessToken } from "@/lib/api/client";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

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
          <div style={{ position: 'relative' }}>
            <input id="password" data-testid="login-password" className="input" type={showPassword ? "text" : "password"} required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} style={{ paddingRight: '2.5rem', width: '100%' }} />
            <button 
              type="button" 
              onClick={() => setShowPassword(!showPassword)} 
              style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted, #666)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        {error && <p className="badge badge-danger field-full">{error}</p>}
        <div className="field-full actions">
          <button className="btn" type="submit" data-testid="login-submit" disabled={busy}><LogIn size={16}/> {busy ? "Signing in…" : "Sign in"}</button>
        </div>
        
        <div className="field-full" style={{ textAlign: 'center', marginTop: '1rem' }}>
          <button 
            type="button" 
            className="btn btn-secondary" 
            style={{ width: '100%' }}
            onClick={() => setError("Google login requires @react-oauth/google to fetch the code. The backend POST /auth/google endpoint is ready.")}
          >
            Continue with Google
          </button>
        </div>
      </form>
    </div>
  </main>;
}
