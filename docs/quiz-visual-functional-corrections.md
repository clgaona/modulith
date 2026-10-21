# Section 7: Visual and Functional Corrections

Date: 2026-10-21. Repository: Desktop/Modulith. Base: 52bfee3, main.

## Scope

Only section 7, its local assets, quiz controller, domain contract and tests change.
The fourth collection card and all other homepage sections remain byte-identical.
Preview maintenance files already present in the worktree are unrelated and are
excluded from this delivery's commit. No backend, provider, tracker or storage is
added. Privacy and deployment configuration are unchanged.

## Local Collection Images

Created with the available built-in image-generation tool, not a runtime API.
These are illustrative conceptual images, not approved architectural layouts,
constructed projects or executive plans. Architectural validation and founder
approval remain pending. They are never used as personalized quiz results.

| Collection | Local asset | Base configuration illustrated |
| --- | --- | --- |
| Esencial | public/assets/collection-esencial-dollhouse-v1.webp | One level, two bedrooms, two private bathrooms, one social bathroom, integrated living/dining, kitchen, laundry |
| Contemporanea | public/assets/collection-contemporanea-dollhouse-v1.webp | One-level option, four bedrooms, four private bathrooms, one social bathroom, large living/dining, kitchen, laundry |
| Signature | public/assets/collection-signature-dollhouse-v1.webp | One-level option, five bedrooms, five private bathrooms, one social bathroom, double-height social space, large kitchen, laundry, entertainment and open terrace |

Each asset has a 768px `-small.webp` variant; the full version is 1536 x 1024.
WebP quality 92; `srcset` chooses the size. `object-fit: contain` preserves the
entire model. Local paths are configurable in `public/quiz-config.js`; remote
URLs and path traversal are not accepted by the override. Load failures hide
the broken image and show a text fallback within the same frame.

Original generated PNG identifiers, retained in the Codex generated_images
directory (not required at runtime):

- Esencial: exec-b2506e4e-a998-4947-bf99-265cd47f5c08.png
- Contemporanea: exec-f74803dc-41f4-4bf5-96c3-bee223877957.png
- Signature original: exec-54a09ea0-4e81-4507-94a2-232e62c41d4b.png
- Signature selected kitchen edit: exec-a3163116-b7a1-4d1c-90da-46fb16c1c179.png

### Reproduction Prompts

Shared art direction for all three images:

> Premium architectural visualization of a 3D dollhouse / isometric furnished
> cutaway floor plan, clearly a conceptual illustration, not a built project
> or executive plan. Landscape 3:2 frame, elevated near-orthographic view about
> 65 degrees downward, whole model visible with generous margins. All roofs
> removed, cut walls low enough to inspect rooms. Neutral mineral-gray studio
> background, soft controlled daylight, pale oak, warm white plaster, light
> concrete, dark metal, restrained olive accents. Consistent realistic scale,
> precise furniture and materials, believable doors and circulation. No text,
> labels, dimensions, logos, people, software UI or facade-photo substitution.

Esencial program constraints:

> Exactly one ground-floor level. Exactly two furnished bedrooms, each with its
> own ensuite containing toilet, basin and shower. Exactly one additional social
> WC and basin: three bathrooms total. Integrated living/dining, kitchen and
> compact laundry. No study, third bedroom, garage, entertainment room, terrace,
> deck, pool or extra amenities. Preserve clear readable room relationships.

Contemporanea program constraints:

> One-level option. Exactly four bedrooms, two on each side, each with its own
> ensuite; one additional social WC: five bathrooms total. Large central
> living/dining area, kitchen and laundry. No study, fifth bedroom, garage,
> terrace, entertainment room, gym, pool or extra bathrooms. Match the Esencial
> image's camera, lighting, material palette and studio presentation.

Signature program constraints:

> One ground-floor level. Exactly five bedrooms, three toward the back and two
> along the sides; five private ensuites and one additional social WC, six
> bathrooms total. Central double-height living/dining with taller glazing and
> cut walls, without a second floor over the void. Large kitchen, laundry,
> separate TV entertainment lounge and an open outdoor terrace. No additional
> bedrooms, study, garage, pool or gym. Match the previous images' presentation.

Selected Signature edit prompt:

> Precise architectural object edit of the supplied Signature dollhouse. Keep
> the exact same composition, camera, colors, lighting, model footprint and high
> visual quality. Keep all FIVE bedrooms with their FIVE private ensuite
> bathrooms and the ONE social WC unchanged, preserve the laundry, double-height
> central living/dining with tall glazing, the terrace and the left TV
> entertainment lounge. ONLY improve the legibility of the large kitchen:
> retain the existing island with sink in the left wing beside the entertainment
> lounge, and add a clearly visible coherent kitchen cabinet run with a cooktop,
> built-in oven, worktop and tall refrigerator on the interior wall immediately
> behind / to the right of that island. The TV lounge should remain a distinct
> entertainment zone, not be deleted. Make this a believable spacious kitchen
> rather than an isolated island. Do not add or remove rooms or change the
> bedroom/bathroom counts. No new floor, no roof, no labels, no dimensions or text.

## Topography

Five authored local SVG profiles: flat, rolling, mountainous, steep and unknown.
Shared 240 x 120 viewBox, local titles and olive linework. No scripts, external
resources, numeric gradients, verified site data or excavation assumptions.
The existing single-choice keys and `user_declared` / `verified: false` remain.
Style and material references are unchanged.

## Custom Program and Canonical Brief

| Quantity | Minimum | Maximum |
| --- | --- | --- |
| Levels | 1 | 4 |
| Bedrooms | 1 | 10 |
| Private bathrooms | 0 | 12 |
| Social bathrooms | 0 | 6 |
| Parking spaces | 0 | 8 |

Limits are explicit frontend questionnaire bounds, not claims of architectural
feasibility. All quantities initially remain `null` / `Por definir`; no example
program is imposed. Controls clamp at the bounds, disable unavailable actions
and announce quantity updates. First increase selects one; zero-count fields
can subsequently decrease to zero.

The custom flow permits private bathrooms independently of bedroom count. This
does not change the collections' one-ensuite-per-bedroom rule. Four preferences
persist in transient answers and the canonical v2 brief:

- `socialHeight` -> `program.social_height` and `double_height_social`.
- `kitchen` -> `program.kitchen_layout`.
- `entertainment` -> `program.entertainment`.
- `study` -> `program.study`.

Exterior and other-space fields remain. No program is inherited from a
collection by the custom flow. Switching collection resets incompatible program
answers; back/forward navigation and reselecting the same collection preserve
answers. Signature retains its double height, entertainment and terrace.

The visible area input is removed. The internal area slot remains:
`habitable_covered_m2: null`, `source: pending_estimation` for custom projects.
Even legacy transient `areaM2` values cannot turn into a substantiated area or
investment. No room-count-based area or price is calculated. Future integration
must supply a grounded area estimate and revise the validation deliberately.

## Validation

- `npm run check`: no errors, warnings or hints.
- `npm run build`: static output, ten routes. Existing warning: empty guides
  content directory, unrelated to this delivery.
- `npm test`: 36 tests, including bounds, custom bathroom independence,
  canonical preferences, four collection rules, area status, local asset decode,
  SVG profiles, protected homepage content and inert transport.
- Browser review: 1440px desktop and 390px mobile; no horizontal overflow,
  local images loaded, distinct terrain profiles, 44px counter targets.
- Four quiz paths exercised, back-navigation checked, custom result matched
  inputs, no personalized images shown. Synthetic contact submission returned
  the disabled-state message, with no successful receipt simulated.
- Screenshots are local review artifacts under artifacts/quiz-refinements.

Pending: founder approval and professional architectural review of the three
conceptual visuals. No required visual asset is missing. Backend, verified
authorization storage and actual delivery remain intentionally unimplemented.
