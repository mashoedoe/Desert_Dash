# Development record

8 December 2026 anatomical storage correction: removed the empirical glycogen
pool multiplier control and calculation. Starting stores now equal leg/hip
muscle mass x glycogen concentration x starting fill. The default changes from
615.6 g to 307.8 g with the same muscle mass. All linked pacing scenarios use
the corrected store. Loading changes concentration. Old private results must
be rerun with the anatomical-store fuel model; legacy/unreplayed results are
rejected. Preserved the production map-tile referrer-policy fix in public source.
Published as Sites version 29 from source
`c97dbb7f676291612296a243f930f577388aae18`. Deployment succeeded; all 28 public
checks pass. The private Garmin owner files remain unchanged.

8 December 2026 muscle-region clarification: the teammate input now explicitly
means leg + hip skeletal muscle, including glutes once. Density, mass-basis
labels and results use the same definition. The result separates the glycogen
estimate before the empirical multiplier from the modeled pool. Numerical
defaults and pacing equations are retained; no extra glute mass is added.
DashTraining's private lower-body mass proxy already spans hips and legs.
Published as Sites version 27 from source commit
`1a0e513cf6eecd55cdb889db451048e25fffc053`; production deployment succeeded.
All 26 public checks passed, including shared pacing on the real GPX. The
private Garmin overlay was retained with all four owner files unchanged.

The tracker moved from its ChatGPT Sites source checkout to this repository as a public source snapshot with a preview-only tracking endpoint. The Hosted Sites source retains the original Git commits. The following is the chronology through the last pre-integration live revision.

1. `bf62bcd34216c79cb0f6144ddb687fedfe8e54aa` Create the separate public spectator guide.
2. `f80b57fac39c8cde7f035d54760c35d48c774ff8` Give all relay stages equal prominence.
3. `f2e1da57e16df59d6abd6fab5ae63f2162429a57` Rebuild in Stanford’s layout and port Garmin controls.
4. `2fff84ef49e73138c42410894bc7466ffbef6e26` Add stage-specific organiser map views.
5. `555c832a6609959811e665b6cce9b03f4d203d69` Publish the 2025 illustrated maps.
6. `989b468f98431ef0bd30dfc89cc2257b2b4bd22d` Split the 2024 GPX into five interactive stages.
7. `f3364010ab261cf7121476dd55e75f35288965c6` Add live and historical wind and effort scenarios.
8. `b60642c8ca4091b8de8450094acf37a5a20fc8f5` Add Karrasch Crr and SILCA tyre pressure.
9. `97ddfd30eb52566e44aa0cd71e39e275a176ef22` Model altitude, heat and carbohydrate demand.
10. `037f91ae836c4f4cd4c5c80e766d829b2ce4ebe5` Check GPX elevations against terrain and add figures.
11. `393d2d95a17a966bf0223593d9cde69c1a465294` Make GPX elevation the primary source.
12. `6f8dde5529704050d346c636e3c409ce9c3ff5bc` Keep GPX-only elevations and simplify gradient figures.
13. `eff6d1f53ece0a3becc392971842447a3a744ed2` Set rider and system mass defaults.
14. `9a11b97e6153405e5226dfbb5efc5da1a0a8d176` Set the baseline CP to 300 W.
15. `39d742f8eff1a1fe4ee2c0489cff087d9c5881a0` Add teammate glycogen budgets and a private-result viewer.
16. `7096f983a0ad679b8921d915cbe175b2558347a9` Model the teammate fat-oxidation ceiling.

The GitHub continuation adds a browser-generated stage scenario and a local DashTraining runner. The browser ships no private signature, and the runner produces a private summary for the browser viewer. Public defaults and the generic glycogen model remain separate from the private model.

7 December 2026 linked pacing: replaced separate fixed-CP cards and budget-only table with one shared Conservative/Balanced/Brisk calculation. Added linked CP/depletion controls, scenario-specific relay timing, actual-use reporting at limits, second-resolution times and matching low-glycogen styling. The warning reuses DashTraining's existing 300 mmol/kg dry-mass response onset as a public screening warning, not a new exhaustion law. Recorded the private parity check; retained private runner/signature, Garmin overlay and training plan.

7 December 2026 body composition: added optional body-fat percentage to the teammate calculator. Supplied values exclude fat mass before the editable leg fraction is applied; blank values preserve the previous estimate. Labels, explanatory text and results identify the mass basis and distinguish fat-free mass from measured muscle. No sex-based metabolic multiplier, heat/aerodynamic change, private signature or training-plan change is included.

7 December 2026: connected the surface dropdown to the public per-tyre pavement, BRR drum and three gravel columns. Adopted the owner's site crosswalk, with drum as worn pavement and intermediate Crr estimates positioned on SILCA's surface scale. Results use the selected surface name, distinguish interpolation and report missing data. Added six numerical and UI-state regression checks. The pressure formula, default Category 3 surface and private Garmin integration are retained.

7 December 2026: added the requested indoor/outdoor track extrapolation for all 54 tyres. Track-to-pavement ratios use SILCA's generic reference coefficients; six missing pavement baselines use declared paired-table median ratios. Results explicitly distinguish extrapolation and inferred pavement. Eight regression checks pass, including positive track estimates, unchanged measured anchors, both track selections and custom overrides.

7 December 2026 sanity audit: verified all 270 measurement slots against the current public Karrasch table and all 540 tyre/surface combinations. Restricted pressure widths to SILCA's 20-65 mm range after finding negative polynomial outputs at unsupported fat-bike widths. Added finite/positive output guards and a 55,200-input pressure sweep for both wheels; all 11 regression checks pass. Retained one source-data pavement/drum reversal and 66 explicitly unavailable surface combinations. Historical verification confirms all 54 original dropdown coefficients were fixed Karrasch Category 2 values.

7 December 2026 full-table curve review: replaced fixed-pair gap handling with nearest measured interpolation/end-pair extrapolation for every tyre with two or more observations. Imported all 60 public records, including six previously excluded from the Category 2-only dropdown. All 59 eligible tyres now cover ten surfaces; only seven cases for the single-measurement RS PRO 32x50 remain unavailable. Removed peer-median pavement inference. Added a reproducible 60-panel gallery, 61-page vector PDF atlas and 600-row CSV using the production calculator.

7 December 2026 metadata presentation: added the full Crr matrix with per-cell hover/focus/tap metadata, exactly "interpolated" or "extrapolated" for calculated values. Tested source values have no calculation tooltip. Removed calculation-type suffixes from the calculator result sentence and moved that distinction into per-value title metadata. Numerical values and PDF curve pages are unchanged.
