'use strict';

const fs = require( 'fs' );
const path = require( 'path' );
const { defineConfig, globalIgnores } = require( 'eslint/config' );
const wikimedia = require( 'eslint-config-wikimedia/flat' );

// Directories with their own config, which other configs don't apply to.
const rootDirs = {
	src: [ 'src/**' ],
	tests: [ 'tests/**' ]
};

// All of the files in src/ share one big function, so they can use each other's functions and variables. This creates a config for each file, which tells ESLint about the names that the other files declare.
function getSharedNameConfigs() {
	const src = path.join( __dirname, 'src' );
	const files = fs.readdirSync( src, { recursive: true } )
		.filter( ( file ) => file.endsWith( '.js' ) )
		.map( ( file ) => {
			// The file names only come from the src/ folder.
			// eslint-disable-next-line security/detect-non-literal-fs-filename
			const code = fs.readFileSync( path.join( src, file ), 'utf8' );
			// Code that's directly inside of the big function isn't indented in the source files. scripts/build.js indents it.
			const names = [ ...code.matchAll( /^(?:class|const|function|let|var) (\w+)/gm ) ].map( ( match ) => match[ 1 ] );
			return { pattern: 'src/' + file.replaceAll( '\\', '/' ), names };
		} );
	return files.map( ( { pattern } ) => {
		const otherNames = files.filter( ( file ) => file.pattern !== pattern ).flatMap( ( file ) => file.names );
		return {
			files: [ pattern ],
			languageOptions: {
				globals: Object.fromEntries( otherNames.map( ( name ) => [ name, 'readonly' ] ) )
			}
		};
	} );
}

module.exports = defineConfig( [
	globalIgnores( [
		// Contains secrets, and isn't in git
		'scripts/credentials.json'
	] ),

	// scripts, tests, jest.config.js, etc.
	{
		ignores: rootDirs.src,
		extends: [ wikimedia( 'server' ) ]
	},
	{
		files: rootDirs.tests,
		extends: [ wikimedia( 'jest' ) ],
		languageOptions: {
			// From jsdom and mock-mediawiki
			globals: {
				$: 'readonly',
				HTMLElement: 'readonly',
				document: 'readonly',
				history: 'readonly',
				location: 'readonly',
				mw: 'readonly',
				window: 'readonly'
			}
		}
	},

	// Code which runs in MediaWiki
	{
		files: rootDirs.src,
		extends: [ wikimedia( 'client', 'jquery', 'mediawiki' ) ],
		languageOptions: {
			sourceType: 'script',
			globals: {
				// Set on window by setupDebugging()
				errlog: 'readonly',
				log: 'readonly',
				// Translations, which each wiki can set
				popupStrings: 'readonly',
				// From the wikEd gadget
				wikEdUseWikEd: 'readonly',
				WikEdUpdateFrame: 'readonly'
			}
		},
		linterOptions: {
			// Some eslint-disable comments are unused while the rules below are off.
			reportUnusedDisableDirectives: 'off'
		},
		rules: {
			// Off in Twinkle because we don't like these
			indent: 'off',
			'jsdoc/require-param': 'off',
			'jsdoc/require-returns': 'off',
			'no-alert': 'off',
			'no-jquery/no-global-selector': 'off',
			'no-shadow': 'off',

			// The files in src/ share one big function, so they can use each other's classes.
			'jsdoc/no-undefined-types': [ 'error', { definedTypes: [ 'Downloader', 'Drag', 'Navpopup', 'Title' ] } ],
			// Only check variables that are inside of functions. The others can be used in other files, because the files in src/ share one big function.
			'no-unused-vars': [ 'error', { vars: 'local', caughtErrors: 'none' } ],
			// For the same reason, these functions aren't really global.
			'no-implicit-globals': 'off',

			// Allow divider comments made only of slashes, such as //////////
			'spaced-comment': [ 'error', 'always', { exceptions: [ '/' ] } ],

			// Related to MediaWiki's WordPress-style spacing
			'array-bracket-spacing': 'off',
			'computed-property-spacing': 'off',
			'space-in-parens': 'off',
			'template-curly-spacing': 'off',

			// Fix someday
			'comma-dangle': 'off',
			'jsdoc/check-param-names': 'off',
			'unicorn/prefer-includes': 'off'
		}
	},

	getSharedNameConfigs(),

	// Rules we don't want anywhere
	{
		rules: {
			'max-len': 'off' // "don't like" in Twinkle
		}
	}
] );
