#!/usr/bin/env node
'use strict';

// Deploys the gadget to the wiki given in API_URL env var. Use --dry-run to see what would be deployed without editing.
// https://gadget-deploy.toolforge.org/ provides API_URL and ACCESS_TOKEN itself and then runs `npm run deploy`, so this script must not prompt for input.
// Adapted from https://github.com/wikimedia-gadgets/shortdesc-helper/blob/master/scripts/deploy.js

const fs = require( 'fs' );
const path = require( 'path' );
const { execFileSync } = require( 'child_process' );
const { buildPopups } = require( './build.js' );

const ROOT = path.join( __dirname, '..' );
const USER_AGENT = 'popups-deploy/1.0 (https://github.com/wikimedia-gadgets/popups)';

// The stylesheet goes first, so that new JavaScript never runs with old styles.
const TARGETS = [
	{
		source: 'src/navpop.css',
		title: 'MediaWiki:Gadget-navpop.css',
		read: () => fs.readFileSync( path.join( ROOT, 'src', 'navpop.css' ), 'utf8' )
	},
	{
		source: 'src/**/*.js',
		title: 'MediaWiki:Gadget-popups.js',
		read: buildPopups
	}
];

function readCredentials() {
	if ( !process.env.API_URL || !process.env.ACCESS_TOKEN ) {
		throw new Error( 'env vars must contain API_URL (the URL of the wiki\'s api.php) and ACCESS_TOKEN (an OAuth 2 access token).' );
	}
	return {
		site: process.env.API_URL,
		accessToken: process.env.ACCESS_TOKEN
	};
}

function git( ...args ) {
	return execFileSync( 'git', args, { cwd: ROOT, encoding: 'utf8' } ).trim();
}

async function apiPost( credentials, params ) {
	const response = await fetch( credentials.site, {
		method: 'POST',
		headers: {
			'User-Agent': USER_AGENT,
			Authorization: `Bearer ${ credentials.accessToken }`
		},
		body: new URLSearchParams( { format: 'json', formatversion: '2', ...params } )
	} );
	if ( !response.ok ) {
		throw new Error( `HTTP ${ response.status } ${ response.statusText }` );
	}
	const data = await response.json();
	if ( data.error ) {
		throw new Error( `API error (${ data.error.code }): ${ data.error.info }` );
	}
	return data;
}

async function main( args ) {
	const dryRun = args.includes( '--dry-run' );
	const unknownArg = args.find( ( arg ) => arg !== '--dry-run' );
	if ( unknownArg ) {
		throw new Error( `Unknown argument: ${ unknownArg }` );
	}

	// Adds "-dirty" to the commit hash if there are uncommitted changes.
	const commit = git( 'describe', '--always', '--dirty', '--exclude=*' );
	const summary = `Deploying from GitHub: ${ git( 'rev-parse', '--abbrev-ref', 'HEAD' ) } @ ${ commit }`;

	// Read every file before editing, so that a missing file can't cause a partial deployment.
	const pages = TARGETS.map( ( { source, title, read } ) => ( { source, title, text: read() } ) );

	if ( dryRun ) {
		for ( const { source, title, text } of pages ) {
			console.log( `[dry run] ${ source } (${ text.length } characters) -> ${ title }` );
		}
		console.log( `[dry run] Edit summary: ${ summary }` );
		return;
	}

	const credentials = readCredentials();
	console.log( `Deploying to ${ credentials.site }` );
	console.log( `Edit summary: ${ summary }` );

	const tokenData = await apiPost( credentials, { action: 'query', meta: 'tokens', assert: 'user' } );

	for ( const { source, title, text } of pages ) {
		const { edit } = await apiPost( credentials, {
			action: 'edit',
			title,
			text,
			summary,
			assert: 'user',
			// All of these pages should already exist, so a missing page means the wrong wiki or title.
			nocreate: '1',
			token: tokenData.query.tokens.csrftoken
		} );
		// Some rejected edits are returned as a failed result instead of an API error.
		if ( edit?.result !== 'Success' ) {
			throw new Error( `Could not save ${ title }: ${ JSON.stringify( edit ) }` );
		}
		console.log( `${ source } -> ${ title }: ${ edit.nochange ? 'no change' : `saved revision ${ edit.newrevid }` }` );
	}

	console.log( 'Deployed successfully.' );
}

// Don't deploy when this file is loaded by Jest tests.
if ( require.main === module ) {
	main( process.argv.slice( 2 ) ).catch( ( err ) => {
		console.error( `ERROR: ${ err.message }` );
		process.exitCode = 1;
	} );
}

module.exports = { main };
