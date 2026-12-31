"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Modal } from "@/components/features/Modal";
import { useAction } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { followPosition, recentPosition } from "@/lib/position";

/** An SOS goes out even when the location is refused or slow. */
const LOCATION_WAIT_MS = 5000;

interface SOSButtonProps {
  tourId: number;
  onSent?: () => void;
}

export function SOSButton({ tourId, onSent }: SOSButtonProps) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const { busy, run } = useAction();

  // Start locating while the person is still deciding, so that sending is instant
  useEffect(() => (open ? followPosition(() => undefined) : undefined), [open]);

  const send = async () => {
    const sent = await run(async () => {
      const position = await recentPosition(LOCATION_WAIT_MS);
      await api.post("/incidents/sos", {
        tour_id: tourId,
        location: position
          ? `${position.latitude.toFixed(6)}, ${position.longitude.toFixed(6)}`
          : undefined,
        description: description || undefined,
      });
    }, "SOS sent. Your guide and the organizers have been alerted.");
    if (sent) {
      setOpen(false);
      setDescription("");
      onSent?.();
    }
  };

  return (
    <>
      <button type="button" className="btn-destructive font-bold" onClick={() => setOpen(true)}>
        <AlertTriangle className="h-4 w-4" />
        SOS
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Send an SOS?"
        description="Your guide and all administrators are alerted immediately. Your location is included if your browser allows it."
      >
        <textarea
          aria-label="What is happening? (optional)"
          className="input h-24"
          placeholder="What is happening? (optional)"
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={send}
          className="btn-destructive w-full py-4 text-lg font-bold"
        >
          {busy ? "Sending..." : "Send SOS now"}
        </button>
        <p className="text-center text-xs text-muted-foreground">
          In immediate danger, also call the local emergency number.
        </p>
      </Modal>
    </>
  );
}
