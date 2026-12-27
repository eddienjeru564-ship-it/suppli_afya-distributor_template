import { one, num, has } from "./answers";
import { pickHabits, redFlags, SIGNAL_REASON, summarise } from "./advice";
import { CATALOGUE } from "./catalogue";
import { pruneAnswers } from "./flow";
import { goalLabel } from "./goals";
import { deriveProfile } from "./profile";
import { checkPlan, checkProduct, clashes } from "./safety";
import type {
  Answers,
  EngineResult,
  Exclusion,
  GoalId,
  Product,
  Profile,
  Recommendation,
  SignalId,
  UnmetGoal,
  UnmetWhy,
} from "./types";

/** How much a goal's signals count, by the rank the person gave that goal. */
const RANK_WEIGHT = [1, 0.82, 0.68];
/** Signals that only come from lifestyle answers count for less. */
const LIFESTYLE_WEIGHT = 0.4;
/** An answer has to say more than "now and then" before we suggest a product for it. */
const MIN_NEED = 0.5;
/** How well a product must match something the customer said. Weaker links don't earn a suggestion. */
const MIN_AFFINITY = 0.6;
/** From here a product can answer a goal it isn't listed under: GymEffect for the cravings behind a weight goal. */
const STRONG_AFFINITY = 0.8;
/** A much dearer product has to fit clearly better before it goes first. */
const PREMIUM_WEIGHT = 0.75;
/** Minimum match before a product can be the pick for a goal. */
const GOAL_THRESHOLD = 0.15;
/** Minimum overall match for an add-on. */
const ADDON_THRESHOLD = 0.25;

interface Scored {
  product: Product;
  score: number;
  contributions: { signal: SignalId; value: number }[];
  cautions: string[];
}

/** The goals a signal can support: every goal that raised it, less those to be checked by a doctor first. */
const openGoals = (p: Profile, s: SignalId) => (p.signalGoals[s] ?? []).filter((g) => !p.doctorFirst.includes(g));

function signalWeight(p: Profile, s: SignalId) {
  const goals = openGoals(p, s);
  if (goals.length === 0) return LIFESTYLE_WEIGHT;
  return Math.max(...goals.map((g) => RANK_WEIGHT[p.goals.indexOf(g)] ?? 0.5));
}

function scoreProduct(product: Product, p: Profile): Omit<Scored, "cautions"> {
  const contributions: Scored["contributions"] = [];
  for (const [s, affinity] of Object.entries(product.supports) as [SignalId, number][]) {
    const strength = p.signals[s] ?? 0;
    if (strength <= MIN_NEED) continue;
    // A diagnosis or a symptom to have checked never raises a product.
    if (p.signalGoals[s]?.length && openGoals(p, s).length === 0) continue;
    // Part of every contribution, so it counts when goals are matched as well as in the total.
    const dear = product.traits.premium ? PREMIUM_WEIGHT : 1;
    contributions.push({ signal: s, value: strength * affinity * signalWeight(p, s) * dear });
  }
  contributions.sort((a, b) => b.value - a.value);
  let score = contributions.reduce((sum, c) => sum + c.value, 0);
  // Prefer unsweetened options for people watching sugar.
  if (product.traits.mayContainSugar && watchingSugar(p)) score *= 0.8;
  return { product, score, contributions };
}

function goalScore(s: Scored, goal: GoalId, p: Profile) {
  return s.contributions.filter((c) => openGoals(p, c.signal).includes(goal)).reduce((sum, c) => sum + c.value, 0);
}

function audienceFits(product: Product, p: Profile) {
  const a = product.audience;
  if (!a) return true;
  if (a.sex && p.sex !== "undisclosed" && a.sex !== p.sex) return false;
  if (a.minAge && p.age !== null && p.age < a.minAge) return false;
  return true;
}

/**
 * Whether a product is made for something this customer told us. Goals we've just said have no good
 * product don't count, so an extra never contradicts that.
 */
function matches(s: Scored, p: Profile, unmet: UnmetGoal[]) {
  const closed = unmet.map((u) => u.goal);
  return s.contributions.some((c) => {
    if ((s.product.supports[c.signal] ?? 0) < MIN_AFFINITY) return false;
    const goals = openGoals(p, c.signal);
    return goals.length === 0 || goals.some((g) => !closed.includes(g));
  });
}

/** Whether a product can answer a goal, given the signals that goal raised. */
function answersGoal(product: Product, goal: GoalId, signals: SignalId[]) {
  const bar = product.goals.includes(goal) ? MIN_AFFINITY : STRONG_AFFINITY;
  return signals.some((s) => (product.supports[s] ?? 0) >= bar);
}

interface GoalOptions {
  goal: GoalId;
  options: { s: Scored; value: number }[];
}

/**
 * Picks the products for the plan, trying every combination rather than filling goals one by one, so
 * the order someone taps their goals in never costs them a match. In order of importance: their main
 * goal has a product, as many goals as possible do, and each is the best fit.
 */
function assemble(goals: GoalOptions[], limit: number): (Scored | null)[] {
  let best: { rank: number[]; picks: (Scored | null)[] } | null = null;
  const visit = (i: number, picks: (Scored | null)[], value: number) => {
    if (i === goals.length) {
      const chosen = new Set(picks.filter(Boolean));
      const rank = [picks[0] ? 1 : 0, picks.filter(Boolean).length, value, -chosen.size];
      const at = best ? rank.findIndex((x, k) => Math.abs(x - best!.rank[k]) > 1e-9) : 0;
      if (!best || (at >= 0 && rank[at] > best.rank[at])) best = { rank, picks };
      return;
    }
    const chosen = [...new Set(picks.filter((x): x is Scored => x !== null))];
    for (const o of goals[i].options) {
      const again = chosen.includes(o.s);
      if (!again && (chosen.length >= limit || chosen.some((x) => conflict(x.product, o.s.product)))) continue;
      visit(i + 1, [...picks, o.s], value + o.value);
    }
    visit(i + 1, [...picks, null], value);
  };
  visit(0, [], 0);
  return best!.picks;
}

/** Same job, or an effect that shouldn't be doubled up. */
const conflict = (a: Product, b: Product) => (Boolean(a.group) && a.group === b.group) || clashes(a, b);

/** Signals that describe opposite situations; only the stronger one may explain a pick. */
const OPPOSITES: [SignalId, SignalId][] = [["joints_mild", "joints_longterm"]];

function reasonsFor(s: Scored): string[] {
  const out: string[] = [];
  const used: SignalId[] = [];
  const top = s.contributions[0]?.value ?? 0;
  for (const c of s.contributions.slice(0, 3)) {
    // A secondary reason has to matter, or it reads as filler.
    if (used.length > 0 && c.value < top * 0.35) break;
    if (OPPOSITES.some(([a, b]) => (c.signal === a && used.includes(b)) || (c.signal === b && used.includes(a)))) continue;
    const text = s.product.reasons?.[c.signal] ?? SIGNAL_REASON[c.signal];
    if (text && !out.includes(text)) {
      out.push(text);
      used.push(c.signal);
    }
    if (out.length === 2) break;
  }
  return out;
}

/** The real reason a goal has no product. */
function whyUnmet(goal: GoalId, p: Profile, excluded: Product[]): UnmetWhy {
  if (p.doctorFirst.includes(goal)) return "doctor";
  const needs = (Object.keys(p.signals) as SignalId[]).filter((s) => p.signalGoals[s]?.includes(goal) && (p.signals[s] ?? 0) > MIN_NEED);
  if (needs.length === 0) return "not-needed";
  return excluded.some((x) => answersGoal(x, goal, needs)) ? "safety" : "no-match";
}

/**
 * What we say when a goal has no product. Sleep and stress has no headline product on purpose
 * (docs/DECISIONS.md, #3), so it says so plainly; every other goal gets the real reason.
 */
export function unmetNote(goal: GoalId, hasHabits: boolean, why: UnmetWhy = "safety"): string {
  const next = hasHabits ? "Start with the small changes below, and your distributor can talk you through anything else." : "Your distributor can talk you through other options.";
  const name = goalLabel(goal).toLowerCase();
  if (goal === "sleep_stress")
    return `For sleep and stress, we'd start with daily habits rather than a product. ${hasHabits ? "The small changes below are the usual first step, and your distributor can talk it through with you." : "Your distributor can talk it through with you."}`;
  if (why === "doctor") return `For ${name}, please speak to a doctor or pharmacist before you choose a product. What you told us is worth checking first.`;
  if (why === "not-needed") return `For ${name}, your answers don't point to a product you need right now. ${next}`;
  if (why === "combination") return `We haven't suggested a ${name} product, because it shouldn't be combined with one already in your plan. ${next}`;
  if (why === "no-match") return `We haven't suggested a ${name} product, because nothing in the range is a good match. ${next}`;
  return `We haven't suggested a ${name} product, because none suits your answers well enough. ${next}`;
}

/** People working on sugar, weight or post-meal crashes. */
function watchingSugar(p: Profile) {
  return (
    p.conditions.includes("diabetes") ||
    p.treatAs.includes("diabetes") ||
    p.goals.includes("blood_sugar") ||
    p.goals.includes("weight") ||
    (p.signals.energy_crash ?? 0) >= 0.5
  );
}

/** Short deterministic reference so a WhatsApp message can be matched to a check later. */
export function referenceFor(answers: Answers, salt = ""): string {
  const src = JSON.stringify(answers) + salt;
  let h = 2166136261;
  for (let i = 0; i < src.length; i++) {
    h ^= src.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  let n = h >>> 0;
  for (let i = 0; i < 4; i++) {
    code += alphabet[n % alphabet.length];
    n = Math.floor(n / alphabet.length);
  }
  return `SA-${code}`;
}

export function recommend(rawAnswers: Answers, opts: { salt?: string } = {}): EngineResult {
  const answers = pruneAnswers(rawAnswers);
  const profile = deriveProfile(answers);
  const plan = checkPlan(profile);

  const scored: Scored[] = [];
  const excludedAll: (Exclusion & { score: number })[] = [];
  for (const product of CATALOGUE) {
    if (product.assistedOnly || !audienceFits(product, profile)) continue;
    const base = scoreProduct(product, profile);
    const verdict = checkProduct(product, profile);
    if (verdict.exclude) {
      excludedAll.push({ product, reason: verdict.exclude, score: base.score });
      continue;
    }
    scored.push({ ...base, cautions: verdict.cautions });
  }

  const core: Recommendation[] = [];
  const addons: Recommendation[] = [];
  const planNotes = [...plan.notes];
  const unmet: UnmetGoal[] = [];

  const take = (s: Scored, role: Recommendation["role"], covers: GoalId[]) => {
    const rec: Recommendation = {
      product: s.product,
      score: Math.round(s.score * 100) / 100,
      role,
      covers,
      reasons: reasonsFor(s),
      cautions: s.cautions,
    };
    (role === "core" ? core : addons).push(rec);
  };
  const combines = (s: Scored) => ![...core, ...addons].some((r) => conflict(r.product, s.product));
  const picked = (id: string) => core.some((r) => r.product.id === id) || addons.some((r) => r.product.id === id);

  if (plan.status !== "clinic-first") {
    // One headline product per goal.
    const coreLimit = { one: 1, focused: 3, complete: 4 }[profile.planSize];
    const byGoal: GoalOptions[] = profile.goals.map((goal) => ({
      goal,
      options: scored
        .map((s) => ({ s, g: goalScore(s, goal, profile) }))
        .filter(({ s, g }) => g > GOAL_THRESHOLD && answersGoal(s.product, goal, s.contributions.map((c) => c.signal).filter((x) => openGoals(profile, x).includes(goal))))
        .map(({ s, g }) => ({ s, value: g + 0.35 * (s.score - g) }))
        .sort((a, b) => b.value - a.value),
    }));
    const picks = assemble(byGoal, coreLimit);
    picks.forEach((s, i) => {
      const { goal, options } = byGoal[i];
      if (s) {
        const existing = core.find((r) => r.product.id === s.product.id);
        if (existing) existing.covers.push(goal);
        else take(s, "core", [goal]);
      } else if (options.length === 0) {
        unmet.push({ goal, why: whyUnmet(goal, profile, excludedAll.map((e) => e.product)), note: "" });
      } else if (new Set(picks.filter(Boolean)).size < coreLimit) {
        unmet.push({ goal, why: "combination", note: "" });
      }
      // Otherwise it fits, but not in a plan this size: it can wait.
    });

    // A complete plan can carry one more strong match as a core product.
    if (profile.planSize === "complete") {
      const extra = scored
        .filter((s) => !picked(s.product.id) && combines(s) && matches(s, profile, unmet) && s.score >= 0.45)
        .sort((a, b) => b.score - a.score)[0];
      if (extra) {
        const covers = profile.goals.filter((g) => goalScore(extra, g, profile) > GOAL_THRESHOLD);
        take(extra, "core", covers);
      }
    }

    // Add-ons: good matches that didn't make the core plan, including ones
    // driven by lifestyle (e.g. low vegetables, alcohol).
    // Someone who asks for one product gets one product.
    const addonLimit = { one: 0, focused: 2, complete: 3 }[profile.planSize];
    for (const s of [...scored].sort((a, b) => b.score - a.score)) {
      if (addons.length >= addonLimit) break;
      if (picked(s.product.id)) continue;
      if (!combines(s) || !matches(s, profile, unmet)) continue;
      if (s.score < ADDON_THRESHOLD) continue;
      const covers = profile.goals.filter((g) => goalScore(s, g, profile) > GOAL_THRESHOLD);
      take(s, "addon", covers);
    }

    // A goal with no suitable product still gets a clear next step, never a dead end.
    const habits = pickHabits(profile);
    for (const u of unmet) {
      u.note = unmetNote(u.goal, habits.length > 0, u.why);
      planNotes.push(u.note);
    }
  } else if (profile.sex !== "male") {
    planNotes.push(
      "If your clinic agrees, FemiCalcium D3 is BF Suma's calcium and vitamin D product for pregnancy and breastfeeding. It's worth asking about at your next visit.",
    );
  }

  // Only show exclusions that would otherwise have been relevant.
  const excluded = excludedAll
    .filter((e) => e.score >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ product, reason }) => ({ product, reason }));

  const seeDoctor = redFlags(profile, {
    loose: one(answers, "loose_freq"),
    reflux: one(answers, "reflux_freq"),
    energyLevel: num(answers, "energy_level"),
    sugarStatus: profile.goals.includes("blood_sugar") ? one(answers, "sugar_status") : null,
    heartBp: has(answers, "heart_concerns", "bp"),
    fatty: has(answers, "liver_reasons", "fatty"),
  });

  return {
    profile,
    status: plan.status,
    core,
    addons,
    excluded,
    habits: pickHabits(profile),
    seeDoctor,
    planNotes,
    unmet,
    heard: summarise(profile),
    ref: referenceFor(answers, opts.salt),
  };
}
