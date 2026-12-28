'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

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

	test( 'shortenDiffString() only keeps the text near changes', () => {
		const text = 'a'.repeat( 50 ) + '<ins>new</ins>' + 'b'.repeat( 50 ) + '<del>old</del>' + 'c'.repeat( 50 );
		expect( popups.shortenDiffString( text, 3 ) ).toEqual( [ 'aaa<ins>new</ins>bbb', 'bbb<del>old</del>ccc' ] );
	} );

	test.each( [
		[ 'a "x" <img src=x onerror=alert(1)> b', "a 'x' &amp; &lt;b&gt; b" ],
		[ '[[Foo|<b>]] {{x}}', '[[Foo|"><i>]] {{x|&#39;}}' ],
		[ 'Café 日本 &', 'Café 日本 &&amp;' ],
		[ '', '<b>' ]
	] )( 'diffString() shows HTML and entities in %s as text', ( o, n ) => {
		const element = parseHTML( '<div>' + popups.diffString( o, n ) + '</div>' );
		expect( [ ...element.querySelectorAll( '*' ) ].every( ( e ) => [ 'DEL', 'INS' ].includes( e.tagName ) ) ).toBe( true );
		const without = ( tag ) => {
			const copy = element.cloneNode( true );
			copy.querySelectorAll( tag ).forEach( ( e ) => e.remove() );
			return copy.textContent;
		};
		expect( without( 'ins' ) ).toBe( o );
		expect( without( 'del' ) ).toBe( n );
	} );
} );
