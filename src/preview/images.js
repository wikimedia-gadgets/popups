	// load image of type Title.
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

		const url = imageInfoUrl(image, getValueOf('popupImageSizeLarge'));

		pendingNavpopTask(navpop);
		const callback = function (d) {
			completedNavpopTask(navpop);
			popupsInsertImage(navpop.idNumber, navpop, d);
		};
		const go = function () {
			getPageWithCaching(url, callback, navpop);
			return true;
		};
		if (navpop.visible || !getValueOf('popupLazyDownloads')) {
			go();
		} else {
			navpop.addHook(go, 'unhide', 'after', 'DOWNLOAD_IMAGE_QUERY_DATA');
		}
	}

	// Returns the API URL for getting information about an image, including a thumbnail that is at least as wide as the given width (in pixels), if the image is large enough.
	function imageInfoUrl(image, width) {
		let url = pg.wiki.apiwikibase + '?format=json&formatversion=2&action=query';
		url += '&prop=imageinfo&iiprop=url|mime&iiurlwidth=' + width;
		url += '&titles=' + image.urlString();
		return url;
	}

	function popupsInsertImage(id, navpop, download) {
		log('popupsInsertImage');
		let imagepage, imageinfo;
		try {
			const jsObj = getJsObj(download.data);
			imagepage = anyChild(jsObj.query.pages);
			if (typeof imagepage.imageinfo === 'undefined') {
				return;
			}
			imageinfo = imagepage.imageinfo[0];
		} catch (someError) {
			log('popupsInsertImage failed :(');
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

		const a = document.getElementById('popupImageLink' + id);
		if (a === null) {
			return null;
		}

		// Determine the action of the surrouding imagelink.
		switch (getValueOf('popupThumbAction')) {
			case 'imagepage':
				if (pg.current.article.namespaceId() !== pg.nsImageId) {
					a.href = imageinfo.descriptionurl;
					// FIXME: unreliable pg.idNumber
					popTipsSoonFn('popupImage' + id)();
					break;
				}
			/* falls through */
			case 'sizetoggle':
				a.onclick = function () {
					toggleSize(popupImage, new Title(imagepage.title), navpop);
				};
				a.title = popupString('Toggle image size');
				return;
			case 'linkfull':
				a.href = imageinfo.url;
				a.title = popupString('Open full-size image');
				return;
		}
	}

	// Toggles the image between inline small and navpop fullwidth.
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
			const imagepage = anyChild(getJsObj(download.data).query.pages);
			const imageinfo = imagepage.imageinfo && imagepage.imageinfo[0];
			if (imageinfo && imageinfo.thumburl) {
				img.src = imageinfo.thumburl;
			}
		}, navpop);
	}

	// Returns one title of an image from wikiText.
	function getValidImageFromWikiText(wikiText) {
		// nb in pg.re.image we're interested in the second bracketed expression
		// this may change if the regex changes :-(
		//var match=pg.re.image.exec(wikiText);
		let matched = null;
		let match;
		// strip html comments, used by evil bots :-(
		const t = removeMatchesUnless(
			wikiText,
			/(<!--[\s\S]*?-->)/,
			1,
			/^<!--[^[]*popup/i
		);

		while ((match = pg.re.image.exec(t))) {
			// now find a sane image name - exclude templates by seeking {
			const m = match[2] || match[6];
			if (m && isValidImageName(m)) {
				matched = m;
				break;
			}
		}
		pg.re.image.lastIndex = 0;
		if (!matched) {
			return null;
		}
		return mw.config.get('wgFormattedNamespaces')[pg.nsImageId] + ':' + upcaseFirst(matched);
	}

	function removeMatchesUnless(str, re1, parencount, re2) {
		const split = str.split(re1);
		const c = parencount + 1;
		for (let i = 0; i < split.length; ++i) {
			if (i % c === 0 || re2.test(split[i])) {
				continue;
			}
			split[i] = '';
		}
		return split.join('');
	}
