# Nedbank Desert Dash spectator tracker

[Live spectator site](https://desert-dash-2026-spectators.purposefulhawthorn32.chatgpt.site/)

This app extends the repository's stage explorer with stage-specific maps and GPX analysis, live and historical weather, effort and drafting estimates, tyre pressure and rolling resistance, a glycogen-budget calculator, and Garmin LiveTrack controls. The original GitHub Pages explorer is still supported.

## Build on Windows

From the Desert_Dash repository root, run:

```powershell
Set-Location apps/desert-dash-tracker
node scripts/build-worker.mjs
node --check dist/server/index.js
```

The build needs Node.js and no npm dependencies. It embeds the public assets in a Worker module at `dist/server/index.js`. Use a Worker runtime for the session API. The deployed public URL is hosted on ChatGPT Sites. A GitHub commit alone does not redeploy it.

Run the tyre surface checks from the app directory with `node --test tests/tyres.test.mjs`.

Pressure estimates use SILCA's supported measured-width range of 20-65 mm. The width polynomial is not extrapolated to fat-bike widths. Unsupported inputs or nonpositive/nonfinite results leave pressure unavailable. See the [7 December sanity audit](SANITY_CHECK.md) for coverage, numerical ranges and retained limitations.

## Tyre surface mapping

The surface dropdown controls both pressure and the tyre-specific Crr used by the planner. Category 3 gravel remains the default. `public/tyre-data.js` contains only public measurements for all 60 public tyre choices, taken from the [Karrasch public table](https://www.johnkarrasch.com/articles/91r4i2zatv4c86444ubl0hw4wx02l0) on 7 December 2026. Its drum column is sourced from BRR.

The owner agreed this site-specific crosswalk on 7 December; it is a modelling convention, not a claim that the source tests physically reproduce every named surface:

| Website/SILCA surface | Crr source |
| --- | --- |
| Indoor wood track | Extrapolate from pavement using SILCA's track/new-pavement Crr ratio: 2/3 |
| Outdoor concrete track | Extrapolate from pavement using SILCA's track/new-pavement Crr ratio: 14/15 |
| New pavement | Karrasch pavement |
| Worn pavement / cracks | BRR drum column in the Karrasch table |
| Category 1 gravel | Interpolate between nearest available measured surfaces |
| Poor pavement / chipseal | Interpolate between nearest available measured surfaces |
| Category 2 gravel | Karrasch Category 1 |
| Cobblestone | Interpolate between Category 2 and Category 3 gravel |
| Category 3 gravel | Karrasch Category 2 |
| Category 4 gravel | Karrasch Category 3 |

Interpolation is linear in SILCA's existing surface parameter: worn pavement 246.5, Category 1 gravel 235.5, poor pavement 225, Category 2 gravel 212.5, cobblestone 199 and Category 3 gravel 187. For anchors `(s1,c1)` and `(s2,c2)`, use `c1 + (s1-s)/(s1-s2) * (c2-c1)`. Interpolated results are labelled as estimates. No measured coefficient is scaled by the pressure estimate, and the SILCA pressure calculation is unchanged.

Track estimates use the [SILCA power calculator's](https://silca.cc/pages/power-calc) unmodified reference Crr values: indoor wood 0.0025, outdoor concrete 0.0035 and new pavement 0.00375. Multiplying each tyre's pavement Crr by these ratios keeps the extrapolation positive and preserves tyre differences. A straight-line continuation of the pavement/drum slope produces nonpositive indoor Crr for 26 of the current tyres, so it is not used. The ratio extension is a site modelling assumption, not a SILCA per-tyre track measurement.

Missing road/gravel values now use that tyre's own nearest available measured anchors. Inside the measured range, use the nearest bracketing pair. Outside it, extend the nearest end pair linearly. Exact source measurements remain unchanged. All 59 tyres with two or more source measurements now have all ten surfaces. This also supplies seven missing pavement baselines used by the track ratio extension; no peer-tyre median ratio is used.

The Schwalbe G ONE RS PRO 32x50 has only one source measurement (pavement): its two track estimates are available, while the seven other surfaces require a custom Crr. Nonpositive/nonfinite extrapolations would be rejected rather than clamped; none occur for the current table. The existing planner example Crr of 0.0090 remains explicitly disclosed whenever setup Crr is unavailable. Custom Crr inputs are user-supplied values for the selected surface and are not automatically scaled.

## Full curve atlas

Open `public/tyre-curves.html` for the searchable gallery or `public/tyre-curves.pdf` for the 61-page atlas, including one page per tyre. `public/tyre-curves.csv` contains all 600 tyre/surface rows and their measured/interpolated/extrapolated status. These are Crr and recommended-pressure curves against surface, not a measured Crr-versus-inflation-pressure relationship. Pressure curves use nominal width converted to mm and the stated common 110 kg / 700C / high-performance-casing reference setup. Same-width tyres share a pressure curve.

The gallery includes a 60-row Crr table at `#crr-values`. Every calculated numeric cell has metadata that appears on hover, focus or tap: exactly `interpolated` or `extrapolated`. Source-tested values have no calculation tooltip. The calculator's automatic Crr fields and setup result use the same distinction through their title metadata; calculation type is no longer appended to the result sentence. CSV retains its `value_type` column because CSV has no hover metadata.

Rebuild the atlas from the production JavaScript calculator with:

```powershell
python scripts/build-tyre-curves.py
```

The graph build needs Python with Matplotlib and NumPy plus Node.js. The ordinary Worker build still needs only Node. The exporter uses the production Crr and pressure functions, avoiding a separate Python implementation. Generated HTML uses embedded SVG, the PDF contains vector graphs, and PNG review files/audit metadata stay in the repository's ignored `tmp/tyre-curve-review/` folder.

## Linked pacing scenarios

Conservative, Balanced and Brisk each have one shared result used by the cards, physiology table, selected wind map, kilometre CSV and stage export. Edit either adjusted-CP percentage or muscle-stores-used percentage. CP edits recalculate demand; stores edits find the fastest tested/refined pace within that target. The last edited control drives that scenario across subsequent weather/equipment/composition changes. The paired field displays actual model use, including when a target is outside the attainable range. Caps/coasting that produce identical physical scenarios are reported as a common CP setting and actual depletion, with an explanation. Durations include seconds to avoid hiding different scenarios through whole-minute rounding.

The public model still uses its generic substrate curve, fixed muscle share and fat ceiling. This synchronization is not a new individual metabolic calibration. The inverse search samples 5-100% of adjusted CP, refining all sampled target crossings because arrival-time weather can be nonmonotone. Unsupported hourly weather candidates are excluded explicitly. Every scenario follows its own relay timing; selected-stage calculations include the earlier stages to establish arrival time. Full-relay stores-used percentage means the most depleted stage rider; grams sum separate fresh-rider stage pools.

Red, bold, italic `LOW GLYCOGEN` marks estimated remaining muscle concentration below 300 mmol/kg dry mass. This is an evidence-informed screening warning for impaired muscle function, **not** a claim of an exact universal exhaustion percentage. It uses the existing DashTraining bulk-response onset (`glycogen_availability.Parameters.bulk_onset_mmol_kg_dm`), wet/dry ratio 4.28 and glucosyl residue mass 0.162 g/mmol. Concentration depends on the editable density and starting fill; it is not a fixed depletion percentage. The public model cannot infer local fibre/pool depletion. Source: [glycogen availability review](https://pmc.ncbi.nlm.nih.gov/articles/PMC4687103/). No private signature is embedded.

Run `node --test tests/pace-model.test.mjs tests/pace-integration.test.mjs tests/fuel-budget.test.mjs tests/tyres.test.mjs`. The integration check executes the production scripts against the actual 2024 GPX and synthetic hourly weather, checking both displays after edits and across all stage selections; it is not a visual browser test.

## Use the latest private DashTraining signature

The teammate muscle input means **both legs and hips, including glutes**. The
18% example is a generic muscle-mass assumption; no separate glute allowance is
added. Starting glycogen is muscle mass x glycogen concentration x starting
fill. The former empirical x2 capacity multiplier and its input are removed.
At the retained 95 kg / 18% / 18 g/kg / 100% defaults, this is 307.8 g per rider,
previously 615.6 g. Loading changes concentration, not muscle mass. The linked
pace solver recalculates all scenarios from this corrected store.

The private-result viewer requires `2026-12-08-anatomical-stores-v1` results and
rejects explicitly legacy or unreplayed states. Rerun old result files with the
updated private runner rather than treating doubled historical pools as current.

The optional teammate calculator accepts body-fat percentage. Blank retains the original rider-mass basis. When supplied, it calculates fat-free mass as `rider mass * (1 - body fat / 100)` and applies the editable leg + hip muscle percentage to that basis; the field label and result identify the basis. Fat-free mass is not measured muscle. Review the muscle percentage when changing basis. This only adjusts the generic starting-store estimate; it does not infer individual fat oxidation, change heat or aerodynamic parameters, or modify the private signature. Run its checks with `node --test tests/fuel-budget.test.mjs`.

Keep both checkouts locally. Update DashTraining from its approved upstream without discarding local work. The local runner reads the current `model/signature_current.json` from that checkout every time.

1. In the tracker, select a stage, weather source and effort. Open **View a private DashTraining result** and download the selected stage scenario.
2. At the DashTraining repository root, with that repo's Python environment active, run the following. Choose intake and starting stores appropriate to the scenario. If `--muscle` is omitted, the runner uses the model's normal-store prior.

```powershell
python model/run_dash_tracker_fuel.py "$env:USERPROFILE\Downloads\dash-stage-1-scenario.json" --intake 75 --output "$env:USERPROFILE\Downloads\dash-stage-1-private-result.json"
```

3. Pick the stage in the same panel and open the result JSON locally. Results leave no copy on the server. Power and weather form a prediction scenario. Unmet carbohydrate demand flags a scenario the full fuel model says cannot be supported.
4. Make signature inference, calibration, fuel or physiology changes in [DashTraining](https://github.com/mashoedoe/DashTraining). Keep UI, route data, export formatting and public calculators in [Desert_Dash](https://github.com/mashoedoe/Desert_Dash). `desert-dash-fuel-v1` is the schema shared between the two.

The public app uses its generic calculator and has no connection to the private repo. The stage scenarios are downloaded by the browser. They are also useful with private inputs, so keep them local if personalised.

Standing owner instruction, 7 December 2026: carry any agreed physiology/fuel improvements missing from DashTraining into that private repository. First inspect its existing implementation and linked decisions; reuse mechanisms already present and preserve richer private body-composition/signature inputs. Follow DashTraining's `COACH.md` and `docs/Desert_Dash_Model_Continuity.md`, which records the current comparison. Keep the training plan unchanged.

## Course and Garmin setup

The 2024 GPX supplies the interactive line and elevation, and the 2025 maps are historical references. The 2026 course was still awaiting verification. The GitHub checkout uses an inactive, read-only Garmin status endpoint for previews. The owner updater and production authentication are maintained in [private DashTraining](https://github.com/mashoedoe/DashTraining/tree/main/integrations/desert-dash-garmin) and deployed through the existing ChatGPT Sites checkout. The private folder contains the overlay command and owner setup instructions.

See [Development record](DEVELOPMENT.md) for the source revision and feature history.
