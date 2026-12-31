"use client";

import { useState } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { ErrorMessage, FormInput } from "@/components/shared";
import { api, errorText } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api.post("/auth/forgot-password", { email });
      setSent(true);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Forgot Password?" subtitle="Request a link to choose a new one">
      {error && <ErrorMessage message={error} className="mb-6" />}
      {sent ? (
        <div role="status" className="space-y-3 rounded-lg bg-muted p-4 text-sm">
          <p className="font-medium">Request received.</p>
          <p className="text-muted-foreground">
            If {email} has an account, ask your administrator for the reset link. It works once and
            expires after an hour.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormInput
            label="Email Address"
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            icon={<Mail className="h-5 w-5" />}
          />
          <button type="submit" disabled={loading} className="btn-primary w-full py-3.5">
            {loading ? "Sending..." : "Request Reset"}
          </button>
        </form>
      )}
      <p className="mt-8 text-center text-sm">
        <Link href="/auth/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
