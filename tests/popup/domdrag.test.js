'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'domdrag.js', () => {
	const mouse = ( clientX, clientY ) => ( { clientX, clientY } );
	let Drag, element, drag;

	beforeAll( async () => {
		( { Drag } = await loadPopups() );
	} );

	beforeEach( () => {
		element = document.createElement( 'div' );
		element.style.left = '10px';
		element.style.top = '20px';
		drag = new Drag();
		drag.init( element );
	} );

	test( 'moves the element along with the mouse', () => {
		element.onmousedown( mouse( 100, 100 ) );
		document.onmousemove( mouse( 105, 130 ) );
		document.onmousemove( mouse( 107, 131 ) );
		expect( element.style.left ).toBe( '17px' );
		expect( element.style.top ).toBe( '51px' );
	} );

	test( 'does not start dragging if the start condition is not met', () => {
		drag.startCondition = () => false;
		element.onmousedown( mouse( 100, 100 ) );
		expect( element.dragging ).toBe( false );
	} );

	test( 'passes the final position to the end hook', () => {
		drag.endHook = jest.fn();
		element.onmousedown( mouse( 100, 100 ) );
		document.onmousemove( mouse( 90, 110 ) );
		document.onmouseup( mouse( 90, 110 ) );
		expect( drag.endHook ).toHaveBeenCalledWith( 0, 30 );
		expect( element.dragging ).toBe( false );
		expect( document.onmouseup ).toBeNull();
	} );
} );
