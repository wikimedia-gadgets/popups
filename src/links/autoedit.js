function substitute(data, cmdBody) {
	const fromRe = RegExp(cmdBody.from, cmdBody.flags);
	return data.replace(fromRe, cmdBody.to);
}

function execCmds(data, cmdList) {
	for (let i = 0; i < cmdList.length; ++i) {
		data = cmdList[i].action(data, cmdList[i]);
	}
	return data;
}

function parseCmd(str) {
	// returns a list of commands
	if (!str.length) {
		return [];
	}
	let command = false;
	switch (str.charAt(0)) {
		case 's':
			command = parseSubstitute(str);
			break;
		default:
			return false;
	}
	if (command) {
		return [command].concat(parseCmd(command.remainder));
	}
	return false;
}

/**
 * FIXME: Only used once here, confusing with native (and more widely-used) unescape, should probably be replaced
 * Then again, unescape is semi-soft-deprecated, so we should look into replacing that too
 */
function unEscape(str, sep) {
	// Do this in one pass, so that an escaped backslash followed by "n" or the separator stays a backslash.
	return str.replace(/\\([\s\S])/g, (match, char) => {
		if (char === 'n') {
			return '\n';
		}
		if (char === '\\' || char === sep) {
			return char;
		}
		// Keep other escapes, such as "\[" in regular expressions.
		return match;
	});
}

function parseSubstitute(str) {
	// takes a string like s/a/b/flags;othercmds and parses it

	let from, to, flags, tmp;

	if (str.length < 4) {
		return false;
	}
	const sep = str.charAt(1);
	str = str.slice(2);

	tmp = skipOver(str, sep);
	if (tmp) {
		from = tmp.segment;
		str = tmp.remainder;
	} else {
		return false;
	}

	tmp = skipOver(str, sep);
	if (tmp) {
		to = tmp.segment;
		str = tmp.remainder;
	} else {
		return false;
	}

	flags = '';
	if (str.length) {
		tmp = skipOver(str, ';') || skipToEnd(str);
		if (tmp) {
			flags = tmp.segment;
			str = tmp.remainder;
		}
	}

	return {
		action: substitute,
		from: from,
		to: to,
		flags: flags,
		remainder: str,
	};
}

function skipOver(str, sep) {
	const endSegment = findNext(str, sep);
	if (endSegment < 0) {
		return false;
	}
	const segment = unEscape(str.slice(0, endSegment), sep);
	return { segment: segment, remainder: str.slice(endSegment + 1) };
}

function skipToEnd(str) {
	return { segment: str, remainder: '' };
}

function findNext(str, delimiter) {
	for (let i = 0; i < str.length; ++i) {
		if (str.charAt(i) === '\\') {
			// Skip the escaped character.
			++i;
		} else if (str.charAt(i) === delimiter) {
			return i;
		}
	}
	return -1;
}

function setCheckbox(param, box) {
	const val = mw.util.getParamValue(param);
	if (val) {
		switch (val) {
			case '1':
			case 'yes':
			case 'true':
				box.checked = true;
				break;
			case '0':
			case 'no':
			case 'false':
				box.checked = false;
		}
	}
}

function autoEdit() {
	setupPopups(() => {
		if (mw.util.getParamValue('autoimpl') !== popupString('autoedit_version')) {
			return false;
		}
		// Only do what a link that popups made in this browser session asks for. Otherwise any website could link to an edit page that already has changes and an edit summary in it.
		if (mw.util.getParamValue('actoken') !== autoClickToken()) {
			// The link may just be old, if its page was open for longer than the session lasted.
			mw.notify(
				popupString('Change could not be made. Please reload the page that initiated this action and try again.'),
				{ title: popupString('Navigation popups'), type: 'warn', autoHide: false }
			);
			return false;
		}
		if (mw.util.getParamValue('autowatchlist')) {
			pg.fn.modifyWatchlist(mw.util.getParamValue('title'), mw.util.getParamValue('action'));
		}
		if (!document.editform) {
			return false;
		}
		if (autoEdit.alreadyRan) {
			return false;
		}
		autoEdit.alreadyRan = true;
		const cmdString = mw.util.getParamValue('autoedit');
		// If the commands fail, stop, so that the edit isn't saved.
		Promise.resolve(cmdString && autoEditText(cmdString)).then(autoEditFinish, () => {});
	});
}

/**
 * Runs the autoedit commands on the text in the edit box. This uses jquery.textSelection, so that it also works if the text is in another editor, such as CodeMirror's syntax highlighting, instead of the textarea.
 *
 * @param {string} cmdString The autoedit commands, such as "s/foo/bar/g"
 * @return {jQuery.Promise} Resolves when the text has been changed
 */
function autoEditText(cmdString) {
	// Loaded here on purpose, only when there is an autoedit. As a gadget dependency it would load on every page view.
	return mw.loader.using('jquery.textSelection').then(() => {
		const $editbox = $(document.editform.wpTextbox1);
		const cmdList = parseCmd(cmdString);
		const output = execCmds($editbox.textSelection('getContents'), cmdList);
		$editbox.textSelection('setContents', output);
		// wikEd user script compatibility
		if (typeof wikEdUseWikEd !== 'undefined') {
			if (wikEdUseWikEd === true) {
				WikEdUpdateFrame();
			}
		}
	});
}

/**
 * Sets the checkboxes and the edit summary after the text has been changed, and then clicks the button.
 */
function autoEditFinish() {
	setCheckbox('autominor', document.editform.wpMinoredit);
	setCheckbox('autowatch', document.editform.wpWatchthis);

	const rvid = mw.util.getParamValue('autorv');
	if (rvid) {
		const url =
			pg.wiki.apiwikibase +
			'?action=query&format=json&formatversion=2&prop=revisions&revids=' +
			rvid;
		startDownload(url, null, autoEditSetSummary);
	} else {
		autoEditSetSummary();
	}
}

function autoEditSetSummary(download) {
	let summary = mw.util.getParamValue('autosummary');
	let summaryprompt = mw.util.getParamValue('autosummaryprompt');
	let summarynotice = '';
	if (download && download.data && mw.util.getParamValue('autorv')) {
		const rvSummary = getRvSummary(summary, download.data);
		if (rvSummary === false) {
			summaryprompt = true;
			summarynotice = popupString(
				'Failed to get revision information, please edit manually.\n\n'
			);
			summary = simplePrintf(summary, [
				mw.util.getParamValue('autorv'),
				'(unknown)',
				'(unknown)',
			]);
		} else {
			summary = rvSummary;
		}
	}
	if (summaryprompt) {
		const txt =
			summarynotice + popupString('Enter a non-empty edit summary or press cancel to abort');
		const response = prompt(txt, summary);
		if (response) {
			summary = response;
		} else {
			return;
		}
	}
	if (summary) {
		document.editform.wpSummary.value = summary;
	}
	// Attempt to avoid possible premature clicking of the save button
	// (maybe delays in updates to the DOM are to blame?? or a red herring)
	setTimeout(autoEditClickButton, 100);
}

function autoClickToken() {
	return mw.user.sessionId();
}

function autoEditClickButton() {
	if (mw.util.getParamValue('actoken') !== autoClickToken()) {
		return;
	}

	const btn = mw.util.getParamValue('autoclick');
	if (btn) {
		if (document.editform && document.editform[btn]) {
			const button = document.editform[btn];
			const msg = tprintf(
				'The %s button has been automatically clicked. Please wait for the next page to load.',
				[button.value]
			);
			bannerMessage(msg);
			document.title = '(' + document.title + ')';
			button.click();
		} else {
			alert(
				tprintf('Could not find button %s. Please check the settings in your javascript file.', [
					btn,
				])
			);
		}
	}
}

function bannerMessage(message) {
	const headings = document.getElementsByTagName('h1');
	if (headings.length) {
		const div = document.createElement('div');
		div.innerHTML = '<b style="font-size: large">' + pg.escapeQuotesHTML(message) + '</b>';
		headings[0].parentNode.insertBefore(div, headings[0]);
	}
}

function getRvSummary(template, json) {
	try {
		const jsObj = getJsObj(json);
		const edit = anyChild(jsObj.query.pages).revisions[0];
		const timestamp = edit.timestamp
			.split(/[A-Z]/g)
			.join(' ')
			.replace(/^ *| *$/g, '');
		return simplePrintf(template, [
			edit.revid,
			timestamp,
			edit.userhidden ? '(hidden)' : edit.user,
		]);
	} catch (badness) {
		return false;
	}
}
