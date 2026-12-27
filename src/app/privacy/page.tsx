import type { Metadata } from "next";
import Link from "next/link";
import { PoweredBy } from "@/components/brand/PoweredBy";

export const metadata: Metadata = { title: "Privacy", robots: { index: false } };

/*
 * DRAFT. A plain-language summary of how a distributor's storefront handles information.
 * Health answers are sensitive personal data under Kenya's Data Protection Act, 2019. Have
 * this reviewed with the Suppli Afya privacy notice before any storefront goes live
 * (see the main repo's docs/DECISIONS.md).
 */
export default function PrivacyPage() {
  return (
    <main className="container-x max-w-2xl py-16 md:py-24">
      <p>
        <Link href="/" className="text-[0.9rem] font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline">
          ← Back to the page
        </Link>
      </p>
      <p className="mt-10">
        <span className="kicker">Privacy</span>
      </p>
      <h1 className="display-section mt-4 text-ink">How your information is handled</h1>
      <div className="mt-8 grid gap-7 text-[1.02rem] leading-relaxed text-ink-2">
        <p>
          This page belongs to an independent distributor and runs on Suppli Afya. Here is, in plain words, what happens to
          what you tell it.
        </p>
        <section>
          <h2 className="font-display text-[1.5rem] text-ink">Recommendations</h2>
          <p className="mt-2">
            Your answers are used in your browser to suggest products, and are kept there only until you close the tab. They
            aren&apos;t shared unless you choose to send your plan, by tapping the WhatsApp button at the end. If the
            distributor uses a Suppli Afya workspace, sending also saves your name, age, sex, goals and suggestions there, so they can help
            you. Your health answers, such as conditions, medicines and allergies, are shared only if you tick the box to share them.
          </p>
        </section>
        <section>
          <h2 className="font-display text-[1.5rem] text-ink">Orders</h2>
          <p className="mt-2">
            You can place an order on the page or send it on WhatsApp. When you place it on the page, the products, your name,
            phone number, delivery choice and any note you add go to the distributor&apos;s Suppli Afya workspace, so they can
            confirm the order with you. When you send it on WhatsApp, it opens with the same details written, and the
            distributor receives it when you press send; if they use a Suppli Afya workspace, it&apos;s saved there too.
          </p>
          <p className="mt-3">
            If the workspace can&apos;t take an order straight away, it waits on this page&apos;s server and is tried again for up
            to seven days, then deleted. The distributor may keep a record of your order to deliver it and to follow up. This
            page remembers what&apos;s in your order, your name, phone number and delivery choice on this device, so you
            don&apos;t have to type them again. Clearing your browser&apos;s data removes them.
          </p>
        </section>
        <section>
          <h2 className="font-display text-[1.5rem] text-ink">Payments</h2>
          <p className="mt-2">
            You pay the distributor directly. This page never asks for card numbers or <span className="whitespace-nowrap">M-Pesa</span>{" "}
            PINs, and doesn&apos;t take payments.
          </p>
        </section>
        <section>
          <h2 className="font-display text-[1.5rem] text-ink">Your rights</h2>
          <p className="mt-2">
            Under Kenya&apos;s Data Protection Act, you can ask to see, correct or delete information held about you. Ask the
            distributor directly, or contact the Suppli Afya team.
          </p>
        </section>
        <p className="text-[0.85rem] text-ink-3">Last updated September 2026.</p>
      </div>
      <div className="mt-16 flex items-center text-ink-2">
        <PoweredBy className="h-10" />
      </div>
    </main>
  );
}
