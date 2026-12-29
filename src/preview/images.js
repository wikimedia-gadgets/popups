/**
 * load image of type Title.
 */
function loadImage(image, navpop) {
	if (typeof image.stripNamespace !== 'function') {
		alert('loadImages bad');
	}
	// API call to retrieve image info.

	if (!getValueOf('popupImages')) {
		return;
	}
	if (!isValidImageName(image)) {
		return false;
	}

	// The page that the image is shown for. MediaWiki:Bad image list can allow an image on some pages.
	const context = navpop.redirTarget || navpop.originalArticle || navpop.article;
	// The list doesn't apply to a file's own page, so a popup for a file always shows it.
	const checkBadFile = !context || context.namespaceId() !== pg.nsImageId;
	const url = imageInfoUrl(image, getValueOf('popupImageSizeLarge'), checkBadFile ? context : null);

	pendingNavpopTask(navpop);
	const callback = function (download) {
		completedNavpopTask(navpop);
		popupsInsertImage(navpop.idNumber, navpop, download, checkBadFile);
	};
	const downloadImageInfo = function () {
		getPageWithCaching(url, callback, navpop);
		return true;
	};
	if (navpop.visible || !getValueOf('popupLazyDownloads')) {
		downloadImageInfo();
	} else {
		navpop.addHook(downloadImageInfo, 'unhide', 'after', 'DOWNLOAD_IMAGE_QUERY_DATA');
	}
}

/**
 * Returns the API URL for getting information about an image, including a thumbnail that is at least as wide as the given width (in pixels), if the image is large enough.
 *
 * @param {Title} image
 * @param {number} width
 * @param {Title|null} [badFileContext] If given, also ask if the image is on MediaWiki:Bad image list for this page.
 * @return {string}
 */
function imageInfoUrl(image, width, badFileContext) {
	let url = pg.wiki.apiwikibase + '?format=json&formatversion=2&action=query';
	url += '&prop=imageinfo&iiprop=url|mime|badfile&iiurlwidth=' + width;
	if (badFileContext) {
		url += '&iibadfilecontexttitle=' + badFileContext.urlString({ omitAnchor: true });
	}
	url += '&titles=' + image.urlString();
	return url;
}

function popupsInsertImage(id, navpop, download, checkBadFile) {
	log('popupsInsertImage');
	let imagepage, imageinfo;
	try {
		const jsObject = getJsObject(download.data);
		imagepage = anyChild(jsObject.query.pages);
		if (typeof imagepage.imageinfo === 'undefined') {
			return;
		}
		imageinfo = imagepage.imageinfo[0];
	} catch (someError) {
		log('popupsInsertImage failed :(');
		return;
	}
	if (checkBadFile && imageinfo.badfile) {
		log('popupsInsertImage: not showing ' + imagepage.title + ', which is on MediaWiki:Bad image list');
		return;
	}

	const popupImage = document.getElementById('popupImg' + id);
	if (!popupImage) {
		log('could not find insertion point for image');
		return;
	}

	popupImage.width = getValueOf('popupImageSize');
	popupImage.style.display = 'inline';

	// Set the source for the image.
	if (imageinfo.thumburl) {
		popupImage.src = imageinfo.thumburl;
	} else if (imageinfo.mime.indexOf('image') === 0) {
		popupImage.src = imageinfo.url;
		log('a thumb could not be found, using original image');
	} else {
		log("fullsize imagethumb, but not sure if it's an image");
	}

	const anchor = document.getElementById('popupImageLink' + id);
	if (anchor === null) {
		return null;
	}

	// Determine the action of the surrouding imagelink.
	switch (getValueOf('popupThumbAction')) {
		case 'imagepage':
			if (pg.current.article.namespaceId() !== pg.nsImageId) {
				anchor.href = imageinfo.descriptionurl;
				// FIXME: unreliable pg.idNumber
				popTipsSoonFn('popupImage' + id)();
				break;
			}
		/* falls through */
		case 'sizetoggle':
			anchor.onclick = function () {
				toggleSize(popupImage, new Title(imagepage.title), navpop);
			};
			anchor.title = popupString('Toggle image size');
			return;
		case 'linkfull':
			anchor.href = imageinfo.url;
			anchor.title = popupString('Open full-size image');
			return;
	}
}

/**
 * Toggles the image between inline small and navpop fullwidth.
 */
function toggleSize(img, image, navpop) {
	if (img.style.width) {
		img.style.width = '';
		img.style.paddingBottom = '';
		return;
	}
	img.style.width = '100%';
	img.style.paddingBottom = '0.5em';

	// The thumbnail that is already there would be blurry at this size, so replace it with a larger one.
	const width = Math.ceil(img.offsetWidth * (window.devicePixelRatio || 1));
	if (width <= getValueOf('popupImageSizeLarge')) {
		return;
	}
	getPageWithCaching(imageInfoUrl(image, width), (download) => {
		const imagepage = anyChild(getJsObject(download.data).query.pages);
		const imageinfo = imagepage.imageinfo && imagepage.imageinfo[0];
		if (imageinfo && imageinfo.thumburl) {
			img.src = imageinfo.thumburl;
		}
	}, navpop);
}

/**
 * Returns one title of an image from wikiText.
 */
function getValidImageFromWikiText(wikiText) {
	// nb in pg.re.image we're interested in the second bracketed expression
	// this may change if the regex changes :-(
	let matched = null;
	let match;
	// strip html comments, used by evil bots :-(
	const withoutComments = removeMatchesUnless(
		wikiText,
		/(<!--[\s\S]*?-->)/,
		1,
		/^<!--[^[]*popup/i
	);

	while ((match = pg.re.image.exec(withoutComments))) {
		// now find a sane image name - exclude templates by seeking {
		const imageName = match[2] || match[6];
		if (imageName && isValidImageName(imageName)) {
			matched = imageName;
			break;
		}
	}
	pg.re.image.lastIndex = 0;
	if (!matched) {
		return null;
	}
	return mw.config.get('wgFormattedNamespaces')[pg.nsImageId] + ':' + upcaseFirst(matched);
}

function removeMatchesUnless(text, removeRegex, parencount, keepRegex) {
	const split = text.split(removeRegex);
	const step = parencount + 1;
	for (let i = 0; i < split.length; ++i) {
		if (i % step === 0 || keepRegex.test(split[i])) {
			continue;
		}
		split[i] = '';
	}
	return split.join('');
}
