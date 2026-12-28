'use strict';

const { loadPopups, wrapInDiv } = require( '../helper.js' );

describe( 'dab.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	/**
	 * "&nbsp;" is used for the spaces in the links.
	 *
	 * @param {HTMLElement} element
	 * @return {string}
	 */
	const getText = ( element ) => element.textContent.replace( /\u00a0/g, ' ' );

	test( 'lists each link on a disambiguation page once', () => {
		const wikitext = '* [[Mercury (planet)|Mercury]]\n* [[Mercury (element)]]\n* [[Mercury (planet)]]\n[[fr:Mercure]]';
		const links = popups.listLinks( wikitext, new popups.Title( 'Mercury (disambiguation)' ), 'Example' );
		expect( links.map( getText ) ).toEqual( [ 'Mercury (element)', 'Mercury (planet)', 'wiktionary:Mercury', 'remove this link' ] );
	} );

	test( 'makeFixDab() shows the links', () => {
		const navpop = { originalArticle: new popups.Title( 'Mercury' ) };
		const element = wrapInDiv( ...popups.makeFixDab( '[[Mercury (planet)]] [[Mercury (element)]]', navpop ) );
		expect( getText( element ) ).toBe( 'Click to disambiguate this link to:Mercury (element), Mercury (planet), wiktionary:Mercury, remove this link' );
		expect( element.querySelectorAll( 'a.popup_change_title_link' ) ).toHaveLength( 4 );
	} );

	test( 'only leaves out files, categories and special pages, not articles with similar titles', () => {
		const wikitext = '* [[Category theory]]\n* [[Imagery]]\n[[File:Example.png|thumb]]\n[[Image:Example.png]]\n[[Category:Example]]\n[[:Category:Example]]\n[[Special:Search]]';
		const links = popups.listLinks( wikitext, new popups.Title( 'Example' ), 'Example' );
		expect( links.map( getText ) ).toEqual( [ 'Category theory', 'Imagery', 'wiktionary:Example', 'remove this link' ] );
	} );

	test( 'leaves out files and categories that use the namespace names of other wikis', () => {
		const originalIds = mw.config.get( 'wgNamespaceIds' );
		// MediaWiki uses underscores instead of spaces here.
		// eslint-disable-next-line camelcase
		mw.config.set( 'wgNamespaceIds', { ...originalIds, datei: 6, thể_loại: 14 } );
		const wikitext = '* [[Example (film)]]\n[[Datei:Example.png]]\n[[Thể loại:Example]]';
		const links = popups.listLinks( wikitext, new popups.Title( 'Example' ), 'Example' );
		mw.config.set( 'wgNamespaceIds', originalIds );
		expect( links.map( getText ) ).toEqual( [ 'Example (film)', 'wiktionary:Example', 'remove this link' ] );
	} );

	test( 'creates a link that replaces the link to the disambiguation page', () => {
		const link = popups.retargetDab( 'Mercury (planet)', 'Mercury', 'Mercury', 'Example' );
		const url = new URL( link.href );
		expect( url.searchParams.get( 'title' ) ).toBe( 'Example' );
		const commands = popups.parseCmd( url.searchParams.get( 'autoedit' ) );
		expect( popups.execCmds( '[[Mercury]] and [[mercury|it]]', commands ) ).toBe( '[[Mercury (planet)|Mercury]] and [[Mercury (planet)|it]]' );
	} );

	test.each( [
		'x~;s~.+~Replaced~;s~y',
		'a\\~b',
		'Cost $1 and $& (dollars)'
	] )( 'puts the link target %j into the page as it is', ( target ) => {
		const link = popups.retargetDab( target, 'Mercury', 'Mercury', 'Example' );
		const commands = popups.parseCmd( new URL( link.href ).searchParams.get( 'autoedit' ) );
		expect( commands ).toHaveLength( 3 );
		expect( popups.execCmds( 'Text [[Mercury]] and [[mercury|it]].', commands ) ).toBe( `Text [[${ target }|Mercury]] and [[${ target }|it]].` );
	} );

	test( 'handles disambiguation pages whose titles contain the separator', () => {
		const oldTarget = 'A~;s~.+~Replaced~;s~B';
		const link = popups.retargetDab( 'Target', oldTarget, oldTarget, 'Example' );
		const commands = popups.parseCmd( new URL( link.href ).searchParams.get( 'autoedit' ) );
		expect( commands ).toHaveLength( 3 );
		expect( popups.execCmds( `Text [[${ oldTarget }]].`, commands ) ).toBe( `Text [[Target|${ oldTarget }]].` );
	} );

	test( 'creates a link that removes red links', () => {
		const link = popups.removeRedlinkLink( new popups.Title( 'Missing page' ) );
		const commands = popups.parseCmd( new URL( link.href ).searchParams.get( 'autoedit' ) );
		expect( popups.execCmds( '[[Missing page]], [[missing page|label]], [[Other]]', commands ) ).toBe( 'Missing page, label, [[Other]]' );
	} );
} );
