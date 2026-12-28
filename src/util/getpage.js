//////////////////////////////////////////////////
// Wiki-specific downloading
//

// Schematic for a getWiki call
//
//             getPageWithCaching
//                  |
//     false        |         true
// getPage<-[findPictureInCache]->-onComplete(a fake download)
//   \.
//   (async)->addPageToCache(download)->-onComplete(download)

// check cache to see if page exists

function getPageWithCaching(url, onComplete, owner) {
	log('getPageWithCaching, url=' + url);
	const i = findInPageCache(url);
	let download;
	if (i > -1) {
		download = fakeDownload(
			url,
			owner.idNumber,
			onComplete,
			pg.cache.pages[i].data,
			pg.cache.pages[i].lastModified,
			owner
		);
	} else {
		download = getPage(url, onComplete, owner);
		if (download && owner && owner.addDownload) {
			owner.addDownload(download);
			download.owner = owner;
		}
	}
}

function getPage(url, onComplete, owner) {
	log('getPage');
	const callback = function (download) {
		if (!download.aborted) {
			// Don't cache errors, so that hovering the link again retries the download.
			if (download.data && !download.data.error) {
				addPageToCache(download);
			}
			onComplete(download);
		}
	};
	return startDownload(url, owner.idNumber, callback);
}

function findInPageCache(url) {
	for (let i = 0; i < pg.cache.pages.length; ++i) {
		if (url === pg.cache.pages[i].url) {
			return i;
		}
	}
	return -1;
}

function addPageToCache(download) {
	log('addPageToCache ' + download.url);
	const page = {
		url: download.url,
		data: download.data,
		lastModified: download.lastModified,
	};
	return pg.cache.pages.push(page);
}
