function setupTooltips(container, remove, force, popData) {
	log('setupTooltips, container=' + container + ', remove=' + remove);
	if (!container) {
		// the main initial call
		if (
			getValueOf('popupOnEditSelection') &&
			document &&
			document.editform &&
			document.editform.wpTextbox1
		) {
			document.editform.wpTextbox1.onmouseup = doSelectionPopup;
		}
		// article/content is a structure-dependent thing
		container = defaultPopupsContainer();
	}

	if (!remove && !force && container.ranSetupTooltipsAlready) {
		return;
	}
	container.ranSetupTooltipsAlready = !remove;

	const anchors = container.getElementsByTagName('A');
	setupTooltipsLoop(anchors, 0, 250, 100, remove, popData);
}

function defaultPopupsContainer() {
	if (getValueOf('popupOnlyArticleLinks')) {
		return (
			document.querySelector('.skin-vector-2022 .vector-body') ||
			document.getElementById('mw_content') ||
			document.getElementById('content') ||
			document.getElementById('article') ||
			document
		);
	}
	return document;
}

function setupTooltipsLoop(anchors, begin, howmany, sleep, remove, popData) {
	log(simplePrintf('setupTooltipsLoop(%s,%s,%s,%s,%s)', arguments));
	const finish = begin + howmany;
	const loopend = Math.min(finish, anchors.length);
	let j = loopend - begin;
	log(
		'setupTooltips: anchors.length=' +
			anchors.length +
			', begin=' +
			begin +
			', howmany=' +
			howmany +
			', loopend=' +
			loopend +
			', remove=' +
			remove
	);
	const doTooltip = remove ? removeTooltip : addTooltip;
	// try a faster (?) loop construct
	if (j > 0) {
		do {
			const anchor = anchors[loopend - j];
			if (typeof anchor === 'undefined' || !anchor || !anchor.href) {
				log('got null anchor at index ' + (loopend - j));
				continue;
			}
			doTooltip(anchor, popData);
		} while (--j);
	}
	if (finish < anchors.length) {
		setTimeout(() => {
			setupTooltipsLoop(anchors, finish, howmany, sleep, remove, popData);
		}, sleep);
	} else {
		if (!remove && !getValueOf('popupTocLinks')) {
			rmTocTooltips();
		}
		pg.flag.finishedLoading = true;
	}
}

/**
 * Eliminate popups from the TOC. This also kills any onclick stuff that used to be going on in the TOC.
 */
function rmTocTooltips() {
	const toc = document.getElementById('toc');
	if (toc) {
		const tocLinks = toc.getElementsByTagName('A');
		const tocLen = tocLinks.length;
		for (let j = 0; j < tocLen; ++j) {
			removeTooltip(tocLinks[j], true);
		}
	}
}

/**
 * Add Popups to an anchor.
 *
 * @param {Element} anchor The link, which should be a wiki link.
 * @param {Object} [popData] Optional popup data.
 */
function addTooltip(anchor, popData) {
	if (!isPopupLink(anchor)) {
		return;
	}
	anchor.onmouseover = mouseOverWikiLink;
	anchor.onmouseout = mouseOutWikiLink;
	anchor.onmousedown = killPopup;
	anchor.hasPopup = true;
	anchor.popData = popData;
}
pg.fn.addTooltip = addTooltip;

function removeTooltip(anchor) {
	if (!anchor.hasPopup) {
		return;
	}
	anchor.onmouseover = null;
	anchor.onmouseout = null;
	if (anchor.originalTitle) {
		anchor.title = anchor.originalTitle;
	}
	anchor.hasPopup = false;
}

function removeTitle(anchor) {
	if (!anchor.originalTitle) {
		anchor.originalTitle = anchor.title;
	}
	anchor.title = '';
}

function restoreTitle(anchor) {
	if (anchor.title || !anchor.originalTitle) {
		return;
	}
	anchor.title = anchor.originalTitle;
}

function registerHooks(navpop) {
	const popupMaxWidth = getValueOf('popupMaxWidth');

	if (typeof popupMaxWidth === 'number') {
		const setMaxWidth = function () {
			navpop.mainDiv.style.maxWidth = popupMaxWidth + 'px';
			navpop.maxWidth = popupMaxWidth;
		};
		navpop.addHook(setMaxWidth, 'unhide', 'before');
	}
	navpop.addHook(addPopupShortcuts, 'unhide', 'after');
	navpop.addHook(rmPopupShortcuts, 'hide', 'before');
}

function removeModifierKeyHandler(anchor) {
	// remove listeners for modifier key if any that were added in mouseOverWikiLink
	document.removeEventListener('keydown', anchor.modifierKeyHandler, false);
	document.removeEventListener('keyup', anchor.modifierKeyHandler, false);
}

function mouseOverWikiLink(evt) {
	if (!evt && window.event) {
		evt = window.event;
	}

	// If the modifier is needed, listen for it. We will remove the listener when we mouseout of this link or kill the popup.
	if (getValueOf('popupModifier')) {
		// if popupModifierAction = enable, we should popup when the modifier is pressed
		// if popupModifierAction = disable, we should popup unless the modifier is pressed
		const action = getValueOf('popupModifierAction');
		const key = action === 'disable' ? 'keyup' : 'keydown';
		const anchor = this;
		anchor.modifierKeyHandler = function (evt) {
			showPopupForLink(anchor, evt);
		};
		document.addEventListener(key, anchor.modifierKeyHandler, false);
	}

	return showPopupForLink(this, evt);
}

/**
 * Gets the references list item that the provided footnote link targets. This
 * is typically a li element within the ol.references element inside the reflist.
 *
 * @param {Element} anchor - A footnote link.
 * @return {Element|boolean} The targeted element, or false if one can't be found.
 */
function footnoteTarget(anchor) {
	const aTitle = Title.fromAnchor(anchor);
	// We want ".3A" rather than "%3A" or "?" here, so use the anchor property directly.
	const anch = aTitle.anchor;
	if (!/^(cite_note-|_note-|endnote)/.test(anch)) {
		return false;
	}

	const lTitle = Title.fromURL(location.href);
	if (lTitle.toString(true) !== aTitle.toString(true)) {
		return false;
	}

	let element = document.getElementById(anch);
	while (element && typeof element.nodeName === 'string') {
		const nodeName = element.nodeName.toLowerCase();
		if (nodeName === 'li') {
			return element;
		} else if (nodeName === 'body') {
			return false;
		} else if (element.parentNode) {
			element = element.parentNode;
		} else {
			return false;
		}
	}
	return false;
}

function footnotePreview(referenceElement, navpop) {
    let content = referenceElement.innerHTML;
    const subreferenceList = referenceElement.closest('ol.mw-subreference-list');

    if (subreferenceList) {
        const referenceText = subreferenceList.parentElement.querySelector(
            ':scope > .reference-text'
        );

        if (referenceText) {
            content =
                '<div>' +
                referenceText.outerHTML +
                '<div style="display: block; margin-bottom: 0.7em;">' +
                content +
                '</div></div>';
        }
    }

    setPopupHTML('<hr />' + content, 'popupPreview', navpop.idNumber);
}

function modifierPressed(evt) {
	const mod = getValueOf('popupModifier');
	if (!mod) {
		return false;
	}

	if (!evt && window.event) {
		evt = window.event;
	}

	return evt && mod && evt[mod.toLowerCase() + 'Key'];
}

/**
 * Checks if the correct modifier pressed/unpressed if needed
 */
function isCorrectModifier(anchor, evt) {
	if (!getValueOf('popupModifier')) {
		return true;
	}
	// if popupModifierAction = enable, we should popup when the modifier is pressed
	// if popupModifierAction = disable, we should popup unless the modifier is pressed
	const action = getValueOf('popupModifierAction');
	return (
		(action === 'enable' && modifierPressed(evt)) || (action === 'disable' && !modifierPressed(evt))
	);
}

function showPopupForLink(anchor, evt) {
	if (!isCorrectModifier(anchor, evt)) {
		return;
	}
	const article = new Title().fromAnchor(anchor);
	// The link may have changed since the popup was attached to it. For example, OOUI removes the href of disabled buttons.
	if (article.value === null) {
		return;
	}
	if (getValueOf('removeTitles')) {
		removeTitle(anchor);
	}
	if (anchor === pg.current.link && anchor.navpopup && anchor.navpopup.isVisible()) {
		return;
	}
	pg.current.link = anchor;

	if (getValueOf('simplePopups') && !pg.option.popupStructure) {
		// reset *default value* of popupStructure
		setDefault('popupStructure', 'original');
	}

	// set global variable (ugh) to hold article (wikipage)
	pg.current.article = article;

	if (!anchor.navpopup) {
		anchor.navpopup = newNavpopup(anchor, article);
		pg.current.linksHash[anchor.href] = anchor.navpopup;
		pg.current.links.push(anchor);
	}
	if (anchor.navpopup.pending === null || anchor.navpopup.pending !== 0) {
		// either fresh popups or those with unfinshed business are redone from scratch
		simplePopupContent(anchor, article);
	}
	anchor.navpopup.showSoonIfStable(anchor.navpopup.delay);

	clearInterval(pg.timer.checkPopupPosition);
	pg.timer.checkPopupPosition = setInterval(checkPopupPosition, 600);

	if (getValueOf('simplePopups')) {
		if (getValueOf('popupPreviewButton') && !anchor.simpleNoMore) {
			const buttonDiv = document.createElement('div');
			buttonDiv.className = 'popupPreviewButtonDiv';
			const button = document.createElement('span');
			buttonDiv.appendChild(button);
			button.className = 'popupPreviewButton';
			button['on' + getValueOf('popupPreviewButtonEvent')] = function () {
				anchor.simpleNoMore = true;
				buttonDiv.style.display = 'none';
				nonsimplePopupContent(anchor, article);
			};
			button.innerHTML = popupString('show preview');
			setPopupHTML(buttonDiv, 'popupPreview', anchor.navpopup.idNumber);
		}
	}

	if (anchor.navpopup.pending !== 0) {
		nonsimplePopupContent(anchor, article);
	}
}

/**
 * simplePopupContent: the content that do not require additional download (it is shown even when simplePopups is true)
 */
function simplePopupContent(anchor, article) {
	/* FIXME hack */ anchor.navpopup.hasPopupMenu = false;
	anchor.navpopup.setInnerHTML(popupHTML(anchor));
	fillEmptySpans({ navpopup: anchor.navpopup });

	if (getValueOf('popupDraggable')) {
		let dragHandle = getValueOf('popupDragHandle') || null;
		if (dragHandle && dragHandle !== 'all') {
			dragHandle += anchor.navpopup.idNumber;
		}
		setTimeout(() => {
			anchor.navpopup.makeDraggable(dragHandle);
		}, 150);
	}

	if (getValueOf('popupRedlinkRemoval') && anchor.className === 'new') {
		setPopupHTML('<br>' + popupRedlinkHTML(article), 'popupRedlink', anchor.navpopup.idNumber);
	}
}

function debugData(navpopup) {
	if (getValueOf('popupDebugging') && navpopup.idNumber) {
		setPopupHTML(
			'idNumber=' + navpopup.idNumber + ', pending=' + navpopup.pending,
			'popupError',
			navpopup.idNumber
		);
	}
}

function newNavpopup(anchor, article) {
	const navpopup = new Navpopup();
	navpopup.fuzz = 5;
	navpopup.delay = getValueOf('popupDelay') * 1000;
	// increment global counter now
	navpopup.idNumber = ++pg.idNumber;
	navpopup.parentAnchor = anchor;
	navpopup.parentPopup = anchor.popData && anchor.popData.owner;
	navpopup.article = article;
	registerHooks(navpopup);
	return navpopup;
}

/**
 * Should we show nonsimple context?
 * If simplePopups is set to true, then we do not show nonsimple context, but if a bottom "show preview" was clicked we do show nonsimple context
 */
function shouldShowNonSimple(anchor) {
	return !getValueOf('simplePopups') || anchor.simpleNoMore;
}

/**
 * Should we show nonsimple context govern by the option (e.g. popupUserInfo)?
 * If the user explicitly asked for nonsimple context by setting the option to true, then we show it even in nonsimple mode.
 */
function shouldShow(anchor, option) {
	if (shouldShowNonSimple(anchor)) {
		return getValueOf(option);
	} else {
		return typeof window[option] !== 'undefined' && window[option];
	}
}

function nonsimplePopupContent(anchor, article) {
	let diff = null,
		history = null;
	const params = parseParams(anchor.href);
	const oldid = typeof params.oldid === 'undefined' ? null : params.oldid;
	if (shouldShow(anchor, 'popupPreviewDiffs')) {
		diff = params.diff;
	}
	if (shouldShow(anchor, 'popupPreviewHistory')) {
		history = params.action === 'history';
	}
	anchor.navpopup.pending = 0;
	const referenceElement = footnoteTarget(anchor);
	if (referenceElement) {
		footnotePreview(referenceElement, anchor.navpopup);
	} else if (diff || diff === 0) {
		loadDiff(article, oldid, diff, anchor.navpopup);
	} else if (history) {
		loadAPIPreview('history', article, anchor.navpopup);
	} else if (shouldShowNonSimple(anchor) && pg.re.contribs.test(anchor.href)) {
		loadAPIPreview('contribs', article, anchor.navpopup);
	} else if (shouldShowNonSimple(anchor) && pg.re.backlinks.test(anchor.href)) {
		loadAPIPreview('backlinks', article, anchor.navpopup);
	} else if (
		// FIXME should be able to get all preview combinations with options
		article.namespaceId() === pg.nsImageId &&
		(shouldShow(anchor, 'imagePopupsForImages') || !anchorContainsImage(anchor))
	) {
		loadAPIPreview('imagepagepreview', article, anchor.navpopup);
		loadImage(article, anchor.navpopup);
	} else {
		if (article.namespaceId() === pg.nsCategoryId && shouldShow(anchor, 'popupCategoryMembers')) {
			loadAPIPreview('category', article, anchor.navpopup);
		} else if (
			(article.namespaceId() === pg.nsUserId || article.namespaceId() === pg.nsUsertalkId) &&
			shouldShow(anchor, 'popupUserInfo')
		) {
			loadAPIPreview('userinfo', article, anchor.navpopup);
		}
		if (shouldShowNonSimple(anchor)) {
			startArticlePreview(article, oldid, anchor.navpopup);
		}
	}
}

function pendingNavpopTask(navpop) {
	if (navpop && navpop.pending === null) {
		navpop.pending = 0;
	}
	++navpop.pending;
	debugData(navpop);
}

function completedNavpopTask(navpop) {
	if (navpop && navpop.pending) {
		--navpop.pending;
	}
	debugData(navpop);
}

function startArticlePreview(article, oldid, navpop) {
	navpop.redir = 0;
	loadPreview(article, oldid, navpop);
}

function loadPreview(article, oldid, navpop) {
	if (!navpop.redir) {
		navpop.originalArticle = article;
	}
	article.oldid = oldid;
	loadAPIPreview('revision', article, navpop);
}

function loadPreviewFromRedir(redirMatch, navpop) {
	// redirMatch is a regex match
	const target = new Title().fromWikiText(redirMatch[2]);
	// overwrite (or add) anchor from original target
	// mediawiki does overwrite; eg [[User:Lupin/foo3#Done]]
	if (navpop.article.anchor) {
		target.anchor = navpop.article.anchor;
	}
	navpop.redir++;
	navpop.redirTarget = target;
	const warnRedir = redirLink(target, navpop.article);
	setPopupHTML(warnRedir, 'popupWarnRedir', navpop.idNumber);
	navpop.article = target;
	fillEmptySpans({ redir: true, redirTarget: target, navpopup: navpop });
	return loadPreview(target, null, navpop);
}

function insertPreview(download) {
	if (!download.owner) {
		return;
	}

	const redirMatch = pg.re.redirect.exec(download.data);
	if (download.owner.redir === 0 && redirMatch) {
		loadPreviewFromRedir(redirMatch, download.owner);
		return;
	}

	if (download.owner.visible || !getValueOf('popupLazyPreviews')) {
		insertPreviewNow(download);
	} else {
		const id = download.owner.redir ? 'PREVIEW_REDIR_HOOK' : 'PREVIEW_HOOK';
		download.owner.addHook(
			() => {
				insertPreviewNow(download);
				return true;
			},
			'unhide',
			'after',
			id
		);
	}
}

function insertPreviewNow(download) {
	if (!download.owner) {
		return;
	}
	const wikiText = download.data;
	const navpop = download.owner;
	const art = navpop.redirTarget || navpop.originalArticle;

	makeFixDabs(wikiText, navpop);
	const shortDescription = shortDescriptionHTML(download);
	if (getValueOf('popupSummaryData')) {
		setPopupTrailer(shortDescription + getPageInfo(wikiText, download), navpop.idNumber);
	} else if (shortDescription) {
		setPopupTrailer(shortDescription, navpop.idNumber);
	}

	let imagePage = '';
	if (art.namespaceId() === pg.nsImageId) {
		imagePage = art.toString();
	} else {
		imagePage = getValidImageFromWikiText(wikiText);
	}
	if (imagePage) {
		loadImage(Title.fromWikiText(imagePage), navpop);
	}

	if (getValueOf('popupPreviews')) {
		insertArticlePreview(download, art, navpop);
	}
}

/**
 * The page's short description, if the popupShortDescription option is on and the page has one.
 *
 * @param {Object} download
 * @return {string} HTML, or an empty string
 */
function shortDescriptionHTML(download) {
	if (!getValueOf('popupShortDescription') || !download.shortDescription) {
		return '';
	}
	return '<div class="popup_shortdesc">' + pg.escapeQuotesHTML(download.shortDescription) + '</div>';
}

function insertArticlePreview(download, art, navpop) {
	if (download && typeof download.data === typeof '') {
		if (art.namespaceId() === pg.nsTemplateId && getValueOf('popupPreviewRawTemplates')) {
			// FIXME compare/consolidate with diff escaping code for wikitext
			const html =
				'<hr /><span style="font-family: monospace;">' +
				entify(download.data).split('\n').join('<br />\n') +
				'</span>';
			setPopupHTML(html, 'popupPreview', navpop.idNumber);
		} else {
			const previewmaker = prepPreviewmaker(download.data, art, navpop);
			previewmaker.showPreview();
		}
	}
}

function prepPreviewmaker(data, article, navpop) {
	// deal with tricksy anchors
	const wikitext = anchorize(data, article.anchorString());
	const urlBase = joinPath([pg.wiki.articlebase, article.urlString()]);
	const previewmaker = new Previewmaker(wikitext, urlBase, navpop);
	return previewmaker;
}

/**
 * Try to imitate the way mediawiki generates HTML anchors from section titles
 */
function anchorize(wikitext, anch) {
	if (!anch) {
		return wikitext;
	}
	const anchRe = RegExp(
		'(?:=+\\s*' +
			literalizeRegex(anch).replace(/[_ ]/g, '[_ ]') +
			'\\s*=+|\\{\\{\\s*' +
			getValueOf('popupAnchorRegexp') +
			'\\s*(?:\\|[^|}]*)*?\\s*' +
			literalizeRegex(anch) +
			'\\s*(?:\\|[^}]*)?}})'
	);
	const match = wikitext.match(anchRe);
	if (match && match.length > 0 && match[0]) {
		return wikitext.slice(wikitext.indexOf(match[0]));
	}

	// now try to deal with == foo [[bar|baz]] boom == -> #foo_baz_boom
	const lines = wikitext.split('\n');
	for (let i = 0; i < lines.length; ++i) {
		lines[i] = lines[i]
			.replace(/[[]{2}([^|\]]*?[|])?(.*?)[\]]{2}/g, '$2')
			.replace(/'''([^'])/g, '$1')
			.replace(/''([^'])/g, '$1');
		if (lines[i].match(anchRe)) {
			return wikitext.split('\n').slice(i).join('\n').replace(/^[^=]*/, '');
		}
	}
	return wikitext;
}

function killPopup() {
	removeModifierKeyHandler(this);
	if (getValueOf('popupShortcutKeys')) {
		rmPopupShortcuts();
	}
	if (!pg) {
		return;
	}
	if (pg.current.link && pg.current.link.navpopup) {
		pg.current.link.navpopup.banish();
	}
	pg.current.link = null;
	abortAllDownloads();
	if (pg.timer.checkPopupPosition) {
		clearInterval(pg.timer.checkPopupPosition);
		pg.timer.checkPopupPosition = null;
	}
	return true; // preserve default action
}
