'use strict';

const { createEditForm, loadPopups } = require( '../helper.js' );

describe( 'selpop.js', () => {
	let popups, pg, form;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	beforeEach( () => {
		jest.useFakeTimers();
		pg.current.article = null;
		form = createEditForm( 'Before [[Foo bar|label]] after' );
	} );

	afterEach( () => {
		form.remove();
		delete document.editform;
		jest.useRealTimers();
	} );

	test( 'gets the text that is selected in the edit box', () => {
		form.wpTextbox1.setSelectionRange( 0, 6 );
		expect( popups.getEditboxSelection() ).toBe( 'Before' );
	} );

	test( 'opens a popup for a selected link', () => {
		form.wpTextbox1.setSelectionRange( 7, 24 );
		popups.doSelectionPopup();
		expect( pg.current.article.toString() ).toBe( 'Foo bar' );
	} );

	test( 'does nothing if the selection does not contain a link', () => {
		form.wpTextbox1.setSelectionRange( 0, 6 );
		popups.doSelectionPopup();
		expect( pg.current.article ).toBeNull();
	} );

	test( 'checks the popup modifier on the mouseup event', () => {
		pg.option.popupModifier = 'shift';
		form.wpTextbox1.setSelectionRange( 7, 24 );
		try {
			popups.doSelectionPopup( { shiftKey: false } );
			expect( pg.current.article ).toBeNull();
			popups.doSelectionPopup( { shiftKey: true } );
			expect( pg.current.article.toString() ).toBe( 'Foo bar' );
		} finally {
			pg.option.popupModifier = false;
		}
	} );

	test( 'can show a preview of the selection above the edit box', () => {
		pg.option.popupOnEditSelection = 'boxpreview';
		form.wpTextbox1.setSelectionRange( 7, 24 );
		popups.doSelectionPopup();
		const preview = document.getElementById( 'selectionPreview' );
		expect( preview.nextElementSibling ).toBe( form.wpTextbox1 );
		expect( preview.querySelector( 'a' ).textContent ).toBe( 'label' );
	} );
} );
