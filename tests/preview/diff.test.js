'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'diff.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	test( 'diffString() marks the words that were added and removed', () => {
		expect( popups.diffString( 'one two three', 'one 2 three' ) ).toBe( "one <del class='popupDiff'>two</del><ins class='popupDiff'>2</ins> three" );
		expect( popups.diffString( 'same text', 'same text' ) ).toBe( 'same text' );
	} );

	test( 'diffString() escapes HTML', () => {
		expect( popups.diffString( 'a <b>', 'a <b> & c' ) ).toBe( "a &lt;b&gt;<ins class='popupDiff'> &amp; c</ins>" );
	} );

	test( 'diff() pairs up the lines that are in both versions', () => {
		const { oldRows, newRows } = popups.diff( [ 'a', 'b', 'c' ], [ 'a', 'x', 'c' ] );
		expect( oldRows ).toEqual( [ { text: 'a', row: 0, paired: true }, 'b', { text: 'c', row: 2, paired: true } ] );
		expect( newRows ).toEqual( [ { text: 'a', row: 0, paired: true }, 'x', { text: 'c', row: 2, paired: true } ] );
	} );

	test.each( [ 'constructor', 'isPrototypeOf', 'toString', '__proto__' ] )( 'diffString() treats %s like any other word', ( word ) => {
		expect( popups.diffString( word + ' old', word + ' new' ) ).toBe( word + " <del class='popupDiff'>old</del><ins class='popupDiff'>new</ins>" );
		expect( popups.diffString( 'x', word ) ).toBe( "<del class='popupDiff'>x</del><ins class='popupDiff'>" + word + '</ins>' );
	} );

	test( 'shortenDiffString() only keeps the text near changes', () => {
		const text = 'a'.repeat( 50 ) + '<ins>new</ins>' + 'b'.repeat( 50 ) + '<del>old</del>' + 'c'.repeat( 50 );
		expect( popups.shortenDiffString( text, 3 ) ).toEqual( [ 'aaa<ins>new</ins>bbb', 'bbb<del>old</del>ccc' ] );
	} );
} );
