'use strict';

const { loadPopups, parseHTML } = require( '../helper.js' );

describe( 'previewmaker.js', () => {
	let popups, pg;

	beforeAll( async () => {
		popups = await loadPopups();
		pg = popups.pg;
	} );

	function create( wikitext, title = 'Example' ) {
		return new popups.Previewmaker( wikitext, 'https://en.wikipedia.org/wiki/' + title, { article: new popups.Title( title ), idNumber: 1 } );
	}

	test( 'removes everything except for the text of the first paragraph', () => {
		const previewmaker = create(
			'<!-- comment -->{{Infobox example\n| name = {{nested}}\n}}\n' +
			'[[File:Example.png|thumb|A [[link]] in a caption]]\n' +
			'{| class="wikitable"\n| cell\n|}\n' +
			"'''Example''' is a [[word]].<ref>Source</ref> More text.\n\nSecond paragraph."
		);
		previewmaker.makePreview();
		expect( parseHTML( '<div>' + previewmaker.html + '</div>' ).textContent.trim() ).toBe( 'Example is a word. More text.' );
	} );

	test.each( [
		[ 'a<!-- $5 <b>bold</b>\ntext -->b', 'ab' ],
		[ '<!-- 1 -->\na\n<!-- 2 -->\nb', 'a\nb' ],
		// The text between two comments must stay.
		[ '<!-- 1 -->a<!-- 2 -->\nb', 'a\nb' ]
	] )( 'killComments() removes comments from %j', ( wikitext, expected ) => {
		const previewmaker = create( wikitext );
		previewmaker.killComments();
		expect( previewmaker.data ).toBe( expected );
	} );

	// https://phabricator.wikimedia.org/T138903
	test.each( [
		[ 'a<includeonly>{{{1}}}</includeonly>b', 'ab' ],
		[ 'a<INCLUDEONLY >x\ny</includeonly >b<includeonly>c</includeonly>d', 'abd' ],
		// MediaWiki hides everything after an <includeonly> that isn't closed.
		[ 'a<includeonly>b\nc', 'a' ],
		// The contents of <noinclude> and <onlyinclude> are shown on the page itself.
		[ '<onlyinclude>a</onlyinclude><noinclude>b</noinclude>', '<onlyinclude>a</onlyinclude><noinclude>b</noinclude>' ]
	] )( 'killIncludeonly() removes <includeonly> sections from %j', ( wikitext, expected ) => {
		const previewmaker = create( wikitext );
		previewmaker.killIncludeonly();
		expect( previewmaker.data ).toBe( expected );
	} );

	test( 'previews of templates leave out <includeonly> sections and show <noinclude> sections', () => {
		const previewmaker = create( '<includeonly>{{#if:{{{1|}}}|[[Category:Foo]]}}</includeonly>A box about examples.<noinclude> Documentation.</noinclude>', 'Template:Example' );
		previewmaker.makePreview();
		expect( parseHTML( '<div>' + previewmaker.html + '</div>' ).textContent.trim() ).toBe( 'A box about examples. Documentation.' );
	} );

	test( 'limits the number of sentences, without splitting at abbreviations', () => {
		pg.option.popupMaxPreviewSentences = 2;
		const previewmaker = create( 'Dr. Example is here. This is second. This is third.' );
		previewmaker.firstBit();
		expect( previewmaker.data.trim() ).toBe( 'Dr. Example is here. This is second.' );
		expect( previewmaker.fullLength ).toBeGreaterThan( previewmaker.data.length );
	} );

	test.each( [
		[ 'a<div>b</div>c<DIV class="x">d\n</DIV>e', 'ace' ],
		[ '<div>a<div>b</div>c<div>d<div>e</div></div>f</div>g', 'g' ],
		// The outer div is never closed.
		[ '<div>a<div>b</div>c', '<div>ac' ]
	] )( 'killDivs() removes divs from %j', ( wikitext, expected ) => {
		const previewmaker = create( wikitext );
		previewmaker.killDivs();
		expect( previewmaker.data ).toBe( expected );
	} );

	test( 'editSummaryPreview() links to the section and to pages', () => {
		const html = create( '/* History */ fixed [[Foo|link]]' ).editSummaryPreview();
		const links = parseHTML( '<div>' + html + '</div>' ).querySelectorAll( 'a' );
		expect( [ ...links ].map( ( link ) => link.getAttribute( 'href' ) ) ).toEqual( [ '/wiki/Example#History', '/wiki/Foo' ] );
		expect( links[ 1 ].textContent ).toBe( 'link' );
	} );

	test( 'killHTML() removes references', () => {
		const previewmaker = create( 'a<ref>1</ref>b<ref name="x/y">2</ref>c<ref name="x/y" />d<ref name="z"/>e<ref group=n >3</ref>f' );
		previewmaker.killHTML();
		expect( previewmaker.data ).toBe( 'abcdef' );
	} );

	test( 'editSummaryPreview() doesn\'t repeat the summary if it starts with a section', () => {
		const html = create( '/* History */ fixed' ).editSummaryPreview();
		expect( html.split( 'fixed' ) ).toHaveLength( 2 );
	} );

	test.each( [
		'This is the first. ',
		'They make music. ',
		'This is a piano. ',
		'This is St. Example. ',
		'Dr. Example is here. '
	] )( 'recognizes the end of the sentence in %j', ( sentence ) => {
		pg.option.popupMaxPreviewSentences = 1;
		const previewmaker = create( sentence + 'Another sentence. A third sentence.' );
		previewmaker.firstBit();
		expect( previewmaker.data ).toBe( sentence );
	} );

	test( 'editSummaryPreview() escapes HTML', () => {
		const html = create( '<img src=x onerror=alert(1)> & [[<b>]]' ).editSummaryPreview();
		expect( parseHTML( '<div>' + html + '</div>' ).querySelector( 'img, b' ) ).toBeNull();
		expect( html ).toContain( '&lt;img src=x onerror=alert(1)&gt; &amp; ' );
	} );

	test.each( [ 'Undo /* History */ fixed', 'Undo/* History */ fixed' ] )( 'editSummaryPreview() keeps the text before the section in %j', ( summary ) => {
		const html = create( summary ).editSummaryPreview();
		expect( parseHTML( '<div>' + html + '</div>' ).textContent ).toBe( 'Undo - → History:  fixed' );
	} );
} );
