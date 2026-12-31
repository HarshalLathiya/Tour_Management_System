"use client";

import { useState } from "react";
import { History } from "lucide-react";
import {
  EmptyState,
  ErrorMessage,
  LoadingCard,
  Modal,
  PageHeader,
  RequireRole,
} from "@/components/features";
import { useApi } from "@/hooks/use-api";
import { formatDateTime } from "@/lib/utils";
import type { AuditLog } from "@/types/api";

interface AuditPage {
  logs: AuditLog[];
  page: number;
  total_pages: number;
}

const words = (value: string) => value.toLowerCase().replaceAll("_", " ");

function Values({ title, values }: { title: string; values: Record<string, unknown> | null }) {
  if (!values) return null;
  return (
    <div>
      <h3 className="mb-1 text-sm font-medium">{title}</h3>
      <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs">
        {JSON.stringify(values, null, 2)}
      </pre>
    </div>
  );
}

function AuditLogContent() {
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const { data, error } = useApi<AuditPage>(
    `/audit-logs?page=${page}&search=${encodeURIComponent(search)}`
  );

  return (
    <div>
      <PageHeader title="Audit Log" description="Who changed what, and when" />
      <form
        className="mb-6 flex max-w-lg gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setSearch(draft.trim());
        }}
      >
        <input
          type="search"
          className="input"
          aria-label="Search by person, action or record type"
          placeholder="Search by person, action or record type"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="btn-outline">
          Search
        </button>
      </form>
      {error && <ErrorMessage message={error} variant="card" />}
      {!data && !error && <LoadingCard />}
      {data?.logs.length === 0 && <EmptyState icon={History} title="No matching entries" />}
      {data && data.logs.length > 0 && (
        <>
          <ul className="card divide-y divide-border">
            {data.logs.map((log) => (
              <li key={log.id}>
                <button
                  type="button"
                  className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left hover:bg-muted/50"
                  onClick={() => setSelected(log)}
                >
                  <span>
                    <span className="font-medium">{log.user_name ?? "System"}</span>{" "}
                    <span className="text-muted-foreground">
                      {words(log.action)}, {words(log.entity_type)} #{log.entity_id}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {formatDateTime(log.created_at)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <nav aria-label="Pages" className="mt-4 flex items-center justify-between">
            <button
              type="button"
              className="btn-outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Newer
            </button>
            <span className="text-sm text-muted-foreground">
              Page {data.page} of {Math.max(data.total_pages, 1)}
            </span>
            <button
              type="button"
              className="btn-outline"
              disabled={page >= data.total_pages}
              onClick={() => setPage(page + 1)}
            >
              Older
            </button>
          </nav>
        </>
      )}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${words(selected.action)}, ${words(selected.entity_type)}` : ""}
        description={
          selected
            ? `${selected.user_name ?? "System"}, ${formatDateTime(selected.created_at)}`
            : undefined
        }
      >
        <Values title="Before" values={selected?.old_values ?? null} />
        <Values title="After" values={selected?.new_values ?? null} />
        {!selected?.old_values && !selected?.new_values && (
          <p className="text-sm text-muted-foreground">No further details were recorded.</p>
        )}
      </Modal>
    </div>
  );
}

export default function AuditLogsPage() {
  return (
    <RequireRole roles={["admin"]}>
      <AuditLogContent />
    </RequireRole>
  );
}
