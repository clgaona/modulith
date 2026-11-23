export type CollectionId = 'esencial' | 'contemporanea' | 'signature' | 'custom';
export type Intent = 'design_build' | 'have_design' | 'find_land' | 'explore';
export type Land = 'owned' | 'buying' | 'searching' | 'none';
export type Design = 'none' | 'references' | 'preliminary' | 'advanced';
export type Timing = 'soon' | '3_6' | '6_12' | 'later';
export type Configuration = 'with_study' | 'all_bedrooms';
export type Topography = 'flat' | 'rolling' | 'mountainous' | 'steep' | 'unknown';
export type Style = 'contemporary' | 'minimal' | 'warm' | 'industrial' | 'unsure';
export type Material = 'concrete' | 'wood' | 'stone' | 'metal_glass';
export type MaterialSelection = [Material] | [Material, Material] | ['unsure'];
export type AssetKind = 'concept_render' | 'concept_plan' | 'preliminary_investment' | 'initial_route';
export type SharedSpace = 'living_dining' | 'large_living_dining' | 'double_height_social' | 'kitchen' | 'large_kitchen' | 'laundry' | 'entertainment';
export type ExteriorPreference = 'unknown' | 'none' | 'terrace' | 'deck' | 'both';

export interface CustomAnswers {
  levels: number | null;
  bedrooms: number | null;
  study: boolean | null;
  privateBathrooms: number | null;
  socialBathrooms: number | null;
  parking: number | null;
  areaM2: number | null;
  socialHeight: 'normal' | 'double' | null;
  kitchen: 'independent' | 'open_island' | null;
  entertainment: boolean | null;
  exterior: ExteriorPreference;
  otherSpaces: string;
}

/** Transient browser state only; never persisted or sent in this delivery. */
export interface QuizAnswers {
  collection: CollectionId | '';
  intent: Intent | '';
  land: Land | '';
  municipality: string;
  department: string;
  locationUnknown: boolean;
  design: Design | '';
  topography: Topography | '';
  timing: Timing | '';
  configuration: Configuration | '';
  levels: number | null;
  custom: CustomAnswers;
  style: Style | '';
  materials: (Material | 'unsure')[];
}

export interface PublicInvestmentReference {
  currency: 'COP';
  min: number;
  max: number;
  status: 'pending_commercial_validation';
  scope: 'finished_house_medium_finishes_habitable_covered_only';
}

export interface HouseProgram {
  configuration: Configuration | null;
  levels: number | null;
  bedrooms: number | null;
  study: boolean | null;
  bathrooms: { private: number | null; social: number | null };
  shared_spaces: SharedSpace[];
  double_height_social: boolean | null;
  social_height: 'normal' | 'double' | null;
  kitchen_layout: 'independent' | 'open_island' | null;
  entertainment: boolean | null;
  other_requested_spaces: string;
  parking: { requested_count: number | null; area_m2: null; included_in_investment_reference: null };
  exterior_spaces: Array<{
    kind: 'terrace' | 'deck';
    source: 'user_declared' | 'collection_program';
    covered: null;
    area_m2: null;
    included_in_investment_reference: null;
  }>;
  exterior_preference: ExteriorPreference | 'collection_program';
}

/** Canonical input for all four future deliverables. No PII or cost unit rates. */
export type HouseBrief = {
  schema_version: 'modulith-house-brief-v2';
  land: Land;
  location: { municipality: string; department: string; source: 'user_declared' | 'contact_confirmed' } | null;
  timing: Timing | null;
  topography: { shape: Topography; source: 'user_declared'; verified: false };
  program: HouseProgram;
  area: {
    convention: 'habitable-covered-v1';
    habitable_covered_m2: number | null;
    reference_range_m2: [number, number] | null;
    source: 'collection_reference' | 'pending_estimation';
    excluded_components: ['open_terraces', 'outdoor_decks', 'parking', 'double_height_void_second_surface'];
  };
  preferences: { style: Style; materials: MaterialSelection; finish_specification: null };
  investment: {
    status: 'not_estimated';
    public_collection_reference: PublicInvestmentReference | null;
    special_components_scope: 'not_defined';
  };
  requested_assets: ['concept_render', 'concept_plan', 'preliminary_investment', 'initial_route'];
} & (
  | { collection: Exclude<CollectionId, 'custom'>; collection_name: 'Modulith Esencial' | 'Modulith Superior' | 'Modulith Insignia'; project_type: 'adaptable_predesigned'; intent: null; design: null }
  | { collection: 'custom'; collection_name: 'A tu medida'; project_type: 'custom_design'; intent: Intent; design: Design }
);

export interface ContactInput {
  name: string;
  email: string;
  whatsapp: string;
  municipality: string;
  department: string;
  timing?: Timing | '';
  authorization: boolean;
  website?: string;
}

export interface ProposalRequest {
  schema_version: 'modulith-proposal-request-v2';
  attempt_id: string;
  brief: HouseBrief & { location: NonNullable<HouseBrief['location']> };
  contact: { name: string; email: string; whatsapp: string };
  consent: { authorized: true; version: string | null };
}

export interface QuizResult {
  project: HouseBrief;
  stage: string;
  steps: string[];
  profile: Array<[string, string]>;
  context: string;
  proposal: { title: string };
  deliverables: Array<{ kind: AssetKind; status: 'not_generated'; project_schema_version: HouseBrief['schema_version']; collection: CollectionId }>;
}

// Future SERVER interfaces only; no providers, transport or generation are enabled.
export interface ProposalReceipt { reference: string; status: 'received' }
export type ProposalJob =
  | { status: 'awaiting_lead' | 'received' | 'queued' | 'generating' | 'failed'; assets?: never }
  | { status: 'ready'; assets: ReadonlyArray<{ kind: AssetKind; privateAssetId: string }> };
export interface ProposalBackend {
  submit(request: ProposalRequest): Promise<ProposalReceipt>;
  status(reference: string, accessToken: string): Promise<ProposalJob>;
}
export interface ConceptGenerator {
  render(brief: HouseBrief): Promise<{ bytes: Uint8Array; mimeType: string }>;
  plan(brief: HouseBrief, renderAssetId: string): Promise<{ bytes: Uint8Array; mimeType: string }>;
}
export interface PreliminaryInvestmentEstimator { estimate(brief: HouseBrief): Promise<unknown> }
export interface PrivateAssetStore {
  save(reference: string, kind: AssetKind, bytes: Uint8Array, mimeType: string): Promise<string>;
  authorizedDownload(assetId: string, accessToken: string): Promise<{ url: string; expiresAt: string }>;
}
export interface ProposalDelivery { send(reference: string, recipient: ProposalRequest['contact']): Promise<void> }
