import subprocess,re,sys,time
def sh(*a): return subprocess.run(['adb','shell',*a],capture_output=True,text=True).stdout
def tap(*names,wait=15):
    end=time.time()+wait
    while time.time()<end:
        sh('uiautomator','dump','/sdcard/u.xml'); x=sh('cat','/sdcard/u.xml')
        for n in re.findall(r'<node [^>]*>',x):
            g=lambda k:(re.search(k+r'="([^"]*)"',n) or [0,''])[1]
            if any(m==g('text') or m==g('content-desc') or g('resource-id').endswith('/'+m) for m in names):
                b=list(map(int,re.findall(r'\d+',g('bounds')))); sh('input','tap',str((b[0]+b[2])//2),str((b[1]+b[3])//2)); print('LOG klik',names[0],g('class'),b); return True
        time.sleep(1)
    print('LOG nenalezeno',names[0],re.findall(r'(?:text|content-desc)="([^"]+)"',x)[:25]); return False
def shot(n): open(f'snimky/{n}.png','wb').write(subprocess.run(['adb','exec-out','screencap','-p'],capture_output=True).stdout)

T='cz.ukolix.app/cz.ukolix.app.DictateTile'
def st(): return sh('dumpsys','activity','activities').count('ukolix')
time.sleep(12)
sh('input','keyevent','HOME'); time.sleep(2); print('LOG pridani',sh('cmd','statusbar','add-tile',T)); time.sleep(3); sh('cmd','statusbar','expand-settings'); time.sleep(4); shot('1')
print('LOG klik dlazdice',sh('cmd','statusbar','click-tile',T)); time.sleep(12); shot('2'); sh('input','keyevent','BACK'); time.sleep(2)
sh('input','keyevent','BACK'); time.sleep(1); sh('am','start','-n','cz.ukolix.app/.MainActivity'); time.sleep(5)
tap('Vysypat hlavu',wait=20); time.sleep(6); shot('3'); tap('Hotovo, roztřídit',wait=8); time.sleep(3); shot('4'); tap('Zavřít',wait=5); time.sleep(1)
tap('Nastavení',wait=10); time.sleep(2)
for _ in range(12):
    x=sh('uiautomator','dump','/sdcard/u.xml'); x=sh('cat','/sdcard/u.xml')
    if 'Zálohovat teď' in x and re.search(r'text="Zálohovat teď"[^>]*bounds="\[\d+,(\d+)\]',x) and int(re.search(r'text="Zálohovat teď"[^>]*bounds="\[\d+,(\d+)\]',x)[1])<2100: break
    sh('input','swipe','540','1800','540','900','300'); time.sleep(1)
tap('Zálohovat teď',wait=8); time.sleep(4); shot('5'); print('LOG soubory',sh('ls','-l','/sdcard/Download/Ukolix/').replace(chr(10),' | '))
tap('Přidat dlaždici',wait=4); time.sleep(3); shot('6')
