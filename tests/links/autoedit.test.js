'use strict';

const { createEditForm, loadPopups, parseHTML } = require( '../helper.js' );

describe( 'autoedit.js', () => {
	let popups;

	beforeAll( async () => {
		popups = await loadPopups();
	} );

	test( 'parses and runs a list of substitution commands', () => {
		const commands = popups.parseCmd( 's/a/b/g;s~c/d~e~' );
		expect( commands ).toHaveLength( 2 );
		expect( commands[ 0 ] ).toMatchObject( { from: 'a', to: 'b', flags: 'g' } );
		expect( popups.execCmds( 'aa c/d c/d', commands ) ).toBe( 'bb e c/d' );
		expect( popups.parseCmd( 'invalid' ) ).toBe( false );
	} );

	test( 'parses commands that contain several escaped characters in a row', () => {
		const commands = popups.parseCmd( 's/\\.\\//x/g;s/b/c/' );
		expect( commands ).toHaveLength( 2 );
		expect( popups.execCmds( 'a./b', commands ) ).toBe( 'axc' );
	} );

	// Like CodeMirror, keep the text somewhere other than the textarea, which jquery.textSelection reads and changes.
	let otherEditorText;
	beforeEach( () => {
		otherEditorText = null;
		$.fn.textSelection = function ( command, value ) {
			if ( command === 'getContents' ) {
				return otherEditorText === null ? this.val() : otherEditorText;
			}
			if ( command === 'setContents' ) {
				if ( otherEditorText === null ) {
					this.val( value );
				} else {
					otherEditorText = value;
				}
			}
			return this;
		};
	} );
	afterEach( () => {
		delete $.fn.textSelection;
	} );

	const flushPromises = () => new Promise( ( resolve ) => {
		setTimeout( resolve, 0 );
	} );

	test( 'fills in the edit form using the parameters in the URL', async () => {
		const originalUrl = location.href;
		const form = createEditForm( 'foo and foo' );
		const params = new URLSearchParams( {
			autoimpl: popups.popupString( 'autoedit_version' ),
			actoken: popups.autoClickToken(),
			autoedit: 's~foo~bar~g',
			autosummary: 'Example summary',
			autominor: 'true'
		} );
		history.replaceState( null, '', `/w/index.php?title=Example&action=edit&${ params }` );
		mw.notify = jest.fn();
		popups.autoEdit.alreadyRan = false;
		popups.autoEdit();
		await flushPromises();
		expect( form.wpTextbox1.value ).toBe( 'bar and bar' );
		expect( form.wpSummary.value ).toBe( 'Example summary' );
		expect( form.wpMinoredit.checked ).toBe( true );
		expect( form.wpWatchthis.checked ).toBe( false );
		expect( mw.notify ).not.toHaveBeenCalled();

		history.replaceState( null, '', originalUrl );
		form.remove();
		delete document.editform;
	} );

	// https://phabricator.wikimedia.org/T178871
	test( 'changes the text in other editors, such as syntax highlighting', async () => {
		const originalUrl = location.href;
		const form = createEditForm( 'textarea text' );
		otherEditorText = 'foo and foo';
		const params = new URLSearchParams( {
			autoimpl: popups.popupString( 'autoedit_version' ),
			actoken: popups.autoClickToken(),
			autoedit: 's~foo~bar~g',
			autosummary: 'Example summary'
		} );
		history.replaceState( null, '', `/w/index.php?title=Example&action=edit&${ params }` );
		popups.autoEdit.alreadyRan = false;
		popups.autoEdit();
		await flushPromises();
		expect( otherEditorText ).toBe( 'bar and bar' );
		expect( form.wpSummary.value ).toBe( 'Example summary' );

		history.replaceState( null, '', originalUrl );
		form.remove();
		delete document.editform;
	} );

	test( 'ignores the parameters in the URL and shows a message if the token is missing or wrong', async () => {
		const originalUrl = location.href;
		for ( const token of [ null, 'wrong' ] ) {
			const form = createEditForm( 'foo and foo' );
			const params = new URLSearchParams( {
				autoimpl: popups.popupString( 'autoedit_version' ),
				autoedit: 's~foo~bar~g',
				autosummary: 'Example summary'
			} );
			if ( token ) {
				params.set( 'actoken', token );
			}
			history.replaceState( null, '', `/w/index.php?title=Example&action=edit&${ params }` );
			mw.notify = jest.fn();
			popups.autoEdit.alreadyRan = false;
			popups.autoEdit();
			await flushPromises();
			expect( form.wpTextbox1.value ).toBe( 'foo and foo' );
			expect( form.wpSummary.value ).toBe( '' );
			expect( mw.notify ).toHaveBeenCalledWith( expect.stringContaining( 'Change could not be made' ), expect.objectContaining( { title: 'Navigation popups', type: 'warn' } ) );
			form.remove();
			delete document.editform;
		}
		history.replaceState( null, '', originalUrl );
	} );

	test( 'keeps an escaped backslash before "n" or the separator', () => {
		const commands = popups.parseCmd( 's~a~\\\\n\\\\\\~~' );
		expect( commands ).toHaveLength( 1 );
		expect( commands[ 0 ].to ).toBe( '\\n\\~' );
	} );

	test( 'adds information about the revision to a revert summary', () => {
		const response = { query: { pages: [ { revisions: [ { revid: 123, timestamp: '2024-01-02T03:04:05Z', user: 'Example' } ] } ] } };
		expect( popups.getRvSummary( 'Revert to revision $1 dated $2 by $3', response ) ).toBe( 'Revert to revision 123 dated 2024-01-02 03:04:05 by Example' );
		expect( popups.getRvSummary( 'Revert to revision $1', {} ) ).toBe( false );
	} );

	test( 'asks for an edit summary if the information about the revision is not valid JSON', () => {
		const originalUrl = location.href;
		const form = createEditForm( 'text' );
		const params = new URLSearchParams( { autorv: '123', autosummary: 'Revert to revision $1 dated $2 by $3' } );
		history.replaceState( null, '', `/w/index.php?title=Example&action=edit&${ params }` );
		window.prompt = jest.fn( () => null );
		popups.autoEditSetSummary( { data: null } );
		expect( window.prompt ).toHaveBeenCalledWith( expect.stringContaining( 'Failed to get revision information' ), 'Revert to revision 123 dated (unknown) by (unknown)' );
		// The prompt was cancelled, so nothing is filled in or saved.
		expect( form.wpSummary.value ).toBe( '' );

		history.replaceState( null, '', originalUrl );
		form.remove();
		delete document.editform;
	} );

	test( 'bannerMessage() shows a message above the page heading', () => {
		const page = parseHTML( '<div><h1>Heading</h1></div>' );
		document.body.appendChild( page );
		popups.bannerMessage( 'Some message' );
		page.remove();
		const message = page.firstElementChild.firstElementChild;
		expect( message.outerHTML ).toBe( '<b style="font-size: large">Some message</b>' );
		expect( page.lastElementChild.tagName ).toBe( 'H1' );
	} );

	test( "bannerMessage() doesn't throw an error on pages without a heading", () => {
		expect( document.querySelector( 'h1' ) ).toBeNull();
		expect( () => popups.bannerMessage( 'Some message' ) ).not.toThrow();
	} );
} );
