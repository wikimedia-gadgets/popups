'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'namespaces.js', () => {
	let popups, pg;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	test( 'recognizes redirects and their targets', () => {
		expect( pg.re.redirect.exec( '#REDIRECT [[Foo bar]]' )[ 2 ] ).toBe( 'Foo bar' );
		expect( pg.re.redirect.exec( '#redirect: [[Foo#Section|label]] {{R to section}}' )[ 2 ] ).toBe( 'Foo#Section' );
		expect( pg.re.redirect.test( 'See [[Foo bar]]' ) ).toBe( false );
	} );

	test( "recognizes redirects in the wiki's language", () => {
		expect( pg.re.redirect.test( '#WEITERLEITUNG [[Foo]]' ) ).toBe( false );
		pg.wiki.lang = 'de';
		popups.setRedirs();
		expect( pg.re.redirect.exec( '#WEITERLEITUNG [[Foo]]' )[ 2 ] ).toBe( 'Foo' );
		expect( pg.re.redirect.exec( '#REDIRECT [[Foo]]' )[ 2 ] ).toBe( 'Foo' );
	} );

	test( 'matches every name of the file namespace', () => {
		// imageNamespaceRegex() returns part of a regular expression, so put it into a full one.
		// eslint-disable-next-line security/detect-non-literal-regexp
		const regex = new RegExp( `^${ popups.imageNamespaceRegex() }:` );
		expect( regex.test( 'File:Example.png' ) ).toBe( true );
		expect( regex.test( 'Image:Example.png' ) ).toBe( true );
		expect( regex.test( 'Category:Example' ) ).toBe( false );
	} );

	test( 'matches namespace names that contain a space', () => {
		const namespaceIds = mw.config.get( 'wgNamespaceIds' );
		// Vietnamese
		namespaceIds[ 'tập_tin' ] = 6;
		// eslint-disable-next-line security/detect-non-literal-regexp
		const regex = new RegExp( `^${ popups.imageNamespaceRegex() }:` );
		const previewmaker = new popups.Previewmaker( '[[Tập tin:Example.png|nhỏ|Caption]] Text', '', {} );
		previewmaker.killImages();
		delete namespaceIds[ 'tập_tin' ];
		expect( regex.test( 'Tập tin:Example.png' ) ).toBe( true );
		expect( regex.test( 'Tập_tin:Example.png' ) ).toBe( true );
		expect( previewmaker.data ).toBe( 'Text' );
	} );

	test( 'only recognizes interwiki links on Wikimedia wikis', () => {
		expect( pg.re.interwiki.test( 'fr:Exemple' ) ).toBe( true );
		pg.wiki.wikimedia = false;
		popups.setInterwiki();
		expect( pg.re.interwiki.test( 'fr:Exemple' ) ).toBe( false );
	} );
} );
