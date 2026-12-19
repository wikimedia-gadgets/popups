## Popups Gadget for MediaWiki

Popups is a MediaWiki gadget that gives a page preview when hovering over hyperlinks. It also lets you perform actions on the page.

[![Navigation popups showing a page preview on English Wikipedia](Navigation_popups_enwiki_Vector.png)](Navigation_popups_enwiki_Vector.png)

### User guide

https://en.wikipedia.org/wiki/Wikipedia:Tools/Navigation_popups

### Testing patches

* On test.wikipedia.org
	* Visit Special:Preferences and turn off the Popups gadget
	* Add this to your common.js: `mw.loader.load('http://localhost:5510'); // popups dev`
* `npm start` to start the localhost dev server.

### Deploying

* Be an interface administrator
* Visit https://gadget-deploy.toolforge.org/

### Running tests

* `npm test`
* `npm run lint`

### Architecture

| Folder | Files | What it covers |
|---|---|---|
| `src/` (3) | `main`, `init`, `run` | Opening the shared function, setup and startup |
| `src/popup/` (8) | `actions`, `navpopup`, `mouseout`, `domdrag`, `selpop`, `shortcutkeys`, `structures`, `htmloutput` | The popup itself: showing, hiding, dragging, layout, filling in HTML |
| `src/preview/` (7) | `previewmaker`, `livepreview`, `querypreview`, `pageinfo`, `images`, `diff`, `diffpreview` | What's shown inside the popup |
| `src/links/` (4) | `links`, `navlinks`, `dab`, `autoedit` | Action links and the automatic edits they trigger |
| `src/config/` (3) | `options`, `strings`, `namespaces` | Settings, interface text and namespace data |
| `src/util/` (5) | `tools`, `debug`, `titles`, `downloader`, `getpage` | Shared helpers, title parsing and page fetching |
