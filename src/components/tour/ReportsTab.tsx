"use client";

import { useState } from "react";
import { FileText, Plus } from "lucide-react";
import { EmptyState, ErrorMessage, Field, LoadingCard, Modal } from "@/components/features";
import { useAction, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { formatCurrency, formatDate, localToday } from "@/lib/utils";
import type { DailyReport, TourSummary } from "@/types/api";
import type { TourTabProps } from "./TourOverview";

function Summary({ tourId }: { tourId: number }) {
  const { data, error } = useApi<TourSummary>(`/tours/${tourId}/summary`);
  if (error) return <ErrorMessage message={error} variant="card" />;
  if (!data) return <LoadingCard />;
  const spent = data.expenses.reduce((sum, { total }) => sum + Number(total), 0);
  return (
    <section className="card space-y-6 p-6">
      <h2 className="font-semibold">Tour summary</h2>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Spent", formatCurrency(spent)],
          ["Incidents", `${data.incidents.total} (${data.incidents.resolved} resolved)`],
          ["SOS alerts", data.incidents.sos],
          ["Daily reports", data.report_count],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {data.attendance.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 font-medium">Participant</th>
                <th className="py-2 font-medium">Present</th>
                <th className="py-2 font-medium">Late</th>
                <th className="py-2 font-medium">Absent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.attendance.map((row) => (
                <tr key={row.id}>
                  <td className="py-2">{row.name}</td>
                  <td className="py-2">{row.present}</td>
                  <td className="py-2">{row.late}</td>
                  <td className="py-2">{row.absent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ReportsTab({ tour, canManage }: TourTabProps) {
  const [search, setSearch] = useState("");
  const { data, error, reload } = useApi<DailyReport[]>(
    `/tours/${tour.id}/reports?search=${encodeURIComponent(search)}`
  );
  const [writing, setWriting] = useState(false);
  const { busy, run } = useAction();

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const saved = await run(
      () =>
        api.post(`/tours/${tour.id}/reports`, {
          report_date: form.get("report_date"),
          summary: form.get("summary"),
          issues: form.get("issues") || null,
        }),
      "Report saved"
    );
    if (saved) {
      setWriting(false);
      void reload();
    }
  };

  return (
    <div className="space-y-6">
      <Summary tourId={tour.id} />
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Daily reports</h2>
        {canManage && tour.status === "ongoing" && (
          <button type="button" className="btn-primary" onClick={() => setWriting(true)}>
            <Plus className="h-4 w-4" /> Write report
          </button>
        )}
      </div>
      <input
        type="search"
        className="input max-w-md"
        aria-label="Search daily reports"
        placeholder="Search daily reports"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {error && <ErrorMessage message={error} variant="card" />}
      {data?.length === 0 && <EmptyState icon={FileText} title="No daily reports" />}
      {data?.map((report) => (
        <article key={report.id} className="card p-6">
          <header className="mb-2 flex flex-wrap justify-between gap-2">
            <h3 className="font-medium">{formatDate(report.report_date)}</h3>
            <span className="text-sm text-muted-foreground">{report.author_name}</span>
          </header>
          <p className="whitespace-pre-line text-sm">{report.summary}</p>
          {report.issues && (
            <p className="mt-3 whitespace-pre-line rounded-lg bg-warning/10 p-3 text-sm">
              <strong>Issues:</strong> {report.issues}
            </p>
          )}
        </article>
      ))}
      <Modal open={writing} onClose={() => setWriting(false)} title="Daily report">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Day" required>
            <input
              name="report_date"
              type="date"
              className="input"
              defaultValue={localToday()}
              max={localToday()}
            />
          </Field>
          <Field label="What happened today?" required>
            <textarea name="summary" className="input h-28" minLength={10} maxLength={5000} />
          </Field>
          <Field label="Issues">
            <textarea name="issues" className="input h-20" maxLength={5000} />
          </Field>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Save report
          </button>
        </form>
      </Modal>
    </div>
  );
}
