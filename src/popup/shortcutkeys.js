/**
 * Browsers don't send keypress events for the Escape key, so this is a separate handler for keydown.
 */
function popupHandleEscape(evt) {
	if (evt.key === 'Escape' && pg.current.link && pg.current.link.navpopup) {
		killPopup();
	}
}

function popupHandleKeypress(evt) {
	const keyCode = window.event ? window.event.keyCode : evt.keyCode ? evt.keyCode : evt.which;
	if (!keyCode || !pg.current.link || !pg.current.link.navpopup) {
		return;
	}

	const letter = String.fromCharCode(keyCode);
	const links = pg.current.link.navpopup.mainDiv.getElementsByTagName('A');
	let startLink = 0;
	let i, j;

	if (popupHandleKeypress.lastPopupLinkSelected) {
		for (i = 0; i < links.length; ++i) {
			if (links[i] === popupHandleKeypress.lastPopupLinkSelected) {
				startLink = i;
			}
		}
	}
	for (j = 0; j < links.length; ++j) {
		i = (startLink + j + 1) % links.length;
		if (links[i].getAttribute('popupkey') === letter) {
			if (evt && evt.preventDefault) {
				evt.preventDefault();
			}
			links[i].focus();
			popupHandleKeypress.lastPopupLinkSelected = links[i];
			return false; // swallow keypress
		}
	}

	// pass keypress on
	if (document.oldPopupOnkeypress) {
		return document.oldPopupOnkeypress(evt);
	}
	return true;
}

function addPopupShortcuts() {
	if (document.onkeypress !== popupHandleKeypress) {
		document.oldPopupOnkeypress = document.onkeypress;
	}
	document.onkeypress = popupHandleKeypress;
	document.addEventListener('keydown', popupHandleEscape);
}

function rmPopupShortcuts() {
	popupHandleKeypress.lastPopupLinkSelected = null;
	document.removeEventListener('keydown', popupHandleEscape);
	try {
		if (document.oldPopupOnkeypress && document.oldPopupOnkeypress === popupHandleKeypress) {
			// panic
			document.onkeypress = null;
			return;
		}
		document.onkeypress = document.oldPopupOnkeypress;
	} catch (nasties) {
		/* IE goes here */
	}
}

/**
 * Gives a link a shortcut key, and adds the key to its tooltip.
 *
 * @param {HTMLAnchorElement} link
 * @param {string} key
 * @return {HTMLAnchorElement} The same link
 */
function addPopupShortcut(link, key) {
	if (!getValueOf('popupShortcutKeys')) {
		return link;
	}
	link.setAttribute('popupkey', key);
	link.title += ' [' + (key === ' ' ? popupString('spacebar') : key) + ']';
	return link;
}
