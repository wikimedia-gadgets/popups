/**
 * @file Defines the {@link Title} class, and associated crufty functions.
 *
 * <code>Title</code> deals with article titles and their various
 * forms.  {@link Stringwrapper} is the parent class of
 * <code>Title</code>, which exists simply to make things a little
 * neater.
 */

/**
 * Creates a new Stringwrapper.
 *
 * @constructor
 *
 * @class the Stringwrapper class. This base class is not really
 * useful on its own; it just wraps various common string operations.
 */
function Stringwrapper() {
	/**
	 * Wrapper for this.toString().indexOf()
	 *
	 * @param {string} x
	 * @type {number}
	 */
	this.indexOf = function (x) {
		return this.toString().indexOf(x);
	};
	/**
	 * Wrapper for this.toString().includes()
	 *
	 * @param {string} x
	 * @return {boolean}
	 */
	this.includes = function (x) {
		return this.toString().includes(x);
	};
	/**
	 * Returns this.value.
	 *
	 * @type {string}
	 */
	this.toString = function () {
		return this.value;
	};
	/**
	 * Wrapper for this.toString().slice()
	 *
	 * @param {string} x
	 * @param {string} y (optional)
	 * @type {string}
	 */
	this.slice = function (x, y) {
		if (typeof y === 'undefined') {
			return this.toString().slice(x);
		}
		return this.toString().slice(x, y);
	};
	/**
	 * Wrapper for this.toString().split()
	 *
	 * @param {string} x
	 * @type {Array}
	 */
	this.split = function (x) {
		return this.toString().split(x);
	};
	/**
	 * Wrapper for this.toString().replace()
	 *
	 * @param {string} x
	 * @param {string} y
	 * @type {string}
	 */
	this.replace = function (x, y) {
		return this.toString().replace(x, y);
	};
}

/**
 * Creates a new <code>Title</code>.
 *
 * @constructor
 *
 * @class The Title class. Holds article titles and converts them into
 * various forms. Also deals with anchors, by which we mean the bits
 * of the article URL after a # character, representing locations
 * within an article.
 *
 * @param {string} val The initial value to assign to the
 * article. This must be the canonical title (see {@link
 * Title#value}. Omit this in the constructor and use another function
 * to set the title if this is unavailable.
 */
function Title(val) {
	/**
	 * The canonical article title. This must be in UTF-8 with no
	 * entities, escaping or nasties. Also, underscores should be
	 * replaced with spaces.
	 *
	 * @type {string}
	 * @private
	 */
	this.value = null;

	/**
	 * The canonical form of the anchor. This should be exactly as
	 * it appears in the URL, i.e. with the .C3.0A bits in.
	 *
	 * @type {string}
	 */
	this.anchor = '';

	this.setUtf(val);
}
Title.prototype = new Stringwrapper();
/**
 * Returns the canonical representation of the article title, optionally without anchor.
 * FIXME: Decide specs for anchor
 *
 * @param {boolean} omitAnchor
 * @return {string} The article title and the anchor.
 */
Title.prototype.toString = function (omitAnchor) {
	return this.value + (!omitAnchor && this.anchor ? '#' + this.anchorString() : '');
};
Title.prototype.anchorString = function () {
	if (!this.anchor) {
		return '';
	}
	const split = this.anchor.split(/((?:[.][0-9A-F]{2})+)/);
	const len = split.length;
	let value;
	for (let j = 1; j < len; j += 2) {
		// FIXME s/decodeURI/decodeURIComponent/g ?
		value = split[j].split('.').join('%');
		try {
			value = decodeURIComponent(value);
		} catch (e) {
			// cannot decode
		}
		split[j] = value.split('_').join(' ');
	}
	return split.join('');
};
Title.prototype.urlAnchor = function () {
	// TODO: possible bug: This is a string instead of a regular expression, so it never matches and the anchor is never converted. If the anchor still has percent-encoding in it, such as "100%25_cotton", its percent signs get encoded a second time ("100%2525_cotton"), and the link doesn't jump to the section.
	const split = this.anchor.split('/((?:[%][0-9A-F]{2})+)/');
	const len = split.length;
	for (let j = 1; j < len; j += 2) {
		split[j] = split[j].split('%').join('.');
	}
	return split.join('');
};
Title.prototype.anchorFromUtf = function (str) {
	this.anchor = encodeURIComponent(str.split(' ').join('_'))
		.split('%3A')
		.join(':')
		.split("'")
		.join('%27')
		.split('%')
		.join('.');
};
Title.fromURL = function (url) {
	return new Title().fromURL(url);
};
Title.prototype.fromURL = function (url) {
	if (typeof url !== 'string') {
		this.value = null;
		return this;
	}

	// NOTE : playing with decodeURI, encodeURI, escape, unescape,
	// we seem to be able to replicate the IE borked encoding

	// IE doesn't do this new-fangled utf-8 thing.
	// and it's worse than that.
	// IE seems to treat the query string differently to the rest of the url
	// the query is treated as bona-fide utf8, but the first bit of the url is pissed around with

	// we fix up & for all browsers, just in case.
	const splitted = url.split('?');
	splitted[0] = splitted[0].split('&').join('%26');

	url = splitted.join('?');

	const contribs = pg.re.contribs.exec(url);
	if (contribs) {
		if (contribs[1] === 'title=') {
			contribs[3] = contribs[3].split('+').join(' ');
		}
		const userTitle = new Title(contribs[3]);
		this.setUtf(
			this.decodeNasties(
				mw.config.get('wgFormattedNamespaces')[pg.nsUserId] + ':' + userTitle.stripNamespace()
			)
		);
		return this;
	}

	const email = pg.re.email.exec(url);
	if (email) {
		this.setUtf(
			this.decodeNasties(
				mw.config.get('wgFormattedNamespaces')[pg.nsUserId] +
					':' +
					new Title(email[3]).stripNamespace()
			)
		);
		return this;
	}

	const backlinks = pg.re.backlinks.exec(url);
	if (backlinks) {
		this.setUtf(this.decodeNasties(new Title(backlinks[3])));
		return this;
	}

	// A dummy title object for a Special:Diff link.
	const specialdiff = pg.re.specialdiff.exec(url);
	if (specialdiff) {
		this.setUtf(
			this.decodeNasties(
				new Title(mw.config.get('wgFormattedNamespaces')[pg.nsSpecialId] + ':Diff')
			)
		);
		return this;
	}

	// no more special cases to check --
	// hopefully it's not a disguised user-related or specially treated special page
	// Includes references
	const m = pg.re.main.exec(url);
	if (m === null) {
		this.value = null;
	} else {
		const fromBotInterface = /[?](.+[&])?title=/.test(url);
		if (fromBotInterface) {
			m[2] = m[2].split('+').join('_');
		}
		const extracted = m[2] + (m[3] ? '#' + m[3] : '');
		if (pg.flag.isSafari && /%25[0-9A-Fa-f]{2}/.test(extracted)) {
			// Fix Safari issue
			// Safari sometimes encodes % as %25 in UTF-8 encoded strings like %E5%A3 -> %25E5%25A3.
			this.setUtf(decodeURIComponent(unescape(extracted)));
		} else {
			this.setUtf(this.decodeNasties(extracted));
		}
	}
	return this;
};
Title.prototype.decodeNasties = function (txt) {
	// myDecodeURI uses decodeExtras, which removes _,
	// thus ruining citations previews, which are formated as "cite_note-1"
	try {
		// Don't decode the result again, because titles can contain a percent sign, such as "100% Wolf".
		return this.decodeEscapes(txt).replace(/[_ ]*$/, '');
	} catch (e) {
		return txt; // cannot decode
	}
};
/**
 * Decode valid %-encodings, and leave any other percent signs as they are
 */
Title.prototype.decodeEscapes = function (txt) {
	const split = txt.split(/((?:[%][0-9A-Fa-f]{2})+)/);
	for (let i = 1; i < split.length; i = i + 2) {
		split[i] = decodeURIComponent(split[i]);
	}
	return split.join('');
};
Title.fromAnchor = function (anchor) {
	return new Title().fromAnchor(anchor);
};
Title.prototype.fromAnchor = function (anchor) {
	if (!anchor) {
		this.value = null;
		return this;
	}
	return this.fromURL(anchor.href);
};
Title.fromWikiText = function (txt) {
	return new Title().fromWikiText(txt);
};
Title.prototype.fromWikiText = function (txt) {
	// FIXME - testing needed
	txt = myDecodeURI(txt);
	this.setUtf(txt);
	return this;
};
Title.prototype.hintValue = function () {
	if (!this.value) {
		return '';
	}
	return safeDecodeURI(this.value);
};
Title.prototype.toUserName = function (withNs) {
	if (this.namespaceId() !== pg.nsUserId && this.namespaceId() !== pg.nsUsertalkId) {
		this.value = null;
		return;
	}
	this.value =
		(withNs ? mw.config.get('wgFormattedNamespaces')[pg.nsUserId] + ':' : '') +
		this.stripNamespace().split('/')[0];
};
Title.prototype.userName = function (withNs) {
	const t = new Title(this.value);
	t.toUserName(withNs);
	if (t.value) {
		return t;
	}
	return null;
};
Title.prototype.toTalkPage = function () {
	// convert article to a talk page, or if we can't, return null
	// In other words: return null if this ALREADY IS a talk page
	// and return the corresponding talk page otherwise
	//
	// Per https://www.mediawiki.org/wiki/Manual:Namespace#Subject_and_talk_namespaces
	// * All discussion namespaces have odd-integer indices
	// * The discussion namespace index for a specific namespace with index n is n + 1
	if (this.value === null) {
		return null;
	}

	const namespaceId = this.namespaceId();
	if (namespaceId >= 0 && namespaceId % 2 === 0) {
		// non-special and subject namespace
		const localizedNamespace = mw.config.get('wgFormattedNamespaces')[namespaceId + 1];
		if (typeof localizedNamespace !== 'undefined') {
			if (localizedNamespace === '') {
				this.value = this.stripNamespace();
			} else {
				this.value = localizedNamespace + ':' + this.stripNamespace();
			}
			return this.value;
		}
	}

	this.value = null;
	return null;
};
/**
 * Return canonical, localized namespace
 */
Title.prototype.namespace = function () {
	return mw.config.get('wgFormattedNamespaces')[this.namespaceId()];
};
Title.prototype.namespaceId = function () {
	const colonPos = this.value.indexOf(':');
	if (colonPos < 0) {
		return 0;
	} // mainspace
	const namespaceId =
		mw.config.get('wgNamespaceIds')[
			this.value.slice(0, colonPos).split(' ').join('_').toLowerCase()
		];
	if (typeof namespaceId === 'undefined') {
		return 0;
	} // mainspace
	return namespaceId;
};
Title.prototype.talkPage = function () {
	const t = new Title(this.value);
	t.toTalkPage();
	if (t.value) {
		return t;
	}
	return null;
};
Title.prototype.isTalkPage = function () {
	if (this.talkPage() === null) {
		return true;
	}
	return false;
};
Title.prototype.toArticleFromTalkPage = function () {
	// largely copy/paste from toTalkPage above.
	if (this.value === null) {
		return null;
	}

	const namespaceId = this.namespaceId();
	if (namespaceId >= 0 && namespaceId % 2 === 1) {
		// non-special and talk namespace
		const localizedNamespace = mw.config.get('wgFormattedNamespaces')[namespaceId - 1];
		if (typeof localizedNamespace !== 'undefined') {
			if (localizedNamespace === '') {
				this.value = this.stripNamespace();
			} else {
				this.value = localizedNamespace + ':' + this.stripNamespace();
			}
			return this.value;
		}
	}

	this.value = null;
	return null;
};
Title.prototype.articleFromTalkPage = function () {
	const t = new Title(this.value);
	t.toArticleFromTalkPage();
	if (t.value) {
		return t;
	}
	return null;
};
Title.prototype.articleFromTalkOrArticle = function () {
	const t = new Title(this.value);
	if (t.toArticleFromTalkPage()) {
		return t;
	}
	return this;
};
Title.prototype.isIpUser = function () {
	return pg.re.ipUser.test(this.userName());
};
Title.prototype.stripNamespace = function () {
	// returns a string, not a Title
	const colonPos = this.value.indexOf(':');
	if (colonPos < 0) {
		return this.value;
	}
	const namespaceId = this.namespaceId();
	if (namespaceId === pg.nsMainspaceId) {
		return this.value;
	}
	return this.value.slice(colonPos + 1);
};
Title.prototype.setUtf = function (value) {
	if (!value) {
		this.value = '';
		return;
	}
	const anch = value.indexOf('#');
	if (anch < 0) {
		this.value = value.split('_').join(' ');
		this.anchor = '';
		return;
	}
	this.value = value.slice(0, anch).split('_').join(' ');
	this.anchor = value.slice(anch + 1);
	this.ns = null; // wait until namespace() is called
};
Title.prototype.append = function (x) {
	this.setUtf(this.value + x);
};
Title.prototype.urlString = function (x) {
	if (!x) {
		x = {};
	}
	let url = this.toString(true);
	if (!x.omitAnchor && this.anchor) {
		url += '#' + this.urlAnchor();
	}
	if (!x.keepSpaces) {
		url = url.split(' ').join('_');
	}
	return encodeURI(url).split('&').join('%26').split('?').join('%3F').split('+').join('%2B');
};
Title.prototype.removeAnchor = function () {
	return new Title(this.toString(true));
};
Title.prototype.toUrl = function () {
	return pg.wiki.titlebase + this.urlString();
};

function parseParams(url) {
	const specialDiff = pg.re.specialdiff.exec(url);
	if (specialDiff) {
		const split = specialDiff[1].split('/');
		if (split.length === 1) {
			return { oldid: split[0], diff: 'prev' };
		} else if (split.length === 2) {
			return { oldid: split[0], diff: split[1] };
		}
	}

	const ret = {};
	if (!url.includes('?')) {
		return ret;
	}
	url = url.split('#')[0];
	const queryString = url.split('?').slice(1).join();
	const pairs = queryString.split('&');
	for (let i = 0; i < pairs.length; ++i) {
		const pair = pairs[i].split('=');
		pair.push(null);
		ret[pair[0]] = pair[1];
	}
	// Diff revision with no oldid is interpreted as a diff to the previous revision by MediaWiki
	if (ret.diff && typeof ret.oldid === 'undefined') {
		ret.oldid = 'prev';
	}
	// Documentation seems to say something different, but oldid can also accept prev/next, and
	// Echo is emitting such URLs. Simple fixup during parameter decoding:
	if (ret.oldid && (ret.oldid === 'prev' || ret.oldid === 'next' || ret.oldid === 'cur')) {
		const helper = ret.diff;
		ret.diff = ret.oldid;
		ret.oldid = helper;
	}
	return ret;
}

// (a) myDecodeURI (first standard decodeURI, then pg.re.urlNoPopup)
// (b) change spaces to underscores
// (c) encodeURI (just the straight one, no pg.re.urlNoPopup)

function myDecodeURI(str) {
	let ret;
	// FIXME decodeURIComponent??
	try {
		ret = decodeURI(str.toString());
	} catch (summat) {
		return str;
	}
	for (let i = 0; i < pg.misc.decodeExtras.length; ++i) {
		const from = pg.misc.decodeExtras[i].from;
		const to = pg.misc.decodeExtras[i].to;
		ret = ret.split(from).join(to);
	}
	return ret;
}

function safeDecodeURI(str) {
	const ret = myDecodeURI(str);
	return ret || str;
}

////////////
// CHECKS //
////////////

function isDisambig(data, article) {
	if (!getValueOf('popupAllDabsStubs') && article.namespace()) {
		return false;
	}
	return !article.isTalkPage() && pg.re.disambig.test(data);
}

function stubCount(data, article) {
	if (!getValueOf('popupAllDabsStubs') && article.namespace()) {
		return false;
	}
	let sectStub = 0;
	let realStub = 0;
	if (pg.re.stub.test(data)) {
		const parts = data.split(pg.re.stub);
		for (let i = 1; i < parts.length; i = i + 2) {
			if (parts[i]) {
				++sectStub;
			} else {
				++realStub;
			}
		}
	}
	return { real: realStub, sect: sectStub };
}

function isValidImageName(str) {
	// extend as needed...
	return !str.includes('{');
}

function isInStrippableNamespace(article) {
	// Does the namespace allow subpages
	// Note, would be better if we had access to wgNamespacesWithSubpages
	return article.namespaceId() !== 0;
}

function isInMainNamespace(article) {
	return article.namespaceId() === 0;
}

/**
 * Splits a title like "Template:Foo/doc" into its template ("Template:Foo") and subpage ("doc"). The base is null if the page isn't a template, or is some other kind of subpage.
 */
function splitTemplateTitle(article) {
	const title = article.toString(true);
	const match = /^(.+)\/(sandbox|testcases|doc)$/.exec(title);
	if (article.namespaceId() !== pg.nsTemplateId || (!match && title.includes('/'))) {
		return { base: null, subpage: null };
	}
	return match ? { base: match[1], subpage: match[2] } : { base: title, subpage: null };
}

function anchorContainsImage(anchor) {
	// iterate over children of anchor a
	// see if any are images
	if (anchor === null) {
		return false;
	}
	const kids = anchor.childNodes;
	for (let i = 0; i < kids.length; ++i) {
		if (kids[i].nodeName === 'IMG') {
			return true;
		}
	}
	return false;
}
function isPopupLink(anchor) {
	if (!(anchor instanceof HTMLAnchorElement)) {
		return false;
	}
	// NB for performance reasons, TOC links generally return true
	// they should be stripped out later

	if (!markNopopupSpanLinks.done) {
		markNopopupSpanLinks();
	}
	if (anchor.inNopopupSpan) {
		return false;
	}

	// FIXME is this faster inline?
	if (anchor.onmousedown || anchor.getAttribute('nopopup')) {
		return false;
	}
	// Links that act as buttons, such as DiscussionTools' "subscribe" links, don't lead to a page to preview.
	if (anchor.getAttribute('role') === 'button') {
		return false;
	}
	if (isDiscussionToolsCommentLink(anchor)) {
		return false;
	}
	const href = anchor.href;
	if (href === document.location.href + '#') {
		return false;
	}
	if (!pg.re.basenames.test(href)) {
		return false;
	}
	if (!pg.re.urlNoPopup.test(href)) {
		return true;
	}
	return (
		(pg.re.email.test(href) ||
			pg.re.contribs.test(href) ||
			pg.re.backlinks.test(href) ||
			pg.re.specialdiff.test(href)) &&
		!href.includes('&limit=')
	);
}

/**
 * Checks if a link goes to a comment or a thread on a talk page, such as a DiscussionTools timestamp link or a "latest comment" link. Their anchors are not sections, so the preview would show the top of the talk page.
 *
 * DiscussionTools makes these anchors from "c-" or "h-", a username or heading, and a timestamp such as 20240130130500.
 *
 * @param {HTMLAnchorElement} anchor
 * @return {boolean}
 */
function isDiscussionToolsCommentLink(anchor) {
	if (anchor.classList.contains('ext-discussiontools-init-timestamplink')) {
		return true;
	}
	return /^#[ch]-.*\d{14}/.test(anchor.hash);
}

function markNopopupSpanLinks() {
	if (!getValueOf('popupOnlyArticleLinks')) {
		fixVectorMenuPopups();
	}

	const nopopupElements = $('.nopopups').toArray();
	for (let i = 0; i < nopopupElements.length; ++i) {
		const anchors = nopopupElements[i].getElementsByTagName('a');
		for (let j = 0; j < anchors.length; ++j) {
			anchors[j].inNopopupSpan = true;
		}
	}

	markNopopupSpanLinks.done = true;
}

function fixVectorMenuPopups() {
	$('nav.vector-menu h3').first().find('a').first().prop('inNopopupSpan', true);
}
