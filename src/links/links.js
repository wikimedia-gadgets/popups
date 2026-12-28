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
		action: link.to + '&oldid=' + link.from,
		newWin: link.newWin,
		noPopup: link.noPopup,
		text: link.text,
		title: link.title,
		/* hack: no oldid here */
		actionName: 'diff',
	});
}

function wikiLink(link) {
	if (
		!(typeof link.article === typeof {} && typeof link.action === typeof '' && typeof link.text === typeof '')
	) {
		return null;
	}
	if (typeof link.oldid === 'undefined') {
		link.oldid = null;
	}
	const savedOldid = link.oldid;
	if (!/^(edit|view|revert|render)$|^raw/.test(link.action)) {
		link.oldid = null;
	}
	// revertHint etc etc etc. The action can have parameters after it, such as "watch&autowatchlist=1".
	let hint = popupString(link.action.split('&')[0] + 'Hint');
	const oldidData = [link.oldid, safeDecodeURI(link.article)];
	let revisionString = tprintf('revision %s of %s', oldidData);
	log('revisionString=' + revisionString);
	switch (link.action) {
		case 'edit&section=new':
			hint = popupString('newSectionHint');
			break;
		case 'edit&undo=':
			if (link.diff && link.diff !== 'prev' && savedOldid) {
				link.action += link.diff + '&undoafter=' + savedOldid;
			} else if (savedOldid) {
				link.action += savedOldid;
			}
			hint = popupString('undoHint');
			break;
		case 'raw&ctype=text/css':
			hint = popupString('rawHint');
			break;
		case 'revert': {
			const params = parseParams(pg.current.link.href);
			link.action =
				'edit&autoclick=wpSave&actoken=' +
				autoClickToken() +
				'&autoimpl=' +
				popupString('autoedit_version') +
				'&autosummary=' +
				revertSummary(link.oldid, params.diff);
			if (params.diff === 'prev') {
				link.action += '&direction=prev';
				revisionString = tprintf('the revision prior to revision %s of %s', oldidData);
			}
			if (getValueOf('popupRevertSummaryPrompt')) {
				link.action += '&autosummaryprompt=true';
			}
			if (getValueOf('popupMinorReverts')) {
				link.action += '&autominor=true';
			}
			log('revisionString is now ' + revisionString);
			break;
		}
		case 'nullEdit':
			link.action =
				'edit&autoclick=wpSave&actoken=' +
				autoClickToken() +
				'&autoimpl=' +
				popupString('autoedit_version') +
				'&autosummary=null';
			break;
		case 'historyfeed':
			link.action = 'history&feed=rss';
			break;
		case 'markpatrolled':
			link.action = 'markpatrolled&rcid=' + link.rcid;
	}

	if (link.oldid) {
		hint = simplePrintf(hint, [revisionString]);
	} else {
		hint = simplePrintf(hint, [safeDecodeURI(link.article)]);
	}

	return titledWikiLink({
		article: link.article,
		action: link.action,
		text: link.text,
		newWin: link.newWin,
		title: hint,
		oldid: link.oldid,
		noPopup: link.noPopup,
		clickAction: link.clickAction,
	});
}

function revertSummary(oldid, diff) {
	let ret = '';
	if (diff === 'prev') {
		ret = getValueOf('popupQueriedRevertToPreviousSummary');
	} else {
		ret = getValueOf('popupQueriedRevertSummary');
	}
	return ret + '&autorv=' + oldid;
}

function titledWikiLink(link) {
	// possible properties of argument:
	// article, action, text, title, oldid, actionName, className, noPopup
	// oldid = null is fine here

	// article and action are mandatory args

	if (typeof link.article === 'undefined' || typeof link.action === 'undefined') {
		errlog('got undefined article or action in titledWikiLink');
		return null;
	}

	const base = pg.wiki.titlebase + link.article.urlString();
	let url = base;

	if (typeof link.actionName === 'undefined' || !link.actionName) {
		link.actionName = 'action';
	}

	// no need to add &action=view, and this confuses anchors
	if (link.action !== 'view') {
		url = base + '&' + link.actionName + '=' + link.action;
	}

	if (typeof link.oldid !== 'undefined' && link.oldid) {
		url += '&oldid=' + link.oldid;
	}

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
	const newUrl =
		pg.wiki.titlebase +
		new Title(stuff.page).urlString() +
		'&diff=cur&oldid=' +
		info.firstNewEditor.oldid;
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
	const newUrl =
		pg.wiki.titlebase +
		new Title(stuff.page).urlString() +
		'&diff=cur&oldid=' +
		info.myLastEdit.oldid;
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

function specialLink(link) {
	// properties: article, specialpage, text, sep
	if (typeof link.specialpage === 'undefined' || !link.specialpage) {
		return null;
	}
	const base =
		pg.wiki.titlebase +
		mw.config.get('wgFormattedNamespaces')[pg.nsSpecialId] +
		':' +
		link.specialpage;
	if (typeof link.sep === 'undefined' || link.sep === null) {
		link.sep = '&target=';
	}
	let article = link.article.urlString({
		keepSpaces: link.specialpage === 'Search',
	});
	let hint = popupString(link.specialpage + 'Hint');
	switch (link.specialpage) {
		case 'Log':
			switch (link.sep) {
				case '&user=':
					hint = popupString('userLogHint');
					break;
				case '&type=block&page=':
					hint = popupString('blockLogHint');
					break;
				case '&page=':
					hint = popupString('pageLogHint');
					break;
				case '&type=protect&page=':
					hint = popupString('protectLogHint');
					break;
				case '&type=delete&page=':
					hint = popupString('deleteLogHint');
					break;
				default:
					log('Unknown log type, sep=' + link.sep);
					hint = 'Missing hint (FIXME)';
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

	const url = base + link.sep + article;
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

function appendParamsToLink(linkstr, params) {
	const template = document.createElement('template');
	template.innerHTML = linkstr;
	const link = template.content.querySelector('a[href]');
	if (!link) {
		return null;
	}
	link.setAttribute('href', link.getAttribute('href') + '&' + params);
	return template.innerHTML;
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

	// autoedit=s~\[\[([Cc]ad)\]\]~[[Computer-aided%20design|$1]]~g;s~\[\[([Cc]AD)[|]~[[Computer-aided%20design|~g

	const title = link.title || mw.config.get('wgPageName').split('_').join(' ');
	const editLink = titledWikiLink({
		article: new Title(title),
		newWin: link.newWin,
		action: 'edit',
		text: link.text,
		title: link.hint,
		className: 'popup_change_title_link',
	});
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
	let cmd = substitutions.join(';');
	// Build query
	cmd = 'autoedit=' + encodeURIComponent(cmd);
	cmd +=
		'&autoclick=' +
		encodeURIComponent(link.clickButton) +
		'&actoken=' +
		encodeURIComponent(autoClickToken());
	cmd += link.minor === undefined || link.minor === null ? '' : '&autominor=' + encodeURIComponent(link.minor);
	cmd += link.watch === undefined || link.watch === null ? '' : '&autowatch=' + encodeURIComponent(link.watch);
	cmd += '&autosummary=' + encodeURIComponent(link.summary);
	cmd += '&autoimpl=' + encodeURIComponent(popupString('autoedit_version'));
	return appendParamsToLink(editLink, cmd);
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
		url: 'http://ws.arin.net/cgi-bin/whois.pl?queryinput=' + encodeURIComponent(userName),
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
		url = xtoolsBaseUrl + '/ec?user=' + encodeURIComponent(userName) + '&project=' + encodeURIComponent(mw.config.get('wgDBname')) + '&uselang=' + encodeURIComponent(mw.config.get('wgUserLanguage'));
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

	const base = 'https://global-search.toolforge.org/?uselang=' + mw.config.get('wgUserLanguage') + '&q=';
	const article = link.article.urlString({ keepSpaces: true });

	return generalLink({
		url: base + article,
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

	const base = 'https://www.google.com/search?q=';
	const article = link.article.urlString({ keepSpaces: true });

	return generalLink({
		url: base + '%22' + article + '%22',
		newWin: link.newWin,
		title: tprintf('googleSearchHint', [safeDecodeURI(link.article)]),
		text: link.text,
		noPopup: 1,
	});
}

/**
 * Link to the Pageviews Analysis tool, which shows how many times a page has been viewed.
 *
 * @param {Object} link
 * @return {string|null}
 */
function pageviewsLink(link) {
	if (!saneLinkCheck(link)) {
		return null;
	}
	if (!pg.wiki.wikimedia) {
		return null;
	}
	// The tool doesn't know mobile domains such as en.m.wikipedia.org, so use the desktop domain.
	const project = pg.wiki.hostname.replace(/(^|[.])m[.]/, '$1');
	const url =
		'https://pageviews.wmcloud.org/?project=' +
		encodeURIComponent(project) +
		'&pages=' +
		link.article.urlString() +
		'&uselang=' +
		encodeURIComponent(mw.config.get('wgUserLanguage'));
	return generalLink({
		url: url,
		title: tprintf('pageviewsHint', [safeDecodeURI(link.article)]),
		newWin: link.newWin,
		text: link.text,
		noPopup: 1,
	});
}

function editorListLink(link) {
	if (!saneLinkCheck(link)) {
		return null;
	}
	const article = link.article.articleFromTalkPage() || link.article;
	const url =
		xtoolsBaseUrl +
		'/articleinfo/' +
		encodeURIComponent(mw.config.get('wgDBname')) +
		'/' +
		article.urlString() +
		'?uselang=' +
		encodeURIComponent(mw.config.get('wgUserLanguage'));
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
