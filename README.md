# Yield Forecast — corn planner prototype

**Open the program in your browser:** [Yield Forecast corn planner](https://yield-forecast-corn-planner.mysticeft130.chatgpt.site/)

The planner uses an extracted snapshot of the user's technological card (Drive file ID `1__LQKJg2yR3CSUIer_S8Uw1mikrdcRKl`). The original workbook remains unchanged. Sowing date is editable and defaults to 20 April 2026; the review date defaults to 1 June 2026. Visitors enter a field's latitude and longitude from Google Maps, for example `48.178259, 33.121462`. The pilot field near Lyuten’ka (50.258679, 34.043516) is the default. Coordinates are saved in that browser only.

Daily mean 2 m air temperature is loaded from Open-Meteo for the selected field coordinates. The default pilot coordinates are near Lyuten’ka, Poltava Oblast (50.258679, 34.043516). Past dates use the Historical Weather API; today and upcoming dates use the Forecast API, up to 16 days ahead. Weather is a regional model estimate, not an on-field measurement. Daily GDD is max(0, mean temperature minus 10°C), accumulated from and including the sowing day. BBCH uses the largest average GDD threshold reached; current-stage actions retain the original Ukrainian text. Rules live in `site-assets/data.json` and can be revised separately from the interface. Missing weather blocks calculation.

The app does not call Google Maps APIs or use a Maps API key. Weather requests are made from the visitor’s browser. Open-Meteo data is attributed in the app under CC BY 4.0. Its free API is for non-commercial use; a commercial launch needs an appropriate commercial licence. Treatment text requires agronomic review. BBCH is an estimate and should be checked against field observations.

Calculation boundaries: cold days contribute zero; exact thresholds enter the matching stage; changing sowing date resets accumulation.
