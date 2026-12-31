import React, { useId } from "react";
import { cn } from "@/lib/utils";

interface FieldProps {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  /** One input, select or textarea. It receives the id that links it to the label. */
  children: React.ReactElement<{ id?: string; required?: boolean }>;
}

export function Field({ label, hint, required, className, children }: FieldProps) {
  const id = useId();
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </label>
      {React.cloneElement(children, { id, required })}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
