'use strict';

const fs = require( 'fs' );
const path = require( 'path' );
const { Mwn } = require( 'mwn' );
const { main } = require( '../../scripts/deploy.js' );

jest.mock( 'mwn', () => ( { Mwn: { init: jest.fn() } } ) );

describe( 'deploy.js', () => {
	const credentials = path.resolve( __dirname, '../../scripts/credentials.json' );
	const site = 'https://test.wikipedia.org/w/api.php';
	const save = jest.fn();
	let readFile;

	beforeEach( () => {
		jest.replaceProperty( process, 'env', { ...process.env, API_URL: '', ACCESS_TOKEN: '', MW_USERNAME: '', MW_PASSWORD: '' } );
		jest.spyOn( console, 'log' ).mockImplementation( () => {} );
		readFile = jest.spyOn( fs.promises, 'readFile' ).mockResolvedValue(
			JSON.stringify( { site, username: 'Example@Popups', password: 'bot password' } )
		);
		Mwn.init.mockReset().mockResolvedValue( { save } );
		save.mockReset().mockResolvedValue( { result: 'Success', nochange: true } );
	} );

	test( 'uses a local BotPassword and saves existing pages in order', async () => {
		await main( [] );
		expect( readFile ).toHaveBeenCalledWith( credentials, 'utf8' );
		expect( Mwn.init ).toHaveBeenCalledWith( expect.objectContaining( {
			apiUrl: site, username: 'Example@Popups', password: 'bot password', defaultParams: { assert: 'user' }
		} ) );
		expect( save.mock.calls.map( ( call ) => call[ 0 ] ) ).toEqual( [
			'MediaWiki:Gadget-navpop.css', 'MediaWiki:Gadget-popups.js'
		] );
		for ( const [ , text, summary, options ] of save.mock.calls ) {
			expect( text.length ).toBeGreaterThan( 0 );
			expect( summary ).toContain( 'Deploying from GitHub:' );
			expect( options.nocreate ).toBe( true );
		}
	} );

	test( 'uses a BotPassword from the environment instead of the file', async () => {
		process.env.API_URL = 'http://localhost:4000/api.php';
		process.env.MW_USERNAME = 'Local@Popups';
		process.env.MW_PASSWORD = 'local password';
		await main( [] );
		expect( readFile ).not.toHaveBeenCalled();
		expect( Mwn.init ).toHaveBeenCalledWith( expect.objectContaining( {
			apiUrl: process.env.API_URL, username: 'Local@Popups', password: 'local password'
		} ) );
	} );

	test( 'Toolforge credentials take precedence over a BotPassword and the file', async () => {
		process.env.API_URL = 'https://en.wikipedia.org/w/api.php';
		process.env.ACCESS_TOKEN = 'token';
		process.env.MW_USERNAME = 'Local@Popups';
		process.env.MW_PASSWORD = 'local password';
		await main( [] );
		expect( readFile ).not.toHaveBeenCalled();
		expect( Mwn.init ).toHaveBeenCalledWith( expect.objectContaining( {
			apiUrl: process.env.API_URL, OAuth2AccessToken: 'token', username: undefined, password: undefined
		} ) );
	} );

	test.each( [
		{ API_URL: site },
		{ API_URL: site, MW_USERNAME: 'Local@Popups' },
		{ API_URL: site, MW_PASSWORD: 'local password' },
		{ MW_USERNAME: 'Local@Popups', MW_PASSWORD: 'local password' }
	] )( 'does not fill gaps in environment credentials from the file (%#)', async ( env ) => {
		Object.assign( process.env, env );
		await expect( main( [] ) ).rejects.toThrow( 'API_URL' );
		expect( readFile ).not.toHaveBeenCalled();
		expect( Mwn.init ).not.toHaveBeenCalled();
	} );

	test( 'a dry run works offline without credentials', async () => {
		readFile.mockRejectedValue( Object.assign( new Error(), { code: 'ENOENT' } ) );
		await main( [ '--dry-run' ] );
		expect( readFile ).not.toHaveBeenCalled();
		await expect( main( [] ) ).rejects.toThrow( 'credentials.json' );
		expect( Mwn.init ).not.toHaveBeenCalled();
	} );

	test( 'stops if the wiki rejects the stylesheet', async () => {
		save.mockResolvedValueOnce( { result: 'Failure' } );
		await expect( main( [] ) ).rejects.toThrow( 'Could not save MediaWiki:Gadget-navpop.css' );
		expect( save ).toHaveBeenCalledTimes( 1 );
	} );
} );
