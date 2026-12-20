'use strict';

const { FakeXHR, loadPopups } = require( '../helper.js' );

describe( 'downloader.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	beforeEach( () => {
		FakeXHR.requests = [];
	} );

	test( 'passes the downloaded data to the callback', () => {
		const callback = jest.fn();
		const download = popups.startDownload( 'https://en.wikipedia.org/example', 1, callback );
		expect( FakeXHR.requests[ 0 ].method ).toBe( 'GET' );
		expect( FakeXHR.requests[ 0 ].url ).toBe( 'https://en.wikipedia.org/example' );
		FakeXHR.requests[ 0 ].respond( 'some data' );
		expect( callback ).toHaveBeenCalledWith( download );
		expect( download.data ).toBe( 'some data' );
	} );

	test( 'keeps track of the downloads that are in progress', () => {
		const first = popups.startDownload( 'https://en.wikipedia.org/example1', 4, jest.fn() );
		expect( popups.pg.misc.downloadsInProgress[ 4 ] ).toBe( first );
		// Downloads for the same popup have the same ID.
		const second = popups.startDownload( 'https://en.wikipedia.org/example2', 4, jest.fn() );
		FakeXHR.requests[ 0 ].respond( '' );
		expect( popups.pg.misc.downloadsInProgress[ 4 ] ).toBe( second );
		FakeXHR.requests[ 1 ].respond( '' );
		expect( popups.pg.misc.downloadsInProgress[ 4 ] ).toBeUndefined();
	} );

	test( 'calls the failure function when the download fails', () => {
		const callback = jest.fn();
		const onFailure = jest.fn();
		const download = popups.newDownload( 'https://en.wikipedia.org/example', 2, callback, onFailure );
		download.start();
		FakeXHR.requests[ 0 ].respond( '', 404 );
		expect( callback ).not.toHaveBeenCalled();
		expect( onFailure ).toHaveBeenCalledWith( download, 'https://en.wikipedia.org/example', 2, callback );
	} );

	test( 'can abort all of the downloads that are in progress', () => {
		const download = popups.startDownload( 'https://en.wikipedia.org/example', 3, jest.fn() );
		popups.abortAllDownloads();
		expect( download.aborted ).toBe( true );
		expect( FakeXHR.requests[ 0 ].wasAborted ).toBe( true );
		expect( popups.pg.misc.downloadsInProgress ).toEqual( {} );
	} );
} );
