// a fence line opens or closes a fenced code block; a heading or divider inside one is code, not structure
export const FENCE_LINE = /^ {0,3}(`{3,}|~{3,})/;

/**
 * Which lines of a text sit in fenced code, the fence lines themselves included. A fence closes on a line
 * of the same character, at least as long, with nothing after it; one never closed runs to the end.
 * Lines before `from` (front matter) are never fenced.
 */
export function fencedLineFlags(lines: ReadonlyArray<string>, from = 0): boolean[] {
    const flags = lines.map(() => false);
    let fence: { char: string; length: number } | undefined;
    for (let i = from; i < lines.length; i += 1) {
        const match = FENCE_LINE.exec(lines[i]);
        if (fence) {
            flags[i] = true;
            const closes = match && match[1][0] === fence.char && match[1].length >= fence.length && lines[i].slice(match[0].length).trim() === '';
            if (closes) { fence = undefined; }
        } else if (match) {
            flags[i] = true;
            fence = { char: match[1][0], length: match[1].length };
        }
    }
    return flags;
}

// an underline that turns the paragraph above it into a setext heading
const SETEXT_UNDERLINE = /^(=+|-+)[ \t]*$/;
// a heading line, after which a paragraph may begin with no blank line between
const ATX_HEADING = /^#{1,6}[ \t]/;
// a line that may be part of a plain paragraph: no indent, and not a list item, quote, ATX heading or fence
const PARAGRAPH_LINE = /^(?![ \t]|[+*-][ \t]|\d+[.)][ \t]|>|#|`{3}|~{3})\S/;

/**
 * The index of the first line of each setext heading (`Title` over `=====` or `-----`) in a text, which
 * the parser reads as a heading of depth 1 or 2. Only a paragraph that starts after a blank line, a heading or at
 * `from`, and holds nothing but plain lines counts, so a list item's lazy continuation and a thematic
 * break after a blank line are never taken for one. Fenced lines are never read.
 */
export function setextHeadingStarts(lines: ReadonlyArray<string>, fenced: ReadonlyArray<boolean>, from = 0): number[] {
    const starts: number[] = [];
    for (let underline = from + 1; underline < lines.length; underline += 1) {
        if (fenced[underline] || !SETEXT_UNDERLINE.test(lines[underline])) { continue; }
        let first = underline - 1;
        while (first >= from && !fenced[first] && PARAGRAPH_LINE.test(lines[first]) && !SETEXT_UNDERLINE.test(lines[first])) { first -= 1; }
        first += 1;
        // the paragraph must run from a blank line, a heading or the start to the line above the underline
        const opens_paragraph = first === from || lines[first - 1].trim() === '' || fenced[first - 1] || ATX_HEADING.test(lines[first - 1]);
        if (first < underline && opens_paragraph) { starts.push(first); }
    }
    return starts;
}
