'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'navpopup.js', () => {
	let Navpopup, Mousetracker;

	beforeAll( async () => {
		( { Navpopup, Mousetracker } = await loadPopups() );
	} );

	test( 'shows and hides the popup, and runs hooks', () => {
		const navpopup = new Navpopup();
		const calls = [];
		navpopup.addHook( () => {
			calls.push( 'before unhide' );
		}, 'unhide', 'before' );
		navpopup.addHook( () => {
			calls.push( 'after hide' );
		}, 'hide', 'after' );

		navpopup.show();
		expect( navpopup.isVisible() ).toBe( true );
		expect( navpopup.mainDiv.style.display ).toBe( 'inline' );
		navpopup.banish();
		expect( navpopup.isVisible() ).toBe( false );
		expect( navpopup.mainDiv.style.display ).toBe( 'none' );
		expect( calls ).toEqual( [ 'before unhide', 'after hide' ] );
	} );

	test( 'only adds a hook with the same ID once, and removes hooks that return true', () => {
		const navpopup = new Navpopup();
		const hook = jest.fn( () => true );
		navpopup.addHook( hook, 'unhide', 'after', 'EXAMPLE' );
		navpopup.addHook( hook, 'unhide', 'after', 'EXAMPLE' );
		navpopup.unhide();
		navpopup.unhide();
		expect( hook ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'isWithin() allows for some inaccuracy', () => {
		// jsdom doesn't do layout, so the popup is a single point at (100, 100).
		const navpopup = new Navpopup();
		navpopup.reposition( 100, 100, true );
		expect( navpopup.isWithin( 100, 100 ) ).toBe( false ); // not visible
		navpopup.unhide();
		expect( navpopup.isWithin( 95, 105 ) ).toBe( true );
		expect( navpopup.isWithin( 94, 100 ) ).toBe( false );
	} );

	test( 'Mousetracker removes its event handler when it is disabled', () => {
		const originalHandler = document.onmousemove;
		document.onmousemove = null;
		const tracker = new Mousetracker();
		tracker.enable();
		expect( document.onmousemove ).not.toBeNull();
		tracker.disable();
		const handler = document.onmousemove;
		document.onmousemove = originalHandler;
		expect( handler ).toBeNull();
	} );

	test( 'aborts its downloads when it is hidden', () => {
		const navpopup = new Navpopup();
		const download = { abort: jest.fn() };
		navpopup.addDownload( download );
		navpopup.banish();
		expect( download.abort ).toHaveBeenCalledTimes( 1 );
		expect( navpopup.downloads ).toEqual( [] );
	} );

	test( 'Mousetracker passes the mouse position to hooks until they return true', () => {
		const tracker = new Mousetracker();
		const hook = jest.fn().mockReturnValueOnce( false ).mockReturnValueOnce( true );
		tracker.setPosition( 0, 0 );
		tracker.addHook( hook );
		tracker.track( { pageX: 10, pageY: 20 } );
		tracker.track( { pageX: 30, pageY: 40 } );
		tracker.track( { pageX: 50, pageY: 60 } );
		expect( hook.mock.calls ).toEqual( [ [ 10, 20 ], [ 30, 40 ] ] );
	} );

	test( 'Mousetracker runs hooks if the mouse moves horizontally or vertically', () => {
		const tracker = new Mousetracker();
		const hook = jest.fn();
		tracker.setPosition( 0, 0 );
		tracker.addHook( hook );
		tracker.setPosition( 10, 10 );
		tracker.setPosition( 10, 30 );
		tracker.setPosition( 30, 30 );
		// Too small
		tracker.setPosition( 31, 31 );
		expect( hook.mock.calls ).toEqual( [ [ 10, 10 ], [ 10, 30 ], [ 30, 30 ] ] );
	} );
} );
