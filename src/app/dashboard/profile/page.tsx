"use client";

import { ErrorMessage, LoadingCard, PageHeader } from "@/components/shared";
import { useApi } from "@/hooks/use-api";
import type { UserProfile } from "@/types";
import { PasswordForm, ProfileForm } from "@/components/profile/ProfileForms";

export default function ProfilePage() {
  const { data, error } = useApi<UserProfile>("/auth/profile");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="My Profile"
        description="Your guide and the organizers use these details in an emergency"
      />
      {error && <ErrorMessage message={error} variant="card" />}
      {!data && !error && <LoadingCard />}
      {data && (
        <div className="space-y-6">
          <ProfileForm profile={data} />
          <PasswordForm />
        </div>
      )}
    </div>
  );
}
