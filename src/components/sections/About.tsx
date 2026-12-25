"use client";

import clsx from "clsx";
import { useStorefront } from "@/components/store/StorefrontProvider";
import { ButtonLink } from "@/components/ui/Button";
import { Check, Phone, WhatsAppIcon } from "@/components/ui/icons";
import { Reveal } from "@/components/ui/Reveal";
import { ContactAction } from "@/components/whatsapp/ContactAction";
import { askMessage, telHref } from "@/storefront/messages";
import type { DistributorProfile } from "@/storefront/types";

/**
 * "I know who I'm buying from." Second on the page, before anything is asked of the customer:
 * the distributor's photo beside their own words, why it's worth asking them, the facts they've
 * given us, and the quickest way to reach them. Kept short, so the recommendations follow soon.
 *
 * The reasons are how every storefront works (help before you buy, nothing paid until it's
 * confirmed, WhatsApp before and after), never claims about the person: no credentials,
 * experience or results unless the distributor has given them to us and they can be checked.
 *
 * Without a photo yet, a preview shows where it will go. A live page without one simply has
 * no picture, rather than a stand-in for a person.
 */
export function About() {
  const { sf } = useStorefront();
  const d = sf.distributor;
  const tel = telHref(sf);
  const framed = Boolean(d.photo) || sf.status === "preview";
  const facts = [
    d.area && { label: "Based in", value: d.area },
    d.languages?.length && { label: "Chats in", value: d.languages.join(" and ") },
    d.hours && { label: "Usually replies", value: d.hours },
  ].filter(Boolean) as { label: string; value: string }[];
  const reasons = [
    { title: "Help choosing", body: `Ask ${d.firstName} about any product before you order.` },
    { title: "Nothing to pay upfront", body: `${d.firstName} confirms stock, delivery and the total before you pay.` },
    { title: "On WhatsApp", body: "For questions before and after your order." },
  ];

  return (
    <section id="about" aria-labelledby="about-title" className="container-x scroll-mt-16 py-12 md:py-20">
      <div
        className={clsx(
          "grid grid-cols-1 gap-10",
          framed ? "md:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] md:items-center md:gap-14 lg:gap-20" : "mx-auto max-w-3xl",
        )}
      >
        {framed && (
          <Reveal from="scale" className="hidden md:block">
            <Photo distributor={d} className="mx-auto aspect-[4/5] w-full max-w-[24rem] rounded-panel" />
          </Reveal>
        )}

        <Reveal from="right" className="min-w-0">
          {/* Phones: a smaller photo beside the name, so the words start on the first screen. */}
          <div className="flex items-center gap-4">
            {framed && <Photo distributor={d} small className="aspect-[4/5] w-[5.5rem] shrink-0 rounded-card md:hidden" />}
            <div className="min-w-0">
              <p className="kicker">Meet your distributor</p>
              <h2 id="about-title" className="display-section mt-3 text-ink md:mt-4">
                {d.name}
              </h2>
              <p className="mt-1.5 text-[1rem] text-ink-3">{d.role}</p>
            </div>
          </div>

          {d.intro && (
            <blockquote className="mt-6 border-l-2 border-sage pl-5 font-display text-[clamp(1.15rem,2.1vw,1.55rem)] italic leading-[1.4] tracking-[-0.01em] text-ink">
              {d.intro}
            </blockquote>
          )}

          <ul className="mt-7 grid gap-3 sm:grid-cols-3 sm:gap-5" aria-label={`Why ask ${d.firstName}`}>
            {reasons.map((r) => (
              <li key={r.title} className="flex items-start gap-2.5 sm:block">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-moss sm:mb-2" />
                <span className="text-[0.93rem] leading-snug text-ink-2">
                  <span className="font-semibold text-ink">{r.title}.</span> {r.body}
                </span>
              </li>
            ))}
          </ul>

          {facts.length > 0 && (
            <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 sm:gap-x-8">
              {facts.map((f) => (
                <div key={f.label} className="border-t border-ink/10 pt-3">
                  <dt className="text-[0.75rem] font-semibold uppercase tracking-[0.12em] text-ink-3">{f.label}</dt>
                  <dd className="mt-1 text-ink">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="mt-7 flex flex-wrap gap-2.5">
            <ContactAction text={askMessage(sf)} size="lg">
              <WhatsAppIcon /> Message {d.firstName}
            </ContactAction>
            {tel && (
              <ButtonLink href={tel} variant="outline" size="lg">
                <Phone /> Call
              </ButtonLink>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/** The distributor's photo, or, in a preview, a quiet frame showing where it goes. */
function Photo({ distributor: d, className, small }: { distributor: DistributorProfile; className?: string; small?: boolean }) {
  if (d.photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- storefront photos are small, local and already sized
      <img src={d.photo.src} alt={d.photo.alt} className={clsx("object-cover", className)} />
    );
  }
  return (
    <div
      role="img"
      aria-label={`Photo of ${d.firstName} to come`}
      className={clsx("relative grid place-items-center overflow-hidden bg-sage-soft", className)}
    >
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_30%,rgb(255_255_255/0.6),transparent)]" />
      {/* A head-and-shoulders outline: a frame for a person, not a picture of one. */}
      <svg aria-hidden viewBox="0 0 120 150" className={clsx("relative w-auto text-moss/30", small ? "h-[58%]" : "h-[42%]")}>
        <circle cx="60" cy="50" r="23" fill="none" stroke="currentColor" strokeWidth={small ? 4 : 2} />
        <path d="M20 140c3-29 19-45 40-45s37 16 40 45" fill="none" stroke="currentColor" strokeWidth={small ? 4 : 2} strokeLinecap="round" />
      </svg>
      {!small && (
        <span className="absolute inset-x-0 bottom-5 text-center text-[0.8rem] font-medium text-moss/80">
          Photo of {d.firstName} to come
        </span>
      )}
    </div>
  );
}
