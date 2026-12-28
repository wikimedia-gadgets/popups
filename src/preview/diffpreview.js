/**
 * Load diff data.
 *
 * lets jump through hoops to find the rev ids we need to retrieve
 *
 * @param {Title} article
 * @param {string} oldid
 * @param {string} diff
 * @param {Navpopup} navpop
 */
function loadDiff(article, oldid, diff, navpop) {
	navpop.diffData = { oldRev: {}, newRev: {}, article: article };
	mw.loader.using('mediawiki.api').then(() => {
		const api = getMwApi();
		const params = {
			action: 'compare',
			prop: 'ids|title',
		};
		params.fromtitle = article.toString();

		switch (diff) {
			case 'cur':
				switch (oldid) {
					case null:
					case '':
					case 'prev':
						// this can only work if we have the title
						// cur -> prev
						params.torelative = 'prev';
						break;
					default:
						params.fromrev = oldid;
						params.torelative = 'cur';
						break;
				}
				break;
			case 'prev':
				if (oldid && oldid !== 'cur') {
					params.fromrev = oldid;
				}
				params.torelative = 'prev';
				break;
			case 'next':
				params.fromrev = oldid || 0;
				params.torelative = 'next';
				break;
			default:
				params.fromrev = oldid || 0;
				params.torev = diff || 0;
				break;
		}

		api.get(params).then((data) => {
			navpop.diffData.oldRev.revid = data.compare.fromrevid;
			navpop.diffData.newRev.revid = data.compare.torevid;

			// The API leaves out the revision ID if there is no newer or older revision.
			if (!navpop.diffData.newRev.revid) {
				showDiffMessage(navpop, 'There is no newer revision');
				return;
			}

			// These only need the newer revision, so they also work for the first revision of a page.
			updateThankLink(navpop, article);
			addPatrolLink(navpop, 'popupMiscTools');

			if (!navpop.diffData.oldRev.revid) {
				showDiffMessage(navpop, 'This is the first revision');
				return;
			}
			if (navpop.diffData.oldRev.revid === navpop.diffData.newRev.revid) {
				showDiffMessage(navpop, 'The revisions are the same');
				return;
			}

			addReviewLink(navpop, 'popupMiscTools');

			const downloadDiffs = function () {
				pendingNavpopTask(navpop);
				let url = pg.wiki.apiwikibase + '?format=json&formatversion=2&action=query&';

				url += 'revids=' + navpop.diffData.oldRev.revid + '|' + navpop.diffData.newRev.revid;
				url += '&prop=revisions&rvslots=main&rvprop=ids|timestamp|user|comment|content';

				getPageWithCaching(url, doneDiff, navpop);

				return true; // remove hook once run
			};
			if (navpop.visible || !getValueOf('popupLazyDownloads')) {
				downloadDiffs();
			} else {
				navpop.addHook(downloadDiffs, 'unhide', 'before', 'DOWNLOAD_DIFFS');
			}
		}, (code) => {
			errlog('Could not compare revisions: ' + code);
			switch (code) {
				case 'missingcontent':
					showDiffMessage(navpop, 'The text of a revision is hidden or missing');
					break;
				case 'nosuchrevid':
					showDiffMessage(navpop, 'A revision does not exist or was deleted');
					break;
				default:
					showDiffMessage(navpop, 'Could not get diff');
					break;
			}
		});
	});
}

/**
 * Show a message where the diff would be
 */
function showDiffMessage(navpop, message) {
	setPopupHTML('<hr />' + popupString(message), 'popupPreview', navpop.idNumber);
}

/**
 * Point the "send thanks" link at the newer revision of the diff. The URL of the diff doesn't always contain its revision ID. For example, the "most recent edit" link uses diff=cur&oldid=prev.
 */
function updateThankLink(navpop, article) {
	const thank = navpop.mainDiv.querySelector('.popup_thank');
	// Some popup structures don't have this link.
	if (!thank || thank.querySelector('a')) {
		return;
	}
	thank.outerHTML = navlinkStringToHTML('<<thank|send thanks>>', article, {
		diff: String(navpop.diffData.newRev.revid),
	});
}

/**
 * Put a "mark patrolled" link to an element target
 * TODO: Allow patrol a revision, as well as a diff
 */
function addReviewLink(navpop, target) {
	if (!pg.user.canReview) {
		return;
	}
	// If 'newRev' is older than 'oldRev' than it could be confusing, so we do not show the review link.
	if (navpop.diffData.newRev.revid <= navpop.diffData.oldRev.revid) {
		return;
	}
	const params = {
		action: 'query',
		prop: 'info|flagged',
		revids: navpop.diffData.oldRev.revid,
		formatversion: 2,
	};
	getMwApi()
		.get(params)
		.then((data) => {
			const stableRevId =
				(data.query.pages[0].flagged && data.query.pages[0].flagged.stable_revid) || 0;
			// The diff can be reviewed if the old version is the last reviewed version
			// TODO: Other possible conditions that we may want to implement instead of this one:
			//  * old version is patrolled and the new version is not patrolled
			//  * old version is patrolled and the new version is more recent than the last reviewed version
			if (stableRevId === navpop.diffData.oldRev.revid) {
				const anchor = document.createElement('a');
				anchor.innerHTML = popupString('mark patrolled');
				anchor.title = popupString('markpatrolledHint');
				anchor.onclick = function () {
					const params = {
						action: 'review',
						revid: navpop.diffData.newRev.revid,
						comment: tprintf('defaultpopupReviewedSummary', [
							navpop.diffData.oldRev.revid,
							navpop.diffData.newRev.revid,
						]),
					};
					getMwApi()
						.postWithToken('csrf', params)
						.then(() => {
							anchor.style.display = 'none';
							// TODO: Update current page and other already constructed popups
						}, () => {
							alert(popupString('Could not marked this edit as patrolled'));
						});
				};
				setPopupHTML(anchor, target, navpop.idNumber, null, true);
			}
		});
}

/**
 * Put a "patrol" link to an element target, which marks the newer revision of the diff as patrolled (action=patrol with the revid of the newer revision; the patrol token is fetched once and cached by mw.Api)
 */
function addPatrolLink(navpop, target) {
	if (!pg.user.canPatrol) {
		return;
	}
	// If 'newRev' is older than 'oldRev' than it could be confusing, so we do not show the patrol link.
	if (navpop.diffData.newRev.revid <= navpop.diffData.oldRev.revid) {
		return;
	}
	const revid = navpop.diffData.newRev.revid;
	log('addPatrolLink: adding patrol link for revid=' + revid);
	const anchor = document.createElement('a');
	anchor.textContent = popupString('patrol');
	anchor.title = popupString('patrolHint');
	anchor.style.cursor = 'pointer';
	let busy = false;
	anchor.onclick = function () {
		if (busy) {
			return;
		}
		busy = true;
		log('addPatrolLink: patrolling revid=' + revid);
		return getMwApi()
			.postWithToken('patrol', { action: 'patrol', revid: revid })
			.then(() => {
				log('addPatrolLink: revid=' + revid + ' patrolled');
				anchor.textContent = popupString('patrolled');
				anchor.title = '';
				anchor.style.cursor = 'default';
				anchor.onclick = null;
			}, (code) => {
				log('addPatrolLink: failed to patrol revid=' + revid + ', code=' + code);
				busy = false;
				if (String(code).includes('alreadypatrolled')) {
					// Nothing was submitted by us here: the edit was already patrolled (or autopatrolled) before
					anchor.textContent = popupString('alreadyPatrolled');
					anchor.title = '';
					anchor.style.cursor = 'default';
					anchor.onclick = null;
					return;
				}
				alert(popupString('Could not patrol this edit') + ' (' + code + ')');
			});
	};
	setPopupHTML(anchor, target, navpop.idNumber, null, true);
}

function doneDiff(download) {
	if (!download.owner || !download.owner.diffData) {
		return;
	}
	const navpop = download.owner;
	completedNavpopTask(navpop);

	let pages,
		revisions = [];
	try {
		// Process the downloads
		pages = getJsObj(download.data).query.pages;
		for (let i = 0; i < pages.length; i++) {
			revisions = revisions.concat(pages[i].revisions);
		}
		for (let i = 0; i < revisions.length; i++) {
			if (revisions[i].revid === navpop.diffData.oldRev.revid) {
				navpop.diffData.oldRev.revision = revisions[i];
			} else if (revisions[i].revid === navpop.diffData.newRev.revid) {
				navpop.diffData.newRev.revision = revisions[i];
			}
		}
		insertDiff(navpop);
	} catch (someError) {
		// loadDiff() handles the expected problems, so this is for unexpected data.
		errlog('Could not get diff: ' + someError);
		showDiffMessage(navpop, 'Could not get diff');
	}
}

function rmBoringLines(oldRows, newRows, context) {
	if (typeof context === 'undefined') {
		context = 2;
	}
	// this is fairly slow... i think it's quicker than doing a word-based diff from the off, though
	const oldScores = [],
		keptOldLines = [];
	const newScores = [],
		keptNewLines = [];
	let i, j;

	// first, gather all disconnected nodes in oldRows and all crossing nodes in oldRows and newRows
	for (i = 0; i < oldRows.length; ++i) {
		if (!oldRows[i].paired) {
			oldScores[i] = 1;
		} else if (countCrossings(newRows, oldRows, i, true)) {
			oldScores[i] = 1;
			newScores[oldRows[i].row] = 1;
		}
	}

	// pick up remaining disconnected nodes in newRows
	for (i = 0; i < newRows.length; ++i) {
		if (newScores[i] === 1) {
			continue;
		}
		if (!newRows[i].paired) {
			newScores[i] = 1;
		}
	}

	// another pass to gather context: we want the neighbours of included nodes which are not
	// yet included we have to add in partners of these nodes, but we don't want to add context
	// for *those* nodes in the next pass
	for (i = 0; i < newRows.length; ++i) {
		if (newScores[i] === 1) {
			for (j = Math.max(0, i - context); j < Math.min(newRows.length, i + context + 1); ++j) {
				if (!newScores[j]) {
					// Use 0.5 instead of 1, so that context lines don't get their own context.
					newScores[j] = 0.5;
					oldScores[newRows[j].row] = 0.5;
				}
			}
		}
	}

	for (i = 0; i < oldRows.length; ++i) {
		if (oldScores[i] === 1) {
			for (j = Math.max(0, i - context); j < Math.min(oldRows.length, i + context + 1); ++j) {
				if (!oldScores[j]) {
					oldScores[j] = 0.5;
					newScores[oldRows[j].row] = 0.5;
				}
			}
		}
	}

	for (i = 0; i < newScores.length; ++i) {
		if (newScores[i] > 0) {
			// it's a row we need
			if (newRows[i].paired) {
				// in both versions; its partner should be in oldScores
				keptNewLines.push(newRows[i].text);
			} else {
				keptNewLines.push(newRows[i]);
			}
		}
	}
	for (i = 0; i < oldScores.length; ++i) {
		if (oldScores[i] > 0) {
			// it's a row we need
			if (oldRows[i].paired) {
				// in both versions; its partner should be in newScores
				keptOldLines.push(oldRows[i].text);
			} else {
				keptOldLines.push(oldRows[i]);
			}
		}
	}

	return { oldLines: keptOldLines, newLines: keptNewLines };
}

function stripOuterCommonLines(oldLines, newLines, context) {
	let start = 0;
	while (start < oldLines.length && start < newLines.length && oldLines[start] === newLines[start]) {
		++start;
	}
	let oldEnd = oldLines.length - 1;
	let newEnd = newLines.length - 1;
	while (oldEnd >= 0 && newEnd >= 0 && oldLines[oldEnd] === newLines[newEnd]) {
		--oldEnd;
		--newEnd;
	}

	return {
		oldLines: oldLines.slice(Math.max(0, start - 1 - context), Math.min(oldLines.length + 1, oldEnd + context + 1)),
		newLines: newLines.slice(Math.max(0, start - 1 - context), Math.min(newLines.length + 1, newEnd + context + 1)),
	};
}

function insertDiff(navpop) {
	// for speed reasons, we first do a line-based diff, discard stuff that seems boring, then
	// do a word-based diff
	// FIXME: sometimes this gives misleading diffs as distant chunks are squashed together
	let oldlines = navpop.diffData.oldRev.revision.slots.main.content.split('\n');
	let newlines = navpop.diffData.newRev.revision.slots.main.content.split('\n');
	let inner = stripOuterCommonLines(oldlines, newlines, getValueOf('popupDiffContextLines'));
	oldlines = inner.oldLines;
	newlines = inner.newLines;
	let truncated = false;
	getValueOf('popupDiffMaxLines');
	if (
		oldlines.length > pg.option.popupDiffMaxLines ||
		newlines.length > pg.option.popupDiffMaxLines
	) {
		// truncate
		truncated = true;
		inner = stripOuterCommonLines(
			oldlines.slice(0, pg.option.popupDiffMaxLines),
			newlines.slice(0, pg.option.popupDiffMaxLines),
			pg.option.popupDiffContextLines
		);
		oldlines = inner.oldLines;
		newlines = inner.newLines;
	}

	const lineDiff = diff(oldlines, newlines);
	const shownLines = rmBoringLines(lineDiff.oldRows, lineDiff.newRows);

	let html = '<hr />';
	if (getValueOf('popupDiffDates')) {
		html += diffDatesTable(navpop);
		html += '<hr />';
	}
	html += shortenDiffString(
		diffString(shownLines.oldLines.join('\n'), shownLines.newLines.join('\n')),
		getValueOf('popupDiffContextCharacters')
	).join('<hr />');
	setPopupTipsAndHTML(
		html.split('\n').join('<br>') +
			(truncated ?
				'<hr /><b>' + popupString('Diff truncated for performance reasons') + '</b>' :
				''),
		'popupPreview',
		navpop.idNumber
	);
}

function diffDatesTable(navpop) {
	const article = navpop.diffData.article;
	let html = '<table class="popup_diff_dates">';
	html += diffDatesTableRow(navpop.diffData.newRev.revision, tprintf('New revision'), article);
	html += diffDatesTableRow(navpop.diffData.oldRev.revision, tprintf('Old revision'), article);
	html += '</table>';
	return html;
}
function diffDatesTableRow(revision, label, article) {
	let txt = '';
	const lastModifiedDate = new Date(revision.timestamp);

	txt = formattedDateTime(lastModifiedDate);

	const revlink = generalLink({
		url: mw.config.get('wgScript') + '?oldid=' + revision.revid,
		text: label,
		title: label,
	});
	return simplePrintf('<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>', [
		revlink,
		txt,
		diffUserHTML(revision),
		diffSummaryHTML(revision, article),
	]);
}

/**
 * Wraps HTML in a strikethrough if it was hidden with revision deletion, like MediaWiki does. Only users who are allowed to see hidden parts of revisions get them from the API.
 */
function strikeIfHidden(html, hidden) {
	return hidden ? '<s class="history-deleted">' + html + '</s>' : html;
}

/**
 * A link to the user who made a revision: their user page, or their contributions if they are an IP address.
 */
function diffUserHTML(revision) {
	if (typeof revision.user !== 'string') {
		return revision.userhidden ? pg.escapeQuotesHTML(popupString('revdel')) : '';
	}
	const user = new Title(revision.user);
	const url = pg.re.ipUser.test(revision.user) ?
		pg.wiki.titlebase +
			mw.config.get('wgFormattedNamespaces')[pg.nsSpecialId] +
			':Contributions&target=' +
			user.urlString() :
		pg.wiki.titlebase + mw.config.get('wgFormattedNamespaces')[pg.nsUserId] + ':' + user.urlString();
	return strikeIfHidden('<a href="' + url + '">' + pg.escapeQuotesHTML(revision.user) + '</a>', revision.userhidden);
}

/**
 * The edit summary of a revision, with links to sections and pages.
 */
function diffSummaryHTML(revision, article) {
	if (typeof revision.comment !== 'string' || revision.comment === '') {
		return revision.commenthidden ? pg.escapeQuotesHTML(popupString('revdel')) : '';
	}
	const baseUrl = article ? new Title(article).toUrl() : '';
	const summary = new Previewmaker(revision.comment, baseUrl).editSummaryPreview();
	return strikeIfHidden(summary, revision.commenthidden);
}
