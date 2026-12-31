"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Lock, Mail, User } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { ErrorMessage, FormInput } from "@/components/shared";
import { useAuth } from "@/context/AuthContext";
import { errorText } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((previous) => ({ ...previous, [field]: event.target.value }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await register(form);
      router.push("/dashboard");
    } catch (failure) {
      setError(errorText(failure));
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Create Your Account" subtitle="Join tours and stay connected to your group">
      {error && <ErrorMessage message={error} className="mb-6" />}
      <form onSubmit={handleSubmit} className="space-y-5">
        <FormInput
          label="Full Name"
          id="name"
          autoComplete="name"
          required
          minLength={2}
          value={form.name}
          onChange={set("name")}
          icon={<User className="h-5 w-5" />}
        />
        <FormInput
          label="Email Address"
          id="email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={set("email")}
          icon={<Mail className="h-5 w-5" />}
        />
        <FormInput
          label="Password"
          id="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          helperText="At least 8 characters"
          value={form.password}
          onChange={set("password")}
          icon={<Lock className="h-5 w-5" />}
        />
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          New accounts are for participants. If you are a guide, an administrator will upgrade your
          account after you register.
        </p>
        <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base">
          {loading ? "Creating account..." : "Create Account"}
          {!loading && <ArrowRight className="h-5 w-5" />}
        </button>
      </form>
      <p className="mt-8 border-t border-border pt-6 text-center text-muted-foreground">
        Already have an account?{" "}
        <Link href="/auth/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
