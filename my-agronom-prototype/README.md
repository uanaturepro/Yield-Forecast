# Мій Агроном — новий прототип

Окреме вихідне дерево нового прототипу: [my-agronom-prototype.uanaturepro.chatgpt.site](https://my-agronom-prototype.uanaturepro.chatgpt.site/).

## Вміст

- `site-assets/prototype.html` — вкладки «Моє Поле» та «AI-Агроном»; сторінка відкривається за `/`.
- `site-assets/my-field.js`, `model.js`, `data.json` — обчислення GDD/BBCH, водного балансу та плану робіт.
- `site-assets/favicon.svg` — іконка браузерної вкладки й знак біля назви продукту.
- `worker/handler-template.js` — API погоди й ґрунту та роздача сайту.
- `scripts/` — збирання Worker з локальних файлів у `worker/index.js` і `dist/`.
- `.openai/hosting.json` — прив’язка до Sites-проєкту прототипу.

## Локальне збирання

З кореня цієї папки виконайте:

```sh
node scripts/embed-worker-assets.mjs
bash scripts/build.sh
```

Секрети API не зберігаються в GitHub; вони налаштовані у змінних середовища Sites-проєкту.
