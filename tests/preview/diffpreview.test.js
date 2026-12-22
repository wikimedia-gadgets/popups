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
		expect( result ).toEqual( { oldLines: [ '2', '3', 'old', '5' ], newLines: [ '2', '3', 'new', '5' ] } );
	} );

	test( 'rmBoringLines() only keeps two lines of context around each change', () => {
		const getLines = ( changes ) => Array.from( { length: 20 }, ( value, i ) => changes[ i ] || 'line ' + i );
		const { oldRows, newRows } = popups.diff( getLines( { 5: 'old' } ), getLines( { 5: 'new', 15: 'added' } ) );
		const result = popups.rmBoringLines( oldRows, newRows );
		expect( result.oldLines ).toEqual( [ 'line 3', 'line 4', 'old', 'line 6', 'line 7', 'line 13', 'line 14', 'line 15', 'line 16', 'line 17' ] );
		expect( result.newLines ).toEqual( [ 'line 3', 'line 4', 'new', 'line 6', 'line 7', 'line 13', 'line 14', 'added', 'line 16', 'line 17' ] );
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

	// https://phabricator.wikimedia.org/T138899
	test( 'shows who made each revision and their edit summaries', async () => {
		FakeXHR.requests = [];
		pg.cache.pages = [];
		pg.api.client.get = jest.fn( () => $.Deferred().resolve( { compare: { fromrevid: 123, torevid: 456 } } ).promise() );
		const navpopup = new popups.Navpopup();
		navpopup.idNumber = 1;
		navpopup.unhide();
		popups.loadDiff( new popups.Title( 'Foo' ), '123', '456', navpopup );
		await new Promise( ( resolve ) => {
			setTimeout( resolve, 20 );
		} );
		expect( FakeXHR.requests[ 0 ].url ).toContain( 'rvprop=ids|timestamp|user|comment|content' );

		FakeXHR.requests[ 0 ].respond( { query: { pages: [ { revisions: [
			{ ...revision( 123, 'one two' ), user: '192.0.2.1', comment: '', commenthidden: true },
			{ ...revision( 456, 'one 2' ), user: 'Example', comment: '/* History */ fixed [[Bar|a link]] <b>' }
		] } ] } } );
		const rows = document.querySelectorAll( '#popupPreview1 .popup_diff_dates tr' );
		const newCells = rows[ 0 ].children;
		const oldCells = rows[ 1 ].children;
		expect( newCells[ 2 ].textContent ).toBe( 'Example' );
		expect( newCells[ 2 ].querySelector( 'a' ).href ).toBe( 'https://en.wikipedia.org/w/index.php?title=User:Example' );
		expect( newCells[ 3 ].textContent.replace( /\s+/g, ' ' ) ).toBe( '→ History: fixed a link <b>' );
		expect( newCells[ 3 ].querySelector( 'b' ) ).toBeNull();
		expect( oldCells[ 2 ].querySelector( 'a' ).href ).toBe( 'https://en.wikipedia.org/w/index.php?title=Special:Contributions&target=192.0.2.1' );
		expect( oldCells[ 3 ].textContent ).toBe( popups.popupString( 'revdel' ) );
	} );

	test( 'strikes out hidden users and edit summaries that administrators can see', () => {
		const html = popups.diffDatesTableRow( { ...revision( 1, '' ), user: 'Example', userhidden: true, comment: 'secret', commenthidden: true }, 'Old revision', new popups.Title( 'Foo' ) );
		const row = parseHTML( '<table><tbody>' + html + '</tbody></table>' ).querySelector( 'tr' );
		expect( row.children[ 2 ].querySelector( 's.history-deleted' ).textContent ).toBe( 'Example' );
		expect( row.children[ 3 ].querySelector( 's.history-deleted' ).textContent ).toBe( 'secret' );
	} );

	describe( 'problems with the revisions', () => {
		const loadDiff = async ( response ) => {
			FakeXHR.requests = [];
			pg.user.canPatrol = true;
			pg.user.canReview = true;
			pg.api.client.get = jest.fn( () => response.promise() );
			const navpopup = new popups.Navpopup();
			navpopup.idNumber = 1;
			navpopup.mainDiv.innerHTML = '<span class="popup_thank"></span>';
			navpopup.unhide();
			popups.loadDiff( new popups.Title( 'Foo' ), '123', 'prev', navpopup );
			await new Promise( ( resolve ) => {
				setTimeout( resolve, 20 );
			} );
			return navpopup;
		};

		afterEach( () => {
			pg.user.canPatrol = false;
			pg.user.canReview = false;
		} );

		test.each( [
			[ 'This is the first revision', { torevid: 456 }, true ],
			[ 'There is no newer revision', { fromrevid: 123 }, false ],
			[ 'The revisions are the same', { fromrevid: 456, torevid: 456 }, true ]
		] )( 'shows "%s" and does not download the revisions', async ( message, compare, hasThankLink ) => {
			const navpopup = await loadDiff( $.Deferred().resolve( { compare } ) );
			expect( document.getElementById( 'popupPreview1' ).textContent ).toBe( message );
			expect( FakeXHR.requests ).toHaveLength( 0 );
			// Only the compare request, and not the one for the review link
			expect( pg.api.client.get ).toHaveBeenCalledTimes( 1 );
			const thankLinks = [ ...navpopup.mainDiv.querySelectorAll( '.popup_thank a' ) ].map( ( a ) => a.href );
			expect( thankLinks ).toEqual( hasThankLink ? [ 'https://en.wikipedia.org/w/index.php?title=Special:Thanks/456' ] : [] );
		} );

		test( 'shows a patrol link for the first revision', async () => {
			await loadDiff( $.Deferred().resolve( { compare: { torevid: 456 } } ) );
			expect( document.getElementById( 'popupMiscTools1' ).textContent ).toBe( popups.popupString( 'patrol' ) );
		} );

		test.each( [
			[ 'missingcontent', 'The text of a revision is hidden or missing' ],
			[ 'nosuchrevid', 'A revision does not exist or was deleted' ],
			[ 'missingtitle', 'Could not get diff' ],
			[ 'http', 'Could not get diff' ]
		] )( 'shows an error message if the API returns the error %s', async ( code, message ) => {
			await loadDiff( $.Deferred().reject( code, {} ) );
			expect( document.getElementById( 'popupPreview1' ).textContent ).toBe( message );
			expect( FakeXHR.requests ).toHaveLength( 0 );
		} );
	} );

	test.each( [
		[ 'a revision is missing', { pages: [ { revisions: [ revision( 123, 'one' ) ] } ] } ],
		[ 'the text of a revision is hidden', { pages: [ { revisions: [ revision( 123, 'one' ), revision( 456, undefined ) ] } ] } ],
		[ 'there are no pages', { badrevids: {} } ]
	] )( 'shows an error message if the download is unusable because %s', ( name, query ) => {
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

	test( 'only shows a patrol link to users who can patrol', async () => {
		const navpopup = { idNumber: 1, diffData: { oldRev: { revid: 123 }, newRev: { revid: 456 } } };
		const tools = document.getElementById( 'popupMiscTools1' );
		pg.user.canPatrol = false;
		popups.addPatrolLink( navpopup, 'popupMiscTools' );
		expect( tools.children ).toHaveLength( 0 );

		pg.user.canPatrol = true;
		pg.api.client.postWithToken = jest.fn( () => $.Deferred().resolve().promise() );
		popups.addPatrolLink( navpopup, 'popupMiscTools' );
		const link = tools.querySelector( 'a' );
		await link.onclick();
		expect( pg.api.client.postWithToken ).toHaveBeenCalledWith( 'patrol', { action: 'patrol', revid: 456 } );
		expect( link.textContent ).toBe( popups.popupString( 'patrolled' ) );
		expect( link.onclick ).toBeNull();
	} );
} );
