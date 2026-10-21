import type { CollectionId, HouseBrief, PublicInvestmentReference } from '../approved/quiz-contract';

// Internal planning assumption only. Never import this module from public code,
// client components, layouts or pages; no estimation engine exists yet.
export const internalCostReference = Object.freeze({
  currency: 'COP',
  unit: 'habitable_covered_m2',
  baseRate: 4_000_000,
  finishLevel: 'medium',
  status: 'pending_commercial_validation',
});

export interface FutureEstimationInputs {
  project: HouseBrief;
  collection: CollectionId;
  publicReference: PublicInvestmentReference | null;
  internalReference: typeof internalCostReference;
  adjustments: {
    program: null;
    complexity: null;
    terrain: null;
    exteriorComponents: null;
    parking: null;
  };
}

// No formulas or adjustment factors are defined or executed in this delivery.
