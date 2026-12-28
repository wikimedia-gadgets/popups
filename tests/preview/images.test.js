'use strict';

const { FakeXHR, loadPopups, parseHTML } = require( '../helper.js' );

describe( 'images.js', () => {
	let popups, pg;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	test( 'finds the first image in wikitext', () => {
		expect( popups.getValidImageFromWikiText( 'Text [[Image:example one.png|thumb|Caption]] [[File:Two.png]]' ) ).toBe( 'File:Example one.png' );
		expect( popups.getValidImageFromWikiText( '{{Infobox\n| image = Example.jpg\n| name = Foo\n}}' ) ).toBe( 'File:Example.jpg' );
		expect( popups.getValidImageFromWikiText( 'No images here' ) ).toBeNull();
	} );

	test( 'ignores images that are commented out', () => {
		expect( popups.getValidImageFromWikiText( '<!-- [[File:One.png]] --> [[File:Two.png]]' ) ).toBe( 'File:Two.png' );
	} );

	test( 'downloads the image information and shows the thumbnail', () => {
		FakeXHR.requests = [];
		const element = parseHTML( '<div>' + popups.imageHTML( null, 1 ) + '</div>' );
		document.body.appendChild( element );
		pg.current.article = new popups.Title( 'Foo' );
		const navpop = { idNumber: 1, visible: true, pending: 0 };
		popups.loadImage( new popups.Title( 'File:Example.png' ), navpop );
		expect( FakeXHR.requests[ 0 ].url ).toContain( 'titles=File:Example.png' );
		expect( navpop.pending ).toBe( 1 );
		FakeXHR.requests[ 0 ].respond( { query: { pages: [ { imageinfo: [ { thumburl: 'https://example.org/thumb.png', descriptionurl: 'https://example.org/File:Example.png' } ] } ] } } );
		// Otherwise the popup counts as unfinished, and is built again every time the link is hovered over.
		expect( navpop.pending ).toBe( 0 );
		const image = element.querySelector( 'img' );
		expect( image.src ).toBe( 'https://example.org/thumb.png' );
		expect( image.width ).toBe( 60 );
		expect( image.style.display ).toBe( 'inline' );
		expect( element.querySelector( 'a' ).href ).toBe( 'https://example.org/File:Example.png' );
	} );

	// https://phabricator.wikimedia.org/T187064
	test.each( [
		[ 'leaves out images from the bad image list in the popup of a page', 'Foo & bar', false ],
		[ "shows images from the bad image list in the popup of the file's own page", 'File:Example.png', true ]
	] )( '%s', ( name, title, shown ) => {
		FakeXHR.requests = [];
		pg.cache.pages = [];
		const element = parseHTML( '<div>' + popups.imageHTML( null, 3 ) + '</div>' );
		document.body.appendChild( element );
		const article = new popups.Title( title );
		pg.current.article = article;
		popups.loadImage( new popups.Title( 'File:Example.png' ), { idNumber: 3, visible: true, pending: 0, article } );
		const url = FakeXHR.requests[ 0 ].url;
		expect( url ).toContain( 'iiprop=url|mime|badfile' );
		expect( url.includes( '&iibadfilecontexttitle=Foo_%26_bar' ) ).toBe( !shown );
		FakeXHR.requests[ 0 ].respond( { query: { pages: [ { title: 'File:Example.png', imageinfo: [ { thumburl: 'https://example.org/thumb.png', badfile: true } ] } ] } } );
		element.remove();
		expect( element.querySelector( 'img' ).src === 'https://example.org/thumb.png' ).toBe( shown );
	} );

	// https://en.wikipedia.org/wiki/MediaWiki_talk:Gadget-popups.js#Feature_request:_Show_larger_version_of_image_on_click_with_"sizetoggle"
	test( 'downloads a larger thumbnail when the image is enlarged', () => {
		FakeXHR.requests = [];
		const respond = ( request, thumburl ) => request.respond( { query: { pages: [ { title: 'File:A & B.png', imageinfo: [ { thumburl } ] } ] } } );
		const element = parseHTML( '<div>' + popups.imageHTML( null, 2 ) + '</div>' );
		document.body.appendChild( element );
		const article = new popups.Title( 'File:A & B.png' );
		// Clicking on the image always toggles its size in the popup of a file page.
		pg.current.article = article;
		popups.loadImage( article, { idNumber: 2, visible: true, pending: 0 } );
		respond( FakeXHR.requests[ 0 ], 'https://example.org/small.png' );
		const link = element.querySelector( 'a' );
		const image = element.querySelector( 'img' );
		// jsdom doesn't have a layout, so pretend that the enlarged image is 350 pixels wide, on a high-DPI screen.
		Object.defineProperty( image, 'offsetWidth', { get: () => image.style.width === '100%' ? 350 : 60 } );
		window.devicePixelRatio = 2;

		link.click();
		expect( image.style.width ).toBe( '100%' );
		expect( image.style.paddingBottom ).toBe( '0.5em' );
		// The small image stays until the larger one is available.
		expect( image.src ).toBe( 'https://example.org/small.png' );
		expect( FakeXHR.requests ).toHaveLength( 2 );
		expect( FakeXHR.requests[ 1 ].url ).toContain( 'iiurlwidth=700&titles=File:A_%26_B.png' );
		respond( FakeXHR.requests[ 1 ], 'https://example.org/large.png' );
		expect( image.src ).toBe( 'https://example.org/large.png' );

		// Shrinking the image, and enlarging it again, doesn't need another download.
		link.click();
		expect( image.style.width ).toBe( '' );
		expect( image.style.paddingBottom ).toBe( '' );
		link.click();
		expect( image.style.width ).toBe( '100%' );
		expect( FakeXHR.requests ).toHaveLength( 2 );
		window.devicePixelRatio = 1;
	} );
} );
