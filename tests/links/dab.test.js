'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'dab.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	// "&nbsp;" is used for the spaces in the links.
	const getText = ( html ) => parseHTML( html ).textContent.replace( /\u00a0/g, ' ' );

	test( 'lists each link on a disambiguation page once', () => {
		const wikitext = '* [[Mercury (planet)|Mercury]]\n* [[Mercury (element)]]\n* [[Mercury (planet)]]\n[[fr:Mercure]]';
		const links = popups.listLinks( wikitext, new popups.Title( 'Mercury (disambiguation)' ), 'Example' );
		expect( links.map( getText ) ).toEqual( [ 'Mercury (element)', 'Mercury (planet)', 'wiktionary:Mercury', 'remove this link' ] );
	} );

	test( 'only leaves out images and categories, not articles with similar titles', () => {
		const wikitext = '* [[Category theory]]\n* [[Imagery]]\n[[Image:Example.png]]\n[[Category:Example]]';
		const links = popups.listLinks( wikitext, new popups.Title( 'Example' ), 'Example' );
		expect( links.map( getText ) ).toEqual( [ 'Category theory', 'Imagery', 'wiktionary:Example', 'remove this link' ] );
	} );

	test( 'creates a link that replaces the link to the disambiguation page', () => {
		const link = parseHTML( popups.retargetDab( 'Mercury (planet)', 'Mercury', 'Mercury', 'Example' ) );
		const url = new URL( link.href );
		expect( url.searchParams.get( 'title' ) ).toBe( 'Example' );
		const commands = popups.parseCmd( url.searchParams.get( 'autoedit' ) );
		expect( popups.execCmds( '[[Mercury]] and [[mercury|it]]', commands ) ).toBe( '[[Mercury (planet)|Mercury]] and [[Mercury (planet)|it]]' );
	} );

	test( 'creates a link that removes red links', () => {
		const link = parseHTML( popups.popupRedlinkHTML( new popups.Title( 'Missing page' ) ) );
		const commands = popups.parseCmd( new URL( link.href ).searchParams.get( 'autoedit' ) );
		expect( popups.execCmds( '[[Missing page]], [[missing page|label]], [[Other]]', commands ) ).toBe( 'Missing page, label, [[Other]]' );
	} );
} );
