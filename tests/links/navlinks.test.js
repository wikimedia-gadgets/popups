'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'navlinks.js', () => {
	let popups, Title;

	beforeAll( async () => {
		popups = await loadPopups();
		Title = popups.Title;
	} );

	test( 'expands conditions', () => {
		const expand = ( string, title, params = {} ) => popups.expandConditionalNavlinkString( string, new Title( title ), params );
		expect( expand( 'if(talk){talk}else{article}', 'Talk:Foo' ) ).toBe( 'talk' );
		expect( expand( 'if(talk){talk}else{article}', 'Foo' ) ).toBe( 'article' );
		expect( expand( 'a|if(oldid){b}', 'Foo', { oldid: '123' } ) ).toBe( 'a|b' );
		expect( expand( 'if(user){if(ipuser){IP}else{account}}', 'User:192.0.2.1' ) ).toBe( 'IP' );
		expect( expand( 'if(user){if(ipuser){IP}else{account}}', 'User:Example' ) ).toBe( 'account' );
	} );

	test( 'parses tags and their attributes', () => {
		const [ before, tag, after ] = popups.navlinkStringToArray( '<b><<history|shortcut=h|hist>></b>', new Title( 'Foo' ), { oldid: '123' } );
		expect( before ).toBe( '<b>' );
		expect( tag ).toMatchObject( { id: 'history', shortcut: 'h', text: 'hist', oldid: '123' } );
		expect( after ).toBe( '</b>' );
	} );

	test( 'getNewWin() uses the setting for the link, if there is one', () => {
		const getNewWin = ( id ) => {
			const tag = new popups.NavlinkTag();
			tag.id = id;
			tag.getNewWin();
			return tag.newWin;
		};
		expect( getNewWin( 'lastContrib' ) ).toBe( true );
		expect( getNewWin( 'edit' ) ).toBeUndefined();
	} );

	test( 'creates the right link for each tag', () => {
		const getHref = ( id, title ) => parseHTML( popups.navlinkStringToHTML( `<<${ id }>>`, new Title( title ), {} ) ).querySelector( 'a' ).getAttribute( 'href' );
		const base = 'https://en.wikipedia.org/w/index.php?title=';
		expect( getHref( 'talk', 'Foo' ) ).toBe( base + 'Talk:Foo' );
		expect( getHref( 'article', 'Talk:Foo' ) ).toBe( base + 'Foo' );
		expect( getHref( 'history', 'Foo' ) ).toBe( base + 'Foo&action=history' );
		expect( getHref( 'contribs', 'User talk:Example' ) ).toBe( base + 'Special:Contributions&target=Example' );
		expect( getHref( 'lastEdit', 'Foo' ) ).toBe( base + 'Foo&diff=cur&oldid=prev' );
	} );

	test.each( [
		[ 'watch', 'Foo', 'Add Foo to my watchlist' ],
		[ 'unwatch', 'Foo', 'Remove Foo from my watchlist' ],
		[ 'delete', 'File:Foo.png', 'Delete File:Foo.png' ],
		[ 'email', 'User:Example', 'Send an email to Example' ]
	] )( 'the %s link has a tooltip', ( id, title, expected ) => {
		const link = parseHTML( popups.navlinkStringToHTML( `<<${ id }>>`, new Title( title ), {} ) ).querySelector( 'a' );
		expect( link.title ).toBe( expected );
	} );

	test( 'only creates a thank link if the revision ID is known', () => {
		const getThankLink = ( query ) => {
			const params = popups.parseParams( 'https://en.wikipedia.org/w/index.php?title=Foo&' + query );
			const link = parseHTML( popups.navlinkStringToHTML( '<<thank|send thanks>>', new Title( 'Foo' ), params ) ).querySelector( 'a' );
			return link && link.getAttribute( 'href' );
		};
		const base = 'https://en.wikipedia.org/w/index.php?title=Special:Thanks/';
		expect( getThankLink( 'diff=456&oldid=123' ) ).toBe( base + '456' );
		expect( getThankLink( 'diff=prev&oldid=123' ) ).toBe( base + '123' );
		expect( getThankLink( 'diff=456' ) ).toBe( base + '456' );
		expect( getThankLink( 'diff=cur&oldid=prev' ) ).toBeNull();
		expect( getThankLink( 'diff=cur&oldid=123' ) ).toBeNull();
	} );

	test( 'turns menu tags into lists', () => {
		const menu = parseHTML( popups.navlinkStringToHTML( '<menu><<edit>><menurow><<history>>|<<talk>></menurow></menu>', new Title( 'Foo' ), {} ) );
		expect( menu.className ).toBe( 'popup_menu' );
		expect( [ ...menu.children ].map( ( item ) => item.className ) ).toEqual( [ 'popup_menu_item', 'popup_menu_row' ] );
		expect( menu.children[ 1 ].querySelectorAll( 'a' ) ).toHaveLength( 2 );
	} );

	test.each( [
		[ '<img src=x onerror=alert(1)>', '<img src=x onerror=alert(1)>' ],
		[ '"><b>x</b>', '"><b>x</b>' ],
		[ "O'Brien", "O'Brien" ],
		[ 'A &amp; B &#39;', 'A &amp; B &#39;' ],
		[ '&lt;b&gt;', '&lt;b&gt;' ],
		[ 'Café 日本', 'Café 日本' ],
		[ 'A_B', 'A B' ],
		[ 'Foo#Caf.C3.A9_x', 'Foo#Café_x' ],
		[ "User:Example/a<b>&amp;'", "a<b>&amp;'" ]
	] )( 'the mainlink shows the title %s as text', ( title, expected ) => {
		const container = parseHTML( '<div>' + popups.navlinkStringToHTML( '<<mainlink>>', new Title( title ), {} ) + '</div>' );
		const links = container.querySelectorAll( 'a' );
		expect( links ).toHaveLength( 1 );
		expect( links[ 0 ].children ).toHaveLength( 0 );
		expect( links[ 0 ].textContent ).toBe( expected );
	} );

	test( 'the mainlink URL-encodes quotes and brackets in the title', () => {
		const link = parseHTML( popups.navlinkStringToHTML( '<<mainlink>>', new Title( '"><img src=x>&amp;' ), {} ) ).querySelector( 'a' );
		expect( link.getAttribute( 'href' ) ).toBe( 'https://en.wikipedia.org/w/index.php?title=%22%3E%3Cimg_src=x%3E%26amp;' );
		expect( link.getAttributeNames() ).toEqual( [ 'href', 'title', 'nopopup' ] );
	} );
} );
