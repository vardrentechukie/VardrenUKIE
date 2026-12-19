import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../src/lib/csv-parse.ts";

test("parses plain, quoted and multi-line cells", () => {
  assert.deepEqual(parseCsv('a,b,c\r\n1,"x,y","he said ""hi"""\r\n"line\nbreak",,3\r\n'), [["a", "b", "c"], ["1", "x,y", 'he said "hi"'], ["line\nbreak", "", "3"]]);
});
test("detects semicolons and tabs, strips a byte order mark and skips blank lines", () => {
  assert.deepEqual(parseCsv("\uFEFFa;b\n1;2\n\n3;4"), [["a", "b"], ["1", "2"], ["3", "4"]]);
  assert.deepEqual(parseCsv("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv(""), []);
});
