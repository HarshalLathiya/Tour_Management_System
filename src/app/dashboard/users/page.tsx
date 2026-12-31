"use client";

import { useState } from "react";
import { UserCog } from "lucide-react";
import {
  ConfirmButton,
  EmptyState,
  ErrorMessage,
  LoadingCard,
  Modal,
  PageHeader,
  RequireRole,
} from "@/components/features";
import { useAuth } from "@/context/AuthContext";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import type { SessionUser, UserRole } from "@/types/api";

const ROLES: Record<UserRole, string> = {
  tourist: "Participant",
  guide: "Guide",
  admin: "Administrator",
};

interface RoleChange {
  person: SessionUser;
  role: UserRole;
}

function UsersContent() {
  const { user } = useAuth();
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [change, setChange] = useState<RoleChange | null>(null);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const { busy, run } = useAction();
  const { data, error, reload } = useApi<SessionUser[]>(
    `/users?search=${encodeURIComponent(search)}${role ? `&role=${role}` : ""}`
  );

  return (
    <div>
      <PageHeader
        title="Users"
        description="People register as participants. Make someone a guide or administrator here."
      />
      <form
        className="mb-6 flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim());
        }}
      >
        <input
          type="search"
          className="input sm:w-72"
          aria-label="Search by name or email"
          placeholder="Search by name or email"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <select
          className="input w-40"
          aria-label="Filter by role"
          value={role}
          onChange={(event) => setRole(event.target.value)}
        >
          <option value="">All roles</option>
          {Object.entries(ROLES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-outline">
          Search
        </button>
      </form>
      {error && <ErrorMessage message={error} variant="card" />}
      {!data && !error && <LoadingCard />}
      {data?.length === 0 && <EmptyState icon={UserCog} title="No matching users" />}
      {data && data.length > 0 && (
        <ul className="card divide-y divide-border">
          {data.map((person) => (
            <li key={person.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-48 flex-1">
                <p className="font-medium">{person.name}</p>
                <p className="text-sm text-muted-foreground">{person.email}</p>
              </div>
              {person.id === user?.id ? (
                <span className="text-sm text-muted-foreground">You ({ROLES[person.role]})</span>
              ) : (
                <>
                  <select
                    className="input w-40"
                    aria-label={`Role of ${person.name}`}
                    value={person.role}
                    onChange={(event) =>
                      setChange({ person, role: event.target.value as UserRole })
                    }
                  >
                    {Object.entries(ROLES).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <ConfirmButton
                    title={`Reset password for ${person.name}?`}
                    description="You get a one-time link to pass on. Anyone who has it can set a new password, so share it privately."
                    confirmLabel="Create link"
                    onConfirm={async () => {
                      const { link } = await api.post<{ link: string }>(
                        `/users/${person.id}/reset-link`
                      );
                      setResetLink(link);
                    }}
                  >
                    Reset password
                  </ConfirmButton>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={!!change}
        onClose={() => setChange(null)}
        title="Change role?"
        description={
          change
            ? `${change.person.name} becomes ${ROLES[change.role].toLowerCase()} and has to sign in again.`
            : undefined
        }
      >
        <button
          type="button"
          className="btn-primary w-full"
          disabled={busy}
          onClick={async () => {
            if (!change) return;
            const { person, role: next } = change;
            await run(() => api.put(`/users/${person.id}/role`, { role: next }), "Role changed");
            setChange(null);
            void reload();
          }}
        >
          Change role
        </button>
      </Modal>
      <Modal
        open={!!resetLink}
        onClose={() => setResetLink(null)}
        title="Password reset link"
        description="Works once and expires after an hour. It is not shown again."
      >
        <input
          className="input"
          readOnly
          aria-label="Password reset link"
          value={resetLink ?? ""}
          onFocus={(event) => event.target.select()}
        />
        <button
          type="button"
          className="btn-primary w-full"
          onClick={() => run(() => navigator.clipboard.writeText(resetLink ?? ""), "Link copied")}
        >
          Copy link
        </button>
      </Modal>
    </div>
  );
}

export default function UsersPage() {
  return (
    <RequireRole roles={["admin"]}>
      <UsersContent />
    </RequireRole>
  );
}
