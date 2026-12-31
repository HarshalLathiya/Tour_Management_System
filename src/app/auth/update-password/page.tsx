"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { ErrorMessage, FormInput } from "@/components/shared";
import { api, errorText } from "@/lib/api";

export default function UpdatePasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Take the token out of the address bar, so it does not stay in the browser history
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token");
    if (value) {
      setToken(value);
      window.history.replaceState(null, "", window.location.pathname);
    } else {
      setError((current) => current ?? "Open this page from your password reset link.");
    }
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmation) {
      setError("The two passwords do not match");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api.post("/auth/reset-password", { token, password });
      setDone(true);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Choose a New Password">
      {error && !done && !(token && error.startsWith("Open")) && (
        <ErrorMessage message={error} className="mb-6" />
      )}
      {done && (
        <p role="status" className="rounded-lg bg-muted p-4 text-sm">
          Your password is updated and other devices are signed out.
        </p>
      )}
      {token && !done && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormInput
            label="New Password"
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
            helperText="At least 8 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            icon={<Lock className="h-5 w-5" />}
          />
          <FormInput
            label="Repeat New Password"
            id="confirmation"
            type="password"
            autoComplete="new-password"
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            icon={<Lock className="h-5 w-5" />}
          />
          <button type="submit" disabled={loading} className="btn-primary w-full py-3.5">
            {loading ? "Saving..." : "Save Password"}
          </button>
        </form>
      )}
      <p className="mt-8 text-center text-sm">
        <Link href="/auth/login" className="font-semibold text-primary hover:underline">
          Go to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
