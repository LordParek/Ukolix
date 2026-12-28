# Aktualizace na skutečném Androidu: stará verze musí jedním ťuknutím přejít na vydanou.
mkdir -p snimky; P=cz.ukolix.app
ui() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml; }
texts() { ui | grep -oE '(text|content-desc)="[^"]+"' | cut -d'"' -f2 | tr '\n' '|' | cut -c1-700; echo; }
tap() { local b; b=$(ui | grep -oE "<node [^>]*(text|content-desc)=\"$1\"[^>]*>" | tail -1 | grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '[0-9]+' | tr '\n' ' '); [ -z "$b" ] && { echo "NENÍ: $1"; return 1; }; set -- $b; adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); }
ver() { adb shell dumpsys package $P | grep -m1 versionName | tr -d ' \r'; }
snap() { adb exec-out screencap -p > "snimky/$1.png"; echo "== $1"; texts; }
adb install -r stara.apk; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; [ "$POVOLIT" = 0 ] || adb shell appops set $P REQUEST_INSTALL_PACKAGES allow; echo "VERZE před: $(ver)"; adb logcat -c
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 20; snap 1-start; tap Aktualizovat; sleep 25; snap 2-po-tuknuti
for i in 1 2 3; do tap 'Update' || tap 'UPDATE' || tap 'Install' || true; sleep 8; snap "3-potvrzeni-$i"; [ "$(ver)" != "versionName=1.0.1" ] && break; done
echo "VERZE po: $(ver)"; adb logcat -d | grep -iE "ukolix|PackageInstaller|BackgroundActivity|Background activity|PackageInstallerSession|VerifierS|AndroidRuntime" | grep -v "chatty" | cut -c1-260 | tail -45 | sed 's/^/LOG /'
