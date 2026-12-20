'use strict';

const { FakeXHR, loadPopups, parseHTML } = require( '../helper.js' );

describe( 'diffpreview.js', () => {
	const revision = ( revid, content ) => ( { revid, timestamp: '2024-01-02T03:04:05Z', slots: { main: { content } } } );
	let popups, pg, element;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	beforeEach( () => {
		element = parseHTML( '<div><div id="popupPreview1"></div><div id="popupMiscTools1"></div></div>' );
		document.body.appendChild( element );
	} );

	afterEach( () => {
		element.remove();
		document.querySelectorAll( '.navpopup' ).forEach( ( popup ) => popup.remove() );
	} );

	test( 'stripOuterCommonLines() removes unchanged lines at the start and end', () => {
		const result = popups.stripOuterCommonLines( [ '1', '2', '3', 'old', '5', '6', '7' ], [ '1', '2', '3', 'new', '5', '6', '7' ], 1 );
		expect( result ).toEqual( { a: [ '2', '3', 'old', '5' ], b: [ '2', '3', 'new', '5' ] } );
	} );

	test( 'downloads both revisions and shows the changes', async () => {
		FakeXHR.requests = [];
		pg.api.client.get = jest.fn( () => $.Deferred().resolve( { compare: { fromrevid: 123, torevid: 456 } } ).promise() );
		const navpopup = new popups.Navpopup();
		navpopup.idNumber = 1;
		navpopup.unhide();
		popups.loadDiff( new popups.Title( 'Foo' ), '123', '456', navpopup );
		await new Promise( ( resolve ) => {
			setTimeout( resolve, 20 );
		} );
		expect( pg.api.client.get ).toHaveBeenCalledWith( expect.objectContaining( { action: 'compare', fromrev: '123', torev: '456' } ) );
		expect( FakeXHR.requests[ 0 ].url ).toContain( 'revids=123|456' );

		FakeXHR.requests[ 0 ].respond( { query: { pages: [ { revisions: [ revision( 123, 'one two' ), revision( 456, 'one 2' ) ] } ] } } );
		const preview = document.getElementById( 'popupPreview1' );
		expect( preview.querySelector( 'del' ).textContent ).toBe( 'two' );
		expect( preview.querySelector( 'ins' ).textContent ).toBe( '2' );
		expect( preview.querySelectorAll( '.popup_diff_dates tr' ) ).toHaveLength( 2 );
		expect( navpopup.pending ).toBe( 0 );
	} );

	test.each( [
		[ 'a revision is missing', { pages: [ { revisions: [ revision( 123, 'one' ) ] } ] } ],
		[ 'the text of a revision is hidden', { pages: [ { revisions: [ revision( 123, 'one' ), revision( 456, undefined ) ] } ] } ],
		[ 'there are no pages', { badrevids: {} } ]
	] )( 'shows an error message if %s', ( name, query ) => {
		const navpopup = { idNumber: 1, pending: 1, diffData: { oldRev: { revid: 123 }, newRev: { revid: 456 } } };
		popups.doneDiff( { data: JSON.stringify( { query } ), owner: navpopup } );
		expect( document.getElementById( 'popupPreview1' ).textContent ).toBe( 'Could not get diff' );
		expect( navpopup.pending ).toBe( 0 );
	} );

	// https://en.wikipedia.org/wiki/MediaWiki_talk:Gadget-popups.js#Thanks_to_latest_edit_does_not_work
	test.each( [
		// The "most recent edit" link
		[ 'diff=cur&oldid=prev' ],
		[ 'diff=cur&oldid=123' ],
		[ 'diff=next&oldid=123' ],
		[ 'diff=0&oldid=123' ]
	] )( 'the thank link uses the real revision ID for %s', async ( query ) => {
		const compare = $.Deferred();
		pg.api.client.get = jest.fn( () => compare.promise() );
		const link = parseHTML( `<a href="https://en.wikipedia.org/w/index.php?title=Foo&${ query }">last edit</a>` );
		const article = new popups.Title().fromAnchor( link );
		// The elements from beforeEach() already use ID 1.
		pg.idNumber = 1;
		pg.current.link = link;
		link.navpopup = popups.newNavpopup( link, article );
		const getThankLinks = () => [ ...link.navpopup.mainDiv.querySelectorAll( '.popup_thank a' ) ].map( ( a ) => a.href );

		popups.simplePopupContent( link, article );
		popups.nonsimplePopupContent( link, article );
		await Promise.resolve();
		// The revision ID isn't known yet, so there must not be a broken link.
		expect( getThankLinks() ).toEqual( [] );

		compare.resolve( { compare: { fromrevid: 123, torevid: 456 } } );
		await new Promise( ( resolve ) => {
			setTimeout( resolve, 20 );
		} );
		expect( getThankLinks() ).toEqual( [ 'https://en.wikipedia.org/w/index.php?title=Special:Thanks/456' ] );
	} );

	test( 'only shows a patrol link to users who can patrol', () => {
		const navpopup = { idNumber: 1, diffData: { oldRev: { revid: 123 }, newRev: { revid: 456 } } };
		const tools = document.getElementById( 'popupMiscTools1' );
		pg.user.canPatrol = false;
		popups.addPatrolLink( navpopup, 'popupMiscTools' );
		expect( tools.children ).toHaveLength( 0 );

		pg.user.canPatrol = true;
		pg.api.client.postWithToken = jest.fn( () => $.Deferred().resolve().promise() );
		popups.addPatrolLink( navpopup, 'popupMiscTools' );
		const link = tools.querySelector( 'a' );
		link.onclick();
		expect( pg.api.client.postWithToken ).toHaveBeenCalledWith( 'patrol', { action: 'patrol', revid: 456 } );
		expect( link.textContent ).toBe( popups.popupString( 'patrolled' ) );
		expect( link.onclick ).toBeNull();
	} );
} );
