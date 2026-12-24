#!/usr/bin/env bash
cd /tmp/relay-review/live-rings
node idle.mjs sample-heavy 3 both,workout 2>&1 | grep "main thread"
