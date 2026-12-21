import { useEffect, type RefObject } from "react";

/** Wait for the dialog to open. A close or a new form cancels the old focus request. */
export function useDialogFocus(open: boolean, field: RefObject<Pick<HTMLElement, "focus"> | null>, form?: unknown) {
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => field.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [open, field, form]);
}
