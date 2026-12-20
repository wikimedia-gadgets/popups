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
		FakeXHR.requests[ 0 ].respond( 'page text' );
		expect( onComplete.mock.calls[ 0 ][ 0 ].data ).toBe( 'page text' );
		expect( popups.findInPageCache( url ) ).toBe( 0 );
	} );

	test( 'uses the cache instead of downloading a page again', () => {
		popups.addPageToCache( { url, data: 'cached text', lastModified: null } );
		const onComplete = jest.fn();
		const owner = { idNumber: 1 };
		jest.useFakeTimers();
		popups.getPageWithCaching( url, onComplete, owner );
		expect( FakeXHR.requests ).toHaveLength( 0 );
		// Like a real download, the cached page arrives later.
		expect( onComplete ).not.toHaveBeenCalled();
		jest.runAllTimers();
		jest.useRealTimers();
		expect( onComplete.mock.calls[ 0 ][ 0 ].data ).toBe( 'cached text' );
		expect( onComplete.mock.calls[ 0 ][ 0 ].owner ).toBe( owner );
	} );

	test( 'ignores the result of a download that was aborted', () => {
		const onComplete = jest.fn();
		const download = popups.getPage( url, onComplete, { idNumber: 1 } );
		download.abort();
		FakeXHR.requests[ 0 ].respond( 'page text' );
		expect( onComplete ).not.toHaveBeenCalled();
		expect( popups.findInPageCache( url ) ).toBe( -1 );
	} );
} );
