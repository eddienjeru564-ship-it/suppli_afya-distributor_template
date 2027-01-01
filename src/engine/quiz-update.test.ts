import { describe, expect, it } from "vitest";
import {
  CATALOGUE,
  QUESTIONS_BY_ID,
  QUIZ_GOALS,
  canLeave,
  isAnswered,
  recommend,
  resolveText,
  toggleOption,
  visibleOptions,
  visibleQuestions,
  whatsappMessage,
  type Answers,
  type EngineResult,
} from "./index";
import { CAFFEINE_NOTE, checkProduct } from "./safety";
import { deriveProfile } from "./profile";

/** The quiz changes of the 10 December 2026 review: each check the brief asked for. */

const ctx = { distributorName: "Kate Cromuel", distributorFirstName: "Kate" };

const base: Answers = {
  first_name: "Wanjiru",
  sex: "female",
  age: 34,
  pregnancy: "none",
  conditions: ["none"],
  medications: ["none"],
  restrictions: ["none"],
  plan_size: "focused",
};

/**
 * Walk the whole quiz for these goals, answering every question with its first real option
 * (the first that isn't "None of these"), the way a customer would tap through it.
 */
function walk(start: Answers): Answers {
  const a: Answers = { ...start };
  for (let guard = 0; guard < 100; guard++) {
    const q = visibleQuestions(a).find((x) => x.kind !== "section" && a[x.id] === undefined);
    if (!q) break;
    const opts = visibleOptions(q, a);
    if (q.kind === "text") a[q.id] = "Test";
    else if (q.kind === "number") a[q.id] = 40;
    else if (q.kind === "scale") a[q.id] = 2;
    else if (q.kind === "single") a[q.id] = opts[0].id;
    else a[q.id] = [(opts.find((o) => !o.exclusive) ?? opts[0]).id];
  }
  return a;
}

const all = (r: EngineResult) => [...r.core, ...r.addons];
const count = (xs: string[], x: string) => xs.filter((y) => y === x).length;

describe("name question", () => {
  const q = QUESTIONS_BY_ID.first_name;

  it("asks for a first name or nickname, and can be skipped", () => {
    expect(resolveText(q.prompt, {}, ctx)).toBe("What's your first name (or nickname)?");
    expect(resolveText(q.helper, {}, ctx)).toBe("We'll use it in your results. You can skip this.");
    expect(q.optional).toBe(true);
    // Continue needs a name; skipping (left empty) is what lets them past without one.
    expect(isAnswered(q, {})).toBe(false);
    expect(canLeave(q, {})).toBe(true);
    expect(canLeave(q, { first_name: "  " })).toBe(true);
    expect(isAnswered(q, { first_name: "Wanjiru" })).toBe(true);
  });

  it("uses the name when given", () => {
    const r = recommend({ ...base, goals: ["digestion"], gut_issues: ["bloating"], veg: "few" });
    expect(r.profile.name).toBe("Wanjiru");
    expect(resolveText(QUESTIONS_BY_ID.hello.prompt, base, ctx)).toBe("Nice to meet you, Wanjiru.");
    const msg = whatsappMessage(r, ctx);
    expect(msg).toContain("*About me:* Wanjiru, 34");
  });

  it("reads naturally when skipped", () => {
    const skipped = { ...base, first_name: undefined, goals: ["digestion"], gut_issues: ["bloating"], veg: "few" };
    const r = recommend(skipped);
    expect(r.profile.name).toBe("");
    expect(resolveText(QUESTIONS_BY_ID.hello.prompt, skipped, ctx)).toBe("Nice to meet you.");
    const msg = whatsappMessage(r, ctx);
    expect(msg).toContain("*About me:* 34 years old");
    expect(msg).not.toMatch(/\bMe,|undefined|null/);
  });
});

describe("supplement experience", () => {
  it("is no longer asked in the quiz", () => {
    expect(QUESTIONS_BY_ID.experience).toBeUndefined();
  });

  it("goes in the WhatsApp message only when answered, and never changes the plan", () => {
    const a = walk({ ...base, goals: ["energy"] });
    const r = recommend(a);
    const none = whatsappMessage(r, ctx);
    const yes = whatsappMessage(r, ctx, { usedBfSuma: "yes" });
    const no = whatsappMessage(r, ctx, { usedBfSuma: "no" });
    expect(none).not.toContain("BF Suma before");
    expect(yes).toContain("*Used BF Suma before:* Yes");
    expect(no).toContain("*Used BF Suma before:* No, this is my first time");
    // An old saved answer to the removed question is ignored.
    const old = recommend({ ...a, experience: "current_bf" });
    expect(all(old).map((x) => x.product.id)).toEqual(all(r).map((x) => x.product.id));
    expect(old.ref).toBe(r.ref);
  });
});

describe("daily life section", () => {
  const removed = ["life_intro", "meals", "sugary", "water", "active", "sleep_hours", "alcohol", "smoke"];

  it("is gone", () => {
    for (const id of removed) expect(QUESTIONS_BY_ID[id], id).toBeUndefined();
  });

  const vegCount = (goals: string[]) => visibleQuestions(walk({ ...base, goals })).filter((q) => q.id === "veg").length;

  it("asks fruit and vegetables exactly once for digestion, weight, or both", () => {
    expect(vegCount(["digestion"])).toBe(1);
    expect(vegCount(["weight"])).toBe(1);
    expect(vegCount(["digestion", "weight"])).toBe(1);
    expect(vegCount(["weight", "energy", "digestion"])).toBe(1);
  });

  it("doesn't ask it when neither goal is chosen", () => {
    for (const goals of [["energy"], ["joints", "heart"], ["immunity", "liver", "focus"]]) expect(vegCount(goals)).toBe(0);
  });

  it("keeps the same options and the low_veg signal", () => {
    expect(QUESTIONS_BY_ID.veg.options!.map((o) => o.id)).toEqual(["none", "few", "plenty"]);
    expect(deriveProfile({ ...base, goals: ["digestion"], veg: "none" }).signals.low_veg).toBe(1);
    expect(deriveProfile({ ...base, goals: ["weight"], veg: "few" }).signals.low_veg).toBe(0.6);
    expect(deriveProfile({ ...base, goals: ["weight"], veg: "plenty" }).signals.low_veg).toBeUndefined();
  });

  it("scores it under whichever of the two goals was ranked higher, and asks it in that goal's turn", () => {
    expect(deriveProfile({ ...base, goals: ["digestion", "weight"], veg: "none" }).signalGoal.low_veg).toBe("digestion");
    expect(deriveProfile({ ...base, goals: ["weight", "energy", "digestion"], veg: "none" }).signalGoal.low_veg).toBe("weight");
    const order = visibleQuestions(walk({ ...base, goals: ["weight", "energy", "digestion"] })).map((q) => q.id);
    expect(order.indexOf("veg")).toBeLessThan(order.indexOf("energy_level"));
    expect(order.indexOf("veg")).toBeGreaterThan(order.indexOf("weight_struggles"));
  });

  it("ignores old saved answers to removed questions, and a vegetables answer with neither goal", () => {
    const a = walk({ ...base, goals: ["energy", "liver"] });
    const old = { ...a, meals: "out", sugary: "daily", water: "low", active: "none", sleep_hours: "lt5", alcohol: "heavy", smoke: "yes", veg: "none" };
    const r = recommend(a);
    const o = recommend(old);
    expect(all(o).map((x) => x.product.id)).toEqual(all(r).map((x) => x.product.id));
    expect(o.profile.signals).toEqual(r.profile.signals);
    expect(o.ref).toBe(r.ref);
  });
});

describe("habit tips", () => {
  it("are gone from the result, while the doctor prompts still show", () => {
    const r = recommend({
      ...base,
      sex: "male",
      pregnancy: undefined,
      age: 52,
      goals: ["mens_health", "digestion"],
      men_concerns: ["prostate"],
      gut_issues: ["piles", "loose"],
      loose_freq: "often",
      veg: "none",
    });
    expect(r).not.toHaveProperty("habits");
    const seeDoctor = r.seeDoctor.join(" ");
    expect(seeDoctor).toMatch(/PSA/);
    expect(seeDoctor).toMatch(/bleeding/);
    expect(seeDoctor).toMatch(/Loose stools/);
    expect(whatsappMessage(r, ctx)).not.toMatch(/habit|small change/i);
  });
});

describe("coffee products", () => {
  const coffees = ["4 in 1 Cordyceps Coffee", "Reishi Coffee", "NMN Coffee", "XPower Man Coffee"];

  it("are exactly the four the brief names", () => {
    expect(CATALOGUE.filter((p) => p.format === "coffee").map((p) => p.name).sort()).toEqual([...coffees].sort());
  });

  it("always carry the midday note, once, whatever the answers", () => {
    const people = [
      deriveProfile({ ...base, sex: "male", goals: ["energy"] }),
      deriveProfile({ ...base, sex: "male", goals: ["energy"], conditions: ["ulcers"] }),
      deriveProfile({ ...base, sex: "male", goals: ["weight"], weight_struggles: ["stress"] }),
    ];
    for (const name of coffees) {
      const product = CATALOGUE.find((p) => p.name === name)!;
      for (const p of people) {
        const v = checkProduct(product, p);
        expect(v.exclude, name).toBeUndefined();
        expect(count(v.cautions, CAFFEINE_NOTE), name).toBe(1);
        expect(v.cautions.filter((c) => /midday/.test(c)), name).toHaveLength(1);
      }
    }
  });

  it("show the note once in a real plan", () => {
    const r = recommend(walk({ ...base, goals: ["energy"], energy_level: 1, energy_dips: ["morning"] }));
    const coffee = all(r).filter((x) => x.product.format === "coffee");
    expect(coffee.length).toBeGreaterThan(0);
    for (const c of coffee) expect(count(c.cautions, CAFFEINE_NOTE)).toBe(1);
  });

  it("also show on Relivin Tea, the one other product with caffeine, once", () => {
    const withCaffeine = CATALOGUE.filter((p) => p.traits.caffeine).map((p) => p.name).sort();
    expect(withCaffeine).toEqual([...coffees, "Relivin Tea"].sort());
    const relivin = CATALOGUE.find((p) => p.name === "Relivin Tea")!;
    const v = checkProduct(relivin, deriveProfile({ ...base, goals: ["heart"] }));
    expect(count(v.cautions, CAFFEINE_NOTE)).toBe(1);
    // Nothing without caffeine gets it.
    for (const p of CATALOGUE.filter((x) => !x.traits.caffeine))
      expect(checkProduct(p, deriveProfile(base)).cautions, p.id).not.toContain(CAFFEINE_NOTE);
  });

  it("keep the caffeine exclusion and the ulcers warning", () => {
    const noCaffeine = deriveProfile({ ...base, restrictions: ["caffeine"], goals: ["energy"] });
    const ulcers = deriveProfile({ ...base, conditions: ["ulcers"], goals: ["energy"] });
    for (const name of coffees) {
      const product = CATALOGUE.find((p) => p.name === name)!;
      expect(checkProduct(product, noCaffeine).exclude, name).toMatch(/caffeine/);
      expect(checkProduct(product, ulcers).cautions.join(" "), name).toMatch(/ulcers/);
    }
  });
});

describe("'one product' plan", () => {
  it("never returns more than one product, for any goal", () => {
    for (const g of QUIZ_GOALS) {
      for (const sex of ["female", "male", "undisclosed"]) {
        const goalsQ = QUESTIONS_BY_ID.goals;
        if (!visibleOptions(goalsQ, { sex }).some((o) => o.id === g.id)) continue;
        const r = recommend(walk({ ...base, sex, pregnancy: sex === "male" ? undefined : "none", goals: [g.id], plan_size: "one" }));
        expect(all(r).length, `${g.id} ${sex}`).toBeLessThanOrEqual(1);
        expect(r.addons, `${g.id} ${sex}`).toHaveLength(0);
      }
    }
  });

  it("never returns more than one product, for any mix of three goals", () => {
    const goalsQ = QUESTIONS_BY_ID.goals;
    const ids = visibleOptions(goalsQ, { sex: "undisclosed" }).map((o) => o.id);
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++)
        for (let k = j + 1; k < ids.length; k++) {
          let goals: string[] = [];
          for (const id of [ids[i], ids[j], ids[k]]) goals = toggleOption(goalsQ, goals, id);
          const r = recommend(walk({ ...base, sex: "undisclosed", goals, plan_size: "one" }));
          expect(all(r).length, goals.join(",")).toBeLessThanOrEqual(1);
        }
  });
});

describe("safety stops", () => {
  const sugar = walk({ ...base, goals: ["blood_sugar", "energy"], sugar_status: "diabetic", sugar_meds: "yes" });
  const cases: [string, Answers, string][] = [
    ["diabetes medicine, from the blood sugar follow-up", sugar, "Please talk to your doctor or pharmacist before taking any supplement."],
    ["diabetes medicine, from the medicines list", walk({ ...base, goals: ["energy", "joints"], medications: ["diabetes_meds"] }), "Please talk to your doctor or pharmacist before taking any supplement."],
    ["kidney disease", walk({ ...base, goals: ["immunity", "digestion"], conditions: ["kidney"] }), "Please talk to your doctor or pharmacist before taking any supplement."],
    ["cancer treatment", walk({ ...base, goals: ["immunity"], conditions: ["cancer"] }), "Please talk to your oncologist before taking any supplement."],
  ];

  for (const [label, answers, message] of cases) {
    it(`shows no products or add-ons for ${label}, whatever the plan size`, () => {
      for (const plan_size of ["one", "focused", "complete"]) {
        const r = recommend({ ...answers, plan_size });
        expect(r.status).toBe("clinic-first");
        expect(all(r)).toHaveLength(0);
        expect(r.planNotes).toContain(message);
        expect(r.planNotes.join(" ")).not.toMatch(/FemiCalcium/);
        const msg = whatsappMessage(r, ctx);
        expect(msg).not.toContain("Suggested plan");
        expect(msg).not.toMatch(/pregnant|trying for a baby|breastfeeding/);
      }
    });
  }

  it("says the message once when several stops apply", () => {
    const r = recommend(walk({ ...base, goals: ["energy"], conditions: ["kidney"], medications: ["diabetes_meds"] }));
    expect(r.stops).toEqual(["diabetes_meds", "kidney"]);
    expect(r.planNotes.filter((n) => /doctor or pharmacist/.test(n))).toHaveLength(1);
  });

  it("leaves the pregnancy stop as it was", () => {
    const r = recommend(walk({ ...base, pregnancy: "pregnant", goals: ["energy"] }));
    expect(r.status).toBe("clinic-first");
    expect(r.stops).toEqual(["pregnancy"]);
    expect(all(r)).toHaveLength(0);
    expect(r.planNotes[0]).toMatch(/^Because you're pregnant, we haven't put together a product plan/);
    expect(r.planNotes.join(" ")).toMatch(/FemiCalcium/);
    expect(whatsappMessage(r, ctx)).toContain("I'm pregnant, so the assessment suggested I speak to my clinic first.");
  });

  it("doesn't stop for diabetes without medicine", () => {
    const r = recommend(walk({ ...base, goals: ["blood_sugar"], sugar_status: "diabetic", sugar_meds: "no" }));
    expect(r.status).not.toBe("clinic-first");
    expect(all(r).length).toBeGreaterThan(0);
  });
});

describe("decisions after the review", () => {
  it("'two or three products' never returns more than three, add-ons included", () => {
    for (const a of QUIZ_GOALS) for (const b of QUIZ_GOALS) for (const sex of ["female", "male"]) {
      if (a.id === b.id) continue;
      const r = recommend(walk({ ...base, sex, plan_size: "focused", goals: [a.id, b.id] }));
      expect(all(r).length, `${a.id},${b.id} ${sex}`).toBeLessThanOrEqual(3);
    }
  });

  it("asks vegetarians to check capsule shells, and no one else", () => {
    const capsule = CATALOGUE.find((p) => p.format === "capsules" && !p.traits.pork && !p.traits.shellfish)!;
    const shell = /capsule shell is plant-based/;
    expect(checkProduct(capsule, deriveProfile({ ...base, restrictions: ["vegetarian"] })).cautions.some((c) => shell.test(c))).toBe(true);
    expect(checkProduct(capsule, deriveProfile(base)).cautions.some((c) => shell.test(c))).toBe(false);
    const tablet = CATALOGUE.find((p) => p.format !== "capsules" && !p.traits.pork && !p.traits.shellfish)!;
    expect(checkProduct(tablet, deriveProfile({ ...base, restrictions: ["vegetarian"] })).cautions.some((c) => shell.test(c))).toBe(false);
  });

  it("says before the start where sent answers go", () => {
    const text = resolveText(QUESTIONS_BY_ID.disclaimer.helper, {}, { distributorName: "Kate Cromuel", distributorFirstName: "Kate" });
    expect(text).toMatch(/saved in Kate's Suppli Afya workspace/);
  });
});
