"use client";

import { useFormStatus } from "react-dom";

/** A form button that shows it is working while the form is being sent. */
export function SubmitButton({
  children,
  pendingLabel,
  className = "",
  "aria-label": ariaLabel,
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className?: string;
  "aria-label"?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-2 transition active:scale-[0.97] disabled:cursor-wait disabled:opacity-80 ${className}`}
    >
      {pending && (
        <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {pending ? pendingLabel : children}
    </button>
  );
}
