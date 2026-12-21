	// TODO: location is often not correct (eg relative links in previews)
	// NOTE: removed md5 and image and math parsing. was broken, lots of bytes.
	/**
	 * InstaView - a Mediawiki to HTML converter in JavaScript
	 * Version 0.6.1
	 * Copyright (C) Pedro Fayolle 2005-2006
	 * https://en.wikipedia.org/wiki/User:Pilaf
	 * Distributed under the BSD license
	 *
	 * Changelog:
	 *
	 * 0.6.1
	 * - Fixed problem caused by \r characters
	 * - Improved inline formatting parser
	 *
	 * 0.6
	 * - Changed name to InstaView
	 * - Some major code reorganizations and factored out some common functions
	 * - Handled conversion of relative links (i.e. [[/foo]])
	 * - Fixed misrendering of adjacent definition list items
	 * - Fixed bug in table headings handling
	 * - Changed date format in signatures to reflect Mediawiki's
	 * - Fixed handling of [[:Image:...]]
	 * - Updated MD5 function (hopefully it will work with UTF-8)
	 * - Fixed bug in handling of links inside images
	 *
	 * To do:
	 * - Better support for math tags
	 * - Full support for <nowiki>
	 * - Parser-based (as opposed to RegExp-based) inline wikicode handling (make it one-pass and
	 *   bullet-proof)
	 * - Support for templates (through AJAX)
	 * - Support for coloured links (AJAX)
	 */

	const Insta = {};

	function setupLivePreview() {
		// options
		Insta.conf = {
			baseUrl: '',

			user: {},

			wiki: {
				lang: pg.wiki.lang,
				interwiki: pg.wiki.interwiki,
				defaultThumbWidth: 180,
			},

			paths: {
				articles: pg.wiki.articlePath + '/',
				// Only used for Insta previews with images. (not in popups)
				math: '/math/',
				images: '//upload.wikimedia.org/wikipedia/en/', // FIXME getImageUrlStart(pg.wiki.hostname),
				imagesFallback: '//upload.wikimedia.org/wikipedia/commons/',
			},

			locale: {
				user: mw.config.get('wgFormattedNamespaces')[pg.nsUserId],
				image: mw.config.get('wgFormattedNamespaces')[pg.nsImageId],
				category: mw.config.get('wgFormattedNamespaces')[pg.nsCategoryId],
				// shouldn't be used in popup previews, i think
				months: [
					'Jan',
					'Feb',
					'Mar',
					'Apr',
					'May',
					'Jun',
					'Jul',
					'Aug',
					'Sep',
					'Oct',
					'Nov',
					'Dec',
				],
			},
		};

		// options with default values or backreferences
		Insta.conf.user.name = Insta.conf.user.name || 'Wikipedian';
		Insta.conf.user.signature =
			'[[' +
			Insta.conf.locale.user +
			':' +
			Insta.conf.user.name +
			'|' +
			Insta.conf.user.name +
			']]';

		// define constants
		Insta.BLOCK_IMAGE = new RegExp(
			'^\\[\\[(?:File|Image|' +
				Insta.conf.locale.image +
				'):.*?\\|.*?(?:frame|thumbnail|thumb|none|right|left|center)',
			'i'
		);
	}

	Insta.dump = function (from, to) {
		if (typeof from === 'string') {
			from = document.getElementById(from);
		}
		if (typeof to === 'string') {
			to = document.getElementById(to);
		}
		to.innerHTML = this.convert(from.value);
	};

	Insta.convert = function (wiki) {
		const lines = typeof wiki === 'string' ? wiki.replace(/\r/g, '').split(/\n/) : wiki;
		let output = '',
			inParagraph = 0,
			lastMatch; // result of passing a regexp to compareLineStringOrReg()

		// some shorthands
		function remain() {
			return lines.length;
		}
		function shiftLine() {
			return lines.shift();
		}
		function emit(str) {
			output += str;
		}

		// similar to C's printf, uses ? as placeholders, ?? to escape question marks
		function printf() {
			const args = arguments;
			let i = 1,
				format = args[0],
				result = '',
				escaped,
				pos;
			for (; i < args.length; i++) {
				if ((pos = format.indexOf('?')) + 1) {
					// allow character escaping
					i -= escaped = format.charAt(pos + 1) === '?' ? 1 : 0;
					result += format.slice(0, pos) + (escaped ? '?' : args[i]);
					format = format.slice(pos + 1 + escaped);
				} else {
					break;
				}
			}
			return result + format;
		}

		function htmlEntities(str) {
			return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		}

		// Wiki text parsing to html is a nightmare.
		// The below functions deliberately don't escape the ampersand since this would make it more
		// difficult, and we don't absolutely need to for how we need it. This means that any
		// unescaped ampersands in wikitext will remain unescaped and can cause invalid HTML.
		// Browsers should all be able to handle it though. We also escape significant wikimarkup
		// characters to prevent further matching on the processed text.
		function htmlEscapeText(str) {
			return str
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;')
				.replace(/:/g, '&#58;')
				.replace(/\[/g, '&#91;')
				.replace(/]/g, '&#93;');
		}
		function htmlEscapeAttr(str) {
			return htmlEscapeText(str).replace(/'/g, '&#39;').replace(/"/g, '&quot;');
		}

		// return the first non matching character position between two strings
		function getMismatchIndex(first, second) {
			const minLength = Math.min(first.length, second.length);
			let i;
			for (i = 0; i < minLength; i++) {
				if (first.charAt(i) !== second.charAt(i)) {
					break;
				}
			}
			return i;
		}

		// compare current line against a string or regexp
		// if passed a string it will compare only the first string.length characters
		// if passed a regexp the result is stored in lastMatch
		function compareLineStringOrReg(pattern) {
			return typeof pattern === 'string' ?
				lines[0] && lines[0].slice(0, pattern.length) === pattern :
				(lastMatch = lines[0] && lines[0].match(pattern));
		}

		function compareLineString(str) {
			return lines[0] === str;
		} // compare current line against a string
		function charAtPoint(pos) {
			return lines[0].charAt(pos);
		} // return char at pos

		function endl(str) {
			emit(str);
			shiftLine();
		}

		function parseList() {
			let prev = '';

			while (remain() && compareLineStringOrReg(/^([*#:;]+)(.*)$/)) {
				const listMatch = lastMatch;

				shiftLine();

				const ipos = getMismatchIndex(prev, listMatch[1]);

				// close uncontinued lists
				for (let prevPos = prev.length - 1; prevPos >= ipos; prevPos--) {
					const prevChar = prev.charAt(prevPos);

					if (prevChar === '*') {
						emit('</ul>');
					} else if (prevChar === '#') {
						emit('</ol>');
					} else if (['', '*', '#'].indexOf(listMatch[1].charAt(prevPos))) {
						// close a dl only if the new item is not a dl item (:, ; or empty)
						// TODO: possible bug: indexOf() returns an index, or -1 if nothing is found, so this is false for '' and true for everything else. The <dl> tags end up unbalanced. The same goes for the indexOf() below.
						emit('</dl>');
					}
				}

				// open new lists
				for (let matchPos = ipos; matchPos < listMatch[1].length; matchPos++) {
					const newChar = listMatch[1].charAt(matchPos);

					if (newChar === '*') {
						emit('<ul>');
					} else if (newChar === '#') {
						emit('<ol>');
					} else if (['', '*', '#'].indexOf(prev.charAt(matchPos))) {
						// open a new dl only if the prev item is not a dl item (:, ; or empty)
						emit('<dl>');
					}
				}

				switch (listMatch[1].charAt(listMatch[1].length - 1)) {
					case '*':
					case '#':
						emit('<li>' + parseInlineNowiki(listMatch[2]));
						break;

					case ';': {
						emit('<dt>');

						const dtMatch = listMatch[2].match(/(.*?)(:.*?)$/);

						// handle ;dt :dd format
						if (dtMatch) {
							emit(parseInlineNowiki(dtMatch[1]));
							lines.unshift(dtMatch[2]);
						} else {
							emit(parseInlineNowiki(listMatch[2]));
						}
						break;

					}
					case ':':
						emit('<dd>' + parseInlineNowiki(listMatch[2]));
				}

				prev = listMatch[1];
			}

			// close remaining lists
			for (let i = prev.length - 1; i >= 0; i--) {
				emit(printf('</?>', prev.charAt(i) === '*' ? 'ul' : prev.charAt(i) === '#' ? 'ol' : 'dl'));
			}
		}

		function parseTable() {
			endl(printf('<table>', compareLineStringOrReg(/^\{\|( .*)$/) ? lastMatch[1] : ''));

			for (; remain(); ) {
				if (compareLineStringOrReg('|')) {
					switch (charAtPoint(1)) {
						case '}':
							endl('</table>');
							return;
						case '-':
							endl(printf('<tr>', compareLineStringOrReg(/\|-*(.*)/)[1]));
							break;
						default:
							parseTableData();
					}
				} else if (compareLineStringOrReg('!')) {
					parseTableData();
				} else {
					shiftLine();
				}
			}
		}

		function parseTableData() {
			let tdLine, matchI;

			// 1: "|+", '|' or '+'
			// 2: ??
			// 3: attributes ??
			// TODO: finish commenting this regexp
			const tdMatch = shiftLine().match(/^(\|\+|\||!)((?:([^[|]*?)\|(?!\|))?(.*))$/);

			if (tdMatch[1] === '|+') {
				emit('<caption');
			} else {
				emit('<t' + (tdMatch[1] === '|' ? 'd' : 'h'));
			}

			if (typeof tdMatch[3] !== 'undefined') {
				matchI = 4;
			} else {
				matchI = 2;
			}

			emit('>');

			if (tdMatch[1] !== '|+') {
				// use || or !! as a cell separator depending on context
				// NOTE: when split() is passed a regexp make sure to use non-capturing brackets
				tdLine = tdMatch[matchI].split(tdMatch[1] === '|' ? '||' : /(?:\|\||!!)/);

				emit(parseInlineNowiki(tdLine.shift()));

				while (tdLine.length) {
					lines.unshift(tdMatch[1] + tdLine.pop());
				}
			} else {
				emit(parseInlineNowiki(tdMatch[matchI]));
			}

			let tableDepth = 0;
			const cellLines = [];

			while (remain()) {
				cellLines.push(shiftLine());
				if (compareLineStringOrReg('|')) {
					if (!tableDepth) {
						// we're at the outer-most level (no nested tables), skip to td parse
						break;
					} else if (charAtPoint(1) === '}') {
						tableDepth--;
					}
				} else if (!tableDepth && compareLineStringOrReg('!')) {
					break;
				} else if (compareLineStringOrReg('{|')) {
					tableDepth++;
				}
			}

			if (cellLines.length) {
				emit(Insta.convert(cellLines));
			}
		}

		function parsePre() {
			emit('<pre>');
			do {
				endl(parseInlineNowiki(lines[0].slice(1)) + '\n');
			} while (remain() && compareLineStringOrReg(' '));
			emit('</pre>');
		}

		function parseBlockImage() {
			emit(parseImage(shiftLine()));
		}

		// TODO: possible bug: This always returns an empty string, so many of its variables are unused. Removing images looks intentional (see the note about image parsing at the top of this file), but the leftover parsing code can throw a TypeError, for example for [[File:A.jpg [[b|c]]]]. This function should probably be inlined: parseBlockImage() would just call shiftLine() to skip the line, and parseInlineImages() would replace the image with an empty string.
		/* eslint-disable no-unused-vars */
		function parseImage(str) {
			// get what's in between "[[Image:" and "]]"
			let tag = str.slice(str.indexOf(':') + 1, str.length - 2);
			let width;
			let attr = [],
				filename,
				caption = '';
			let thumb = 0,
				frame = 0,
				center = 0;
			let align = '';

			if (tag.match(/\|/)) {
				// manage nested links
				let nesting = 0;
				let lastAttr;
				for (let i = tag.length - 1; i > 0; i--) {
					if (tag.charAt(i) === '|' && !nesting) {
						lastAttr = tag.slice(i + 1);
						tag = tag.slice(0, i);
						break;
					} else {
						switch (tag.slice(i - 1, i + 1)) {
							case ']]':
								nesting++;
								i--;
								break;
							case '[[':
								nesting--;
								i--;
						}
					}
				}

				attr = tag.split(/\s*\|\s*/);
				attr.push(lastAttr);
				filename = attr.shift();

				let wMatch;

				for (; attr.length; attr.shift()) {
					wMatch = attr[0].match(/^(\d*)(?:[px]*\d*)?px$/);
					if (wMatch) {
						width = wMatch[1];
					} else {
						switch (attr[0]) {
							case 'thumb':
							case 'thumbnail':
								thumb = true;
								frame = true;
								break;
							case 'frame':
								frame = true;
								break;
							case 'none':
							case 'right':
							case 'left':
								center = false;
								align = attr[0];
								break;
							case 'center':
								center = true;
								align = 'none';
								break;
							default:
								if (attr.length === 1) {
									caption = attr[0];
								}
						}
					}
				}
			} else {
				filename = tag;
			}

			return '';
		}
		/* eslint-enable no-unused-vars */

		function parseInlineNowiki(str) {
			let start,
				lastend = 0;
			let substart = 0,
				nestlev = 0,
				open,
				close,
				subloop;
			let html = '';

			while ((start = str.indexOf('<nowiki>', substart)) !== -1) {
				html += parseInlineWiki(str.slice(lastend, start));
				start += 8;
				substart = start;
				subloop = true;
				do {
					open = str.indexOf('<nowiki>', substart);
					close = str.indexOf('</nowiki>', substart);
					if (close <= open || open === -1) {
						if (close === -1) {
							return html + htmlEntities(str.slice(start));
						}
						substart = close + 9;
						if (nestlev) {
							nestlev--;
						} else {
							lastend = substart;
							html += htmlEntities(str.slice(start, lastend - 9));
							subloop = false;
						}
					} else {
						substart = open + 8;
						nestlev++;
					}
				} while (subloop);
			}

			return html + parseInlineWiki(str.slice(lastend));
		}

		function parseInlineImages(str) {
			let start,
				substart = 0,
				nestlev = 0;
			let loop, close, open, wiki, html;

			while ((start = str.indexOf('[[', substart)) !== -1) {
				if (
					str.slice(start + 2).match(RegExp('^(Image|File|' + Insta.conf.locale.image + '):', 'i'))
				) {
					loop = true;
					substart = start;
					do {
						substart += 2;
						close = str.indexOf(']]', substart);
						open = str.indexOf('[[', substart);
						if (close <= open || open === -1) {
							if (close === -1) {
								return str;
							}
							substart = close;
							if (nestlev) {
								nestlev--;
							} else {
								wiki = str.slice(start, close + 2);
								html = parseImage(wiki);
								str = str.replace(wiki, html);
								substart = start + html.length;
								loop = false;
							}
						} else {
							substart = open;
							nestlev++;
						}
					} while (loop);
				} else {
					break;
				}
			}

			return str;
		}

		// the output of this function doesn't respect the FILO structure of HTML
		// but since most browsers can handle it I'll save myself the hassle
		function parseInlineFormatting(str) {
			let italic,
				bold,
				quotePos,
				pos,
				output = '';
			while ((quotePos = str.indexOf("''", pos)) + 1) {
				output += str.slice(pos, quotePos);
				pos = quotePos + 2;
				if (str.charAt(quotePos + 2) === "'") {
					pos++;
					bold = !bold;
					output += bold ? '<b>' : '</b>';
				} else {
					italic = !italic;
					output += italic ? '<i>' : '</i>';
				}
			}
			return output + str.slice(pos);
		}

		function parseInlineWiki(str) {
			str = parseInlineImages(str);

			// math
			str = str.replace(/<(?:)math>(.*?)<\/math>/gi, '');

			// Build a Mediawiki-formatted date string
			let date = new Date();
			let minutes = date.getUTCMinutes();
			if (minutes < 10) {
				minutes = '0' + minutes;
			}
			date = printf(
				'?:?, ? ? ? (UTC)',
				date.getUTCHours(),
				minutes,
				date.getUTCDate(),
				Insta.conf.locale.months[date.getUTCMonth()],
				date.getUTCFullYear()
			);

			// text formatting
			str =
				str
					// signatures
					.replace(/~{5}(?!~)/g, date)
					.replace(/~{4}(?!~)/g, Insta.conf.user.name + ' ' + date)
					.replace(/~{3}(?!~)/g, Insta.conf.user.name)
					// [[:Category:...]], [[:Image:...]], etc...
					.replace(
						RegExp(
							'\\[\\[:((?:' +
								Insta.conf.locale.category +
								'|Image|File|' +
								Insta.conf.locale.image +
								'|' +
								Insta.conf.wiki.interwiki +
								'):[^|]*?)\\]\\](\\w*)',
							'gi'
						),
						($0, $1, $2) => printf(
								"<a href='?'>?</a>",
								Insta.conf.paths.articles + htmlEscapeAttr($1),
								htmlEscapeText($1) + htmlEscapeText($2)
							)
					)
					// remove straight category and interwiki tags
					.replace(
						RegExp(
							'\\[\\[(?:' +
								Insta.conf.locale.category +
								'|' +
								Insta.conf.wiki.interwiki +
								'):.*?\\]\\]',
							'gi'
						),
						''
					)
					// [[:Category:...|Links]], [[:Image:...|Links]], etc...
					.replace(
						RegExp(
							'\\[\\[:((?:' +
								Insta.conf.locale.category +
								'|Image|File|' +
								Insta.conf.locale.image +
								'|' +
								Insta.conf.wiki.interwiki +
								'):.*?)\\|([^\\]]+?)\\]\\](\\w*)',
							'gi'
						),
						($0, $1, $2, $3) => printf(
								"<a href='?'>?</a>",
								Insta.conf.paths.articles + htmlEscapeAttr($1),
								htmlEscapeText($2) + htmlEscapeText($3)
							)
					)
					// [[/Relative links]]
					.replace(/\[\[(\/[^|]*?)\]\]/g, ($0, $1) => printf(
							"<a href='?'>?</a>",
							Insta.conf.baseUrl + htmlEscapeAttr($1),
							htmlEscapeText($1)
						))
					// [[/Replaced|Relative links]]
					.replace(/\[\[(\/.*?)\|(.+?)\]\]/g, ($0, $1, $2) => printf(
							"<a href='?'>?</a>",
							Insta.conf.baseUrl + htmlEscapeAttr($1),
							htmlEscapeText($2)
						))
					// [[Common links]]
					.replace(/\[\[([^[|]*?)\]\](\w*)/g, ($0, $1, $2) => printf(
							"<a href='?'>?</a>",
							Insta.conf.paths.articles + htmlEscapeAttr($1),
							htmlEscapeText($1) + htmlEscapeText($2)
						))
					// [[Replaced|Links]]
					.replace(/\[\[([^[]*?)\|([^\]]+?)\]\](\w*)/g, ($0, $1, $2, $3) => printf(
							"<a href='?'>?</a>",
							Insta.conf.paths.articles + htmlEscapeAttr($1),
							htmlEscapeText($2) + htmlEscapeText($3)
						))
					// [[Stripped:Namespace|Namespace]]
					.replace(/\[\[([^\]]*?:)?(.*?)( *\(.*?\))?\|\]\]/g, ($0, $1, $2, $3) => printf(
							"<a href='?'>?</a>",
							Insta.conf.paths.articles +
								htmlEscapeAttr($1) +
								htmlEscapeAttr($2) +
								htmlEscapeAttr($3),
							htmlEscapeText($2)
						))
					// External links
					.replace(
						/\[(https?|news|ftp|mailto|gopher|irc):(\/*)([^\]]*?) (.*?)\]/g,
						($0, $1, $2, $3, $4) => printf(
								"<a class='external' href='?:?'>?</a>",
								htmlEscapeAttr($1),
								htmlEscapeAttr($2) + htmlEscapeAttr($3),
								htmlEscapeText($4)
							)
					)
					// TODO: possible bug: This only handles http, so links without a label like [https://example.org] aren't converted.
					.replace(/\[http:\/\/(.*?)\]/g, ($0, $1) => printf("<a class='external' href='http://?'>[#]</a>", htmlEscapeAttr($1)))
					.replace(/\[(news|ftp|mailto|gopher|irc):(\/*)(.*?)\]/g, ($0, $1, $2, $3) => printf(
							"<a class='external' href='?:?'>?:?</a>",
							htmlEscapeAttr($1),
							htmlEscapeAttr($2) + htmlEscapeAttr($3),
							htmlEscapeText($1),
							htmlEscapeText($2) + htmlEscapeText($3)
						))
					.replace(
						/(^| )(https?|news|ftp|mailto|gopher|irc):(\/*)([^ $]*[^.,!?;: $])/g,
						($0, $1, $2, $3, $4) => printf(
								"?<a class='external' href='?:?'>?:?</a>",
								htmlEscapeText($1),
								htmlEscapeAttr($2),
								htmlEscapeAttr($3) + htmlEscapeAttr($4),
								htmlEscapeText($2),
								htmlEscapeText($3) + htmlEscapeText($4)
							)
					)
					.replace('__NOTOC__', '')
					.replace('__NOINDEX__', '')
					.replace('__INDEX__', '')
					.replace('__NOEDITSECTION__', '');
			return parseInlineFormatting(str);
		}

		// begin parsing
		for (; remain(); ) {
			if (compareLineStringOrReg(/^(={1,6})(.*)\1(.*)$/)) {
				inParagraph = 0;
				endl(printf('<h?>?</h?>?', lastMatch[1].length, parseInlineNowiki(lastMatch[2]), lastMatch[1].length, lastMatch[3]));
			} else if (compareLineStringOrReg(/^[*#:;]/)) {
				inParagraph = 0;
				parseList();
			} else if (compareLineStringOrReg(' ')) {
				inParagraph = 0;
				parsePre();
			} else if (compareLineStringOrReg('{|')) {
				inParagraph = 0;
				parseTable();
			} else if (compareLineStringOrReg(/^----+$/)) {
				inParagraph = 0;
				endl('<hr />');
			} else if (compareLineStringOrReg(Insta.BLOCK_IMAGE)) {
				inParagraph = 0;
				parseBlockImage();
			} else {
				// handle paragraphs
				if (compareLineString('')) {
					inParagraph = remain() > 1 && lines[1] === '';
					if (inParagraph) {
						endl('<p><br>');
					}
				} else {
					if (!inParagraph) {
						emit('<p>');
						inParagraph = 1;
					}
					emit(parseInlineNowiki(lines[0]) + ' ');
				}

				shiftLine();
			}
		}

		return output;
	};

	function wiki2html(txt, baseurl) {
		Insta.conf.baseUrl = baseurl;
		return Insta.convert(txt);
	}
