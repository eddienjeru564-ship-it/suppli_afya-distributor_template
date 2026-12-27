import type { PlanStatus, Product, Profile } from "./types";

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
/** Said, or handled as if it were (see Profile.treatAs). */
const hasCond = (p: Profile, c: string) => p.conditions.includes(c) || p.treatAs.includes(c);
const restricts = (p: Profile, r: string) => p.restrictions.includes(r);

/** Effects that shouldn't be doubled up. A plan carries at most one product with each. */
const NO_STACK = ["lowersBloodSugar", "mayLowerBp", "caffeine", "stimulant", "immuneActive"] as const;

/** Whether two products share an effect that shouldn't be doubled up. */
export function clashes(a: Product, b: Product): boolean {
  // Two mild precautions are fine for someone with no bleeding risk (PMC9586694 found no bleeding from
  // these on their own); a strong one, like ginkgo or danshen, isn't paired with anything.
  if (a.traits.clotting && b.traits.clotting && (a.traits.clotting === "strong" || b.traits.clotting === "strong")) return true;
  return NO_STACK.some((t) => Boolean(a.traits[t]) && Boolean(b.traits[t]));
}

/** A capsule whose shell nobody has confirmed. Most are gelatin, which often comes from pork. */
const shellUnconfirmed = (product: Product) => product.format === "capsules" && !product.traits.shellConfirmed;

/**
 * Product-level rules. Sources, checked December 2026 (a pharmacist still has to approve every rule):
 * - glucosamine and blood thinners: NCCIH, "How Medications and Supplements Can Interact"
 * - bleeding risk by supplement: PMC9586694 (2022 review)
 * - danshen and heart or blood pressure medicine: Mayo Clinic, "Herbal supplements and heart medicines"
 * - ginkgo with warfarin and efavirenz: NCCIH Clinical Digest, December 2024
 * - calcium with dolutegravir: FDA label for Tivicay; with levothyroxine and quinolones: NIH ODS, Calcium
 * - reishi, liver injury, bleeding and the immune system: Memorial Sloan Kettering, "Reishi Mushroom"
 * Rules about blood sugar, blood pressure and performance products are precautions without a source yet.
 */
export function checkProduct(product: Product, p: Profile): SafetyVerdict {
  const t = product.traits;
  const cautions: string[] = [];
  const out = (reason: string): SafetyVerdict => ({ exclude: reason, cautions: [] });

  // Allergies and dietary rules. When we can't confirm an ingredient, we treat it as there.
  if (t.shellfish && restricts(p, "shellfish"))
    return out("It contains ingredients made from shellfish, and you told us you're allergic.");
  if (t.pork && restricts(p, "pork")) return out("One of its ingredients comes from pork, which you avoid.");
  if ((t.pork || t.porkUnconfirmed || t.shellfish) && restricts(p, "vegetarian"))
    return out("It contains animal-derived ingredients, and you're vegetarian or vegan.");
  if (t.porkUnconfirmed && restricts(p, "pork"))
    return out("We haven't confirmed whether one of its ingredients comes from pork, which you avoid.");
  if (shellUnconfirmed(product) && restricts(p, "pork"))
    return out("We haven't confirmed whether its capsule is made from pork gelatin, and you avoid pork.");
  if (shellUnconfirmed(product) && restricts(p, "vegetarian"))
    return out("We haven't confirmed whether its capsule is plant-based, and you're vegetarian or vegan.");
  if (t.soy && restricts(p, "soy")) return out("It's made from soy, and you told us you're allergic.");
  if (t.caffeine && restricts(p, "caffeine")) return out("It contains caffeine, which doesn't agree with you.");
  if (t.caffeine && (p.signals.sleep_poor ?? 0) >= 0.5)
    return out("It contains caffeine, and you told us you're not sleeping well.");

  // Bleeding
  if (t.clotting) {
    if (hasMed(p, "thinners")) return out("It may affect bleeding, which matters with the blood thinners you take.");
    if (hasMed(p, "painkillers")) return out("It may affect bleeding, which matters with the painkillers you take.");
    if (hasCond(p, "bleeding")) return out("It may affect bleeding, which matters with a bleeding or clotting disorder.");
    if (hasCond(p, "surgery")) return out("It may affect bleeding, which matters before an operation.");
  }

  // Heart and blood pressure
  const heart = hasCond(p, "heart");
  const bp = hasCond(p, "bp") || hasMed(p, "bp_meds");
  if (t.stimulant && (heart || bp || hasCond(p, "thyroid") || hasMed(p, "thyroid_meds") || hasMed(p, "mood")))
    return out("It contains a mild stimulant, which isn't advised with the condition or medicine you told us about.");
  if (t.sexualHealth && (heart || bp))
    return out("Performance products aren't advised with heart or blood pressure problems unless your doctor has agreed.");
  if (t.mayLowerBp && (heart || bp))
    return out("It may affect blood pressure, so your doctor should agree first.");

  // Medicines it can interfere with
  if (t.moodMedInteraction) {
    if (hasMed(p, "mood")) return out("Ginkgo can interact with some antidepressants and sleeping pills.");
    if (hasMed(p, "arvs")) return out("Ginkgo can affect how some ARVs work.");
    if (hasCond(p, "epilepsy")) return out("Ginkgo isn't advised with epilepsy or seizures.");
  }
  if (t.bindsMedicines) {
    if (hasMed(p, "arvs")) return out("Calcium can stop some ARVs from being absorbed. Ask your clinic about timing.");
    if (hasMed(p, "thyroid_meds") || hasCond(p, "thyroid"))
      return out("Calcium can stop thyroid medicine from being absorbed. Ask your pharmacist about timing.");
    if (hasMed(p, "short_course")) return out("Calcium can stop some antibiotics from being absorbed. Finish your treatment first.");
    if (hasCond(p, "kidney")) return out("Minerals can build up when kidneys aren't working well.");
  }

  // Blood sugar
  if (t.lowersBloodSugar && (hasMed(p, "diabetes_meds") || hasCond(p, "diabetes")))
    return out("It may lower blood sugar, so your doctor should agree first.");

  // Immune system and liver
  if (t.immuneActive && hasCond(p, "autoimmune")) return out("It acts on the immune system, which matters with an autoimmune condition.");
  if (t.immuneActive && hasCond(p, "cancer")) return out("It acts on the immune system, so your cancer doctor should agree first.");
  if (t.liverCaution && hasCond(p, "liver")) return out("Liver problems have been reported with reishi powder, so your doctor should agree first.");

  // Cautions: still recommended, but with a clear note
  if (t.caffeine && hasCond(p, "ulcers")) cautions.push("Drinks with caffeine can irritate stomach ulcers. Have it with food, or skip it.");
  if (t.caffeine && bp) cautions.push("It contains caffeine, which can raise blood pressure for a while. Keep an eye on your readings.");
  const watchingSugar =
    hasCond(p, "diabetes") ||
    p.goals.includes("blood_sugar") ||
    p.goals.includes("weight") ||
    (p.signals.energy_crash ?? 0) >= 0.5;
  if (t.mayContainSugar && watchingSugar)
    cautions.push("4 in 1 sachets usually include sugar and creamer. Check the label, or ask about a sugar-free option.");

  return { cautions };
}

export interface PlanSafety {
  status: PlanStatus;
  notes: string[];
}

/** Plan-level checks: situations where the whole plan needs a professional's input. */
export function checkPlan(p: Profile): PlanSafety {
  if (p.pregnancy !== "none") {
    const what =
      p.pregnancy === "pregnant" ? "pregnant" : p.pregnancy === "breastfeeding" ? "breastfeeding" : "trying for a baby";
    return {
      status: "clinic-first",
      notes: [
        `Because you're ${what}, we haven't put together a product plan. Most supplements haven't been tested in pregnancy, and what's right for you should be agreed with your clinic.`,
      ],
    };
  }

  const notes: string[] = [];
  if (hasCond(p, "kidney"))
    notes.push("Because of your kidney condition, check every product with your doctor first. Some herbs are cleared by the kidneys.");
  if (hasCond(p, "liver")) notes.push("Because of what you told us about your liver, check every product with your doctor first.");
  if (hasCond(p, "cancer"))
    notes.push("If you're having cancer treatment, please don't add anything without your oncologist's approval.");
  if (hasMed(p, "arvs"))
    notes.push("Some herbal products can change how ARVs work. Show this plan to your clinic before you start anything.");

  const otherMeds = p.medications.filter((m) => m !== "arvs");
  if (otherMeds.length > 0 && notes.length === 0)
    notes.push("You take medicine, so show this plan to your pharmacist or doctor before you start.");
  const CHECK_FIRST = ["diabetes", "heart", "bleeding", "autoimmune", "thyroid", "epilepsy", "surgery", "other"];
  if (notes.length === 0 && CHECK_FIRST.some((c) => hasCond(p, c)))
    notes.push("Because of something you told us about your health, show this plan to your pharmacist or doctor before you start.");

  return { status: notes.length > 0 ? "review" : "ready", notes };
}
