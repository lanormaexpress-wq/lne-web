'use strict';
// Explicit test adapter. The normal Supabase runtime does not load this module.
const { createSimulatedTransport } = require('../lib/news/simulated-transport.cjs');
module.exports = { createFixture: (seed = true) => createSimulatedTransport({ seed }) };
