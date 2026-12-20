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
