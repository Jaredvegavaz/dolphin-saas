"use client";

import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  SPATIAL_REDUCED_TRANSITION,
  SPATIAL_SPRING,
  SpatialCanvas,
  toast,
  useSpatialReducedMotion,
} from "@dolphin/ui";
import {
  claimSelfInvoiceAction,
  lookupSelfInvoiceTicketAction,
} from "@/actions/self-invoice";
import { useActionTransition } from "@/lib/use-action-transition";
import {
  claimSelfInvoiceSchema,
  lookupSelfInvoiceSchema,
  type ClaimSelfInvoiceInput,
} from "@/schemas/self-invoice";
import { FiscalDataStep, type FiscalFormValues } from "./FiscalDataStep";
import { SelfInvoiceHeader } from "./SelfInvoiceHeader";
import { StampedResultStep } from "./StampedResultStep";
import { TicketLookupStep } from "./TicketLookupStep";
import type {
  SelfInvoiceOrderPreviewDto,
  SelfInvoiceStampedDto,
  SelfInvoiceStep,
} from "./types";

const INITIAL_FISCAL_VALUES: FiscalFormValues = {
  rfc: "",
  legalName: "",
  fiscalZip: "",
  regimenFiscal: "612",
  usoCfdi: "G03",
  emailForCfdi: "",
};

function collectZodFieldErrors(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !map[key]) {
      map[key] = issue.message;
    }
  }
  return map;
}

export function SelfInvoicePortalClient({
  initialTicketCode = "",
  initialPinCode = "",
}: {
  initialTicketCode?: string;
  initialPinCode?: string;
}) {
  const reducedMotion = useSpatialReducedMotion();
  const [step, setStep] = useState<SelfInvoiceStep>("lookup");

  const [ticketCode, setTicketCode] = useState(
    initialTicketCode.trim().toUpperCase(),
  );
  const [pinCode, setPinCode] = useState(initialPinCode.replace(/\D/g, ""));
  const [totalPesos, setTotalPesos] = useState("");

  const [preview, setPreview] = useState<SelfInvoiceOrderPreviewDto | null>(
    null,
  );
  const [fiscalValues, setFiscalValues] = useState<FiscalFormValues>(
    INITIAL_FISCAL_VALUES,
  );
  const [stamped, setStamped] = useState<SelfInvoiceStampedDto | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useActionTransition();

  const hasQrPrefill = Boolean(
    initialTicketCode.trim() || initialPinCode.trim(),
  );

  function handleLookupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const parsed = lookupSelfInvoiceSchema.safeParse({
      ticketCode,
      pinCode,
      totalPesos,
    });

    if (!parsed.success) {
      setFieldErrors(collectZodFieldErrors(parsed.error.issues));
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Verifica los datos del ticket",
      );
      return;
    }

    startTransition(async () => {
      const res = await lookupSelfInvoiceTicketAction(parsed.data);
      if (!res.ok) {
        setErrorMessage(res.error);
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        return;
      }
      setPreview(res.data);
      setErrorMessage(null);
      setFieldErrors({});
      setStep("fiscal");
    });
  }

  function handleFiscalFieldChange<K extends keyof FiscalFormValues>(
    field: K,
    value: FiscalFormValues[K],
  ) {
    setFiscalValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function handleClaimSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview) return;
    setErrorMessage(null);
    setFieldErrors({});

    const candidate = {
      ticketCode: preview.ticketCode,
      pinCode,
      totalPesos,
      ...fiscalValues,
    };

    const parsed = claimSelfInvoiceSchema.safeParse(candidate);
    if (!parsed.success) {
      setFieldErrors(collectZodFieldErrors(parsed.error.issues));
      setErrorMessage(
        parsed.error.issues[0]?.message ??
          "Revisa los datos fiscales antes de timbrar",
      );
      return;
    }

    const payload: ClaimSelfInvoiceInput = parsed.data;

    startTransition(async () => {
      const res = await claimSelfInvoiceAction(payload);
      if (!res.ok) {
        setErrorMessage(res.error);
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        toast.error(res.error);
        return;
      }
      setStamped(res.data);
      setErrorMessage(null);
      setFieldErrors({});
      setStep("stamped");
      toast.success("Factura CFDI 4.0 timbrada correctamente");
    });
  }

  function handleReset() {
    setStep("lookup");
    setTicketCode("");
    setPinCode("");
    setTotalPesos("");
    setPreview(null);
    setStamped(null);
    setFiscalValues(INITIAL_FISCAL_VALUES);
    setErrorMessage(null);
    setFieldErrors({});
  }

  const transition = reducedMotion ? SPATIAL_REDUCED_TRANSITION : SPATIAL_SPRING;

  return (
    <SpatialCanvas as="main" className="py-6 sm:py-10 print:bg-none print:py-0">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4">
        <SelfInvoiceHeader currentStep={step} />

        <AnimatePresence mode="wait" initial={false}>
          {step === "lookup" ? (
            <motion.div
              key="lookup"
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={transition}
            >
              <TicketLookupStep
                ticketCode={ticketCode}
                pinCode={pinCode}
                totalPesos={totalPesos}
                onTicketCodeChange={setTicketCode}
                onPinCodeChange={setPinCode}
                onTotalPesosChange={setTotalPesos}
                onSubmit={handleLookupSubmit}
                isSubmitting={isPending}
                errorMessage={errorMessage}
                fieldErrors={fieldErrors}
                hasQrPrefill={hasQrPrefill}
              />
            </motion.div>
          ) : null}

          {step === "fiscal" && preview ? (
            <motion.div
              key="fiscal"
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={transition}
            >
              <FiscalDataStep
                preview={preview}
                values={fiscalValues}
                onChange={handleFiscalFieldChange}
                onBack={() => {
                  setErrorMessage(null);
                  setFieldErrors({});
                  setStep("lookup");
                }}
                onSubmit={handleClaimSubmit}
                isSubmitting={isPending}
                errorMessage={errorMessage}
                fieldErrors={fieldErrors}
              />
            </motion.div>
          ) : null}

          {step === "stamped" && stamped ? (
            <motion.div
              key="stamped"
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={transition}
            >
              <StampedResultStep stamped={stamped} onReset={handleReset} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </SpatialCanvas>
  );
}
