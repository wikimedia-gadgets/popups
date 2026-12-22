'use strict';

const { FakeXHR, createEditForm, loadPopups, parseHTML } = require( './helper.js' );

// One test (or a few) for each option on https://en.wikipedia.org/wiki/Wikipedia:Tools/Navigation_popups#Options, in the same order and sections as that page. Users set these options in their common.js, for example `window.popupDelay = 1;`, so the tests set them the same way.
const DOCUMENTED_OPTIONS = {
	general: [ 'popupDelay', 'popupHideDelay', 'simplePopups', 'popupStructure', 'popupActionsMenu', 'popupAdminLinks', 'popupShortcutKeys', 'popupHistoricalLinks', 'popupOnlyArticleLinks', 'popupMaxWidth', 'popupTocLinks', 'popupSubpopups', 'popupDragHandle', 'popupAllDabsStubs', 'popupModifier', 'popupImages', 'imagePopupsForImages', 'popupThumbAction', 'popupFixRedirs', 'popupRedirAutoClick', 'popupFixDabs', 'popupDabsAutoClick', 'popupRedlinkRemoval', 'popupRedlinkAutoClick', 'popupWatchDisambiggedPages', 'popupWatchRedirredPages', 'popupNavLinks', 'popupLastEditLink', 'popupEditCounterTool', 'popupEditCounterUrl', 'popupPreviews', 'popupSummaryData', 'popupUserInfo', 'popupLastModified', 'popupDiffDates', 'popupOnEditSelection', 'popupImageLinks', 'popupShowGender' ],
	editSummary: [ 'popupRevertSummaryPrompt', 'popupRevertSummary', 'popupExtendedRevertSummary', 'popupRevertToPreviousSummary', 'popupQueriedRevertSummary', 'popupQueriedRevertToPreviousSummary', 'popupFixDabsSummary', 'popupFixRedirsSummary', 'popupRedlinkSummary', 'popupRmDabLinkSummary' ],
	preview: [ 'popupHistoryPreviewLimit', 'popupCategoryMembers', 'popupPreviewDiffs', 'popupPreviewHistory', 'popupContribsPreviewLimit', 'popupPreviewKillTemplates', 'popupPreviewRawTemplates', 'popupPreviewFirstParOnly', 'popupMaxPreviewSentences', 'popupMaxPreviewCharacters' ],
	technical: [ 'removeTitles', 'popupAppendRedirNavLinks', 'popupNavLinkSeparator', 'popupLazyDownloads', 'popupLazyPreviews' ],
	experimental: [ 'extraPopupFilters', 'popupActiveNavlinks', 'popupAnchorRegexp', 'popupDabRegexp', 'popupDabWiktionary', 'popupDebugging', 'popupDiffContextCharacters', 'popupDiffContextLines', 'popupDiffDatePrinter', 'popupDiffMaxLines', 'popupDraggable', 'popupFilters', 'popupHistoryLimit', 'popupImageSize', 'popupImageSizeLarge', 'popupImageVarsRegexp', 'popupLinksNewWindow', 'popupMinorReverts', 'popupModifierAction', 'popupNeverGetThumbs', 'popupNewWindows', 'popupPatrol', 'popupPreviewButton', 'popupPreviewButtonEvent', 'popupPreviewCutHeadings', 'popupRevDelUrl', 'popupReview', 'popupSetupMenu', 'popupSimplifyMainLink', 'popupStubRegexp' ]
};

// Options that are in src/config/options.js but not on the documentation page.
const UNDOCUMENTED_OPTIONS = [ 'popupLocale', 'popupDateTimeFormatterOptions', 'popupDateFormatterOptions', 'popupTimeFormatterOptions', 'popupReviewedSummary' ];

describe( 'user options', () => {
	let popups, pg, Title;
	const changedOptions = new Set();

	/**
	 * Sets an option the way that users do it in their common.js.
	 *
	 * @param {string} name
	 * @param {*} value
	 */
	function setOption( name, value ) {
		window[ name ] = value;
		delete pg.option[ name ];
		changedOptions.add( name );
	}

	/**
	 * Hovers over a link, and waits until its popup is shown. Needs fake timers.
	 *
	 * @param {string} html The HTML of the link
	 * @return {HTMLElement}
	 */
	function hover( html ) {
		const link = parseHTML( html );
		document.body.appendChild( link );
		popups.Navpopup.tracker.setPosition( 10, 10 );
		popups.showPopupForLink( link, {} );
		jest.advanceTimersByTime( 1000 );
		return link;
	}

	/**
	 * Answers the request for the wikitext of the page in the popup.
	 *
	 * @param {string} content The wikitext of the page
	 * @param {number} [ns] The namespace number of the page
	 */
	function respondWithPage( content, ns = 0 ) {
		const request = FakeXHR.requests.find( ( req ) => req.url.includes( 'prop=revisions|pageprops' ) );
		request.respond( { query: { pages: [ { ns, title: 'Foo', pageprops: {}, revisions: [ { timestamp: '2024-01-02T00:00:00Z', slots: { main: { contentmodel: 'wikitext', content } } } ] } ] } } );
		jest.advanceTimersByTime( 1000 );
	}

	/**
	 * Creates the elements that a popup puts its content in, for tests that don't use a whole popup.
	 *
	 * @param {number} id The popup's ID number
	 * @param {...string} names The element names, such as 'popupPreview'
	 * @return {HTMLElement}
	 */
	function createPopupElements( id, ...names ) {
		const element = parseHTML( '<div>' + names.map( ( name ) => '<div id="' + name + id + '"></div>' ).join( '' ) + '</div>' );
		document.body.appendChild( element );
		return element;
	}

	const linkParams = ( html ) => new URL( parseHTML( html ).href ).searchParams;
	const textOf = ( html ) => parseHTML( '<div>' + html + '</div>' ).textContent;
	const download = ( data ) => ( { data: JSON.stringify( data ) } );
	const flushPromises = () => new Promise( ( resolve ) => {
		jest.requireActual( 'timers' ).setImmediate( resolve );
	} );

	const getDabLinks = () => {
		const article = new Title( 'Mercury' );
		return popups.listLinks( '{{disambiguation}}\n* [[Mercury (planet)]]', article ).map( linkParams );
	};

	const revision = ( revid, content ) => ( { revid, timestamp: '2024-01-02T03:04:05Z', user: 'Example', slots: { main: { content } } } );

	/**
	 * Shows the difference between two texts in a popup.
	 *
	 * @param {string} oldText
	 * @param {string} newText
	 * @return {HTMLElement} The element with the diff
	 */
	function showDiff( oldText, newText ) {
		const element = createPopupElements( 6, 'popupPreview' );
		const navpopup = { idNumber: 6, diffData: { oldRev: { revid: 1, revision: revision( 1, oldText ) }, newRev: { revid: 2, revision: revision( 2, newText ) } } };
		popups.insertDiff( navpopup );
		return element.firstElementChild;
	}

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
		Title = popups.Title;
	} );

	beforeEach( () => {
		pg.option = {};
		pg.cache.pages = [];
		pg.current.link = null;
		FakeXHR.requests = [];
	} );

	afterEach( () => {
		for ( const name of changedOptions ) {
			delete window[ name ];
		}
		changedOptions.clear();
		pg.option = {};
		// Some code changes the defaults, for example simplePopups changes the default of popupStructure.
		popups.setOptions();
		pg.current.link = null;
		clearInterval( pg.timer.checkPopupPosition );
		document.body.innerHTML = '';
		jest.useRealTimers();
	} );

	test( 'every option on the documentation page exists', () => {
		const documented = Object.values( DOCUMENTED_OPTIONS ).flat();
		expect( Object.keys( pg.optionDefault ).filter( ( name ) => !UNDOCUMENTED_OPTIONS.includes( name ) ).sort() ).toEqual( [ ...documented ].sort() );
	} );

	describe( 'general options', () => {
		describe( 'popupDelay', () => {
			test( 'waits half a second before showing the popup by default', () => {
				jest.useFakeTimers();
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( link.navpopup.delay ).toBe( 500 );
				expect( link.navpopup.isVisible() ).toBe( true );
			} );

			test( 'can wait longer', () => {
				jest.useFakeTimers();
				setOption( 'popupDelay', 2 );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( link.navpopup.isVisible() ).toBe( false );
				jest.advanceTimersByTime( 1500 );
				expect( link.navpopup.isVisible() ).toBe( true );
			} );
		} );

		describe( 'popupHideDelay', () => {
			const createNavpopup = () => ( { isVisible: () => true, isWithin: () => false, mainDiv: document.createElement( 'div' ), fuzz: 5, banish: jest.fn() } );

			beforeEach( () => {
				jest.useFakeTimers();
				popups.Navpopup.tracker.dirty = false;
			} );

			test( 'hides the popup some time after the mouse leaves it', () => {
				const navpopup = createNavpopup();
				const checkPosition = popups.posCheckerHook( navpopup );
				expect( checkPosition() ).toBe( false );
				jest.advanceTimersByTime( 400 );
				expect( checkPosition() ).toBe( false );
				expect( navpopup.banish ).not.toHaveBeenCalled();
				jest.advanceTimersByTime( 200 );
				expect( checkPosition() ).toBe( true );
				expect( navpopup.banish ).toHaveBeenCalled();
			} );

			test( 'can hide the popup right away', () => {
				setOption( 'popupHideDelay', 0 );
				const navpopup = createNavpopup();
				expect( popups.posCheckerHook( navpopup )() ).toBe( true );
				expect( navpopup.banish ).toHaveBeenCalled();
			} );
		} );

		describe( 'simplePopups', () => {
			test( 'downloads the preview by default', () => {
				jest.useFakeTimers();
				hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( FakeXHR.requests ).toHaveLength( 1 );
			} );

			test( "doesn't download anything, and uses the 'original' structure", () => {
				jest.useFakeTimers();
				setOption( 'simplePopups', true );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( FakeXHR.requests ).toHaveLength( 0 );
				expect( pg.option.popupStructure ).toBe( 'original' );
				expect( link.navpopup.mainDiv.querySelector( '.popupNavLinks' ) ).not.toBeNull();
			} );

			test( 'still uses the structure that the user chose', () => {
				jest.useFakeTimers();
				setOption( 'simplePopups', true );
				setOption( 'popupStructure', 'fancy' );
				hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( pg.option.popupStructure ).toBe( 'fancy' );
			} );
		} );

		describe( 'popupStructure', () => {
			const getLinkClasses = ( link ) => [ ...link.navpopup.mainDiv.querySelectorAll( 'span[class^=popup_]' ) ].map( ( span ) => span.className );

			test.each( [
				// The default. It has fewer links than 'menus'.
				[ undefined, [ 'popup_menu', 'popup_history' ], [ 'popup_historyfeed', 'popupNavLinks' ] ],
				[ 'shortmenus', [ 'popup_menu', 'popup_history' ], [ 'popup_historyfeed', 'popupNavLinks' ] ],
				[ 'menus', [ 'popup_menu', 'popup_historyfeed' ], [ 'popupNavLinks' ] ],
				[ 'original', [ 'popupNavLinks', 'popup_lastEdit' ], [ 'popup_menu' ] ],
				[ 'nostalgia', [ 'popup_history' ], [ 'popupNavLinks', 'popup_menu', 'popup_lastEdit' ] ],
				[ 'fancy', [ 'popup_lastEdit', 'popup_whatLinksHere' ], [ 'popupNavLinks', 'popup_menu' ] ],
				[ 'fancy2', [ 'popup_lastEdit', 'popup_whatLinksHere' ], [ 'popupNavLinks', 'popup_menu' ] ],
				[ 'lite', [ 'popup_mainlink' ], [ 'popup_history', 'popup_menu' ] ],
				// Unknown structures use the default.
				[ 'unknown', [ 'popup_menu', 'popup_history' ], [ 'popup_historyfeed' ] ]
			] )( '%s', ( structure, included, excluded ) => {
				jest.useFakeTimers();
				if ( structure !== undefined ) {
					setOption( 'popupStructure', structure );
				}
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				const html = link.navpopup.mainDiv.innerHTML;
				for ( const className of included ) {
					expect( html ).toContain( className );
				}
				for ( const className of excluded ) {
					expect( html ).not.toContain( className );
				}
				expect( getLinkClasses( link ).length ).toBeGreaterThan( 0 );
			} );

			test( "'fancy2' puts the links after the title", () => {
				jest.useFakeTimers();
				setOption( 'popupStructure', 'fancy2' );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				const ids = [ ...link.navpopup.mainDiv.querySelectorAll( '[id^=popup]' ) ].map( ( element ) => element.id.replace( /[0-9]+$/, '' ) );
				expect( ids.indexOf( 'popupTitle' ) ).toBeLessThan( ids.indexOf( 'popupTopLinks' ) );
			} );
		} );

		describe( 'popupActionsMenu', () => {
			test.each( [
				[ true, 'actions' ],
				[ false, null ]
			] )( '%s', ( value, menuTitle ) => {
				jest.useFakeTimers();
				setOption( 'popupActionsMenu', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				const firstMenu = link.navpopup.mainDiv.querySelector( '.popup_drop' );
				const firstMenuTitle = firstMenu.querySelector( ':scope > a' );
				expect( firstMenuTitle ? firstMenuTitle.textContent : null ).toBe( menuTitle );
				// Without the actions menu, the title of the page opens the menu.
				expect( firstMenu.querySelector( ':scope > .popup_mainlink' ) === null ).toBe( value );
			} );
		} );

		describe( 'popupAdminLinks', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupAdminLinks', value );
				const link = hover( '<a href="/wiki/User:Example">Example</a>' );
				for ( const className of [ '.popup_protect', '.popup_delete', '.popup_block' ] ) {
					expect( link.navpopup.mainDiv.querySelector( className ) !== null ).toBe( value );
				}
			} );
		} );

		describe( 'popupShortcutKeys', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupShortcutKeys', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				const editLink = link.navpopup.mainDiv.querySelector( '.popup_edit a' );
				expect( editLink.getAttribute( 'popupkey' ) ).toBe( value ? 'e' : null );
				expect( editLink.title.endsWith( ' [e]' ) ).toBe( value );
			} );
		} );

		describe( 'popupHistoricalLinks', () => {
			const getEditOldLink = () => hover( '<a href="/w/index.php?title=Foo&amp;oldid=123">Foo</a>' ).navpopup.mainDiv.querySelector( '.popup_editOld a' );

			test( 'adds links for old revisions', () => {
				jest.useFakeTimers();
				expect( getEditOldLink().href ).toContain( 'oldid=123' );
			} );

			// See the TODO in fillEmptySpans().
			test.failing( 'can leave out the links for old revisions', () => {
				jest.useFakeTimers();
				setOption( 'popupHistoricalLinks', false );
				expect( getEditOldLink() ).toBeNull();
			} );
		} );

		describe( 'popupOnlyArticleLinks', () => {
			test.each( [
				[ true, 'content' ],
				[ false, 'document' ]
			] )( '%s', ( value, expected ) => {
				const content = parseHTML( '<div id="content"></div>' );
				document.body.appendChild( content );
				setOption( 'popupOnlyArticleLinks', value );
				expect( popups.defaultPopupsContainer() ).toBe( expected === 'content' ? content : document );
			} );
		} );

		describe( 'popupMaxWidth', () => {
			test.each( [
				[ undefined, '350px' ],
				[ 500, '500px' ],
				[ false, '' ]
			] )( '%s', ( value, expected ) => {
				jest.useFakeTimers();
				if ( value !== undefined ) {
					setOption( 'popupMaxWidth', value );
				}
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( link.navpopup.mainDiv.style.maxWidth ).toBe( expected );
			} );
		} );

		describe( 'popupTocLinks', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				const toc = parseHTML( '<div id="toc"><a href="/wiki/Foo">Foo</a></div>' );
				document.body.appendChild( toc );
				const tocLink = toc.firstElementChild;
				setOption( 'popupTocLinks', value );
				popups.setupTooltipsLoop( [ tocLink ], 0, 250, 100 );
				expect( tocLink.hasPopup ).toBe( value );
			} );
		} );

		// Links in the popup get their own popups.
		describe( 'popupSubpopups', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupSubpopups', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				const historyLink = link.navpopup.mainDiv.querySelector( '.popup_history a' );
				expect( !!historyLink.hasPopup ).toBe( value );
			} );
		} );

		describe( 'popupDragHandle', () => {
			test( 'only lets you drag the popup while pressing Shift by default', () => {
				jest.useFakeTimers();
				const makeDraggable = jest.spyOn( popups.Navpopup.prototype, 'makeDraggable' );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( makeDraggable ).toHaveBeenCalledWith( null );
				expect( link.navpopup.mainDiv.querySelector( '.popupDragHandle' ) ).toBeNull();
			} );

			test( 'can let you drag the popup by one of its parts', () => {
				jest.useFakeTimers();
				const makeDraggable = jest.spyOn( popups.Navpopup.prototype, 'makeDraggable' );
				setOption( 'popupDragHandle', 'popupTopLinks' );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				const id = 'popupTopLinks' + link.navpopup.idNumber;
				expect( makeDraggable ).toHaveBeenCalledWith( id );
				expect( document.getElementById( id ).classList ).toContain( 'popupDragHandle' );
			} );
		} );

		describe( 'popupAllDabsStubs', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupAllDabsStubs', value );
				const article = new Title( 'Wikipedia:Foo' );
				expect( popups.isDisambig( '{{disambiguation}}', article ) ).toBe( value );
				expect( popups.popupFilterStubDetect( '{{stub}}', {}, article ) ).toBe( value ? 'stub' : '' );
				// Articles always get the special handling.
				expect( popups.isDisambig( '{{disambiguation}}', new Title( 'Foo' ) ) ).toBe( true );
			} );
		} );

		describe( 'popupModifier', () => {
			test( 'only shows the popup while a key is pressed', () => {
				setOption( 'popupModifier', 'shift' );
				const link = parseHTML( '<a href="/wiki/Foo">Foo</a>' );
				document.body.appendChild( link );
				popups.addTooltip( link );
				link.onmouseover( { shiftKey: false } );
				expect( link.navpopup ).toBeUndefined();
				document.dispatchEvent( new window.KeyboardEvent( 'keydown', { shiftKey: true } ) );
				expect( link.navpopup ).toBeDefined();
				link.onmouseout();
			} );
		} );

		describe( 'popupImages', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupImages', value );
				popups.loadImage( new Title( 'File:Example.png' ), { idNumber: 1, visible: true, pending: 0 } );
				expect( FakeXHR.requests.some( ( request ) => request.url.includes( 'prop=imageinfo' ) ) ).toBe( value );
			} );
		} );

		// Shows a preview of the file page for links that are images.
		describe( 'imagePopupsForImages', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'imagePopupsForImages', value );
				hover( '<a href="/wiki/File:Example.png"><img src="https://example.org/Example.png"></a>' );
				expect( FakeXHR.requests.some( ( request ) => request.url.includes( 'prop=revisions|imageinfo' ) ) ).toBe( value );
			} );
		} );

		describe( 'popupThumbAction', () => {
			let element, navpopup;
			const insertImage = () => {
				element = parseHTML( '<div><a id="popupImageLink4"><img id="popupImg4"></a></div>' );
				document.body.appendChild( element );
				navpopup = { idNumber: 4 };
				pg.current.article = new Title( 'Foo' );
				popups.popupsInsertImage( 4, navpopup, download( { query: { pages: [ { title: 'File:Example.png', imageinfo: [ {
					url: 'https://upload.example.org/Example.png',
					thumburl: 'https://upload.example.org/60px-Example.png',
					descriptionurl: 'https://en.wikipedia.org/wiki/File:Example.png',
					mime: 'image/png'
				} ] } ] } } ) );
				return element.querySelector( 'a' );
			};

			test( "'imagepage' links to the file page", () => {
				jest.useFakeTimers();
				const anchor = insertImage();
				expect( anchor.href ).toBe( 'https://en.wikipedia.org/wiki/File:Example.png' );
				expect( anchor.onclick ).toBeNull();
			} );

			test( "'sizetoggle' makes the image bigger when it's clicked", () => {
				setOption( 'popupThumbAction', 'sizetoggle' );
				const anchor = insertImage();
				expect( typeof anchor.onclick ).toBe( 'function' );
				expect( anchor.title ).toBe( 'Click to toggle image size' );
			} );

			test( "'linkfull' links to the full size image", () => {
				setOption( 'popupThumbAction', 'linkfull' );
				const anchor = insertImage();
				expect( anchor.href ).toBe( 'https://upload.example.org/Example.png' );
				expect( anchor.title ).toBe( 'Open full-size image' );
			} );
		} );

		describe( 'popupFixRedirs', () => {
			test.each( [
				[ true, 'Redirects to: (Fix target or target & label)' ],
				[ false, 'Redirects to ' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupFixRedirs', value );
				const html = popups.redirLink( 'New page', new Title( 'Old page' ) );
				expect( textOf( html ) ).toBe( expected );
			} );
		} );

		describe( 'popupRedirAutoClick', () => {
			test.each( [
				[ undefined, 'wpDiff' ],
				[ 'wpSave', 'wpSave' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupFixRedirs', true );
				if ( value ) {
					setOption( 'popupRedirAutoClick', value );
				}
				const links = parseHTML( '<div>' + popups.redirLink( 'New page', new Title( 'Old page' ) ) + '</div>' ).querySelectorAll( 'a' );
				for ( const link of links ) {
					expect( new URL( link.href ).searchParams.get( 'autoclick' ) ).toBe( expected );
				}
			} );
		} );

		describe( 'popupFixDabs', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupFixDabs', value );
				const element = createPopupElements( 5, 'popupFixDab' );
				const article = new Title( 'Mercury' );
				popups.makeFixDabs( '{{disambiguation}}\n* [[Mercury (planet)]]\n* [[Mercury (element)]]', { idNumber: 5, article, originalArticle: article } );
				const fixLinks = [ ...element.querySelectorAll( 'a' ) ].map( ( link ) => link.textContent );
				expect( fixLinks ).toEqual( value ? [ 'Mercury\u00a0(element)', 'Mercury\u00a0(planet)', 'wiktionary:Mercury', 'remove\u00a0this\u00a0link' ] : [] );
			} );
		} );

		describe( 'popupDabsAutoClick', () => {
			test.each( [
				[ undefined, 'wpDiff' ],
				[ 'wpSave', 'wpSave' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupDabsAutoClick', value );
				}
				for ( const params of getDabLinks() ) {
					expect( params.get( 'autoclick' ) ).toBe( expected );
				}
			} );
		} );

		describe( 'popupRedlinkRemoval', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupRedlinkRemoval', value );
				const link = hover( '<a href="/w/index.php?title=Foo&amp;action=edit&amp;redlink=1" class="new">Foo</a>' );
				const redlinkElement = link.navpopup.mainDiv.querySelector( '[id^=popupRedlink]' );
				expect( redlinkElement.textContent ).toBe( value ? 'remove\u00a0this\u00a0link' : '' );
			} );
		} );

		describe( 'popupRedlinkAutoClick', () => {
			test.each( [
				[ undefined, 'wpDiff' ],
				[ 'wpSave', 'wpSave' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupRedlinkAutoClick', value );
				}
				expect( linkParams( popups.popupRedlinkHTML( new Title( 'Foo' ) ) ).get( 'autoclick' ) ).toBe( expected );
			} );
		} );

		describe( 'popupWatchDisambiggedPages', () => {
			test.each( [
				// Use the user's preferences.
				[ null, null ],
				[ true, 'true' ],
				[ false, 'false' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupWatchDisambiggedPages', value );
				for ( const params of getDabLinks() ) {
					expect( params.get( 'autowatch' ) ).toBe( expected );
				}
			} );
		} );

		describe( 'popupWatchRedirredPages', () => {
			test.each( [
				// Use the user's preferences.
				[ null, null ],
				[ true, 'true' ],
				[ false, 'false' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupFixRedirs', true );
				setOption( 'popupWatchRedirredPages', value );
				const links = parseHTML( '<div>' + popups.redirLink( 'New page', new Title( 'Old page' ) ) + '</div>' ).querySelectorAll( 'a' );
				expect( links ).toHaveLength( 2 );
				for ( const link of links ) {
					expect( new URL( link.href ).searchParams.get( 'autowatch' ) ).toBe( expected );
				}
			} );
		} );

		describe( 'popupNavLinks', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupStructure', 'original' );
				setOption( 'popupNavLinks', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( link.navpopup.mainDiv.querySelector( '.popupNavLinks' ) !== null ).toBe( value );
				// The title of the page is always there.
				expect( link.navpopup.mainDiv.querySelector( '.popup_mainlink' ).textContent ).toBe( 'Foo' );
			} );

			// See the TODO in pg.structures.menus.popupTopLinks().
			test.failing( 'also leaves out the menus of the default structure', () => {
				jest.useFakeTimers();
				setOption( 'popupNavLinks', false );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( link.navpopup.mainDiv.querySelector( '.popup_menu' ) ).toBeNull();
			} );

			test( 'also leaves out the links for redirect targets', () => {
				setOption( 'popupNavLinks', false );
				expect( textOf( popups.redirLink( 'New page', new Title( 'Old page' ) ) ) ).toBe( ' Redirects to New page' );
			} );
		} );

		describe( 'popupLastEditLink', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupStructure', 'original' );
				setOption( 'popupLastEditLink', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( link.navpopup.mainDiv.querySelector( '.popup_lastEdit' ) !== null ).toBe( value );
			} );

			// See the TODO in pg.structures.menus.popupTopLinks().
			test.failing( 'also leaves out the link in the menus of the default structure', () => {
				jest.useFakeTimers();
				setOption( 'popupLastEditLink', false );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( link.navpopup.mainDiv.querySelector( '.popup_lastEdit' ) ).toBeNull();
			} );
		} );

		const editCounterUrl = () => parseHTML( popups.editCounterLink( { article: new Title( 'User:Foo bar' ), text: 'count' } ) ).href;

		describe( 'popupEditCounterTool', () => {
			test.each( [ 'supercount', 'soxred', 'unknown' ] )( "uses XTools for '%s'", ( value ) => {
				setOption( 'popupEditCounterTool', value );
				expect( editCounterUrl() ).toBe( 'https://xtools.wmflabs.org/ec?user=Foo%20bar&project=en.wikipedia&uselang=en' );
			} );

			test( "'custom' uses popupEditCounterUrl", () => {
				mw.config.set( 'wgDBname', 'enwiki' );
				setOption( 'popupEditCounterTool', 'custom' );
				setOption( 'popupEditCounterUrl', 'https://example.org/count?user=$1&db=$2' );
				expect( editCounterUrl() ).toBe( 'https://example.org/count?user=Foo%20bar&db=enwiki_p' );
			} );
		} );

		describe( 'popupEditCounterUrl', () => {
			test( 'is only used with the custom edit counter tool', () => {
				setOption( 'popupEditCounterUrl', 'https://example.org/count?user=$1' );
				expect( editCounterUrl() ).toContain( 'xtools' );
				setOption( 'popupEditCounterTool', 'custom' );
				expect( editCounterUrl() ).toBe( 'https://example.org/count?user=Foo%20bar' );
			} );
		} );

		describe( 'popupPreviews', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupPreviews', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				respondWithPage( 'The text of the page.' );
				const preview = document.getElementById( 'popupPreview' + link.navpopup.idNumber );
				expect( preview.textContent.trim() ).toBe( value ? 'The text of the page.' : '' );
			} );
		} );

		describe( 'popupSummaryData', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupSummaryData', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				respondWithPage( 'The text of the page with a [[link]].' );
				const data = document.getElementById( 'popupData' + link.navpopup.idNumber );
				expect( data.textContent.includes( '1\u00a0wikiLink' ) ).toBe( value );
			} );
		} );

		describe( 'popupUserInfo', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupUserInfo', value );
				hover( '<a href="/wiki/User:Foo">Foo</a>' );
				expect( FakeXHR.requests.some( ( request ) => request.url.includes( 'list=users' ) ) ).toBe( value );
			} );

			test( 'can show user information even with simplePopups', () => {
				jest.useFakeTimers();
				setOption( 'simplePopups', true );
				hover( '<a href="/wiki/User:Foo">Foo</a>' );
				expect( FakeXHR.requests ).toHaveLength( 0 );
				setOption( 'popupUserInfo', true );
				hover( '<a href="/wiki/User:Bar">Bar</a>' );
				expect( FakeXHR.requests ).toHaveLength( 1 );
				expect( FakeXHR.requests[ 0 ].url ).toContain( 'list=users' );
			} );
		} );

		describe( 'popupLastModified', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupLastModified', value );
				const lastModified = new Date( Date.now() - ( 3 * 24 + 5 ) * 60 * 60 * 1000 );
				expect( popups.popupFilterLastModified( 'text', { lastModified } ) ).toBe( value ? '3&nbsp;days&nbsp;5&nbsp;hours&nbsp;old' : '' );
			} );
		} );

		describe( 'popupDiffDates', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupDiffDates', value );
				const preview = showDiff( 'one', 'two' );
				expect( preview.querySelector( '.popup_diff_dates' ) !== null ).toBe( value );
			} );
		} );

		describe( 'popupOnEditSelection', () => {
			let form;

			beforeEach( () => {
				jest.useFakeTimers();
				form = createEditForm( 'Before [[Foo bar|label]] after' );
			} );

			afterEach( () => {
				delete document.editform;
			} );

			test.each( [
				[ 'cursor', true ],
				[ true, true ],
				[ false, false ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupOnEditSelection', value );
				form.wpTextbox1.onmouseup = null;
				popups.setupTooltips( null, false, true );
				expect( form.wpTextbox1.onmouseup === popups.doSelectionPopup ).toBe( expected );
			} );

			test( "'boxpreview' shows a preview of the selection above the edit box", () => {
				setOption( 'popupOnEditSelection', 'boxpreview' );
				form.wpTextbox1.setSelectionRange( 7, 24 );
				popups.doSelectionPopup();
				const preview = document.getElementById( 'selectionPreview' );
				expect( preview.nextElementSibling ).toBe( form.wpTextbox1 );
				expect( preview.textContent.trim() ).toBe( 'label' );
			} );
		} );

		describe( 'popupImageLinks', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupImageLinks', value );
				popups.loadAPIPreview( 'imagepagepreview', new Title( 'File:Example.png' ), { idNumber: 7, visible: true, pending: 0 } );
				expect( FakeXHR.requests[ 0 ].url.includes( 'list=imageusage' ) ).toBe( value );
			} );
		} );

		describe( 'popupShowGender', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupShowGender', value );
				const html = popups.APIuserInfoPreviewHTML( new Title( 'User:Example' ), download( { query: { users: [ { name: 'Example', gender: 'female', editcount: 1 } ] } } ) );
				expect( textOf( html ).includes( 'she/her' ) ).toBe( value );
			} );
		} );
	} );

	describe( 'edit summary options', () => {
		/**
		 * Gets the URL parameters of a revert link in a popup for an old revision.
		 *
		 * @param {string} href The URL of the link that the popup is for
		 * @return {URLSearchParams}
		 */
		function getRevertParams( href ) {
			pg.current.link = parseHTML( '<a href="' + href + '">Foo</a>' );
			return linkParams( popups.wikiLink( { article: new Title( 'Foo' ), action: 'revert', text: 'revert', oldid: '123' } ) );
		}

		describe( 'popupRevertSummaryPrompt', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupRevertSummaryPrompt', value );
				expect( getRevertParams( '/w/index.php?title=Foo&oldid=123' ).get( 'autosummaryprompt' ) ).toBe( value ? 'true' : null );
			} );

			test( 'asks for the edit summary when the edit page opens', () => {
				const prompt = jest.spyOn( window, 'prompt' ).mockReturnValue( null );
				const form = createEditForm( 'Text' );
				jest.spyOn( mw.util, 'getParamValue' ).mockImplementation( ( name ) => ( { autosummary: 'Summary', autosummaryprompt: 'true' } )[ name ] || null );
				popups.autoEditSetSummary();
				expect( prompt ).toHaveBeenCalledWith( expect.any( String ), 'Summary' );
				// The user pressed cancel, so the summary is not changed.
				expect( form.wpSummary.value ).toBe( '' );
				delete document.editform;
			} );
		} );

		// Nothing reads these options. See the TODO in setOptions().
		describe.each( [
			[ 'popupRevertSummary', 'Revert to revision %s using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' ],
			[ 'popupExtendedRevertSummary', 'Revert to revision dated %s by %s, oldid %s using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' ],
			[ 'popupRevertToPreviousSummary', 'Revert to the revision prior to revision %s using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' ]
		] )( '%s', ( name, defaultValue ) => {
			test( 'has a default, but is not used', () => {
				expect( popups.getValueOf( name ) ).toBe( defaultValue );
				setOption( name, 'My summary' );
				expect( getRevertParams( '/w/index.php?title=Foo&oldid=123' ).get( 'autosummary' ) ).not.toContain( 'My summary' );
				expect( getRevertParams( '/w/index.php?title=Foo&diff=prev&oldid=123' ).get( 'autosummary' ) ).not.toContain( 'My summary' );
			} );
		} );

		/**
		 * Gets the edit summary that the edit page uses for a revert link.
		 *
		 * @param {URLSearchParams} params The URL parameters of the revert link
		 * @return {string}
		 */
		function getRevertSummary( params ) {
			return popups.getRvSummary( params.get( 'autosummary' ), JSON.stringify( { query: { pages: [ { revisions: [ { revid: 123, timestamp: '2024-01-02T03:04:05Z', user: 'Example' } ] } ] } } ) );
		}

		describe( 'popupQueriedRevertSummary', () => {
			test( 'has the revision ID, date and user', () => {
				const params = getRevertParams( '/w/index.php?title=Foo&oldid=123' );
				expect( params.get( 'autorv' ) ).toBe( '123' );
				expect( getRevertSummary( params ) ).toBe( 'Revert to revision 123 dated 2024-01-02 03:04:05 by Example using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' );
			} );

			test( 'can be changed', () => {
				setOption( 'popupQueriedRevertSummary', 'Back to $1 by $3 ($2)' );
				expect( getRevertSummary( getRevertParams( '/w/index.php?title=Foo&oldid=123' ) ) ).toBe( 'Back to 123 by Example (2024-01-02 03:04:05)' );
			} );

			// See the TODO in wikiLink().
			test.failing( 'can have characters that are special in URLs', () => {
				setOption( 'popupQueriedRevertSummary', 'Rv $1 & #2' );
				expect( getRevertSummary( getRevertParams( '/w/index.php?title=Foo&oldid=123' ) ) ).toBe( 'Rv 123 & #2' );
			} );
		} );

		describe( 'popupQueriedRevertToPreviousSummary', () => {
			test( 'is used for links to the previous revision', () => {
				const href = '/w/index.php?title=Foo&diff=prev&oldid=123';
				expect( getRevertSummary( getRevertParams( href ) ) ).toBe( 'Revert to the revision prior to revision 123 dated 2024-01-02 03:04:05 by Example using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' );
				setOption( 'popupQueriedRevertToPreviousSummary', 'Before $1 by $3' );
				expect( getRevertSummary( getRevertParams( href ) ) ).toBe( 'Before 123 by Example' );
			} );
		} );

		describe( 'popupFixDabsSummary', () => {
			test( 'has the disambiguation page and the new link target', () => {
				expect( getDabLinks()[ 0 ].get( 'autosummary' ) ).toBe( 'Disambiguate [[Mercury]] to [[Mercury (planet)]] using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' );
				setOption( 'popupFixDabsSummary', 'From %s to %s' );
				expect( getDabLinks()[ 0 ].get( 'autosummary' ) ).toBe( 'From Mercury to Mercury (planet)' );
			} );
		} );

		describe( 'popupFixRedirsSummary', () => {
			test( 'has the redirect and its target', () => {
				setOption( 'popupFixRedirs', true );
				const getSummary = () => parseHTML( '<div>' + popups.redirLink( 'New page', new Title( 'Old page' ) ) + '</div>' ).querySelector( 'a' ).href;
				expect( new URL( getSummary() ).searchParams.get( 'autosummary' ) ).toBe( 'Redirect bypass from [[Old page]] to [[New page]] using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' );
				setOption( 'popupFixRedirsSummary', 'From %s to %s' );
				expect( new URL( getSummary() ).searchParams.get( 'autosummary' ) ).toBe( 'From Old page to New page' );
			} );
		} );

		describe( 'popupRedlinkSummary', () => {
			test( 'has the name of the red link', () => {
				const getSummary = () => linkParams( popups.popupRedlinkHTML( new Title( 'Foo' ) ) ).get( 'autosummary' );
				expect( getSummary() ).toBe( 'Removing link to empty page [[Foo]] using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' );
				setOption( 'popupRedlinkSummary', 'Unlink %s' );
				expect( getSummary() ).toBe( 'Unlink Foo' );
			} );
		} );

		describe( 'popupRmDabLinkSummary', () => {
			test( 'has the disambiguation page', () => {
				const getSummary = () => getDabLinks().pop().get( 'autosummary' );
				expect( getSummary() ).toBe( 'Remove link to dab page [[Mercury]] using [[:en:Wikipedia:Tools/Navigation_popups|popups]]' );
				setOption( 'popupRmDabLinkSummary', 'Unlink %s' );
				expect( getSummary() ).toBe( 'Unlink Mercury' );
			} );
		} );
	} );

	describe( 'preview options', () => {
		const navpopup = () => ( { idNumber: 8, visible: true, pending: 0 } );

		describe( 'popupHistoryPreviewLimit', () => {
			test.each( [
				[ undefined, 'rvlimit=25' ],
				[ 10, 'rvlimit=10' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupHistoryPreviewLimit', value );
				}
				popups.loadAPIPreview( 'history', new Title( 'Foo' ), navpopup() );
				expect( FakeXHR.requests[ 0 ].url ).toContain( expected );
			} );
		} );

		const getRequests = () => FakeXHR.requests.map( ( request ) => request.url );

		describe( 'popupCategoryMembers', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupCategoryMembers', value );
				hover( '<a href="/wiki/Category:Foo">Foo</a>' );
				expect( getRequests().some( ( url ) => url.includes( 'list=categorymembers' ) ) ).toBe( value );
			} );
		} );

		describe( 'popupPreviewDiffs', () => {
			test.each( [ true, false ] )( '%s', async ( value ) => {
				jest.useFakeTimers();
				pg.api.client.get = jest.fn( () => $.Deferred().promise() );
				setOption( 'popupPreviewDiffs', value );
				hover( '<a href="/w/index.php?title=Foo&amp;diff=456&amp;oldid=123">diff</a>' );
				await flushPromises();
				expect( pg.api.client.get.mock.calls.some( ( [ params ] ) => params.action === 'compare' ) ).toBe( value );
				// Without diff previews, the popup shows the old revision.
				expect( getRequests().some( ( url ) => url.includes( 'revids=123&prop=revisions|pageprops' ) ) ).toBe( !value );
			} );
		} );

		describe( 'popupPreviewHistory', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupPreviewHistory', value );
				hover( '<a href="/w/index.php?title=Foo&amp;action=history">history</a>' );
				expect( getRequests().some( ( url ) => url.includes( '&prop=revisions&rvlimit=' ) ) ).toBe( value );
			} );
		} );

		describe( 'popupContribsPreviewLimit', () => {
			test.each( [
				[ undefined, 'uclimit=25' ],
				[ 10, 'uclimit=10' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupContribsPreviewLimit', value );
				}
				popups.loadAPIPreview( 'contribs', new Title( 'User:Foo' ), navpopup() );
				expect( FakeXHR.requests[ 0 ].url ).toContain( expected );
			} );
		} );

		/**
		 * Makes a preview of some wikitext.
		 *
		 * @param {string} wikitext
		 * @param {string} [title]
		 * @return {string} The text of the preview
		 */
		function makePreview( wikitext, title = 'Foo' ) {
			const article = new Title( title );
			const previewmaker = popups.prepPreviewmaker( wikitext, article, { idNumber: 9, article } );
			previewmaker.makePreview();
			return textOf( previewmaker.html ).replace( /\s+/g, ' ' ).trim();
		}

		describe( 'popupPreviewKillTemplates', () => {
			test.each( [
				[ true, 'Before after.' ],
				[ false, 'Before {{template}} after.' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupPreviewKillTemplates', value );
				expect( makePreview( 'Before {{template}} after.' ) ).toBe( expected );
			} );
		} );

		describe( 'popupPreviewRawTemplates', () => {
			test.each( [
				[ true, '{{{1}}} is [[linked]].' ],
				[ false, '{{{1}}} is linked.' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupPreviewRawTemplates', value );
				const element = createPopupElements( 10, 'popupPreview' );
				const article = new Title( 'Template:Example' );
				popups.insertArticlePreview( { data: '{{{1}}} is [[linked]].' }, article, { idNumber: 10, article } );
				expect( element.textContent.trim() ).toBe( expected );
			} );
		} );

		describe( 'popupPreviewFirstParOnly', () => {
			test.each( [
				[ true, 'One.' ],
				[ false, 'One. Two.' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupPreviewFirstParOnly', value );
				expect( makePreview( 'One.\n\nTwo.' ) ).toBe( expected );
			} );
		} );

		describe( 'popupMaxPreviewSentences', () => {
			test.each( [
				[ undefined, 'One. Two. Three. Four. Five.' ],
				[ 2, 'One. Two.' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupMaxPreviewSentences', value );
				}
				expect( makePreview( 'One. Two. Three. Four. Five. Six.' ) ).toBe( expected );
			} );
		} );

		describe( 'popupMaxPreviewCharacters', () => {
			// Five sentences with 39 characters each, and a space after each one.
			const sentences = Array.from( { length: 5 }, ( unused, i ) => 'Sentence ' + i + ' has some words in it, okay.' ).join( ' ' );

			test.each( [
				[ undefined, 5 ],
				[ 100, 2 ]
			] )( '%s', ( value, sentenceCount ) => {
				if ( value ) {
					setOption( 'popupMaxPreviewCharacters', value );
				}
				// It leaves out whole sentences until the preview is short enough.
				expect( makePreview( sentences ).split( '.' ).length - 1 ).toBe( sentenceCount );
			} );
		} );
	} );

	describe( 'technical options', () => {
		describe( 'removeTitles', () => {
			test.each( [
				[ true, '', 'Hint' ],
				// The main link has the name of the page instead.
				[ false, 'Hint', 'Foo' ]
			] )( '%s', ( value, linkTitle, mainLinkTitle ) => {
				jest.useFakeTimers();
				setOption( 'removeTitles', value );
				const link = hover( '<a href="/wiki/Foo" title="Hint">Foo</a>' );
				expect( link.title ).toBe( linkTitle );
				expect( link.navpopup.mainDiv.querySelector( '.popup_mainlink a' ).title ).toBe( mainLinkTitle );
			} );
		} );

		describe( 'popupAppendRedirNavLinks', () => {
			test.each( [
				[ true, '<hr>' ],
				[ false, '<br>' ]
			] )( '%s', ( value, start ) => {
				setOption( 'popupAppendRedirNavLinks', value );
				const html = popups.redirLink( 'New page', new Title( 'Old page' ) );
				expect( html.startsWith( start ) || html.startsWith( start.replace( '>', ' />' ) ) ).toBe( true );
				// Without the navigation links, there's a link to the redirect target.
				expect( parseHTML( '<div>' + html + '</div>' ).querySelector( 'a' ) === null ).toBe( value );
			} );
		} );

		describe( 'popupNavLinkSeparator', () => {
			test.each( [
				[ undefined, 'edit \u22c5 history' ],
				[ ' | ', 'edit | history' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupNavLinkSeparator', value );
				}
				expect( textOf( popups.navlinkStringToHTML( '<<edit>>*<<history>>', new Title( 'Foo' ), {} ) ) ).toBe( expected );
			} );
		} );

		describe( 'popupLazyDownloads', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupLazyDownloads', value );
				const navpopup = new popups.Navpopup();
				popups.loadAPIPreview( 'backlinks', new Title( 'Foo' ), navpopup );
				expect( FakeXHR.requests.length ).toBe( value ? 0 : 1 );
				navpopup.unhide();
				expect( FakeXHR.requests ).toHaveLength( 1 );
				navpopup.banish();
			} );
		} );

		describe( 'popupLazyPreviews', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupLazyPreviews', value );
				setOption( 'popupSummaryData', false );
				const navpopup = new popups.Navpopup();
				navpopup.idNumber = 11;
				const article = new Title( 'Foo' );
				Object.assign( navpopup, { redir: 0, article, originalArticle: article } );
				const element = createPopupElements( 11, 'popupPreview' );
				popups.insertPreview( { owner: navpopup, data: 'The text of the page.' } );
				expect( element.textContent.trim() ).toBe( value ? '' : 'The text of the page.' );
				navpopup.unhide();
				expect( element.textContent.trim() ).toBe( 'The text of the page.' );
				navpopup.banish();
			} );
		} );
	} );

	describe( 'experimental and undocumented options', () => {
		const pageInfo = ( data ) => {
			const article = new Title( 'Foo' );
			return popups.getPageInfo( data, { owner: { article }, lastModified: null } );
		};

		describe( 'extraPopupFilters', () => {
			test( 'adds information to the summary data', () => {
				setOption( 'extraPopupFilters', [ ( data ) => data.length + ' characters' ] );
				expect( pageInfo( 'Some text' ) ).toBe( '9&nbsp;bytes, 0&nbsp;wikiLinks, 0&nbsp;images, 0&nbsp;categories, 9 characters' );
			} );
		} );

		describe( 'popupActiveNavlinks', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupActiveNavlinks', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				const historyLink = link.navpopup.mainDiv.querySelector( '.popup_history a' );
				expect( !!historyLink.hasPopup ).toBe( value );
			} );
		} );

		describe( 'popupAnchorRegexp', () => {
			test( 'finds the sections that anchor templates link to', () => {
				const wikitext = 'Intro\n{{anchor|Foo}}One\n{{my anchor|Bar}}Two';
				expect( popups.anchorize( wikitext, 'Foo' ) ).toBe( '{{anchor|Foo}}One\n{{my anchor|Bar}}Two' );
				expect( popups.anchorize( wikitext, 'Bar' ) ).toBe( wikitext );
				setOption( 'popupAnchorRegexp', 'my anchor' );
				expect( popups.anchorize( wikitext, 'Bar' ) ).toBe( '{{my anchor|Bar}}Two' );
			} );
		} );

		describe( 'popupDabRegexp', () => {
			afterEach( () => {
				delete window.popupDabRegexp;
				delete pg.option.popupDabRegexp;
				popups.setRegexps();
			} );

			test( 'finds disambiguation pages', () => {
				const article = new Title( 'Foo' );
				expect( popups.isDisambig( '{{disambiguation}}', article ) ).toBe( true );
				expect( popups.isDisambig( '{{dab}}', article ) ).toBe( true );
				expect( popups.isDisambig( '{{my dab}}', article ) ).toBe( false );
				setOption( 'popupDabRegexp', '\\{\\{my dab\\}\\}' );
				popups.setRegexps();
				expect( popups.isDisambig( '{{my dab}}', article ) ).toBe( true );
				expect( popups.isDisambig( '{{disambiguation}}', article ) ).toBe( false );
			} );
		} );

		describe( 'popupDabWiktionary', () => {
			test.each( [
				[ 'last', [ 'Mercury\u00a0(planet)', 'wiktionary:Mercury', 'remove\u00a0this\u00a0link' ] ],
				[ 'first', [ 'wiktionary:Mercury', 'Mercury\u00a0(planet)', 'remove\u00a0this\u00a0link' ] ],
				[ '', [ 'Mercury\u00a0(planet)', 'remove\u00a0this\u00a0link' ] ]
			] )( "'%s'", ( value, expected ) => {
				setOption( 'popupDabWiktionary', value );
				const links = popups.listLinks( '{{disambiguation}}\n* [[Mercury (planet)]]', new Title( 'Mercury (disambiguation)' ) );
				expect( links.map( ( link ) => parseHTML( link ).textContent ) ).toEqual( expected );
			} );
		} );

		describe( 'popupDebugging', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupDebugging', value );
				const element = createPopupElements( 12, 'popupError' );
				popups.debugData( { idNumber: 12, pending: 1 } );
				expect( element.textContent ).toBe( value ? 'idNumber=12, pending=1' : '' );
			} );
		} );

		describe( 'popupDiffContextCharacters', () => {
			test.each( [
				[ undefined, 40 ],
				[ 10, 10 ]
			] )( '%s', ( value, context ) => {
				if ( value ) {
					setOption( 'popupDiffContextCharacters', value );
				}
				const words = Array.from( { length: 80 }, ( unused, i ) => 'w' + i );
				const newWords = [ ...words ];
				newWords[ 40 ] = 'changed';
				setOption( 'popupDiffDates', false );
				const preview = showDiff( words.join( ' ' ), newWords.join( ' ' ) );
				const text = preview.textContent;
				// The text before the change and the text after it.
				expect( text.indexOf( 'w40' ) ).toBe( context );
				expect( text.length - text.indexOf( 'changed' ) - 'changed'.length ).toBe( context );
			} );
		} );

		describe( 'popupDiffContextLines', () => {
			/**
			 * Gets the unchanged lines that a diff shows around a change in line 10.
			 *
			 * @return {string[]}
			 */
			function getContextLines() {
				setOption( 'popupDiffDates', false );
				const lines = Array.from( { length: 21 }, ( unused, i ) => 'line ' + i );
				const newLines = [ ...lines ];
				newLines[ 10 ] = 'changed';
				const html = showDiff( lines.join( '\n' ), newLines.join( '\n' ) ).innerHTML;
				return html.match( /line [0-9]+/g ).filter( ( line ) => line !== 'line 10' );
			}

			test( 'shows two lines before and after a change by default', () => {
				expect( getContextLines() ).toEqual( [ 'line 8', 'line 9', 'line 11', 'line 12' ] );
			} );

			// See the TODOs in insertDiff() and stripOuterCommonLines().
			test.failing( 'can show fewer lines', () => {
				setOption( 'popupDiffContextLines', 0 );
				expect( getContextLines() ).toEqual( [] );
			} );

			test.failing( 'can show more lines', () => {
				setOption( 'popupDiffContextLines', 3 );
				expect( getContextLines() ).toEqual( [ 'line 7', 'line 8', 'line 9', 'line 11', 'line 12', 'line 13' ] );
			} );
		} );

		// Nothing reads this option. See the TODO in setOptions().
		describe( 'popupDiffDatePrinter', () => {
			test( 'has a default, but is not used', () => {
				expect( popups.getValueOf( 'popupDiffDatePrinter' ) ).toBe( 'toLocaleString' );
			} );
		} );

		describe( 'popupDiffMaxLines', () => {
			test.each( [
				[ undefined, false ],
				[ 5, true ]
			] )( '%s', ( value, truncated ) => {
				if ( value ) {
					setOption( 'popupDiffMaxLines', value );
				}
				const lines = Array.from( { length: 20 }, ( unused, i ) => 'line ' + i );
				const newLines = lines.map( ( line ) => line + ' changed' );
				const text = showDiff( lines.join( '\n' ), newLines.join( '\n' ) ).textContent;
				expect( text.includes( 'Diff truncated for performance reasons' ) ).toBe( truncated );
				expect( text.includes( 'line 19' ) ).toBe( !truncated );
			} );
		} );

		describe( 'popupDraggable', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				const makeDraggable = jest.spyOn( popups.Navpopup.prototype, 'makeDraggable' );
				setOption( 'popupDraggable', value );
				hover( '<a href="/wiki/Foo">Foo</a>' );
				expect( makeDraggable.mock.calls.length > 0 ).toBe( value );
			} );
		} );

		describe( 'popupFilters', () => {
			test( 'chooses the summary data', () => {
				expect( pageInfo( 'Some [[text]]' ) ).toBe( '13&nbsp;bytes, 1&nbsp;wikiLink, 0&nbsp;images, 0&nbsp;categories' );
				// In common.js, users write the names of the filters.
				setOption( 'popupFilters', [ 'popupFilterCountLinks' ] );
				expect( pageInfo( 'Some [[text]]' ) ).toBe( '1&nbsp;wikiLink' );
				setOption( 'popupFilters', [ popups.popupFilterPageSize ] );
				expect( pageInfo( 'Some [[text]]' ) ).toBe( '13&nbsp;bytes' );
			} );
		} );

		describe( 'popupHistoryLimit', () => {
			test.each( [
				[ undefined, 'rvlimit=50' ],
				[ 100, 'rvlimit=100' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupHistoryLimit', value );
				}
				popups.getHistoryInfo( 'Foo', () => {} );
				expect( FakeXHR.requests[ 0 ].url ).toContain( expected );
			} );
		} );

		describe( 'popupImageSize', () => {
			test.each( [
				[ undefined, 60 ],
				[ 100, 100 ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupImageSize', value );
				}
				document.body.appendChild( parseHTML( '<div><a id="popupImageLink13"><img id="popupImg13"></a></div>' ) );
				pg.current.article = new Title( 'Foo' );
				popups.popupsInsertImage( 13, { idNumber: 13 }, download( { query: { pages: [ { title: 'File:Example.png', imageinfo: [ { url: 'https://upload.example.org/Example.png', thumburl: 'https://upload.example.org/200px-Example.png', descriptionurl: 'https://en.wikipedia.org/wiki/File:Example.png', mime: 'image/png' } ] } ] } } ) );
				expect( document.getElementById( 'popupImg13' ).width ).toBe( expected );
			} );
		} );

		describe( 'popupImageSizeLarge', () => {
			test.each( [
				[ undefined, 'iiurlwidth=200' ],
				[ 400, 'iiurlwidth=400' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupImageSizeLarge', value );
				}
				popups.loadImage( new Title( 'File:Example.png' ), { idNumber: 14, visible: true, pending: 0 } );
				expect( FakeXHR.requests[ 0 ].url ).toContain( expected );
			} );
		} );

		describe( 'popupImageVarsRegexp', () => {
			afterEach( () => {
				delete window.popupImageVarsRegexp;
				delete pg.option.popupImageVarsRegexp;
				popups.setRegexps();
			} );

			test( 'finds images in infoboxes', () => {
				const wikitext = '{{Infobox\n| image = One.jpg\n}}';
				const otherWikitext = '{{Infobox\n| picture = Two.jpg\n}}';
				expect( popups.getValidImageFromWikiText( wikitext ) ).toBe( 'File:One.jpg' );
				expect( popups.getValidImageFromWikiText( otherWikitext ) ).toBeNull();
				setOption( 'popupImageVarsRegexp', 'picture' );
				popups.setRegexps();
				expect( popups.getValidImageFromWikiText( otherWikitext ) ).toBe( 'File:Two.jpg' );
			} );
		} );

		describe( 'popupLinksNewWindow', () => {
			const getOnclick = ( id ) => parseHTML( popups.navlinkStringToHTML( '<<' + id + '>>', new Title( 'Foo' ), {} ) ).querySelector( 'a' ).getAttribute( 'onclick' );

			test( 'opens the links in a new window by default', () => {
				expect( getOnclick( 'lastContrib' ) ).toBe( "pg.fn.getLastContrib('Foo',true);return false;" );
				expect( getOnclick( 'sinceMe' ) ).toBe( "pg.fn.getDiffSinceMyEdit('Foo',true);return false;" );
			} );

			test( 'can open the links in the same window', () => {
				setOption( 'popupLinksNewWindow', { lastContrib: false } );
				expect( getOnclick( 'lastContrib' ) ).toBe( "pg.fn.getLastContrib('Foo',false);return false;" );
			} );

			test( 'can open other links in a new window', () => {
				setOption( 'popupLinksNewWindow', { history: true } );
				const link = parseHTML( popups.navlinkStringToHTML( '<<history>>', new Title( 'Foo' ), {} ) ).querySelector( 'a' );
				expect( link.target ).toBe( '_blank' );
			} );
		} );

		describe( 'popupMinorReverts', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				setOption( 'popupMinorReverts', value );
				pg.current.link = parseHTML( '<a href="/w/index.php?title=Foo&amp;oldid=123">Foo</a>' );
				const params = linkParams( popups.wikiLink( { article: new Title( 'Foo' ), action: 'revert', text: 'revert', oldid: '123' } ) );
				expect( params.get( 'autominor' ) ).toBe( value ? 'true' : null );
			} );
		} );

		describe( 'popupModifierAction', () => {
			test( "'disable' hides the popup while the key is pressed", () => {
				setOption( 'popupModifier', 'alt' );
				setOption( 'popupModifierAction', 'disable' );
				const link = parseHTML( '<a href="/wiki/Foo">Foo</a>' );
				popups.addTooltip( link );
				link.onmouseover( { altKey: true } );
				expect( link.navpopup ).toBeUndefined();
				link.onmouseover( { altKey: false } );
				expect( link.navpopup ).toBeDefined();
				link.onmouseout();
			} );
		} );

		// Nothing reads this option. See the TODO in setOptions().
		describe( 'popupNeverGetThumbs', () => {
			test( 'has a default, but is not used', () => {
				expect( popups.getValueOf( 'popupNeverGetThumbs' ) ).toBe( false );
			} );
		} );

		describe( 'popupNewWindows', () => {
			test.each( [
				[ true, '_blank' ],
				[ false, '' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupNewWindows', value );
				expect( parseHTML( popups.generalLink( { url: 'https://example.org/', text: 'Example' } ) ).target ).toBe( expected );
				// The link's own setting wins.
				expect( parseHTML( popups.generalLink( { url: 'https://example.org/', text: 'Example', newWin: false } ) ).target ).toBe( '' );
			} );
		} );

		describe.each( [
			[ 'popupPatrol', 'patrol', 'canPatrol' ],
			[ 'popupReview', 'review', 'canReview' ]
		] )( '%s', ( name, right, userProperty ) => {
			test.each( [ true, false ] )( '%s', async ( value ) => {
				setOption( name, value );
				pg.api.client.get = jest.fn( () => $.Deferred().resolve( { query: { users: [ { rights: [ right ] } ] } } ).promise() );
				await popups.setUserInfo();
				expect( pg.user[ userProperty ] ).toBe( value );
				// It only asks for the user's rights if it needs them.
				expect( pg.api.client.get ).toHaveBeenCalledTimes( value ? 1 : 0 );
			} );
		} );

		describe( 'popupPreviewButton', () => {
			const getButton = () => hover( '<a href="/wiki/Foo">Foo</a>' ).navpopup.mainDiv.querySelector( '.popupPreviewButton' );

			beforeEach( () => {
				jest.useFakeTimers();
				setOption( 'simplePopups', true );
			} );

			test( 'has no button by default', () => {
				expect( getButton() ).toBeNull();
			} );

			test( 'adds a button that shows the preview with simplePopups', () => {
				setOption( 'popupPreviewButton', true );
				const button = getButton();
				expect( button.textContent ).toBe( 'show preview' );
				expect( FakeXHR.requests ).toHaveLength( 0 );
				button.onclick();
				expect( FakeXHR.requests ).toHaveLength( 1 );
			} );
		} );

		describe( 'popupPreviewButtonEvent', () => {
			test( 'shows the preview when the mouse is over the button', () => {
				jest.useFakeTimers();
				setOption( 'simplePopups', true );
				setOption( 'popupPreviewButton', true );
				setOption( 'popupPreviewButtonEvent', 'mouseover' );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				const button = link.navpopup.mainDiv.querySelector( '.popupPreviewButton' );
				expect( button.onclick ).toBeNull();
				button.onmouseover();
				expect( FakeXHR.requests ).toHaveLength( 1 );
			} );
		} );

		describe( 'popupPreviewCutHeadings', () => {
			test.each( [
				[ true, 'Intro.' ],
				// This also turns off popupPreviewFirstParOnly.
				[ false, 'Intro. Heading Text.' ]
			] )( '%s', ( value, expected ) => {
				setOption( 'popupPreviewCutHeadings', value );
				const article = new Title( 'Foo' );
				const previewmaker = popups.prepPreviewmaker( 'Intro.\n\n== Heading ==\nText.', article, { idNumber: 15, article } );
				previewmaker.makePreview();
				expect( textOf( previewmaker.html ).replace( /\s+/g, ' ' ).trim() ).toBe( expected );
			} );
		} );

		describe( 'popupRevDelUrl', () => {
			test.each( [
				[ undefined, 'https://en.wikipedia.org/wiki/Wikipedia:Revision_deletion' ],
				[ 'https://example.org/revdel', 'https://example.org/revdel' ]
			] )( '%s', ( value, expected ) => {
				if ( value ) {
					setOption( 'popupRevDelUrl', value );
				}
				const html = popups.APIhistoryPreviewHTML( new Title( 'Foo' ), download( { query: { pages: [ { revisions: [
					{ revid: 1, userhidden: true, timestamp: '2024-01-01T10:00:00Z', comment: '' }
				] } ] } } ) );
				const row = parseHTML( '<div>' + html + '</div>' ).querySelector( '[class^=popup_history_row]' );
				expect( row.children[ 2 ].querySelector( 'a' ).href ).toBe( expected );
			} );
		} );

		describe( 'popupSetupMenu', () => {
			test.each( [ true, false ] )( '%s', ( value ) => {
				jest.useFakeTimers();
				setOption( 'popupSetupMenu', value );
				const link = hover( '<a href="/wiki/Foo">Foo</a>' );
				for ( const id of [ 'togglePreviews', 'purgePopups', 'disablePopups' ] ) {
					expect( link.navpopup.mainDiv.querySelector( '.popup_' + id ) !== null ).toBe( value );
				}
			} );
		} );

		describe( 'popupSimplifyMainLink', () => {
			test.each( [
				[ true, 'Bar' ],
				[ false, 'User:Foo/Bar' ]
			] )( '%s', ( value, expected ) => {
				jest.useFakeTimers();
				setOption( 'popupSimplifyMainLink', value );
				const link = hover( '<a href="/wiki/User:Foo/Bar">Bar</a>' );
				expect( link.navpopup.mainDiv.querySelector( '.popup_mainlink' ).textContent ).toBe( expected );
			} );
		} );

		describe( 'popupStubRegexp', () => {
			afterEach( () => {
				delete window.popupStubRegexp;
				delete pg.option.popupStubRegexp;
				popups.setRegexps();
			} );

			test( 'finds stubs', () => {
				const article = new Title( 'Foo' );
				expect( popups.popupFilterStubDetect( '{{Foo-stub}}', {}, article ) ).toBe( 'stub' );
				expect( popups.popupFilterStubDetect( '{{Foo-sectstub}}', {}, article ) ).toBe( 'section stub' );
				expect( popups.popupFilterStubDetect( '{{short}}', {}, article ) ).toBe( '' );
				setOption( 'popupStubRegexp', '\\{\\{short\\}\\}' );
				popups.setRegexps();
				expect( popups.popupFilterStubDetect( '{{short}}', {}, article ) ).toBe( 'stub' );
			} );
		} );
	} );
} );
