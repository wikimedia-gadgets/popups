#!/usr/bin/env node
'use strict';

// Deploys the gadget using environment variables or scripts/credentials.json. Use --dry-run to see what would be deployed without editing.
// https://gadget-deploy.toolforge.org/ provides API_URL and ACCESS_TOKEN itself and then runs `npm run deploy`, so this script must not prompt for input.
// Adapted from https://github.com/wikimedia-gadgets/shortdesc-helper/blob/master/scripts/deploy.js

const fs = require( 'fs' );
const path = require( 'path' );
const { execFileSync } = require( 'child_process' );
const { buildPopups } = require( './build.js' );
const { readCredentials, login } = require( './wiki.js' );

const ROOT = path.join( __dirname, '..' );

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

function git( ...args ) {
	return execFileSync( 'git', args, { cwd: ROOT, encoding: 'utf8' } ).trim();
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

	const credentials = await readCredentials();
	if ( !credentials ) {
		throw new Error( 'Set API_URL with ACCESS_TOKEN or MW_USERNAME and MW_PASSWORD, or configure scripts/credentials.json.' );
	}
	console.log( `Deploying to ${ credentials.site }` );
	console.log( `Edit summary: ${ summary }` );

	const wiki = await login( credentials );

	for ( const { source, title, text } of pages ) {
		// A missing page means the wrong wiki or title.
		const edit = await wiki.save( title, text, summary, { nocreate: true } );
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
