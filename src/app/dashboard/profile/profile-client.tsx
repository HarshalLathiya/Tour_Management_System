"use client";

import { Field } from "@/components/features";
import { useAuth } from "@/context/AuthContext";
import { useAction } from "@/hooks/use-api";
import { api } from "@/lib/api";
import type { Session, UserProfile } from "@/types/api";

export function ProfileForm({ profile }: { profile: UserProfile }) {
  const { refreshUser } = useAuth();
  const { busy, run } = useAction();

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim() || null;
    void run(async () => {
      await api.put("/auth/profile", {
        name: value("name") ?? undefined,
        phone: value("phone"),
        emergency_contact_name: value("emergency_contact_name"),
        emergency_contact_phone: value("emergency_contact_phone"),
        health_notes: value("health_notes"),
      });
      await refreshUser();
    }, "Profile saved");
  };

  return (
    <form onSubmit={save} className="card space-y-5 p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" required>
          <input name="name" className="input" minLength={2} defaultValue={profile.name} />
        </Field>
        <Field label="Email" hint="Your email is your sign-in name">
          <input className="input" value={profile.email} disabled readOnly />
        </Field>
        <Field label="Phone">
          <input
            name="phone"
            type="tel"
            className="input"
            maxLength={30}
            autoComplete="tel"
            defaultValue={profile.phone ?? ""}
          />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Emergency contact name">
          <input
            name="emergency_contact_name"
            className="input"
            maxLength={255}
            defaultValue={profile.emergency_contact_name ?? ""}
          />
        </Field>
        <Field label="Emergency contact phone">
          <input
            name="emergency_contact_phone"
            type="tel"
            className="input"
            maxLength={30}
            defaultValue={profile.emergency_contact_phone ?? ""}
          />
        </Field>
      </div>
      <Field label="Health notes" hint="Allergies, medication or conditions your guide should know">
        <textarea
          name="health_notes"
          className="input h-24"
          maxLength={2000}
          defaultValue={profile.health_notes ?? ""}
        />
      </Field>
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={busy}>
          Save profile
        </button>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const { adopt } = useAuth();
  const { busy, run } = useAction();

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const saved = await run(
      async () =>
        adopt(
          await api.put<Session>("/auth/change-password", {
            currentPassword: form.get("currentPassword"),
            newPassword: form.get("newPassword"),
          })
        ),
      "Password changed. Other devices are signed out."
    );
    if (saved) element.reset();
  };

  return (
    <form onSubmit={save} className="card space-y-5 p-6">
      <h2 className="font-semibold">Change password</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Current password" required>
          <input
            name="currentPassword"
            type="password"
            className="input"
            autoComplete="current-password"
          />
        </Field>
        <Field label="New password" hint="At least 8 characters" required>
          <input
            name="newPassword"
            type="password"
            className="input"
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
          />
        </Field>
      </div>
      <div className="flex justify-end">
        <button type="submit" className="btn-outline" disabled={busy}>
          Change password
        </button>
      </div>
    </form>
  );
}
