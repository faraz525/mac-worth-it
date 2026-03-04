#!/usr/bin/env node
'use strict';

const os = require('os');

if (os.platform() !== 'darwin') {
  console.error('mac-worth-it only works on macOS. Sorry!');
  process.exit(1);
}

require('./server.js');
