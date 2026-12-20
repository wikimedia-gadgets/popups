'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'htmloutput.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	test( 'flatten() flattens nested arrays', () => {
		expect( popups.flatten( [ 'a', [ 'b', [ 'c' ] ], 'd' ] ) ).toEqual( [ 'a', 'b', 'c', 'd' ] );
	} );

	test( 'fillEmptySpans() shows an error if the popup structure does not exist', () => {
		const element = parseHTML( '<div id="popupError12"></div>' );
		document.body.appendChild( element );
		const originalStructure = popups.getValueOf( 'popupStructure' );
		popups.pg.option.popupStructure = 'missing';
		popups.fillEmptySpans( { navpopup: { idNumber: 12, parentAnchor: parseHTML( '<a href="/wiki/Foo">Foo</a>' ) } } );
		popups.pg.option.popupStructure = originalStructure;
		element.remove();
		expect( element.textContent ).toBe( 'Unknown structure (this should never happen): missing' );
	} );

	test( 'makeEmptySpans() nests elements like the layout is nested', () => {
		const element = parseHTML( '<div>' + popups.makeEmptySpans( [ 'popupRedir', [ 'popupWarnRedir' ], 'popupSecondPreview' ], { idNumber: 7 } ) + '</div>' );
		expect( element.firstElementChild.id ).toBe( 'popupRedir7' );
		expect( element.firstElementChild.firstElementChild.id ).toBe( 'popupWarnRedir7' );
		expect( element.lastElementChild.id ).toBe( 'popupSecondPreview7' );
		expect( element.lastElementChild.className ).toBe( 'popupPreview' );
	} );

	test( 'setPopupHTML() replaces or adds to the content of an element', () => {
		const element = parseHTML( '<div id="popupPreview8">old</div>' );
		document.body.appendChild( element );
		const onSuccess = jest.fn();
		expect( popups.setPopupHTML( '<b>new</b>', 'popupPreview', 8, onSuccess ) ).toBe( true );
		expect( element.innerHTML ).toBe( '<b>new</b>' );
		expect( onSuccess ).toHaveBeenCalledTimes( 1 );
		popups.setPopupHTML( document.createElement( 'hr' ), 'popupPreview', 8, null, true );
		expect( element.innerHTML ).toBe( '<b>new</b><hr>' );
	} );

	test( 'setPopupHTML() keeps trying until the element exists', () => {
		jest.useFakeTimers();
		expect( popups.setPopupHTML( 'text', 'popupPreview', 9 ) ).toBeNull();
		const element = parseHTML( '<div id="popupPreview9"></div>' );
		document.body.appendChild( element );
		jest.advanceTimersByTime( 600 );
		expect( element.innerHTML ).toBe( 'text' );
		jest.useRealTimers();
	} );
} );
