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
		const base = '/w/index.php?title=';
		expect( getHref( 'talk', 'Foo' ) ).toBe( '/wiki/Talk:Foo' );
		expect( getHref( 'article', 'Talk:Foo' ) ).toBe( '/wiki/Foo' );
		expect( getHref( 'history', 'Foo' ) ).toBe( base + 'Foo&action=history' );
		expect( getHref( 'contribs', 'User talk:Example' ) ).toBe( base + 'Special:Contributions&target=Example' );
		expect( getHref( 'lastEdit', 'Foo' ) ).toBe( base + 'Foo&diff=cur&oldid=prev' );
		expect( getHref( 'new', 'Talk:Foo' ) ).toBe( base + 'Talk:Foo&action=edit&section=new' );
		expect( getHref( 'blocklog', 'User:Example' ) ).toBe( base + 'Special:Log&type=block&page=User%3AExample' );
		expect( getHref( 'unblock', 'User:Example' ) ).toBe( base + 'Special:Ipblocklist&action=unblock&ip=Example' );
		expect( getHref( 'search', 'Foo bar' ) ).toBe( base + 'Special:Search&fulltext=Search&search=Foo%20bar' );
		expect( getHref( 'userSpace', 'User:Example' ) ).toContain( 'prefix=' );
	} );

	test( 'the main link of an old revision has both the revision and the section', () => {
		const link = parseHTML( popups.navlinkStringToHTML( '<<mainlink>>', new Title( 'Foo#Bar' ), { oldid: '123' } ) ).querySelector( 'a' );
		expect( link.getAttribute( 'href' ) ).toBe( '/w/index.php?title=Foo&oldid=123#Bar' );
	} );

	test( 'the delete link encodes the name of the file', () => {
		const link = parseHTML( popups.navlinkStringToHTML( '<<delete>>', new Title( 'File:A & B.png' ), {} ) ).querySelector( 'a' );
		expect( new URL( link.href ).searchParams.get( 'image' ) ).toBe( 'A & B.png' );
	} );

	test.each( [
		[ 'contribs', 'User:Example user', 'User:Example user' ],
		[ 'contribs', 'User:2001:DB8:0:0:0:0:0:1', 'User:2001:DB8:0:0:0:0:0:1' ],
		[ 'contribs', 'User:A+B & Ü', 'User:A+B & Ü' ],
		[ 'whatLinksHere', 'Talk:Foo/bar & 50%', 'Talk:Foo/bar & 50%' ],
		[ 'talk', 'A+B & C?', 'Talk:A+B & C?' ],
		[ 'history', 'A+B & C?', 'A+B & C?' ]
	] )( 'popups can read the title from its own %s link for %s', ( id, title, expected ) => {
		const link = parseHTML( popups.navlinkStringToHTML( `<<${ id }>>`, new Title( title ), {} ) ).querySelector( 'a' );
		expect( popups.isPopupLink( link ) ).toBe( true );
		expect( Title.fromAnchor( link ).toString() ).toBe( expected );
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
		const base = '/wiki/Special:Thanks/';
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
} );
