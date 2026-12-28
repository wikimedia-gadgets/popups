//////////////////////////////////////////////////
// options

/**
 * check for existing value, else use default
 */
function defaultize(optionName) {
	if (pg.option[optionName] === null || typeof pg.option[optionName] === 'undefined') {
		if (typeof window[optionName] !== 'undefined') {
			pg.option[optionName] = window[optionName];
		} else {
			pg.option[optionName] = pg.optionDefault[optionName];
		}
	}
}

function newOption(optionName, def) {
	pg.optionDefault[optionName] = def;
}

function setDefault(optionName, def) {
	return newOption(optionName, def);
}

function getValueOf(varName) {
	defaultize(varName);
	return pg.option[varName];
}

function setOptions() {
	// user-settable parameters and defaults
	let userIsSysop = false;
	if (mw.config.get('wgUserGroups')) {
		for (let g = 0; g < mw.config.get('wgUserGroups').length; ++g) {
			if (mw.config.get('wgUserGroups')[g] === 'sysop') {
				userIsSysop = true;
			}
		}
	}

	// Basic options
	newOption('popupDelay', 0.5);
	newOption('popupHideDelay', 0.5);
	newOption('simplePopups', false);
	newOption('popupStructure', 'shortmenus'); // see later - default for popupStructure is 'original' if simplePopups is true
	newOption('popupActionsMenu', true);
	newOption('popupSetupMenu', true);
	newOption('popupAdminLinks', userIsSysop);
	newOption('popupShortcutKeys', false);
	newOption('popupHistoricalLinks', true);
	newOption('popupOnlyArticleLinks', true);
	newOption('removeTitles', true);
	newOption('popupMaxWidth', 350);
	newOption('popupSimplifyMainLink', true);
	newOption('popupAppendRedirNavLinks', true);
	newOption('popupTocLinks', false);
	newOption('popupSubpopups', true);
	newOption('popupDragHandle', false);
	newOption('popupLazyPreviews', true);
	newOption('popupLazyDownloads', true);
	newOption('popupAllDabsStubs', false);
	newOption('popupDebugging', false);
	newOption('popupActiveNavlinks', true);
	newOption('popupModifier', false); // ctrl, shift, alt or meta
	newOption('popupModifierAction', 'enable'); // or 'disable'
	newOption('popupDraggable', true);
	newOption('popupReview', false);
	newOption('popupPatrol', false); // show a "patrol" link on diff popups (needs the 'patrol' right)
	newOption('popupLocale', false);
	newOption('popupDateTimeFormatterOptions', {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		hour12: false,
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	});
	newOption('popupDateFormatterOptions', {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
	});
	newOption('popupTimeFormatterOptions', {
		hour12: false,
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	});

	// images
	newOption('popupImages', true);
	newOption('imagePopupsForImages', true);
	// TODO: possible bug: Nothing reads this option.
	newOption('popupNeverGetThumbs', false);
	newOption('popupThumbAction', 'imagepage');
	newOption('popupImageSize', 60);
	newOption('popupImageSizeLarge', 200);

	// redirs, dabs, reversion
	newOption('popupFixRedirs', false);
	newOption('popupRedirAutoClick', 'wpDiff');
	newOption('popupFixDabs', false);
	newOption('popupDabsAutoClick', 'wpDiff');
	newOption('popupRevertSummaryPrompt', false);
	newOption('popupMinorReverts', false);
	newOption('popupRedlinkRemoval', false);
	newOption('popupRedlinkAutoClick', 'wpDiff');
	newOption('popupWatchDisambiggedPages', null);
	newOption('popupWatchRedirredPages', null);
	newOption('popupDabWiktionary', 'last');

	// navlinks
	newOption('popupNavLinks', true);
	newOption('popupNavLinkSeparator', ' &sdot; ');
	newOption('popupLastEditLink', true);
	newOption('popupEditCounterTool', 'supercount');
	newOption('popupEditCounterUrl', '');

	// previews etc
	newOption('popupPreviews', true);
	newOption('popupSummaryData', true);
	newOption('popupMaxPreviewSentences', 5);
	newOption('popupMaxPreviewCharacters', 600);
	newOption('popupLastModified', true);
	newOption('popupPreviewKillTemplates', true);
	newOption('popupPreviewRawTemplates', true);
	newOption('popupPreviewFirstParOnly', true);
	newOption('popupPreviewCutHeadings', true);
	newOption('popupPreviewButton', false);
	newOption('popupPreviewButtonEvent', 'click');

	// diffs
	newOption('popupPreviewDiffs', true);
	newOption('popupDiffMaxLines', 100);
	newOption('popupDiffContextLines', 2);
	newOption('popupDiffContextCharacters', 40);
	newOption('popupDiffDates', true);
	// TODO: possible bug: Nothing reads this option, but it is still on the documentation page.
	newOption('popupDiffDatePrinter', 'toLocaleString'); // no longer in use

	// edit summaries. God, these are ugly.
	newOption('popupReviewedSummary', popupString('defaultpopupReviewedSummary'));
	newOption('popupFixDabsSummary', popupString('defaultpopupFixDabsSummary'));
	// TODO: possible bug: Nothing reads these three options. The revert links use popupQueriedRevertSummary and popupQueriedRevertToPreviousSummary instead.
	newOption('popupExtendedRevertSummary', popupString('defaultpopupExtendedRevertSummary'));
	newOption('popupRevertSummary', popupString('defaultpopupRevertSummary'));
	newOption('popupRevertToPreviousSummary', popupString('defaultpopupRevertToPreviousSummary'));
	newOption('popupQueriedRevertSummary', popupString('defaultpopupQueriedRevertSummary'));
	newOption(
		'popupQueriedRevertToPreviousSummary',
		popupString('defaultpopupQueriedRevertToPreviousSummary')
	);
	newOption('popupFixRedirsSummary', popupString('defaultpopupFixRedirsSummary'));
	newOption('popupRedlinkSummary', popupString('defaultpopupRedlinkSummary'));
	newOption('popupRmDabLinkSummary', popupString('defaultpopupRmDabLinkSummary'));
	// misc
	newOption('popupHistoryLimit', 50);
	const funcs = [
		popupFilterStubDetect,
		popupFilterDisambigDetect,
		popupFilterPageSize,
		popupFilterCountLinks,
		popupFilterCountImages,
		popupFilterCountCategories,
		popupFilterLastModified,
		popupFilterWikibaseItem,
	];
	newOption('popupFilters', funcs);
	// Make settable
	for (const filter of funcs) {
		pg.fn[filter.name] = filter;
	}
	newOption('extraPopupFilters', []);
	newOption('popupOnEditSelection', 'cursor');
	newOption('popupPreviewHistory', true);
	newOption('popupImageLinks', true);
	newOption('popupCategoryMembers', true);
	newOption('popupUserInfo', true);
	newOption('popupHistoryPreviewLimit', 25);
	newOption('popupContribsPreviewLimit', 25);
	newOption('popupRevDelUrl', '//en.wikipedia.org/wiki/Wikipedia:Revision_deletion');
	newOption('popupShowGender', true);
	newOption('popupShowBlockReason', true);

	// new windows
	newOption('popupNewWindows', false);
	newOption('popupLinksNewWindow', { lastContrib: true, sinceMe: true });

	// regexps
	newOption(
		'popupDabRegexp',
		'disambiguation\\}\\}|\\{\\{\\s*(d(ab|isamb(ig(uation)?)?)|(((geo|hn|road?|school|number)dis)|[234][lc][acw]|(road|ship)index))\\s*(\\|[^}]*)?\\}\\}|is a .*disambiguation.*page'
	);
	newOption('popupAnchorRegexp', 'anchors?'); // how to identify an anchors template
	newOption('popupStubRegexp', '(sect)?stub[}][}]|This .*-related article is a .*stub');
	newOption(
		'popupImageVarsRegexp',
		'image|image_(?:file|skyline|name|flag|seal)|cover|badge|logo'
	);
}
