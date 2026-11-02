"use client";
import { useState } from "react";
import Link from "next/link";
import { GoogleSignIn } from "./google-signin";
import { LogIn, Eye, EyeOff, BriefcaseBusiness, ArrowRight, AlertCircle, Loader2 } from "@/lib/icons";
import { ApiError, apiClient, setAccessToken } from "@/lib/api/client";
import { publicAppHref, roleAppHref } from "@/lib/role-apps";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [needsCode, setNeedsCode] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await apiClient("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, ...(needsCode && otp.trim() ? { otp: otp.trim() } : {}) }),
      });
      setAccessToken(res.data.accessToken);
      // Force a reload so useAuthProfile re-runs and picks up the token
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/company/dashboard";
    } catch (err) {
      const code = err instanceof ApiError ? (err.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
      if (code === "TWO_FACTOR_REQUIRED") { setNeedsCode(true); setError(""); }
      else if (code === "TWO_FACTOR_INVALID") setError("That verification code is not correct. Try again, or use a recovery code.");
      else setError(err instanceof Error ? err.message : "Sign-in failed. Please verify your credentials.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      id="main-content"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 16px",
        background: "linear-gradient(180deg, #f8fafd 0%, #f1f5f9 100%)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 440,
          background: "#ffffff",
          borderRadius: 20,
          border: "1px solid #e2e8f0",
          boxShadow: "0 10px 30px -5px rgba(0, 0, 0, 0.05), 0 0 0 1px rgba(0, 0, 0, 0.02)",
          padding: "36px 32px",
        }}
      >
        {/* Workspace Brand Badge */}
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <Link
            href={publicAppHref("/")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              textDecoration: "none",
              marginBottom: 16,
            }}
          >
            <span
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                boxShadow: "0 4px 12px rgba(15, 23, 42, 0.25)",
              }}
            >
              <BriefcaseBusiness size={20} />
            </span>
          </Link>
          <div style={{ display: "inline-block", padding: "4px 12px", background: "#f1f5f9", color: "#334155", borderRadius: 9999, fontSize: 12, fontWeight: 700, letterSpacing: "0.02em", marginBottom: 10 }}>
            Company Portal
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", margin: "0 0 8px", letterSpacing: "-0.02em" }}>
            Sign in to Company Portal
          </h1>
          <p style={{ fontSize: 14, color: "#64748b", margin: 0, lineHeight: 1.5 }}>
            Manage your roles, review applicant proofs, and hire skilled builders.
          </p>
        </div>

        {/* Error Banner */}
        {error && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "12px 14px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: 12,
              color: "#991b1b",
              fontSize: 13,
              lineHeight: 1.4,
              marginBottom: 20,
            }}
          >
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Email Field */}
          <div>
            <label
              htmlFor="email"
              style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 6 }}
            >
              Work email
            </label>
            <input
              id="email"
              data-testid="login-email"
              type="email"
              required
              autoComplete="username"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                width: "100%",
                height: 46,
                padding: "0 16px",
                borderRadius: 10,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                fontSize: 14,
                color: "#0f172a",
                outline: "none",
                transition: "border-color 0.18s, box-shadow 0.18s",
                boxSizing: "border-box",
              }}
              onFocus={(e) => {
                e.target.style.borderColor = "#0f172a";
                e.target.style.boxShadow = "0 0 0 3px rgba(15, 23, 42, 0.1)";
              }}
              onBlur={(e) => {
                e.target.style.borderColor = "#cbd5e1";
                e.target.style.boxShadow = "none";
              }}
            />
          </div>

          {/* Password Field */}
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <label
                htmlFor="password"
                style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                style={{ fontSize: 12, fontWeight: 500, color: "#0066FF", textDecoration: "none" }}
              >
                Forgot password?
              </Link>
            </div>
            <div style={{ position: "relative" }}>
              <input
                id="password"
                data-testid="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{
                  width: "100%",
                  height: 46,
                  padding: "0 44px 0 16px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  fontSize: 14,
                  color: "#0f172a",
                  outline: "none",
                  transition: "border-color 0.18s, box-shadow 0.18s",
                  boxSizing: "border-box",
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = "#0f172a";
                  e.target.style.boxShadow = "0 0 0 3px rgba(15, 23, 42, 0.1)";
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = "#cbd5e1";
                  e.target.style.boxShadow = "none";
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: "absolute",
                  right: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  padding: 4,
                  cursor: "pointer",
                  color: "#94a3b8",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {needsCode && (
            <div>
              <label htmlFor="otp" style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
                Verification code
              </label>
              <input
                id="otp"
                data-testid="login-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                placeholder="6-digit code or a recovery code"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                style={{ width: "100%", height: 46, padding: "0 16px", borderRadius: 10, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 14, color: "#0f172a", outline: "none", boxSizing: "border-box", letterSpacing: "0.08em" }}
              />
              <p style={{ fontSize: 12, color: "#64748b", margin: "6px 0 0" }}>Open your authenticator app and enter the current code, or use one of your saved recovery codes.</p>
            </div>
          )}

          {/* Submit Action */}
          <button
            type="submit"
            data-testid="login-submit"
            disabled={busy}
            style={{
              width: "100%",
              height: 46,
              borderRadius: 9999,
              background: busy ? "#64748b" : "#0f172a",
              color: "#ffffff",
              border: "none",
              fontSize: 14,
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              cursor: busy ? "not-allowed" : "pointer",
              boxShadow: "0 4px 14px rgba(15, 23, 42, 0.25)",
              transition: "all 0.18s ease",
              marginTop: 4,
            }}
          >
            {busy ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Signing in…
              </>
            ) : (
              <>
                <LogIn size={16} />
                Sign in to Company Portal
              </>
            )}
          </button>

          {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && <GoogleSignIn app="company"/>}
        </form>

        {/* Workspace Switch & Signup Links */}
        <div style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid #f1f5f9", textAlign: "center", display: "flex", flexDirection: "column", gap: 10 }}>
          <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>
            Need a company account?{" "}
            <a
              href={publicAppHref("/signup?role=COMPANY_USER")}
              style={{ fontWeight: 600, color: "#0066FF", textDecoration: "none" }}
            >
              Sign up
            </a>
          </p>

          <a
            href={roleAppHref("user", "/dashboard")}
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "#475569",
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              padding: "6px 12px",
              borderRadius: 8,
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              transition: "all 0.15s",
            }}
          >
            Are you a Proof Builder? Sign in here <ArrowRight size={13} />
          </a>
        </div>
      </div>
    </main>
  );
}
