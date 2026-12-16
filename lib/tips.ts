/** One short tip a day on the Workout screen. */
export const TIPS = [
  'Aim for about 0.8–1 g of protein per pound of goal weight each day, spread over 3–4 meals.',
  'After a heavy session, have 30–40 g of protein within a couple of hours: a shake, Greek yogurt, eggs or chicken.',
  'Sleep 7–9 hours. Short sleep makes you hungrier and slows fat loss.',
  'Drink a glass of water before each meal. Thirst often feels like hunger.',
  'Fill half your plate with vegetables first; they fill you up for few calories.',
  'Weigh yourself every morning after the bathroom, before eating. The 7-day average is what matters.',
  'A 10–15 minute walk after meals helps your steps and blood sugar.',
  'Plan a protein source for every meal before you think about the rest.',
  'Weight jumps the day after a salty or carb-heavy meal are water, not fat.',
  'Keep alcohol to a minimum on a cut: it adds calories and hurts sleep and recovery.',
  'Creatine (3–5 g a day) is safe, cheap and helps strength. Any time of day works.',
  'If your lifts drop for two weeks in a row, eat a little more on training days.',
  'Liquid calories (juice, soda, fancy coffee) add up fast. Swap them for water or diet drinks.',
  'Hunger is normal on a cut. High-protein, high-fibre meals keep it manageable.',
  'Rest days are when muscle is rebuilt. An easy walk is enough.',
];

export function tipFor(date: string): string {
  const day = Math.floor(Date.parse(date) / 86_400_000);
  return TIPS[((day % TIPS.length) + TIPS.length) % TIPS.length];
}
