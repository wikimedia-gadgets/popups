/////////////////////
// LINK GENERATION //
/////////////////////

// titledDiffLink --> titledWikiLink --> generalLink
// wikiLink    --> titledWikiLink --> generalLink
// editCounterLink --> generalLink

// TODO Make these functions return Element objects, not just raw HTML strings.

function titledDiffLink(link) {
	return titledWikiLink({
		article: link.article,
		action: 'view',
		params: { diff: link.to, oldid: link.from },
		newWin: link.newWin,
		noPopup: link.noPopup,
		text: link.text,
		title: link.title,
	});
}

/**
 * Leaves out the parameters that are null or undefined.
 *
 * @param {Object} [params]
 * @return {Object}
 */
function removeEmptyParams(params) {
	return Object.fromEntries(
		Object.entries(params || {}).filter(([, value]) => value !== null && value !== undefined)
	);
}

/**
 * Gets the URL of a page on this wiki. The title and the parameters shouldn't be encoded yet.
 *
 * @param {Title} title
 * @param {Object} [params] URL parameters. The ones that are null or undefined are left out.
 * @return {string}
 */
function getPageUrl(title, params) {
	return mw.util.getUrl(title.toString(true) + (title.anchor ? '#' + title.anchor : ''), removeEmptyParams(params));
}

/**
 * Gets the URL of a page on another website. The parameters shouldn't be encoded yet.
 *
 * @param {string} base The URL without parameters
 * @param {Object} params URL parameters. The ones that are null or undefined are left out.
 * @return {string}
 */
function getExternalUrl(base, params) {
	const url = new URL(base);
	url.search = new URLSearchParams(removeEmptyParams(params));
	return url.href;
}

/**
 * The URL parameters that make autoedit.js click a button on the edit page.
 *
 * @param {string} button The name of the button
 * @return {Object}
 */
function autoClickParams(button) {
	return {
		autoclick: button,
		actoken: autoClickToken(),
		autoimpl: popupString('autoedit_version'),
	};
}

function wikiLink(link) {
	if (
		!(typeof link.article === typeof {} && typeof link.action === typeof '' && typeof link.text === typeof '')
	) {
		return null;
	}
	// Some actions, such as "undo", only exist in popups. They are changed to an action that MediaWiki has below.
	let action = link.action;
	let params = { ...link.params };
	const oldid = (/^(edit|view|revert|render|raw)$/.test(action) && link.oldid) ? link.oldid : null;
	// revertHint etc etc etc
	let hint = popupString(action + 'Hint');
	const oldidData = [oldid, safeDecodeURI(link.article)];
	let revisionString = tprintf('revision %s of %s', oldidData);
	log('revisionString=' + revisionString);
	switch (action) {
		case 'newSection':
			action = 'edit';
			params.section = 'new';
			break;
		case 'undo':
			action = 'edit';
			if (link.diff && link.diff !== 'prev' && link.oldid) {
				params.undo = link.diff;
				params.undoafter = link.oldid;
			} else {
				params.undo = link.oldid;
			}
			break;
		case 'revert': {
			const { diff } = parseParams(pg.current.link.href);
			action = 'edit';
			params = {
				...params,
				...autoClickParams('wpSave'),
				autosummary: revertSummary(diff),
				autorv: oldid,
			};
			if (diff === 'prev') {
				params.direction = 'prev';
				revisionString = tprintf('the revision prior to revision %s of %s', oldidData);
			}
			if (getValueOf('popupRevertSummaryPrompt')) {
				params.autosummaryprompt = true;
			}
			if (getValueOf('popupMinorReverts')) {
				params.autominor = true;
			}
			log('revisionString is now ' + revisionString);
			break;
		}
		case 'nullEdit':
			action = 'edit';
			params = { ...params, ...autoClickParams('wpSave'), autosummary: 'null' };
			break;
		case 'historyfeed':
			action = 'history';
			params.feed = 'rss';
			break;
		case 'markpatrolled':
			params.rcid = link.rcid;
	}

	if (oldid) {
		hint = simplePrintf(hint, [revisionString]);
	} else {
		hint = simplePrintf(hint, [safeDecodeURI(link.article)]);
	}

	return titledWikiLink({
		article: link.article,
		action: action,
		params: params,
		text: link.text,
		newWin: link.newWin,
		title: hint,
		oldid: oldid,
		noPopup: link.noPopup,
		clickAction: link.clickAction,
	});
}

function revertSummary(diff) {
	return getValueOf(diff === 'prev' ? 'popupQueriedRevertToPreviousSummary' : 'popupQueriedRevertSummary');
}

/**
 * Builds a link to a page on this wiki, with the given tooltip.
 *
 * @param {Object} link
 * @param {Title} link.article
 * @param {string} link.action The value of the "action" URL parameter. It's left out of the URL if it's "view".
 * @param {Object} [link.params] Other URL parameters
 * @param {string|number|null} [link.oldid]
 * @param {string} [link.text]
 * @param {string} [link.title] The tooltip
 * @param {string} [link.className]
 * @param {boolean} [link.newWin] See generalLink()
 * @param {number} [link.noPopup] See generalLink()
 * @param {Object} [link.clickAction] See generalLink()
 * @return {string|null} HTML, or null if the article or action is missing
 */
function titledWikiLink(link) {
	if (typeof link.article === 'undefined' || typeof link.action === 'undefined') {
		errlog('got undefined article or action in titledWikiLink');
		return null;
	}

	const url = getPageUrl(link.article, {
		// no need to add action=view
		action: link.action === 'view' ? null : link.action,
		...link.params,
		...(link.oldid ? { oldid: link.oldid } : {}),
	});

	return generalLink({
		url: url,
		newWin: link.newWin,
		title: typeof link.title !== 'undefined' ? link.title : null,
		text: typeof link.text !== 'undefined' ? link.text : null,
		className: link.className,
		noPopup: link.noPopup,
		clickAction: link.clickAction,
	});
}

pg.fn.getLastContrib = function getLastContrib(wikipage, newWin) {
	getHistoryInfo(wikipage, (info) => {
		processLastContribInfo(info, { page: wikipage, newWin: newWin });
	});
};

function processLastContribInfo(info, stuff) {
	if (!info.edits || !info.edits.length) {
		alert(popupString('Popups: an odd thing happened. Please retry.'));
		return;
	}
	if (!info.firstNewEditor) {
		alert(
			tprintf('Only found one editor: %s made %s edits', [
				info.edits[0].editor,
				info.edits.length,
			])
		);
		return;
	}
	const newUrl = getPageUrl(new Title(stuff.page), { diff: 'cur', oldid: info.firstNewEditor.oldid });
	displayUrl(newUrl, stuff.newWin);
}

pg.fn.getDiffSinceMyEdit = function getDiffSinceMyEdit(wikipage, newWin) {
	getHistoryInfo(wikipage, (info) => {
		processDiffSinceMyEdit(info, { page: wikipage, newWin: newWin });
	});
};

function processDiffSinceMyEdit(info, stuff) {
	if (!info.edits || !info.edits.length) {
		alert(popupString('Popups: something fishy happened. Please try again.'));
		return;
	}
	const friendlyName = stuff.page.split('_').join(' ');
	if (!info.myLastEdit) {
		alert(
			tprintf("Couldn't find an edit by %s\nin the last %s edits to\n%s", [
				info.userName,
				getValueOf('popupHistoryLimit'),
				friendlyName,
			])
		);
		return;
	}
	if (info.myLastEdit.index === 0) {
		alert(
			tprintf('%s seems to be the last editor to the page %s', [info.userName, friendlyName])
		);
		return;
	}
	const newUrl = getPageUrl(new Title(stuff.page), { diff: 'cur', oldid: info.myLastEdit.oldid });
	displayUrl(newUrl, stuff.newWin);
}

function displayUrl(url, newWin) {
	if (newWin) {
		window.open(url);
	} else {
		document.location = url;
	}
}

pg.fn.purgePopups = function purgePopups() {
	processAllPopups(true);
	setupCache(); // deletes all cached items (not browser cached, though...)
	pg.option = {};
	abortAllDownloads();
};

function processAllPopups(nullify, banish) {
	for (let i = 0; pg.current.links && i < pg.current.links.length; ++i) {
		if (!pg.current.links[i].navpopup) {
			continue;
		}
		if (nullify || banish) {
			pg.current.links[i].navpopup.banish();
		}
		pg.current.links[i].simpleNoMore = false;
		if (nullify) {
			pg.current.links[i].navpopup = null;
		}
	}
}

pg.fn.disablePopups = function disablePopups() {
	processAllPopups(false, true);
	setupTooltips(null, true);
};

pg.fn.togglePreviews = function togglePreviews() {
	processAllPopups(true, true);
	pg.option.simplePopups = !pg.option.simplePopups;
	abortAllDownloads();
};

function magicWatchLink(link) {
	link.clickAction = { name: 'modifyWatchlist', args: [link.article.toString(true), this.id] };
	return wikiLink(link);
}

pg.fn.modifyWatchlist = function modifyWatchlist(title, action) {
	const reqData = {
		action: 'watch',
		formatversion: 2,
		titles: title,
		uselang: mw.config.get('wgUserLanguage'),
	};
	if (action === 'unwatch') {
		reqData.unwatch = true;
	}

	// Load the Addedwatchtext or Removedwatchtext message and show it
	const mwTitle = mw.Title.newFromText(title);
	let messageName;
	if (mwTitle && mwTitle.getNamespaceId() > 0 && mwTitle.getNamespaceId() % 2 === 1) {
		messageName = action === 'watch' ? 'addedwatchtext-talk' : 'removedwatchtext-talk';
	} else {
		messageName = action === 'watch' ? 'addedwatchtext' : 'removedwatchtext';
	}
	return $.when(
		getMwApi().postWithToken('watch', reqData),
		getMwApi().loadMessagesIfMissing([messageName])
	).then(() => {
		mw.notify(mw.message(messageName, title).parseDom());
	});
};

function magicHistoryLink(link) {
	let title = '',
		name = '';
	switch (link.id) {
		case 'lastContrib':
			name = 'getLastContrib';
			title = popupString('lastContribHint');
			break;
		case 'sinceMe':
			name = 'getDiffSinceMyEdit';
			title = popupString('sinceMeHint');
			break;
	}
	return generalLink({
		url: '',
		newWin: false,
		title: title,
		text: link.text,
		noPopup: link.noPopup,
		clickAction: { name: name, args: [link.article.toString(true), link.newWin] },
	});
}

function popupMenuLink(link) {
	return generalLink({
		url: '',
		newWin: false,
		title: popupString(link.id + 'Hint'),
		text: link.text,
		noPopup: link.noPopup,
		clickAction: { name: link.id, args: [] },
	});
}

/**
 * The functions that a link from generalLink() with a clickAction can run. They go through pg.fn, so that user scripts can replace them.
 */
const linkClickActions = {
	modifyWatchlist: (title, action) => pg.fn.modifyWatchlist(title, action),
	getLastContrib: (title, newWin) => pg.fn.getLastContrib(title, newWin),
	getDiffSinceMyEdit: (title, newWin) => pg.fn.getDiffSinceMyEdit(title, newWin),
	togglePreviews: () => pg.fn.togglePreviews(),
	disablePopups: () => pg.fn.disablePopups(),
	purgePopups: () => pg.fn.purgePopups(),
};

/**
 * If a click in a popup was on a link from generalLink() with a clickAction, runs the action instead of following the link.
 *
 * @param {Event} event
 * @return {boolean} Whether an action ran
 */
function runLinkClickAction(event) {
	const target = event && event.target;
	const link = target instanceof Element && target.closest('a[data-popups-action]');
	if (!link || !Object.prototype.hasOwnProperty.call(linkClickActions, link.dataset.popupsAction)) {
		return false;
	}
	event.preventDefault();
	let args;
	try {
		args = JSON.parse(link.dataset.popupsArgs);
	} catch (e) {
		args = [];
	}
	linkClickActions[link.dataset.popupsAction](...(Array.isArray(args) ? args : []));
	return true;
}

/**
 * Builds a link to a special page about an article or user.
 *
 * @param {Object} link
 * @param {Title} link.article
 * @param {string} link.specialpage The name of the special page, without the namespace
 * @param {string} link.text
 * @param {string} [link.titleParam="target"] The URL parameter for the title of the article
 * @param {boolean} [link.isSubpage] Put the title in the name of the special page instead of in a URL parameter, such as Special:Thanks/123
 * @param {Object} [link.params] Other URL parameters
 * @param {boolean} [link.newWin] See generalLink()
 * @param {number} [link.noPopup] See generalLink()
 * @return {string|null} HTML, or null if there is no special page
 */
function specialLink(link) {
	if (typeof link.specialpage === 'undefined' || !link.specialpage) {
		return null;
	}
	const titleParam = link.titleParam || 'target';
	let article = link.article.toString(true);
	if (link.specialpage !== 'Search') {
		article = article.split(' ').join('_');
	}
	let hint = popupString(link.specialpage + 'Hint');
	switch (link.specialpage) {
		case 'Log':
			if (titleParam === 'user') {
				hint = popupString('userLogHint');
			} else {
				// blockLogHint, protectLogHint, deleteLogHint or pageLogHint
				hint = popupString(((link.params && link.params.type) || 'page') + 'LogHint');
			}
			break;
		case 'PrefixIndex':
			article += '/';
			break;
	}
	if (hint) {
		hint = simplePrintf(hint, [safeDecodeURI(link.article)]);
	} else {
		hint = safeDecodeURI(link.specialpage + ':' + link.article);
	}

	const specialPage = mw.config.get('wgFormattedNamespaces')[pg.nsSpecialId] + ':' + link.specialpage;
	const url = link.isSubpage ?
		getPageUrl(new Title(specialPage + '/' + article), link.params) :
		getPageUrl(new Title(specialPage), { ...link.params, [titleParam]: article });
	return generalLink({
		url: url,
		title: hint,
		text: link.text,
		newWin: link.newWin,
		noPopup: link.noPopup,
	});
}

/**
 * Builds a link from a object representing a link
 *
 * @param {Object} link
 * @param {string} link.url URL
 * @param {string} link.text The text to show for a link
 * @param {string} link.title Title of the link, this shows up
 * when you hover over the link
 * @param {boolean} link.newWin Should open in a new Window
 * @param {number} link.noPopup Should nest new popups from link (0 or 1)
 * @param {Object} [link.clickAction] What to do when the link is clicked, instead of following it, see linkClickActions
 * @param {string} link.clickAction.name
 * @param {Array} link.clickAction.args
 * @return {string|null} null if no url is given
 */
function generalLink(link) {
	if (typeof link.url === 'undefined') {
		return null;
	}

	const elem = document.createElement( 'a' );

	elem.href = link.url;
	elem.title = link.title || '';
	// runLinkClickAction() reads these when the link is clicked. This doesn't put any JavaScript into the HTML.
	if (link.clickAction) {
		elem.dataset.popupsAction = link.clickAction.name;
		elem.dataset.popupsArgs = JSON.stringify(link.clickAction.args || []);
	}

	if ( link.noPopup ) {
		elem.setAttribute('noPopup', '1' );
	}

	let newWin;
	if (typeof link.newWin === 'undefined' || link.newWin === null) {
		newWin = getValueOf('popupNewWindows');
	} else {
		newWin = link.newWin;
	}
	if (newWin) {
		elem.target = '_blank';
	}
	if (link.className) {
		elem.className = link.className;
	}
	elem.innerText = pg.unescapeQuotesHTML(link.text);

	return elem.outerHTML;
}

function changeLinkTargetLink(link) {
	if (link.newTarget) {
		log('changeLinkTargetLink: newTarget=' + link.newTarget);
	}
	// A percent sign by itself is fine, for example in "50% foo".
	if (/%[0-9A-Fa-f]{2}/.test(link.oldTarget)) {
		log('This might be an input problem: ' + link.oldTarget);
	}

	// FIXME: first character of page title as well as namespace should be case insensitive
	// eg [[:category:X1]] and [[:Category:X1]] are equivalent
	// this'll break if charAt(0) is nasty
	const escapedOldTarget = mw.util.escapeRegExp(String(link.oldTarget));
	let firstCharClass = escapedOldTarget.charAt(0).toUpperCase();
	firstCharClass = '[' + firstCharClass + firstCharClass.toLowerCase() + ']';
	let currentArticleRegexBit = firstCharClass + escapedOldTarget.slice(1);
	currentArticleRegexBit = currentArticleRegexBit
		.split(/(?:[_ ]+|%20)/g)
		.join('(?:[_ ]+|%20)')
		.split('\\(')
		.join('(?:%28|\\()')
		.split('\\)')
		.join('(?:%29|\\))'); // why does this need to match encoded strings ? links in the document ?
	// leading and trailing space should be ignored, and anchor bits optional:
	currentArticleRegexBit = '\\s*(' + currentArticleRegexBit + '(?:#[^\\[\\|]*)?)\\s*';
	// e.g. Computer (archaic) -> \s*([Cc]omputer[_ ](?:%2528|\()archaic(?:%2528|\)))\s*

	const title = link.title || mw.config.get('wgPageName').split('_').join(' ');
	// The targets come from wikitext and titles, so they can contain "~", the separator of the parts of the command. Escape it and backslashes, so that they can't end a part early and add commands. parseCmd() undoes this.
	const escapeForCmd = (str) => str.replace(/[\\~]/g, '\\$&');
	const substitution = (from, to) => 's~' + escapeForCmd(from) + '~' + escapeForCmd(to) + '~g';
	let substitutions;
	if (link.newTarget) {
		// "$" has a special meaning in replacements, so double it.
		const newTarget = String(link.newTarget).replace(/\$/g, '$$$$');
		const escapedNewTarget = mw.util.escapeRegExp(String(link.newTarget));
		const pipedToItself = '\\[\\[' + escapedNewTarget + '\\|' + escapedNewTarget + '\\]\\]';
		substitutions = [
			substitution('\\[\\[' + currentArticleRegexBit + '\\]\\]', '[[' + newTarget + (link.alsoChangeLabel ? ']]' : '|$1]]')),
			substitution('\\[\\[' + currentArticleRegexBit + '[|]', '[[' + newTarget + '|'),
			substitution(pipedToItself, '[[' + newTarget + ']]'),
		];
	} else {
		substitutions = [
			substitution('\\[\\[' + currentArticleRegexBit + '\\]\\]', '$1'),
			substitution('\\[\\[' + currentArticleRegexBit + '[|](.*?)\\]\\]', '$2'),
		];
	}
	return titledWikiLink({
		article: new Title(title),
		newWin: link.newWin,
		action: 'edit',
		params: {
			autoedit: substitutions.join(';'),
			...autoClickParams(link.clickButton),
			autominor: link.minor,
			autowatch: link.watch,
			autosummary: link.summary,
		},
		text: link.text,
		title: link.hint,
		className: 'popup_change_title_link',
	});
}

function redirLink(redirMatch, article) {
	// NB redirMatch is in wikiText
	let ret = '';

	if (getValueOf('popupAppendRedirNavLinks') && getValueOf('popupNavLinks')) {
		ret += '<hr />';

		if (getValueOf('popupFixRedirs') && typeof autoEdit !== 'undefined' && autoEdit) {
			log('redirLink: newTarget=' + redirMatch);
			const fixTargetLink = addPopupShortcut(
				changeLinkTargetLink({
					newTarget: redirMatch,
					text: popupString('target'),
					hint: popupString('Fix this redirect, changing just the link target'),
					summary: simplePrintf(getValueOf('popupFixRedirsSummary'), [
						article.toString(),
						redirMatch,
					]),
					oldTarget: article.toString(),
					clickButton: getValueOf('popupRedirAutoClick'),
					minor: true,
					watch: getValueOf('popupWatchRedirredPages'),
				}),
				'R'
			);
			const fixTargetAndLabelLink = addPopupShortcut(
				changeLinkTargetLink({
					newTarget: redirMatch,
					text: popupString('target & label'),
					hint: popupString('Fix this redirect, changing the link target and label'),
					summary: simplePrintf(getValueOf('popupFixRedirsSummary'), [
						article.toString(),
						redirMatch,
					]),
					oldTarget: article.toString(),
					clickButton: getValueOf('popupRedirAutoClick'),
					minor: true,
					watch: getValueOf('popupWatchRedirredPages'),
					alsoChangeLabel: true,
				}),
				'R'
			);
			ret += tprintf('Redirects to: (Fix %s or %s)', [fixTargetLink, fixTargetAndLabelLink]);
		} else {
			ret += popupString('Redirects') + popupString(' to ');
		}

		return ret;
	} else {
		return (
			'<br> ' +
			popupString('Redirects') +
			popupString(' to ') +
			titledWikiLink({
				article: new Title().fromWikiText(redirMatch),
				action: 'view' /* FIXME: newWin */,
				text: safeDecodeURI(redirMatch),
				title: popupString('Bypass redirect'),
			})
		);
	}
}

function arinLink(link) {
	if (!saneLinkCheck(link)) {
		return null;
	}
	if (!link.article.isIpUser() || !pg.wiki.wikimedia) {
		return null;
	}

	const userName = link.article.userName();

	return generalLink({
		url: getExternalUrl('http://ws.arin.net/cgi-bin/whois.pl', { queryinput: userName }),
		newWin: link.newWin,
		title: tprintf('Look up %s in ARIN whois database', [userName]),
		text: link.text,
		noPopup: 1,
	});
}

function toolDbName(cookieStyle) {
	let ret = mw.config.get('wgDBname');
	if (!cookieStyle) {
		ret += '_p';
	}
	return ret;
}

function saneLinkCheck(link) {
	if (typeof link.article !== typeof {} || typeof link.text !== typeof '') {
		return false;
	}
	return true;
}

// The links to XTools identify the wiki by its database name, such as enwiki, because XTools can't find the wiki from a mobile domain, such as en.m.wikipedia.org.
const xtoolsBaseUrl = 'https://xtools.wmcloud.org';

function editCounterLink(link) {
	if (!saneLinkCheck(link)) {
		return null;
	}
	if (!pg.wiki.wikimedia) {
		return null;
	}
	const userName = link.article.userName();
	let url;
	if (getValueOf('popupEditCounterTool') === 'custom') {
		url = simplePrintf(getValueOf('popupEditCounterUrl'), [
			encodeURIComponent(userName),
			toolDbName(),
		]);
	} else {
		// Any other value of popupEditCounterTool, such as the default 'supercount', means XTools. The other edit counters that it used to choose from no longer exist.
		url = getExternalUrl(xtoolsBaseUrl + '/ec', {
			user: userName,
			project: mw.config.get('wgDBname'),
			uselang: mw.config.get('wgUserLanguage'),
		});
	}
	return generalLink({
		url: url,
		title: tprintf('editCounterLinkHint', [userName]),
		newWin: link.newWin,
		text: link.text,
		noPopup: 1,
	});
}

function globalSearchLink(link) {
	if (!saneLinkCheck(link)) {
		return null;
	}

	return generalLink({
		url: getExternalUrl('https://global-search.toolforge.org/', {
			uselang: mw.config.get('wgUserLanguage'),
			q: link.article.toString(true),
		}),
		newWin: link.newWin,
		title: tprintf('globalSearchHint', [safeDecodeURI(link.article)]),
		text: link.text,
		noPopup: 1,
	});
}

function googleLink(link) {
	if (!saneLinkCheck(link)) {
		return null;
	}

	return generalLink({
		url: getExternalUrl('https://www.google.com/search', { q: '"' + link.article.toString(true) + '"' }),
		newWin: link.newWin,
		title: tprintf('googleSearchHint', [safeDecodeURI(link.article)]),
		text: link.text,
		noPopup: 1,
	});
}

function editorListLink(link) {
	if (!saneLinkCheck(link)) {
		return null;
	}
	const article = link.article.articleFromTalkPage() || link.article;
	const url = getExternalUrl(
		xtoolsBaseUrl + '/articleinfo/' + encodeURIComponent(mw.config.get('wgDBname')) + '/' + article.urlString({ omitAnchor: true }),
		{ uselang: mw.config.get('wgUserLanguage') }
	);
	return generalLink({
		url: url,
		title: tprintf('editorListHint', [article]),
		newWin: link.newWin,
		text: link.text,
		noPopup: 1,
	});
}

//////////////////////////////////////////////////
// magic history links
//

function getHistoryInfo(wikipage, whatNext) {
	log('getHistoryInfo');
	getHistory(
		wikipage,
		whatNext ?
			(download) => {
				whatNext(processHistory(download));
			} :
			processHistory
	);
}

// FIXME eliminate pg.idNumber ... how? :-(

function getHistory(wikipage, onComplete) {
	log('getHistory');
	const url =
		pg.wiki.apiwikibase +
		'?format=json&formatversion=2&action=query&prop=revisions&titles=' +
		new Title(wikipage).urlString() +
		'&rvlimit=' +
		getValueOf('popupHistoryLimit');
	log('getHistory: url=' + url);
	return startDownload(url, pg.idNumber + 'history', onComplete);
}

function processHistory(download) {
	const jsobj = getJsObj(download.data);
	try {
		const revisions = anyChild(jsobj.query.pages).revisions;
		const edits = [];
		for (let i = 0; i < revisions.length; ++i) {
			edits.push({ oldid: revisions[i].revid, editor: revisions[i].user });
		}
		log('processed ' + edits.length + ' edits');
		return finishProcessHistory(edits, mw.config.get('wgUserName'));
	} catch (someError) {
		log('Something went wrong with JSON business');
		return finishProcessHistory([]);
	}
}

function finishProcessHistory(edits, userName) {
	const histInfo = {};

	histInfo.edits = edits;
	histInfo.userName = userName;

	for (let i = 0; i < edits.length; ++i) {
		if (typeof histInfo.myLastEdit === 'undefined' && userName && edits[i].editor === userName) {
			histInfo.myLastEdit = {
				index: i,
				oldid: edits[i].oldid,
				previd: i === 0 ? null : edits[i - 1].oldid,
			};
		}
		if (typeof histInfo.firstNewEditor === 'undefined' && edits[i].editor !== edits[0].editor) {
			histInfo.firstNewEditor = {
				index: i,
				oldid: edits[i].oldid,
				previd: i === 0 ? null : edits[i - 1].oldid,
			};
		}
	}
	return histInfo;
}
