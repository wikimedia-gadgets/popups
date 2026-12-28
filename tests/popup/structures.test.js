'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'structures.js', () => {
	let popups, pg;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	function topLinks( structure, title ) {
		const x = { article: new popups.Title( title ), hint: '', params: {}, navpop: { idNumber: 1 } };
		return parseHTML( '<div>' + pg.structures[ structure ].popupTopLinks( x ) + '</div>' );
	}

	test( 'copyStructure() makes an independent copy', () => {
		popups.copyStructure( 'original', 'example' );
		expect( pg.structures.example ).toEqual( pg.structures.original );
		pg.structures.example.popupTitle = null;
		expect( pg.structures.original.popupTitle ).not.toBeNull();
	} );

	test( 'the short menus have fewer links than the full menus', () => {
		const menus = topLinks( 'menus', 'Example' );
		const shortMenus = topLinks( 'shortmenus', 'Example' );
		expect( menus.querySelector( '.popup_purge' ) ).not.toBeNull();
		expect( shortMenus.querySelector( '.popup_purge' ) ).toBeNull();
		expect( shortMenus.querySelector( '.popup_edit a' ).textContent ).toBe( 'edit' );
	} );

	// https://phabricator.wikimedia.org/T140708
	test.each( [ 'menus', 'shortmenus' ] )( 'the actions menu in %s links to the page views', ( structure ) => {
		const link = topLinks( structure, 'Foo bar' ).querySelector( '.popup_pageviews a' );
		expect( link.textContent ).toBe( 'page views' );
		expect( link.href ).toContain( 'https://pageviews.wmcloud.org/?project=en.wikipedia.org&pages=Foo_bar' );
	} );

	// https://phabricator.wikimedia.org/T138907
	test.each( [ 'menus', 'shortmenus' ] )( 'the actions menu in %s links to the page log', ( structure ) => {
		const link = topLinks( structure, 'Foo bar' ).querySelector( '.popup_pagelog a' );
		expect( link.textContent ).toBe( 'page log' );
		expect( link.href ).toBe( 'https://en.wikipedia.org/w/index.php?title=Special:Log&page=Foo_bar' );
		expect( link.title ).toBe( 'Show the page log for Foo bar' );
	} );

	test( 'only shows the user menu for user pages', () => {
		expect( topLinks( 'shortmenus', 'Example' ).querySelector( '.popup_contribs' ) ).toBeNull();
		const link = topLinks( 'shortmenus', 'User:Example' ).querySelector( '.popup_contribs a' );
		expect( link.href ).toBe( 'https://en.wikipedia.org/w/index.php?title=Special:Contributions&target=Example' );
	} );

	// https://en.wikipedia.org/wiki/MediaWiki_talk:Gadget-popups.js#Use_with_Template:_pages
	describe.each( [ 'menus', 'shortmenus' ] )( 'links between a template and its subpages in %s', ( structure ) => {
		const getLinks = ( title ) => [ ...topLinks( structure, title ).querySelectorAll( '[class^=popup_template] a' ) ].map( ( link ) => [ link.textContent, link.href.split( '?title=' )[ 1 ] ] );
		const sandbox = [ 'sandbox', 'Template:Cite_Q/sandbox' ];
		const testcases = [ 'testcases', 'Template:Cite_Q/testcases' ];
		const doc = [ 'documentation', 'Template:Cite_Q/doc' ];
		const parent = [ 'template page', 'Template:Cite_Q' ];
		let originalWiki;

		beforeEach( () => {
			originalWiki = mw.config.get( 'wgDBname' );
			mw.config.set( 'wgDBname', 'enwiki' );
		} );

		afterEach( () => {
			mw.config.set( 'wgDBname', originalWiki );
		} );

		test.each( [
			[ 'Template:Cite Q', [ sandbox, testcases, doc ] ],
			[ 'Template:Cite Q#Usage', [ sandbox, testcases, doc ] ],
			[ 'Template:Cite Q/sandbox', [ parent, testcases, doc ] ],
			[ 'Template:Cite Q/testcases', [ parent, sandbox, doc ] ],
			[ 'Template:Cite Q/doc', [ parent, sandbox, testcases ] ],
			// Other subpages, and other namespaces
			[ 'Template:Cite Q/other', [] ],
			[ 'Template talk:Cite Q', [] ],
			[ 'User:Example/sandbox', [] ],
			[ 'Cite Q', [] ]
		] )( '%s', ( title, expected ) => {
			expect( getLinks( title ) ).toEqual( expected );
		} );

		test( 'only on wikis that use these subpage names', () => {
			mw.config.set( 'wgDBname', 'commonswiki' );
			expect( getLinks( 'Template:Cite Q' ) ).toHaveLength( 3 );
			mw.config.set( 'wgDBname', 'dewiki' );
			expect( getLinks( 'Template:Cite Q' ) ).toEqual( [] );
			expect( getLinks( 'Template:Cite Q/doc' ) ).toEqual( [] );
		} );
	} );

	test( 'the links to template subpages have their own popups and ignore the old revision', () => {
		const originalWiki = mw.config.get( 'wgDBname' );
		mw.config.set( 'wgDBname', 'enwiki' );
		const x = { article: new popups.Title( 'Template:Foo' ), params: { oldid: '123' }, navpop: { idNumber: 1 } };
		// The revert link needs this.
		pg.current.link = parseHTML( '<a href="/w/index.php?title=Template:Foo&oldid=123">link</a>' );
		const link = parseHTML( '<div>' + pg.structures.shortmenus.popupTopLinks( x ) + '</div>' ).querySelector( '.popup_templateDoc a' );
		mw.config.set( 'wgDBname', originalWiki );
		expect( link.hasAttribute( 'nopopup' ) ).toBe( false );
		expect( link.href ).toBe( 'https://en.wikipedia.org/w/index.php?title=Template:Foo/doc' );
	} );

	test( 'the fancy structures show the title in a larger font', () => {
		for ( const structure of [ 'fancy', 'fancy2' ] ) {
			const title = parseHTML( pg.structures[ structure ].popupTitle( { article: new popups.Title( 'Example' ), params: {} } ) );
			expect( title.tagName ).toBe( 'SPAN' );
			expect( title.style.fontSize ).toBe( 'medium' );
			expect( title.querySelector( '.popup_mainlink a' ).textContent ).toBe( 'Example' );
		}
	} );

	test( 'the lite structure only has a title and a preview', () => {
		expect( pg.structures.lite.popupLayout() ).toEqual( [ 'popupTitle', 'popupPreview' ] );
		expect( parseHTML( pg.structures.lite.popupTitle( { article: new popups.Title( 'Example' ) } ) ).textContent ).toBe( 'Example' );
	} );

	test( 'the lite structure escapes the title', () => {
		const article = new popups.Title( 'X<img src=x onerror=alert(1)>' );
		const title = parseHTML( pg.structures.lite.popupTitle( { article } ) );
		expect( title.querySelector( 'img' ) ).toBeNull();
		expect( title.textContent ).toBe( 'X<img src=x onerror=alert(1)>' );
	} );
} );
