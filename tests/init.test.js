'use strict';

const { loadPopups } = require( './helper.js' );

describe( 'init.js', () => {
	let popups, pg;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	test( 'works out the URLs of the wiki', () => {
		expect( pg.wiki.hostname ).toBe( 'en.wikipedia.org' );
		expect( pg.wiki.wikimedia ).toBe( true );
		expect( pg.wiki.titlebase ).toBe( 'https://en.wikipedia.org/w/index.php?title=' );
		expect( pg.wiki.articlebase ).toBe( 'https://en.wikipedia.org/wiki' );
		expect( pg.wiki.apiwikibase ).toBe( 'https://en.wikipedia.org/w/api.php' );
	} );

	test( 'builds regular expressions that recognize special pages by any alias', () => {
		expect( pg.re.contribs.test( 'https://en.wikipedia.org/wiki/Special:Contributions/Example' ) ).toBe( true );
		expect( pg.re.contribs.test( 'https://en.wikipedia.org/wiki/Special:Contribs/Example' ) ).toBe( true );
		expect( pg.re.contribs.test( 'https://en.wikipedia.org/wiki/Contributions' ) ).toBe( false );
		expect( pg.re.specialdiff.exec( 'https://en.wikipedia.org/wiki/Special:Diff/123/456' )[ 1 ] ).toBe( '123/456' );
	} );

	test( 'builds a regular expression that recognizes IP addresses', () => {
		expect( pg.re.ipUser.test( '192.0.2.1' ) ).toBe( true );
		expect( pg.re.ipUser.test( '2001:db8:0:0:0:0:0:1' ) ).toBe( true );
		expect( pg.re.ipUser.test( 'Example' ) ).toBe( false );
	} );

	test( 'checks whether the user is allowed to patrol', async () => {
		pg.option.popupPatrol = true;
		pg.api.client.get = () => $.Deferred().resolve( { query: { users: [ { rights: [ 'edit', 'patrol' ] } ] } } ).promise();
		popups.setUserInfo();
		await new Promise( ( resolve ) => {
			setTimeout( resolve, 20 );
		} );
		expect( pg.user.canPatrol ).toBe( true );
		expect( pg.user.canReview ).toBe( false );
	} );
} );
