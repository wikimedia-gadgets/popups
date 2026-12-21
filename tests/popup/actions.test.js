'use strict';

const { FakeXHR, loadPopups, parseHTML } = require( '../helper.js' );

describe( 'actions.js', () => {
	let popups, pg;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	afterEach( () => {
		jest.useRealTimers();
	} );

	test( 'adds popups to a link and removes them again', () => {
		const link = parseHTML( '<a href="/wiki/Example">Example</a>' );
		popups.addTooltip( link );
		expect( link.hasPopup ).toBe( true );
		expect( link.onmouseover ).toBe( popups.mouseOverWikiLink );
		popups.removeTooltip( link );
		expect( link.hasPopup ).toBe( false );
		expect( link.onmouseover ).toBeNull();
	} );

	test( 'logs the index of links without a URL', () => {
		const log = jest.spyOn( window, 'log' );
		const link = parseHTML( '<a href="/wiki/Example">Example</a>' );
		popups.setupTooltipsLoop( [ link, parseHTML( '<a>No URL</a>' ) ], 0, 250, 100 );
		expect( log ).toHaveBeenCalledWith( 'got null anchor at index 1' );
	} );

	test( 'shows a popup and downloads a preview after hovering over a link', () => {
		jest.useFakeTimers();
		FakeXHR.requests = [];
		const link = parseHTML( '<a href="/wiki/Example_page" title="Example page">Example</a>' );
		popups.Navpopup.tracker.setPosition( 10, 10 );
		popups.showPopupForLink( link );
		expect( link.title ).toBe( '' );
		expect( link.navpopup.isVisible() ).toBe( false );
		expect( FakeXHR.requests ).toHaveLength( 0 );

		jest.advanceTimersByTime( 1000 );
		expect( link.navpopup.isVisible() ).toBe( true );
		expect( link.navpopup.mainDiv.textContent ).toContain( 'Example page' );
		expect( FakeXHR.requests ).toHaveLength( 1 );
		expect( FakeXHR.requests[ 0 ].url ).toContain( 'titles=Example_page' );
	} );

	test( 'anchorize() skips to the linked section', () => {
		const wikitext = 'Intro\n== First ==\nOne\n== Second [[link|one]] ==\nTwo';
		expect( popups.anchorize( wikitext, 'First' ) ).toBe( '== First ==\nOne\n== Second [[link|one]] ==\nTwo' );
		expect( popups.anchorize( wikitext, 'Second one' ) ).toBe( '== Second [[link|one]] ==\nTwo' );
		expect( popups.anchorize( wikitext, 'Missing' ) ).toBe( wikitext );
	} );

	test( 'shows the wikitext of templates with its line breaks', () => {
		const element = parseHTML( '<div id="popupPreview21"></div>' );
		document.body.appendChild( element );
		popups.insertArticlePreview( { data: '{{a\n| b = \\n\n}}' }, new popups.Title( 'Template:Example' ), { idNumber: 21 } );
		element.remove();
		expect( element.querySelector( 'span' ).innerHTML ).toBe( '{{a<br>\n| b = \\n<br>\n}}' );
	} );

	test( 'can require a modifier key to be pressed, or to not be pressed', () => {
		const link = parseHTML( '<a href="/wiki/Example">Example</a>' );
		expect( popups.isCorrectModifier( link, { ctrlKey: false } ) ).toBe( true );
		pg.option.popupModifier = 'ctrl';
		expect( popups.isCorrectModifier( link, { ctrlKey: true } ) ).toBe( true );
		expect( popups.isCorrectModifier( link, { ctrlKey: false } ) ).toBe( false );
		pg.option.popupModifierAction = 'disable';
		expect( popups.isCorrectModifier( link, { ctrlKey: true } ) ).toBe( false );
		expect( popups.isCorrectModifier( link, { ctrlKey: false } ) ).toBe( true );
	} );

	// https://en.wikipedia.org/wiki/MediaWiki_talk:Gadget-popups.js#Fix_NPE_in_Title_class
	test( 'ignores links that lost their href after the popup was attached', () => {
		const link = parseHTML( '<a href="/wiki/Foo" title="Subscribe">Subscribe</a>' );
		document.body.appendChild( link );
		popups.addTooltip( link );
		expect( link.hasPopup ).toBe( true );
		popups.pg.current.link = null;

		// OOUI does this when a button is disabled.
		link.removeAttribute( 'href' );
		expect( () => link.onmouseover( {} ) ).not.toThrow();
		expect( link.navpopup ).toBeUndefined();
		expect( link.title ).toBe( 'Subscribe' );
		expect( popups.pg.current.link ).toBeNull();

		// The popup works again when the button is enabled.
		link.setAttribute( 'href', '/wiki/Foo' );
		link.onmouseover( {} );
		expect( link.navpopup.article.toString() ).toBe( 'Foo' );
		link.onmousedown();
		link.navpopup.mainDiv.remove();
		link.remove();
	} );

	test( 'shows HTML and entities in the wikitext of templates as text', () => {
		const element = parseHTML( '<div id="popupPreview22"></div>' );
		document.body.appendChild( element );
		const wikitext = '<img src=x onerror=alert(1)>\n"><b>\'x\'</b> &amp; &lt;i&gt;';
		popups.insertArticlePreview( { data: wikitext }, new popups.Title( 'Template:Example' ), { idNumber: 22 } );
		element.remove();
		const span = element.querySelector( 'span' );
		expect( span.innerHTML ).toBe( '&lt;img src=x onerror=alert(1)&gt;<br>\n"&gt;&lt;b&gt;\'x\'&lt;/b&gt; &amp;amp; &amp;lt;i&amp;gt;' );
		expect( span.textContent ).toBe( wikitext );
	} );
} );
