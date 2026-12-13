#!/usr/bin/env bash
# 复用账本服务，以独立目录、进程和 cookie 路径隔离积分簿。
set -euo pipefail
APP=$(cd "$(dirname "$0")/.." && pwd)
RUN_USER="${SUDO_USER:-root}"
PRIVATE=/opt/lhc-scorebook-private
[[ $EUID -eq 0 ]] || { echo '请使用 sudo 运行'; exit 1; }
install -d -m 700 -o "$RUN_USER" "$PRIVATE"
if [[ ! -f $PRIVATE/pin.json ]]; then
  PIN="${LHC_SCOREBOOK_PIN:-}"
  if [[ -z $PIN && -t 0 ]]; then read -r -s -p '设置积分簿的 6 位验证码：' PIN; echo; fi
  [[ $PIN =~ ^[0-9]{6}$ ]] || { echo '首次部署需要 LHC_SCOREBOOK_PIN 或交互输入'; exit 1; }
  printf '%s' "$PIN" | sudo -u "$RUN_USER" python3 "$APP/server/ledger.py" --storage "$PRIVATE" --init-pin
  unset PIN
fi
cat > /etc/systemd/system/lhc-scorebook.service <<UNIT
[Unit]
Description=LHC scorebook
After=network.target

[Service]
Type=simple
User=$RUN_USER
WorkingDirectory=$APP
ExecStart=/usr/bin/python3 $APP/server/ledger.py --storage $PRIVATE --port 8766 --draws /opt/lhc-data/draws.json
Restart=on-failure
RestartSec=3
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$PRIVATE

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now lhc-scorebook
systemctl restart lhc-scorebook
for attempt in 1 2 3 4 5; do
  if [[ $(curl --max-time 2 -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8766/api/ledger/records || true) == 401 ]]; then exit 0; fi
  sleep 1
done
echo '积分簿服务启动失败'
exit 1
