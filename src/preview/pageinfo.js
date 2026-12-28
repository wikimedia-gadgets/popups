function popupFilterPageSize(data) {
	return formatBytes(data.length);
}

function popupFilterCountLinks(data) {
	const num = countLinks(data);
	return String(num) + '&nbsp;' + (num !== 1 ? popupString('wikiLinks') : popupString('wikiLink'));
}

function popupFilterCountImages(data) {
	const num = countImages(data);
	return String(num) + '&nbsp;' + (num !== 1 ? popupString('images') : popupString('image'));
}

function popupFilterCountCategories(data) {
	const num = countCategories(data);
	return (
		String(num) + '&nbsp;' + (num !== 1 ? popupString('categories') : popupString('category'))
	);
}

function popupFilterLastModified(data, download) {
	const lastmod = download.lastModified;
	const now = new Date();
	const age = now - lastmod;
	if (lastmod && getValueOf('popupLastModified')) {
		return tprintf('%s old', [formatAge(age)]).replace(/ /g, '&nbsp;');
	}
	return '';
}

function popupFilterWikibaseItem(data, download) {
	return download.wikibaseItem ?
		simplePrintf('<a href="%s">%s</a>', [
			download.wikibaseRepo.replace(/\$1/g, download.wikibaseItem),
			download.wikibaseItem,
		]) :
		'';
}

/**
 * A star if the page is on the user's watchlist.
 */
function popupFilterWatched(data, download) {
	return download.watched ?
		'<span class="popup_watched" title="' + pg.escapeQuotesHTML(popupString('watchedHint')) + '">&#9733;</span>' :
		'';
}

function formatAge(age) {
	// coerce into a number
	const ageMs = 0 + age;
	let remaining = ageMs;

	const seclen = 1000;
	const minlen = 60 * seclen;
	const hourlen = 60 * minlen;
	const daylen = 24 * hourlen;
	const weeklen = 7 * daylen;

	const numweeks = (remaining - (remaining % weeklen)) / weeklen;
	remaining = remaining - numweeks * weeklen;
	const sweeks = addunit(numweeks, 'week');
	const numdays = (remaining - (remaining % daylen)) / daylen;
	remaining = remaining - numdays * daylen;
	const sdays = addunit(numdays, 'day');
	const numhours = (remaining - (remaining % hourlen)) / hourlen;
	remaining = remaining - numhours * hourlen;
	const shours = addunit(numhours, 'hour');
	const nummins = (remaining - (remaining % minlen)) / minlen;
	remaining = remaining - nummins * minlen;
	const smins = addunit(nummins, 'minute');
	const numsecs = (remaining - (remaining % seclen)) / seclen;
	remaining = remaining - numsecs * seclen;
	const ssecs = addunit(numsecs, 'second');

	if (ageMs > 4 * weeklen) {
		return sweeks;
	}
	if (ageMs > weeklen) {
		return sweeks + ' ' + sdays;
	}
	if (ageMs > daylen) {
		return sdays + ' ' + shours;
	}
	if (ageMs > 6 * hourlen) {
		return shours;
	}
	if (ageMs > hourlen) {
		return shours + ' ' + smins;
	}
	if (ageMs > 10 * minlen) {
		return smins;
	}
	if (ageMs > minlen) {
		return smins + ' ' + ssecs;
	}
	return ssecs;
}

function addunit(num, str) {
	return String(num) + ' ' + (num !== 1 ? popupString(str + 's') : popupString(str));
}

function runPopupFilters(list, data, download) {
	const ret = [];
	for (const item of list) {
		// Users can also set filters by name, such as 'popupFilterPageSize'.
		const filter = typeof item === 'string' ? pg.fn[item] : item;
		if (typeof filter === 'function') {
			const result = filter(data, download, download.owner.article);
			if (result) {
				ret.push(result);
			}
		} else if (item) {
			mw.log.warn('Navigation popups: unknown filter in popupFilters or extraPopupFilters: ' + item);
		}
	}
	return ret;
}

function getPageInfo(data, download) {
	if (!data || data.length === 0) {
		return popupString('Empty page');
	}

	const popupFilters = getValueOf('popupFilters') || [];
	const extraPopupFilters = getValueOf('extraPopupFilters') || [];
	const pageInfoArray = runPopupFilters(popupFilters.concat(extraPopupFilters), data, download);

	let pageInfo = pageInfoArray.join(', ');
	if (pageInfo !== '') {
		pageInfo = upcaseFirst(pageInfo);
	}
	return pageInfo;
}

/**
 * this could be improved!
 */
function countLinks(wikiText) {
	return wikiText.split('[[').length - 1;
}

// if N = # matches, n = # brackets, then
// String.split(regex) intersperses the N+1 split elements
// with Nn other elements. So total length is
// L= N+1 + Nn = N(n+1)+1. So N=(L-1)/(n+1).

function countImages(wikiText) {
	return (wikiText.split(pg.re.image).length - 1) / (pg.re.imageBracketCount + 1);
}

function countCategories(wikiText) {
	return (wikiText.split(pg.re.category).length - 1) / (pg.re.categoryBracketCount + 1);
}

function popupFilterStubDetect(data, download, article) {
	const counts = stubCount(data, article);
	if (counts.real) {
		return popupString('stub');
	}
	if (counts.sect) {
		return popupString('section stub');
	}
	return '';
}

function popupFilterDisambigDetect(data, download, article) {
	if (!getValueOf('popupAllDabsStubs') && article.namespace()) {
		return '';
	}
	return isDisambig(data, article) ? popupString('disambig') : '';
}

function formatBytes(num) {
	return num > 949 ?
		Math.round(num / 100) / 10 + popupString('kB') :
		num + '&nbsp;' + popupString('bytes');
}
