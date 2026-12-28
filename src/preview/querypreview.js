function loadAPIPreview(queryType, article, navpop) {
	const art = new Title(article).urlString();
	let url = pg.wiki.apiwikibase + '?format=json&formatversion=2&action=query&';
	let htmlGenerator = function () {
		alert('invalid html generator');
	};
	let usernameart = '';
	switch (queryType) {
		case 'history':
			url +=
				'titles=' + art + '&prop=revisions&rvlimit=' + getValueOf('popupHistoryPreviewLimit');
			htmlGenerator = APIhistoryPreviewHTML;
			break;
		case 'category':
			url += 'list=categorymembers&cmtitle=' + art;
			htmlGenerator = APIcategoryPreviewHTML;
			break;
		case 'userinfo': {
			const username = new Title(article).userName();
			usernameart = encodeURIComponent(username);
			if (pg.re.ipUser.test(username)) {
				url += 'list=blocks&bkprop=range|restrictions|reason&bkip=' + usernameart;
			} else {
				url +=
					'list=users|usercontribs&usprop=blockinfo|groups|editcount|registration|gender&ususers=' +
					usernameart +
					'&meta=globaluserinfo&guiprop=groups|unattached&guiuser=' +
					usernameart +
					'&uclimit=1&ucprop=timestamp&ucuser=' +
					usernameart;
			}
			htmlGenerator = APIuserInfoPreviewHTML;
			break;
		}
		case 'contribs':
			usernameart = encodeURIComponent(new Title(article).userName());
			url +=
				'list=usercontribs&ucuser=' +
				usernameart +
				'&uclimit=' +
				getValueOf('popupContribsPreviewLimit');
			htmlGenerator = APIcontribsPreviewHTML;
			break;
		case 'imagepagepreview': {
			let trail = '';
			if (getValueOf('popupImageLinks')) {
				trail = '&list=imageusage&iutitle=' + art;
			}
			url += 'titles=' + art + '&prop=revisions|imageinfo&rvslots=main&rvprop=content&iiprop=size' + trail;
			htmlGenerator = APIimagepagePreviewHTML;
			break;
		}
		case 'backlinks':
			url += 'list=backlinks&bltitle=' + art;
			htmlGenerator = APIbacklinksPreviewHTML;
			break;
		case 'revision':
			if (article.oldid) {
				url += 'revids=' + article.oldid;
			} else {
				url += 'titles=' + article.removeAnchor().urlString();
			}
			url +=
				'&prop=revisions|pageprops|info|images|categories&meta=wikibase&rvslots=main&rvprop=ids|timestamp|flags|comment|user|content&cllimit=max&imlimit=max';
			htmlGenerator = APIrevisionPreviewHTML;
			break;
	}
	pendingNavpopTask(navpop);
	const callback = function (download) {
		log('callback of API functions was hit');
		if (queryType === 'userinfo') {
			// We need to do another API request
			fetchUserGroupNames(download.data).then(() => {
				showAPIPreview(queryType, htmlGenerator(article, download, navpop), navpop.idNumber, navpop, download);
			});
			return;
		}
		showAPIPreview(queryType, htmlGenerator(article, download, navpop), navpop.idNumber, navpop, download);
	};
	const downloadQueryData = function () {
		getPageWithCaching(url, callback, navpop);
		return true;
	};

	if (navpop.visible || !getValueOf('popupLazyDownloads')) {
		downloadQueryData();
	} else {
		navpop.addHook(downloadQueryData, 'unhide', 'before', 'DOWNLOAD_' + queryType + '_QUERY_DATA');
	}
}

function linkList(list) {
	list.sort((x, y) => x === y ? 0 : x < y ? -1 : 1);
	const buf = [];
	for (let i = 0; i < list.length; ++i) {
		buf.push(
			wikiLink({
				article: new Title(list[i]),
				text: list[i].split(' ').join('&nbsp;'),
				action: 'view',
			})
		);
	}
	return buf.join(', ');
}

function getTimeOffset() {
	const timeCorrection = mw.user.options.get('timecorrection');

	if (timeCorrection) {
		if (timeCorrection.includes('|')) {
			// New format
			return parseInt(timeCorrection.split('|')[1], 10);
		}
	}
	return 0;
}

function getTimeZone() {
	if (!pg.user.timeZone) {
		const timeCorrection = mw.user.options.get('timecorrection');
		pg.user.timeZone = 'UTC';

		if (timeCorrection) {
			const tzComponents = timeCorrection.split('|');
			if (tzComponents.length === 3 && tzComponents[0] === 'ZoneInfo') {
				pg.user.timeZone = tzComponents[2];
			} else {
				errlog('Unexpected timezone information: ' + timeCorrection);
			}
		}
	}
	return pg.user.timeZone;
}

/**
 * Should we use an offset or can we use proper timezones
 */
function useTimeOffset() {
	const timeCorrection = mw.user.options.get('timecorrection');
	if (timeCorrection && !timeCorrection.includes('ZoneInfo|')) {
		// System| Default system time, default for users who didn't configure timezone
		// Offset| Manual defined offset by user
		return true;
	}
	return false;
}

/**
 * Array of locales for the purpose of javascript locale based formatting
 * Filters down to those supported by the browser. Empty [] === System's default locale
 */
function getLocales() {
	if (!pg.user.locales) {
		let userLanguage = document.querySelector('html').getAttribute('lang'); // make sure we have HTML locale
		if (getValueOf('popupLocale')) {
			userLanguage = getValueOf('popupLocale');
		} else if (userLanguage === 'en') {
			// en.wp tends to treat this as international english / unspecified
			// but we have more specific settings in user options
			if (getMWDateFormat() === 'mdy') {
				userLanguage = 'en-US';
			} else {
				userLanguage = 'en-GB';
			}
		}
		pg.user.locales = Intl.DateTimeFormat.supportedLocalesOf([userLanguage, navigator.language]);
	}
	return pg.user.locales;
}

/**
 * Retrieve configured MW date format for this user
 * These can be
 * default
 * dmy: time, dmy
 * mdy: time, mdy
 * ymd: time, ymd
 * dmyt: dmy, time
 * dmyts: dmy, time + seconds
 * ISO 8601: YYYY-MM-DDThh:mm:ss (local time)
 *
 * This isn't too useful for us, as JS doesn't have formatters to match these private specifiers
 */
function getMWDateFormat() {
	return mw.user.options.get('date');
}

/**
 * Creates a HTML table that's shown in the history and user-contribs popups.
 *
 * @param {Title} article
 * @param {Object[]} edits - a list of revisions, returned from the API
 * @param {boolean} reallyContribs - true only if we're displaying user contributions
 */
function editPreviewTable(article, edits, reallyContribs) {
	let html = ['<table>'];
	let day = null;
	let curart = article;
	let page = null;

	let makeFirstColumnLinks;
	if (reallyContribs) {
		// We're showing user contributions, so make (diff | hist) links
		makeFirstColumnLinks = function (currentRevision) {
			let result = '(';
			result +=
				'<a href="' +
				pg.wiki.titlebase +
				new Title(currentRevision.title).urlString() +
				'&diff=prev' +
				'&oldid=' +
				currentRevision.revid +
				'">' +
				popupString('diff') +
				'</a>';
			result += '&nbsp;|&nbsp;';
			result +=
				'<a href="' +
				pg.wiki.titlebase +
				new Title(currentRevision.title).urlString() +
				'&action=history">' +
				popupString('hist') +
				'</a>';
			result += ')';
			return result;
		};
	} else {
		// It's a regular history page, so make (cur | last) links
		const firstRevid = edits[0].revid;
		makeFirstColumnLinks = function (currentRevision) {
			let result = '(';
			result +=
				'<a href="' +
				pg.wiki.titlebase +
				new Title(curart).urlString() +
				'&diff=' +
				firstRevid +
				'&oldid=' +
				currentRevision.revid +
				'">' +
				popupString('cur') +
				'</a>';
			result += '&nbsp;|&nbsp;';
			result +=
				'<a href="' +
				pg.wiki.titlebase +
				new Title(curart).urlString() +
				'&diff=prev&oldid=' +
				currentRevision.revid +
				'">' +
				popupString('last') +
				'</a>';
			result += ')';
			return result;
		};
	}

	for (let i = 0; i < edits.length; ++i) {
		if (reallyContribs) {
			page = edits[i].title;
			curart = new Title(page);
		}
		const minor = edits[i].minor ? '<b>m </b>' : '';
		const editDate = new Date(edits[i].timestamp);
		let thisDay = formattedDate(editDate);
		const thisTime = formattedTime(editDate);
		if (thisDay === day) {
			thisDay = '';
		} else {
			day = thisDay;
		}
		if (thisDay) {
			html.push(
				'<tr><td colspan=3><span class="popup_history_date">' + thisDay + '</span></td></tr>'
			);
		}
		html.push('<tr class="popup_history_row_' + (i % 2 ? 'odd' : 'even') + '">');
		html.push('<td>' + makeFirstColumnLinks(edits[i]) + '</td>');
		html.push(
			'<td>' +
				'<a href="' +
				pg.wiki.titlebase +
				new Title(curart).urlString() +
				'&oldid=' +
				edits[i].revid +
				'">' +
				thisTime +
				'</a></td>'
		);
		let col3url = '',
			col3txt = '';
		if (!reallyContribs) {
			const user = edits[i].user;
			if (!edits[i].userhidden) {
				if (pg.re.ipUser.test(user)) {
					col3url =
						pg.wiki.titlebase +
						mw.config.get('wgFormattedNamespaces')[pg.nsSpecialId] +
						':Contributions&target=' +
						new Title(user).urlString();
				} else {
					col3url =
						pg.wiki.titlebase +
						mw.config.get('wgFormattedNamespaces')[pg.nsUserId] +
						':' +
						new Title(user).urlString();
				}
				col3txt = pg.escapeQuotesHTML(user);
			} else {
				col3url = getValueOf('popupRevDelUrl');
				col3txt = pg.escapeQuotesHTML(popupString('revdel'));
			}
		} else {
			col3url = pg.wiki.titlebase + curart.urlString();
			col3txt = pg.escapeQuotesHTML(page);
		}
		html.push(
			'<td>' +
				(reallyContribs ? minor : '') +
				'<a href="' +
				col3url +
				'">' +
				col3txt +
				'</a></td>'
		);
		let comment = '';
		const rawComment = edits[i].comment || ( typeof edits[i].slots !== 'undefined' ? edits[i].slots.main.content : null );
		if (rawComment) {
			comment = new Previewmaker(rawComment, new Title(curart).toUrl()).editSummaryPreview();
			// Administrators can see hidden edit summaries. Strike them out, like MediaWiki does, so that it's clear that other people can't see them.
			if (edits[i].commenthidden) {
				comment = '<s class="history-deleted">' + comment + '</s>';
			}
		} else if (edits[i].commenthidden) {
			comment = popupString('revdel');
		}
		html.push('<td>' + (!reallyContribs ? minor : '') + comment + '</td>');
		html.push('</tr>');
		html = [html.join('')];
	}
	html.push('</table>');
	return html.join('');
}

function adjustDate(date, offset) {
	// offset is in minutes
	const offsetMs = offset * 60 * 1000;
	return new Date(Number(date) + offsetMs);
}

/**
 * This relies on the Date parser understanding en-US dates,
 * which is pretty safe assumption, but not perfect.
 */
function convertTimeZone(date, timeZone) {
	return new Date(date.toLocaleString('en-US', { timeZone: timeZone }));
}

function formattedDateTime(date) {
	// fallback for users who have a time offset instead of a time zone
	if (useTimeOffset()) {
		return formattedDate(date) + ' ' + formattedTime(date);
	}

	if (getMWDateFormat() === 'ISO 8601') {
		const localDate = convertTimeZone(date, getTimeZone());
		return (
			[localDate.getFullYear(), localDate.getMonth() + 1, localDate.getDate()].map((number) => zeroFill(number)).join('-') +
			'T' +
			[localDate.getHours(), localDate.getMinutes(), localDate.getSeconds()].map((number) => zeroFill(number)).join(':')
		);
	}

	const options = getValueOf('popupDateTimeFormatterOptions');
	options.timeZone = getTimeZone();
	return date.toLocaleString(getLocales(), options);
}

function formattedDate(date) {
	// fallback for users who have a time offset instead of a time zone
	if (useTimeOffset()) {
		// we adjust the UTC time, so we print the adjusted UTC, but not really UTC values
		const localDate = adjustDate(date, getTimeOffset());
		return [localDate.getUTCFullYear(), localDate.getUTCMonth() + 1, localDate.getUTCDate()].map((number) => zeroFill(number)).join('-');
	}

	if (getMWDateFormat() === 'ISO 8601') {
		const localDate = convertTimeZone(date, getTimeZone());
		return [localDate.getFullYear(), localDate.getMonth() + 1, localDate.getDate()].map((number) => zeroFill(number)).join('-');
	}

	const options = getValueOf('popupDateFormatterOptions');
	options.timeZone = getTimeZone();
	return date.toLocaleDateString(getLocales(), options);
}

function formattedTime(date) {
	// fallback for users who have a time offset instead of a time zone
	if (useTimeOffset()) {
		// we adjust the UTC time, so we print the adjusted UTC, but not really UTC values
		const localDate = adjustDate(date, getTimeOffset());
		return [localDate.getUTCHours(), localDate.getUTCMinutes(), localDate.getUTCSeconds()].map((number) => zeroFill(number)).join(':');
	}

	if (getMWDateFormat() === 'ISO 8601') {
		const localDate = convertTimeZone(date, getTimeZone());
		return [localDate.getHours(), localDate.getMinutes(), localDate.getSeconds()].map((number) => zeroFill(number)).join(':');
	}

	const options = getValueOf('popupTimeFormatterOptions');
	options.timeZone = getTimeZone();
	return date.toLocaleTimeString(getLocales(), options);
}

/**
 * Get the proper groupnames for the technicalgroups
 */
function fetchUserGroupNames(userinfoResponse) {
	const queryObj = getJsObj(userinfoResponse).query;
	const user = anyChild(queryObj.users);
	const messages = [];
	// There is no user for IP addresses, because that API request doesn't include list=users.
	if (user && user.groups) {
		user.groups.forEach((groupName) => {
			if (!['*', 'user', 'autoconfirmed', 'extendedconfirmed', 'oathauth-twofactorauth'].includes(groupName)) {
				messages.push('group-' + groupName + '-member');
			}
		});
	}
	if (queryObj.globaluserinfo && queryObj.globaluserinfo.groups) {
		queryObj.globaluserinfo.groups.forEach((groupName) => {
			messages.push('group-' + groupName + '-member');
		});
	}
	return getMwApi().loadMessagesIfMissing(messages);
}

function showAPIPreview(queryType, html, id, navpop, download) {
	// DJ: done
	let target = 'popupPreview';
	completedNavpopTask(navpop);

	switch (queryType) {
		case 'imagelinks':
		case 'category':
			target = 'popupPostPreview';
			break;
		case 'userinfo':
			target = 'popupUserData';
			break;
		case 'revision':
			insertPreview(download);
			return;
	}
	setPopupTipsAndHTML(html, target, id);
}

/**
 * Says that a page doesn't exist, with a link to its deletion log, in case it was deleted.
 *
 * @param {Title} article
 * @return {string} HTML
 */
function missingPageHTML(article) {
	return (
		'<hr />' +
		popupString('This page does not exist') +
		' (' +
		navlinkStringToHTML('<<deletelog|deletion log>>', article, {}) +
		')'
	);
}

/**
 * Checks if the API says that a page doesn't exist. Some pages that don't exist are "known", such as MediaWiki: pages with a default message, or files on Commons, so they aren't redlinks.
 *
 * @param {Object} page A page from the API's query.pages
 * @return {boolean}
 */
function isMissingPage(page) {
	return !!(page && page.missing && !page.known && page.imagerepository !== 'shared');
}

function APIrevisionPreviewHTML(article, download, navpop) {
	try {
		const jsObj = getJsObj(download.data);
		const page = anyChild(jsObj.query.pages);
		if (page.missing) {
			// TODO we need to fix this proper later on
			download.owner = null;
			if (isMissingPage(page)) {
				setPopupHTML(missingPageHTML(article), 'popupPreview', navpop.idNumber);
			}
			return;
		}
		const content =
			page && page.revisions && page.revisions[0] &&
			page.revisions[0].slots && page.revisions[0].slots.main &&
			page.revisions[0].slots.main.contentmodel === 'wikitext' ?
				page.revisions[0].slots.main.content :
				null;
		if (typeof content !== 'string') {
			// The page isn't wikitext, or its text is hidden. Don't show a preview, because download.data is still the JSON of the API response.
			download.owner = null;
			return;
		}
		download.data = content;
		download.lastModified = new Date(page.revisions[0].timestamp);
		if (page.pageprops.wikibase_item) {
			download.wikibaseItem = page.pageprops.wikibase_item;
			download.wikibaseRepo = jsObj.query.wikibase.repo.url.base +
									jsObj.query.wikibase.repo.url.articlepath;
		}
	} catch (someError) {
		return popupString('Revision preview failed');
	}
}

function APIbacklinksPreviewHTML(article, download) {
	try {
		const jsObj = getJsObj(download.data);
		const list = jsObj.query.backlinks;

		let html = [];
		if (!list) {
			return popupString('No backlinks found');
		}
		for (let i = 0; i < list.length; i++) {
			const t = new Title(list[i].title);
			html.push(
				'<a href="' + pg.wiki.titlebase + t.urlString() + '">' + entify(t.toString()) + '</a>'
			);
		}
		html = html.join(', ');
		if (jsObj.continue && jsObj.continue.blcontinue) {
			html += popupString(' and more');
		}
		return html;
	} catch (someError) {
		return 'backlinksPreviewHTML went wonky';
	}
}

pg.fn.APIsharedImagePagePreviewHTML = function APIsharedImagePagePreviewHTML(obj) {
	log('APIsharedImagePagePreviewHTML');
	const popupid = obj.requestid;
	if (obj.query && obj.query.pages) {
		const page = anyChild(obj.query.pages);
		const content =
			page && page.revisions && page.revisions[0] &&
			page.revisions[0].slots && page.revisions[0].slots.main &&
			page.revisions[0].slots.main.contentmodel === 'wikitext' ?
				page.revisions[0].slots.main.content :
				null;
		if (
			typeof content === 'string' &&
			pg &&
			pg.current &&
			pg.current.link &&
			pg.current.link.navpopup
		) {
			/* Not entirely safe, but the best we can do */
			const previewmaker = prepPreviewmaker(
				content,
				pg.current.link.navpopup.article,
				pg.current.link.navpopup
			);
			previewmaker.makePreview();
			setPopupHTML(previewmaker.html, 'popupSecondPreview', popupid);
		}
	}
};

/**
 * The resolution and size of a file, such as "1024 × 768 pixels, 1.2MB".
 *
 * @param {Object} page A page from the API's query.pages, with imageinfo
 * @return {string} HTML, or an empty string if there is no information
 */
function fileInfoHTML(page) {
	const info = page && page.imageinfo && page.imageinfo[0];
	if (!info) {
		return '';
	}
	const parts = [];
	// Audio files have no width or height.
	if (info.width && info.height) {
		parts.push(tprintf('%s × %s pixels', [info.width, info.height]));
	}
	if (info.size) {
		parts.push(formatBytes(info.size));
	}
	return parts.join(', ');
}

function APIimagepagePreviewHTML(article, download, navpop) {
	try {
		const jsObj = getJsObj(download.data);
		const page = anyChild(jsObj.query.pages);
		const content =
			page && page.revisions && page.revisions[0] &&
			page.revisions[0].slots && page.revisions[0].slots.main &&
			page.revisions[0].slots.main.contentmodel === 'wikitext' ?
				page.revisions[0].slots.main.content :
				null;
		let ret = '';
		let alt = '';
		try {
			alt = navpop.parentAnchor.childNodes[0].alt;
		} catch (e) {}
		if (alt) {
			ret = ret + '<hr /><b>' + popupString('Alt text:') + '</b> ' + pg.escapeQuotesHTML(alt);
		}
		const fileInfo = fileInfoHTML(page);
		if (fileInfo) {
			ret += '<hr />' + fileInfo;
		}
		if (isMissingPage(page)) {
			ret += missingPageHTML(article);
		}
		if (typeof content === 'string') {
			const previewmaker = prepPreviewmaker(content, article, navpop);
			previewmaker.makePreview();
			if (previewmaker.html) {
				ret += '<hr />' + previewmaker.html;
			}
			if (getValueOf('popupSummaryData')) {
				const info = getPageInfo(content, download);
				log(info);
				setPopupTrailer(info, navpop.idNumber);
			}
		}
		if (page && page.imagerepository === 'shared') {
			const art = new Title(article);
			const encart = encodeURIComponent('File:' + art.stripNamespace());
			const sharedUrl =
				pg.wiki.apicommonsbase +
				'?format=json&formatversion=2' +
				'&callback=pg.fn.APIsharedImagePagePreviewHTML' +
				'&requestid=' +
				navpop.idNumber +
				'&action=query&prop=revisions&rvslots=main&rvprop=content&titles=' +
				encart;

			ret =
				ret +
				'<hr />' +
				popupString('Image from Commons') +
				': <a href="' +
				pg.wiki.commonsbase +
				'?title=' +
				encart +
				'">' +
				popupString('Description page') +
				'</a>';
			mw.loader.load(sharedUrl);
		}
		showAPIPreview(
			'imagelinks',
			APIimagelinksPreviewHTML(article, download),
			navpop.idNumber,
			download
		);
		return ret;
	} catch (someError) {
		return popupString('API imagepage preview failed');
	}
}

function APIimagelinksPreviewHTML(article, download) {
	try {
		const jsobj = getJsObj(download.data);
		const list = jsobj.query.imageusage;
		if (list) {
			const ret = [];
			for (let i = 0; i < list.length; i++) {
				ret.push(list[i].title);
			}
			if (ret.length === 0) {
				return popupString('No image links found');
			}
			return '<h2>' + popupString('File links') + '</h2>' + linkList(ret);
		} else {
			return popupString('No image links found');
		}
	} catch (someError) {
		return popupString('Image links preview generation failed');
	}
}

function APIcategoryPreviewHTML(article, download) {
	try {
		const jsobj = getJsObj(download.data);
		const list = jsobj.query.categorymembers;
		let ret = [];
		for (let p = 0; p < list.length; p++) {
			ret.push(list[p].title);
		}
		if (ret.length === 0) {
			return popupString('Empty category');
		}
		ret = '<h2>' + tprintf('Category members (%s shown)', [ret.length]) + '</h2>' + linkList(ret);
		if (jsobj.continue && jsobj.continue.cmcontinue) {
			ret += popupString(' and more');
		}
		return ret;
	} catch (someError) {
		return popupString('Category preview failed');
	}
}

function APIuserInfoPreviewHTML(article, download) {
	let ret = [];
	let queryobj = {};
	try {
		queryobj = getJsObj(download.data).query;
	} catch (someError) {
		return popupString('Userinfo preview failed');
	}

	const user = anyChild(queryobj.users);
	if (user) {
		const globaluserinfo = queryobj.globaluserinfo;
		if (user.invalid) {
			ret.push(popupString('Invalid or IP user'));
		} else if (user.missing) {
			ret.push(popupString('Not a registered username'));
		}
		// Don't check blockedby here, because it's an empty string if the user has multiple blocks.
		if (user.blockpartial !== undefined) {
			// If there are multiple blocks, blockpartial is only true if all of them are partial.
			let blockStatus = popupString(user.blockpartial ? 'Has blocks' : 'BLOCKED');
			if (user.blockcomponents) {
				blockStatus += popupString(' (multiple blocks)');
			}
			const blockReasons = user.blockcomponents ?
				user.blockcomponents.map((block) => block.blockreason) :
				[user.blockreason];
			ret.push('<b>' + blockStatus + '</b>' + blockReasonHTML(blockReasons));
		}
		if (globaluserinfo && ('locked' in globaluserinfo || 'hidden' in globaluserinfo)) {
			let lockedSulAccountIsAttachedToThis = true;
			for (let i = 0; globaluserinfo.unattached && i < globaluserinfo.unattached.length; i++) {
				if (globaluserinfo.unattached[i].wiki === mw.config.get('wgDBname')) {
					lockedSulAccountIsAttachedToThis = false;
					break;
				}
			}
			if (lockedSulAccountIsAttachedToThis) {
				if ('locked' in globaluserinfo) {
					ret.push('<b><i>' + popupString('LOCKED') + '</i></b>');
				}
				if ('hidden' in globaluserinfo) {
					ret.push('<b><i>' + popupString('HIDDEN') + '</i></b>');
				}
			}
		}
		if (getValueOf('popupShowGender') && user.gender) {
			switch (user.gender) {
				case 'male':
					ret.push(popupString('he/him') + ' · ');
					break;
				case 'female':
					ret.push(popupString('she/her') + ' · ');
					break;
			}
		}
		if (user.groups) {
			user.groups.forEach((groupName) => {
				if (!['*', 'user', 'autoconfirmed', 'extendedconfirmed', 'oathauth-twofactorauth'].includes(groupName)) {
					ret.push(
						// What to call a member of this user group, for example:
						// * group-bot-member
						// * group-bureaucrat-member
						// * group-sysop-member
						pg.escapeQuotesHTML(mw.message('group-' + groupName + '-member', user.gender).text())
					);
				}
			});
		}
		if (globaluserinfo && globaluserinfo.groups) {
			globaluserinfo.groups.forEach((groupName) => {
				ret.push(
					'<i>' +
						pg.escapeQuotesHTML(
							// What to call a member of this global group, for example:
							// * group-global-rollbacker-member
							// * group-global-sysop-member
							// * group-steward-member
							mw.message('group-' + groupName + '-member', user.gender).text()
						) +
						'</i>'
				);
			});
		}
		if (user.registration) {
			ret.push(
				pg.escapeQuotesHTML(
					(user.editcount ? user.editcount : '0') +
						popupString(' edits since: ') +
						(user.registration ? formattedDate(new Date(user.registration)) : '')
				)
			);
		}
	}

	if (queryobj.usercontribs && queryobj.usercontribs.length) {
		ret.push(
			popupString('last edit on ') + formattedDate(new Date(queryobj.usercontribs[0].timestamp))
		);
	}

	if (queryobj.blocks) {
		ret.push(popupString('IP user')); // we only request list=blocks for IPs
		for (let l = 0; l < queryobj.blocks.length; l++) {
			let rbstr =
				queryobj.blocks[l].rangestart === queryobj.blocks[l].rangeend ? 'BLOCK' : 'RANGEBLOCK';
			rbstr = !Array.isArray(queryobj.blocks[l].restrictions) ?
				'Has ' + rbstr.toLowerCase() + 's' :
				rbstr + 'ED';
			ret.push('<b>' + popupString(rbstr) + '</b>' + blockReasonHTML([queryobj.blocks[l].reason]));
		}
	}

	// if any element of ret ends with ' · ', merge it with the next element to avoid
	// the .join(', ') call inserting a comma after it
	for (let m = 0; m < ret.length - 1; m++) {
		if (ret[m].length > 3 && ret[m].slice(ret[m].length - 3) === ' · ') {
			ret[m] = ret[m] + ret[m + 1];
			ret.splice(m + 1, 1); // delete element at index m+1
			m--;
		}
	}

	ret = '<hr />' + ret.join(', ');
	return ret;
}

/**
 * Makes the text that goes after "BLOCKED" in a user's popup, such as " (Vandalism)". The reasons are wikitext, so links in them become HTML links.
 *
 * @param {Array<string|undefined>} reasons The reason of each block
 * @return {string} HTML, or an empty string if there are no reasons or the popupShowBlockReason option is off
 */
function blockReasonHTML(reasons) {
	if (!getValueOf('popupShowBlockReason')) {
		return '';
	}
	reasons = reasons.filter(Boolean);
	if (!reasons.length) {
		return '';
	}
	return (
		' (' +
		reasons.map((reason) => new Previewmaker(reason).esWiki2HtmlPart(reason)).join('; ') +
		')'
	);
}

function APIcontribsPreviewHTML(article, download, navpop) {
	return APIhistoryPreviewHTML(article, download, navpop, true);
}

function APIhistoryPreviewHTML(article, download, navpop, reallyContribs) {
	try {
		const jsobj = getJsObj(download.data);
		let edits = [];
		if (reallyContribs) {
			edits = jsobj.query.usercontribs;
		} else {
			edits = anyChild(jsobj.query.pages).revisions;
		}

		const ret = editPreviewTable(article, edits, reallyContribs);
		return ret;
	} catch (someError) {
		return popupString('History preview failed');
	}
}
