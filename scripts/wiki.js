'use strict';

const fs = require( 'node:fs/promises' );
const path = require( 'node:path' );
const { Mwn } = require( 'mwn' );

const CREDENTIALS_FILE = path.join( __dirname, 'credentials.json' );

async function readCredentials() {
	// Never combine a wiki URL from one source with credentials from another.
	const { API_URL, ACCESS_TOKEN, MW_USERNAME, MW_PASSWORD } = process.env;
	if ( API_URL || ACCESS_TOKEN || MW_USERNAME || MW_PASSWORD ) {
		if ( API_URL && ACCESS_TOKEN ) {
			return { site: API_URL, accessToken: ACCESS_TOKEN };
		}
		if ( API_URL && MW_USERNAME && MW_PASSWORD ) {
			return { site: API_URL, username: MW_USERNAME, password: MW_PASSWORD };
		}
		throw new Error( 'Set API_URL and either ACCESS_TOKEN or both MW_USERNAME and MW_PASSWORD.' );
	}

	try {
		return JSON.parse( await fs.readFile( CREDENTIALS_FILE, 'utf8' ) );
	} catch ( err ) {
		if ( err.code === 'ENOENT' ) {
			return null;
		}
		if ( err instanceof SyntaxError ) {
			// JSON.parse errors can include part of the password, so don't log
			throw new Error( 'Invalid JSON in scripts/credentials.json.' );
		}
		throw err;
	}
}

function login( credentials ) {
	const { site, username, password, accessToken } = credentials;
	if ( !site || ( !accessToken && !( username && password ) ) ) {
		throw new Error( 'Provide a site and either username and password or an accessToken.' );
	}
	return Mwn.init( {
		apiUrl: site,
		username,
		password,
		OAuth2AccessToken: accessToken,
		userAgent: 'popups-deploy/1.0 (https://github.com/wikimedia-gadgets/popups)',
		defaultParams: { assert: 'user' },
		silent: true
	} );
}

async function setUserOption( wiki, name, value ) {
	const result = await wiki.saveOption( name, value );
	// MediaWiki can report success with a warning if it ignored a global preference.
	if ( result.options !== 'success' || result.warnings?.options ) {
		throw new Error( 'The wiki did not accept the gadget preference.' );
	}
}

module.exports = { readCredentials, login, setUserOption };
