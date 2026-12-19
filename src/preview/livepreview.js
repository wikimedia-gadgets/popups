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
		//Insta.conf.paths.images = '//upload.wikimedia.org/wikipedia/' + Insta.conf.wiki.lang + '/';

		// define constants
		Insta.BLOCK_IMAGE = new RegExp(
			'^\\[\\[(?:File|Image|' +
				Insta.conf.locale.image +
				'):.*?\\|.*?(?:frame|thumbnail|thumb|none|right|left|center)',
			'i'
		);
	}

	Insta.dump = function (from, to) {
		if (typeof from == 'string') {
			from = document.getElementById(from);
		}
		if (typeof to == 'string') {
			to = document.getElementById(to);
		}
		to.innerHTML = this.convert(from.value);
	};

	Insta.convert = function (wiki) {
		const ll = typeof wiki == 'string' ? wiki.replace(/\r/g, '').split(/\n/) : wiki; // lines of wikicode
		let o = '', // output
			p = 0, // para flag
			r; // result of passing a regexp to compareLineStringOrReg()

		// some shorthands
		function remain() {
			return ll.length;
		}
		function sh() {
			return ll.shift();
		} // shift
		function ps(s) {
			o += s;
		} // push

		// similar to C's printf, uses ? as placeholders, ?? to escape question marks
		function f() {
			const a = arguments;
			let i = 1,
				f = a[0],
				o = '',
				c,
				p;
			for (; i < a.length; i++) {
				if ((p = f.indexOf('?')) + 1) {
					// allow character escaping
					i -= c = f.charAt(p + 1) == '?' ? 1 : 0;
					o += f.slice(0, p) + (c ? '?' : a[i]);
					f = f.slice(p + 1 + c);
				} else {
					break;
				}
			}
			return o + f;
		}

		function htmlEntities(s) {
			return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		}

		// Wiki text parsing to html is a nightmare.
		// The below functions deliberately don't escape the ampersand since this would make it more
		// difficult, and we don't absolutely need to for how we need it. This means that any
		// unescaped ampersands in wikitext will remain unescaped and can cause invalid HTML.
		// Browsers should all be able to handle it though. We also escape significant wikimarkup
		// characters to prevent further matching on the processed text.
		function htmlEscapeText(s) {
			return s
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;')
				.replace(/:/g, '&#58;')
				.replace(/\[/g, '&#91;')
				.replace(/]/g, '&#93;');
		}
		function htmlEscapeAttr(s) {
			return htmlEscapeText(s).replace(/'/g, '&#39;').replace(/"/g, '&quot;');
		}

		// return the first non matching character position between two strings
		function getMismatchIndex(a, b) {
			const l = Math.min(a.length, b.length);
			let i;
			for (i = 0; i < l; i++) {
				if (a.charAt(i) != b.charAt(i)) {
					break;
				}
			}
			return i;
		}

		// compare current line against a string or regexp
		// if passed a string it will compare only the first string.length characters
		// if passed a regexp the result is stored in r
		function compareLineStringOrReg(c) {
			return typeof c == 'string' ?
				ll[0] && ll[0].slice(0, c.length) == c :
				(r = ll[0] && ll[0].match(c));
		}

		function compareLineString(c) {
			return ll[0] == c;
		} // compare current line against a string
		function charAtPoint(p) {
			return ll[0].charAt(p);
		} // return char at pos p

		function endl(s) {
			ps(s);
			sh();
		}

		function parseList() {
			let prev = '';

			while (remain() && compareLineStringOrReg(/^([*#:;]+)(.*)$/)) {
				const listMatch = r;

				sh();

				const ipos = getMismatchIndex(prev, listMatch[1]);

				// close uncontinued lists
				for (let prevPos = prev.length - 1; prevPos >= ipos; prevPos--) {
					const pi = prev.charAt(prevPos);

					if (pi == '*') {
						ps('</ul>');
					} else if (pi == '#') {
						ps('</ol>');
					} else if (['', '*', '#'].indexOf(listMatch[1].charAt(prevPos))) {
						// close a dl only if the new item is not a dl item (:, ; or empty)
						// TODO: possible bug: indexOf() returns an index, or -1 if nothing is found, so this is false for '' and true for everything else. The <dl> tags end up unbalanced. The same goes for the indexOf() below.
						ps('</dl>');
					}
				}

				// open new lists
				for (let matchPos = ipos; matchPos < listMatch[1].length; matchPos++) {
					const li = listMatch[1].charAt(matchPos);

					if (li == '*') {
						ps('<ul>');
					} else if (li == '#') {
						ps('<ol>');
					} else if (['', '*', '#'].indexOf(prev.charAt(matchPos))) {
						// open a new dl only if the prev item is not a dl item (:, ; or empty)
						ps('<dl>');
					}
				}

				switch (listMatch[1].charAt(listMatch[1].length - 1)) {
					case '*':
					case '#':
						ps('<li>' + parseInlineNowiki(listMatch[2]));
						break;

					case ';': {
						ps('<dt>');

						const dtMatch = listMatch[2].match(/(.*?)(:.*?)$/);

						// handle ;dt :dd format
						if (dtMatch) {
							ps(parseInlineNowiki(dtMatch[1]));
							ll.unshift(dtMatch[2]);
						} else {
							ps(parseInlineNowiki(listMatch[2]));
						}
						break;

					}
					case ':':
						ps('<dd>' + parseInlineNowiki(listMatch[2]));
				}

				prev = listMatch[1];
			}

			// close remaining lists
			for (let i = prev.length - 1; i >= 0; i--) {
				ps(f('</?>', prev.charAt(i) == '*' ? 'ul' : prev.charAt(i) == '#' ? 'ol' : 'dl'));
			}
		}

		function parseTable() {
			endl(f('<table>', compareLineStringOrReg(/^\{\|( .*)$/) ? r[1] : ''));

			for (; remain(); ) {
				if (compareLineStringOrReg('|')) {
					switch (charAtPoint(1)) {
						case '}':
							endl('</table>');
							return;
						case '-':
							endl(f('<tr>', compareLineStringOrReg(/\|-*(.*)/)[1]));
							break;
						default:
							parseTableData();
					}
				} else if (compareLineStringOrReg('!')) {
					parseTableData();
				} else {
					sh();
				}
			}
		}

		function parseTableData() {
			let tdLine, matchI;

			// 1: "|+", '|' or '+'
			// 2: ??
			// 3: attributes ??
			// TODO: finish commenting this regexp
			const tdMatch = sh().match(/^(\|\+|\||!)((?:([^[|]*?)\|(?!\|))?(.*))$/);

			if (tdMatch[1] == '|+') {
				ps('<caption');
			} else {
				ps('<t' + (tdMatch[1] == '|' ? 'd' : 'h'));
			}

			if (typeof tdMatch[3] != 'undefined') {
				//ps(' ' + tdMatch[3])
				matchI = 4;
			} else {
				matchI = 2;
			}

			ps('>');

			if (tdMatch[1] != '|+') {
				// use || or !! as a cell separator depending on context
				// NOTE: when split() is passed a regexp make sure to use non-capturing brackets
				tdLine = tdMatch[matchI].split(tdMatch[1] == '|' ? '||' : /(?:\|\||!!)/);

				ps(parseInlineNowiki(tdLine.shift()));

				while (tdLine.length) {
					ll.unshift(tdMatch[1] + tdLine.pop());
				}
			} else {
				ps(parseInlineNowiki(tdMatch[matchI]));
			}

			let tc = 0;
			const td = [];

			while (remain()) {
				td.push(sh());
				if (compareLineStringOrReg('|')) {
					if (!tc) {
						// we're at the outer-most level (no nested tables), skip to td parse
						break;
					} else if (charAtPoint(1) == '}') {
						tc--;
					}
				} else if (!tc && compareLineStringOrReg('!')) {
					break;
				} else if (compareLineStringOrReg('{|')) {
					tc++;
				}
			}

			if (td.length) {
				ps(Insta.convert(td));
			}
		}

		function parsePre() {
			ps('<pre>');
			do {
				endl(parseInlineNowiki(ll[0].slice(1)) + '\n');
			} while (remain() && compareLineStringOrReg(' '));
			ps('</pre>');
		}

		function parseBlockImage() {
			ps(parseImage(sh()));
		}

		// TODO: possible bug: This always returns an empty string, so many of its variables are unused. Removing images looks intentional (see the note about image parsing at the top of this file), but the leftover parsing code can throw a TypeError, for example for [[File:A.jpg [[b|c]]]]. This function should probably be inlined: parseBlockImage() would just call sh() to skip the line, and parseInlineImages() would replace the image with an empty string.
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
					if (tag.charAt(i) == '|' && !nesting) {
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
								if (attr.length == 1) {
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

			while ((start = str.indexOf('<nowiki>', substart)) != -1) {
				html += parseInlineWiki(str.slice(lastend, start));
				start += 8;
				substart = start;
				subloop = true;
				do {
					open = str.indexOf('<nowiki>', substart);
					close = str.indexOf('</nowiki>', substart);
					if (close <= open || open == -1) {
						if (close == -1) {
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

			while ((start = str.indexOf('[[', substart)) != -1) {
				if (
					str.slice(start + 2).match(RegExp('^(Image|File|' + Insta.conf.locale.image + '):', 'i'))
				) {
					loop = true;
					substart = start;
					do {
						substart += 2;
						close = str.indexOf(']]', substart);
						open = str.indexOf('[[', substart);
						if (close <= open || open == -1) {
							if (close == -1) {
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
				i,
				li,
				o = '';
			while ((i = str.indexOf("''", li)) + 1) {
				o += str.slice(li, i);
				li = i + 2;
				if (str.charAt(i + 2) == "'") {
					li++;
					bold = !bold;
					o += bold ? '<b>' : '</b>';
				} else {
					italic = !italic;
					o += italic ? '<i>' : '</i>';
				}
			}
			return o + str.slice(li);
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
			date = f(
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
						($0, $1, $2) => f(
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
						($0, $1, $2, $3) => f(
								"<a href='?'>?</a>",
								Insta.conf.paths.articles + htmlEscapeAttr($1),
								htmlEscapeText($2) + htmlEscapeText($3)
							)
					)
					// [[/Relative links]]
					.replace(/\[\[(\/[^|]*?)\]\]/g, ($0, $1) => f(
							"<a href='?'>?</a>",
							Insta.conf.baseUrl + htmlEscapeAttr($1),
							htmlEscapeText($1)
						))
					// [[/Replaced|Relative links]]
					.replace(/\[\[(\/.*?)\|(.+?)\]\]/g, ($0, $1, $2) => f(
							"<a href='?'>?</a>",
							Insta.conf.baseUrl + htmlEscapeAttr($1),
							htmlEscapeText($2)
						))
					// [[Common links]]
					.replace(/\[\[([^[|]*?)\]\](\w*)/g, ($0, $1, $2) => f(
							"<a href='?'>?</a>",
							Insta.conf.paths.articles + htmlEscapeAttr($1),
							htmlEscapeText($1) + htmlEscapeText($2)
						))
					// [[Replaced|Links]]
					.replace(/\[\[([^[]*?)\|([^\]]+?)\]\](\w*)/g, ($0, $1, $2, $3) => f(
							"<a href='?'>?</a>",
							Insta.conf.paths.articles + htmlEscapeAttr($1),
							htmlEscapeText($2) + htmlEscapeText($3)
						))
					// [[Stripped:Namespace|Namespace]]
					.replace(/\[\[([^\]]*?:)?(.*?)( *\(.*?\))?\|\]\]/g, ($0, $1, $2, $3) => f(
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
						($0, $1, $2, $3, $4) => f(
								"<a class='external' href='?:?'>?</a>",
								htmlEscapeAttr($1),
								htmlEscapeAttr($2) + htmlEscapeAttr($3),
								htmlEscapeText($4)
							)
					)
					// TODO: possible bug: This only handles http, so links without a label like [https://example.org] aren't converted.
					.replace(/\[http:\/\/(.*?)\]/g, ($0, $1) => f("<a class='external' href='http://?'>[#]</a>", htmlEscapeAttr($1)))
					.replace(/\[(news|ftp|mailto|gopher|irc):(\/*)(.*?)\]/g, ($0, $1, $2, $3) => f(
							"<a class='external' href='?:?'>?:?</a>",
							htmlEscapeAttr($1),
							htmlEscapeAttr($2) + htmlEscapeAttr($3),
							htmlEscapeText($1),
							htmlEscapeText($2) + htmlEscapeText($3)
						))
					.replace(
						/(^| )(https?|news|ftp|mailto|gopher|irc):(\/*)([^ $]*[^.,!?;: $])/g,
						($0, $1, $2, $3, $4) => f(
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
				p = 0;
				endl(f('<h?>?</h?>?', r[1].length, parseInlineNowiki(r[2]), r[1].length, r[3]));
			} else if (compareLineStringOrReg(/^[*#:;]/)) {
				p = 0;
				parseList();
			} else if (compareLineStringOrReg(' ')) {
				p = 0;
				parsePre();
			} else if (compareLineStringOrReg('{|')) {
				p = 0;
				parseTable();
			} else if (compareLineStringOrReg(/^----+$/)) {
				p = 0;
				endl('<hr />');
			} else if (compareLineStringOrReg(Insta.BLOCK_IMAGE)) {
				p = 0;
				parseBlockImage();
			} else {
				// handle paragraphs
				if (compareLineString('')) {
					p = remain() > 1 && ll[1] === '';
					if (p) {
						endl('<p><br>');
					}
				} else {
					if (!p) {
						ps('<p>');
						p = 1;
					}
					ps(parseInlineNowiki(ll[0]) + ' ');
				}

				sh();
			}
		}

		return o;
	};

	function wiki2html(txt, baseurl) {
		Insta.conf.baseUrl = baseurl;
		return Insta.convert(txt);
	}
