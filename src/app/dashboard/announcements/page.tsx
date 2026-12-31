"use client";

import { useState } from "react";
import { Megaphone, Plus, Trash2 } from "lucide-react";
import {
  ConfirmButton,
  EmptyState,
  ErrorMessage,
  Field,
  LoadingCard,
  Modal,
  PageHeader,
} from "@/components/shared";
import { TourSelect, useTourSelection } from "@/components/tours/TourSelect";
import { useAuth } from "@/context/AuthContext";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { Announcement } from "@/types";

export default function AnnouncementsPage() {
  const { user } = useAuth();
  const { tours, tour, select, error, loading } = useTourSelection();
  const list = useApi<Announcement[]>(tour ? `/announcements?tour_id=${tour.id}` : null);
  const [writing, setWriting] = useState(false);
  const { busy, run } = useAction();
  const canWrite =
    user?.role !== "tourist" && !!tour && !["completed", "cancelled"].includes(tour.status);

  const post = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const saved = await run(
      () => api.post("/announcements", { ...Object.fromEntries(form), tour_id: tour?.id }),
      "Announcement posted"
    );
    if (saved) {
      setWriting(false);
      void list.reload();
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Announcements"
        description="Messages to everyone on a tour"
        action={
          tour && (
            <div className="flex flex-wrap gap-2">
              <TourSelect tours={tours} value={tour.id} onChange={select} />
              {canWrite && (
                <button type="button" className="btn-primary" onClick={() => setWriting(true)}>
                  <Plus className="h-4 w-4" /> New
                </button>
              )}
            </div>
          )
        }
      />
      {(error ?? list.error) && <ErrorMessage message={error ?? list.error ?? ""} variant="card" />}
      {(loading || list.loading) && <LoadingCard />}
      {!loading && !error && (!tour || list.data?.length === 0) && (
        <EmptyState icon={Megaphone} title="No announcements" />
      )}
      <div className="space-y-4">
        {list.data?.map((item) => (
          <article key={item.id} className="card p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-semibold">{item.title}</h2>
                <p className="text-sm text-muted-foreground">{formatDateTime(item.created_at)}</p>
              </div>
              {canWrite && (
                <ConfirmButton
                  label={`Delete ${item.title}`}
                  className="btn-ghost p-2"
                  title="Delete this announcement?"
                  description={item.title}
                  confirmLabel="Delete"
                  destructive
                  onConfirm={async () => {
                    await api.delete(`/announcements/${item.id}`);
                    void list.reload();
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </ConfirmButton>
              )}
            </div>
            <p className="mt-3 whitespace-pre-line text-sm">{item.content}</p>
          </article>
        ))}
      </div>
      <Modal
        open={writing}
        onClose={() => setWriting(false)}
        title="New announcement"
        description={`Participants of ${tour?.name} get a notification.`}
      >
        <form onSubmit={post} className="space-y-4">
          <Field label="Title" required>
            <input name="title" className="input" minLength={3} maxLength={255} />
          </Field>
          <Field label="Message" required>
            <textarea name="content" className="input h-32" minLength={5} maxLength={10000} />
          </Field>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Post
          </button>
        </form>
      </Modal>
    </div>
  );
}
