"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

type AuthMode = "signin" | "signup";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "signup") {
      setMode("signup");
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const supabase = createClient();

      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { display_name: name.trim() },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (authError) throw authError;

        if (data.session) {
          router.push("/profile");
          router.refresh();
        } else {
          setMessage(
            "Account created. Check your email for the confirmation link, then sign in."
          );
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (authError) throw authError;

        router.push("/profile");
        router.refresh();
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const isSignup = mode === "signup";

  return (
    <main
      style={{
        minHeight: "calc(100vh - 78px)",
        display: "grid",
        placeItems: "center",
        padding: "56px 20px",
        background:
          "radial-gradient(circle at 50% 10%, rgba(54,214,197,.13), transparent 38%), var(--paper)",
      }}
    >
      <section
        style={{
          width: "min(100%, 470px)",
          padding: "clamp(25px, 5vw, 42px)",
          border: "1px solid var(--line)",
          borderRadius: 18,
          background: "linear-gradient(145deg, #102238, #0b192a)",
          boxShadow: "0 24px 80px rgba(0,0,0,.3)",
        }}
      >
        <Link
          href="/"
          className="brand"
          style={{ marginBottom: 35, display: "inline-flex" }}
        >
          <span className="brand-mark">B</span>
          <span className="brand-name">
            <span className="brand-brilli">Brilli</span>
            <span className="brand-moves">Moves</span>
          </span>
        </Link>

        <p className="eyebrow" style={{ marginBottom: 12 }}>
          <span className="eyebrow-line" />
          YOUR CHESS WORKSPACE
        </p>
        <h1 style={{ fontSize: "clamp(2.2rem, 7vw, 3.2rem)", marginBottom: 12 }}>
          {isSignup ? "Create your account." : "Welcome back."}
        </h1>
        <p style={{ color: "var(--muted)", marginBottom: 28 }}>
          {isSignup
            ? "Join BrilliMoves and keep your chess journey in one place."
            : "Sign in to continue your journey, review games, and improve."}
        </p>

        <div
          role="tablist"
          aria-label="Authentication mode"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 5,
            padding: 5,
            marginBottom: 25,
            border: "1px solid var(--line)",
            borderRadius: 9,
            background: "#081626",
          }}
        >
          {(["signin", "signup"] as AuthMode[]).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={mode === item}
              onClick={() => {
                setMode(item);
                setError("");
                setMessage("");
              }}
              style={{
                minHeight: 42,
                border: 0,
                borderRadius: 6,
                background: mode === item ? "var(--teal)" : "transparent",
                color: mode === item ? "#04151b" : "var(--muted)",
                fontWeight: 800,
              }}
            >
              {item === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 17 }}>
          {isSignup && (
            <label style={{ display: "grid", gap: 7, color: "var(--ink)", fontWeight: 650 }}>
              Display name
              <input
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={40}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="How should we call you?"
                style={{ width: "100%", minHeight: 48 }}
              />
            </label>
          )}

          <label style={{ display: "grid", gap: 7, color: "var(--ink)", fontWeight: 650 }}>
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              style={{ width: "100%", minHeight: 48 }}
            />
          </label>

          <label style={{ display: "grid", gap: 7, color: "var(--ink)", fontWeight: 650 }}>
            Password
            <span style={{ position: "relative", display: "block" }}>
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={isSignup ? "new-password" : "current-password"}
                required
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
                style={{
                  width: "100%",
                  minHeight: 48,
                  paddingRight: 52,
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                title={showPassword ? "Hide password" : "Show password"}
                style={{
                  position: "absolute",
                  top: "50%",
                  right: 8,
                  transform: "translateY(-50%)",
                  display: "grid",
                  placeItems: "center",
                  width: 36,
                  height: 36,
                  padding: 0,
                  border: 0,
                  borderRadius: 6,
                  background: "transparent",
                  color: "var(--muted)",
                  cursor: "pointer",
                }}
              >
                {showPassword ? (
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 3l18 18" />
                    <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                    <path d="M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 8.8 4.5 9.5 6.5a10.8 10.8 0 01-3.1 4.4" />
                    <path d="M6.2 6.2C3.9 7.7 2.7 10 2.5 11.5c.3 1.1 1.5 3.1 3.8 4.8A9.8 9.8 0 0012 19c1.1 0 2.1-.2 3-.5" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.5 12s3.4-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.4 6.5-9.5 6.5S2.5 12 2.5 12z" />
                    <circle cx="12" cy="12" r="2.7" />
                  </svg>
                )}
              </button>
            </span>
          </label>

          {error && (
            <p role="alert" style={{ margin: 0, color: "#ff8f8f", fontSize: ".88rem" }}>
              {error}
            </p>
          )}
          {message && (
            <p role="status" style={{ margin: 0, color: "var(--teal)", fontSize: ".88rem" }}>
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="button button-dark"
            style={{ width: "100%", marginTop: 5, minHeight: 49 }}
          >
            {loading
              ? "Please wait..."
              : isSignup
                ? "Create account"
                : "Sign in"}
            {!loading && <span aria-hidden="true">↗</span>}
          </button>
        </form>

        <p style={{ margin: "25px 0 0", color: "var(--muted)", fontSize: ".82rem", textAlign: "center" }}>
          By continuing, you agree to use BrilliMoves responsibly.
        </p>
      </section>
    </main>
  );
}
