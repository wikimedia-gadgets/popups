//////////////////////////////////////////////////
// Dab-fixing code
//

function retargetDab(newTarget, oldTarget, friendlyCurrentArticleName, titleToEdit) {
	log('retargetDab: newTarget=' + newTarget + ' oldTarget=' + oldTarget);
	return changeLinkTargetLink({
		newTarget: newTarget,
		text: newTarget.split(' ').join('&nbsp;'),
		hint: tprintf('disambigHint', [newTarget]),
		summary: simplePrintf(getValueOf('popupFixDabsSummary'), [
			friendlyCurrentArticleName,
			newTarget,
		]),
		clickButton: getValueOf('popupDabsAutoClick'),
		minor: true,
		oldTarget: oldTarget,
		watch: getValueOf('popupWatchDisambiggedPages'),
		title: titleToEdit,
	});
}

function listLinks(wikitext, oldTarget, titleToEdit) {
	// mediawiki strips trailing spaces, so we do the same
	// testcase: https://en.wikipedia.org/w/index.php?title=Radial&oldid=97365633
	const reg = /\[\[([^|]*?) *(\||\]\])/gi;
	const targets = new Set();
	const splitted = wikitext.split(reg);
	// ^[a-z]+ should match interwiki links, hopefully (case-insensitive)
	// and ^[a-z]* should match those and [[:Category...]] style links too
	const omitRegex = /^[a-z]*:/;
	// Look up the namespace instead of checking its name, because the names are different on other wikis.
	const omitNamespaces = [pg.nsSpecialId, pg.nsImageId, pg.nsCategoryId];
	const shouldOmit = (target) => omitRegex.test(target) || omitNamespaces.includes(new Title(target).namespaceId());
	const friendlyCurrentArticleName = oldTarget.toString();
	const wikPos = getValueOf('popupDabWiktionary');

	for (let i = 1; i < splitted.length; i = i + 3) {
		if (
			typeof splitted[i] === typeof 'string' &&
			splitted[i].length > 0 &&
			!shouldOmit(splitted[i])
		) {
			targets.add(splitted[i]);
		} /* if */
	} /* for loop */

	const ret = [...targets].sort().map((target) => retargetDab(target, oldTarget, friendlyCurrentArticleName, titleToEdit));

	if (wikPos) {
		const wikTarget =
			'wiktionary:' +
			friendlyCurrentArticleName.replace(/^(.+)\s+[(][^)]+[)]\s*$/, '$1');

		let meth;
		if (wikPos.toLowerCase() === 'first') {
			meth = 'unshift';
		} else {
			meth = 'push';
		}

		ret[meth](retargetDab(wikTarget, oldTarget, friendlyCurrentArticleName, titleToEdit));
	}

	ret.push(
		changeLinkTargetLink({
			newTarget: null,
			text: popupString('remove this link').split(' ').join('&nbsp;'),
			hint: popupString('remove all links to this disambig page from this article'),
			clickButton: getValueOf('popupDabsAutoClick'),
			oldTarget: oldTarget,
			summary: simplePrintf(getValueOf('popupRmDabLinkSummary'), [friendlyCurrentArticleName]),
			watch: getValueOf('popupWatchDisambiggedPages'),
			title: titleToEdit,
		})
	);
	return ret;
}

/**
 * Makes the links that replace a link to a disambiguation page.
 *
 * @param {string} data The wikitext of the disambiguation page
 * @param {Navpopup} navpop
 * @return {jQuery}
 */
function makeFixDab(data, navpop) {
	// grab title from parent popup if there is one; default exists in changeLinkTargetLink
	const titleToEdit = navpop.parentPopup && navpop.parentPopup.article.toString();
	const list = listLinks(data, navpop.originalArticle, titleToEdit);
	return $('<div>').append(
		'<hr>',
		popupString('Click to disambiguate this link to:'),
		'<br>',
		list.flatMap((link, index) => index === 0 ? [link] : [', ', link])
	).contents();
}

function makeFixDabs(wikiText, navpop) {
	if (
		getValueOf('popupFixDabs') &&
		isDisambig(wikiText, navpop.article) &&
		Title.fromURL(location.href).namespaceId() !== pg.nsSpecialId &&
		navpop.article.talkPage()
	) {
		setPopupHTML(makeFixDab(wikiText, navpop), 'popupFixDab', navpop.idNumber);
	}
}

function removeRedlinkLink(article) {
	return changeLinkTargetLink({
		newTarget: null,
		text: popupString('remove this link').split(' ').join('&nbsp;'),
		hint: popupString('remove all links to this page from this article'),
		clickButton: getValueOf('popupRedlinkAutoClick'),
		oldTarget: article.toString(),
		summary: simplePrintf(getValueOf('popupRedlinkSummary'), [article.toString()]),
	});
}
