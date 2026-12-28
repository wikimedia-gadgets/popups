'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'shortcutkeys.js', () => {
	const html = '<a href="#" title="Edit this page">edit</a>';
	let popups, pg;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	test( 'adds the shortcut to the link and its tooltip if shortcuts are turned on', () => {
		pg.option.popupShortcutKeys = false;
		expect( popups.addPopupShortcut( html, 'e' ) ).toBe( html );
		pg.option.popupShortcutKeys = true;
		const link = parseHTML( popups.addPopupShortcut( html, 'e' ) );
		expect( link.getAttribute( 'popupkey' ) ).toBe( 'e' );
		expect( link.title ).toBe( 'Edit this page [e]' );
	} );

	test( 'adds the shortcut to the right element if the tooltip contains < and >', () => {
		pg.option.popupShortcutKeys = true;
		const tooltip = 'a><img src=x onerror=alert(1)>';
		const linkHTML = popups.generalLink( { url: '/wiki/Example', title: tooltip, text: 'Example' } );
		const element = parseHTML( '<div>' + popups.addPopupShortcut( linkHTML, ' ' ) + '</div>' );
		expect( element.querySelector( 'img' ) ).toBeNull();
		expect( element.children ).toHaveLength( 1 );
		const link = element.firstElementChild;
		expect( link.getAttribute( 'popupkey' ) ).toBe( ' ' );
		expect( link.title ).toBe( tooltip + ' [' + popups.popupString( 'spacebar' ) + ']' );
		expect( link.textContent ).toBe( 'Example' );
	} );

	test( 'focuses the next link that has the pressed key as its shortcut', () => {
		const mainDiv = parseHTML( '<div><a href="#" popupkey="e">1</a><a href="#" popupkey="h">2</a><a href="#" popupkey="h">3</a></div>' );
		document.body.appendChild( mainDiv );
		pg.current.link = { navpopup: { mainDiv } };
		const event = { keyCode: 'h'.charCodeAt( 0 ), preventDefault: jest.fn() };
		expect( popups.popupHandleKeypress( event ) ).toBe( false );
		expect( document.activeElement.textContent ).toBe( '2' );
		expect( event.preventDefault ).toHaveBeenCalled();
		popups.popupHandleKeypress( event );
		expect( document.activeElement.textContent ).toBe( '3' );
		expect( popups.popupHandleKeypress( { keyCode: 'x'.charCodeAt( 0 ) } ) ).toBe( true );
	} );

	test( "puts back the page's own key handler afterwards", () => {
		const original = () => {};
		document.onkeypress = original;
		popups.addPopupShortcuts();
		expect( document.onkeypress ).toBe( popups.popupHandleKeypress );
		popups.rmPopupShortcuts();
		expect( document.onkeypress ).toBe( original );
	} );

	test( 'removes its key handler if it had saved itself as the page handler', () => {
		document.oldPopupOnkeypress = popups.popupHandleKeypress;
		document.onkeypress = popups.popupHandleKeypress;
		popups.rmPopupShortcuts();
		expect( document.onkeypress ).toBeNull();
		delete document.oldPopupOnkeypress;
	} );

	test( 'closes the popup when the Escape key is pressed', () => {
		const navpopup = new popups.Navpopup();
		popups.registerHooks( navpopup );
		pg.current.link = { navpopup };
		navpopup.unhide();
		document.dispatchEvent( new window.KeyboardEvent( 'keydown', { key: 'a' } ) );
		expect( navpopup.isVisible() ).toBe( true );
		document.dispatchEvent( new window.KeyboardEvent( 'keydown', { key: 'Escape' } ) );
		expect( navpopup.isVisible() ).toBe( false );
		expect( pg.current.link ).toBeNull();
	} );
} );
