"use client";

import { useCallback, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { reportActionFailure } from "./action-failure";

/**
 * `useTransition` for buttons that talk to the server. With the plain one, a request that gets
 * no answer replaces the whole screen with an error page and loses what was being written.
 */
export function useActionTransition(): [boolean, (work: () => void | Promise<void>) => void] {
  const [isPending, startTransition] = useTransition();
  const start = useCallback((work: () => void | Promise<void>) => {
    startTransition(async () => {
      try {
        await work();
      } catch (error) {
        unstable_rethrow(error);
        reportActionFailure(error);
      }
    });
  }, []);
  return [isPending, start];
}
