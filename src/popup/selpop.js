	function getEditboxSelection() {
		// see http://www.webgurusforum.com/8/12/0
		let editbox;
		try {
			editbox = document.editform.wpTextbox1;
		} catch (dang) {
			return;
		}
		// IE, Opera
		if (document.selection) {
			return document.selection.createRange().text;
		}
		// Mozilla
		const selStart = editbox.selectionStart;
		const selEnd = editbox.selectionEnd;
		return editbox.value.slice(selStart, selEnd);
	}

	function doSelectionPopup() {
		// popup if the selection looks like [[foo|anything afterwards at all
		// or [[foo|bar]]text without ']]'
		// or [[foo|bar]]
		const sel = getEditboxSelection();
		const open = sel.indexOf('[[');
		const pipe = sel.indexOf('|');
		const close = sel.indexOf(']]');
		if (open === -1 || (pipe === -1 && close === -1)) {
			return;
		}
		if ((pipe !== -1 && open > pipe) || (close !== -1 && open > close)) {
			return;
		}
		const article = new Title(sel.slice(open + 2, pipe < 0 ? close : pipe));
		if (getValueOf('popupOnEditSelection') === 'boxpreview') {
			return doSeparateSelectionPopup(sel, article);
		}
		if (close > 0 && sel.slice(close + 2).includes('[[')) {
			return;
		}
		const a = document.createElement('a');
		a.href = pg.wiki.titlebase + article.urlString();
		mouseOverWikiLink2(a);
		if (a.navpopup) {
			a.navpopup.addHook(
				() => {
					runStopPopupTimer(a.navpopup);
				},
				'unhide',
				'after'
			);
		}
	}

	function doSeparateSelectionPopup(str, article) {
		let div = document.getElementById('selectionPreview');
		if (!div) {
			div = document.createElement('div');
			div.id = 'selectionPreview';
			try {
				const box = document.editform.wpTextbox1;
				box.parentNode.insertBefore(div, box);
			} catch (error) {
				return;
			}
		}
		const previewmaker = prepPreviewmaker(str, article, newNavpopup(document.createElement('a'), article));
		previewmaker.makePreview();
		if (previewmaker.html) {
			div.innerHTML = previewmaker.html;
		}
		div.ranSetupTooltipsAlready = false;
		popTipsSoonFn('selectionPreview')();
	}
