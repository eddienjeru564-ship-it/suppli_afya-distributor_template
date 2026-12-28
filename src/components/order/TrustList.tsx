"use client";

import clsx from "clsx";
import type { ReactNode } from "react";
import { paymentPhrase } from "@/components/sections/Ordering";
import { useStorefront } from "@/components/store/StorefrontProvider";
import { Shield, Wallet } from "@/components/ui/icons";
import { keepTogether } from "@/components/ui/KeepTogether";

/**
 * Reassurance where the decision is made, in two lines: nothing is paid until the distributor
 * confirms, and how you pay. Every line comes from the storefront's own settings.
 */
export function TrustList({ className }: { className?: string }) {
  const { sf } = useStorefront();
  const first = sf.distributor.firstName;
  const payBy = paymentPhrase(sf);
  const { delivery, pickup } = sf.fulfilment;
  const handover = delivery ? "delivery" : pickup ? "collection" : null;
  const points = [
    { icon: <Shield className="h-4 w-4" />, text: `${first} confirms stock, ${handover ? `${handover}, ` : ""}and total before you pay` },
    payBy && { icon: <Wallet className="h-4 w-4" />, text: `Pay by ${payBy}` },
  ].filter(Boolean) as { icon: ReactNode; text: string }[];

  return (
    <ul className={clsx("grid gap-2 rounded-card bg-sage-soft px-4 py-3.5 text-[0.88rem] leading-snug text-ink", className)}>
      {points.map((t) => (
        <li key={t.text} className="flex items-start gap-2.5">
          <span className="mt-px text-moss">{t.icon}</span>
          <span>{keepTogether(t.text)}</span>
        </li>
      ))}
    </ul>
  );
}
