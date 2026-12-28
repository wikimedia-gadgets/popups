// IE madness with encoding
// ========================
//
// suppose throughout that the page is in utf8, like wikipedia
//
// if a is an anchor DOM element and a.href should consist of
//
// http://host.name.here/wiki/foo?bar=baz
//
// then IE gives foo as "latin1-encoded" utf8; we have foo = decode_utf8(decodeURI(foo_ie))
// but IE gives bar=baz correctly as plain utf8
//
// ---------------------------------
//
// IE's xmlhttp doesn't understand utf8 urls. Have to use encodeURI here.
//
// ---------------------------------
//
// summat else

// Source: http://aktuell.de.selfhtml.org/artikel/javascript/utf8b64/utf8.htm

function getJsObj(json) {
	try {
		const jsonRet = JSON.parse(json);
		if (jsonRet.warnings) {
			for (let w = 0; w < jsonRet.warnings.length; w++) {
				if (jsonRet.warnings[w]['*']) {
					log(jsonRet.warnings[w]['*']);
				} else {
					log(jsonRet.warnings[w].warnings);
				}
			}
		} else if (jsonRet.error) {
			errlog(jsonRet.error.code + ': ' + jsonRet.error.info);
		}
		return jsonRet;
	} catch (someError) {
		errlog('Something went wrong with getJsObj, json=' + json);
		return 1;
	}
}

function anyChild(obj) {
	const children = Object.values(obj || {});
	return children.length ? children[0] : null;
}

function upcaseFirst(str) {
	if (typeof str !== typeof '' || str === '') {
		return '';
	}
	return str.charAt(0).toUpperCase() + str.slice(1);
}

function literalizeRegex(str) {
	return mw.util.escapeRegExp(str);
}

function entify(str) {
	return str.split('&')
		.join('&amp;')
		.split('<')
		.join('&lt;')
		.split('>')
		.join('&gt;')
		.split('"')
		.join('&quot;');
}

/**
 * Array filter function
 */
function removeNulls(val) {
	return val !== null;
}

function joinPath(list) {
	return list.filter(removeNulls).join('/');
}

function simplePrintf(str, subs) {
	if (!str || !subs) {
		return str;
	}
	const ret = [];
	const s = str.split(/(%s|\$[0-9]+)/);
	let i = 0;
	do {
		ret.push(s.shift());
		if (!s.length) {
			break;
		}
		const cmd = s.shift();
		if (cmd === '%s') {
			if (i < subs.length) {
				ret.push(subs[i]);
			} else {
				ret.push(cmd);
			}
			++i;
		} else {
			const j = parseInt(cmd.replace('$', ''), 10) - 1;
			if (j > -1 && j < subs.length) {
				ret.push(subs[j]);
			} else {
				ret.push(cmd);
			}
		}
	} while (s.length > 0);
	return ret.join('');
}

function isString(x) {
	return typeof x === 'string' || x instanceof String;
}

function isRegExp(x) {
	return x instanceof RegExp;
}

function isArray(x) {
	return x instanceof Array;
}

function repeatString(str, mult) {
	let ret = '';
	for (let i = 0; i < mult; ++i) {
		ret += str;
	}
	return ret;
}

function zeroFill(value, min) {
	min = min || 2;
	const str = value.toString();
	return repeatString('0', min - str.length) + str;
}

function map(f, o) {
	if (isArray(o)) {
		return mapArray(f, o);
	}
	return mapObject(f, o);
}
function mapArray(f, o) {
	const ret = [];
	for (let i = 0; i < o.length; ++i) {
		ret.push(f(o[i]));
	}
	return ret;
}
function mapObject(f, o) {
	const ret = {};
	for (const i in o) {
		ret[i] = f(o[i]);
	}
	return ret;
}

pg.escapeQuotesHTML = function (text) {
	return text
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
};

pg.unescapeQuotesHTML = function (html) {
	// From https://stackoverflow.com/a/7394787
	// This seems to be implemented correctly on all major browsers now, so we
	// don't have to make our own function.
	const txt = document.createElement('textarea');
	txt.innerHTML = html;
	return txt.value;
};

/**
 * Turns HTML into DOM nodes. Use nodePlaceholder() to put nodes that already exist into it, such as a link with a click handler.
 *
 * This is for text that decides where the nodes go, such as a translation, or a navlink string with tags that start before a link and end after it. If the nodes just go after each other, use jQuery's append() instead.
 *
 * @param {string} html
 * @param {Node[]} [nodes] The nodes that replace the placeholders
 * @return {DocumentFragment}
 */
function htmlToFragment(html, nodes) {
	const template = document.createElement('template');
	template.innerHTML = html;
	for (const placeholder of Array.from(template.content.querySelectorAll('[data-popups-node]'))) {
		placeholder.replaceWith(nodes[placeholder.dataset.popupsNode]);
	}
	return template.content;
}

/**
 * HTML that htmlToFragment() replaces with a node.
 *
 * @param {number} index The index of the node in the list of nodes
 * @return {string}
 */
function nodePlaceholder(index) {
	return '<span data-popups-node="' + index + '"></span>';
}
