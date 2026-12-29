mkdir -p snimky; P=cz.ukolix.app; adb install -r nova.apk; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell pm grant $P android.permission.RECORD_AUDIO
adb shell am start -W -n $P/.MainActivity; python3 klik.py
python3 -c "import PIL" 2>/dev/null || pip install -q pillow; python3 -c "
from PIL import Image
a=[Image.open(f'snimky/{m}.png').convert('RGB') for m in '123456']; w=300; h=int(a[0].height*w/a[0].width); o=Image.new('RGB',(w*6,h)); [o.paste(x.resize((w,h)),(i*w,0)) for i,x in enumerate(a)]; o.save('w.jpg',quality=72)"
base64 -w 200 w.jpg | sed 's/^/B64 /'; adb logcat -d | grep -E "FATAL|AndroidRuntime.*(Exception|at cz)" | head | sed 's/^/LOG /'
