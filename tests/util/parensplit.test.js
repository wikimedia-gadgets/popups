'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'parensplit.js', () => {
	let nonGlobalRegex, parenSplit;

	beforeAll( async () => {
		( { nonGlobalRegex, parenSplit } = await loadPopups() );
	} );

	test( 'includes the text matched by capturing groups', () => {
		expect( parenSplit( 'abcbd', /(b)/ ) ).toEqual( [ 'a', 'b', 'c', 'b', 'd' ] );
	} );

	test( 'leaves out the separators if there are no capturing groups', () => {
		expect( parenSplit( 'a, b, c', /, / ) ).toEqual( [ 'a', 'b', 'c' ] );
	} );

	test( 'gives the same result if the browser has a broken split()', () => {
		parenSplit.isNative = false;
		expect( parenSplit( 'abcbd', /(b)/ ) ).toEqual( [ 'a', 'b', 'c', 'b', 'd' ] );
		expect( parenSplit( 'a, b, c', /, /g ) ).toEqual( [ 'a', 'b', 'c' ] );
		parenSplit.isNative = true;
	} );

	test( 'can remove the global flag from a regular expression', () => {
		const regex = nonGlobalRegex( /a\/b/gi );
		expect( regex.source ).toBe( 'a\\/b' );
		expect( regex.flags ).toBe( 'i' );
	} );
} );
