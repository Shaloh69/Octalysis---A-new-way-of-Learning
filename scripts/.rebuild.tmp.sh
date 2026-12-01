#!/usr/bin/env bash
# scratch: rebuild one app and restart its preview on its port. usage: .rebuild.tmp.sh web|console
set -u
cd "$(dirname "$0")/.."
app="$1"
if [ "$app" = "web" ]; then port=5185; else port=5186; fi
pid=$(netstat -ano | grep ":$port " | grep LISTENING | head -1 | awk '{print $NF}')
if [ -n "${pid:-}" ]; then taskkill //T //F //PID "$pid" > /dev/null 2>&1; fi
sleep 1
(cd "apps/$app" && pnpm build 2>&1 | grep -E "built in|error TS|Error" )
(cd "apps/$app" && nohup npx vite preview --port "$port" --host localhost > "/tmp/preview-$app.log" 2>&1 &)
sleep 4
echo "$app preview: $(curl -s -m 5 -o /dev/null -w '%{http_code}' http://localhost:$port/) title: $(curl -s -m 5 http://localhost:$port/ | grep -o '<title>[^<]*')"
