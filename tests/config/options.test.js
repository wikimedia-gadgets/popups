'use strict';

const { loadPopups } = require( '../helper.js' );

describe( 'options.js', () => {
	let popups, pg;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	beforeEach( () => {
		pg.option = {};
	} );

	afterEach( () => {
		delete window.popupMaxWidth;
	} );

	test( "uses the default if the user hasn't set an option", () => {
		expect( popups.getValueOf( 'popupMaxWidth' ) ).toBe( 350 );
	} );

	test( "uses the user's setting instead of the default", () => {
		window.popupMaxWidth = 500;
		expect( popups.getValueOf( 'popupMaxWidth' ) ).toBe( 500 );
	} );

	test( 'only shows admin links to admins by default', () => {
		mw.config.set( 'wgUserGroups', [ '*', 'user', 'sysop' ] );
		popups.setOptions();
		expect( pg.optionDefault.popupAdminLinks ).toBe( true );
		mw.config.set( 'wgUserGroups', [ '*', 'user' ] );
		popups.setOptions();
		expect( pg.optionDefault.popupAdminLinks ).toBe( false );
	} );
} );
