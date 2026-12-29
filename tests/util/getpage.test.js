'use strict';

const { FakeXHR, loadPopups } = require( '../helper.js' );

describe( 'getpage.js', () => {
	const url = 'https://en.wikipedia.org/example';
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	beforeEach( () => {
		FakeXHR.requests = [];
		popups.setupCache();
	} );

	test( 'downloads a page that is not in the cache', () => {
		const onComplete = jest.fn();
		popups.getPageWithCaching( url, onComplete, { idNumber: 1 } );
		FakeXHR.requests[ 0 ].respond( { query: {} } );
		expect( onComplete.mock.calls[ 0 ][ 0 ].data ).toEqual( { query: {} } );
		expect( popups.findInPageCache( url ) ).toBe( 0 );
	} );

	test.each( [
		[ '' ],
		[ '<html>' ],
		[ { error: { code: 'readonly', info: 'Some error' } } ]
	] )( 'downloads a page again after the response %j', ( response ) => {
		const onComplete = jest.fn();
		popups.getPageWithCaching( url, onComplete, { idNumber: 1 } );
		FakeXHR.requests[ 0 ].respond( response );
		expect( onComplete ).toHaveBeenCalledTimes( 1 );
		popups.getPageWithCaching( url, onComplete, { idNumber: 1 } );
		expect( FakeXHR.requests ).toHaveLength( 2 );
		FakeXHR.requests[ 1 ].respond( { query: {} } );
		expect( onComplete.mock.calls[ 1 ][ 0 ].data ).toEqual( { query: {} } );
		expect( popups.findInPageCache( url ) ).toBe( 0 );
	} );

	test( 'uses the cache instead of downloading a page again', () => {
		popups.addPageToCache( { url, data: 'cached text', lastModified: null } );
		const onComplete = jest.fn();
		const owner = { idNumber: 1 };
		popups.getPageWithCaching( url, onComplete, owner );
		expect( FakeXHR.requests ).toHaveLength( 0 );
		expect( onComplete.mock.calls[ 0 ][ 0 ].data ).toBe( 'cached text' );
		expect( onComplete.mock.calls[ 0 ][ 0 ].owner ).toBe( owner );
	} );

	test( 'ignores the result of a download that was aborted', () => {
		const onComplete = jest.fn();
		const download = popups.getPage( url, onComplete, { idNumber: 1 } );
		download.abort();
		FakeXHR.requests[ 0 ].respond( { query: {} } );
		expect( onComplete ).not.toHaveBeenCalled();
		expect( popups.findInPageCache( url ) ).toBe( -1 );
	} );
} );
