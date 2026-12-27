"use client";

import clsx from "clsx";
import { useStorefront } from "@/components/store/StorefrontProvider";
import { kes } from "@/storefront/money";
import { FORMAT_LABEL, goalsOf, oneLiner, packOf, supplyShort, type Listing } from "@/storefront/products";
import { AddButton } from "./AddButton";
import { PackArt } from "./PackArt";

/**
 * A product in the catalogue, laid out the way shop grids are read: a square photo, what it's for,
 * the name, then price, pack and Add on one line at the bottom of every card, so a row of cards
 * lines up whatever the name's length. Two to a row on phones (one line of summary is left out
 * there to keep them even), three on tablets, four on laptops. The whole card opens the details.
 */
export function ProductCard({ listing, className }: { listing: Listing; className?: string }) {
  const { openProduct } = useStorefront();
  const { product, offer } = listing;
  const goals = goalsOf(product).slice(0, 2);
  const pack = packOf(product, offer) ?? FORMAT_LABEL[product.format];
  const out = offer.inStock === false;
  return (
    <article
      className={clsx(
        "reveal-card group relative flex h-full flex-col overflow-hidden rounded-card bg-surface ring-1 ring-ink/[0.07] transition-[box-shadow,translate] duration-300 ease-[var(--ease-out)] hover:shadow-lift md:hover:-translate-y-0.5",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => openProduct(product.id)}
        className="absolute inset-0 z-[1] rounded-card"
        aria-label={`${product.name}, ${kes(offer.price)} for ${pack}. See details`}
      />
      <PackArt
        product={product}
        className="aspect-square w-full shrink-0"
        packClassName="transition-transform duration-500 ease-[var(--ease-out)] md:group-hover:-translate-y-1.5"
        sizes="(min-width: 1024px) 18rem, (min-width: 768px) 30vw, 46vw"
      />
      <div className="flex flex-1 flex-col border-t border-ink/[0.05] p-3 sm:p-4">
        {goals.length > 0 && (
          <ul className="flex flex-wrap gap-1" aria-label="Often chosen for">
            {goals.map((g, i) => (
              <li
                key={g.id}
                className={clsx("rounded-full bg-sage-soft px-2 py-0.5 text-[0.72rem] font-medium text-moss sm:text-[0.75rem]", i > 0 && "max-sm:hidden")}
              >
                {g.short}
              </li>
            ))}
          </ul>
        )}
        {/* Two lines kept for the name, so prices line up across a row. */}
        <h3 className="mt-2 line-clamp-2 min-h-[2.5em] text-[0.95rem] font-semibold leading-[1.25] text-ink sm:text-[1.02rem]">
          {product.name}
        </h3>
        <p className="mt-1 line-clamp-2 min-h-[2.75em] text-[0.86rem] leading-[1.375] text-ink-2 max-sm:hidden">{oneLiner(product)}</p>

        <div className="mt-auto pt-3">
          <div className="price text-[1.05rem] font-semibold leading-tight text-ink sm:text-[1.1rem]">{kes(offer.price)}</div>
          {/* Pack, then (tablet up) how long it lasts on a line of its own, so neither is cut short. */}
          <div className="mt-0.5 truncate text-[0.78rem] text-ink-3 sm:text-[0.8rem]">{pack}</div>
          <div className="truncate text-[0.8rem] text-ink-3 max-sm:hidden">{supplyShort(product.supplyDays)}</div>
          {out ? (
            <div className="mt-3 text-[0.82rem] font-medium text-caution">Out of stock right now</div>
          ) : (
            <AddButton product={product} full className="mt-3" />
          )}
        </div>
      </div>
    </article>
  );
}
