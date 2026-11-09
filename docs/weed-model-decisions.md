# Weed model decisions

Working notes for the corn weed-development model, based on `Corn_Теchcard_MVP.xlsm`.

## Corn BBCH data

- The workbook's `ВВСН` sheet contains 39 stage rows.
- All 39 rows match the current website data in `site-assets/data.json` for BBCH code, stage name, GDD range, GDD threshold, and action text.

## Weed data and calculation rules

- The `Буряни` sheet currently contains eight weed species.
- Weed weather inputs begin on March 1 and use daily mean air temperature.
- Calculate each species' daily GDD as `max(0, daily mean air temperature - species base temperature)`.
- Use the species-specific base temperature confirmed by the agronomist:

| Weed | Base temperature (°C) |
| --- | ---: |
| Амброзія полинолиста | 5 |
| Берізка польова | 3 |
| Гірчак березковидний | 3 |
| Лобода біла | 3 |
| Мишій сизий | 5 |
| Осот рожевий | 3 |
| Просо куряче (плоскуха) | 5 |
| Щириця звичайна | 5 |

- Accumulate weed GDD from March 1 independently of the corn BBCH stage. Do not pause weed GDD accumulation outside the corn-stage control window.
- Determine each weed's BBCH from its accumulated GDD using the corresponding weed row in columns G:AB of `Буряни`.
- Use column F as the mean GDD threshold to emergence. Column K's range is not used for this calculation.
- Do not use column J (average minimum germination temperature) in the model for now. Leave column I blank; its cells contain `#ERROR!` in the workbook.
- Interpret efficacy values in column L as fractions; for example, `0.98` means `98%`.
- Columns A:B define the corn BBCH window for controlling the corresponding weed. They affect the control window, not weed GDD accumulation.

## `Кукурудза бурян` sheet notes

- This sheet's existing formulas start on April 20 and only accumulate weed GDD while corn BBCH is between columns A:B. That is not the agreed website calculation and should not be copied as-is.
- Its observation-start and harmfulness-start dates both currently use the column F emergence threshold, so they are identical.
- Its harmfulness-end date is tied to the upper corn BBCH bound in column B. The ragweed formula instead references column A and appears inconsistent with the other weed rows.
- The workbook's date formulas are reference material; website calculations should follow the rules above.

## Implementation status

- These are the agreed requirements for future website implementation; this note does not indicate that weed calculations are already implemented in the site.
