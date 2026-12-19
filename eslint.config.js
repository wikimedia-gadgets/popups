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
			// Code that's directly inside of the big function is indented by one tab.
			const names = [ ...code.matchAll( /^\t(?:class|const|function|let|var) (\w+)/gm ) ].map( ( match ) => match[ 1 ] );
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
		// Not valid JavaScript on their own. main.js opens a function that run.js closes, and scripts/build.js joins them.
		'src/main.js',
		'src/run.js',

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

			// Related to MediaWiki's WordPress-style spacing
			'array-bracket-spacing': 'off',
			'computed-property-spacing': 'off',
			'space-in-parens': 'off',
			'template-curly-spacing': 'off',

			// Fix someday
			'block-scoped-var': 'off',
			'brace-style': 'off',
			camelcase: 'off',
			'comma-dangle': 'off',
			eqeqeq: 'off',
			'jsdoc/check-param-names': 'off',
			'jsdoc/check-tag-names': 'off',
			'jsdoc/check-types': 'off',
			'jsdoc/multiline-blocks': 'off',
			'jsdoc/no-undefined-types': 'off',
			'jsdoc/require-param-type': 'off',
			'jsdoc/require-returns-type': 'off',
			'jsdoc/tag-lines': 'off',
			'keyword-spacing': 'off',
			'mediawiki/msg-doc': 'off',
			'new-cap': 'off',
			'no-extend-native': 'off',
			'no-jquery/no-done-fail': 'off',
			'no-jquery/no-each-util': 'off',
			'no-jquery/no-in-array': 'off',
			'no-jquery/no-sizzle': 'off',
			'no-multiple-empty-lines': 'off',
			'no-new': 'off',
			'no-redeclare': 'off',
			'no-script-url': 'off',
			'no-tabs': 'off',
			'no-unreachable-loop': 'off',
			'no-unused-vars': 'off',
			'no-use-before-define': 'off',
			'no-useless-call': 'off',
			'no-var': 'off',
			'prefer-const': 'off',
			'prefer-regex-literals': 'off',
			semi: 'off',
			'spaced-comment': 'off',
			'unicorn/prefer-includes': 'off',
			'unicorn/prefer-string-slice': 'off'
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
