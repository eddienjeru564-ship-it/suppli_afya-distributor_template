"use client";

import { useStorefront } from "@/components/store/StorefrontProvider";
import { Reveal } from "@/components/ui/Reveal";
import { Steps } from "@/components/ui/Steps";
import { PAYMENT_LABEL, canPlaceOrders } from "@/storefront/order";
import type { Storefront } from "@/storefront/types";

export function paymentPhrase(sf: Storefront): string {
  const m = sf.payment.methods.map((x) => (x === "cash" ? "cash on delivery" : PAYMENT_LABEL[x]));
  return m.length > 1 ? `${m.slice(0, -1).join(", ")} or ${m[m.length - 1]}` : (m[0] ?? "");
}

/**
 * How ordering works, in three steps and nothing else: what you do, how it reaches the
 * distributor, and what happens before any money moves. Delivery areas and fees are in the
 * order sheet, where they're chosen, rather than repeated here.
 */
export function Ordering() {
  const { sf } = useStorefront();
  const first = sf.distributor.firstName;
  const m = sf.payment.mpesa;
  const till = m ? ` (${m.kind === "till" ? "Till" : "Paybill"} ${m.number})` : "";

  const steps = [
    { title: "Choose your products", body: "Add what you need, or get recommendations first if you're not sure where to start." },
    {
      title: "Send it on WhatsApp",
      body:
        `Your order opens already written, every product and price, so one tap sends it and ${first} replies in the same chat.` +
        (canPlaceOrders(sf) ? " You can also send it from this page." : ""),
    },
    {
      title: `${first} confirms, then you pay`,
      body: `${first} checks stock, delivery and your total with you first. Then you pay by ${paymentPhrase(sf).replace("M-Pesa", `M-Pesa${till}`)}. Nobody here will ask for your M-Pesa PIN.`,
    },
  ];

  return (
    <section id="ordering" aria-labelledby="ordering-title" className="scroll-mt-16 border-y border-ink/[0.08] bg-surface/70 py-20 md:py-28">
      <div className="container-x">
        <Reveal>
          <h2 id="ordering-title" className="display-section max-w-[16ch] text-ink">
            Getting your products is simple.
          </h2>
          <p className="mt-4 max-w-[34rem] text-[1rem] leading-relaxed text-ink-2">
            No account needed, and nothing to pay until {first} has confirmed your order.
          </p>
        </Reveal>

        <Steps steps={steps} className="mt-10 sm:mt-12" />
      </div>
    </section>
  );
}
