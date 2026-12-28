'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'titles.js', () => {
	let popups, Title;

	beforeAll( async () => {
		popups = await loadPopups();
		Title = popups.Title;
	} );

	test( 'gets the title and anchor from different kinds of URLs', () => {
		const title = Title.fromURL( 'https://en.wikipedia.org/wiki/Caf%C3%A9_au_lait#Some_section' );
		expect( title.toString( true ) ).toBe( 'Café au lait' );
		expect( title.anchor ).toBe( 'Some_section' );
		expect( Title.fromURL( 'https://en.wikipedia.org/w/index.php?title=Foo_bar&action=edit' ).toString() ).toBe( 'Foo bar' );
		expect( Title.fromURL( 'https://en.wikipedia.org/wiki/Special:Contributions/Example' ).toString() ).toBe( 'User:Example' );
	} );

	// https://phabricator.wikimedia.org/T311185
	test.each( [
		[ '/wiki/107%25_rule', '107% rule', '107%25_rule' ],
		[ '/w/index.php?title=107%25_rule&action=history', '107% rule', '107%25_rule' ],
		[ '/wiki/100%25_Caf%C3%A9', '100% Café', '100%25_Caf%C3%A9' ],
		[ '/wiki/Foo#100%25_cotton', 'Foo#100%_cotton', 'Foo#100%25_cotton' ],
		[ '/wiki/Special:Contributions/100%25_Example', 'User:100% Example', 'User:100%25_Example' ],
		[ '/wiki/Special:WhatLinksHere/107%25_rule', '107% rule', '107%25_rule' ],
		// Browsers accept a percent sign that isn't encoded.
		[ '/wiki/107%_rule', '107% rule', '107%25_rule' ]
	] )( 'decodes percent signs in %j once', ( path, expectedTitle, expectedUrl ) => {
		const title = Title.fromURL( 'https://en.wikipedia.org' + path );
		expect( title.toString() ).toBe( expectedTitle );
		expect( title.urlString() ).toBe( expectedUrl );
	} );

	test( "keeps URLs that can't be decoded", () => {
		expect( Title.fromURL( 'https://en.wikipedia.org/wiki/Foo%FF' ).toString() ).toBe( 'Foo%FF' );
	} );

	test.each( [
		'/wiki/X%3Cimg_src%3Dx%3E',
		'/wiki/X%22%3E',
		'/wiki/A%5BB%5D',
		'/wiki/A%7CB',
		'/wiki/A%7BB%7D',
		'/wiki/A%0AB',
		'/w/index.php?title=X%3Cb%3E&action=edit',
		'/wiki/Special:Contributions/X%3Cb%3E'
	] )( 'rejects titles with characters that MediaWiki does not allow: %s', ( path ) => {
		expect( Title.fromURL( 'https://en.wikipedia.org' + path ).value ).toBeNull();
	} );

	test( 'allows characters that MediaWiki allows in titles', () => {
		expect( Title.fromURL( "https://en.wikipedia.org/wiki/Ender's_Game_(1+1=2)_%26_~;!" ).toString() ).toBe( "Ender's Game (1+1=2) & ~;!" );
		// The section can contain anything.
		expect( Title.fromURL( 'https://en.wikipedia.org/wiki/Foo#A.3CB.3E' ).toString() ).toBe( 'Foo#A<B>' );
	} );

	test( 'rejects redirect targets in wikitext with characters that MediaWiki does not allow', () => {
		expect( new Title().fromWikiText( 'X%3Cimg src=x%3E' ).value ).toBeNull();
		expect( new Title().fromWikiText( 'Foo_bar' ).toString() ).toBe( 'Foo bar' );
	} );

	test.each( [
		[ 'Foo bar#Some_section', 'Foo bar#Some section', 'Foo_bar#Some_section' ],
		[ 'Foo#Why%3F', 'Foo#Why?', 'Foo#Why%3F' ],
		[ 'Why%3F', 'Why?', 'Why%3F' ],
		[ 'Foo#100%25_cotton', 'Foo#100% cotton', 'Foo#100%25_cotton' ],
		[ '100% Wolf', '100% Wolf', '100%25_Wolf' ]
	] )( 'decodes percent-encoding in the wikilink %j', ( wikitext, expectedTitle, expectedUrl ) => {
		const title = Title.fromWikiText( wikitext );
		expect( title.toString() ).toBe( expectedTitle );
		expect( title.urlString() ).toBe( expectedUrl );
	} );

	test( 'converts between articles and talk pages', () => {
		expect( new Title( 'Foo' ).talkPage().toString() ).toBe( 'Talk:Foo' );
		expect( new Title( 'User:Foo' ).talkPage().urlString() ).toBe( 'User_talk:Foo' );
		expect( new Title( 'Talk:Foo' ).talkPage() ).toBeNull();
		expect( new Title( 'User talk:Foo' ).articleFromTalkPage().toString() ).toBe( 'User:Foo' );
	} );

	test( 'uses spaces in the titles of talk pages, and underscores in their URLs', () => {
		const talkPage = new Title( 'User:Foo bar' ).talkPage();
		expect( talkPage.toString() ).toBe( 'User talk:Foo bar' );
		expect( talkPage.urlString() ).toBe( 'User_talk:Foo_bar' );
	} );

	test( 'gets the username from user pages only', () => {
		expect( new Title( 'User talk:Example/Archive 1' ).userName().toString() ).toBe( 'Example' );
		expect( new Title( 'User talk:Example' ).userName( true ).toString() ).toBe( 'User:Example' );
		expect( new Title( 'Example' ).userName() ).toBeNull();
	} );

	test( 'gets the parameters from diff URLs', () => {
		expect( popups.parseParams( 'https://en.wikipedia.org/wiki/Special:Diff/123/456' ) ).toEqual( { oldid: '123', diff: '456' } );
		expect( popups.parseParams( 'https://en.wikipedia.org/w/index.php?title=Foo&diff=456&oldid=123#bar' ) ).toEqual( { title: 'Foo', oldid: '123', diff: '456' } );
		expect( popups.parseParams( 'https://en.wikipedia.org/wiki/Foo' ) ).toEqual( {} );
	} );

	test( 'fixVectorMenuPopups() only marks the first link in the first menu heading', () => {
		const menus = parseHTML( '<div><nav class="vector-menu"><a></a><h3><span><a id="first"></a></span><a></a></h3><h3><a></a></h3></nav><nav class="vector-menu"><h3><a></a></h3></nav></div>' );
		document.body.appendChild( menus );
		popups.fixVectorMenuPopups();
		const marked = [ ...menus.querySelectorAll( 'a' ) ].filter( ( link ) => link.inNopopupSpan );
		menus.remove();
		expect( marked.map( ( link ) => link.id ) ).toEqual( [ 'first' ] );
	} );

	test( 'isValidImageName() accepts titles and strings', () => {
		expect( popups.isValidImageName( new Title( 'File:Foo.jpg' ) ) ).toBe( true );
		expect( popups.isValidImageName( new Title( 'File:{{{1}}}' ) ) ).toBe( false );
		expect( popups.isValidImageName( 'Foo.jpg' ) ).toBe( true );
		expect( popups.isValidImageName( '{{{1}}}' ) ).toBe( false );
	} );

	test( 'copies the title and anchor of another title', () => {
		const title = new Title( new Title( 'Foo_bar#Some_section' ) );
		expect( title.value ).toBe( 'Foo bar' );
		expect( title.anchor ).toBe( 'Some_section' );
	} );

	test( 'only gives popups to links to pages on this wiki', () => {
		const isPopupLink = ( href ) => popups.isPopupLink( parseHTML( `<a href="${ href }">link</a>` ) );
		expect( isPopupLink( '/wiki/Foo' ) ).toBe( true );
		expect( isPopupLink( '/wiki/Special:Contributions/Example' ) ).toBe( true );
		expect( isPopupLink( '/wiki/Special:RecentChanges' ) ).toBe( false );
		expect( isPopupLink( 'https://example.org/wiki/Foo' ) ).toBe( false );
	} );

	// https://phabricator.wikimedia.org/T395898
	test( 'does not give popups to links to talk page comments and threads, or to button links', () => {
		const isPopupLink = ( html ) => popups.isPopupLink( parseHTML( html ) );
		expect( isPopupLink( '<a class="ext-discussiontools-init-timestamplink" href="/wiki/Talk:Foo">12:00, 1 January 2024</a>' ) ).toBe( false );
		expect( isPopupLink( '<a href="/wiki/Talk:Foo#c-Example-20240130130500-Some_heading">Latest comment</a>' ) ).toBe( false );
		expect( isPopupLink( '<a href="/wiki/Talk:Foo#h-Some_heading-20240130130500">Latest thread</a>' ) ).toBe( false );
		expect( isPopupLink( '<a role="button" href="/wiki/Talk:Foo">subscribe</a>' ) ).toBe( false );
		// Normal section links still get popups, even if the section's name starts with "c-".
		expect( isPopupLink( '<a href="/wiki/Talk:Foo#Some_heading">section</a>' ) ).toBe( true );
		expect( isPopupLink( '<a href="/wiki/Foo#c-section">section</a>' ) ).toBe( true );
	} );

	test( 'only gives popups to link elements', () => {
		const isPopupLink = ( html ) => popups.isPopupLink( parseHTML( html ) );
		expect( isPopupLink( '<a href="/wiki/abc">abc</a>' ) ).toBe( true );
		expect( isPopupLink( '<span>abc</span>' ) ).toBe( false );
		expect( isPopupLink( '<input type=button value=abc>' ) ).toBe( false );
		expect( isPopupLink( 'text' ) ).toBe( false );
	} );
} );
