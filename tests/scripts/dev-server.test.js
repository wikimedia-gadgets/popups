'use strict';

const { EventEmitter, once } = require( 'node:events' );
const { disableGadget } = require( '../../scripts/dev-server.js' );
const { login, readCredentials } = require( '../../scripts/wiki.js' );

jest.mock( '../../scripts/wiki.js', () => ( {
	...jest.requireActual( '../../scripts/wiki.js' ),
	login: jest.fn(),
	readCredentials: jest.fn()
} ) );

describe( 'dev-server.js', () => {
	const site = 'https://test.wikipedia.org/w/api.php';
	const key = 'gadget-' + ( process.env.GADGET_NAME || 'Navigation_popups' );
	let server;
	const wiki = { saveOption: jest.fn() };

	beforeEach( () => {
		server = new EventEmitter();
		server.listening = true;
		jest.spyOn( console, 'log' ).mockImplementation( () => {} );
		readCredentials.mockReset().mockResolvedValue( { site, accessToken: 'token' } );
		login.mockReset().mockResolvedValue( wiki );
		wiki.saveOption.mockReset().mockResolvedValue( { options: 'success' } );
	} );

	test( 'leaves preferences alone without credentials', async () => {
		readCredentials.mockResolvedValue( null );
		expect( await disableGadget( server ) ).toBeUndefined();
		expect( login ).not.toHaveBeenCalled();
	} );

	test( 'disables the gadget on startup and enables it on shutdown', async () => {
		await disableGadget( server );
		expect( login ).toHaveBeenCalledWith( { site, accessToken: 'token' } );
		expect( wiki.saveOption.mock.calls ).toEqual( [ [ key, '0' ] ] );
		server.emit( 'close' );
		expect( wiki.saveOption.mock.calls ).toEqual( [ [ key, '0' ], [ key, '1' ] ] );
	} );

	test( 'starts enabling on shutdown even if disabling is still in flight', async () => {
		const started = once( server, 'disabling' );
		wiki.saveOption.mockImplementationOnce( () => new Promise( ( resolve ) => {
			server.emit( 'disabling', resolve );
		} ) );
		const disabling = disableGadget( server );
		const [ finish ] = await started;
		server.listening = false;
		server.emit( 'close' );
		expect( wiki.saveOption.mock.calls ).toEqual( [ [ key, '0' ], [ key, '1' ] ] );
		finish( { options: 'success' } );
		await disabling;
	} );

	test( 'does not disable the gadget if the server stopped during login', async () => {
		server.listening = false;
		await disableGadget( server );
		expect( wiki.saveOption ).not.toHaveBeenCalled();
	} );

	test( 'does not schedule a restore if disabling failed', async () => {
		wiki.saveOption.mockRejectedValueOnce( new Error( 'Permission denied' ) );
		await expect( disableGadget( server ) ).rejects.toThrow( 'Permission denied' );
		server.emit( 'close' );
		expect( wiki.saveOption.mock.calls ).toEqual( [ [ key, '0' ] ] );
	} );

	test( 'recognizes an ignored global preference even if the API reports success', async () => {
		wiki.saveOption.mockResolvedValueOnce( { options: 'success', warnings: { options: { warnings: 'Ignored' } } } );
		await expect( disableGadget( server ) ).rejects.toThrow( 'did not accept' );
	} );
} );
