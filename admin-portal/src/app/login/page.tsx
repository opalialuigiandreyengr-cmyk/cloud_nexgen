"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { Brand } from "@/components/PortalUi";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authErr) {
        setError(authErr.message);
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <header className="login-masthead">
        <Brand />
      </header>
      <div className="login-content">
        <div className="login-form-wrap">
          <h1>Sign in to your workspace</h1>
          <p>Use the email and password provided by your organization.</p>
          {error && (
            <div id="sign-in-error" role="alert" className="notice error">
              <AlertCircle size={18} aria-hidden="true" />
              {error}
            </div>
          )}
          <form className="login-form" onSubmit={handleSubmit}>
            <label className="field">
              Email address
              <span className="with-icon">
                <Mail size={18} aria-hidden="true" />
                <input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </span>
            </label>
            <div className="field">
              <label htmlFor="password">Password</label>
              <div className="with-icon password-field">
                <Lock size={18} aria-hidden="true" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="icon-button password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff size={19} aria-hidden="true" />
                  ) : (
                    <Eye size={19} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="button primary login-submit"
              disabled={loading}
            >
              {loading ? "Signing in…" : "Sign in"}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
