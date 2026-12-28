'use strict';

const { FakeXHR, loadPopups, parseHTML, wrapInDiv } = require( '../helper.js' );

describe( 'links.js', () => {
	let popups, pg, Title;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
		Title = popups.Title;
	} );

	test( 'generalLink() creates a link', () => {
		const link = popups.generalLink( { url: 'https://example.org/', text: 'A &amp; B', title: 'Hint', newWin: true, className: 'example' } );
		expect( link.href ).toBe( 'https://example.org/' );
		expect( link.textContent ).toBe( 'A & B' );
		expect( link.title ).toBe( 'Hint' );
		expect( link.target ).toBe( '_blank' );
		expect( link.className ).toBe( 'example' );
		expect( popups.generalLink( { text: 'no URL' } ) ).toBeNull();
	} );

	test( 'generalLink() leaves out the title if there is none', () => {
		const link = popups.generalLink( { url: 'https://example.org/', text: 'A', title: null } );
		expect( link.title ).toBe( '' );
	} );

	test( 'wikiLink() creates links for page actions', () => {
		const edit = popups.wikiLink( { article: new Title( 'Foo & bar' ), action: 'edit', text: 'edit' } );
		expect( edit.href ).toBe( 'https://en.wikipedia.org/w/index.php?title=Foo_%26_bar&action=edit' );
		expect( edit.title ).toBe( 'Change the content of Foo & bar' );
		const undo = popups.wikiLink( { article: new Title( 'Foo' ), action: 'edit&undo=', oldid: '123', diff: '456', text: 'undo' } );
		expect( undo.href ).toContain( '&action=edit&undo=456&undoafter=123' );
	} );

	test( 'specialLink() creates links to special pages', () => {
		const link = popups.specialLink( { article: new Title( 'Foo bar' ), specialpage: 'Whatlinkshere', text: 'links' } );
		expect( link.href ).toBe( 'https://en.wikipedia.org/w/index.php?title=Special:Whatlinkshere&target=Foo_bar' );
		expect( popups.specialLink( { article: new Title( 'Foo' ) } ) ).toBeNull();
	} );

	test( 'changeLinkTargetLink() accepts titles that contain a percent sign', () => {
		const link = popups.changeLinkTargetLink( { oldTarget: '50% foo', newTarget: '50% bar', text: 'fix', hint: '', summary: '', clickButton: 'wpDiff', title: 'Page' } );
		const command = new URL( link.href ).searchParams.get( 'autoedit' );
		expect( popups.execCmds( 'See [[50% foo]].', popups.parseCmd( command ) ) ).toBe( 'See [[50% bar|50% foo]].' );
	} );

	test( 'changeLinkTargetLink() only adds the minor edit and watch parameters if they are set', () => {
		const options = { oldTarget: 'Foo', newTarget: 'Bar', text: 'fix', hint: '', summary: '', clickButton: 'wpDiff', title: 'Page' };
		const getParams = ( link ) => new URL( link.href ).searchParams;
		const withoutValues = getParams( popups.changeLinkTargetLink( options ) );
		expect( withoutValues.has( 'autominor' ) ).toBe( false );
		expect( withoutValues.has( 'autowatch' ) ).toBe( false );
		const withValues = getParams( popups.changeLinkTargetLink( { ...options, minor: true, watch: false } ) );
		expect( withValues.get( 'autominor' ) ).toBe( 'true' );
		expect( withValues.get( 'autowatch' ) ).toBe( 'false' );
	} );

	describe( 'redirLink() with popupFixRedirs', () => {
		beforeEach( () => {
			pg.option.popupFixRedirs = true;
		} );

		afterEach( () => {
			pg.option.popupFixRedirs = false;
			delete window.popupStrings;
		} );

		test( 'shows two links that fix the redirect', () => {
			const html = wrapInDiv( ...popups.redirLink( 'New page', new Title( 'Old page' ) ) );
			expect( html.textContent ).toBe( 'Redirects to: (Fix target or target & label)' );
			const [ fixTarget, fixTargetAndLabel ] = html.querySelectorAll( 'a' );
			expect( fixTarget.title ).toBe( 'Fix this redirect, changing just the link target' );
			expect( fixTargetAndLabel.title ).toBe( 'Fix this redirect, changing the link target and label' );
		} );

		test( 'translations can change the order of the links', () => {
			window.popupStrings = { 'Redirects to: (Fix %s or %s)': 'Weiterleitung: $2 oder $1 korrigieren' };
			const html = wrapInDiv( ...popups.redirLink( 'New page', new Title( 'Old page' ) ) );
			expect( html.textContent ).toBe( 'Weiterleitung: target & label oder target korrigieren' );
		} );
	} );

	test( 'redirLink() links to the target, and translations can contain HTML entities', () => {
		pg.option.popupAppendRedirNavLinks = false;
		window.popupStrings = { ' to ': '&nbsp;&rarr; ' };
		const element = wrapInDiv( ...popups.redirLink( new Title( 'New page' ), new Title( 'Old page' ) ) );
		delete window.popupStrings;
		pg.option.popupAppendRedirNavLinks = true;
		expect( element.textContent ).toBe( ' Redirects\u00a0\u2192 New page' );
		expect( element.querySelector( 'a' ).title ).toBe( 'Bypass redirect' );
	} );

	test( "getHistoryInfo() finds the user's last edit and the last edit by someone else", () => {
		mw.config.set( 'wgUserName', 'Me' );
		FakeXHR.requests = [];
		const whatNext = jest.fn();
		popups.getHistoryInfo( 'Foo', whatNext );
		expect( FakeXHR.requests[ 0 ].url ).toContain( 'titles=Foo&rvlimit=50' );
		FakeXHR.requests[ 0 ].respond( { query: { pages: [ { revisions: [ { revid: 4, user: 'A' }, { revid: 3, user: 'A' }, { revid: 2, user: 'B' }, { revid: 1, user: 'Me' } ] } ] } } );
		expect( whatNext ).toHaveBeenCalledTimes( 1 );
		const info = whatNext.mock.calls[ 0 ][ 0 ];
		expect( info.edits ).toHaveLength( 4 );
		expect( info.firstNewEditor ).toMatchObject( { index: 2, oldid: 2 } );
		expect( info.myLastEdit ).toMatchObject( { index: 3, oldid: 1 } );
	} );

	describe( 'links that run a function in popups', () => {
		let element;

		beforeEach( () => {
			element = parseHTML( '<div><div id="popupTopLinks7"></div></div>' );
			document.body.appendChild( element );
		} );

		afterEach( () => {
			element.remove();
		} );

		test.each( [
			[ 'lastContrib', 'getLastContrib', [ "Foo's %27 \\ bar", true ] ],
			[ 'sinceMe', 'getDiffSinceMyEdit', [ "Foo's %27 \\ bar", true ] ],
			[ 'watch', 'modifyWatchlist', [ "Foo's %27 \\ bar", 'watch' ] ],
			[ 'unwatch', 'modifyWatchlist', [ "Foo's %27 \\ bar", 'unwatch' ] ],
			[ 'togglePreviews', 'togglePreviews', [] ],
			[ 'disablePopups', 'disablePopups', [] ],
			[ 'purgePopups', 'purgePopups', [] ]
		] )( 'the %s link calls %s after it was put in the popup', ( id, name, args ) => {
			popups.setPopupHTML( popups.renderNavlinkString( `<menu><<${ id }>></menu>`, new Title( args[ 0 ] || 'Foo' ), {} ), 'popupTopLinks', 7 );
			const link = element.querySelector( `li > .popup_${ id } > a` );
			expect( link.hasAttribute( 'onclick' ) ).toBe( false );
			expect( link.protocol ).toBe( 'https:' );
			// An empty href is the URL of the current page, which could have a popup.
			expect( popups.isPopupLink( link ) ).toBe( false );
			const original = pg.fn[ name ];
			// Replace it after the link was made, like user scripts might do.
			pg.fn[ name ] = jest.fn();
			try {
				const event = new window.MouseEvent( 'click', { bubbles: true, cancelable: true } );
				link.dispatchEvent( event );
				expect( pg.fn[ name ].mock.calls ).toEqual( [ args ] );
				expect( event.defaultPrevented ).toBe( true );
			} finally {
				pg.fn[ name ] = original;
			}
		} );

		test( 'the watch link keeps its URL, for example for opening it in a new tab', () => {
			const link = popups.renderNavlinkString( '<<watch>>', new Title( 'Foo' ), {} ).querySelector( 'a' );
			expect( link.href ).toContain( 'title=Foo&action=watch' );
		} );
	} );

	test( 'modifyWatchlist() watches a page and shows a notification', async () => {
		pg.api.client.postWithToken = jest.fn( () => $.Deferred().resolve().promise() );
		pg.api.client.loadMessagesIfMissing = jest.fn( () => $.Deferred().resolve().promise() );
		mw.notify = jest.fn();
		mw.messages.set( 'addedwatchtext', '$1 was added to your watchlist' );
		await pg.fn.modifyWatchlist( 'Foo', 'watch' );
		expect( pg.api.client.postWithToken ).toHaveBeenCalledWith( 'watch', expect.objectContaining( { action: 'watch', titles: 'Foo' } ) );
		expect( mw.notify.mock.calls[ 0 ][ 0 ].text() ).toBe( 'Foo was added to your watchlist' );
	} );

	describe( 'links to XTools', () => {
		let originalWiki, originalLanguage;

		beforeEach( () => {
			originalWiki = mw.config.get( 'wgDBname' );
			originalLanguage = mw.config.get( 'wgUserLanguage' );
			mw.config.set( 'wgDBname', 'enwiki' );
			mw.config.set( 'wgUserLanguage', 'en' );
		} );

		afterEach( () => {
			mw.config.set( 'wgDBname', originalWiki );
			mw.config.set( 'wgUserLanguage', originalLanguage );
			delete window.popupEditCounterTool;
			delete window.popupEditCounterUrl;
			// getValueOf() remembers options, so forget them.
			delete pg.option.popupEditCounterTool;
			delete pg.option.popupEditCounterUrl;
		} );

		// The project is the database name, because XTools doesn't recognize a mobile domain such as en.m.wikipedia.org.
		test( 'editCounterLink() links to the XTools edit counter', () => {
			const link = popups.editCounterLink( { article: new Title( 'User:Example user' ), text: 'count' } );
			expect( link.href ).toBe( 'https://xtools.wmcloud.org/ec?user=Example%20user&project=enwiki&uselang=en' );
		} );

		test( 'editCounterLink() uses popupEditCounterUrl if popupEditCounterTool is custom', () => {
			delete pg.option.popupEditCounterTool;
			delete pg.option.popupEditCounterUrl;
			window.popupEditCounterTool = 'custom';
			window.popupEditCounterUrl = 'https://example.org/?user=$1&wiki=$2';
			const link = popups.editCounterLink( { article: new Title( 'User:Example user' ), text: 'count' } );
			expect( link.href ).toBe( 'https://example.org/?user=Example%20user&wiki=enwiki_p' );
		} );

		test( 'editorListLink() links to the XTools page history overview', () => {
			const link = popups.editorListLink( { article: new Title( 'Talk:Foo bar' ), text: 'editors' } );
			expect( link.href ).toBe( 'https://xtools.wmcloud.org/articleinfo/enwiki/Foo_bar?uselang=en' );
		} );
	} );
} );
