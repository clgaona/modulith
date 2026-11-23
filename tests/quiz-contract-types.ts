import type { HouseBrief, QuizAnswers } from '../src/approved/quiz-contract';

// Local non-personal fixture: compile-check the canonical project shape.
export const customExample = {
  schema_version: 'modulith-house-brief-v2', collection: 'custom', collection_name: 'A tu medida', project_type: 'custom_design', intent: 'explore', land: 'searching',
  location: null, design: 'references', timing: null,
  topography: { shape: 'unknown', source: 'user_declared', verified: false },
  program: {
    configuration: null, levels: 2, bedrooms: 3, study: true,
    bathrooms: { private: 5, social: 1 }, shared_spaces: [], double_height_social: true,
    social_height: 'double', kitchen_layout: 'open_island', entertainment: true,
    other_requested_spaces: '', parking: { requested_count: 2, area_m2: null, included_in_investment_reference: null },
    exterior_spaces: [], exterior_preference: 'unknown',
  },
  area: { convention: 'habitable-covered-v1', habitable_covered_m2: null, reference_range_m2: null, source: 'pending_estimation', excluded_components: ['open_terraces', 'outdoor_decks', 'parking', 'double_height_void_second_surface'] },
  preferences: { style: 'minimal', materials: ['wood', 'stone'], finish_specification: null },
  investment: { status: 'not_estimated', public_collection_reference: null, special_components_scope: 'not_defined' },
  requested_assets: ['concept_render', 'concept_plan', 'preliminary_investment', 'initial_route'],
} satisfies HouseBrief;

export const collectionExample = {
  collection: 'esencial', intent: '', land: 'owned', municipality: '', department: '', locationUnknown: true,
  design: '', topography: 'flat', timing: '', configuration: 'with_study', levels: 1,
  custom: { levels: null, bedrooms: null, study: null, privateBathrooms: null, socialBathrooms: null, parking: null, areaM2: null, socialHeight: null, kitchen: null, entertainment: null, exterior: 'unknown', otherSpaces: '' },
  style: 'contemporary', materials: ['wood'],
} satisfies QuizAnswers;
