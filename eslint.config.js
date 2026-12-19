'use strict';

const { defineConfig, globalIgnores } = require( 'eslint/config' );
const wikimedia = require( 'eslint-config-wikimedia/flat' );

// Directories with their own config, which other configs don't apply to.
const rootDirs = {
	src: [ 'src/**' ],
	tests: [ 'tests/**' ]
};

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
			sourceType: 'script'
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

			// Only check variables that are inside of functions. The others can be used in other files, because the files in src/ share one big function.
			'no-unused-vars': [ 'error', { vars: 'local', caughtErrors: 'none' } ],
			// For the same reason, these functions aren't really global.
			'no-implicit-globals': 'off',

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
			'no-undef': 'off',
			'no-unreachable-loop': 'off',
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

	// Rules we don't want anywhere
	{
		rules: {
			'max-len': 'off' // "don't like" in Twinkle
		}
	}
] );
