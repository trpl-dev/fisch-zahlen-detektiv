// Which digits come up in a game. Pure functions, no DOM.

/** Share of the recent attempts at a digit that were not written properly (0..1). */
export function failRate(outcomes = []) {
  if (!outcomes.length) return 0;
  return outcomes.filter(outcome => outcome !== 'proper').length / outcomes.length;
}

/**
 * The digits for one game. Every digit comes up, and digits that went badly
 * recently come up more often (up to three times as often as a safe one).
 * `recent` maps digit -> list of outcomes, newest last.
 */
export function makeSequence(digits, recent = {}, rounds = 10, random = Math.random) {
  const weights = digits.map(d => 1 + 2 * failRate(recent[d]));
  const total = weights.reduce((a, b) => a + b, 0);
  const least = Math.max(1, Math.min(3, Math.floor(rounds / digits.length)));
  const counts = weights.map(w => Math.max(least, Math.round(w / total * rounds)));

  const sum = () => counts.reduce((a, b) => a + b, 0);
  while (sum() > rounds) counts[counts.indexOf(Math.max(...counts))]--;
  while (sum() < rounds) {
    // give the spare round to the digit that is furthest below its share
    const need = counts.map((c, i) => weights[i] / total * rounds - c);
    counts[need.indexOf(Math.max(...need))]++;
  }

  const sequence = digits.flatMap((d, i) => Array(counts[i]).fill(d));
  // the same digit at most three times in a row, if that can be done
  const hasLongRun = () => sequence.some((d, i) => i > 2 && sequence.slice(i - 3, i).every(e => e === d));
  let tries = 0;
  do {
    for (let i = sequence.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
    }
  } while (++tries < 50 && hasLongRun());
  return sequence;
}
