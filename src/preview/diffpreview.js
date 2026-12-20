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
		navpop.diffData = { oldRev: {}, newRev: {} };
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

				const go = function () {
					pendingNavpopTask(navpop);
					let url = pg.wiki.apiwikibase + '?format=json&formatversion=2&action=query&';

					url += 'revids=' + navpop.diffData.oldRev.revid + '|' + navpop.diffData.newRev.revid;
					url += '&prop=revisions&rvslots=main&rvprop=ids|timestamp|content';

					getPageWithCaching(url, doneDiff, navpop);

					return true; // remove hook once run
				};
				if (navpop.visible || !getValueOf('popupLazyDownloads')) {
					go();
				} else {
					navpop.addHook(go, 'unhide', 'before', 'DOWNLOAD_DIFFS');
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

	// Show a message where the diff would be
	function showDiffMessage(navpop, message) {
		setPopupHTML('<hr />' + popupString(message), 'popupPreview', navpop.idNumber);
	}

	// Point the "send thanks" link at the newer revision of the diff. The URL of the diff doesn't always contain its revision ID. For example, the "most recent edit" link uses diff=cur&oldid=prev.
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

	// Put a "mark patrolled" link to an element target
	// TODO: Allow patrol a revision, as well as a diff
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
				if (stableRevId == navpop.diffData.oldRev.revid) {
					const a = document.createElement('a');
					a.innerHTML = popupString('mark patrolled');
					a.title = popupString('markpatrolledHint');
					a.onclick = function () {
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
							.done(() => {
								a.style.display = 'none';
								// TODO: Update current page and other already constructed popups
							})
							.fail(() => {
								alert(popupString('Could not marked this edit as patrolled'));
							});
					};
					setPopupHTML(a, target, navpop.idNumber, null, true);
				}
			});
	}

	// Put a "patrol" link to an element target, which marks the newer revision of the diff as patrolled
	// (action=patrol with the revid of the newer revision; the patrol token is fetched once and cached by mw.Api)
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
		const a = document.createElement('a');
		a.textContent = popupString('patrol');
		a.title = popupString('patrolHint');
		a.style.cursor = 'pointer';
		let busy = false;
		a.onclick = function () {
			if (busy) {
				return;
			}
			busy = true;
			log('addPatrolLink: patrolling revid=' + revid);
			getMwApi()
				.postWithToken('patrol', { action: 'patrol', revid: revid })
				.done(() => {
					log('addPatrolLink: revid=' + revid + ' patrolled');
					a.textContent = popupString('patrolled');
					a.title = '';
					a.style.cursor = 'default';
					a.onclick = null;
				})
				.fail((code) => {
					log('addPatrolLink: failed to patrol revid=' + revid + ', code=' + code);
					busy = false;
					if (String(code).includes('alreadypatrolled')) {
						// Nothing was submitted by us here: the edit was already patrolled (or autopatrolled) before
						a.textContent = popupString('alreadyPatrolled');
						a.title = '';
						a.style.cursor = 'default';
						a.onclick = null;
						return;
					}
					alert(popupString('Could not patrol this edit') + ' (' + code + ')');
				});
		};
		setPopupHTML(a, target, navpop.idNumber, null, true);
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
				if (revisions[i].revid == navpop.diffData.oldRev.revid) {
					navpop.diffData.oldRev.revision = revisions[i];
				} else if (revisions[i].revid == navpop.diffData.newRev.revid) {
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

	function rmBoringLines(a, b, context) {
		if (typeof context == 'undefined') {
			context = 2;
		}
		// this is fairly slow... i think it's quicker than doing a word-based diff from the off, though
		const aa = [],
			aaa = [];
		const bb = [],
			bbb = [];
		let i, j;

		// first, gather all disconnected nodes in a and all crossing nodes in a and b
		for (i = 0; i < a.length; ++i) {
			if (!a[i].paired) {
				aa[i] = 1;
			} else if (countCrossings(b, a, i, true)) {
				aa[i] = 1;
				bb[a[i].row] = 1;
			}
		}

		// pick up remaining disconnected nodes in b
		for (i = 0; i < b.length; ++i) {
			if (bb[i] == 1) {
				continue;
			}
			if (!b[i].paired) {
				bb[i] = 1;
			}
		}

		// another pass to gather context: we want the neighbours of included nodes which are not
		// yet included we have to add in partners of these nodes, but we don't want to add context
		// for *those* nodes in the next pass
		for (i = 0; i < b.length; ++i) {
			if (bb[i] == 1) {
				for (j = Math.max(0, i - context); j < Math.min(b.length, i + context); ++j) {
					if (!bb[j]) {
						// TODO: possible bug: Because this is 1, the loop treats the context line as a changed line and adds context to it as well, so every line after a change is included. The same goes for the loop below. With the default settings this is mostly hidden, because shortenDiffString() shortens long unchanged parts later. It's visible if popupDiffContextCharacters is set to a high number.
						bb[j] = 1;
						aa[b[j].row] = 0.5;
					}
				}
			}
		}

		for (i = 0; i < a.length; ++i) {
			if (aa[i] == 1) {
				for (j = Math.max(0, i - context); j < Math.min(a.length, i + context); ++j) {
					if (!aa[j]) {
						aa[j] = 1;
						bb[a[j].row] = 0.5;
					}
				}
			}
		}

		for (i = 0; i < bb.length; ++i) {
			if (bb[i] > 0) {
				// it's a row we need
				if (b[i].paired) {
					// in both versions; its partner should be in aa
					bbb.push(b[i].text);
				} else {
					bbb.push(b[i]);
				}
			}
		}
		for (i = 0; i < aa.length; ++i) {
			if (aa[i] > 0) {
				// it's a row we need
				if (a[i].paired) {
					// in both versions; its partner should be in bb
					aaa.push(a[i].text);
				} else {
					aaa.push(a[i]);
				}
			}
		}

		return { a: aaa, b: bbb };
	}

	function stripOuterCommonLines(a, b, context) {
		let i = 0;
		while (i < a.length && i < b.length && a[i] == b[i]) {
			++i;
		}
		let j = a.length - 1;
		let k = b.length - 1;
		while (j >= 0 && k >= 0 && a[j] == b[k]) {
			--j;
			--k;
		}

		return {
			a: a.slice(Math.max(0, i - 1 - context), Math.min(a.length + 1, j + context + 1)),
			b: b.slice(Math.max(0, i - 1 - context), Math.min(b.length + 1, k + context + 1)),
		};
	}

	function insertDiff(navpop) {
		// for speed reasons, we first do a line-based diff, discard stuff that seems boring, then
		// do a word-based diff
		// FIXME: sometimes this gives misleading diffs as distant chunks are squashed together
		let oldlines = navpop.diffData.oldRev.revision.slots.main.content.split('\n');
		let newlines = navpop.diffData.newRev.revision.slots.main.content.split('\n');
		let inner = stripOuterCommonLines(oldlines, newlines, getValueOf('popupDiffContextLines'));
		oldlines = inner.a;
		newlines = inner.b;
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
			oldlines = inner.a;
			newlines = inner.b;
		}

		const lineDiff = diff(oldlines, newlines);
		const lines2 = rmBoringLines(lineDiff.o, lineDiff.n);
		const oldlines2 = lines2.a;
		const newlines2 = lines2.b;

		let html = '<hr />';
		if (getValueOf('popupDiffDates')) {
			html += diffDatesTable(navpop);
			html += '<hr />';
		}
		html += shortenDiffString(
			diffString(oldlines2.join('\n'), newlines2.join('\n')),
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
		let html = '<table class="popup_diff_dates">';
		html += diffDatesTableRow(navpop.diffData.newRev.revision, tprintf('New revision'));
		html += diffDatesTableRow(navpop.diffData.oldRev.revision, tprintf('Old revision'));
		html += '</table>';
		return html;
	}
	function diffDatesTableRow(revision, label) {
		let txt = '';
		const lastModifiedDate = new Date(revision.timestamp);

		txt = formattedDateTime(lastModifiedDate);

		const revlink = generalLink({
			url: mw.config.get('wgScript') + '?oldid=' + revision.revid,
			text: label,
			title: label,
		});
		return simplePrintf('<tr><td>%s</td><td>%s</td></tr>', [revlink, txt]);
	}
