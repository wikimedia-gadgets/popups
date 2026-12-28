/*
 * Javascript Diff Algorithm
 *  By John Resig (http://ejohn.org/) and [[:en:User:Lupin]]
 *
 * More Info:
 *  http://ejohn.org/projects/javascript-diff-algorithm/
 */

function delFmt(words) {
	if (!words.length) {
		return '';
	}
	return "<del class='popupDiff'>" + words.join('') + '</del>';
}

function insFmt(words) {
	if (!words.length) {
		return '';
	}
	return "<ins class='popupDiff'>" + words.join('') + '</ins>';
}

function countCrossings(targetRows, sourceRows, i, stopAtFirstCrossing) {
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
			if (stopAtFirstCrossing) {
				return true;
			}
			count++;
		}
	}
	return count;
}

function shortenDiffString(diffHtml, context) {
	const regex = /(<del[\s\S]*?<\/del>|<ins[\s\S]*?<\/ins>)/;
	const splitted = diffHtml.split(regex);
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
	const splitRegex = /([[]{2}|[\]]{2}|[{]{2,3}|[}]{2,3}|[|]|=|<|>|[*:]+|\s|\b)/;

	//  We need to split the strings oldText and newText first, and entify() the parts
	//  individually, so that the HTML entities are never cut apart. (AxelBoldt)
	let i;
	const oldWords = oldText.split(splitRegex);
	const newWords = newText.split(splitRegex);
	for (i = 0; i < oldWords.length; ++i) {
		oldWords[i] = entify(oldWords[i]);
	}
	for (i = 0; i < newWords.length; ++i) {
		newWords[i] = entify(newWords[i]);
	}

	const out = diff(oldWords, newWords);
	let html = '';
	let accumulator = []; // accumulator for prettier output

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
		accumulator.push(out.oldRows[i]);
	}
	html += delFmt(accumulator);
	accumulator = [];

	// main loop
	for (i = 0; i < out.newRows.length; ++i) {
		// output unpaired new "lines"
		while (i < out.newRows.length && !out.newRows[i].paired) {
			accumulator.push(out.newRows[i++]);
		}
		html += insFmt(accumulator);
		accumulator = [];
		if (i < out.newRows.length) {
			// this new "line" is paired with the (out.newRows[i].row)th old "line"
			html += out.newRows[i].text;
			// output unpaired old rows starting after this new line's partner
			let m = out.newRows[i].row + 1;
			while (m < out.oldRows.length && !out.oldRows[m].paired) {
				accumulator.push(out.oldRows[m++]);
			}
			html += delFmt(accumulator);
			accumulator = [];
		}
	}
	return html;
}

/**
 * Finds the positions of each row.
 *
 * @param {string[]} rows
 * @return {Map<string, number[]>}
 */
function getRowPositions(rows) {
	const positions = new Map();
	rows.forEach((row, i) => {
		if (!positions.has(row)) {
			positions.set(row, []);
		}
		positions.get(row).push(i);
	});
	return positions;
}

function diff(oldRows, newRows) {
	// pass 1: find the positions of each new row
	const newRowPositions = getRowPositions(newRows);

	// pass 2: find the positions of each old row
	const oldRowPositions = getRowPositions(oldRows);

	// pass 3: pair unique new rows and matching unique old rows
	newRowPositions.forEach((newPositions, text) => {
		const oldPositions = oldRowPositions.get(text);
		if (newPositions.length === 1 && oldPositions && oldPositions.length === 1) {
			newRows[newPositions[0]] = { text: text, row: oldPositions[0], paired: true };
			oldRows[oldPositions[0]] = { text: text, row: newPositions[0], paired: true };
		}
	});

	// pass 4: pair matching rows immediately following paired rows (not necessarily unique)
	for (let i = 0; i < newRows.length - 1; i++) {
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
	for (let i = newRows.length - 1; i > 0; i--) {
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
