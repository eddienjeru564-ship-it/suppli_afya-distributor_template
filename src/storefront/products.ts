import { CATALOGUE, GOALS_BY_ID, PRODUCTS_BY_ID, type GoalId, type Product } from "@/engine";
import type { GoalMeta } from "@/engine/goals";
import photos from "./product-photos.json";
import type { Offer, Storefront } from "./types";

/**
 * How products are presented on a storefront. Every fact here comes from the engine's
 * catalogue (name, summary, ingredients, traits, pack, supply) or the distributor's offer
 * (price, pack). Nothing is added: no claims, no dose instructions the label doesn't give.
 */

export interface Listing {
  product: Product;
  offer: Offer;
}

export const FORMAT_LABEL: Record<Product["format"], string> = {
  capsules: "Capsules",
  tablets: "Tablets",
  coffee: "Coffee sachets",
  tea: "Tea",
  drink: "Drink sachets",
  wash: "Feminine wash",
  skincare: "Skincare",
};

/**
 * What's in one pack, e.g. "60 capsules": the distributor's own pack if they sell a different
 * one, else what the catalogue read off the label. Null until someone has read it.
 */
export function packOf(p: Product, offer?: Offer | null): string | null {
  return offer?.pack ?? p.pack ?? null;
}

/**
 * Everything the distributor sells: their featured products first, then the products with an
 * official photo, then the rest, each group in the catalogue's order. Real photos lead because
 * that's what a customer trusts; drawn packs fill in until their photo arrives.
 */
export function listings(sf: Storefront): Listing[] {
  const sold = CATALOGUE.filter((p) => sf.catalogue.offers[p.id]);
  const rank = (id: string) => {
    const i = sf.catalogue.featured.indexOf(id);
    return i >= 0 ? i : id in photos ? 1000 : 2000;
  };
  return sold
    .map((product, order) => ({ product, offer: sf.catalogue.offers[product.id], order }))
    .sort((a, b) => rank(a.product.id) - rank(b.product.id) || a.order - b.order)
    .map(({ product, offer }) => ({ product, offer }));
}

export function findListing(sf: Storefront, id: string): Listing | null {
  const product = PRODUCTS_BY_ID[id];
  const offer = sf.catalogue.offers[id];
  return product && offer ? { product, offer } : null;
}

/** On the price list and in stock. */
export function isAvailable(l: Listing | null): boolean {
  return Boolean(l && l.offer.inStock !== false);
}

/** The name as it would sit on a pack: "ArthroXtra Tablets" → "ArthroXtra". */
export function shortName(p: Product): string {
  return p.name.replace(/\s+(Capsules|Tablets|Solution|Feminine Cleanser|Skincare)$/i, "");
}

/** First sentence of the catalogue summary, for cards. */
export function oneLiner(p: Product): string {
  const m = p.summary.match(/^.*?[.!?](?=\s|$)/);
  return (m ? m[0] : p.summary).trim();
}

/** "About a month per pack" without the frame, for tight spaces: "lasts about a month". */
export function supplyShort(days: number): string {
  return `lasts ${supplyLabel(days).replace(/^About /, "about ").replace(/ per pack$/, "")}`;
}

/** How long one pack lasts at the usual label dose, in plain words. */
export function supplyLabel(days: number): string {
  if (days <= 9) return "About a week per pack";
  if (days <= 12) return "About ten days per pack";
  if (days <= 17) return "About two weeks per pack";
  if (days <= 24) return "About three weeks per pack";
  if (days <= 35) return "About a month per pack";
  if (days <= 50) return "About six weeks per pack";
  return "About two months per pack";
}

export function goalsOf(p: Product): GoalMeta[] {
  return p.goals.map((g) => GOALS_BY_ID[g]).filter(Boolean);
}

export function servesGoal(p: Product, goal: GoalId): boolean {
  return p.goals.includes(goal);
}

/** Case- and accent-insensitive search over name, ingredients, format, range and goals. */
export function matchesQuery(p: Product, query: string): boolean {
  const words = normalise(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const haystack = normalise(
    [p.name, p.line, FORMAT_LABEL[p.format], packOf(p) ?? "", p.keyIngredients.join(" "), goalsOf(p).map((g) => `${g.label} ${g.hint}`).join(" ")].join(" "),
  );
  return words.every((w) => haystack.includes(w));
}

function normalise(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * "Check before you buy": the product's safety traits in plain words. These mirror the rules
 * the selector applies to a person's own answers (engine/safety.ts); here, with no answers,
 * we simply say what each trait means. Same careful wording, no new claims.
 */
export function checkNotes(p: Product, distributorFirstName: string): string[] {
  const t = p.traits;
  const out: string[] = [];
  if (t.shellfish) out.push("Contains ingredients made from shellfish, so it isn't suitable if you're allergic to shellfish, or vegetarian.");
  if (t.pork) out.push("Contains an ingredient from pork, so it isn't suitable if you avoid pork, or are vegetarian.");
  if (t.porkUnconfirmed) out.push(`Where one ingredient comes from hasn't been confirmed yet. If you avoid pork, ask ${distributorFirstName} first.`);
  if (t.soy) out.push("Made from soy, so it isn't suitable if you're allergic to soy.");
  if (t.caffeine) out.push("Contains caffeine.");
  if (t.mayContainSugar) out.push("Sachets like this usually include sugar and creamer. Check the label if you're watching your sugar.");
  if (t.stimulant) out.push("Contains a mild stimulant, which isn't advised with high blood pressure or heart problems.");
  if (t.clotting === "strong") out.push("Can affect blood clotting, so it isn't advised with blood thinners, daily painkillers, a bleeding disorder or before an operation.");
  if (t.clotting === "mild") out.push("May affect bleeding. If you take blood thinners or daily painkillers, or have an operation coming up, check with your doctor first.");
  if (t.lowersBloodSugar) out.push("Can lower blood sugar. If you have diabetes or take medicine for it, talk to your doctor before starting.");
  if (t.mayLowerBp) out.push("May affect blood pressure. With high blood pressure, heart disease or medicine for either, check with your doctor first.");
  if (t.moodMedInteraction) out.push("Can interact with some antidepressants, sleeping pills, ARVs and epilepsy medicine. If you take any, check with your pharmacist first.");
  if (t.immuneActive) out.push("Acts on the immune system. With an autoimmune condition or during cancer treatment, check with your doctor first.");
  if (t.bindsMedicines) out.push("Can stop some medicines from being absorbed, such as ARVs, thyroid medicine and some antibiotics. Ask your pharmacist about timing.");
  if (t.liverCaution) out.push("Liver problems have been reported with reishi powder. If you have a liver condition, check with your doctor first.");
  if (p.format === "capsules" && !t.shellConfirmed)
    out.push(`What the capsule is made from hasn't been confirmed yet. If you avoid pork or animal products, ask ${distributorFirstName} first.`);
  if (t.sexualHealth) out.push("Not advised with heart disease unless your doctor agrees. With high blood pressure, check with your doctor first.");
  if (t.topical) out.push("For external use.");
  if (t.notInPregnancy) out.push("Not advised during pregnancy or breastfeeding.");
  return out;
}

/** Said on every product: the situations where the selector would send someone to a professional first. */
export const ALWAYS_CHECK =
  "Pregnant, breastfeeding, taking regular medicine or managing a health condition? Check with a doctor or pharmacist before starting any supplement.";
