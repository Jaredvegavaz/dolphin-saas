"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@dolphin/ui";

type SaveResult = { ok: true } | { ok: false; error: string };

/** Saving a settings form: one attempt at a time, with its error or a notice. */
export function useSettingsSave() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(action: () => Promise<SaveResult>, savedMessage: string): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      toast.success(savedMessage);
      router.refresh();
      return true;
    } catch {
      setError("No pudimos guardar. Revisa tu conexión.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { saving, error, save };
}
