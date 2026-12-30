// Run with Node 24 and the three pinned files in docs/fps-touch-pan.md.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import Fps from '../src/module/fps.js';

function fixture(file, sha256) {
    const url = pathToFileURL(resolve(process.env.FPS_FIXTURES || '.', file));
    assert.equal(createHash('sha256').update(readFileSync(url)).digest('hex'), sha256, file);
    return url.href;
}

const pan = fixture('touch_pan.ts', 'fb019d6cd74e1cbd920c2563b25a8c74b811e2cc426c14919685f2afbfa172ee');
const util = fixture('handler_util.ts', 'c0e7f4bbcd2bc29f2b2a60b14071902a130218c76c38e0f2900a494392971bfa');
const point = fixture('point.cjs', '423efac21e9763a30db2bc639de995c5bc2596f829f1306c2b87f26aaccabc59');
const { default: Point } = await import(point);
// MapLibre 2.1.6 uses bundler-style imports. Resolve them only for these two modules.
const hooks = registerHooks({
    resolve(specifier, context, next) {
        if (context.parentURL === pan || context.parentURL === util) {
            if (specifier === '@mapbox/point-geometry') return next(point, context);
            if (specifier === './handler_util') return next(util, context);
        }
        return next(specifier, context);
    }
});
let TouchPan;
try { ({ default: TouchPan } = await import(pan)); }
finally { hooks.deregister(); }

function start() {
    const touch = new TouchPan({ clickTolerance: 3 });
    const trace = [];
    let moveEnd;
    const map = {
        dragRotate: { _mousePitch: {}, _mouseRotate: {} },
        dragPan: { _mousePan: {}, _touchPan: touch },
        scrollZoom: {}, touchZoomRotate: { _touchZoom: {} },
        doubleClickZoom: { _clickZoom: {}, _tapZoom: {} },
        transform: {}, setMinPitch() {},
        on(event, listener) { assert.equal(event, 'moveend'); moveEnd = listener; },
        _update() { trace.push('update'); }
    };
    new Fps(map);
    moveEnd({ oid_event: 'flytoend_fps' });
    trace.length = 0;
    map.getCameraPosition = () => { trace.push('read'); return { lng: 0, lat: 0 }; };
    map.setCameraPosition = position => trace.push(position);
    map.getBearing = () => 0;
    map.getPitch = () => 80;
    const event = { preventDefault() { trace.push('prevent'); } };
    const finger = { identifier: 1 };
    touch.touchstart(event, [new Point(0, 0)], [finger]);
    const move = (x, y = 0, id = 1) => touch.touchmove(event, [new Point(x, y)], [{ identifier: id }]);
    return { move, touch, trace, moveEnd };
}

test('stationary finger leaves the camera alone', () => {
    const { move, trace } = start();
    move(0);
    assert.deepEqual(trace, ['prevent']);
});

test('a new finger has no previous position', () => {
    const { move, trace } = start();
    move(8, 0, 2);
    assert.deepEqual(trace, ['prevent']);
});

test('movement below tolerance still contributes to the next accepted delta', () => {
    const { move, trace } = start();
    move(1);
    assert.deepEqual(trace, ['prevent']);
    move(3);
    assert.deepEqual(trace, ['prevent', 'prevent', 'read',
        { lng: -2e-7, lat: 0, altitude: 1.7, pitch: 80 }, 'update']);
});

test('a normal drag updates the camera once', () => {
    const { move, trace } = start();
    move(4, 2);
    assert.deepEqual(trace, ['prevent', 'read',
        { lng: -4e-7, lat: 1e-6, altitude: 1.7, pitch: 80 }, 'update']);
});

test('inactive and empty touches are ignored before default prevention', () => {
    const { move, trace, touch } = start();
    touch.touchmove({}, [], []);
    touch.touchcancel();
    move(4);
    assert.deepEqual(trace, []);
});

test('switching back to GIS restores the original MapLibre handler', () => {
    const { touch, moveEnd } = start();
    moveEnd({ oid_event: 'flytoend_gis' });
    assert.equal(touch.touchmove, TouchPan.prototype.touchmove);
});

test('unexpected provider failures remain observable', () => {
    const { touch, move, trace } = start();
    const failure = new Error('provider failed');
    touch._calculateTransform = () => { throw failure; };
    assert.throws(() => move(4), err => err === failure);
    assert.deepEqual(trace, ['prevent']);
});
