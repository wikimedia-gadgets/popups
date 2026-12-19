'use strict';

// Joins the files in src/ into the single popups.js file that gets served and deployed.

const fs = require( 'fs' );
const path = require( 'path' );

const SRC = path.join( __dirname, '..', 'src' );

// The order matters, so don't sort this list by folder. All of the files share one big function, which main.js opens and run.js closes, so those two must stay first and last.
const FILES = [
	'main.js',
	'popup/actions.js',
	'popup/domdrag.js',
	'popup/structures.js',
	'links/autoedit.js',
	'util/downloader.js',
	'preview/livepreview.js',
	'preview/pageinfo.js',
	'util/titles.js',
	'util/getpage.js',
	'util/tools.js',
	'links/dab.js',
	'popup/htmloutput.js',
	'popup/mouseout.js',
	'preview/previewmaker.js',
	'preview/querypreview.js',
	'util/debug.js',
	'preview/images.js',
	'config/namespaces.js',
	'popup/selpop.js',
	'popup/navpopup.js',
	'preview/diff.js',
	'init.js',
	'links/navlinks.js',
	'popup/shortcutkeys.js',
	'preview/diffpreview.js',
	'links/links.js',
	'config/options.js',
	'config/strings.js',
	'run.js'
];

function buildPopups() {
	return FILES.map( ( file, i ) => {
		const name = path.basename( file );
		// The file names only come from the list above.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		const content = fs.readFileSync( path.join( SRC, file ), 'utf8' );
		// The very first and very last markers are outside of the big function, so they aren't indented.
		const startIndent = i === 0 ? '' : '\t';
		const endIndent = i === FILES.length - 1 ? '' : '\t';
		return `${ startIndent }// STARTFILE: ${ name }\n${ content }${ endIndent }// ENDFILE: ${ name }\n`;
	} ).join( '\n' );
}

module.exports = { buildPopups };
