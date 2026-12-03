# Integration verification

Use a clean directory and a Node version supported by Harness. The fixture serves two synthetic models through the ordinary LLM plugin contract and makes no provider calls.

```sh
root="$PWD"
scratch="$(mktemp -d)"
mkdir -p "$scratch/home" "$scratch/tmp" "$scratch/workspace"
npm ci
npm run check
archive=$(npm pack --silent --pack-destination "$scratch")
npm install --prefix "$scratch/runtime" --ignore-scripts @deepseek-ai/dsh@0.2.3-alpha.3
cp test/mock-provider.mjs "$scratch/runtime/mock-provider.mjs"

export HOME="$scratch/home" DSH_HOME="$scratch/profile" TMPDIR="$scratch/tmp" DSH_TELEMETRY_DISABLED=1
dsh="$scratch/runtime/node_modules/.bin/dsh"
"$dsh" plugin --profile web add "$scratch/$archive"

sed -e "s@__FIXTURE__@$scratch/runtime/mock-provider.mjs@" -e "s@__WORKSPACE__@$scratch/workspace@" "$root/test/web.patch.yml" > "$scratch/web.patch.yml"
"$dsh" web --patch "$scratch/web.patch.yml" --no-open --host 127.0.0.1 --port 0 > "$scratch/web.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
until grep -q 'dsh web:' "$scratch/web.log"; do kill -0 "$pid" || exit 1; sleep 1; done
npm run test:browser -- "$scratch/web.log" "<path to Chromium>" "$scratch/evidence"
```

The Web log contains a one-time local launch URL. Keep it private.
