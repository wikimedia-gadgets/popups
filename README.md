## Popups Gadget for MediaWiki

Popups is a MediaWiki gadget that gives a page preview when hovering over hyperlinks. It also lets you perform actions on the page.

[![Navigation popups showing a page preview on English Wikipedia](Navigation_popups_enwiki_Vector.png)](Navigation_popups_enwiki_Vector.png)

### User guide

https://en.wikipedia.org/wiki/Wikipedia:Tools/Navigation_popups

### Testing patches

1. Add `mw.loader.load('http://localhost:5510'); // popups dev` to your common.js on the wiki where you want to test.
2. Turn off Navigation popups in Special:Preferences, or configure automatic switching below.
3. Run `npm start` and refresh a wiki page to load your local changes. Press Ctrl+C to stop.

For automatic switching, use the credentials file or environment variables described under [Deploying](#deploying). The dev server needs permission to change your preferences. It disables Navigation popups on the configured wiki at startup. If the wiki uses a different gadget ID, set `GADGET_NAME` to that ID (default `Navigation_popups`). Ctrl+C or SIGTERM enables the gadget even if it was disabled before startup. If the process is killed abruptly, check Special:Preferences manually.

### Deploying

Interface administrators can deploy through https://gadget-deploy.toolforge.org/ or from a local checkout.

1. Run `npm ci` and copy `scripts/credentials.example.json` to `scripts/credentials.json` (ignored by Git).
2. Set `site` to the target wiki's API URL. Use the username and password from [Special:BotPasswords](https://test.wikipedia.org/wiki/Special:BotPasswords) with permission to edit site JavaScript and CSS. You can also supply an OAuth 2 `accessToken` in place of `username` and `password`.
3. Run `npm run deploy -- --dry-run` to check the files and summary offline. Check the target wiki before running `npm run deploy`, which saves the CSS and JavaScript without prompting.

To use environment variables instead of the file, set `API_URL` to the wiki's API URL and provide either `MW_USERNAME` and `MW_PASSWORD` (BotPassword) or `ACCESS_TOKEN` (OAuth 2, used by Toolforge). The token takes precedence if both are set. The scripts never mix environment variables with credentials from the file.

### Running tests

* `npm test`
* `npm run lint`

### Architecture

`scripts/build.js` concatenates the JavaScript files in `src/` inside one jQuery DOM-ready callback. This keeps their shared declarations local even when another wiki loads the raw script by URL.

| Folder | Files | What it covers |
|---|---|---|
| `src/` (3) | `main`, `init`, `run` | Shared state, setup and startup |
| `src/popup/` (8) | `actions`, `navpopup`, `mouseout`, `domdrag`, `selpop`, `shortcutkeys`, `structures`, `htmloutput` | The popup itself: showing, hiding, dragging, layout, filling in HTML |
| `src/preview/` (7) | `previewmaker`, `livepreview`, `querypreview`, `pageinfo`, `images`, `diff`, `diffpreview` | What's shown inside the popup |
| `src/links/` (4) | `links`, `navlinks`, `dab`, `autoedit` | Action links and the automatic edits they trigger |
| `src/config/` (3) | `options`, `strings`, `namespaces` | Settings, interface text and namespace data |
| `src/util/` (5) | `tools`, `debug`, `titles`, `downloader`, `getpage` | Shared helpers, title parsing and page fetching |

### Link template syntax (navlinks.js, structures.js)

The links in a popup are written in a small template language, which `navlinkStringToHTML()` in `src/links/navlinks.js` turns into HTML. Most templates are in `src/popup/structures.js`. For example:

```
<b><<mainlink>></b>if(user){*<<contribs|shortcut=c|contributions>>}else{*<<history>>}
```

| Syntax | Meaning |
|---|---|
| `<<id>>` | A link, such as `edit` or `history`. The IDs are listed in `getPrintFunction()`. |
| `<<id\|text>>` | A link with different text. The text is a key in `src/config/strings.js`. |
| `<<id\|shortcut=h>>` | A link with a keyboard shortcut |
| `if(condition){...}else{...}` | Conditional content. `else` is optional, and conditions can be nested. The conditions are listed in `expandConditionalNavlinkString()`. |
| `*` | The separator between links (`popupNavLinkSeparator`) |
| `<menu>`, `<menurow>` | A dropdown menu, and a row with several links in it |

Everything else is plain HTML.

### Other wikis use this code too

Most Wikimedia wikis that have a popups gadget load the code live from English Wikipedia instead of forking it. [Example.](https://bg.wikipedia.org/wiki/MediaWiki:Gadget-popups.js) In a December 2026 check of 96 other wikis (mostly large Wikipedias), 67 had the gadget. Of those, 46 loaded enwiki's code directly, 13 had a full local copy, and 8 did something else. This means that a deployment to enwiki also changes popups on wikis such as dewiki, frwiki, jawiki, Commons and Wikidata, so keep internationalization (i18n) in mind when writing patches. Put interface text in `src/config/strings.js` so that it can be translated, and don't assume that other wikis use enwiki's page names, templates or policies. If a feature only makes sense on some wikis, check `mw.config.get( 'wgDBname' )`.

Translations live on the local wikis, not in this repo. The local wiki's gadget sets `window.popupStrings` to an object such as `{ 'talk page': 'Diskussion' }`, usually in the same page that loads enwiki's code or in a separate page. There is no standard page name. `popupString()` then looks up each key in `window.popupStrings` first, then in the English text in `src/config/strings.js`, and otherwise shows the key itself. This means that new strings appear in English until each wiki translates them, and that renaming a key breaks its existing translations. To change only the English text, keep the key and edit its value. See the [translation guide](https://en.wikipedia.org/wiki/Wikipedia:Tools/Navigation_popups/Translation).
