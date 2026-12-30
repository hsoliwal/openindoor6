// Node 22+. Load the repository's ES module without changing its package type.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const source = await readFile(new URL("../src/urlparser.js", import.meta.url), "utf8");
const body = source.replace("export default urlparser;", "urlparser;");
function parse(search) {
    return runInNewContext(body, {
        URLSearchParams, window: { location: { search } }, console: { log() {} }
    })();
}

for (const value of [
    undefined, "", "1,2", "1,2,3", "1,2,3,4,5", "1, ,3,4", "0,1,2,",
    "1,2,3,4m", "1,2,3,NaN", "1,2,3,Infinity", "1e500,2,3,4",
    "0xa,2,3,4", "1e,2,3,4", "1,-91,3,4", "1,2,3,91"
]) {
    test("ignores invalid bbox " + String(value), () => {
        const search = new URLSearchParams({ buildingId: "west", level: "0" });
        if (value !== undefined) search.set("bbox", value);
        const result = parse("?" + search);
        assert.equal(result.bbox, undefined);
        assert.equal(result.level, "0");
        assert.equal(result.building_id, "west");
    });
}

for (const [value, expected] of [
    ["0,0,1,1", [[0, 0], [1, 1]]],
    [" -1.5, .25,3e1,4. ", [[-1.5, .25], [30, 4]]],
    ["170,-90,-170,90", [[170, -90], [-170, 90]]],
    ["-190,-5,190,5", [[-190, -5], [190, 5]]],
    ["+1,2,3.0,4", [[1, 2], [3, 4]]]
]) {
    test("preserves bbox " + value, () => {
        const result = parse("?bbox=" + encodeURIComponent(value));
        assert.deepEqual(structuredClone(result.bbox), expected);
    });
}
