'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );
const fs = require( 'fs' );
const path = require( 'path' );

/**
 * Finds the string literals that are the first argument of popupString() and tprintf() in src/.
 *
 * @return {string[]}
 */
function getStringKeysInSource() {
	const srcDir = path.join( __dirname, '../../src' );
	const callPattern = /\b(?:popupString|tprintf)\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*[,)]/g;
	const keys = new Set();
	for ( const file of fs.readdirSync( srcDir, { recursive: true } ) ) {
		if ( !file.endsWith( '.js' ) ) {
			continue;
		}
		// The file names only come from the src/ directory listing.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		const code = fs.readFileSync( path.join( srcDir, file ), 'utf8' );
		for ( const match of code.matchAll( callPattern ) ) {
			keys.add( ( match[ 1 ] ?? match[ 2 ] ).replace( /\\(.)/g, ( escape, char ) => ( char === 'n' ? '\n' : char ) ) );
		}
	}
	return [ ...keys ];
}

describe( 'strings.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	afterEach( () => {
		delete window.popupStrings;
	} );

	test( 'popupString() returns the English text, or the key if there is none', () => {
		expect( popups.popupString( 'spacebar' ) ).toBe( 'space' );
		expect( popups.popupString( 'not a real key' ) ).toBe( 'not a real key' );
	} );

	test( 'popupString() prefers translations from window.popupStrings', () => {
		window.popupStrings = { spacebar: 'Leertaste' };
		expect( popups.popupString( 'spacebar' ) ).toBe( 'Leertaste' );
		expect( popups.popupString( 'bytes' ) ).toBe( 'bytes' );
	} );

	test( 'tprintf() fills in placeholders', () => {
		expect( popups.tprintf( 'googleSearchHint', [ 'Example' ] ) ).toBe( 'Google for Example' );
		expect( popups.tprintf( 'googleSearchHint', 'Example' ) ).toBe( 'Google for Example' );
	} );

	// Other wikis load this gadget from enwiki and set window.popupStrings to their translations.
	describe( 'window.popupStrings', () => {
		test( 'every key that src/ passes to popupString() or tprintf() has English text', () => {
			// Without English text the key itself shows, and translators can't find the string.
			const keysInSource = getStringKeysInSource();
			expect( keysInSource.length ).toBeGreaterThan( 100 );
			const missingKeys = keysInSource.filter( ( key ) => !( key in popups.pg.string ) );
			expect( missingKeys ).toEqual( [] );
		} );

		test.each( [ 'BLOCKED', 'RANGEBLOCKED', 'Has blocks', 'Has rangeblocks' ] )( 'block status %j has English text', ( key ) => {
			// The user info preview builds these keys, so the test above can't find them.
			expect( key in popups.pg.string ).toBe( true );
		} );

		test( 'uses the English text for strings with a missing or empty translation', () => {
			window.popupStrings = { 'talk page': 'Diskussion', history: '' };
			expect( popups.popupString( 'talk page' ) ).toBe( 'Diskussion' );
			expect( popups.popupString( 'history' ) ).toBe( 'history' );
			expect( popups.popupString( 'spacebar' ) ).toBe( 'space' );
			window.popupStrings = null;
			expect( popups.popupString( 'talk page' ) ).toBe( 'talk page' );
		} );

		test( 'translations can change the order of placeholders', () => {
			window.popupStrings = { 'revision %s of %s': '$2, Version $1' };
			expect( popups.tprintf( 'revision %s of %s', [ '123', 'Foo' ] ) ).toBe( 'Foo, Version 123' );
		} );

		test( 'translates the links, tooltips and menu titles in a popup', () => {
			window.popupStrings = { actions: 'Aktionen', 'talk page': 'Diskussion', editHint: 'Inhalt von %s bearbeiten' };
			const x = { article: new popups.Title( 'Foo' ), params: {}, navpop: { idNumber: 1 } };
			const links = parseHTML( '<div>' + popups.pg.structures.shortmenus.popupTopLinks( x ) + '</div>' );
			expect( links.querySelector( '.popup_drop > a' ).textContent ).toBe( 'Aktionen' );
			expect( links.querySelector( '.popup_talk a' ).textContent ).toBe( 'Diskussion' );
			expect( links.querySelector( '.popup_edit a' ).title ).toBe( 'Inhalt von Foo bearbeiten' );
			// Not translated
			expect( links.querySelector( '.popup_history a' ).textContent ).toBe( 'history' );
		} );

		test( 'translates the default edit summaries if it is set before the gadget loads', async () => {
			window.popupStrings = { defaultpopupFixDabsSummary: 'Link von [[%s]] auf [[%s]] geändert' };
			const translatedPopups = await loadPopups();
			expect( translatedPopups.getValueOf( 'popupFixDabsSummary' ) ).toBe( 'Link von [[%s]] auf [[%s]] geändert' );
			delete window.popupStrings;
			popups = await loadPopups();
			expect( popups.getValueOf( 'popupFixDabsSummary' ) ).toBe( popups.pg.string.defaultpopupFixDabsSummary );
		} );
	} );
} );
