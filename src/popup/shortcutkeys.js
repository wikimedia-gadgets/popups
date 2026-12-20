	// Browsers don't send keypress events for the Escape key, so this is a separate handler for keydown.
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
				document.onkeypress = null; //function () {};
				return;
			}
			document.onkeypress = document.oldPopupOnkeypress;
		} catch (nasties) {
			/* IE goes here */
		}
	}

	function addLinkProperty(html, property) {
		// take "<a href=...>...</a> and add a property
		// not sophisticated at all, easily broken
		const i = html.indexOf('>');
		if (i < 0) {
			return html;
		}
		return html.slice(0, i) + ' ' + property + html.slice(i);
	}

	function addPopupShortcut(html, key) {
		if (!getValueOf('popupShortcutKeys')) {
			return html;
		}
		const ret = addLinkProperty(html, 'popupkey="' + key + '"');
		if (key === ' ') {
			key = popupString('spacebar');
		}
		return ret.replace(/^(.*?)(title=")(.*?)(".*)$/i, '$1$2$3 [' + key + ']$4');
	}
