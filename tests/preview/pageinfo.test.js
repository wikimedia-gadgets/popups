'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'pageinfo.js', () => {
	const minute = 60 * 1000;
	const hour = 60 * minute;
	const day = 24 * hour;
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	test( 'formatAge() uses units that suit the age', () => {
		expect( popups.formatAge( 1000 ) ).toBe( '1 second' );
		expect( popups.formatAge( 5 * minute + 2000 ) ).toBe( '5 minutes 2 seconds' );
		expect( popups.formatAge( 2 * hour + minute ) ).toBe( '2 hours 1 minute' );
		expect( popups.formatAge( 3 * day + 4 * hour ) ).toBe( '3 days 4 hours' );
		expect( popups.formatAge( 70 * day ) ).toBe( '10 weeks' );
	} );

	test( 'counts links, images and categories', () => {
		const wikitext = '[[Foo]] [[File:Example.png|thumb]] [[Category:One]] [[Category:Two]]';
		expect( popups.countLinks( wikitext ) ).toBe( 4 );
		expect( popups.countImages( wikitext ) ).toBe( 1 );
		expect( popups.countCategories( wikitext ) ).toBe( 2 );
	} );

	test( 'getPageInfo() summarizes a page', () => {
		const download = { owner: { article: new popups.Title( 'Foo' ) }, lastModified: new Date( Date.now() - 3 * day - hour ) };
		const info = popups.getPageInfo( 'Text about [[Foo]].\n{{stub}}', download );
		expect( info ).toBe( 'Stub, 28&nbsp;bytes, 1&nbsp;wikiLink, 0&nbsp;images, 0&nbsp;categories, 3&nbsp;days&nbsp;1&nbsp;hour&nbsp;old' );
		expect( popups.getPageInfo( '', download ) ).toBe( 'Empty page' );
	} );

	describe( 'popupFilters', () => {
		// Users put these names in their common.js, so renaming one of these functions breaks their settings.
		const names = [
			'popupFilterStubDetect',
			'popupFilterDisambigDetect',
			'popupFilterPageSize',
			'popupFilterCountLinks',
			'popupFilterCountImages',
			'popupFilterCountCategories',
			'popupFilterLastModified',
			'popupFilterWikibaseItem'
		];
		let download;

		beforeEach( () => {
			download = { owner: { article: new popups.Title( 'Foo' ) } };
		} );

		afterEach( () => {
			delete popups.pg.option.popupFilters;
		} );

		test( 'every default filter can be set by name', () => {
			expect( popups.pg.optionDefault.popupFilters ).toEqual( names.map( ( name ) => popups.pg.fn[ name ] ) );
			expect( popups.pg.optionDefault.popupFilters ).toHaveLength( names.length );
			names.forEach( ( name ) => expect( popups.pg.fn[ name ] ).toBeInstanceOf( Function ) );
		} );

		test( 'only shows the chosen filters, in the chosen order', () => {
			popups.pg.option.popupFilters = [ 'popupFilterCountImages', 'popupFilterCountLinks' ];
			expect( popups.getPageInfo( 'Text about [[Foo]].', download ) ).toBe( '0&nbsp;images, 1&nbsp;wikiLink' );
		} );

		test( "runPopupFilters() accepts names and functions, and doesn't change the list", () => {
			const custom = () => 'custom';
			const list = [ 'popupFilterCountLinks', custom ];
			expect( popups.runPopupFilters( list, '[[Foo]]', download ) ).toEqual( [ '1&nbsp;wikiLink', 'custom' ] );
			expect( list ).toEqual( [ 'popupFilterCountLinks', custom ] );
		} );

		test( 'warns about unknown names and skips them', () => {
			const warn = jest.spyOn( mw.log, 'warn' ).mockImplementation( () => {} );
			expect( popups.runPopupFilters( [ 'popupFilterPagesize', 'popupFilterCountLinks' ], '[[Foo]]', download ) ).toEqual( [ '1&nbsp;wikiLink' ] );
			expect( warn ).toHaveBeenCalledTimes( 1 );
			expect( warn.mock.calls[ 0 ][ 0 ] ).toContain( 'popupFilterPagesize' );
		} );
	} );

	test( 'formatBytes() switches to kilobytes for larger pages', () => {
		expect( popups.formatBytes( 949 ) ).toBe( '949&nbsp;bytes' );
		expect( popups.formatBytes( 12345 ) ).toBe( '12.3kB' );
	} );

	test( 'popupFilterWikibaseItem() links to the item on the repository', () => {
		const link = parseHTML( popups.popupFilterWikibaseItem( '', { wikibaseItem: 'Q42', wikibaseRepo: 'https://www.wikidata.org/wiki/$1' } ) );
		expect( link.getAttribute( 'href' ) ).toBe( 'https://www.wikidata.org/wiki/Q42' );
		expect( link.textContent ).toBe( 'Q42' );
		expect( popups.popupFilterWikibaseItem( '', {} ) ).toBe( '' );
	} );

	test( 'popupFilterWikibaseItem() escapes the item and the repository URL', () => {
		const container = parseHTML( '<div>' + popups.popupFilterWikibaseItem( '', { wikibaseItem: 'Q1"><b>x</b>', wikibaseRepo: 'https://repo.example/?a=1&title=$1' } ) + '</div>' );
		expect( container.querySelector( 'b' ) ).toBeNull();
		expect( container.querySelector( 'a' ).getAttribute( 'href' ) ).toBe( 'https://repo.example/?a=1&title=Q1"><b>x</b>' );
	} );
} );
