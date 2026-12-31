"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ConfirmButton, ErrorMessage, Field, Modal } from "@/components/features";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import type { SafetyProtocol } from "@/types/api";

export function ProtocolList({ tourId, canManage }: { tourId: number; canManage: boolean }) {
  const { data, error, reload } = useApi<SafetyProtocol[]>(`/safety?tour_id=${tourId}`);
  const [adding, setAdding] = useState(false);
  const { busy, run } = useAction();

  const add = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const saved = await run(
      () => api.post("/safety", { ...Object.fromEntries(form), tour_id: tourId }),
      "Instruction added"
    );
    if (saved) {
      setAdding(false);
      void reload();
    }
  };

  return (
    <section className="card p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Safety instructions</h2>
        {canManage && (
          <button type="button" className="btn-ghost" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> Add
          </button>
        )}
      </div>
      {error && <ErrorMessage message={error} />}
      {data?.length === 0 && (
        <p className="text-sm text-muted-foreground">None written for this tour yet.</p>
      )}
      <ul className="space-y-4">
        {data?.map((protocol) => (
          <li key={protocol.id} className="flex items-start gap-2">
            <div className="flex-1">
              <p className="text-sm font-medium">
                {protocol.title}{" "}
                <span className="font-normal text-muted-foreground">({protocol.severity})</span>
              </p>
              <p className="whitespace-pre-line text-sm text-muted-foreground">
                {protocol.description}
              </p>
            </div>
            {canManage && (
              <ConfirmButton
                label={`Remove ${protocol.title}`}
                className="btn-ghost p-2"
                title="Remove this instruction?"
                description={protocol.title}
                confirmLabel="Remove"
                destructive
                onConfirm={async () => {
                  await api.delete(`/safety/${protocol.id}`);
                  void reload();
                }}
              >
                <Trash2 className="h-4 w-4" />
              </ConfirmButton>
            )}
          </li>
        ))}
      </ul>
      <Modal open={adding} onClose={() => setAdding(false)} title="Add safety instruction">
        <form onSubmit={add} className="space-y-4">
          <Field label="Title" required>
            <input name="title" className="input" minLength={3} maxLength={255} />
          </Field>
          <Field label="Instruction" required>
            <textarea name="description" className="input h-24" minLength={10} maxLength={5000} />
          </Field>
          <Field label="Importance">
            <select name="severity" className="input" defaultValue="medium">
              {["low", "medium", "high", "critical"].map((severity) => (
                <option key={severity}>{severity}</option>
              ))}
            </select>
          </Field>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Add instruction
          </button>
        </form>
      </Modal>
    </section>
  );
}
