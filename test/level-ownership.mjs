// Run with node --test test/level-ownership.mjs. No map, network or npm install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/controls.js', import.meta.url), 'utf8');
const start = source.indexOf('class LevelControl {');
const end = source.indexOf('class PitchToggle {', start);
assert.ok(start >= 0 && end > start);
const document = {
    createElement: () => ({ style: {}, appendChild() {}, setAttribute() {}, remove() {} })
};
const Level = runInNewContext(source.slice(start, end) + '\nLevelControl', { document });

function fixture(before = () => {}, initial = 0) {
    const c = new Level({});
    const events = [];
    const levels = [-2, 0, 4];
    c.setLevels(levels);
    c.setLevel(initial);
    c.onAdd({});
    c.set_change_level_action(function ({ level }) {
        assert.equal(this, c);
        return {
            before() {
                events.push(['before', level]);
                before(c, levels);
            },
            after() { events.push(['after', level]); }
        };
    });
    return { c, events };
}

for (const [button, target, atEnd] of [['_up', 4, '_down'], ['_down', -2, '_up']]) {
    test(button + ' visits the adjacent level and restores the opposite arrow', () => {
        const { c, events } = fixture();
        c[button].onclick();
        c[button].onclick();
        assert.equal(c.getLevel(), target);
        assert.equal(c[button].disabled, true);
        assert.equal(c[atEnd].disabled, false);
        assert.equal(c[atEnd].style.opacity, '1');
        c[atEnd].onclick();
        assert.deepEqual(events, [['before', 0], ['after', target], ['before', target], ['after', 0]]);
    });
    test(button + ' ignores a retained handler from an earlier mount', () => {
        const { c, events } = fixture();
        const stale = c[button].onclick;
        c.onRemove();
        stale();
        c.onAdd({});
        stale();
        assert.deepEqual(events, []);
        c[button].onclick();
        assert.equal(c.getLevel(), target);
    });
}

for (const [reason, change, expected = 0] of [
    ['replace list', c => c.setLevels([0])],
    ['equal new list', (c, xs) => c.setLevels([...xs])],
    ['select another floor', c => c.setLevel(-2), -2],
    ['change target in place', (_, xs) => { xs[2] = 7; }],
    ['move origin in place', (_, xs) => { xs[1] = 7; }],
    ['truncate in place', (_, xs) => { xs.length = 2; }],
    ['replace callback', c => c.set_change_level_action(() => ({ after: assert.fail }))],
    ['remove', c => c.onRemove()],
    ['remount', c => { c.onRemove(); c.onAdd({}); }]
]) {
    test('before can ' + reason + ' without a stale commit', () => {
        const { c, events } = fixture(change);
        c._up.onclick();
        assert.equal(c.getLevel(), expected);
        assert.deepEqual(events, [['before', 0]]);
    });
}

test('a nested move wins even when it chooses the original target', () => {
    let nested = false;
    const { c, events } = fixture(control => {
        if (!nested) {
            nested = true;
            control._up.onclick();
        }
    });
    c._up.onclick();
    assert.deepEqual(events, [['before', 0], ['before', 0], ['after', 4]]);
});

test('before exceptions propagate unchanged', () => {
    const failure = new Error('test');
    const { c, events } = fixture(() => { throw failure; });
    assert.throws(() => c._down.onclick(), e => e === failure);
    assert.equal(c.getLevel(), 0);
    assert.deepEqual(events, [['before', 0]]);
});

test('unknown floor and single floor remain inert', () => {
    const { c, events } = fixture(undefined, 9);
    c._up.onclick();
    c._down.onclick();
    c.setLevels([9]);
    c._up.onclick();
    c._down.onclick();
    assert.deepEqual(events, []);
});

for (const reason of ['remove', 'remount', 'replace']) {
    test('a retained Level click is inert after ' + reason, () => {
        const { c } = fixture();
        const old = c._level.onclick;
        const received = [];
        c.set_indoor_level_action(({ level }) => received.push(level));
        if (reason !== 'replace') c.onRemove();
        if (reason !== 'remove') c.onAdd({});
        c.setLevel(4);
        old();
        assert.deepEqual(received, []);
        if (reason !== 'remove') {
            c._level.onclick();
            assert.deepEqual(received, [4]);
        }
    });
}

test('the live Level button observes the latest level and listener', () => {
    const { c } = fixture();
    const received = [];
    c.set_indoor_level_action(({ level }) => received.push(['first', level]));
    const invoke = c._level.onclick;
    invoke();
    c.setLevel(-2);
    c.set_indoor_level_action(function ({ level }) {
        assert.equal(this, c);
        received.push(['second', level]);
    });
    invoke();
    assert.deepEqual(received, [['first', 0], ['second', -2]]);
});

test('Level dispatch is single-shot during removal and preserves exceptions', () => {
    const { c } = fixture();
    const error = new Error('fixture');
    const click = c._level.onclick;
    let count = 0;
    c.set_indoor_level_action(() => {
        ++count;
        c.onRemove();
        throw error;
    });
    assert.throws(click, e => e === error);
    assert.equal(count, 1);
});
