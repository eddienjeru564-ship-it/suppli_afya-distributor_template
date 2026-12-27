import { describe, expect, it } from "vitest";
import {
  CATALOGUE,
  QUESTIONS,
  distributorBrief,
  isAnswered,
  pruneAnswers,
  recommend,
  toggleOption,
  visibleOptions,
  visibleQuestions,
  whatsappLink,
  leadPayload,
  readBarePlan,
  whatsappMessage,
  type Answers,
} from "./index";
import { checkProduct, clashes } from "./safety";

const ctx = { distributorName: "Grace Wambui", distributorFirstName: "Grace" };

const base: Answers = {
  first_name: "wanjiru",
  sex: "female",
  age: 34,
  pregnancy: "none",
  experience: "never",
  meals: "home",
  veg: "few",
  sugary: "daily",
  water: "low",
  active: "few",
  sleep_hours: "5to6",
  alcohol: "none",
  smoke: "no",
  conditions: ["none"],
  medications: ["none"],
  restrictions: ["none"],
  plan_size: "focused",
};

const ids = (r: ReturnType<typeof recommend>) => r.core.map((c) => c.product.id);
const all = (r: ReturnType<typeof recommend>) => [...r.core, ...r.addons].map((c) => c.product.id);

describe("recommendations", () => {
  it("builds a focused plan with one product per goal", () => {
    const r = recommend({
      ...base,
      goals: ["energy", "joints", "digestion"],
      energy_level: 2,
      energy_dips: ["afternoon", "morning"],
      joint_issues: ["pain"],
      joint_duration: "recent",
      bone_risk: "no",
      gut_issues: ["constipation"],
      constipation_freq: "weekly",
    });
    expect(r.status).toBe("ready");
    expect(r.core).toHaveLength(3);
    expect(ids(r)).toContain("gluzojoint-f");
    expect(ids(r).some((id) => ["constirelax", "veggie-veggie"].includes(id))).toBe(true);
    expect(r.core[0].covers).toContain("energy");
    for (const c of r.core) expect(c.reasons.length).toBeGreaterThan(0);
    expect(r.habits.length).toBeGreaterThan(0);
    expect(r.ref).toMatch(/^SA-[A-Z2-9]{4}$/);
  });

  it("picks the stronger joint formula for long-standing problems", () => {
    const r = recommend({
      ...base,
      age: 62,
      goals: ["joints"],
      joint_issues: ["pain", "stiffness"],
      joint_duration: "years",
      bone_risk: "no",
    });
    expect(ids(r)[0]).toBe("arthroxtra");
  });

  it("never recommends two products from the same group", () => {
    const r = recommend({
      ...base,
      plan_size: "complete",
      goals: ["joints", "womens_health", "energy"],
      joint_issues: ["pain", "bones"],
      joint_duration: "years",
      bone_risk: "yes",
      women_concerns: ["bones", "energy"],
      energy_level: 1,
      energy_dips: ["morning"],
    });
    const groups = [...r.core, ...r.addons].map((c) => c.product.group).filter(Boolean);
    expect(new Set(groups).size).toBe(groups.length);
  });

  it("respects plan size 'one'", () => {
    const r = recommend({
      ...base,
      plan_size: "one",
      goals: ["immunity", "energy"],
      sick_often: "often",
      recovery: "slow",
      energy_level: 2,
      energy_dips: ["all_day"],
    });
    expect(r.core).toHaveLength(1);
    expect(r.core[0].product.goals).toContain("immunity");
  });
});

describe("safety", () => {
  it("puts pregnancy on a clinic-first path with no product plan", () => {
    const r = recommend({ ...base, pregnancy: "pregnant", goals: ["energy"], energy_level: 1, energy_dips: ["all_day"] });
    expect(r.status).toBe("clinic-first");
    expect(r.core).toHaveLength(0);
    expect(r.addons).toHaveLength(0);
    expect(r.planNotes.join(" ")).toMatch(/clinic/i);
  });

  it("leaves out shellfish-derived products for shellfish allergy", () => {
    const r = recommend({
      ...base,
      restrictions: ["shellfish"],
      goals: ["joints", "weight"],
      joint_issues: ["pain"],
      joint_duration: "months",
      bone_risk: "no",
      weight_goal: "some",
      weight_struggles: ["portions"],
    });
    for (const id of all(r)) expect(CATALOGUE.find((p) => p.id === id)!.traits.shellfish).toBeFalsy();
    expect(r.excluded.map((e) => e.product.id)).toEqual(expect.arrayContaining(["gluzojoint-f"]));
  });

  it("leaves out pork-derived chondroitin for people who avoid pork", () => {
    const r = recommend({
      ...base,
      restrictions: ["pork"],
      goals: ["joints"],
      joint_issues: ["pain"],
      joint_duration: "recent",
      bone_risk: "no",
    });
    expect(all(r)).not.toContain("gluzojoint-f");
    // ArthroXtra's chondroitin source isn't confirmed, so it's left out too, and we say so.
    expect(all(r)).not.toContain("arthroxtra");
    expect(r.excluded.find((e) => e.product.id === "arthroxtra")?.reason).toMatch(/haven't confirmed/);
  });

  it("leaves out ginkgo and MicrO2 Cycle for people on blood thinners", () => {
    const r = recommend({
      ...base,
      medications: ["thinners"],
      goals: ["heart", "focus"],
      heart_concerns: ["circulation"],
      focus_issues: ["memory"],
    });
    expect(all(r)).not.toContain("micro2-cycle");
    expect(all(r)).not.toContain("cerebrain");
    expect(r.status).toBe("review");
  });

  it("sends diabetes to a doctor instead of suggesting a blood sugar product", () => {
    const r = recommend({ ...base, goals: ["blood_sugar"], sugar_status: "diabetic", sugar_meds: "yes" });
    expect(all(r)).toEqual([]);
    expect(r.unmet).toMatchObject([{ goal: "blood_sugar", why: "doctor" }]);
    expect(r.status).toBe("review");
    expect(r.profile.medications).toContain("diabetes_meds");
  });

  it("never suggests a product for high blood pressure, and counts it for every other goal", () => {
    const r = recommend({ ...base, sex: "male", pregnancy: undefined, goals: ["heart", "mens_health"], heart_concerns: ["bp"], men_concerns: ["vitality"] });
    expect(all(r)).toEqual([]);
    expect(r.unmet.map((u) => u.why)).toEqual(["doctor", "safety"]);
    expect(r.profile.conditions).toContain("bp");
  });

  it("never suggests something with caffeine for sleep and stress", () => {
    const r = recommend({ ...base, goals: ["sleep_stress"], stress_level: 4, sleep_quality: ["falling", "waking"] });
    for (const c of r.core.filter((c) => c.covers.includes("sleep_stress"))) expect(c.product.traits.caffeine).toBeFalsy();
  });

  it("drops coffee products when caffeine doesn't agree", () => {
    const r = recommend({
      ...base,
      restrictions: ["caffeine"],
      goals: ["energy"],
      energy_level: 1,
      energy_dips: ["morning"],
    });
    for (const id of all(r)) expect(CATALOGUE.find((p) => p.id === id)!.traits.caffeine).toBeFalsy();
  });

  it("drops stimulant weight products with high blood pressure", () => {
    const r = recommend({
      ...base,
      conditions: ["bp"],
      goals: ["weight"],
      weight_goal: "lots",
      weight_struggles: ["portions", "cravings"],
    });
    expect(all(r)).not.toContain("ez-xlim");
  });

  it("drops performance products with heart disease", () => {
    const r = recommend({
      ...base,
      first_name: "otieno",
      sex: "male",
      pregnancy: undefined,
      age: 52,
      conditions: ["heart"],
      goals: ["mens_health"],
      men_concerns: ["performance", "prostate"],
    });
    expect(all(r)).not.toContain("xpower-man-plus");
    expect(all(r)).toEqual([]);
    expect(r.unmet[0].why).toBe("doctor");
    expect(r.seeDoctor.join(" ")).toMatch(/PSA/);
  });

  it("flags ARVs for clinic review", () => {
    const r = recommend({ ...base, medications: ["arvs"], goals: ["immunity"], sick_often: "often", recovery: "slow" });
    expect(r.status).toBe("review");
    expect(r.planNotes.join(" ")).toMatch(/ARVs/);
  });

  it("does not show women's products to men or men's products to women", () => {
    const m = recommend({
      ...base,
      sex: "male",
      pregnancy: undefined,
      goals: ["skin_ageing", "joints"],
      skin_concerns: ["dull", "lines"],
      joint_issues: ["bones"],
      bone_risk: "yes",
      plan_size: "complete",
    });
    for (const r of [...m.core, ...m.addons]) expect(r.product.audience?.sex).not.toBe("female");
  });
});

/** What each answer leaves out, written out by hand. If a rule or a trait changes, this must be changed on purpose. */
const LEAVES_OUT: Record<string, string[]> = {
  "medications:thinners": ["ganoderma-spores", "quad-reishi", "cordyceps-coffee", "reishi-coffee", "micro2-cycle", "cerebrain", "arthroxtra", "gluzojoint-f", "youth-ever", "feminergy", "xpower-coffee"],
  "medications:bp_meds": ["micro2-cycle", "relivin-tea", "ez-xlim", "xpower-man-plus", "xpower-coffee"],
  "medications:diabetes_meds": ["ez-xlim", "gymeffect", "glugogone"],
  "medications:arvs": ["cerebrain", "zaminocal-plus", "femicalcium-d3"],
  "medications:mood": ["cerebrain", "ez-xlim"],
  "medications:thyroid_meds": ["zaminocal-plus", "femicalcium-d3", "ez-xlim"],
  "medications:short_course": ["zaminocal-plus", "femicalcium-d3"],
  "medications:hormones": [],
  "medications:other": [],
  "conditions:diabetes": ["ez-xlim", "gymeffect", "glugogone"],
  "conditions:bp": ["micro2-cycle", "relivin-tea", "ez-xlim", "xpower-man-plus", "xpower-coffee"],
  "conditions:kidney": ["zaminocal-plus", "femicalcium-d3"],
  "conditions:liver": ["ganoderma-spores", "quad-reishi", "reishi-coffee"],
  "conditions:ulcers": [],
  "conditions:cancer": ["refined-yunzhi", "ganoderma-spores", "quad-reishi", "cordyceps-coffee", "reishi-coffee", "constirelax"],
  "conditions:thyroid": ["zaminocal-plus", "femicalcium-d3", "ez-xlim"],
  "conditions:epilepsy": ["cerebrain"],
  "conditions:other": [],
  "restrictions:shellfish": ["arthroxtra", "gluzojoint-f", "ez-xlim"],
  "restrictions:soy": ["detoxilive"],
  "restrictions:pork": ["refined-yunzhi", "ganoderma-spores", "quad-reishi", "detoxilive", "arthroxtra", "gluzojoint-f", "zaminocal-plus", "femicalcium-d3", "novel-depile", "gymeffect", "glugogone", "feminergy", "prostatrelax", "xpower-man-plus"],
  "restrictions:caffeine": ["cordyceps-coffee", "reishi-coffee", "nmn-coffee", "relivin-tea", "xpower-coffee"],
};
LEAVES_OUT["medications:painkillers"] = LEAVES_OUT["conditions:bleeding"] = LEAVES_OUT["conditions:surgery"] = LEAVES_OUT["medications:thinners"];
LEAVES_OUT["conditions:heart"] = LEAVES_OUT["conditions:bp"];
LEAVES_OUT["conditions:autoimmune"] = LEAVES_OUT["conditions:cancer"];
LEAVES_OUT["restrictions:vegetarian"] = [...LEAVES_OUT["restrictions:pork"], "ez-xlim"];

describe("the safety table", () => {
  const plain = recommend(base).profile;
  it("covers every health answer we ask for", () => {
    const asked = ["conditions", "medications", "restrictions"].flatMap((q) => QUESTIONS.find((x) => x.id === q)!.options!.filter((o) => o.id !== "none").map((o) => `${q}:${o.id}`));
    expect(Object.keys(LEAVES_OUT).sort()).toEqual(asked.sort());
  });
  for (const [answer, expected] of Object.entries(LEAVES_OUT)) {
    it(`${answer} leaves out exactly the right products`, () => {
      const [q, id] = answer.split(":");
      const out = CATALOGUE.filter((x) => checkProduct(x, { ...plain, [q]: [id] }).exclude).map((x) => x.id);
      expect(out.sort()).toEqual([...expected].sort());
    });
  }
  it("holds the plan for a pharmacist or doctor when it should", () => {
    const status = (q: string, id: string) => recommend({ ...base, goals: ["skin_ageing"], skin_concerns: ["dull"], [q]: [id] }).status;
    for (const key of Object.keys(LEAVES_OUT)) {
      const [q, id] = key.split(":");
      const ready = q === "restrictions" || ["bp", "ulcers"].includes(id);
      expect(status(q, id), key).toBe(ready ? "ready" : "review");
    }
  });
});

describe("only what fits", () => {
  const two = (x: Answers) => recommend({ ...base, sleep_hours: "7to8", ...x });

  it("suggests nothing when the answers don't point to a need", () => {
    const none: Answers[] = [
      { goals: ["energy"], energy_level: 5, energy_dips: ["none"] },
      { goals: ["energy"], energy_level: 3, energy_dips: ["none"] },
      { goals: ["immunity"], sick_often: "rarely", recovery: "quick" },
      // Two or three colds a year, over in about a week, is normal.
      { goals: ["immunity"], sick_often: "sometimes", recovery: "week" },
      { goals: ["digestion"], gut_issues: ["none"], veg: "plenty" },
      { goals: ["heart"], heart_concerns: ["general"] },
      { goals: ["focus"], focus_issues: ["general"] },
    ];
    for (const a of none) {
      const r = two({ veg: "plenty", sugary: "rarely", ...a });
      expect(all(r), JSON.stringify(a)).toEqual([]);
      expect(r.unmet[0].why).toBe("not-needed");
      expect(r.planNotes).toContain(r.unmet[0].note);
    }
  });

  it("gives someone who asks for one product exactly one", () => {
    const r = two({ plan_size: "one", veg: "none", goals: ["immunity", "energy"], sick_often: "often", recovery: "slow", energy_level: 1, energy_dips: ["all_day"] });
    expect(all(r)).toHaveLength(1);
  });

  it("never offers an expensive immune product for poor sleep", () => {
    const r = recommend({ ...base, goals: ["sleep_stress"], stress_level: 5, sleep_quality: ["falling", "waking"], plan_size: "complete" });
    expect(all(r).filter((id) => ["ganoderma-spores", "reishi-coffee"].includes(id))).toEqual([]);
  });

  it("counts a diagnosis from one goal for every other goal", () => {
    const sugar = two({ goals: ["blood_sugar", "weight"], sugar_status: "diabetic", sugar_meds: "no", weight_goal: "some", weight_struggles: ["cravings"] });
    expect(all(sugar)).not.toContain("gymeffect");
    const liver = two({ goals: ["liver", "immunity"], liver_reasons: ["fatty"], sick_often: "often", recovery: "slow" });
    expect(all(liver)).not.toContain("ganoderma-spores");
    expect(liver.status).toBe("review");
  });

  it("is careful about borderline sugar without telling anyone the customer has diabetes", () => {
    const r = two({ goals: ["blood_sugar", "weight"], sugar_status: "borderline", weight_goal: "some", weight_struggles: ["cravings"] });
    expect(all(r)).not.toContain("gymeffect");
    expect(r.profile.conditions).toEqual([]);
    expect(distributorBrief(r).flags).toEqual([]);
  });

  it("never swaps in a bone product for joint pain because of someone's age", () => {
    const r = two({ age: 62, goals: ["joints"], joint_issues: ["pain"], joint_duration: "years", bone_risk: "no", medications: ["thinners"] });
    expect(all(r)).toEqual([]);
    expect(r.unmet[0].why).toBe("safety");
    const asked = two({ age: 62, goals: ["joints"], joint_issues: ["bones"], bone_risk: "yes" });
    expect(asked.core[0].product.group).toBe("calcium");
  });

  it("puts the product that costs less first when both fit about as well", () => {
    expect(ids(two({ goals: ["immunity"], sick_often: "rarely", recovery: "slow", plan_size: "complete" }))[0]).toBe("refined-yunzhi");
    expect(ids(two({ goals: ["skin_ageing"], skin_concerns: ["lines"], plan_size: "complete" }))[0]).toBe("youth-ever");
  });

  it("sends a family history of heart trouble for a check, not to a product", () => {
    const r = two({ goals: ["heart"], heart_concerns: ["family"] });
    expect(all(r)).toEqual([]);
    expect(r.unmet[0].why).toBe("doctor");
    expect(r.seeDoctor.join(" ")).toMatch(/blood pressure and cholesterol/);
  });

  it("answers a weight goal with something for the cravings behind it", () => {
    const r = two({ goals: ["weight"], weight_goal: "some", weight_struggles: ["cravings"] });
    expect(ids(r)).toEqual(["gymeffect"]);
    expect(r.core[0].reasons[0]).toMatch(/cravings/);
  });

  it("doesn't lose a match because of the order goals were picked in", () => {
    const skinFocus = { skin_concerns: ["dull"], focus_issues: ["memory"] };
    for (const goals of [["skin_ageing", "focus"], ["focus", "skin_ageing"]]) expect(two({ goals, ...skinFocus }).unmet).toEqual([]);
    // Arthritis sends joints to a doctor; bones, picked under women's health, still gets its answer.
    const r = two({ goals: ["joints", "womens_health"], joint_issues: ["arthritis", "bones"], joint_duration: "years", bone_risk: "yes", women_concerns: ["bones"] });
    expect(r.unmet.map((u) => u.goal)).toEqual(["joints"]);
    expect(r.core[0].covers).toEqual(["womens_health"]);
  });

  it("never offers an extra for a goal it has just said has no good match", () => {
    const r = two({ goals: ["energy"], energy_level: 5, energy_dips: ["after_meals"], plan_size: "complete" });
    expect(r.unmet[0].goal).toBe("energy");
    expect(all(r)).toEqual([]);
  });

  it("never pairs ginkgo with danshen", () => {
    const r = two({ goals: ["focus", "heart"], focus_issues: ["memory"], heart_concerns: ["circulation"], plan_size: "complete" });
    expect(all(r)).toContain("cerebrain");
    expect(all(r)).not.toContain("micro2-cycle");
    expect(r.unmet).toMatchObject([{ goal: "heart", why: "combination" }]);
  });

  it("never picks a product that only the distributor should discuss", () => {
    const only = CATALOGUE.filter((x) => x.assistedOnly).map((x) => x.id);
    expect(only.sort()).toEqual(["detoxilive", "ez-xlim", "glugogone", "nmn-duo", "novel-depile", "prostatrelax", "relivin-tea"]);
  });
});

describe("flow", () => {
  it("hides follow-ups for goals that weren't chosen, and prunes their answers", () => {
    const a: Answers = { ...base, goals: ["energy"], energy_level: 2, sick_often: "often" };
    const visible = visibleQuestions(a).map((q) => q.id);
    expect(visible).toContain("energy_level");
    expect(visible).not.toContain("sick_often");
    expect(pruneAnswers(a).sick_often).toBeUndefined();
  });

  it("asks goal follow-ups in the order the goals were ranked", () => {
    const order = visibleQuestions({ ...base, goals: ["joints", "energy"] }).map((q) => q.id);
    expect(order.indexOf("joint_issues")).toBeLessThan(order.indexOf("energy_level"));
    expect(order.indexOf("energy_dips")).toBeLessThan(order.indexOf("life_intro"));
    expect(order.indexOf("goals")).toBeLessThan(order.indexOf("joint_issues"));
  });

  it("hides the pregnancy question for men and the men's goal for women", () => {
    expect(visibleQuestions({ sex: "male" }).map((q) => q.id)).not.toContain("pregnancy");
    const goalsQ = QUESTIONS.find((q) => q.id === "goals")!;
    expect(visibleOptions(goalsQ, { sex: "female" }).map((o) => o.id)).not.toContain("mens_health");
    expect(visibleOptions(goalsQ, { sex: "undisclosed" }).map((o) => o.id)).toContain("mens_health");
  });

  it("handles exclusive options and max selections", () => {
    const q = QUESTIONS.find((x) => x.id === "gut_issues")!;
    expect(toggleOption(q, ["bloating"], "none")).toEqual(["none"]);
    expect(toggleOption(q, ["none"], "bloating")).toEqual(["bloating"]);
    const goals = QUESTIONS.find((x) => x.id === "goals")!;
    expect(toggleOption(goals, ["energy", "immunity", "digestion"], "weight")).toHaveLength(3);
  });

  it("validates age range", () => {
    const q = QUESTIONS.find((x) => x.id === "age")!;
    expect(isAnswered(q, { age: 17 })).toBe(false);
    expect(isAnswered(q, { age: 34 })).toBe(true);
  });
});

describe("handoff", () => {
  it("writes a WhatsApp message in the customer's voice with a reference", () => {
    const r = recommend({ ...base, goals: ["digestion"], gut_issues: ["bloating"] });
    const msg = whatsappMessage(r, ctx);
    expect(msg).toMatch(/^Hi Grace/);
    expect(msg).toContain("Wanjiru");
    expect(msg).toContain(r.ref);
    const link = whatsappLink("+254 712 345 678", msg);
    expect(link.startsWith("https://wa.me/254712345678?text=")).toBe(true);
  });

  it("never puts a condition, medicine, allergy or pregnancy in the WhatsApp message", () => {
    const goals: Answers = { goals: ["skin_ageing"], skin_concerns: ["dull"] };
    const HEALTH = /diabet|pressure|heart disease|kidney|liver|ulcer|bleed|cancer|immune cond|thyroid|epilep|seizure|operation|thinner|ARV|HIV|antidepress|sleeping pill|painkill|antibiotic|TB|malaria|contracep|HRT|prescription|shellfish|soy|pork|halal|vegetarian|pregnan|breastfeed|baby/i;
    for (const q of ["conditions", "medications", "restrictions"])
      for (const o of QUESTIONS.find((x) => x.id === q)!.options!) expect(whatsappMessage(recommend({ ...base, ...goals, [q]: [o.id] }), ctx), o.id).not.toMatch(HEALTH);
    for (const pregnancy of ["pregnant", "trying", "breastfeeding"]) expect(whatsappMessage(recommend({ ...base, ...goals, pregnancy }), ctx)).not.toMatch(HEALTH);
    expect(whatsappMessage(recommend({ ...base, ...goals, medications: ["arvs"] }), ctx)).toMatch(/check this with a pharmacist or doctor/);
  });

  it("strips every health answer unless the customer agrees to share them", () => {
    const answers: Answers = { ...base, goals: ["heart", "skin_ageing"], heart_concerns: ["bp", "cholesterol"], skin_concerns: ["dull"], medications: ["arvs", "thinners"], conditions: ["diabetes"], restrictions: ["shellfish"] };
    const r = recommend(answers);
    const sent = leadPayload(r, answers, false);
    expect(Object.keys(sent.answers).sort()).toEqual(["age", "experience", "first_name", "goals", "plan_size", "sex"]);
    expect(JSON.stringify(sent)).not.toMatch(/arv|thinner|diabet|bp|cholesterol|shellfish|pregnan/i);
    expect(readBarePlan(sent.plan)).toEqual({ status: "review", core: r.core.map((c) => c.product.id), addons: r.addons.map((c) => c.product.id) });
    expect(leadPayload(r, answers, true)).toEqual({ answers, shareHealth: true });
  });

  it("only accepts a plan the engine could have made", () => {
    const ok = { status: "ready", core: ["probio3"], addons: [] };
    expect(readBarePlan(ok)).toEqual(ok);
    for (const bad of [null, "x", {}, { ...ok, status: "fine" }, { ...ok, core: ["ez-xlim"] }, { ...ok, core: ["nope"] }, { ...ok, core: ["constructor"] }, { ...ok, core: "probio3" }, { ...ok, core: Array(5).fill("probio3") }, { ...ok, status: "clinic-first" }])
      expect(readBarePlan(bad), JSON.stringify(bad)).toBeNull();
  });

  it("gives the distributor flags and an opener", () => {
    const r = recommend({ ...base, medications: ["bp_meds"], goals: ["heart"], heart_concerns: ["bp"] });
    const b = distributorBrief(r);
    expect(b.flags).toContain("Takes blood pressure medicine");
    expect(b.opener).toMatch(/^Hi Wanjiru/);
    expect(b.tips.join(" ")).toMatch(/First time/);
  });
});

// ------------------------------------------------------------------ fuzz
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function randomAnswers(rand: () => number): Answers {
  const a: Answers = {};
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  for (let guard = 0; guard < 200; guard++) {
    const q = visibleQuestions(a).find((x) => x.kind !== "section" && a[x.id] === undefined);
    if (!q) break;
    const opts = visibleOptions(q, a);
    switch (q.kind) {
      case "text":
        a[q.id] = "Test";
        break;
      case "number":
        a[q.id] = 18 + Math.floor(rand() * 70);
        break;
      case "scale":
        a[q.id] = 1 + Math.floor(rand() * 5);
        break;
      case "single":
        a[q.id] = pick(opts).id;
        break;
      case "multi":
      case "ranked": {
        let sel: string[] = [];
        const n = 1 + Math.floor(rand() * (q.max ?? 3));
        for (let i = 0; i < n; i++) sel = toggleOption(q, sel, pick(opts).id);
        a[q.id] = sel.length ? sel : [opts[0].id];
        break;
      }
    }
  }
  return a;
}

describe("fuzz", () => {
  it("never recommends something its own safety rules exclude, and stays within limits", () => {
    const rand = rng(42);
    for (let i = 0; i < 3000; i++) {
      const a = randomAnswers(rand);
      const r = recommend(a);
      const limit = { one: 1, focused: 3, complete: 4 }[r.profile.planSize];
      expect(r.core.length).toBeLessThanOrEqual(limit);
      if (r.status === "clinic-first") expect(r.core.length + r.addons.length).toBe(0);
      const recs = [...r.core, ...r.addons];
      const groups = recs.map((x) => x.product.group).filter(Boolean);
      expect(new Set(groups).size).toBe(groups.length);
      expect(new Set(recs.map((x) => x.product.id)).size).toBe(recs.length);
      if (r.profile.planSize === "one") expect(recs.length).toBeLessThanOrEqual(1);
      for (const [x, y] of recs.flatMap((m, k) => recs.slice(k + 1).map((n) => [m, n]))) expect(clashes(x.product, y.product)).toBe(false);
      // Every goal is covered, waiting for a bigger plan, or has a stated reason.
      for (const u of r.unmet) expect(u.note.length).toBeGreaterThan(20);
      for (const rec of recs) {
        expect(rec.product.assistedOnly).toBeFalsy();
        expect(checkProduct(rec.product, r.profile).exclude).toBeUndefined();
        const sex = rec.product.audience?.sex;
        if (sex && r.profile.sex !== "undisclosed") expect(sex).toBe(r.profile.sex);
      }
      expect(whatsappMessage(r, ctx).length).toBeLessThan(1500);
    }
  });
});

describe("catalogue", () => {
  it("never says a pack lasts longer than it can, one a day", () => {
    // A box of 20 sachets can't last a month. Doses of more than one a day are set per product.
    for (const p of CATALOGUE) {
      const m = p.pack?.match(/^(\d+) (sachets|tea bags|pouches)$/);
      if (m) expect(p.supplyDays, p.id).toBeLessThanOrEqual(Number(m[1]));
    }
  });

  it("carries the label cautions read off the packs", () => {
    const byId = Object.fromEntries(CATALOGUE.map((p) => [p.id, p]));
    for (const id of ["relivin-tea", "youth-ever", "micro2-cycle"]) expect(byId[id].traits.notInPregnancy, id).toBe(true);
    expect(byId["relivin-tea"].traits.caffeine).toBe(true);
    expect(byId["relivin-tea"].goals).not.toContain("sleep_stress");
  });
});
