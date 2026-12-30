#!/bin/sh
# Runs the browser tests side by side, one process each: tests/app.sh ["words from a test's name"]...
cd "$(dirname "$0")/.."; dir=$(mktemp -d); n=0; bad=0
[ $# -gt 0 ] || set -- "sign in" "expense on" "sale, part" "every other form" "buying from" "subscription income" "head office: comes" "a month is shared" "expenses and purchases" "one total" "light and dark" "older version" "a lost answer" "the other owner" "opens with no" "records:" "first run" "check: desktop$" "desktop dark" "check: phone$" "phone dark" "small phone" "tablet"
for name in "$@"; do n=$((n+1)); (TEST_PORT=$((4100 + n * 10)) timeout 90 node tests/app.mjs "$name" > "$dir/$n" 2>&1 || echo "FAIL  $name" >> "$dir/$n") & [ $((n % 8)) -ne 0 ] || wait; done; wait
cat "$dir"/*; ! grep -q "^FAIL" "$dir"/* || bad=1; rm -r "$dir"; exit $bad
