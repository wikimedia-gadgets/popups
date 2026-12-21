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

	test( 'setPopupHTML() keeps trying until the element exists', () => {
		jest.useFakeTimers();
		expect( popups.setPopupHTML( 'text', 'popupPreview', 9 ) ).toBeNull();
		const element = parseHTML( '<div id="popupPreview9"></div>' );
		document.body.appendChild( element );
		jest.advanceTimersByTime( 600 );
		expect( element.innerHTML ).toBe( 'text' );
		jest.useRealTimers();
	} );

	test( 'setPopupHTML() still adds to the content if the element did not exist at first', () => {
		jest.useFakeTimers();
		popups.setPopupHTML( 'new', 'popupPreview', 11, null, true );
		const element = parseHTML( '<div id="popupPreview11">old </div>' );
		document.body.appendChild( element );
		jest.advanceTimersByTime( 600 );
		jest.useRealTimers();
		element.remove();
		expect( element.innerHTML ).toBe( 'old new' );
	} );

	test( 'emptySpanHTML() makes an empty element with the id and class', () => {
		const span = parseHTML( popups.emptySpanHTML( 'popupTitle', 3 ) );
		expect( span.outerHTML ).toBe( '<span id="popupTitle3" class="popupTitle"></span>' );
		expect( parseHTML( popups.emptySpanHTML( 'popupSecondPreview', 3, 'div' ) ).outerHTML ).toBe( '<div id="popupSecondPreview3" class="popupPreview"></div>' );
	} );

	test( 'imageHTML() makes a link and an image with the popup number', () => {
		const link = parseHTML( popups.imageHTML( null, 5 ) );
		expect( link.id ).toBe( 'popupImageLink5' );
		expect( link.firstElementChild.id ).toBe( 'popupImg5' );
	} );
} );
