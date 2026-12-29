#!/bin/sh
node --test --test-reporter=spec "$@" 2>&1 | grep -v "node:internal\|^ *at .*node_modules" 
