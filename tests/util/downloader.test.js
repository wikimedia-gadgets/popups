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
		FakeXHR.requests[ 0 ].respond( { query: {} } );
		expect( callback ).toHaveBeenCalledWith( download );
		expect( download.data ).toEqual( { query: {} } );
	} );

	test.each( [
		[ '<html>', null, 'errlog', 'Invalid JSON from https://en.wikipedia.org/example' ],
		[ { error: { code: 'badvalue', info: 'Some error' } }, expect.anything(), 'errlog', 'badvalue: Some error' ],
		[ { warnings: { query: { warnings: 'Some warning' } } }, expect.anything(), 'log', 'query: Some warning' ]
	] )( 'logs problems with the API response %j', ( response, data, logFunction, message ) => {
		const original = window[ logFunction ];
		window[ logFunction ] = jest.fn();
		const callback = jest.fn();
		popups.startDownload( 'https://en.wikipedia.org/example', 10, callback );
		FakeXHR.requests[ 0 ].respond( response );
		expect( window[ logFunction ] ).toHaveBeenCalledWith( message );
		window[ logFunction ] = original;
		expect( callback.mock.calls[ 0 ][ 0 ].data ).toEqual( data );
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

	test( 'retries a failed download twice', () => {
		const callback = jest.fn();
		popups.startDownload( 'https://en.wikipedia.org/example', 5, callback );
		for ( let i = 0; i < 3; i++ ) {
			expect( FakeXHR.requests ).toHaveLength( i + 1 );
			FakeXHR.requests[ i ].respond( '', 503 );
		}
		expect( FakeXHR.requests ).toHaveLength( 3 );
		expect( callback ).not.toHaveBeenCalled();
	} );

	test( 'passes the same download to the callback after a retry', () => {
		const callback = jest.fn();
		const download = popups.startDownload( 'https://en.wikipedia.org/example', 6, callback );
		FakeXHR.requests[ 0 ].respond( '', 0 );
		FakeXHR.requests[ 1 ].respond( { query: {} } );
		expect( callback ).toHaveBeenCalledWith( download );
		expect( download.data ).toEqual( { query: {} } );
	} );

	test( "doesn't retry downloads that were aborted or that would fail again", () => {
		popups.startDownload( 'https://en.wikipedia.org/example', 7, jest.fn() );
		FakeXHR.requests[ 0 ].respond( '', 429 );
		expect( FakeXHR.requests ).toHaveLength( 1 );
		popups.startDownload( 'https://en.wikipedia.org/example', 8, jest.fn() );
		popups.abortAllDownloads();
		FakeXHR.requests[ 1 ].respond( '', 0 );
		expect( FakeXHR.requests ).toHaveLength( 2 );
	} );

	test( 'can abort all of the downloads that are in progress', () => {
		const download = popups.startDownload( 'https://en.wikipedia.org/example', 3, jest.fn() );
		popups.abortAllDownloads();
		expect( download.aborted ).toBe( true );
		expect( FakeXHR.requests[ 0 ].wasAborted ).toBe( true );
		expect( popups.pg.misc.downloadsInProgress ).toEqual( {} );
	} );

	test( 'fakeDownload() passes cached data to the callback without downloading anything', () => {
		const owner = {};
		const lastModified = new Date();
		const callback = jest.fn();
		popups.fakeDownload( 'https://en.wikipedia.org/example', 9, callback, 'some data', lastModified, owner );
		expect( callback ).toHaveBeenCalledTimes( 1 );
		expect( callback.mock.calls[ 0 ][ 0 ] ).toMatchObject( { id: 9, data: 'some data', lastModified, owner } );
		expect( FakeXHR.requests ).toHaveLength( 0 );
	} );
} );
