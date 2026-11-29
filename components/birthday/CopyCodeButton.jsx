"use client";

import { CopyIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { trackEvent } from "@/lib/analytics";
import { copyText } from "@/lib/webview";
import { BIRTHDAY_CODE } from "@/lib/birthday-sale";

export default function CopyCodeButton({ source, className = "" }) {
  const handleCopy = async () => {
    try {
      await copyText(BIRTHDAY_CODE);
      toast.success("Code copied. Paste it at checkout.");
      trackEvent("birthday_code_copied", { code: BIRTHDAY_CODE, source });
    } catch {
      toast.error(`Could not copy. Type ${BIRTHDAY_CODE} at checkout.`);
    }
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Copy discount code ${BIRTHDAY_CODE}`}
      className={`inline-flex cursor-pointer items-center gap-1 rounded-sm font-semibold tracking-wide underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
    >
      {BIRTHDAY_CODE}
      <CopyIcon className="size-3.5" aria-hidden="true" />
    </button>
  );
}
