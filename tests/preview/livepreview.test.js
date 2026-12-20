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

	test( 'converts definition lists and indented lines', () => {
		expect( convert( '; a\n: b' ) ).toBe( '<dl><dt> a<dd> b</dl>' );
		expect( convert( ': a\n:: b\n: c\n* d' ) ).toBe( '<dl><dd> a<dl><dd> b</dl><dd> c</dl><ul><li> d</ul>' );
		expect( convert( '*: a\n#: b' ) ).toBe( '<ul><dl><dd> a</dl></ul><ol><dl><dd> b</dl></ol>' );
	} );

	test( 'does not convert wikitext inside of nowiki tags', () => {
		expect( convert( "<nowiki>'''[[Foo]]''' <b></nowiki>" ) ).toBe( "<p>'''[[Foo]]''' &lt;b&gt;" );
	} );
} );
