export interface RankedResult {
  id: string;
  rank: number;
}

export interface RRFResult {
  id: string;
  score: number;
}

export const reciprocalRankFusion = (resultLists: RankedResult[][], k = 60): RRFResult[] => {
  const scores = new Map<string, number>();

  for (const resultList of resultLists) {
    for (const result of resultList) {
      const reciprocalRankScore = 1 / (k + result.rank);

      const currentScore = scores.get(result.id) ?? 0;

      scores.set(result.id, currentScore + reciprocalRankScore);
    }
  }

  return Array.from(scores.entries())
    .map(([id, score]) => ({
      id,
      score,
    }))
    .sort((a, b) => b.score - a.score);
};
