'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'domdrag.js', () => {
	const mouse = ( clientX, clientY ) => ( { clientX, clientY, layerX: 0, layerY: 0 } );
	let Drag, element, drag;

	beforeAll( async () => {
		( { Drag } = await loadPopups() );
	} );

	// Drag.start() cancels the mousedown event.
	const mouseDown = ( clientX, clientY, shiftKey = false ) => ( {
		...mouse( clientX, clientY ),
		shiftKey,
		preventDefault: jest.fn()
	} );

	beforeEach( () => {
		element = document.createElement( 'div' );
		element.style.left = '10px';
		element.style.top = '20px';
		drag = new Drag();
		drag.init( element );
	} );

	test( 'moves the element along with the mouse', () => {
		element.onmousedown( mouseDown( 100, 100 ) );
		document.onmousemove( mouse( 105, 130 ) );
		document.onmousemove( mouse( 107, 131 ) );
		expect( element.style.left ).toBe( '17px' );
		expect( element.style.top ).toBe( '51px' );
	} );

	test( 'does not start dragging if the start condition is not met', () => {
		drag.startCondition = () => false;
		element.onmousedown( mouseDown( 100, 100 ) );
		expect( element.dragging ).toBe( false );
	} );

	test( 'passes the final position to the end hook', () => {
		drag.endHook = jest.fn();
		element.onmousedown( mouseDown( 100, 100 ) );
		document.onmousemove( mouse( 90, 110 ) );
		document.onmouseup( mouse( 90, 110 ) );
		expect( drag.endHook ).toHaveBeenCalledWith( 0, 30 );
		expect( element.dragging ).toBe( false );
		expect( document.onmouseup ).toBeNull();
	} );

	test( 'stops the browser from selecting text, but only when the drag starts', () => {
		drag.startCondition = ( e ) => e.shiftKey;
		const withoutShift = mouseDown( 100, 100 );
		element.onmousedown( withoutShift );
		expect( withoutShift.preventDefault ).not.toHaveBeenCalled();
		const withShift = mouseDown( 100, 100, true );
		element.onmousedown( withShift );
		expect( withShift.preventDefault ).toHaveBeenCalled();
	} );
} );
