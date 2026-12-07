# Tyre calculator sanity check - 7 December 2026

## Current full-table curve audit

The complete public table has 60 tyres, not just the original 54 dropdown choices. All 59 tyres with at least two measurements now have all ten surface values, using their own nearest measured anchors to interpolate or extrapolate. Of 600 total cases, 593 are available. The seven unavailable values belong only to Schwalbe G ONE RS PRO 32x50, which has a single pavement measurement. Its pavement and two track values are available. Exact source values stay unchanged; estimated values are explicitly labelled.

Crr spans 0.00181-0.01840 with no nonpositive/nonfinite output. Track ratios remain 2/3 and 14/15 of measured or tyre-specific extrapolated pavement. The previous peer-median pavement fallback has been removed. The full table reveals two small measured pavement/drum reversals: Pirelli Scorpion XC RH 2.4 (0.0052 to 0.0050) and Rene Herse Snoqualmie Pass 44 (0.0043 to 0.0041). Both are source data, not interpolation errors.

[Browse all 60 Crr/pressure curve panels](public/tyre-curves.html), [download the 61-page PDF](public/tyre-curves.pdf), or [inspect all 600 curve rows](public/tyre-curves.csv). Curves use common axes and show measured points, interpolation and extrapolation separately. The PDF includes a summary and one page for every tyre, including the single-measurement case.

Pressure curves use nominal tyre width converted to mm, 110 kg system mass, 700C reference wheels, 17.5 mph, high-performance casing and a 46.5/53.5 load split. Same-width tyres have identical pressure curves; the model does not use tyre-specific pressure-response measurements. This atlas does not establish a measured Crr-versus-inflation-pressure curve or independently validate the extrapolations.

## Earlier audit before general gap filling

The following records the prior 54-tyre revision; its coverage counts are superseded by the full-table audit above.


The audit covers all 54 tyre choices and all 10 surface options. All 270 source measurement slots, including missing values, match the [public Karrasch table](https://www.johnkarrasch.com/articles/91r4i2zatv4c86444ubl0hw4wx02l0) read on this date. These checks establish source fidelity and numerical consistency; they do not independently validate the site's surface crosswalk or extrapolated track performance.

| Surface | Available / 54 | Crr range |
| --- | --- | --- |
| Indoor wood track | 54 | 0.00240-0.00447 |
| Outdoor concrete track | 54 | 0.00336-0.00625 |
| New pavement | 48 | 0.00360-0.00670 |
| Worn pavement / cracks | 40 | 0.00360-0.00940 |
| Category 1 gravel | 40 | 0.00476-0.00979 |
| Poor pavement / chipseal | 40 | 0.00588-0.01039 |
| Category 2 gravel | 54 | 0.00720-0.01120 |
| Cobblestone | 54 | 0.00836-0.01252 |
| Category 3 gravel | 54 | 0.00940-0.01440 |
| Category 4 gravel | 36 | 0.01340-0.01840 |

Of 540 tyre/surface slots, 474 have finite positive values and 66 are unavailable. Missing road/gravel measurements are not silently filled. The existing example planner Crr of 0.0090 is disclosed while setup Crr is unavailable. Track estimates exist for all tyres, including six whose pavement baseline is inferred; those results explicitly identify both estimation steps.

Every interpolated value lies between its stated source anchors. Both track estimates are positive, indoor below outdoor, and outdoor below the measured or inferred pavement baseline. Across adjacent available surfaces there is one reversal: Pirelli Scorpion XC RH 29x2.4 Race has pavement Crr 0.0052 and BRR drum Crr 0.0050. Both agree with the source table. They are retained as separate test-method results; the adopted drum-to-worn-pavement crosswalk is approximate and does not turn them into a strictly ordered roughness measurement.

## Pressure checks and correction

The old HTML allowed measured widths up to 90 mm although SILCA's live calculator offers 20-65 mm. The copied width polynomial returns negative pressure around 80-90 mm. The site now enforces 20-65 mm in HTML and calculation and rejects nonfinite or nonpositive pressure outputs. No valid-range pressure formula or surface parameter was changed.

The regression sweep checks 55,200 input combinations, each for front and rear: widths 20-65 mm at 1 mm intervals, system masses 35/50/95/110/180 kg, all 10 surfaces, four wheel diameters, speed endpoints 14/24 mph and three casing settings including the width-dependent option. All outputs are finite and positive. Component pressure limits and actual optimum pressure remain separate from numerical validity.

For 110 kg system mass, 44 mm tyres, 700C wheels, moderate group speed, high-performance casing and mountain weight distribution, the default Category 3 estimate remains front 30.0 psi / rear 32.0 psi. New pavement is 40.0/42.5 psi, indoor track 53.0/56.0 psi and outdoor track 44.5/47.5 psi, rounded to the existing 0.5 psi display.

## Original behaviour

At original public revision `6c83a68`, all 54 dropdown options embedded the corresponding Karrasch Category 2 Crr as the option's numeric value. The calculator load-weighted the front and rear values and passed the result into the pacing/fuel planner. It did not populate the disabled measured-Crr fields. Surface changes affected SILCA pressure only, leaving setup Crr and its label fixed at Karrasch Category 2. With incomplete tyre selection, the planner used its disclosed example Crr of 0.0090.

The first UI revision `ad8b7d1` made the existing coefficient visible. Revision `745646f` connected Crr to the selected surface. Consequently, the old default surface (SILCA Category 3 gravel) used the same Karrasch Category 2 coefficients as the current agreed crosswalk; other selected surfaces previously retained those fixed values.

Sources: [SILCA pressure calculator](https://silca.cc/en-eu/pages/pro-tire-pressure-calculator), [SILCA breakpoint explanation](https://silca.cc/blogs/silca/tire-pressure-calculator-explained), [BRR test method](https://www.bicyclerollingresistance.com/the-test).
