'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'tools.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	test( 'simplePrintf() fills in placeholders by order or by number', () => {
		expect( popups.simplePrintf( '%s made %s edits', [ 'Example', 5 ] ) ).toBe( 'Example made 5 edits' );
		expect( popups.simplePrintf( '$2 before $1', [ 'a', 'b' ] ) ).toBe( 'b before a' );
		expect( popups.simplePrintf( '%s and %s', [ 'a' ] ) ).toBe( 'a and %s' );
	} );

	test( 'escapes and unescapes HTML', () => {
		const text = '<b title="x">A & B</b>';
		const html = '&lt;b title=&quot;x&quot;&gt;A &amp; B&lt;/b&gt;';
		expect( popups.pg.escapeQuotesHTML( text ) ).toBe( html );
		expect( popups.pg.unescapeQuotesHTML( html ) ).toBe( text );
	} );

	test( 'getJsObj() parses JSON and returns 1 if it is invalid', () => {
		expect( popups.getJsObj( '{"query":{"a":1}}' ) ).toEqual( { query: { a: 1 } } );
		expect( popups.getJsObj( '<html>' ) ).toBe( 1 );
	} );

	test( 'anyChild() returns the first child, or null if there is none', () => {
		expect( popups.anyChild( [ 'a', 'b' ] ) ).toBe( 'a' );
		expect( popups.anyChild( { x: 'a', y: 'b' } ) ).toBe( 'a' );
		expect( popups.anyChild( {} ) ).toBeNull();
		expect( popups.anyChild( null ) ).toBeNull();
		expect( popups.anyChild( undefined ) ).toBeNull();
	} );

	test( 'zeroFill() pads numbers', () => {
		expect( popups.zeroFill( 5 ) ).toBe( '05' );
		expect( popups.zeroFill( 12 ) ).toBe( '12' );
		expect( popups.zeroFill( 5, 3 ) ).toBe( '005' );
	} );

	test( 'map() works with arrays and objects', () => {
		const double = ( number ) => number * 2;
		expect( popups.map( double, [ 1, 2 ] ) ).toEqual( [ 2, 4 ] );
		expect( popups.map( double, { a: 1, b: 2 } ) ).toEqual( { a: 2, b: 4 } );
	} );

	test( 'escapeQuotesHTML() escapes ampersands once and leaves single quotes alone', () => {
		expect( popups.pg.escapeQuotesHTML( "&amp; &lt;b&gt; &#39; ' %3C" ) ).toBe( "&amp;amp; &amp;lt;b&amp;gt; &amp;#39; ' %3C" );
		expect( popups.pg.escapeQuotesHTML( '' ) ).toBe( '' );
		for ( const text of [ '"><img src=x onerror=alert(1)>', '&amp;&quot;', 'Café 日本 $& \\' ] ) {
			expect( popups.pg.unescapeQuotesHTML( popups.pg.escapeQuotesHTML( text ) ) ).toBe( text );
		}
	} );
} );
