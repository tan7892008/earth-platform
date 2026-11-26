# Earth Platform

Shared development repository for the Earth Platform project.

## Mineralia Atlas 3D

В локальном прототипе есть глобус, 3D-дерево и минералогическая вселенная. Выберите точку или найдите её по названию. Приближение раскрывает следующий участок адреса, а для выбранного минерала с опубликованной моделью открывает кристаллическую структуру.

На стартовой **карте** ячейки показывают области Штрунца. Кнопка «Подсветка IMA» принимает название группы или её участника. Выбранная группа выделяется голубым, а цифры показывают количество её участников в каждой видимой области. В карточке минерала видны оба пути. Узел IMA в карточке можно выбрать для подсветки.

Для запуска нужен Node.js 24 и доступ к уже подготовленной проекции каталога Mineralia. Укажите её абсолютный путь. Адрес действующего сайта Mineralia нужен для ссылок на карточки, 3D и CIF.

```powershell
npm.cmd ci
$env:MINERALIA_CATALOG_PATH = 'C:/path/to/Mineralia/.cache/platform/catalog.v1.json'
$env:MINERALIA_SITE_URL = 'http://127.0.0.1:3015'
npm.cmd run dev
```

Откройте [локальный Atlas](http://127.0.0.1:4178/). Эти настройки также можно хранить в локальном `.env.local`. Atlas открывает проекцию в режиме чтения при старте. После её обновления перезапустите предпросмотр.

- [Технический мастер-план](docs/superpowers/plans/2026-11-26-mineralia-atlas-3d.md)
- [Подключение Atlas в Mineralia](packages/atlas3d/README.md)
- [Спецификация географического глобуса](docs/superpowers/specs/2026-08-22-earth-platform-design.md)

Проверки:

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:browser
```

Проверки браузера используют условные записи из `tests/fixtures`. Если Google Chrome уже установлен, используйте в PowerShell `$env:ATLAS_CHROME_CHANNEL = 'chrome'`.

## Workflow

- `main` is the default branch.
- Use a feature branch or Codex worktree for substantial changes.
- Commit and push completed work so it remains available from every device.
- Never commit passwords, tokens, API keys, or local environment files.
