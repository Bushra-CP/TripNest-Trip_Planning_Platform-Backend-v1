import {
  reciprocalRankFusion,
  type RankedResult,
} from "@/shared/utils/reciprocal-rank-fusion.util";

const sparseResults: RankedResult[] = [
  { id: "A", rank: 1 },
  { id: "B", rank: 2 },
  { id: "C", rank: 3 },
];

const denseResults: RankedResult[] = [
  { id: "B", rank: 1 },
  { id: "C", rank: 2 },
  { id: "D", rank: 3 },
];

const fusedResults = reciprocalRankFusion([sparseResults, denseResults]);

console.log("RRF Results:");
console.table(fusedResults);
