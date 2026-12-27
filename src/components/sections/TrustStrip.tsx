"use client";

import type { ReactNode } from "react";
import { useStorefront } from "@/components/store/StorefrontProvider";
import { Chat, Pin, Shield, Wallet } from "@/components/ui/icons";

/**
 * A quiet line under the hero: who you'd be dealing with, and that a person is there to help.
 * Only what the storefront's own settings say, never claims about the distributor.
 */
export function TrustStrip() {
  const { sf } = useStorefront();
  const d = sf.distributor;
  const items = [
    { icon: <Shield />, text: "Independent BF Suma distributor" },
    { icon: <Chat />, text: `Personal help from ${d.firstName} on WhatsApp` },
    d.area ? { icon: <Pin />, text: `Based in ${d.area}` } : null,
    { icon: <Wallet />, text: `Nothing to pay until ${d.firstName} confirms` },
  ].filter(Boolean) as { icon: ReactNode; text: string }[];

  return (
    <div className="container-x">
      <ul
        aria-label={`About ${d.name}`}
        className="grid grid-cols-1 gap-x-8 gap-y-2.5 border-y border-ink/[0.08] py-4 text-[0.88rem] text-ink-2 min-[480px]:grid-cols-2 lg:flex lg:flex-wrap lg:justify-center"
      >
        {items.map((i) => (
          <li key={i.text} className="flex items-center gap-2">
            <span className="grid h-4 w-4 shrink-0 place-items-center text-moss [&>svg]:h-4 [&>svg]:w-4">{i.icon}</span>
            {i.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
