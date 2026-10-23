# Yield Forecast — corn planner prototype

**Open the program in your browser:** [Yield Forecast corn planner](https://yield-forecast-corn-planner.mysticeft130.chatgpt.site/)

Editable sowing date defaults to 20 April 2026. The review date defaults to 1 June 2026. Uses an extracted snapshot of the user's technological card (Drive file ID `1__LQKJg2yR3CSUIer_S8Uw1mikrdcRKl`). The original workbook remains unchanged.

Daily GDD is max(0, mean temperature minus 10°C), accumulated from and including sowing day. BBCH uses the largest average GDD threshold reached; current-stage actions retain the original Ukrainian text. Rules live in `dist/data.json` and can be revised separately from the interface. Weather is an example, not live data. Missing weather blocks calculation. Source lacks 15–20 September 2026.

Static browser application: serve `dist/` over HTTP. No dependencies, accounts, live weather integration, or numerical yield model. Treatment text requires agronomic review.

Verified calculation boundaries: cold days contribute zero; exact thresholds enter the matching stage; changing sowing date resets accumulation.
