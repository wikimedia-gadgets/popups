'use strict';

const { FakeXHR, loadPopups, parseHTML } = require( '../helper.js' );

describe( 'links.js', () => {
	let popups, pg, Title;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
		Title = popups.Title;
	} );

	test( 'generalLink() creates a link', () => {
		const link = parseHTML( popups.generalLink( { url: 'https://example.org/', text: 'A &amp; B', title: 'Hint', newWin: true, className: 'example' } ) );
		expect( link.href ).toBe( 'https://example.org/' );
		expect( link.textContent ).toBe( 'A & B' );
		expect( link.title ).toBe( 'Hint' );
		expect( link.target ).toBe( '_blank' );
		expect( link.className ).toBe( 'example' );
		expect( popups.generalLink( { text: 'no URL' } ) ).toBeNull();
	} );

	test( 'generalLink() leaves out the click action and title if there are none', () => {
		const link = parseHTML( popups.generalLink( { url: 'https://example.org/', text: 'A', title: null } ) );
		expect( link.hasAttribute( 'data-popups-action' ) ).toBe( false );
		expect( link.title ).toBe( '' );
		const linkWithAction = parseHTML( popups.generalLink( { url: '', text: 'A', title: 'Hint', clickAction: { name: 'purgePopups', args: [ "it's" ] } } ) );
		expect( linkWithAction.hasAttribute( 'onclick' ) ).toBe( false );
		expect( linkWithAction.dataset.popupsAction ).toBe( 'purgePopups' );
		expect( JSON.parse( linkWithAction.dataset.popupsArgs ) ).toEqual( [ "it's" ] );
	} );

	test( 'wikiLink() creates links for page actions', () => {
		const edit = parseHTML( popups.wikiLink( { article: new Title( 'Foo & bar' ), action: 'edit', text: 'edit' } ) );
		expect( edit.href ).toBe( 'https://en.wikipedia.org/w/index.php?title=Foo_%26_bar&action=edit' );
		expect( edit.title ).toBe( 'Change the content of Foo & bar' );
		const undo = parseHTML( popups.wikiLink( { article: new Title( 'Foo' ), action: 'edit&undo=', oldid: '123', diff: '456', text: 'undo' } ) );
		expect( undo.href ).toContain( '&action=edit&undo=456&undoafter=123' );
	} );

	// https://phabricator.wikimedia.org/T140708
	test.each( [
		[ 'en.wikipedia.org', 'en.wikipedia.org' ],
		[ 'en.m.wikipedia.org', 'en.wikipedia.org' ],
		[ 'm.wikidata.org', 'wikidata.org' ]
	] )( 'pageviewsLink() links to the Pageviews Analysis tool on %s', ( hostname, project ) => {
		const originalHostname = pg.wiki.hostname;
		pg.wiki.hostname = hostname;
		const link = parseHTML( popups.pageviewsLink( { article: new Title( 'Foo & bar' ), text: 'page views' } ) );
		pg.wiki.hostname = originalHostname;
		expect( link.href ).toBe( `https://pageviews.wmcloud.org/?project=${ project }&pages=Foo_%26_bar&uselang=en` );
		expect( link.title ).toBe( 'Show how many times Foo & bar has been viewed' );
		expect( link.textContent ).toBe( 'page views' );
	} );

	test( 'pageviewsLink() leaves out the link on wikis that are not run by Wikimedia', () => {
		pg.wiki.wikimedia = false;
		const link = popups.pageviewsLink( { article: new Title( 'Foo' ), text: 'page views' } );
		pg.wiki.wikimedia = true;
		expect( link ).toBeNull();
	} );

	test( 'specialLink() creates links to special pages', () => {
		const link = parseHTML( popups.specialLink( { article: new Title( 'Foo bar' ), specialpage: 'Whatlinkshere', text: 'links' } ) );
		expect( link.href ).toBe( 'https://en.wikipedia.org/w/index.php?title=Special:Whatlinkshere&target=Foo_bar' );
		expect( popups.specialLink( { article: new Title( 'Foo' ) } ) ).toBeNull();
	} );

	test( 'changeLinkTargetLink() accepts titles that contain a percent sign', () => {
		const link = parseHTML( popups.changeLinkTargetLink( { oldTarget: '50% foo', newTarget: '50% bar', text: 'fix', hint: '', summary: '', clickButton: 'wpDiff', title: 'Page' } ) );
		const command = new URL( link.href ).searchParams.get( 'autoedit' );
		expect( popups.execCmds( 'See [[50% foo]].', popups.parseCmd( command ) ) ).toBe( 'See [[50% bar|50% foo]].' );
	} );

	test( 'changeLinkTargetLink() only adds the minor edit and watch parameters if they are set', () => {
		const options = { oldTarget: 'Foo', newTarget: 'Bar', text: 'fix', hint: '', summary: '', clickButton: 'wpDiff', title: 'Page' };
		const getParams = ( link ) => new URL( parseHTML( link ).href ).searchParams;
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
			const html = parseHTML( '<div>' + popups.redirLink( 'New page', new Title( 'Old page' ) ) + '</div>' );
			expect( html.textContent ).toBe( 'Redirects to: (Fix target or target & label)' );
			const [ fixTarget, fixTargetAndLabel ] = html.querySelectorAll( 'a' );
			expect( fixTarget.title ).toBe( 'Fix this redirect, changing just the link target' );
			expect( fixTargetAndLabel.title ).toBe( 'Fix this redirect, changing the link target and label' );
		} );

		test( 'translations can change the order of the links', () => {
			window.popupStrings = { 'Redirects to: (Fix %s or %s)': 'Weiterleitung: $2 oder $1 korrigieren' };
			const html = parseHTML( '<div>' + popups.redirLink( 'New page', new Title( 'Old page' ) ) + '</div>' );
			expect( html.textContent ).toBe( 'Weiterleitung: target & label oder target korrigieren' );
		} );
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
		let navpopup;

		beforeEach( () => {
			navpopup = new popups.Navpopup();
			navpopup.createMainDiv();
		} );

		afterEach( () => {
			navpopup.mainDiv.remove();
		} );

		/**
		 * Puts the HTML in the popup and clicks its link.
		 *
		 * @param {string} html
		 * @return {Event} The click event
		 */
		const click = ( html ) => {
			navpopup.mainDiv.innerHTML = html;
			const link = navpopup.mainDiv.querySelector( 'a' );
			expect( link.getAttribute( 'href' ) ).toBe( '' );
			expect( link.hasAttribute( 'onclick' ) ).toBe( false );
			const event = new window.MouseEvent( 'click', { bubbles: true, cancelable: true } );
			link.dispatchEvent( event );
			return event;
		};

		test.each( [
			[ 'lastContrib', 'getLastContrib' ],
			[ 'sinceMe', 'getDiffSinceMyEdit' ]
		] )( 'the %s link calls %s with the title', ( id, name ) => {
			const original = pg.fn[ name ];
			pg.fn[ name ] = jest.fn();
			try {
				const title = "Foo's %27 \\ bar";
				const event = click( popups.magicHistoryLink( { id, article: new popups.Title( title ), text: 'x', newWin: true } ) );
				expect( pg.fn[ name ] ).toHaveBeenCalledWith( title, true );
				expect( event.defaultPrevented ).toBe( true );
			} finally {
				pg.fn[ name ] = original;
			}
		} );

		test( 'the popups menu links call their function', () => {
			const original = pg.fn.togglePreviews;
			pg.fn.togglePreviews = jest.fn();
			try {
				click( popups.popupMenuLink( { id: 'togglePreviews', text: 'toggle previews' } ) );
				expect( pg.fn.togglePreviews ).toHaveBeenCalledWith();
			} finally {
				pg.fn.togglePreviews = original;
			}
		} );

		// An empty href is the URL of the current page, which could have a popup.
		test.each( [ 'lastContrib', 'sinceMe', 'togglePreviews', 'disablePopups', 'purgePopups' ] )( "the %s link doesn't get its own popup", ( id ) => {
			navpopup.mainDiv.innerHTML = popups.navlinkStringToHTML( `<<${ id }>>`, new popups.Title( 'Foo' ), {} );
			const link = navpopup.mainDiv.querySelector( 'a' );
			expect( link.getAttribute( 'href' ) ).toBe( '' );
			expect( popups.isPopupLink( link ) ).toBe( false );
		} );

		test( 'the watch link calls modifyWatchlist() and keeps its URL', () => {
			const original = pg.fn.modifyWatchlist;
			pg.fn.modifyWatchlist = jest.fn();
			try {
				const tag = { id: 'watch', action: 'watch', article: new popups.Title( "Foo's page" ), text: 'watch' };
				navpopup.mainDiv.innerHTML = popups.magicWatchLink.call( tag, tag );
				const link = navpopup.mainDiv.querySelector( 'a' );
				expect( link.hasAttribute( 'onclick' ) ).toBe( false );
				expect( link.href ).toContain( 'action=watch' );
				link.click();
				expect( pg.fn.modifyWatchlist ).toHaveBeenCalledWith( "Foo's page", 'watch' );
			} finally {
				pg.fn.modifyWatchlist = original;
			}
		} );

		test( 'ignores actions that are not on the list', () => {
			navpopup.mainDiv.innerHTML = '<a href="#" data-popups-action="setupPopups" data-popups-args="[]">x</a>';
			const event = new window.MouseEvent( 'click', { bubbles: true, cancelable: true } );
			navpopup.mainDiv.firstElementChild.dispatchEvent( event );
			expect( event.defaultPrevented ).toBe( false );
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
			const link = parseHTML( popups.editCounterLink( { article: new Title( 'User:Example user' ), text: 'count' } ) );
			expect( link.href ).toBe( 'https://xtools.wmcloud.org/ec?user=Example%20user&project=enwiki&uselang=en' );
		} );

		test( 'editCounterLink() uses popupEditCounterUrl if popupEditCounterTool is custom', () => {
			delete pg.option.popupEditCounterTool;
			delete pg.option.popupEditCounterUrl;
			window.popupEditCounterTool = 'custom';
			window.popupEditCounterUrl = 'https://example.org/?user=$1&wiki=$2';
			const link = parseHTML( popups.editCounterLink( { article: new Title( 'User:Example user' ), text: 'count' } ) );
			expect( link.href ).toBe( 'https://example.org/?user=Example%20user&wiki=enwiki_p' );
		} );

		test( 'editorListLink() links to the XTools page history overview', () => {
			const link = parseHTML( popups.editorListLink( { article: new Title( 'Talk:Foo bar' ), text: 'editors' } ) );
			expect( link.href ).toBe( 'https://xtools.wmcloud.org/articleinfo/enwiki/Foo_bar?uselang=en' );
		} );
	} );
} );
