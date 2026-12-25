"use client";

import { useStorefront } from "@/components/store/StorefrontProvider";
import { Reveal } from "@/components/ui/Reveal";
import { Steps } from "@/components/ui/Steps";

/** The recommendations in three steps: what you do, what you get, and who you deal with. */
export function HowItWorks() {
  const { sf } = useStorefront();
  const first = sf.distributor.firstName;
  const steps = [
    {
      title: "Tell us about your wellness goals",
      body: "A few short questions about your goals, your day and any medicines you take. About 3 minutes.",
    },
    {
      title: "Explore your recommendations",
      body: "Each comes with the reason it suits you and its price. Anything that doesn't suit you is left out.",
    },
    {
      title: `Talk it through with ${first}`,
      body: `Send your recommendations to ${first} on WhatsApp to ask questions, or order when you're ready.`,
    },
  ];

  return (
    <section id="how" aria-labelledby="how-title" className="container-x scroll-mt-20 pb-6 pt-14 md:pb-8 md:pt-20">
      <Reveal>
        <h2 id="how-title" className="display-section text-ink">
          How it works
        </h2>
      </Reveal>
      <Steps steps={steps} className="mt-8 md:mt-10" />
    </section>
  );
}
