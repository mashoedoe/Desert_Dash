"""Build the public curve gallery/PDF from the production JavaScript calculator."""
import csv
import html
import io
import json
import math
from pathlib import Path
import re
import subprocess

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
REVIEW = ROOT.parents[1] / "tmp" / "tyre-curve-review"
REVIEW.mkdir(parents=True, exist_ok=True)
data = json.loads(subprocess.check_output(
    ["node", str(ROOT / "scripts/export-tyre-curves.mjs")], text=True, encoding="utf-8"))
tyres = data["tyres"]
ticks = ["Wood\ntrack", "Concrete\ntrack", "New\npavement", "Worn /\ncracks",
         "Cat 1\ngravel", "Poor /\nchipseal", "Cat 2\ngravel", "Cobbles",
         "Cat 3\ngravel", "Cat 4\ngravel"]
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10,
                     "svg.fonttype": "none", "svg.hashsalt": "desert-dash-tyres"})
values = [p["crr"]["value"] for t in tyres for p in t["points"] if p["crr"]]
pressure_max = max(p["rear_psi"] for t in tyres for p in t["points"])
crr_top = math.ceil(max(values) * 1000 / 5) * .005
psi_top = math.ceil(pressure_max / 10) * 10
available = sum(bool(p["crr"]) for t in tyres for p in t["points"])
anomalies = []
for tyre in tyres:
    known = [(i, p) for i, p in enumerate(tyre["points"])
             if p["crr"] and not p["crr"]["estimated"]]
    tyre["source_reversals"] = []
    for (_, a), (_, b) in zip(known, known[1:]):
        if b["crr"]["value"] < a["crr"]["value"]:
            note = f'{a["label"]} {a["crr"]["value"]:.5f} to {b["label"]} {b["crr"]["value"]:.5f}'
            tyre["source_reversals"].append(note)
            anomalies.append({"tyre": tyre["name"], "note": note})
    for point in tyre["points"]:
        crr = point["crr"]
        if crr:
            assert math.isfinite(crr["value"]) and 0 < crr["value"] < .05
        assert point["front_psi"] > 0 and point["rear_psi"] > point["front_psi"]
    if tyre["measurement_count"] >= 2:
        assert all(point["crr"] for point in tyre["points"])

cards = []
table_rows = []
with PdfPages(PUBLIC / "tyre-curves.pdf", metadata={"Title": "Desert Dash tyre curve audit",
              "Author": "Desert Dash tracker", "Subject": "All public tyre/surface curves"}) as pdf:
    fig = plt.figure(figsize=(10.8, 7.4))
    fig.text(.07, .92, "Tyre curve sanity atlas", fontsize=24, weight="bold")
    fig.text(.07, .87, "7 December 2026 | full public Karrasch table | production calculator outputs", fontsize=11)
    fig.text(.07, .80, f"{len(tyres)} tyres | {available} / {len(tyres)*10} surface values available | "
             f"{sum(t['measurement_count'] >= 2 for t in tyres)} tyres with two or more measurements", fontsize=13)
    summary = (
        "Every tyre with at least two source measurements now has all ten surfaces.\n"
        "Use nearest bracketing measurements for interpolation; nearest end pair for extrapolation.\n"
        "Track estimates retain the agreed ratios from pavement: indoor 2/3, outdoor 14/15.\n\n"
        "One tyre has only one source measurement: Schwalbe G ONE RS PRO 32x50.\n"
        "Its pavement and two track values are shown; its other seven Crr values remain unavailable.\n\n"
        "Green circles: source measurement. Blue circles: interpolation. Orange diamonds: extrapolation.\n"
        "These graphs show Crr and recommended pressure versus surface condition.\n"
        "They do not claim measured Crr versus inflation-pressure response.\n\n"
        "Pressure reference: 110 kg system, 700C wheel, 17.5 mph, high-performance casing,\n"
        "46.5/53.5 load split. Width is nominal size converted to mm, not measured mounted width.\n"
        "Same-width tyres therefore have identical pressure curves in this model.\n\n"
        f"Crr range: {min(values):.5f} to {max(values):.5f}. All displayed values are positive.\n"
        f"{len(anomalies)} measured pavement/drum reversals are retained and flagged on their pages.\n"
        "Numerical/visual consistency does not independently validate the surface crosswalk or estimates."
    )
    fig.text(.07, .74, summary, fontsize=11, va="top", linespacing=1.65)
    fig.text(.07, .06, "Source: " + data["source"], fontsize=8)
    pdf.savefig(fig)
    plt.close(fig)
    for index, tyre in enumerate(tyres, 1):
        fig, (left, right) = plt.subplots(1, 2, figsize=(10.8, 7.4))
        fig.subplots_adjust(left=.08, right=.97, bottom=.32, top=.77, wspace=.27)
        fig.suptitle(tyre["name"], x=.07, y=.94, ha="left", fontsize=17, weight="bold")
        fig.text(.07, .885, f'Nominal width {tyre["width_mm"]:.2f} mm | '
                 f'{tyre["measurement_count"]} source measurements | tyre {index} / {len(tyres)}', fontsize=11)
        y = [p["crr"]["value"] if p["crr"] else np.nan for p in tyre["points"]]
        left.plot(range(10), y, color="#92a4af", lw=1.4, zorder=1)
        groups = [("Measured", "#146c43", "o", lambda c: not c["estimated"]),
                  ("Interpolated", "#2263a4", "o", lambda c: c["estimated"] and not c.get("extrapolated")),
                  ("Extrapolated", "#c36a16", "D", lambda c: c.get("extrapolated"))]
        for label, color, marker, predicate in groups:
            indices = [i for i, p in enumerate(tyre["points"]) if p["crr"] and predicate(p["crr"])]
            left.scatter(indices, [y[i] for i in indices], color=color, marker=marker, s=32, label=label, zorder=3)
        left.set(title="Rolling resistance", ylabel="Crr (dimensionless)", ylim=(0, crr_top))
        left.legend(loc="upper left", fontsize=8, frameon=False)
        right.plot(range(10), [p["front_psi"] for p in tyre["points"]], "o-", color="#6653a2", lw=1.8, label="Front")
        right.plot(range(10), [p["rear_psi"] for p in tyre["points"]], "s--", color="#a24848", lw=1.6, label="Rear")
        right.set(title="Recommended tyre pressure", ylabel="Pressure (psi)", ylim=(0, psi_top))
        right.legend(loc="upper right", fontsize=9, frameon=False)
        for axis in (left, right):
            axis.set_xticks(range(10), ticks, fontsize=8, rotation=45, ha="right")
            axis.set_xlabel("Surface condition: smoother to rougher", labelpad=12)
            axis.grid(axis="y", alpha=.2)
            axis.spines[["top", "right"]].set_visible(False)
        note = ""
        if tyre["source_reversals"]:
            note = "Source reversal retained: " + "; ".join(tyre["source_reversals"])
        if tyre["measurement_count"] < 2:
            note = "Only one measurement: Crr is unavailable for seven surfaces; blank regions are not zero."
        fig.text(.07, .825, note, fontsize=9, color="#9a4b12")
        footer = ("Pressure: 110 kg system | 700C reference wheel | 17.5 mph | high-performance casing | 46.5/53.5 load\n"
                  "Width is nominal, not a measured mounted width. Crr is not adjusted by the recommended pressure.\n"
                  "Points distinguish measured values from model estimates; common axis limits allow comparisons.")
        fig.text(.07, .065, footer, fontsize=9, linespacing=1.6)
        pdf.savefig(fig)
        svg = io.StringIO()
        fig.savefig(svg, format="svg", metadata={"Date": None})
        svg_text = svg.getvalue()[svg.getvalue().index("<svg"):]
        for identifier in re.findall(r'id="([^"]+)"', svg_text):
            unique = f"tyre{index}-{identifier}"
            svg_text = svg_text.replace(f'id="{identifier}"', f'id="{unique}"').replace(f"#{identifier}", f"#{unique}")
        fig.savefig(REVIEW / f"{index:02d}.png", dpi=100)
        plt.close(fig)
        cards.append(f'<article data-name="{html.escape(tyre["name"].lower(), quote=True)}" '
                     f'data-flag="{int(bool(note))}"><h2>{html.escape(tyre["name"])}</h2>'
                     f'<p class="note">{html.escape(note)}</p>{svg_text}</article>')
        cells = []
        for column, point in enumerate(tyre["points"]):
            crr = point["crr"]
            if not crr:
                cells.append('<td aria-label="unavailable">&mdash;</td>')
            elif not crr["estimated"]:
                cells.append(f'<td>{crr["value"]:.5f}</td>')
            else:
                kind = "extrapolated" if crr.get("extrapolated") else "interpolated"
                identifier = f"calculation-{index}-{column}"
                cells.append(f'<td><button type="button" class="crr-value" data-calculation="{kind}" '
                             f'aria-describedby="{identifier}">{crr["value"]:.5f}'
                             f'<span id="{identifier}" class="value-tooltip" role="tooltip">{kind}</span></button></td>')
        table_rows.append(f'<tr data-name="{html.escape(tyre["name"].lower(), quote=True)}" data-flag="{int(bool(note))}">'
                          f'<th scope="row">{html.escape(tyre["name"])}</th>'+"".join(cells)+'</tr>')

with (PUBLIC / "tyre-curves.csv").open("w", newline="", encoding="utf-8") as stream:
    writer = csv.writer(stream)
    writer.writerow(["tyre", "nominal_width_mm", "source_measurements", "surface", "crr", "value_type", "front_psi", "rear_psi"])
    for tyre in tyres:
        for p in tyre["points"]:
            c = p["crr"]
            kind = "unavailable" if not c else "measured" if not c["estimated"] else "extrapolated" if c.get("extrapolated") else "interpolated"
            writer.writerow([tyre["name"], tyre["width_mm"], tyre["measurement_count"], p["label"],
                             c["value"] if c else "", kind, p["front_psi"], p["rear_psi"]])

page = '''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Desert Dash tyre curve checks</title><style>
body{font:16px/1.5 "Segoe UI",Arial,sans-serif;color:#193c33;background:#f5f8f4;margin:0}
main{max-width:1120px;margin:auto;padding:24px}h1{font-size:32px}h2{font-size:20px;margin-bottom:0}
a{color:inherit}header,article{background:white;padding:20px;border:1px solid #d6dfd5;border-radius:10px;margin-bottom:20px}
article svg{display:block;width:100%;height:auto}article h2,article>.note{position:absolute;left:-9999px}
.table-scroll{max-height:65vh;overflow:auto;padding-bottom:40px;margin-bottom:24px;background:white}
.crr-table{border-collapse:separate;border-spacing:0;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
.crr-table caption{font-size:18px;font-weight:700;text-align:left;padding:12px}
.crr-table th,.crr-table td{padding:10px;border-bottom:1px solid #d6dfd5;text-align:right;white-space:nowrap}
.crr-table thead th{position:sticky;top:0;background:#edf3e9;z-index:2;white-space:normal;min-width:95px}
.crr-table tbody th{position:sticky;left:0;background:white;text-align:left;z-index:1}
.crr-value{position:relative;font:inherit;color:inherit;background:none;border:0;padding:0;cursor:help;text-decoration:underline dotted;text-underline-offset:4px}
.crr-value:focus-visible{outline:2px solid #2263a4;outline-offset:4px}
.value-tooltip{display:none;position:absolute;top:calc(100% + 5px);left:50%;transform:translateX(-50%);background:#193c33;color:white;padding:5px 9px;border-radius:4px;z-index:5;font-size:14px;font-weight:400;pointer-events:none}
.crr-value:hover .value-tooltip,.crr-value:focus .value-tooltip{display:block}
.crr-table td:last-child .value-tooltip{left:auto;right:0;transform:none}
.controls{position:sticky;top:0;background:#f5f8f4;padding:12px 0;display:flex;gap:12px;z-index:2}
input,select{font:inherit;padding:10px;border:1px solid #9bad9e;border-radius:6px;min-width:0}input{flex:1}.note{color:#92501d}
@media print{.controls{display:none}article{break-after:page}}@media(max-width:600px){main{padding:12px}.controls{flex-direction:column}}
</style></head><body><main><header><a href="/">Back to the spectator tracker</a><h1>Tyre curve checks</h1>
<p>60 tyres. Every tyre with two or more source measurements has all ten surface values. Colours distinguish measured Crr, interpolation and extrapolation.</p>
<p>These are Crr and recommended-pressure curves against surface condition, not measured Crr-versus-inflation-pressure curves. Same-width tyres share pressure curves.</p>
<p>Pressure reference: 110 kg system, 700C wheel, 17.5 mph, high-performance casing and 46.5/53.5 load. Widths are nominal sizes converted to mm; enter measured widths in the calculator.</p>
<p><a href="tyre-curves.pdf">Download the 61-page PDF atlas</a> &middot; <a href="tyre-curves.csv">Download all curve values (CSV)</a> &middot;
<a href="https://www.johnkarrasch.com/articles/91r4i2zatv4c86444ubl0hw4wx02l0">Public source table</a></p>
<p class="note">Two small source pavement/drum reversals are retained. The RS PRO 32x50 has one measurement, so seven Crr values remain unavailable. Estimates are model assumptions, not additional field tests.</p></header>
<div class="controls"><input id="filter" aria-label="Find a tyre" placeholder="Find a tyre"><select id="flag" aria-label="Filter curves"><option value="all">All tyres</option><option value="flagged">Source reversals / incomplete data</option></select></div>
<p id="count" role="status">60 tyres shown</p>
<section id="crr-values" aria-label="Crr values"><p>Hover, focus or tap an underlined value to see whether it is interpolated or extrapolated. Tested values have no calculation tooltip.</p>
<div class="table-scroll"><table class="crr-table"><caption>Crr values by tyre and surface</caption><thead><tr><th scope="col">Tyre</th>'''+''.join('<th scope="col">'+html.escape(p['label'])+'</th>' for p in tyres[0]['points'])+'''</tr></thead><tbody>'''+"\n".join(table_rows)+'''</tbody></table></div></section>'''+"\n".join(cards)+'''
<script>const cards=[...document.querySelectorAll('article')],rows=[...document.querySelectorAll('.crr-table tbody tr')];function matches(item){return item.dataset.name.includes(document.getElementById('filter').value.toLowerCase())&&(document.getElementById('flag').value!=='flagged'||item.dataset.flag==='1');}function filter(){let n=0;for(const card of cards){card.hidden=!matches(card);if(!card.hidden)n++;}for(const row of rows)row.hidden=!matches(row);document.getElementById('count').textContent=n+' tyres shown';}document.getElementById('filter').addEventListener('input',filter);document.getElementById('flag').addEventListener('change',filter);for(const value of document.querySelectorAll('.crr-value'))value.addEventListener('click',()=>value.focus());</script></main></body></html>'''
(PUBLIC / "tyre-curves.html").write_text(page, encoding="utf-8")
stats = {"tyres": len(tyres), "available": available, "missing": len(tyres)*10-available,
         "crr_min": min(values), "crr_max": max(values), "source_reversals": anomalies}
(REVIEW / "audit.json").write_text(json.dumps(stats, indent=2), encoding="utf-8")
print(json.dumps(stats, indent=2))
