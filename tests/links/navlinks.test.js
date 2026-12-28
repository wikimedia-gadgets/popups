'use strict';

const { loadPopups, wrapInDiv } = require( '../helper.js' );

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
		const getHref = ( id, title ) => popups.renderNavlinkString( `<<${ id }>>`, new Title( title ), {} ).querySelector( 'a' ).getAttribute( 'href' );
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
		const link = popups.renderNavlinkString( `<<${ id }>>`, new Title( title ), {} ).querySelector( 'a' );
		expect( link.title ).toBe( expected );
	} );

	test( 'only creates a thank link if the revision ID is known', () => {
		const getThankLink = ( query ) => {
			const params = popups.parseParams( 'https://en.wikipedia.org/w/index.php?title=Foo&' + query );
			const link = popups.renderNavlinkString( '<<thank|send thanks>>', new Title( 'Foo' ), params ).querySelector( 'a' );
			return link && link.getAttribute( 'href' );
		};
		const base = 'https://en.wikipedia.org/w/index.php?title=Special:Thanks/';
		expect( getThankLink( 'diff=456&oldid=123' ) ).toBe( base + '456' );
		expect( getThankLink( 'diff=prev&oldid=123' ) ).toBe( base + '123' );
		expect( getThankLink( 'diff=456' ) ).toBe( base + '456' );
		expect( getThankLink( 'diff=cur&oldid=prev' ) ).toBeNull();
		expect( getThankLink( 'diff=cur&oldid=123' ) ).toBeNull();
	} );

	test( 'keeps the HTML around the links, and shows an error for unknown tags', () => {
		const element = wrapInDiv( popups.renderNavlinkString( '<b><<edit>></b>*<<example>>', new Title( 'Foo' ), {} ) );
		expect( element.querySelector( 'b > .popup_edit > a' ).textContent ).toBe( 'edit' );
		expect( element.textContent ).toBe( 'edit \u22c5 Unknown navlink type: example' );
	} );

	test( 'turns menu tags into lists', () => {
		const menu = popups.renderNavlinkString( '<menu><<edit>><menurow><<history>>|<<talk>></menurow></menu>', new Title( 'Foo' ), {} ).firstElementChild;
		expect( menu.className ).toBe( 'popup_menu' );
		expect( [ ...menu.children ].map( ( item ) => item.className ) ).toEqual( [ 'popup_menu_item', 'popup_menu_row' ] );
		expect( menu.children[ 1 ].querySelectorAll( 'a' ) ).toHaveLength( 2 );
	} );
} );
