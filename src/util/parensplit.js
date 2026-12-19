	//////////////////////////////////////////////////
	// parenSplit

	// parenSplit(str, re) should do what ECMAscript says str.split(re) does,
	// interspersing paren matches (regex capturing groups) between the split elements.
	// i.e. 'abc'.split(/(b)/)) should return ['a','b','c'], not ['a','c']

	function parenSplit(str, re) {
		if (parenSplit.isNative) {
			return str.split(re);
		}
		re = nonGlobalRegex(re);
		let s = str;
		let m = re.exec(s);
		let ret = [];
		while (m && s) {
			// without the following loop, we have
			// parenSplit('ab', /a|(b)/) != 'ab'.split(/a|(b)/)
			for (let i = 0; i < m.length; ++i) {
				if (typeof m[i] == 'undefined') {
					m[i] = '';
				}
			}
			ret.push(s.substring(0, m.index));
			ret = ret.concat(m.slice(1));
			s = s.substring(m.index + m[0].length);
			m = re.exec(s);
		}
		ret.push(s);
		return ret;
	}

	// This is false if String.split is broken, e.g. konq, IE < 10
	parenSplit.isNative = String('abc'.split(/(b)/)) === 'a,b,c';

	function nonGlobalRegex(re) {
		const s = re.toString();
		let flags = '';
		for (var j = s.length; s.charAt(j) != '/'; --j) {
			if (s.charAt(j) != 'g') {
				flags += s.charAt(j);
			}
		}
		const t = s.substring(1, j);
		return RegExp(t, flags);
	}
