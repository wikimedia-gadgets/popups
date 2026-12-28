'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'livepreview.js', () => {
	let convert, popups;

	beforeAll( async () => {
		popups = await loadPopups();
		const { wiki2html } = popups;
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

	test.each( [ 'http', 'https' ] )( 'converts %s links without a label', ( protocol ) => {
		const link = parseHTML( convert( `[${ protocol }://example.org]` ) ).querySelector( 'a' );
		expect( link.className ).toBe( 'external' );
		expect( link.getAttribute( 'href' ) ).toBe( `${ protocol }://example.org` );
		expect( link.textContent ).toBe( '[#]' );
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

	test( 'removes images', () => {
		expect( convert( 'a [[File:A.jpg|thumb|Caption]] b' ) ).toBe( '<p>a  b' );
		expect( convert( '[[File:A.jpg|thumb|Caption]]\nText' ) ).toBe( '<p>Text' );
	} );

	test( 'removes images that contain a link without a pipe after it', () => {
		expect( convert( 'a [[File:A.jpg [[b|c]]]] d' ) ).toBe( '<p>a  d' );
		expect( convert( '[[File:A.jpg|thumb [[b|c]]]]\nText' ) ).toBe( '<p>Text' );
	} );

	test( 'removes images that use the Image: alias or a lowercase namespace', () => {
		expect( convert( 'a [[Image:A.jpg|thumb|Caption]] b' ) ).toBe( '<p>a  b' );
		expect( convert( '[[Image:A.jpg|thumb|Caption]]\nText' ) ).toBe( '<p>Text' );
		expect( convert( 'a [[file:A.jpg|thumb|Caption]] b' ) ).toBe( '<p>a  b' );
	} );

	test( "removes images that use the wiki's own name for the File namespace", () => {
		const originalNamespaces = mw.config.get( 'wgFormattedNamespaces' );
		mw.config.set( 'wgFormattedNamespaces', { ...originalNamespaces, 6: 'Datei' } );
		try {
			popups.setupLivePreview();
			expect( convert( 'a [[Datei:A.jpg|mini|Caption]] b' ) ).toBe( '<p>a  b' );
			expect( convert( '[[Datei:A.jpg|thumb|Caption]]\nText' ) ).toBe( '<p>Text' );
		} finally {
			mw.config.set( 'wgFormattedNamespaces', originalNamespaces );
			popups.setupLivePreview();
		}
	} );

	test( 'escapes quotes in the page URL of relative links', () => {
		const html = popups.wiki2html( '[[/foo]] and [[/bar|Bar]]', "https://en.wikipedia.org/wiki/User:Example/a'onmouseenter='alert(1)//" );
		const links = parseHTML( '<div>' + html + '</div>' ).querySelectorAll( 'a' );
		expect( links ).toHaveLength( 2 );
		for ( const link of links ) {
			expect( link.getAttributeNames() ).toEqual( [ 'href' ] );
		}
		expect( links[ 0 ].getAttribute( 'href' ) ).toBe( "https://en.wikipedia.org/wiki/User:Example/a'onmouseenter='alert(1)///foo" );
		expect( links[ 1 ].textContent ).toBe( 'Bar' );
	} );
} );
