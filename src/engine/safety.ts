import type { PlanStatus, PlanStop, Product, Profile } from "./types";

/**
 * Safety rules.
 *
 * These are conservative on purpose. The health check is a sales entry point,
 * but the fastest way to lose a customer (and a distributor's reputation) is
 * a recommendation that hurts someone. When in doubt we leave a product out
 * or tell the person to check with a doctor, and we say why in plain words.
 *
 * Rules read product traits, not product ids, so fixing the catalogue fixes
 * the rules. This is not a substitute for clinical review; see docs/ENGINE.md.
 */

export interface SafetyVerdict {
  exclude?: string;
  cautions: string[];
}

const hasMed = (p: Profile, m: string) => p.medications.includes(m);
const hasCond = (p: Profile, c: string) => p.conditions.includes(c);
const restricts = (p: Profile, r: string) => p.restrictions.includes(r);

export function checkProduct(product: Product, p: Profile): SafetyVerdict {
  const t = product.traits;
  const cautions: string[] = [];
  const out = (reason: string): SafetyVerdict => ({ exclude: reason, cautions: [] });

  // Allergies and dietary rules
  if (t.shellfish && restricts(p, "shellfish"))
    return out("It contains ingredients made from shellfish, and you told us you're allergic.");
  if (t.pork && restricts(p, "pork")) return out("One of its ingredients comes from pork, which you avoid.");
  if ((t.pork || t.shellfish) && restricts(p, "vegetarian"))
    return out("It contains animal-derived ingredients, and you're vegetarian or vegan.");
  if (t.soy && restricts(p, "soy")) return out("It's made from soy, and you told us you're allergic.");
  if (t.caffeine && restricts(p, "caffeine")) return out("It contains caffeine, which doesn't agree with you.");

  // Blood clotting
  const onThinners = hasMed(p, "thinners") || hasCond(p, "bleeding");
  if (t.clotting === "strong" && onThinners)
    return out(
      hasMed(p, "thinners")
        ? "It can affect blood clotting, which matters with the blood thinners you take."
        : "It can affect blood clotting, which matters with a bleeding or clotting disorder.",
    );

  // Stimulants and the heart
  const heartOrBp = hasCond(p, "bp") || hasCond(p, "heart") || hasMed(p, "bp_meds");
  if (t.stimulant && heartOrBp)
    return out("It contains a mild stimulant, which isn't advised with high blood pressure or heart problems.");
  if (t.sexualHealth && hasCond(p, "heart"))
    return out("Performance products aren't advised with heart disease unless your doctor has agreed.");

  // Cautions: still recommended, but with a clear note
  if (t.clotting === "mild" && onThinners)
    cautions.push("Reishi may thin the blood slightly. Check with your doctor first because of your blood thinners.");
  if (t.moodMedInteraction && hasMed(p, "mood"))
    cautions.push("Ginkgo can interact with some antidepressants and sleeping pills. Check with your pharmacist first.");
  if (t.lowersBloodSugar && hasMed(p, "diabetes_meds"))
    cautions.push(
      "This can lower blood sugar, adding to your diabetes medicine. Tell your doctor before starting and check your sugar more often in the first weeks.",
    );
  if (t.sexualHealth && (hasCond(p, "bp") || hasMed(p, "bp_meds")))
    cautions.push("Check with your doctor first because of your blood pressure.");
  if (t.mayLowerBp && hasMed(p, "bp_meds"))
    cautions.push("It may add to the effect of your blood pressure medicine. Keep an eye on your readings.");
  if (t.immuneActive && hasCond(p, "autoimmune"))
    cautions.push("Mushroom extracts act on the immune system. With an autoimmune condition, check with your doctor first.");
  if (t.immuneActive && hasCond(p, "cancer"))
    cautions.push("If you're having cancer treatment, your oncologist should approve this first.");
  if (t.caffeine && hasCond(p, "ulcers")) cautions.push("Drinks with caffeine can irritate stomach ulcers. Have it with food, or skip it.");
  // Every coffee and Relivin Tea (green tea), whatever the answers. Replaces a note that only showed with poor sleep.
  if (t.caffeine) cautions.push(CAFFEINE_NOTE);
  const watchingSugar =
    hasCond(p, "diabetes") ||
    p.goals.includes("blood_sugar") ||
    p.goals.includes("weight") ||
    (p.signals.energy_crash ?? 0) >= 0.5;
  if (t.mayContainSugar && watchingSugar)
    cautions.push("4 in 1 sachets usually include sugar and creamer. Check the label, or ask about a sugar-free option.");
  // What BF Suma capsule shells are made of isn't recorded, so vegetarians are asked to check, not told.
  if (product.format === "capsules" && restricts(p, "vegetarian"))
    cautions.push("Ask your distributor whether the capsule shell is plant-based, since you're vegetarian or vegan.");
  if (t.porkUnconfirmed && restricts(p, "pork"))
    cautions.push("Ask your distributor to confirm where the chondroitin comes from, since you avoid pork.");

  return { cautions };
}

/** Shown on every product with caffeine in a plan: the four coffees and Relivin Tea. */
export const CAFFEINE_NOTE = "It contains caffeine, so have it before midday.";

export interface PlanSafety {
  status: PlanStatus;
  /** Why no products are suggested, when status is clinic-first. */
  stops: PlanStop[];
  notes: string[];
}

/**
 * Safety stops: answers that mean no products and no add-ons at all, only a message to talk to a
 * professional first. The rules and their wording live here and only here.
 *
 * TO BE REVIEWED BY A PHARMACIST before going live: which answers stop the plan, and the wording.
 *
 * Order matters: the first that applies is the reason given first. Pregnancy is unchanged from
 * before; diabetes medicine counts whether it was said in the blood sugar follow-up or the
 * medicines list (profile.ts merges the two).
 */
const DOCTOR_FIRST = "Please talk to your doctor or pharmacist before taking any supplement.";

export const SAFETY_STOPS: { id: PlanStop; applies: (p: Profile) => boolean; message: (p: Profile) => string }[] = [
  {
    id: "pregnancy",
    applies: (p) => p.pregnancy !== "none",
    message: (p) => {
      const what = p.pregnancy === "pregnant" ? "pregnant" : p.pregnancy === "breastfeeding" ? "breastfeeding" : "trying for a baby";
      return `Because you're ${what}, we haven't put together a product plan. Most supplements haven't been tested in pregnancy, and what's right for you should be agreed with your clinic.`;
    },
  },
  {
    id: "cancer",
    applies: (p) => hasCond(p, "cancer"),
    message: () => "Please talk to your oncologist before taking any supplement.",
  },
  {
    id: "diabetes_meds",
    applies: (p) => hasMed(p, "diabetes_meds"),
    message: () => DOCTOR_FIRST,
  },
  {
    id: "kidney",
    applies: (p) => hasCond(p, "kidney"),
    message: () => DOCTOR_FIRST,
  },
];

/** Plan-level checks: situations where the whole plan needs a professional's input. */
export function checkPlan(p: Profile): PlanSafety {
  const stops = SAFETY_STOPS.filter((s) => s.applies(p));
  if (stops.length > 0) {
    const notes = [...new Set(stops.map((s) => s.message(p)))];
    return { status: "clinic-first", stops: stops.map((s) => s.id), notes };
  }

  const notes: string[] = [];
  if (hasCond(p, "liver")) notes.push("Because of your liver condition, check every product with your doctor first.");
  if (hasMed(p, "arvs"))
    notes.push("Some herbal products can change how ARVs work. Show this plan to your clinic before you start anything.");

  const otherMeds = p.medications.filter((m) => m !== "arvs");
  if (otherMeds.length > 0 && notes.length === 0)
    notes.push("You take regular medicine, so show this plan to your pharmacist or doctor before you start.");

  return { status: notes.length > 0 ? "review" : "ready", stops: [], notes };
}
