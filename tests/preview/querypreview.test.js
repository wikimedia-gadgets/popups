'use strict';

const { FakeXHR, loadPopups, parseHTML } = require( '../helper.js' );

describe( 'querypreview.js', () => {
	let popups, article;

	beforeAll( async () => {
		popups = await loadPopups();
		article = new popups.Title( 'Foo' );
		mw.user.options.set( { date: 'ISO 8601', timecorrection: 'ZoneInfo|0|UTC' } );
	} );

	const parse = ( html ) => parseHTML( '<div>' + html + '</div>' );
	const download = ( data ) => ( { data: JSON.stringify( data ) } );

	test( 'downloads the data and shows it in the popup', () => {
		FakeXHR.requests = [];
		const element = parseHTML( '<div id="popupPreview1"></div>' );
		document.body.appendChild( element );
		const navpopup = { idNumber: 1, visible: true, pending: 0 };
		popups.loadAPIPreview( 'backlinks', article, navpopup );
		expect( navpopup.pending ).toBe( 1 );
		expect( FakeXHR.requests[ 0 ].url ).toContain( 'list=backlinks&bltitle=Foo' );
		FakeXHR.requests[ 0 ].respond( { query: { backlinks: [ { title: 'Bar' }, { title: 'Baz qux' } ] }, continue: { blcontinue: 'x' } } );
		expect( element.textContent ).toBe( 'Bar, Baz qux and more' );
		expect( navpopup.pending ).toBe( 0 );
	} );

	test( 'shows whether an IP address is blocked', async () => {
		FakeXHR.requests = [];
		popups.pg.api.client.loadMessagesIfMissing = jest.fn( () => $.Deferred().resolve().promise() );
		const element = parseHTML( '<div id="popupUserData2"></div>' );
		document.body.appendChild( element );
		popups.loadAPIPreview( 'userinfo', new popups.Title( 'User:192.0.2.1' ), { idNumber: 2, visible: true, pending: 0 } );
		expect( FakeXHR.requests[ 0 ].url ).toContain( 'list=blocks&bkprop=range|restrictions|reason' );
		FakeXHR.requests[ 0 ].respond( { query: { blocks: [ { rangestart: '192.0.2.1', rangeend: '192.0.2.1', restrictions: [] } ] } } );
		await new Promise( ( resolve ) => {
			setTimeout( resolve, 20 );
		} );
		element.remove();
		expect( element.textContent ).toBe( 'IP user, BLOCKED' );
	} );

	test( 'shows a table for page histories', () => {
		const html = popups.APIhistoryPreviewHTML( article, download( { query: { pages: [ { revisions: [
			{ revid: 3, user: 'Example', timestamp: '2024-01-02T12:30:00Z', comment: 'third', minor: true },
			{ revid: 2, user: '192.0.2.1', timestamp: '2024-01-02T11:00:00Z', comment: '<b>' },
			{ revid: 1, userhidden: true, timestamp: '2024-01-01T10:00:00Z', commenthidden: true }
		] } ] } } ) );
		const table = parse( html );
		expect( [ ...table.querySelectorAll( '.popup_history_date' ) ].map( ( date ) => date.textContent ) ).toEqual( [ '2024-01-02', '2024-01-01' ] );
		const rows = table.querySelectorAll( '[class^=popup_history_row]' );
		expect( [ ...rows[ 0 ].children ].map( ( cell ) => cell.textContent ) ).toEqual( [ '(cur\u00a0|\u00a0prev)', '12:30:00', 'Example', 'm third' ] );
		expect( rows[ 1 ].children[ 2 ].querySelector( 'a' ).href ).toContain( 'Special:Contributions&target=192.0.2.1' );
		expect( rows[ 1 ].children[ 3 ].textContent ).toBe( '<b>' );
		expect( rows[ 2 ].children[ 2 ].textContent ).toBe( popups.popupString( 'revdel' ) );
	} );

	test.each( [
		[ 'wikitext', 'Some text', 'Some text' ],
		[ 'javascript', 'alert( 1 );', '' ],
		// The text is hidden.
		[ 'wikitext', undefined, '' ]
	] )( 'only shows a preview for wikitext pages: %s, %j', ( contentmodel, content, expected ) => {
		FakeXHR.requests = [];
		const element = parseHTML( '<div><div id="popupPreview3"></div><div id="popupData3"></div></div>' );
		document.body.appendChild( element );
		const navpopup = { idNumber: 3, visible: true, pending: 0, redir: 0, article, originalArticle: article, addDownload: jest.fn() };
		popups.pg.cache.pages = [];
		popups.loadAPIPreview( 'revision', article, navpopup );
		FakeXHR.requests[ 0 ].respond( { query: { pages: [ { pageprops: {}, revisions: [ { timestamp: '2024-01-02T00:00:00Z', slots: { main: { contentmodel, content } } } ] } ] } } );
		element.remove();
		expect( element.firstElementChild.textContent.trim() ).toBe( expected );
		expect( element.lastElementChild.textContent === '' ).toBe( expected === '' );
		expect( navpopup.pending ).toBe( 0 );
	} );

	test( 'shows information about users', () => {
		mw.messages.set( 'group-sysop-member', 'administrator' );
		const html = popups.APIuserInfoPreviewHTML( article, download( { query: {
			users: [ { name: 'Example', groups: [ '*', 'user', 'sysop' ], gender: 'female', editcount: 42, registration: '2020-05-06T00:00:00Z', blockedby: 'Admin', blockpartial: false } ],
			usercontribs: [ { timestamp: '2024-01-02T00:00:00Z' } ]
		} } ) );
		expect( parse( html ).textContent ).toBe( 'BLOCKED, she/her · administrator, 42 edits since: 2020-05-06, last edit on 2024-01-02' );
	} );

	test.each( [
		[ { invalid: true }, 'Invalid or IP user' ],
		[ { missing: true }, 'Not a registered username' ],
		[ {}, '' ]
	] )( 'shows whether the user exists: %j', ( properties, expected ) => {
		const html = popups.APIuserInfoPreviewHTML( article, download( { query: { users: [ { name: 'Example', ...properties } ] } } ) );
		expect( parse( html ).textContent ).toBe( expected );
	} );

	// https://en.wikipedia.org/wiki/MediaWiki_talk:Gadget-popups.js#Multiblocks_are_not_shown_properly
	test.each( [
		[ 'no blocks', {}, '' ],
		[ 'one sitewide block', { blockedby: 'Admin', blockpartial: false }, 'BLOCKED' ],
		[ 'one partial block', { blockedby: 'Admin', blockpartial: true }, 'Partially blocked' ],
		// The API leaves blockedby empty if there are multiple blocks.
		[ 'multiple blocks', { blockedby: '', blockpartial: false, blockcomponents: [ { blockedby: 'Admin', blockpartial: true }, { blockedby: 'Admin 2', blockpartial: false } ] }, 'BLOCKED (multiple blocks)' ],
		[ 'multiple partial blocks', { blockedby: '', blockpartial: true, blockcomponents: [ { blockedby: 'Admin', blockpartial: true }, { blockedby: 'Admin 2', blockpartial: true } ] }, 'Partially blocked (multiple blocks)' ]
	] )( 'shows the block status of a user with %s', ( name, blockInfo, expected ) => {
		const html = popups.APIuserInfoPreviewHTML( article, download( { query: { users: [ { name: 'Example', ...blockInfo } ] } } ) );
		expect( parse( html ).textContent ).toBe( expected );
	} );

	// https://phabricator.wikimedia.org/T373116
	test.each( [
		[ 'one block', { blockedby: 'Admin', blockpartial: false, blockreason: '[[WP:SPAM|Spamming]] links' }, 'BLOCKED (Spamming links)' ],
		[ 'multiple blocks', { blockedby: '', blockpartial: false, blockcomponents: [ { blockpartial: true, blockreason: 'Edit warring' }, { blockpartial: false, blockreason: 'Vandalism' } ] }, 'BLOCKED (multiple blocks) (Edit warring; Vandalism)' ],
		[ 'a block without a reason', { blockedby: 'Admin', blockpartial: false, blockreason: '' }, 'BLOCKED' ]
	] )( 'shows the block reason of a user with %s', ( name, blockInfo, expected ) => {
		const html = popups.APIuserInfoPreviewHTML( article, download( { query: { users: [ { name: 'Example', ...blockInfo } ] } } ) );
		expect( parse( html ).textContent ).toBe( expected );
	} );

	test( 'links and escapes the block reason', () => {
		const html = popups.APIuserInfoPreviewHTML( article, download( { query: { users: [ { name: 'Example', blockpartial: false, blockreason: '<script> [[Vandalism]]' } ] } } ) );
		const element = parse( html );
		expect( element.querySelector( 'script' ) ).toBeNull();
		expect( element.querySelector( 'a' ).textContent ).toBe( 'Vandalism' );
		expect( element.textContent ).toBe( 'BLOCKED (<script> Vandalism)' );
	} );

	test( 'shows the block reason of an IP address', () => {
		const html = popups.APIuserInfoPreviewHTML( new popups.Title( 'User:192.0.2.1' ), download( { query: { blocks: [ { rangestart: '192.0.2.1', rangeend: '192.0.2.1', restrictions: [], reason: 'Open proxy' } ] } } ) );
		expect( parse( html ).textContent ).toBe( 'IP user, BLOCKED (Open proxy)' );
	} );

	test( 'can hide the block reason', () => {
		popups.pg.option.popupShowBlockReason = false;
		const html = popups.APIuserInfoPreviewHTML( article, download( { query: { users: [ { name: 'Example', blockpartial: false, blockreason: 'Vandalism' } ] } } ) );
		popups.pg.option.popupShowBlockReason = true;
		expect( parse( html ).textContent ).toBe( 'BLOCKED' );
	} );

	test( 'lists the members of a category in alphabetical order', () => {
		const html = popups.APIcategoryPreviewHTML( article, download( { query: { categorymembers: [ { title: 'B' }, { title: 'A' } ] } } ) );
		expect( [ ...parse( html ).querySelectorAll( 'a' ) ].map( ( link ) => link.textContent ) ).toEqual( [ 'A', 'B' ] );
		expect( popups.APIcategoryPreviewHTML( article, download( { query: { categorymembers: [] } } ) ) ).toBe( 'Empty category' );
	} );

	test( "shows dates in the user's time zone", () => {
		const date = new Date( '2024-01-02T23:30:00Z' );
		expect( popups.formattedDateTime( date ) ).toBe( '2024-01-02T23:30:00' );
		mw.user.options.set( 'timecorrection', 'Offset|120' );
		expect( popups.formattedDateTime( date ) ).toBe( '2024-01-03 01:30:00' );
	} );
} );
