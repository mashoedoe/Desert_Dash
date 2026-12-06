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

## Use the latest private DashTraining signature

Keep both checkouts locally. Update DashTraining from its approved upstream without discarding local work. The local runner reads the current `model/signature_current.json` from that checkout every time.

1. In the tracker, select a stage, weather source and effort. Open **View a private DashTraining result** and download the selected stage scenario.
2. At the DashTraining repository root, with that repo's Python environment active, run the following. Choose intake and starting stores appropriate to the scenario. If `--muscle` is omitted, the runner uses the model's normal-store prior.

```powershell
python model/run_dash_tracker_fuel.py "$env:USERPROFILE\Downloads\dash-stage-1-scenario.json" --intake 75 --output "$env:USERPROFILE\Downloads\dash-stage-1-private-result.json"
```

3. Pick the stage in the same panel and open the result JSON locally. Results leave no copy on the server. Power and weather form a prediction scenario. Unmet carbohydrate demand flags a scenario the full fuel model says cannot be supported.
4. Make signature inference, calibration, fuel or physiology changes in [DashTraining](https://github.com/mashoedoe/DashTraining). Keep UI, route data, export formatting and public calculators in [Desert_Dash](https://github.com/mashoedoe/Desert_Dash). `desert-dash-fuel-v1` is the schema shared between the two.

The public app uses its generic calculator and has no connection to the private repo. The stage scenarios are downloaded by the browser. They are also useful with private inputs, so keep them local if personalised.

## Course and Garmin setup

The 2024 GPX supplies the interactive line and elevation, and the 2025 maps are historical references. The 2026 course was still awaiting verification. The GitHub checkout uses an inactive, read-only Garmin status endpoint for previews. The owner updater and production authentication are maintained in [private DashTraining](https://github.com/mashoedoe/DashTraining/tree/main/integrations/desert-dash-garmin) and deployed through the existing ChatGPT Sites checkout. The private folder contains the overlay command and owner setup instructions.

See [Development record](DEVELOPMENT.md) for the source revision and feature history.
