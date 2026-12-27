"use client";

import clsx from "clsx";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { GOALS, GOALS_BY_ID, type GoalId } from "@/engine";
import { ProductCard } from "@/components/product/ProductCard";
import { useStorefront } from "@/components/store/StorefrontProvider";
import { Button } from "@/components/ui/Button";
import { ArrowRight, Check, ChevronDown, Close, Search, WhatsAppIcon } from "@/components/ui/icons";
import { Reveal } from "@/components/ui/Reveal";
import { ContactAction } from "@/components/whatsapp/ContactAction";
import { dateLabel } from "@/storefront/dates";
import { askMessage } from "@/storefront/messages";
import { listings, matchesQuery, servesGoal } from "@/storefront/products";

/** How many products show before "Show all": enough to scan, not a wall (four of these on phones, where each is a full row). */
const FIRST_VIEW = 12;
const PHONE_VIEW = 6;

/**
 * For customers who know what they want: find it by name, or narrow by what it's for.
 * Featured products come first; the rest is one tap away rather than one long scroll.
 */
export function Catalogue() {
  const { sf, openSelector } = useStorefront();
  const reduce = useReducedMotion();
  const all = useMemo(() => listings(sf), [sf]);
  const [query, setQuery] = useState("");
  const [goal, setGoal] = useState<GoalId | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [areasOpen, setAreasOpen] = useState(false);
  const areasId = useId();
  const q = useDeferredValue(query);
  const first = sf.distributor.firstName;

  // Only offer health areas that have something behind them, each with how many products it has.
  const goals = useMemo(
    () =>
      GOALS.map((g) => ({ ...g, count: all.filter((l) => servesGoal(l.product, g.id)).length })).filter((g) => g.count > 0),
    [all],
  );
  const pickArea = (id: GoalId | null) => {
    setGoal(id);
    setAreasOpen(false);
  };

  const matches = all.filter((l) => (!goal || servesGoal(l.product, goal)) && matchesQuery(l.product, q));
  const narrowing = Boolean(goal || q.trim());
  const shown = narrowing || expanded ? matches : matches.slice(0, FIRST_VIEW);
  const hidden = matches.length - shown.length;

  return (
    <section id="products" aria-labelledby="products-title" className="scroll-mt-16 pb-10 pt-12 md:pt-20">
      <div className="container-x">
        <Reveal className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <div>
            <h2 id="products-title" className="display-section text-ink">
              Explore BF Suma products.
            </h2>
            <p className="mt-4 max-w-[36rem] text-[1rem] leading-relaxed text-ink-2">
              {first}&apos;s own prices, in Kenyan shillings for one pack, last checked {dateLabel(sf.catalogue.updated)}. Tap
              any product to see what it is, how it&apos;s taken and what to expect.
            </p>
          </div>
        </Reveal>
      </div>

      {/* Toolbar stays under the top bar while you browse: search, and the health areas behind one button. */}
      <div className="sticky top-16 z-20 mt-8 bg-canvas/95 py-3 backdrop-blur-md">
        <div className="container-x">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 md:max-w-[44rem] md:gap-3">
            <label className="relative block">
              <span className="sr-only">Search products</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[1.1rem] w-[1.1rem] -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products"
                enterKeyHint="search"
                autoComplete="off"
                className={clsx("h-12 w-full rounded-control bg-surface pl-10 text-[1rem]", query ? "pr-11" : "pr-3", "text-ink outline-none ring-1 ring-ink/12 transition-shadow placeholder:text-ink-3 placeholder:text-ellipsis focus:ring-2 focus:ring-accent [&::-webkit-search-cancel-button]:hidden")}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:text-ink"
                >
                  <Close />
                </button>
              )}
            </label>
            <div className="flex items-center">
              <button
                type="button"
                aria-expanded={areasOpen}
                aria-controls={areasId}
                onClick={() => setAreasOpen((o) => !o)}
                className={clsx(
                  "inline-flex h-12 max-w-[11rem] items-center gap-2 rounded-control px-4 text-[0.92rem] font-semibold transition-colors sm:max-w-[16rem]",
                  goal ? "bg-ink text-canvas" : "bg-surface text-ink ring-1 ring-ink/12 hover:ring-ink/30",
                  goal && "rounded-r-none pr-3",
                )}
              >
                <span className="truncate">
                  <span className={clsx(goal && "sr-only sm:not-sr-only")}>Health area{goal ? ": " : ""}</span>
                  {goal && GOALS_BY_ID[goal].label}
                </span>
                <ChevronDown className={clsx("h-4 w-4 shrink-0 transition-transform duration-200", areasOpen && "rotate-180")} />
              </button>
              {goal && (
                <button
                  type="button"
                  onClick={() => pickArea(null)}
                  aria-label={`Show all health areas, not just ${GOALS_BY_ID[goal].label.toLowerCase()}`}
                  className="grid h-12 w-10 place-items-center rounded-r-control border-l border-canvas/20 bg-ink text-canvas"
                >
                  <Close className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {areasOpen && (
            <m.div
              id={areasId}
              key="areas"
              initial={reduce ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
              onKeyDown={(e) => {
                if (e.key === "Escape") setAreasOpen(false);
              }}
            >
              <div className="container-x pt-3">
                <div role="group" aria-label="Health areas" className="flex flex-wrap gap-2">
                  <FilterChip active={goal === null} onClick={() => pickArea(null)} count={all.length}>
                    All products
                  </FilterChip>
                  {goals.map((g) => (
                    <FilterChip key={g.id} active={goal === g.id} onClick={() => pickArea(goal === g.id ? null : g.id)} count={g.count}>
                      {g.label}
                    </FilterChip>
                  ))}
                </div>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>

      <div className="container-x">
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1 pb-4 pt-3" aria-live="polite">
          <span className="text-[0.88rem] text-ink-3">
            {narrowing
              ? `${matches.length} ${matches.length === 1 ? "product" : "products"}${goal ? ` for ${GOALS_BY_ID[goal].label.toLowerCase()}` : ""}${q.trim() ? ` matching “${q.trim()}”` : ""}`
              : "Most asked about first"}
          </span>
          {goal && matches.length > 1 && (
            <button
              type="button"
              onClick={() => openSelector({ goal })}
              className="group inline-flex min-h-11 items-center gap-1.5 text-[0.9rem] font-semibold text-accent"
            >
              Not sure which? Find recommendations for me
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          )}
        </div>

        {matches.length === 0 ? (
          <div className="rounded-card bg-surface px-6 py-12 text-center ring-1 ring-ink/[0.07]">
            <p className="font-display text-[1.6rem] leading-tight text-ink">Nothing matches that.</p>
            <p className="mx-auto mt-2 max-w-sm text-[0.95rem] leading-relaxed text-ink-2">
              Try another name or ingredient, or ask {first}: if it&apos;s in the range, {first} can tell you about it.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setGoal(null);
                }}
              >
                Show everything
              </Button>
              <ContactAction text={askMessage(sf)} size="sm">
                <WhatsAppIcon className="h-4 w-4" /> Ask {first}
              </ContactAction>
            </div>
          </div>
        ) : (
          <m.ul layout={!reduce} className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4 lg:gap-6">
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((l, i) => (
                <m.li
                  key={l.product.id}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduce ? undefined : { opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.25 }}
                  className={clsx("flex", !narrowing && !expanded && i >= PHONE_VIEW && "max-sm:hidden")}
                >
                  <ProductCard listing={l} className="w-full" />
                </m.li>
              ))}
            </AnimatePresence>
          </m.ul>
        )}

        {hidden > 0 && (
          <div className="mt-8 flex justify-center">
            <Button variant="outline" onClick={() => setExpanded(true)}>
              Show all {matches.length} products
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function FilterChip({ active, onClick, count, children }: { active: boolean; onClick: () => void; count: number; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        "inline-flex h-10 items-center gap-1.5 rounded-full pl-3.5 pr-3 text-[0.88rem] font-medium transition-colors duration-200",
        active ? "bg-ink text-canvas" : "bg-surface text-ink-2 ring-1 ring-ink/12 hover:text-ink hover:ring-ink/30",
      )}
    >
      {active && <Check className="h-3.5 w-3.5" />}
      {children}
      <span className={clsx("text-[0.78rem] tabular-nums", active ? "text-canvas/70" : "text-ink-3")}>{count}</span>
    </button>
  );
}
