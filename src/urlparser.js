// Preserve unwrapped longitudes. Reject incomplete numbers before MapLibre sees them.
function parseBounds(value) {
    if (!value) return undefined;
    const parts = value.split(',');
    if (parts.length !== 4) return undefined;
    const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
    if (!parts.every(part => decimal.test(part.trim()))) return undefined;
    const bounds = parts.map(Number);
    if (!bounds.every(Number.isFinite)) return undefined;
    const [west, south, east, north] = bounds;
    if (Math.abs(south) > 90 || Math.abs(north) > 90) return undefined;
    return [[west, south], [east, north]];
}

function urlparser(map, statemachine, options = {}) {
    // https://app-dev.openindoor.io/?source=josm
    let source = undefined;
    let layer = undefined;
    let building_id = undefined;
    let level = undefined;
    let feature_key = undefined;
    let feature_id = undefined;

    const urlParams = new URLSearchParams(window.location.search);

    source = urlParams.get('source');
    console.log('source:', source);
    if (source === 'josm') {
        source = "http://localhost:8432/openindoor.geojson";
    }

    layer = urlParams.get('layer');

    const bbox = parseBounds(urlParams.get('bbox'));

    building_id = urlParams.get('buildingId');

    level = urlParams.get('level');

    feature_key = urlParams.get('feature_key');

    feature_id = urlParams.get('feature_id');

    return {
        source,
        layer,
        bbox,
        building_id,
        level,
        feature_key,
        feature_id,
    };
}

export default urlparser;