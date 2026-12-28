# Aktualizace na skutečném Androidu: stará verze musí jedním ťuknutím přejít na vydanou.
mkdir -p snimky; P=cz.ukolix.app
ui() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml; }
texts() { ui | grep -oE '(text|content-desc)="[^"]+"' | cut -d'"' -f2 | tr '\n' '|' | cut -c1-700; echo; }
tap() { local b; b=$(ui | grep -oE "<node [^>]*(text|content-desc)=\"$1\"[^>]*>" | tail -1 | grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '[0-9]+' | tr '\n' ' '); [ -z "$b" ] && { echo "NENÍ: $1"; return 1; }; set -- $b; adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); }
ver() { adb shell dumpsys package $P | grep -m1 versionName | tr -d ' \r'; }
snap() { adb exec-out screencap -p > "snimky/$1.png"; echo "== $1"; texts; }
adb install -r stara.apk; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; [ "$POVOLIT" = 0 ] || adb shell appops set $P REQUEST_INSTALL_PACKAGES allow; echo "VERZE před: $(ver)"; adb logcat -c
ceka() { for i in $(seq 1 20); do ui | grep -q "\"$1\"" && return 0; sleep 2; done; echo "NEDOČKAL: $1"; }
adb shell am start -W -n $P/.MainActivity >/dev/null; ceka Aktualizovat; sleep 5; snap 1-start; tap Aktualizovat; sleep 6; snap 2-po-tuknuti
if [ "$POVOLIT" = 0 ]; then tap "Allow from this source"; sleep 3; adb shell input keyevent BACK; sleep 8; snap 2b-povoleno; adb shell dumpsys activity activities | grep -m1 topResumed | sed 's/^ */NAHORE /'; fi
ui | grep -q "$P.*Aktualizovat" || { adb shell input keyevent BACK; sleep 4; }; adb shell am start -W -n $P/.MainActivity >/dev/null; ceka Aktualizovat; snap 3-zruseno; tap Aktualizovat; sleep 5; snap 4-znovu
tap Update || tap UPDATE || tap Install; sleep 20; snap 5-hotovo; tap Open; sleep 12; snap 6-otevreno
echo "VERZE po: $(ver)"
adb logcat -d | grep -E "FATAL|AndroidRuntime.*(Exception|at cz)|ActivityTaskManager: START.*package-archive" | head | cut -c1-260 | sed "s/^/LOG /"
