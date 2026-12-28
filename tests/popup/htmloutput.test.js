'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'htmloutput.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	test( 'setPopupHTML() appends HTML without replacing what is already there', () => {
		const element = parseHTML( '<div id="popupPreview41"><a>first</a></div>' );
		document.body.appendChild( element );
		const first = element.firstElementChild;
		first.onclick = jest.fn();
		popups.setPopupHTML( '<b>second</b>', 'popupPreview', 41, null, true );
		element.remove();
		expect( element.innerHTML ).toBe( '<a>first</a><b>second</b>' );
		expect( element.firstElementChild ).toBe( first );
		expect( first.onclick ).not.toBeNull();
	} );

	test( 'flatten() flattens nested arrays', () => {
		expect( popups.flatten( [ 'a', [ 'b', [ 'c' ] ], 'd' ] ) ).toEqual( [ 'a', 'b', 'c', 'd' ] );
	} );

	test( 'popupHTML() uses the default popup structure if the chosen one does not exist', () => {
		const originalStructure = popups.getValueOf( 'popupStructure' );
		popups.pg.option.popupStructure = 'missing';
		const element = parseHTML( '<div>' + popups.popupHTML( { navpopup: { idNumber: 12 } } ) + '</div>' );
		const structure = popups.pg.option.popupStructure;
		popups.pg.option.popupStructure = originalStructure;
		expect( structure ).toBe( popups.pg.optionDefault.popupStructure );
		expect( element.querySelector( '#popupTopLinks12' ) ).not.toBeNull();
	} );

	test( 'makeEmptySpans() nests elements like the layout is nested', () => {
		const element = parseHTML( '<div>' + popups.makeEmptySpans( [ 'popupRedir', [ 'popupWarnRedir' ], 'popupSecondPreview' ], { idNumber: 7 } ) + '</div>' );
		expect( element.firstElementChild.id ).toBe( 'popupRedir7' );
		expect( element.firstElementChild.firstElementChild.id ).toBe( 'popupWarnRedir7' );
		expect( element.lastElementChild.id ).toBe( 'popupSecondPreview7' );
		expect( element.lastElementChild.className ).toBe( 'popupPreview' );
	} );

	test.each( [ 'original', 'shortmenus' ] )( 'makeEmptySpans() creates each element of the %s layout once', ( structure ) => {
		const layout = popups.pg.structures[ structure ].popupLayout();
		const element = parseHTML( '<div>' + popups.makeEmptySpans( layout, { idNumber: 13 } ) + '</div>' );
		const ids = [ ...element.querySelectorAll( '[id]' ) ].map( ( child ) => child.id );
		expect( ids ).toEqual( popups.flatten( layout ).map( ( item ) => ( item.name || item ) + '13' ) );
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

	test.each( [
		[ 'shortmenus', 1 ],
		[ 'lite', 0 ]
	] )( 'setPopupHTML() only logs a missing element if it is part of the structure (%s)', ( structure, errorCount ) => {
		const originalStructure = popups.getValueOf( 'popupStructure' );
		const originalErrlog = window.errlog;
		popups.pg.option.popupStructure = structure;
		window.errlog = jest.fn();
		jest.useFakeTimers();
		const result = popups.setPopupHTML( 'text', 'popupData', 9 );
		const timerCount = jest.getTimerCount();
		const errors = window.errlog.mock.calls;
		jest.useRealTimers();
		window.errlog = originalErrlog;
		popups.pg.option.popupStructure = originalStructure;
		expect( result ).toBeNull();
		expect( timerCount ).toBe( 0 );
		expect( errors ).toHaveLength( errorCount );
	} );
} );
