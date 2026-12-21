	/*
	 * Javascript Diff Algorithm
	 *  By John Resig (http://ejohn.org/) and [[:en:User:Lupin]]
	 *
	 * More Info:
	 *  http://ejohn.org/projects/javascript-diff-algorithm/
	 */

	function delFmt(x) {
		if (!x.length) {
			return '';
		}
		return "<del class='popupDiff'>" + x.join('') + '</del>';
	}

	function insFmt(x) {
		if (!x.length) {
			return '';
		}
		return "<ins class='popupDiff'>" + x.join('') + '</ins>';
	}

	function countCrossings(targetRows, sourceRows, i, eject) {
		// count the crossings on the edge starting at b[i]
		if (!sourceRows[i].row && sourceRows[i].row !== 0) {
			return -1;
		}
		let count = 0;
		for (let j = 0; j < targetRows.length; ++j) {
			if (!targetRows[j].row && targetRows[j].row !== 0) {
				continue;
			}
			if ((j - sourceRows[i].row) * (i - targetRows[j].row) > 0) {
				if (eject) {
					return true;
				}
				count++;
			}
		}
		return count;
	}

	function shortenDiffString(str, context) {
		const re = /(<del[\s\S]*?<\/del>|<ins[\s\S]*?<\/ins>)/;
		const splitted = str.split(re);
		let ret = [''];
		for (let i = 0; i < splitted.length; i += 2) {
			if (splitted[i].length < 2 * context) {
				ret[ret.length - 1] += splitted[i];
				if (i + 1 < splitted.length) {
					ret[ret.length - 1] += splitted[i + 1];
				}
				continue;
			} else {
				if (i > 0) {
					ret[ret.length - 1] += splitted[i].slice(0, context);
				}
				if (i + 1 < splitted.length) {
					ret.push(splitted[i].slice(splitted[i].length - context) + splitted[i + 1]);
				}
			}
		}
		while (ret.length > 0 && !ret[0]) {
			ret = ret.slice(1);
		}
		return ret;
	}

	function diffString(oldText, newText) {
		const splitRe = /([[]{2}|[\]]{2}|[{]{2,3}|[}]{2,3}|[|]|=|<|>|[*:]+|\s|\b)/;

		//  We need to split the strings oldText and newText first, and entify() the parts
		//  individually, so that the HTML entities are never cut apart. (AxelBoldt)
		let i;
		const oldWords = oldText.split(splitRe);
		const newWords = newText.split(splitRe);
		for (i = 0; i < oldWords.length; ++i) {
			oldWords[i] = entify(oldWords[i]);
		}
		for (i = 0; i < newWords.length; ++i) {
			newWords[i] = entify(newWords[i]);
		}

		const out = diff(oldWords, newWords);
		let str = '';
		let acc = []; // accumulator for prettier output

		// crossing pairings -- eg 'A B' vs 'B A' -- cause problems, so let's iron them out
		// this doesn't always do things optimally but it should be fast enough
		let maxOutputPair = 0;
		for (i = 0; i < out.newRows.length; ++i) {
			if (out.newRows[i].paired) {
				if (maxOutputPair > out.newRows[i].row) {
					// tangle - delete pairing
					out.oldRows[out.newRows[i].row] = out.oldRows[out.newRows[i].row].text;
					out.newRows[i] = out.newRows[i].text;
				}
				if (maxOutputPair < out.newRows[i].row) {
					maxOutputPair = out.newRows[i].row;
				}
			}
		}

		// output the stuff preceding the first paired old line
		for (i = 0; i < out.oldRows.length && !out.oldRows[i].paired; ++i) {
			acc.push(out.oldRows[i]);
		}
		str += delFmt(acc);
		acc = [];

		// main loop
		for (i = 0; i < out.newRows.length; ++i) {
			// output unpaired new "lines"
			while (i < out.newRows.length && !out.newRows[i].paired) {
				acc.push(out.newRows[i++]);
			}
			str += insFmt(acc);
			acc = [];
			if (i < out.newRows.length) {
				// this new "line" is paired with the (out.newRows[i].row)th old "line"
				str += out.newRows[i].text;
				// output unpaired old rows starting after this new line's partner
				let m = out.newRows[i].row + 1;
				while (m < out.oldRows.length && !out.oldRows[m].paired) {
					acc.push(out.oldRows[m++]);
				}
				str += delFmt(acc);
				acc = [];
			}
		}
		return str;
	}

	// see http://developer.mozilla.org/en/docs/Core_JavaScript_1.5_Reference:Global_Objects:Object
	// FIXME: use obj.hasOwnProperty instead of this kludge!
	const jsReservedProperties = RegExp(
		'^(constructor|prototype|__((define|lookup)[GS]etter)__' +
			'|eval|hasOwnProperty|propertyIsEnumerable' +
			'|to(Source|String|LocaleString)|(un)?watch|valueOf)$'
	);

	function diffBugAlert(word) {
		if (!diffBugAlert.list[word]) {
			diffBugAlert.list[word] = 1;
			alert('Bad word: ' + word + '\n\nPlease report this bug.');
		}
	}

	diffBugAlert.list = {};

	function makeDiffHashtable(src) {
		const ret = {};
		for (let i = 0; i < src.length; i++) {
			if (jsReservedProperties.test(src[i])) {
				src[i] += '<!-- -->';
			}
			if (!ret[src[i]]) {
				ret[src[i]] = [];
			}
			try {
				ret[src[i]].push(i);
			} catch (err) {
				diffBugAlert(src[i]);
			}
		}
		return ret;
	}

	function diff(oldRows, newRows) {
		// pass 1: make hashtable newRowPositions with new rows as keys
		const newRowPositions = makeDiffHashtable(newRows);

		// pass 2: make hashtable oldRowPositions with old rows as keys
		const oldRowPositions = makeDiffHashtable(oldRows);

		// pass 3: pair unique new rows and matching unique old rows
		let i;
		for (i in newRowPositions) {
			if (newRowPositions[i].length === 1 && oldRowPositions[i] && oldRowPositions[i].length === 1) {
				newRows[newRowPositions[i][0]] = { text: newRows[newRowPositions[i][0]], row: oldRowPositions[i][0], paired: true };
				oldRows[oldRowPositions[i][0]] = { text: oldRows[oldRowPositions[i][0]], row: newRowPositions[i][0], paired: true };
			}
		}

		// pass 4: pair matching rows immediately following paired rows (not necessarily unique)
		for (i = 0; i < newRows.length - 1; i++) {
			if (
				newRows[i].paired &&
				!newRows[i + 1].paired &&
				(newRows[i].row + 1) < oldRows.length &&
				!oldRows[newRows[i].row + 1].paired &&
				newRows[i + 1] === oldRows[newRows[i].row + 1]
			) {
				newRows[i + 1] = { text: newRows[i + 1], row: newRows[i].row + 1, paired: true };
				oldRows[newRows[i].row + 1] = { text: oldRows[newRows[i].row + 1], row: i + 1, paired: true };
			}
		}

		// pass 5: pair matching rows immediately preceding paired rows (not necessarily unique)
		for (i = newRows.length - 1; i > 0; i--) {
			if (
				newRows[i].paired &&
				!newRows[i - 1].paired &&
				newRows[i].row > 0 &&
				!oldRows[newRows[i].row - 1].paired &&
				newRows[i - 1] === oldRows[newRows[i].row - 1]
			) {
				newRows[i - 1] = { text: newRows[i - 1], row: newRows[i].row - 1, paired: true };
				oldRows[newRows[i].row - 1] = { text: oldRows[newRows[i].row - 1], row: i - 1, paired: true };
			}
		}

		return { oldRows: oldRows, newRows: newRows };
	}
