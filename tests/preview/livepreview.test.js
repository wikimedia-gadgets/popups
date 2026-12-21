'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'livepreview.js', () => {
	let convert;

	beforeAll( async () => {
		const { wiki2html } = await loadPopups();
		convert = ( wikitext ) => wiki2html( wikitext, 'https://en.wikipedia.org/wiki/Example' ).trim();
	} );

	test( 'converts bold and italic text', () => {
		expect( convert( "'''bold''' and ''italic''" ) ).toBe( '<p><b>bold</b> and <i>italic</i>' );
	} );

	test( 'converts links', () => {
		expect( convert( '[[Foo]]s' ) ).toBe( "<p><a href='/wiki/Foo'>Foos</a>" );
		expect( convert( '[[Foo|bar]]' ) ).toBe( "<p><a href='/wiki/Foo'>bar</a>" );
		expect( convert( '[https://example.org Example]' ) ).toBe( "<p><a class='external' href='https://example.org'>Example</a>" );
		expect( convert( 'Text[[Category:Foo]]' ) ).toBe( '<p>Text' );
	} );

	test( 'converts headings and lists', () => {
		expect( convert( '== Heading ==' ) ).toBe( '<h2> Heading </h2>' );
		expect( convert( '* a\n* b\n*# c' ) ).toBe( '<ul><li> a<li> b<ol><li> c</ol></ul>' );
	} );

	test( 'does not convert wikitext inside of nowiki tags', () => {
		expect( convert( "<nowiki>'''[[Foo]]''' <b></nowiki>" ) ).toBe( "<p>'''[[Foo]]''' &lt;b&gt;" );
	} );

	test( 'removes images', () => {
		expect( convert( 'a [[File:A.jpg|thumb|Caption]] b' ) ).toBe( '<p>a  b' );
		expect( convert( '[[File:A.jpg|thumb|Caption]]\nText' ) ).toBe( '<p>Text' );
	} );

	test( 'removes images that contain a link without a pipe after it', () => {
		expect( convert( 'a [[File:A.jpg [[b|c]]]] d' ) ).toBe( '<p>a  d' );
		expect( convert( '[[File:A.jpg|thumb [[b|c]]]]\nText' ) ).toBe( '<p>Text' );
	} );
} );
